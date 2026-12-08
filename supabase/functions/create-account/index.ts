import { accountHandler, createAccountClients, readAccountJson, usernamePattern } from "../_shared/account.ts";

Deno.serve(accountHandler(async (request, json) => {
  const body = await readAccountJson(request);
  const username = typeof body?.username === "string" ? body.username.trim().toLowerCase() : "";
  const email = typeof body?.recoveryEmail === "string" ? body.recoveryEmail.trim() : "";
  const password = typeof body?.password === "string" ? body.password : "";
  if (!usernamePattern.test(username) || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email) || email.length > 254
    || password.length < 8 || password.length > 1024) {
    return json({ error: "invalid_account_details" }, 400);
  }

  const clients = createAccountClients();
  if (!clients) return json({ error: "account_service_unavailable" }, 503);
  const { admin } = clients;
  const { data: globallyAllowed, error: limitError } = await admin.rpc("consume_account_request", { p_bucket: "enroll", p_limit: 45 });
  if (limitError) return json({ error: "database_not_ready" }, 503);
  if (globallyAllowed !== true) return json({ error: "signup_rate_limited" }, 429);

  const profile = await admin.from("profiles").select("user_id").eq("username", username).maybeSingle();
  if (profile.error) return json({ error: "database_not_ready" }, 503);
  if (profile.data) return json({ error: "username_taken" }, 400);

  const created = await admin.auth.admin.createUser({ email, password, email_confirm: true, user_metadata: { username } });
  if (created.error || !created.data.user) return json({ error: "account_creation_unavailable" }, 400);
  const userId = created.data.user.id;
  const { error: registrationError } = await admin.rpc("register_account_profile", {
    p_user_id: userId, p_username: username,
  });
  if (!registrationError) return json({ ok: true });

  const rollback = await admin.auth.admin.deleteUser(userId);
  if (rollback.error) {
    console.error("Could not roll back an unactivated account", userId);
    return json({ error: "account_creation_unavailable" }, 503);
  }
  return registrationError.code === "23505"
    ? json({ error: "username_taken" }, 409)
    : json({ error: "database_not_ready" }, 503);
}));
