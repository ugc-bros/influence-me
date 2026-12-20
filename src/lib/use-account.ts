"use client";

import { useMemo, useSyncExternalStore } from "react";
import type { Workspace } from "./campaigns";
import { getAmplifyBrowserClient, isAmplifyBackendConfigured } from "./amplify-client";

export type Account =
  | { kind: "loading" | "error" | "signed-out" | "demo" }
  | { kind: "signed-in"; id: string; email?: string };

function subscribe(notify: () => void) {
  const auth = getAmplifyBrowserClient()?.auth;
  if (!auth) return () => {};
  return auth.$store.subscribe(notify);
}

function snapshot() {
  return getAmplifyBrowserClient()?.auth.$store.get();
}

export function useAccount(): Account {
  const state = useSyncExternalStore(subscribe, snapshot, () => undefined);
  const id = state?.data?.user.id;
  const email = state?.data?.user.email;
  const pending = !state || state.isPending;
  const failed = Boolean(state?.error);
  // SDK reads can notify the session store even when the account is unchanged.
  // Reload private data only when identity or session availability changes.
  return useMemo<Account>(() => {
    if (!isAmplifyBackendConfigured()) {
      const partial = process.env.AMPLIFY_BACKEND_URL || process.env.AMPLIFY_BACKEND_PUBLISHABLE_KEY;
      return { kind: partial ? "error" : "demo" };
    }
    if (pending) return { kind: "loading" };
    if (failed) return { kind: "error" };
    return id ? { kind: "signed-in", id, email } : { kind: "signed-out" };
  }, [id, email, pending, failed]);
}

export function campaignWorkspace(account: Account): Workspace {
  if (account.kind === "demo") return { kind: "demo", storage: window.localStorage };
  const client = getAmplifyBrowserClient();
  if (account.kind !== "signed-in" || !client) throw new Error("Sign in to access campaigns.");
  return { kind: "amplify", client, ownerId: account.id };
}
