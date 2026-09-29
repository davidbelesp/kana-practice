import { LINK_LIMIT, type UsefulLink } from "../types/UsefulLink.ts";
import { applyGuestChange, isUsefulLink, linksStorageKey, parseStoredLinks, sortLinks, type LinkError } from "./usefulLinks.ts";

export interface LinksGateway {
  read: (userId: string) => Promise<UsefulLink[]>;
  mutate: (userId: string, action: "create" | "update" | "delete" | "import" | "clear", links: UsefulLink[]) => Promise<UsefulLink[]>;
}
type StorageAdapter = Pick<Storage, "getItem" | "setItem" | "removeItem">;
export interface LinksSnapshot { links: UsefulLink[]; error: LinkError | null; busy: boolean }
const errorCode = (error: unknown): LinkError => {
  const message = error instanceof Error ? error.message : "";
  return (["limit", "missing", "offline", "storage"] as const).find((code) => message === code) ?? "sync";
};

// Account-scoped snapshots also prevent an old request from replacing a new account's UI.
export class LinksRepository {
  private snapshots = new Map<string, LinksSnapshot>();
  private listeners = new Set<() => void>();
  private queues = new Map<string, Promise<unknown>>();
  private removedAccounts = new Set<string>();
  constructor(privateStorage: StorageAdapter, gateway: LinksGateway, online: () => boolean) {
    this.storage = privateStorage;
    this.gateway = gateway;
    this.online = online;
  }
  private storage: StorageAdapter;
  private gateway: LinksGateway;
  private online: () => boolean;

  subscribe = (listener: () => void) => { this.listeners.add(listener); return () => { this.listeners.delete(listener); }; };
  private emit() { this.listeners.forEach((listener) => listener()); }
  getSnapshot = (userId: string | null): LinksSnapshot => {
    const key = linksStorageKey(userId);
    let snapshot = this.snapshots.get(key);
    if (!snapshot) {
      try { snapshot = { links: parseStoredLinks(this.storage.getItem(key)), error: null, busy: false }; }
      catch { snapshot = { links: [], error: "storage", busy: false }; }
      this.snapshots.set(key, snapshot);
    }
    return snapshot;
  };
  invalidateStorage(key: string | null) {
    if (key && !key.startsWith("kana-useful-links:v1:")) return;
    if (key) this.snapshots.delete(key); else this.snapshots.clear();
    this.emit();
  }
  private patch(userId: string | null, patch: Partial<LinksSnapshot>) {
    this.snapshots.set(linksStorageKey(userId), { ...this.getSnapshot(userId), ...patch });
    this.emit();
  }
  private save(userId: string | null, links: UsefulLink[]) {
    if (userId && this.removedAccounts.has(userId)) return;
    let error: LinkError | null = null;
    try { this.storage.setItem(linksStorageKey(userId), JSON.stringify({ version: 1, links })); }
    catch {
      if (!userId) throw new Error("storage");
      error = "storage";
    }
    this.patch(userId, { links: sortLinks(links), error });
  }
  private queue<T>(userId: string, operation: () => Promise<T>): Promise<T> {
    const next = (this.queues.get(userId) ?? Promise.resolve()).catch(() => undefined).then(async () => {
      if (this.removedAccounts.has(userId)) throw new Error("missing");
      this.patch(userId, { busy: true, error: null });
      try {
        if (!this.online()) throw new Error("offline");
        return await operation();
      } catch (error) {
        this.patch(userId, { error: errorCode(error) });
        throw error;
      } finally { this.patch(userId, { busy: false }); }
    });
    this.queues.set(userId, next);
    return next;
  }
  refresh = (userId: string) => this.queue(userId, async () => {
    const links = await this.gateway.read(userId);
    this.save(userId, links);
  });
  change = async (userId: string | null, action: "create" | "update" | "delete", link: UsefulLink) => {
    if (!userId) {
      try {
        // Read fresh persisted data so another tab's edits are not overwritten by a stale cache.
        const current = parseStoredLinks(this.storage.getItem(linksStorageKey(null)));
        this.save(null, applyGuestChange(current, action, link));
      } catch (error) {
        this.patch(null, { error: errorCode(error) });
        throw error;
      }
      return;
    }
    return this.queue(userId, async () => {
      if (action !== "delete" && !isUsefulLink(link)) throw new Error("sync");
      this.save(userId, await this.gateway.mutate(userId, action, [link]));
    });
  };
  importGuest = (userId: string, ids: string[]) => this.queue(userId, async () => {
    const guests = parseStoredLinks(this.storage.getItem(linksStorageKey(null)));
    const selected = guests.filter((link) => ids.includes(link.id));
    if (!selected.length) return;
    if (selected.length > LINK_LIMIT) throw new Error("limit");
    const links = await this.gateway.mutate(userId, "import", selected);
    this.save(userId, links);
    // Only remove after server acknowledgement. Stable IDs make uncertain retries safe.
    const importedIds = new Set(selected.map((link) => link.id));
    const latestGuests = parseStoredLinks(this.storage.getItem(linksStorageKey(null)));
    this.save(null, latestGuests.filter((link) => !importedIds.has(link.id)));
  });
  clearCloud = (userId: string) => this.queue(userId, async () => {
    await this.gateway.mutate(userId, "clear", []);
    this.save(userId, []);
  });
  clearCache = (userId: string) => {
    this.removedAccounts.add(userId);
    let error: LinkError | null = null;
    try { this.storage.removeItem(linksStorageKey(userId)); } catch { error = "storage"; }
    this.patch(userId, { links: [], busy: false, error });
  };
}
