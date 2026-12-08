import { accountHandler, createAccountClients } from "../_shared/account.ts";

Deno.serve(accountHandler(async (request, json) => {
  const token = request.headers.get("Authorization")?.match(/^Bearer (\S+)$/i)?.[1];
  if (!token) return json({ error: "unauthorized" }, 401);
  const clients = createAccountClients();
  if (!clients) return json({ error: "account_service_unavailable" }, 503);
  const { data: { user }, error } = await clients.auth.auth.getUser(token);
  if (error || !user) return json({ error: "unauthorized" }, 401);
  const { error: deleteError } = await clients.admin.auth.admin.deleteUser(user.id);
  if (deleteError) return json({ error: "account_deletion_failed" }, 500);
  return json({ ok: true });
}));
