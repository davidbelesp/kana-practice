import { createContext, useCallback, useContext, useEffect, useMemo, useRef, useState, type ReactNode } from "react";
import type { User } from "@supabase/supabase-js";
import type { GrammarCompletion, LearningSession, ProgressItem } from "../types/Progress";
import { getGuestProgressSnapshot, getProgressSnapshot, replaceProgressSnapshot, clearPendingProgressSync, exportProgress, clearLocalProgress, notifyProgressSnapshotChanged } from "../utils/progressRepository";
import { mergeProgressSnapshots } from "../utils/progressSync";
import { isSupabaseConfigured, supabase } from "../services/supabaseClient";
import { getLearningOwner, readLearningValue, removeLearningValue, setLearningOwner, writeLearningValue } from "../utils/learningStorage";
import { usefulLinksRepository } from "../services/usefulLinksService";

export type SyncStatus = "offline" | "idle" | "syncing" | "synced" | "error";

interface AccountContextValue {
  configured: boolean;
  user: User | null;
  authReady: boolean;
  username: string | null;
  syncStatus: SyncStatus;
  lastSyncedAt?: number;
  error?: string;
  createAccount: (input: { username: string; recoveryEmail: string; password: string }) => Promise<{ error?: string }>;
  login: (username: string, password: string) => Promise<{ error?: string }>;
  signOut: () => Promise<void>;
  syncNow: () => Promise<void>;
  importGuestProgress: () => void;
  exportAccountData: () => Promise<void>;
  deleteCloudAccount: () => Promise<{ error?: string }>;
}

const AccountContext = createContext<AccountContextValue | null>(null);

const toItemRow = (userId: string, item: ProgressItem) => ({
  user_id: userId,
  domain: item.domain,
  item_id: item.itemId,
  correct: item.correct,
  incorrect: item.incorrect,
  streak: item.streak,
  mastery_score: item.masteryScore,
  mastered: item.mastered ?? false,
  last_trained_at: item.lastTrainedAt ? new Date(item.lastTrainedAt).toISOString() : null,
  mastered_at: item.masteredAt ? new Date(item.masteredAt).toISOString() : null,
});

const fromItemRow = (row: Record<string, unknown>): ProgressItem => ({
  domain: row.domain as ProgressItem["domain"],
  itemId: String(row.item_id),
  correct: Number(row.correct ?? 0),
  incorrect: Number(row.incorrect ?? 0),
  streak: Number(row.streak ?? 0),
  masteryScore: Number(row.mastery_score ?? 0),
  mastered: row.mastered === undefined
    ? Number(row.mastery_score ?? 0) >= 100
    : Boolean(row.mastered),
  lastTrainedAt: row.last_trained_at ? Date.parse(String(row.last_trained_at)) : undefined,
  masteredAt: row.mastered_at ? Date.parse(String(row.mastered_at)) : undefined,
});

const toSessionRow = (userId: string, session: LearningSession) => ({
  id: session.id,
  user_id: userId,
  domain: session.domain,
  mode: session.mode,
  source: session.source ?? null,
  started_at: new Date(session.startedAt).toISOString(),
  completed_at: new Date(session.completedAt).toISOString(),
  total: session.total,
  correct: session.correct,
  incorrect: session.incorrect,
  accuracy: session.accuracy,
});

const fromSessionRow = (row: Record<string, unknown>): LearningSession => ({
  id: String(row.id),
  domain: row.domain as LearningSession["domain"],
  mode: String(row.mode),
  source: row.source ? String(row.source) : undefined,
  startedAt: Date.parse(String(row.started_at)),
  completedAt: Date.parse(String(row.completed_at)),
  total: Number(row.total ?? 0),
  correct: Number(row.correct ?? 0),
  incorrect: Number(row.incorrect ?? 0),
  accuracy: Number(row.accuracy ?? 0),
});

const toGrammarCompletionRow = (userId: string, completion: GrammarCompletion) => ({
  user_id: userId,
  track_id: completion.trackId,
  lesson_id: completion.lessonId,
  part_id: completion.partId,
  completed_at: new Date(completion.completedAt).toISOString(),
});

const fromGrammarCompletionRow = (row: Record<string, unknown>): GrammarCompletion => {
  const completedAt = Date.parse(String(row.completed_at ?? ""));
  return {
    trackId: String(row.track_id),
    lessonId: String(row.lesson_id),
    partId: String(row.part_id),
    completedAt: Number.isFinite(completedAt) ? completedAt : 0,
  };
};

export const AccountProvider = ({ children }: { children: ReactNode }) => {
  const [user, setUser] = useState<User | null>(null);
  const [authReady, setAuthReady] = useState(!isSupabaseConfigured);
  const [username, setUsername] = useState<string | null>(null);
  const [syncStatus, setSyncStatus] = useState<SyncStatus>(isSupabaseConfigured ? "idle" : "offline");
  const [lastSyncedAt, setLastSyncedAt] = useState<number>();
  const [error, setError] = useState<string>();

  const activeSync = useRef<AbortController | null>(null);
  const activateUser = useCallback((nextUser: User | null) => {
    const nextOwner = nextUser?.id ?? null;
    if (getLearningOwner() !== nextOwner) {
      activeSync.current?.abort();
      activeSync.current = null;
      setLearningOwner(nextOwner);
      setUsername(null);
      setError(undefined);
      setLastSyncedAt(undefined);
      setSyncStatus(isSupabaseConfigured ? "idle" : "offline");
    }
    setUser(nextUser);
    setAuthReady(true);
  }, []);

  useEffect(() => {
    if (!supabase) return;
    let active = true;
    let receivedAuthEvent = false;
    supabase.auth.getSession().then(({ data }) => {
      if (active && !receivedAuthEvent) activateUser(data.session?.user ?? null);
    }).catch(() => {
      if (active && !receivedAuthEvent) activateUser(null);
    });
    const { data: listener } = supabase.auth.onAuthStateChange((_event, session) => {
      receivedAuthEvent = true;
      if (active) activateUser(session?.user ?? null);
    });
    return () => {
      active = false;
      listener.subscription.unsubscribe();
      activeSync.current?.abort();
      activeSync.current = null;
    };
  }, [activateUser]);

  const authenticatedId = user?.id;
  useEffect(() => {
    if (!supabase || !authenticatedId) return;
    const controller = new AbortController();
    void supabase.from("profiles").select("username").eq("user_id", authenticatedId)
      .abortSignal(controller.signal).maybeSingle().then(({ data }) => {
        if (!controller.signal.aborted && getLearningOwner() === authenticatedId) {
          setUsername(typeof data?.username === "string" ? data.username : null);
        }
      });
    return () => controller.abort();
  }, [authenticatedId]);

  const createAccount = useCallback<AccountContextValue["createAccount"]>(async ({ username: requestedUsername, recoveryEmail, password }) => {
    if (!supabase) return { error: "auth.errors.notConfigured" };
    setError(undefined);
    const normalizedUsername = requestedUsername.trim().toLowerCase();
    if (!/^[a-z0-9_-]{3,24}$/.test(normalizedUsername)) return { error: "auth.errors.invalidUsername" };
    if (password.length < 8) return { error: "auth.errors.passwordLength" };
    const email = recoveryEmail.trim();
    if (!email) return { error: "auth.errors.required" };
    const { error: functionError } = await supabase.functions.invoke("create-account", { body: { username: normalizedUsername, recoveryEmail: email, password } });
    if (functionError) {
      let serverCode = "";
      const response = (functionError as { context?: unknown }).context;
      if (response instanceof Response) {
        try {
          const payload = await response.clone().json() as { error?: string };
          serverCode = payload.error ?? "";
        } catch { /* Keep the generic message when the response is not JSON. */ }
      }
      if (serverCode === "username_taken") return { error: "auth.errors.usernameTaken" };
      if (serverCode === "signup_rate_limited") return { error: "auth.errors.signupRateLimited" };
      if (serverCode === "database_not_ready") return { error: "auth.errors.databaseNotReady" };
      return { error: "auth.errors.createFailed" };
    }
    const { data, error: signInError } = await supabase.auth.signInWithPassword({ email, password });
    if (signInError || !data.user) return { error: "auth.errors.signInAfterCreate" };
    activateUser(data.user);
    return {};
  }, [activateUser]);

  const login = useCallback(async (requestedUsername: string, password: string) => {
    if (!supabase) return { error: "auth.errors.notConfigured" };
    const username = requestedUsername.trim().toLowerCase();
    if (!/^[a-z0-9_-]{3,24}$/.test(username) || !password) return { error: "auth.errors.invalidLogin" };
    setError(undefined);
    const { data, error: loginError } = await supabase.functions.invoke<{
      access_token?: string; refresh_token?: string;
    }>("sign-in", { body: { username, password } });
    if (loginError || typeof data?.access_token !== "string" || typeof data.refresh_token !== "string") {
      return { error: "auth.errors.invalidLogin" };
    }
    const { data: session, error: sessionError } = await supabase.auth.setSession({
      access_token: data.access_token, refresh_token: data.refresh_token,
    });
    if (sessionError || !session.user) return { error: "auth.errors.invalidLogin" };
    activateUser(session.user);
    return {};
  }, [activateUser]);

  const signOut = useCallback(async () => {
    const result = await supabase?.auth.signOut({ scope: "local" });
    if (result?.error) { setError(result.error.message); return; }
    activateUser(null);
  }, [activateUser]);

  const userId = user?.id ?? null;
  const syncNow = useCallback(async () => {
    if (!supabase || userId === null || getLearningOwner() !== userId || activeSync.current) return;
    const client = supabase;
    const controller = new AbortController();
    const isCurrent = () => !controller.signal.aborted && getLearningOwner() === userId;
    activeSync.current = controller;
    setSyncStatus("syncing");
    setError(undefined);
    void usefulLinksRepository.refresh(userId).catch(() => undefined);

    try {
      const [items, sessions, grammar, settings] = await Promise.all([
        client.from("progress_items").select("*").eq("user_id", userId).abortSignal(controller.signal),
        client.from("learning_sessions").select("*").eq("user_id", userId).abortSignal(controller.signal),
        client.from("grammar_completions").select("*").eq("user_id", userId).abortSignal(controller.signal),
        client.from("user_settings").select("settings").eq("user_id", userId).abortSignal(controller.signal).maybeSingle(),
      ]);
      if (!isCurrent()) return;
      const readError = items.error ?? sessions.error ?? grammar.error ?? settings.error;
      if (readError) throw readError;

      // Apply remote progress before uploading. Local answers recorded during an
      // upload then build on this snapshot, and the response never replaces them.
      const merged = mergeProgressSnapshots(
        getProgressSnapshot(),
        (items.data ?? []).map(fromItemRow),
        (sessions.data ?? []).map(fromSessionRow),
        (grammar.data ?? []).map(fromGrammarCompletionRow),
      );
      replaceProgressSnapshot(merged, { emitChange: false });
      notifyProgressSnapshotChanged();

      const localSettings = readLearningValue("app_settings");
      if (localSettings === null && settings.data?.settings) {
        writeLearningValue("app_settings", JSON.stringify(settings.data.settings));
        window.dispatchEvent(new Event("kana-settings-restored"));
      }

      let changed: boolean;
      do {
        const uploaded = getProgressSnapshot();
        const uploadedSettings = readLearningValue("app_settings");
        const itemsToSave = Object.values(uploaded.items).map((item) => toItemRow(userId, item));
        const sessionsToSave = Object.values(uploaded.sessions).map((session) => toSessionRow(userId, session));
        const completionsToSave = Object.values(uploaded.grammarCompletions).map((completion) => toGrammarCompletionRow(userId, completion));
        let settingsPayload: unknown;
        try { settingsPayload = uploadedSettings ? JSON.parse(uploadedSettings) : undefined; } catch { /* use the remote settings until the user next saves preferences */ }

        const responses = await Promise.all([
          itemsToSave.length ? client.from("progress_items").upsert(itemsToSave, { onConflict: "user_id,domain,item_id" }).abortSignal(controller.signal) : null,
          sessionsToSave.length ? client.from("learning_sessions").upsert(sessionsToSave, { onConflict: "id" }).abortSignal(controller.signal) : null,
          completionsToSave.length ? client.from("grammar_completions").upsert(completionsToSave, { onConflict: "user_id,track_id,lesson_id,part_id" }).abortSignal(controller.signal) : null,
          settingsPayload && typeof settingsPayload === "object" && !Array.isArray(settingsPayload)
            ? client.from("user_settings").upsert({ user_id: userId, settings: settingsPayload, updated_at: new Date().toISOString() }, { onConflict: "user_id" }).abortSignal(controller.signal)
            : null,
        ]);
        if (!isCurrent()) return;
        const writeError = responses.find((response) => response?.error)?.error;
        if (writeError) throw writeError;
        changed = getProgressSnapshot() !== uploaded || readLearningValue("app_settings") !== uploadedSettings;
      } while (changed && isCurrent());
      if (!isCurrent()) return;
      clearPendingProgressSync();
      setLastSyncedAt(Date.now());
      setSyncStatus("synced");
    } catch (failure) {
      if (!isCurrent()) return;
      setSyncStatus("error");
      setError(failure && typeof failure === "object" && "message" in failure ? String(failure.message) : undefined);
    } finally {
      if (activeSync.current === controller) activeSync.current = null;
    }
  }, [userId]);

  const importGuestProgress = useCallback(() => {
    if (!userId || getLearningOwner() !== userId) return;
    const guest = getGuestProgressSnapshot();
    // Learning session IDs are globally unique in the existing cloud schema.
    const sessions = Object.values(guest.sessions).map((session) => ({
      ...session, id: `guest:${userId}:${session.id}`,
    }));
    replaceProgressSnapshot(mergeProgressSnapshots(
      getProgressSnapshot(), Object.values(guest.items), sessions, Object.values(guest.grammarCompletions),
    ));
  }, [userId]);

  useEffect(() => {
    if (!userId) return;
    const timer = window.setTimeout(() => { void syncNow(); }, 0);
    return () => window.clearTimeout(timer);
  }, [syncNow, userId]);
  useEffect(() => {
    const handleOnline = () => { if (userId) void syncNow(); };
    window.addEventListener("online", handleOnline);
    return () => window.removeEventListener("online", handleOnline);
  }, [syncNow, userId]);
  useEffect(() => {
    if (!userId) return undefined;
    let timer: number | undefined;
    const scheduleSync = () => {
      if (typeof navigator !== "undefined" && !navigator.onLine) return;
      if (timer) window.clearTimeout(timer);
      timer = window.setTimeout(() => { void syncNow(); }, 1200);
    };
    window.addEventListener("kana-progress-updated", scheduleSync);
    window.addEventListener("focus", scheduleSync);
    return () => {
      if (timer) window.clearTimeout(timer);
      window.removeEventListener("kana-progress-updated", scheduleSync);
      window.removeEventListener("focus", scheduleSync);
    };
  }, [syncNow, userId]);

  const exportAccountData = useCallback(async () => {
    const owner = user?.id ?? null;
    const progress = exportProgress();
    let usefulLinksFromCache = false;
    if (user) await usefulLinksRepository.refresh(user.id).catch(() => { usefulLinksFromCache = true; });
    if (getLearningOwner() !== owner) return;
    const usefulLinks = usefulLinksRepository.getSnapshot(owner).links;
    const blob = new Blob([JSON.stringify({ ...progress, usefulLinks, usefulLinksFromCache }, null, 2)], { type: "application/json" });
    const url = URL.createObjectURL(blob);
    const anchor = document.createElement("a"); anchor.href = url; anchor.download = `kana-progress-${new Date().toISOString().slice(0, 10)}.json`; anchor.click(); URL.revokeObjectURL(url);
  }, [user]);

  const deleteCloudAccount = useCallback(async () => {
    if (!supabase || !user) return { error: "No active account." };
    const { error: functionError } = await supabase.functions.invoke("delete-account");
    if (functionError) {
      setError("auth.errors.deleteFailed");
      return { error: "auth.errors.deleteFailed" };
    }
    if (getLearningOwner() !== user.id) return {};
    activeSync.current?.abort();
    clearLocalProgress();
    removeLearningValue("app_settings");
    usefulLinksRepository.clearCache(user.id);
    await supabase.auth.signOut({ scope: "local" });
    activateUser(null);
    return {};
  }, [activateUser, user]);

  const value = useMemo(() => ({ configured: isSupabaseConfigured, user, authReady, username, syncStatus, lastSyncedAt, error, createAccount, login, signOut, syncNow, importGuestProgress, exportAccountData, deleteCloudAccount }), [authReady, createAccount, deleteCloudAccount, error, exportAccountData, importGuestProgress, lastSyncedAt, login, signOut, syncNow, syncStatus, user, username]);
  return <AccountContext.Provider value={value}>{children}</AccountContext.Provider>;
};

export const useAccount = () => {
  const context = useContext(AccountContext);
  if (!context) throw new Error("useAccount must be used within AccountProvider");
  return context;
};
