"use client";

import Link from "next/link";
import { useEffect, useState } from "react";
import type { Campaign } from "@/lib/campaigns";
import { assignCreator, getProfile } from "@/lib/deliverables";
import { campaignWorkspace, type Account } from "@/lib/use-account";
import { Alert, OnsetButton, OnsetButtonLink } from "@/components/ui";
import styles from "./campaigns.module.css";

export function AssignCreator({
  account,
  campaign,
}: {
  account: Account;
  campaign: Campaign;
}) {
  const [role, setRole] = useState<"brand" | "creator" | "error">();
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState(false);
  const [assignedId, setAssignedId] = useState("");

  useEffect(() => {
    const store = campaignWorkspace(account);
    if (store.kind !== "amplify") return;
    let active = true;
    getProfile(store)
      .then((p) => {
        if (active) setRole(p.role);
      })
      .catch(() => {
        if (active) setRole("error");
      });
    return () => {
      active = false;
    };
  }, [account]);

  async function assign(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const store = campaignWorkspace(account);
    if (busy || store.kind !== "amplify") return;
    const form = new FormData(event.currentTarget);
    setBusy(true);
    setError(false);
    try {
      setAssignedId(
        await assignCreator(
          store,
          campaign,
          String(form.get("code")),
          String(form.get("label")),
        ),
      );
    } catch {
      setError(true);
    } finally {
      setBusy(false);
    }
  }

  if (role === "error") {
    return (
      <Alert tone="error">Unable to load your profile. Please reload.</Alert>
    );
  }
  if (role !== "brand") return null;

  return (
    <section className={styles.assignSection}>
      <h2 className={styles.assignTitle}>Assign a creator</h2>
      {assignedId ? (
        <>
          <Alert tone="success">Brief shared with the creator.</Alert>
          <OnsetButtonLink
            href={`/deliverables/workspace/${assignedId}`}
            variant="primary"
            fullWidth
            transitionTypes={["nav-forward"]}
          >
            Open assignment
          </OnsetButtonLink>
          <button
            type="button"
            className={styles.textLink}
            onClick={() => setAssignedId("")}
          >
            Assign another creator
          </button>
        </>
      ) : (
        <form onSubmit={assign} className={styles.assignForm}>
          <p className={styles.assignHint}>
            Ask the creator for their code in My assignments. They will see the
            label and a copy of this brief. Your budget stays private.
          </p>
          <label className={styles.assignField}>
            <span>Creator label</span>
            <input
              name="label"
              placeholder="e.g. Alex"
              required
              maxLength={80}
              className={styles.assignInput}
            />
          </label>
          <label className={styles.assignField}>
            <span>Creator code</span>
            <input
              name="code"
              required
              autoComplete="off"
              placeholder="Paste code"
              className={styles.assignInput}
            />
          </label>
          {error && (
            <Alert tone="error">
              Could not assign. Check the code and existing assignments, then
              retry.
            </Alert>
          )}
          <OnsetButton type="submit" variant="primary" fullWidth disabled={busy}>
            {busy ? "Sharing..." : "Share brief"}
          </OnsetButton>
        </form>
      )}
      <Link
        className={styles.textLink}
        href="/deliverables/workspace"
        transitionTypes={["nav-forward"]}
      >
        My assignments →
      </Link>
    </section>
  );
}
