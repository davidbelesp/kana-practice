import { useSyncExternalStore } from "react";
import { supabase } from "./supabaseClient";
import { LinksRepository, type LinksGateway } from "../utils/linksRepository";
import { isUsefulLink } from "../utils/usefulLinks";
import type { UsefulLink } from "../types/UsefulLink";

const fromRows = (rows: Record<string, unknown>[]): UsefulLink[] => {
  const links = rows.map((row) => ({ id: row.id, url: row.url, name: row.name, description: row.description, color: row.color, icon: row.icon, tag: row.tag, createdAt: row.created_at, updatedAt: row.updated_at }));
  if (!links.every(isUsefulLink)) throw new Error("sync");
  return links;
};
const gateway: LinksGateway = {
  async read(userId) {
    if (!supabase) throw new Error("sync");
    const { data, error } = await supabase.from("user_links").select("*").eq("user_id", userId).is("deleted_at", null).order("created_at");
    if (error) throw new Error("sync");
    return fromRows(data ?? []);
  },
  async mutate(userId, action, links) {
    if (!supabase) throw new Error("sync");
    // The RPC additionally checks this expected owner against the authenticated JWT.
    const { data, error } = await supabase.rpc("mutate_user_links", { p_user_id: userId, p_action: action, p_links: links });
    if (error) throw new Error(error.message.includes("links_limit") ? "limit" : error.message.includes("link_missing") ? "missing" : "sync");
    return fromRows(data ?? []);
  },
};
export const usefulLinksRepository = new LinksRepository({
  getItem: (key) => window.localStorage.getItem(key),
  setItem: (key, value) => window.localStorage.setItem(key, value),
  removeItem: (key) => window.localStorage.removeItem(key),
}, gateway, () => navigator.onLine);

window.addEventListener("storage", (event) => usefulLinksRepository.invalidateStorage(event.key));

export const useUsefulLinks = (userId: string | null) => useSyncExternalStore(
  usefulLinksRepository.subscribe,
  () => usefulLinksRepository.getSnapshot(userId),
);
