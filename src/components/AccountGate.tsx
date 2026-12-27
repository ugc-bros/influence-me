"use client";

import { useEffect, useRef, useState } from "react";
import { useQueryClient, type QueryClient } from "@tanstack/react-query";
import { getAmplifyBrowserClient } from "@/lib/amplify-client";
import { callApi, meQuery } from "@/lib/api-client";
import { useAccount } from "@/lib/use-account";

type Terms = { template_version_id: string; version: number; content: string };

/**
 * Runs on every page once someone is signed in. It registers a new account, ends a session
 * the API no longer accepts, and asks for the current terms before anything else.
 */
export function AccountGate() {
  const account = useAccount();
  return account.kind === "signed-in" ? <Gate key={account.id} userId={account.id} /> : null;
}

async function pendingTerms(queryClient: QueryClient, userId: string): Promise<Terms | null> {
  const client = getAmplifyBrowserClient();
  const me = await queryClient.fetchQuery(meQuery(userId));
  if (me.code === "unauthenticated") {
    await client?.auth.signOut();
    return null;
  }
  const terms = await callApi<Terms>("/api/v1/terms");
  if (!client || !terms.data) return null;
  const accepted = await client.from("terms_acceptances").select("id")
    .eq("user_id", userId).eq("template_version_id", terms.data.template_version_id).limit(1);
  return accepted.error || accepted.data.length ? null : terms.data;
}

function Gate({ userId }: { userId: string }) {
  const queryClient = useQueryClient();
  const dialog = useRef<HTMLDialogElement>(null);
  const [terms, setTerms] = useState<Terms | null>(null);
  const [agreed, setAgreed] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    let current = true;
    // Without an answer the page still works: the API and the row policies hold the block.
    pendingTerms(queryClient, userId).then((found) => { if (current) setTerms(found); }, () => {});
    return () => { current = false; };
  }, [queryClient, userId]);

  useEffect(() => {
    if (terms && !dialog.current?.open) dialog.current?.showModal();
  }, [terms]);

  async function accept(e: React.FormEvent) {
    e.preventDefault();
    if (!terms) return;
    setBusy(true);
    setError(null);
    try {
      const saved = await callApi("/api/v1/me/terms-acceptances", { template_version_id: terms.template_version_id });
      if (!saved.code) {
        // The page loaded its data while the account was blocked.
        window.location.reload();
        return;
      }
      if (saved.code === "terms_outdated") {
        setAgreed(false);
        setTerms(await pendingTerms(queryClient, userId));
        setError("The terms have changed. Read the new version to continue.");
      } else setError("Could not save your acceptance. Please try again.");
    } catch {
      setError("Could not save your acceptance. Please try again.");
    }
    setBusy(false);
  }

  if (!terms) return null;
  return (
    <dialog ref={dialog} onCancel={(e) => e.preventDefault()} aria-labelledby="terms-title"
      className="m-auto w-[min(42rem,calc(100vw-2rem))] rounded-xl bg-surface p-6 text-ink backdrop:bg-ink/60">
      <form onSubmit={accept} className="space-y-4">
        <h2 id="terms-title" className="font-display text-2xl font-extrabold">Terms of service</h2>
        <p className="text-sm text-ink-muted">Read and accept version {terms.version} to continue.</p>
        <div tabIndex={0} role="region" aria-label="Terms text"
          className="max-h-[50vh] overflow-y-auto whitespace-pre-wrap rounded-md border border-line p-4 text-sm">
          {terms.content}
        </div>
        <label className="flex items-start gap-2 text-sm">
          <input type="checkbox" required checked={agreed} onChange={(e) => setAgreed(e.target.checked)} className="mt-0.5" />
          I have read and accept the terms.
        </label>
        {error && <p role="alert" className="rounded-md bg-error-bg px-3 py-2 text-sm text-error">{error}</p>}
        <div className="flex flex-wrap gap-2">
          <button type="submit" disabled={busy} className="btn btn-primary">{busy ? "Please wait..." : "Accept and continue"}</button>
          <button type="button" disabled={busy} className="btn btn-secondary"
            onClick={() => void getAmplifyBrowserClient()?.auth.signOut()}>
            Sign out
          </button>
        </div>
      </form>
    </dialog>
  );
}
