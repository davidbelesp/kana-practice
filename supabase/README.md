# Private account setup

## Useful Links storage

Before releasing the Useful Links page, apply `migrations/0005_useful_links.sql` in the Supabase SQL editor or through your normal migration workflow. It creates the account-owned `user_links` table and the authenticated `mutate_user_links` RPC. No Edge Function deployment is needed for links. Guests can use local links without Supabase; signed-in users see a retryable error until the migration is installed.

The RPC serializes mutations per account, checks the 15-active-link limit inside the transaction, and rejects edits to deleted records. Direct client writes are revoked; RLS permits only reading the caller's records. Deleted IDs remain as tombstones so an uncertain import retry cannot resurrect a removed link. Deleting the Auth user cascades to all link records; the existing account-deletion fallback explicitly clears links through the RPC.

Account links refresh on sign-in, page entry, focus, reconnect, and manual sync. Cached account links are readable offline; saving requires connectivity. Guest links remain separate until explicitly imported. Account exports include `usefulLinks` and `usefulLinksFromCache` (true if the refresh failed). Account caches are scoped by user ID and removed after account deletion. The existing local-data reset also clears browser link caches.

Maintain sponsored resources in `src/data/sponsoredLinks.ts`, with English and Spanish names/descriptions and stable color/icon/tag IDs from `src/types/UsefulLink.ts`. The initial list is empty.

`pnpm test` covers the local repository and sync failure handling. The optional `scripts/useful-links-db.test.mjs` also executes the migration against an isolated PGlite Postgres engine: install `@electric-sql/pglite` in a temporary directory, set `USEFUL_LINKS_PGLITE` to its absolute `dist/index.js` path, then run `pnpm test`. It checks RLS, forbidden direct writes, transactional capacity, import retries, stale edits, and account deletion. It never connects to the live project. True multi-connection lock contention should additionally be checked against a staging Postgres instance before deployment.

## Account setup

The Vite app remains a static frontend. Supabase hosts authentication, Postgres, row-level security, and the small account-management Edge Functions.

1. Create a Supabase project and run `migrations/0001_progress_and_accounts.sql`, followed by `migrations/0002_username_password_accounts.sql`, `migrations/0003_progress_max_merge.sql`, and `migrations/0004_grammar_completions.sql` in the SQL editor (or with the Supabase CLI). The second migration is safe to run against the partially-created development schema. The third migration adds the synced mastered flag and makes progress fields monotonic during concurrent device updates. The fourth migration stores completed grammar lesson parts with row-level security.
2. In Authentication → Providers → Email, enable password sign-in, disable **Confirm email**, and disable public **Allow new users to sign up** if that project setting is available. Magic-link sign-in is no longer used. Set the production site URL to `https://jp.davidbelesp.com` (and `http://localhost:5173` for local development); no `/auth/callback` route is required. Only the `create-account` Edge Function should create users.
3. Deploy both `functions/create-account` and `functions/delete-account` with the Supabase CLI. The included `config.toml` disables gateway JWT verification only for account creation because guests need to call it; the invite key remains mandatory and is validated server-side. The service-role key must remain an Edge Function secret; never put it in Vite or GitHub Pages variables.
4. Generate a one-time owner invite from an owner-only function or directly in the Supabase SQL editor:

   ```sql
   select public.create_access_invite('paste-a-long-random-secret-here');
   ```

   The function is intended for service-role/owner execution. The plaintext is not stored. Give the plaintext to the intended user once.

   If you run this directly in the SQL editor instead of through the owner-only
   function, use the extension schema explicitly:

   ```sql
   insert into public.access_invites (code_hash)
   values (extensions.crypt('paste-a-long-random-secret-here', extensions.gen_salt('bf')))
   returning id, created_at;
   ```
5. Copy the project URL and publishable key to `.env.local` using the names in `.env.example`.

Account creation submits the username, recovery email, password, and invite key to the `create-account` Edge Function. The function validates and consumes the invite, creates the Auth user, and activates the profile atomically. The browser only uses the publishable key and accesses rows protected by RLS. Guest mode continues to use the local progress snapshot and can be synchronized after activation.
