import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
import test from "node:test";
import { pathToFileURL } from "node:url";

// Optional real-Postgres-engine integration check. Point this at a temporary
// @electric-sql/pglite/dist/index.js install; no application dependency is needed.
test("Useful Links SQL enforces ownership, capacity, atomic imports and deletion semantics", { skip: !process.env.USEFUL_LINKS_PGLITE }, async () => {
  const { PGlite } = await import(pathToFileURL(process.env.USEFUL_LINKS_PGLITE).href);
  const db = new PGlite();
  const alice = "00000000-0000-4000-8000-000000000001";
  const bob = "00000000-0000-4000-8000-000000000002";
  const item = (n, overrides = {}) => ({ id: `10000000-0000-4000-8000-${String(n).padStart(12, "0")}`, url: `https://example.com/${n}`, name: `Link ${n}`, description: "Useful resource", color: "blue", icon: "globe", tag: null, createdAt: "2026-01-01T00:00:00.000Z", ...overrides });
  const mutation = (action, links, owner = alice) => db.query("select * from public.mutate_user_links($1::uuid,$2::text,$3::jsonb)", [owner, action, JSON.stringify(links)]);
  try {
    await db.exec(`create role anon; create role authenticated; create schema auth;
      create table auth.users(id uuid primary key);
      create function auth.uid() returns uuid language sql stable as $$ select nullif(current_setting('request.jwt.claim.sub', true),'')::uuid $$;
      grant usage on schema auth to authenticated;
      grant execute on function auth.uid() to authenticated;
      insert into auth.users values ('${alice}'), ('${bob}');`);
    const migration = await readFile(new URL("../supabase/migrations/0005_useful_links.sql", import.meta.url), "utf8");
    await db.exec(migration);
    await db.exec(migration); // safe to reapply
    await db.query("select set_config('request.jwt.claim.sub',$1,false)", [alice]);
    await db.exec("set role authenticated");
    await assert.rejects(mutation("create", [item(1)], bob), /unauthorized/);
    await assert.rejects(db.exec("delete from public.user_links"), /permission denied/);
    await assert.rejects(db.exec("update public.user_links set name = 'Bypass'"), /permission denied/);
    await assert.rejects(mutation("create", [item(1, { url: "javascript:alert(1)" })]), /check constraint/);
    await assert.rejects(mutation("create", [item(1, { name: " " })]), /check constraint/);
    await assert.rejects(mutation("create", [item(1, { tag: "custom" })]), /check constraint/);
    await mutation("import", Array.from({ length: 14 }, (_, i) => item(i + 1)));
    await assert.rejects(mutation("import", [item(15), item(16)]), /links_limit/);
    assert.equal((await db.query("select * from public.user_links where deleted_at is null")).rows.length, 14);
    const attempts = await Promise.allSettled([mutation("create", [item(15)]), mutation("create", [item(16)])]);
    assert.equal(attempts.filter((result) => result.status === "fulfilled").length, 1);
    assert.equal((await mutation("import", [item(1)])).rows.length, 15, "retry is idempotent even at capacity");
    await mutation("update", [item(1, { name: "First edit" })]);
    const edited = await mutation("update", [item(1, { name: "Latest edit" })]);
    assert.equal(edited.rows.find((row) => row.id === item(1).id).name, "Latest edit");
    await mutation("delete", [item(1)]);
    await assert.rejects(mutation("update", [item(1)]), /link_missing/);
    const retryDeleted = await mutation("import", [item(1)]);
    assert.equal(retryDeleted.rows.length, 14, "deleted import retries do not resurrect cards");
    await db.query("select set_config('request.jwt.claim.sub',$1,false)", [bob]);
    assert.equal((await db.query("select * from public.user_links")).rows.length, 0, "RLS hides Alice's links");
    await mutation("create", [item(1)], bob);
    await mutation("clear", [], bob);
    assert.equal((await db.query("select * from public.user_links")).rows.length, 0);
    await db.query("select set_config('request.jwt.claim.sub','',false)");
    await assert.rejects(mutation("clear", []), /unauthorized/);
    await db.exec("reset role");
    await db.query("delete from auth.users where id = $1", [alice]);
    assert.equal((await db.query("select * from public.user_links")).rows.length, 0, "account deletion removes active links and tombstones");
  } finally { await db.close(); }
});
