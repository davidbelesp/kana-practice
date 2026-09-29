import { LINK_COLORS, LINK_ICONS, LINK_LIMIT, LINK_TAGS, type LinkFields, type UsefulLink } from "../types/UsefulLink.ts";

export type LinkError = "required" | "url" | "nameLength" | "descriptionLength" | "appearance" | "limit" | "missing" | "offline" | "sync" | "storage";
export type FieldErrors = Partial<Record<keyof LinkFields, LinkError>>;

export function normalizeLinkUrl(input: string): string | null {
  const trimmed = input.trim();
  if (!trimmed || /[\s\\]/.test(trimmed)) return null;
  // Explicit schemes must be HTTP(S); scheme-less host:port URLs are supported.
  const hasScheme = /^[a-z][a-z\d+.-]*:/i.test(trimmed) && !/^[\w.-]+:\d+(?:[/?#]|$)/.test(trimmed);
  try {
    const url = new URL(hasScheme ? trimmed : `https://${trimmed.replace(/^\/\//, "")}`);
    if (!["http:", "https:"].includes(url.protocol) || !url.hostname || url.username || url.password) return null;
    return url.href;
  } catch { return null; }
}

export function validateLink(input: LinkFields): { fields: LinkFields; errors: FieldErrors } {
  const fields = { ...input, url: normalizeLinkUrl(input.url) ?? "", name: input.name.trim(), description: input.description.trim() };
  const errors: FieldErrors = {};
  if (!input.url.trim()) errors.url = "required";
  else if (!fields.url || fields.url.length > 2048) errors.url = "url";
  if (!fields.name) errors.name = "required";
  else if (fields.name.length > 80) errors.name = "nameLength";
  if (!fields.description) errors.description = "required";
  else if (fields.description.length > 240) errors.description = "descriptionLength";
  if (!LINK_COLORS.includes(fields.color)) errors.color = "appearance";
  if (!LINK_ICONS.includes(fields.icon)) errors.icon = "appearance";
  if (fields.tag !== null && !LINK_TAGS.includes(fields.tag)) errors.tag = "appearance";
  return { fields, errors };
}

export function isUsefulLink(value: unknown): value is UsefulLink {
  if (!value || typeof value !== "object") return false;
  const link = value as UsefulLink;
  return typeof link.id === "string" && /^[\da-f]{8}-[\da-f]{4}-[\da-f]{4}-[\da-f]{4}-[\da-f]{12}$/i.test(link.id)
    && typeof link.url === "string" && typeof link.name === "string" && typeof link.description === "string"
    && typeof link.createdAt === "string" && Number.isFinite(Date.parse(link.createdAt))
    && typeof link.updatedAt === "string" && Number.isFinite(Date.parse(link.updatedAt))
    && Object.keys(validateLink(link).errors).length === 0;
}

export const sortLinks = (links: UsefulLink[]) => [...links].sort((a, b) => a.createdAt.localeCompare(b.createdAt) || a.id.localeCompare(b.id));
export const linksStorageKey = (userId: string | null) => `kana-useful-links:v1:${userId ? `user:${userId}` : "guest"}`;

export function parseStoredLinks(raw: string | null): UsefulLink[] {
  try {
    const stored: unknown = JSON.parse(raw ?? "null");
    if (!stored || typeof stored !== "object" || !("version" in stored) || stored.version !== 1 || !("links" in stored) || !Array.isArray(stored.links)) return [];
    const seen = new Set<string>();
    return sortLinks(stored.links.filter(isUsefulLink).filter((link) => {
      if (seen.has(link.id)) return false;
      seen.add(link.id);
      return true;
    }).map((link) => ({ ...link, ...validateLink(link).fields }))).slice(0, LINK_LIMIT);
  } catch { return []; }
}

export function applyGuestChange(links: UsefulLink[], action: "create" | "update" | "delete", link: UsefulLink): UsefulLink[] {
  if (action === "delete") return links.filter((item) => item.id !== link.id);
  if (Object.keys(validateLink(link).errors).length) throw new Error("sync");
  const existing = links.find((item) => item.id === link.id);
  if (action === "update" && !existing) throw new Error("missing");
  if (action === "create" && existing) return links;
  if (action === "create" && links.length >= LINK_LIMIT) throw new Error("limit");
  return sortLinks(existing ? links.map((item) => item.id === link.id ? { ...link, createdAt: item.createdAt } : item) : [...links, link]);
}
