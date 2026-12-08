import assert from "node:assert/strict";
import test from "node:test";
import { normalizeLinkUrl, validateLink, parseStoredLinks, linksStorageKey, applyGuestChange } from "../src/utils/usefulLinks.ts";
import { LinksRepository } from "../src/utils/linksRepository.ts";

const link = (n = 1, fields = {}) => ({ id: `00000000-0000-4000-8000-${String(n).padStart(12, "0")}`, url: `https://example.com/${n}`, name: `Resource ${n}`, description: "Japanese learning", color: "lime", icon: "link", tag: null, createdAt: new Date(1_700_000_000_000 + n).toISOString(), updatedAt: new Date(1_700_000_000_000 + n).toISOString(), ...fields });
const memoryStorage = () => {
  const values = new Map();
  return { getItem: (key) => values.get(key) ?? null, setItem: (key, value) => { values.set(key, value); }, removeItem: (key) => { values.delete(key); } };
};
const setup = (overrides = {}) => {
  const storage = memoryStorage();
  const remote = new Map();
  let connected = true;
  const gateway = {
    read: async (id) => remote.get(id) ?? [],
    mutate: async (id, action, links) => {
      let next = remote.get(id) ?? [];
      if (action === "clear") next = [];
      else for (const item of links) next = applyGuestChange(next, action === "import" ? "create" : action, item);
      remote.set(id, next);
      return next;
    },
    ...overrides,
  };
  const repo = new LinksRepository(storage, gateway, () => connected);
  return { storage, remote, repo, offline: () => { connected = false; } };
};

test("URLs normalize HTTP(S) and reject unsafe, malformed or credential-bearing addresses", () => {
  assert.equal(normalizeLinkUrl(" example.com/path?q=kana "), "https://example.com/path?q=kana");
  assert.equal(normalizeLinkUrl("http://example.com"), "http://example.com/");
  assert.equal(normalizeLinkUrl("localhost:5173"), "https://localhost:5173/");
  for (const url of ["", "javascript:alert(1)", "data:text/html,hello", "ftp://example.com", "file:///etc/passwd", "https://", "https://a b.com", "https://user:pass@example.com", "https:\\example.com"]) assert.equal(normalizeLinkUrl(url), null, url);
});

test("fields trim, optional tags validate, and length limits are enforced", () => {
  assert.equal(validateLink(link(1, { name: "  Name  " })).fields.name, "Name");
  assert.deepEqual(validateLink(link()).errors, {});
  assert.equal(validateLink(link(1, { name: " " })).errors.name, "required");
  assert.equal(validateLink(link(1, { description: " " })).errors.description, "required");
  assert.equal(validateLink(link(1, { name: "a".repeat(81) })).errors.name, "nameLength");
  assert.equal(validateLink(link(1, { description: "a".repeat(241) })).errors.description, "descriptionLength");
  assert.equal(validateLink(link(1, { tag: "custom" })).errors.tag, "appearance");
  assert.equal(validateLink(link(1, { tag: "tutorial" })).errors.tag, undefined);
});

test("malformed local data is safe, valid records deduplicate, normalize and cap at 15", () => {
  for (const raw of [null, "broken", "null", "[]", '{"version":2,"links":[]}', '{"version":1,"links":{}}']) assert.deepEqual(parseStoredLinks(raw), []);
  const links = [link(1), null, {}, link(1), link(2, { url: "javascript:alert(1)" }), ...Array.from({ length: 16 }, (_, i) => link(i + 3))];
  const parsed = parseStoredLinks(JSON.stringify({ version: 1, links }));
  assert.equal(parsed.length, 15);
  assert.equal(new Set(parsed.map((item) => item.id)).size, 15);
});

test("guest CRUD persists across repositories and handles 0, 14 and 15 links", async () => {
  const { repo, storage } = setup();
  assert.equal(repo.getSnapshot(null).links.length, 0);
  for (let i = 1; i <= 14; i++) await repo.change(null, "create", link(i));
  assert.equal(repo.getSnapshot(null).links.length, 14);
  await repo.change(null, "create", link(15));
  await assert.rejects(repo.change(null, "create", link(16)), /limit/);
  await repo.change(null, "update", link(1, { name: "Edited", tag: "kana" }));
  const reloaded = new LinksRepository(storage, {}, () => true);
  assert.equal(reloaded.getSnapshot(null).links.length, 15);
  assert.equal(reloaded.getSnapshot(null).links[0].name, "Edited");
  await repo.change(null, "delete", link(1));
  await assert.rejects(repo.change(null, "update", link(1)), /missing/);
  await repo.change(null, "create", link(16));
  assert.equal(repo.getSnapshot(null).links.length, 15);
});

test("failed guest storage does not claim a successful save", async () => {
  const repo = new LinksRepository({ getItem: () => null, setItem: () => { throw new Error("quota"); }, removeItem: () => {} }, {}, () => true);
  await assert.rejects(repo.change(null, "create", link()), /storage/);
  assert.equal(repo.getSnapshot(null).links.length, 0);
  assert.equal(repo.getSnapshot(null).error, "storage");
});

test("account refresh is isolated, sees remote edits and preserves cache when offline", async () => {
  const { repo, remote, offline } = setup();
  await repo.change(null, "create", link(1));
  remote.set("alice", [link(2)]);
  remote.set("bob", [link(3)]);
  await Promise.all([repo.refresh("alice"), repo.refresh("bob")]);
  assert.equal(repo.getSnapshot("alice").links[0].id, link(2).id);
  assert.equal(repo.getSnapshot("bob").links[0].id, link(3).id);
  assert.equal(repo.getSnapshot(null).links[0].id, link(1).id);
  remote.set("alice", [link(2, { name: "Other device" })]);
  await repo.refresh("alice");
  assert.equal(repo.getSnapshot("alice").links[0].name, "Other device");
  offline();
  await assert.rejects(repo.change("alice", "delete", link(2)), /offline/);
  assert.equal(repo.getSnapshot("alice").links.length, 1);
  assert.equal(repo.getSnapshot("alice").error, "offline");
});

test("refreshes and mutations serialize so a stale fetch cannot overwrite a successful edit", async () => {
  const calls = [];
  const { repo } = setup({ read: async () => { calls.push("read"); return []; }, mutate: async (_id, _action, links) => { calls.push("write"); return links; } });
  await Promise.all([repo.refresh("alice"), repo.change("alice", "create", link())]);
  assert.deepEqual(calls, ["read", "write"]);
  assert.equal(repo.getSnapshot("alice").links.length, 1);
});

test("import is explicit, imports only selected records and leaves other guest links", async () => {
  const { repo } = setup();
  await repo.change(null, "create", link(1));
  await repo.change(null, "create", link(2));
  await repo.refresh("alice");
  assert.equal(repo.getSnapshot("alice").links.length, 0, "sign-in/refresh never imports automatically");
  await repo.importGuest("alice", []);
  assert.equal(repo.getSnapshot(null).links.length, 2, "cancellation/empty selection changes nothing");
  await repo.importGuest("alice", [link(1).id]);
  assert.deepEqual(repo.getSnapshot("alice").links.map((item) => item.id), [link(1).id]);
  assert.deepEqual(repo.getSnapshot(null).links.map((item) => item.id), [link(2).id]);
});

test("failed and over-capacity imports preserve guest records and remote transaction state", async () => {
  const { repo, remote } = setup();
  remote.set("alice", Array.from({ length: 14 }, (_, i) => link(i + 10)));
  await repo.change(null, "create", link(1));
  await repo.change(null, "create", link(2));
  await assert.rejects(repo.importGuest("alice", [link(1).id, link(2).id]), /limit/);
  assert.equal(repo.getSnapshot(null).links.length, 2);
  assert.equal(remote.get("alice").length, 14);
  const failed = setup({ mutate: async () => { throw new Error("network"); } });
  await failed.repo.change(null, "create", link());
  await assert.rejects(failed.repo.importGuest("alice", [link().id]), /network/);
  assert.equal(failed.repo.getSnapshot(null).links.length, 1);
});

test("an uncertain import retry uses stable IDs without duplicating links", async () => {
  const remote = [];
  let first = true;
  const { repo } = setup({ mutate: async (_id, _action, links) => {
    for (const item of links) if (!remote.some((existing) => existing.id === item.id)) remote.push(item);
    if (first) { first = false; throw new Error("lost response"); }
    return [...remote];
  } });
  await repo.change(null, "create", link());
  await assert.rejects(repo.importGuest("alice", [link().id]), /lost response/);
  assert.equal(repo.getSnapshot(null).links.length, 1);
  await repo.importGuest("alice", [link().id]);
  assert.equal(remote.length, 1);
  assert.equal(repo.getSnapshot(null).links.length, 0);
});

test("account deletion clears cloud and scoped cache without removing guest links", async () => {
  const { repo, storage, remote } = setup();
  await repo.change(null, "create", link(1));
  await repo.change("alice", "create", link(2));
  await repo.clearCloud("alice");
  repo.clearCache("alice");
  assert.deepEqual(remote.get("alice"), []);
  assert.equal(storage.getItem(linksStorageKey("alice")), null);
  assert.equal(repo.getSnapshot("alice").links.length, 0);
  assert.equal(repo.getSnapshot(null).links.length, 1);
});

test("late account responses cannot restore a cache after account deletion", async () => {
  let resolveRead;
  const { repo, storage } = setup({ read: () => new Promise((resolve) => { resolveRead = resolve; }) });
  const pending = repo.refresh("alice");
  await new Promise((resolve) => setImmediate(resolve));
  repo.clearCache("alice");
  resolveRead([link()]);
  await pending;
  assert.deepEqual(repo.getSnapshot("alice").links, []);
  assert.equal(storage.getItem(linksStorageKey("alice")), null);
});

test("a new offline repository restores only the requested account's cached collection", async () => {
  const { repo, storage } = setup();
  await repo.change("alice", "create", link(1));
  await repo.change("bob", "create", link(2));
  const restored = new LinksRepository(storage, { read: () => { throw new Error("must not fetch offline"); } }, () => false);
  assert.equal(restored.getSnapshot("alice").links[0].id, link(1).id);
  await assert.rejects(restored.refresh("alice"), /offline/);
  assert.equal(restored.getSnapshot("alice").links[0].id, link(1).id);
  assert.equal(restored.getSnapshot(null).links.length, 0);
});
