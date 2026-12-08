import { createClient } from "https://esm.sh/@supabase/supabase-js@2";

export const usernamePattern = /^[a-z0-9_-]{3,24}$/;
const configuredOrigins = Deno.env.get("ACCOUNT_ALLOWED_ORIGINS") ??
  "https://jp.davidbelesp.com,http://localhost:5173,http://127.0.0.1:5173";
const allowedOrigins = new Set(configuredOrigins.split(",").map((origin) => origin.trim()));

export const createAccountClients = () => {
  const url = Deno.env.get("SUPABASE_URL");
  const adminKey = Deno.env.get("SUPABASE_SERVICE_ROLE_KEY");
  const anonKey = Deno.env.get("SUPABASE_ANON_KEY");
  if (!url || !adminKey || !anonKey) return null;
  const options = { auth: { autoRefreshToken: false, persistSession: false } };
  return { admin: createClient(url, adminKey, options), auth: createClient(url, anonKey, options) };
};

export const readAccountJson = async (request: Request): Promise<Record<string, unknown> | null> => {
  // Bound allocation even when the caller uses chunked transfer encoding.
  try {
    const reader = request.body?.getReader();
    if (!reader) return null;
    const decoder = new TextDecoder();
    let size = 0;
    let input = "";
    while (true) {
      const result = await reader.read();
      if (result.done) break;
      size += result.value.byteLength;
      if (size > 4096) { await reader.cancel(); return null; }
      input += decoder.decode(result.value, { stream: true });
    }
    const value: unknown = JSON.parse(input + decoder.decode());
    return value !== null && typeof value === "object" && !Array.isArray(value) ? value as Record<string, unknown> : null;
  } catch { return null; }
};

export const accountHandler = (
  handler: (request: Request, json: (body: object, status?: number) => Response) => Promise<Response>,
) => async (request: Request) => {
  const origin = request.headers.get("Origin");
  const headers = new Headers({
    "Content-Type": "application/json",
    "Cache-Control": "no-store",
    "Vary": "Origin",
    "Access-Control-Allow-Headers": "authorization, x-client-info, apikey, content-type",
    "Access-Control-Allow-Methods": "POST, OPTIONS",
  });
  const json = (body: object, status = 200) => Response.json(body, { status, headers });
  if (origin && !allowedOrigins.has(origin)) return json({ error: "origin_not_allowed" }, 403);
  if (origin) headers.set("Access-Control-Allow-Origin", origin);
  if (request.method === "OPTIONS") return new Response(null, { status: 204, headers });
  if (request.method !== "POST") return json({ error: "method_not_allowed" }, 405);
  try {
    return await handler(request, json);
  } catch {
    return json({ error: "account_service_unavailable" }, 503);
  }
};
