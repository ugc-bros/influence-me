"use client";

import Link from "next/link";
import { useEffect, useState } from "react";
import type { Campaign } from "@/lib/campaigns";
import { assignCreator, getProfile } from "@/lib/deliverables";
import { campaignWorkspace, type Account } from "@/lib/use-account";

export function AssignCreator({ account, campaign }: { account: Account; campaign: Campaign }) {
  const [role, setRole] = useState<"brand" | "creator" | "error">();
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState(false);
  const [assignedId, setAssignedId] = useState("");

  useEffect(() => {
    const store = campaignWorkspace(account);
    if (store.kind !== "amplify") return;
    let active = true;
    getProfile(store).then((p) => {
      if (active) setRole(p.role);
    }).catch(() => { if (active) setRole("error"); });
    return () => { active = false; };
  }, [account]);

  async function assign(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const store = campaignWorkspace(account);
    if (busy || store.kind !== "amplify") return;
    const form = new FormData(event.currentTarget);
    setBusy(true);
    setError(false);
    try {
      setAssignedId(await assignCreator(store, campaign, String(form.get("code")), String(form.get("label"))));
    } catch {
      setError(true);
    } finally {
      setBusy(false);
    }
  }

  if (role === "error") return <p role="alert">Unable to load your profile. Please reload.</p>;
  if (role !== "brand") return null;
  return (
    <section className="border-t border-line pt-4 space-y-3">
      <h2 className="text-lg font-display font-bold">Assign a creator</h2>
      {assignedId ? (
        <>
          <p className="text-paid" role="status">Brief shared with the creator.</p>
          <Link className="btn btn-accent w-full" href={`/deliverables/workspace/${assignedId}`}>Open assignment</Link>
          <button className="text-action font-semibold" onClick={() => setAssignedId("")}>Assign another creator</button>
        </>
      ) : (
        <form onSubmit={assign} className="space-y-3">
          <p className="text-xs text-ink-muted">Ask the creator for their code in My assignments. They will see the label and a copy of this brief. Your budget stays private.</p>
          <label className="block font-semibold">Creator label
            <input name="label" placeholder="e.g. Alex" required maxLength={80}
              className="block w-full mt-1 rounded-md border border-line p-2 font-normal" />
          </label>
          <label className="block font-semibold">Creator code
            <input name="code" required autoComplete="off" placeholder="Paste code"
              className="block w-full mt-1 rounded-md border border-line p-2 font-normal" />
          </label>
          {error && <p role="alert" className="text-error">Could not assign. Check the code and existing assignments, then retry.</p>}
          <button disabled={busy} className="btn btn-accent w-full">{busy ? "Sharing…" : "Share brief"}</button>
        </form>
      )}
      <Link className="block text-action font-semibold" href="/deliverables/workspace">My assignments →</Link>
    </section>
  );
}
