"use client";

import { useCallback, useEffect, useState } from "react";
import {
  listCampaigns,
  readCampaign,
  type Campaign,
  type CampaignSummary,
  type Workspace,
} from "./campaigns";
import { campaignWorkspace, useAccount, type Account } from "./use-account";

export type SavedState<T> =
  | { status: "loading" }
  | { status: "signed-out" }
  | { status: "error" }
  | { status: "ready"; data: T };

function identity(account: Account): string {
  return account.kind === "signed-in" ? `in:${account.id}` : account.kind;
}

// Reads saved campaigns from the account's workspace: this browser in demo
// mode, the user's private Amplify rows once signed in.
function useWorkspaceQuery<T>(
  key: string,
  run: (store: Workspace) => Promise<T>,
) {
  const account = useAccount();
  const [attempt, setAttempt] = useState(0);
  const [result, setResult] = useState<{
    key: string;
    value: T | { failed: true };
  } | null>(null);
  const loadable = account.kind === "demo" || account.kind === "signed-in";
  const fullKey = `${identity(account)}|${key}|${attempt}`;

  useEffect(() => {
    if (!loadable) return;
    let active = true;
    Promise.resolve()
      .then(() => run(campaignWorkspace(account)))
      .then(
        (value) => {
          if (active) setResult({ key: fullKey, value });
        },
        () => {
          if (active) setResult({ key: fullKey, value: { failed: true } });
        },
      );
    return () => {
      active = false;
    };
  }, [account, fullKey, loadable, run]);

  let state: SavedState<T>;
  if (account.kind === "signed-out") state = { status: "signed-out" };
  else if (account.kind === "error") state = { status: "error" };
  else if (!loadable || result?.key !== fullKey) state = { status: "loading" };
  else if (
    result.value !== null &&
    typeof result.value === "object" &&
    "failed" in result.value
  ) {
    state = { status: "error" };
  } else state = { status: "ready", data: result.value as T };

  const retry = useCallback(() => setAttempt((n) => n + 1), []);
  return { account, state, retry };
}

export function useSavedCampaigns() {
  return useWorkspaceQuery<CampaignSummary[]>("list", listCampaigns);
}

export function useSavedCampaign(id: string) {
  const run = useCallback((store: Workspace) => readCampaign(store, id), [id]);
  return useWorkspaceQuery<Campaign | null>(`campaign:${id}`, run);
}
