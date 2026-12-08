import assert from "node:assert/strict";
import { readFile, readdir } from "node:fs/promises";
import test from "node:test";
import { pathToFileURL } from "node:url";

test("open registration preserves existing profiles and protects account ownership", { skip: !process.env.USEFUL_LINKS_PGLITE }, async () => {
  const engine = pathToFileURL(process.env.USEFUL_LINKS_PGLITE);
  const { PGlite } = await import(engine.href);
  const { pgcrypto } = await import(new URL("./contrib/pgcrypto.js", engine).href);
  const db = new PGlite({ extensions: { pgcrypto } });
  const a = "00000000-0000-4000-8000-000000000001";
  const b = "00000000-0000-4000-8000-000000000002";
  const c = "00000000-0000-4000-8000-000000000003";
  const invite = "local-test-invite-code-01234";
  try {
    await db.exec(`create role anon; create role authenticated; create role service_role bypassrls;
      create schema auth; create table auth.users(id uuid primary key, email text);
      create function auth.uid() returns uuid language sql stable as $$
        select nullif(current_setting('request.jwt.claim.sub', true),'')::uuid
      $$;
      grant usage on schema auth to authenticated;
      insert into auth.users values ('${a}', 'a@example.invalid'), ('${b}', 'b@example.invalid'), ('${c}', 'c@example.invalid');`);
    const folder = new URL("../supabase/migrations/", import.meta.url);
    const registration = "0007_open_account_registration.sql";
    const migrations = (await readdir(folder)).filter((file) => file.endsWith(".sql")).sort();
    for (const name of migrations.filter((file) => file < registration)) {
      await db.exec(await readFile(new URL(name, folder), "utf8"));
    }
    await db.exec("set role service_role");
    await db.query("select public.create_access_invite($1)", [invite]);
    assert.equal((await db.query("select public.account_invite_available($1) as ok", [invite])).rows[0].ok, true);
    for (const [user, expected] of [[a, true], [b, false]]) {
      const result = await db.query("select public.activate_account_for_user($1,$2,'test_a') as ok", [user, invite]);
      assert.equal(result.rows[0].ok, expected);
    }
    await db.exec("reset role");
    for (const name of migrations.filter((file) => file >= registration)) {
      await db.exec(await readFile(new URL(name, folder), "utf8"));
    }

    await db.exec("set role service_role");
    await db.query("select public.register_account_profile($1, $2)", [b, "test_b"]);
    assert.equal((await db.query("select public.resolve_username_email('test_a') as email")).rows[0].email, "a@example.invalid");
    assert.equal((await db.query("select public.resolve_username_email('test_b') as email")).rows[0].email, "b@example.invalid");
    await assert.rejects(db.query("select public.register_account_profile($1, $2)", [c, "test_b"]), { code: "23505" });
    await assert.rejects(db.query("select public.register_account_profile($1, $2)", [c, "Invalid Name"]), { code: "22023" });
    for (const expected of [true, false]) {
      assert.equal((await db.query("select public.consume_account_request('test-bucket',1) as ok")).rows[0].ok, expected);
    }
    await db.exec("reset role; set role anon");
    await assert.rejects(db.query("select public.resolve_username_email('test_a')"), /permission denied/);
    await assert.rejects(db.query("select public.register_account_profile($1, $2)", [c, "test_c"]), /permission denied/);
    await db.exec("reset role; set role authenticated");
    await db.query("select set_config('request.jwt.claim.sub',$1,false)", [b]);
    assert.deepEqual((await db.query("select username from public.profiles")).rows, [{ username: "test_b" }]);
    await assert.rejects(db.query("select public.register_account_profile($1, $2)", [c, "test_c"]), /permission denied/);
    await assert.rejects(db.query("insert into public.progress_items(user_id,domain,item_id) values ($1,'kana','a')", [a]), /row-level security/);
    await db.exec("reset role");
    await db.query("delete from auth.users where id = $1", [a]);
    assert.deepEqual((await db.query("select username from public.profiles")).rows, [{ username: "test_b" }]);
  } finally { await db.close(); }
});
