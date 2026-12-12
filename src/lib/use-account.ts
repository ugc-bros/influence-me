"use client";

import { useSyncExternalStore } from "react";
import { getAmplifyBrowserClient, isAmplifyBackendConfigured } from "./amplify-client";

export type Account =
  | { kind: "loading" | "error" | "signed-out" | "demo" }
  | { kind: "signed-in"; id: string; email?: string };

function subscribe(notify: () => void) {
  const auth = getAmplifyBrowserClient()?.auth;
  if (!auth) return () => {};
  const unsubscribe = auth.$store.subscribe(notify);
  void auth.refetch();
  return unsubscribe;
}

function snapshot() {
  return getAmplifyBrowserClient()?.auth.$store.get();
}

export function useAccount(): Account {
  const state = useSyncExternalStore(subscribe, snapshot, () => undefined);
  if (!isAmplifyBackendConfigured()) {
    // Never write private drafts to demo storage on partial configuration.
    const partial = process.env.AMPLIFY_BACKEND_URL || process.env.AMPLIFY_BACKEND_PUBLISHABLE_KEY;
    return { kind: partial ? "error" : "demo" };
  }
  if (!state || state.isPending) return { kind: "loading" };
  if (state.error) return { kind: "error" };
  if (!state.data) return { kind: "signed-out" };
  const { id, email } = state.data.user;
  return { kind: "signed-in", id, email };
}
