# Private account setup

## Useful Links storage

Before releasing the Useful Links page, apply `migrations/0005_useful_links.sql` in the Supabase SQL editor or through your normal migration workflow. It creates the account-owned `user_links` table and the authenticated `mutate_user_links` RPC. No Edge Function deployment is needed for links. Guests can use local links without Supabase; signed-in users see a retryable error until the migration is installed.

The RPC serializes mutations per account, checks the 15-active-link limit inside the transaction, and rejects edits to deleted records. Direct client writes are revoked; RLS permits only reading the caller's records. Deleted IDs remain as tombstones so an uncertain import retry cannot resurrect a removed link. Deleting the Auth user cascades to all link records; the existing account-deletion fallback explicitly clears links through the RPC.

Account links refresh on sign-in, page entry, focus, reconnect, and manual sync. Cached account links are readable offline; saving requires connectivity. Guest links remain separate until explicitly imported. Account exports include `usefulLinks` and `usefulLinksFromCache` (true if the refresh failed). Account caches are scoped by user ID and removed after account deletion. The guest local-data reset clears the guest link cache. Signed-in link records are managed from Useful Links or removed by account deletion.

Maintain sponsored resources in `src/data/sponsoredLinks.ts`, with English and Spanish names/descriptions and stable color/icon/tag IDs from `src/types/UsefulLink.ts`. The initial list is empty.

`pnpm test` covers the local repository and sync failure handling. The optional `scripts/useful-links-db.test.mjs` also executes the migration against an isolated PGlite Postgres engine: install `@electric-sql/pglite` in a temporary directory, set `USEFUL_LINKS_PGLITE` to its absolute `dist/index.js` path, then run `pnpm test`. It checks RLS, forbidden direct writes, transactional capacity, import retries, stale edits, and account deletion. It never connects to the live project. True multi-connection lock contention should additionally be checked against a staging Postgres instance before deployment.

## Account setup

The Vite app remains a static frontend. Supabase hosts authentication, Postgres, row-level security, and the small account-management Edge Functions.

1. For a new Supabase project, apply migrations 0001 through 0007 in order. For an existing project already on 0006, apply [0007](migrations/0007_open_account_registration.sql), deploy the updated `create-account` function, then release the frontend. The migration leaves existing profiles and historical invite records intact.
2. In Authentication → Providers → Email, enable password sign-in and keep direct public Supabase Auth signup disabled. The `create-account` Edge Function creates users through the Auth Admin API and retains immediate password sign-in after registration. No `/auth/callback` route is required.
3. Deploy the `create-account`, `sign-in`, and `delete-account` functions. Guests can call the first two functions. Registration is validated and rate-limited on the server, and deletion requires an authenticated user. Set `ACCOUNT_ALLOWED_ORIGINS` to a comma-separated list when serving the frontend from another origin. Keep the service-role key in Supabase Edge secrets.
4. Copy the project URL and publishable key to `.env.local` using the names in `.env.example`.

Account creation submits the username, recovery email, and password. When Auth user creation succeeds, the function registers the profile through a service-role-only RPC. If the profile write fails, the function attempts to remove the newly created Auth user. Registration keeps the existing email auto-confirmation behavior and does not send an email. The browser only uses the publishable key and accesses rows protected by RLS. Guest learning and preferences stay on the guest profile. Signed-in profiles use account-specific browser keys. A learner can explicitly copy guest history into their account from Settings. The old unscoped history is classified as guest data because it has no reliable owner.

For installations older than 0006, review the existing account tables, function signatures, and migration history against 0001 and 0002. Coordinate the frontend release with the `sign-in` function and migration 0006 so clients use server-side username lookup when the public lookup is revoked. Verify registration, username sign-in, session refresh, and deletion on staging.
