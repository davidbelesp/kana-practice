import { accountHandler, createAccountClients, readAccountJson, usernamePattern } from "../_shared/account.ts";

Deno.serve(accountHandler(async (request, json) => {
  const body = await readAccountJson(request);
  const username = typeof body?.username === "string" ? body.username.trim().toLowerCase() : "";
  const password = typeof body?.password === "string" ? body.password : "";
  const invalid = () => json({ error: "invalid_credentials" }, 401);
  if (!usernamePattern.test(username) || !password || password.length > 1024) return invalid();

  const clients = createAccountClients();
  if (!clients) return json({ error: "account_service_unavailable" }, 503);
  const { data: globalAllowed } = await clients.admin.rpc("consume_account_request", { p_bucket: "login", p_limit: 120 });
  if (globalAllowed !== true) return invalid();
  const { data: allowed } = await clients.admin.rpc("consume_account_request", { p_bucket: `login:${username}`, p_limit: 12 });
  if (allowed !== true) return invalid();

  const { data: email } = await clients.admin.rpc("resolve_username_email", { p_username: username });
  // Submit an Auth request for unknown usernames too so the response shape and
  // request path do not expose whether a recovery email was found.
  const { data, error } = await clients.auth.auth.signInWithPassword({
    email: typeof email === "string" && email ? email : `${username}@no-account.invalid`,
    password,
  });
  if (error || !data.session || typeof email !== "string" || !email) return invalid();
  return json({ access_token: data.session.access_token, refresh_token: data.session.refresh_token });
}));
