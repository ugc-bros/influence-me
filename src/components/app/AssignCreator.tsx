"use client";

import Link from "next/link";
import { useEffect, useState } from "react";
import { ArrowRight, CheckCircle2, UserPlus } from "lucide-react";
import type { Campaign } from "@/lib/campaigns";
import { assignCreator, getProfile } from "@/lib/deliverables";
import { useLocale } from "@/lib/i18n";
import { campaignWorkspace, type Account } from "@/lib/use-account";
import { Alert, OnsetButton, OnsetButtonLink } from "@/components/ui";
import styles from "./AssignCreator.module.css";

// Shares a saved brief with one creator through their private creator code.
// Only a signed-in brand account can assign; the creator then uploads in
// the private assignment workspace.
export function AssignCreator({
  account,
  campaign,
}: {
  account: Account;
  campaign: Campaign;
}) {
  const [locale] = useLocale();
  const es = locale === "es";
  const [role, setRole] = useState<"brand" | "creator" | "error">();
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState(false);
  const [assignedId, setAssignedId] = useState("");

  useEffect(() => {
    if (account.kind !== "signed-in") return;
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

  const head = (
    <div className={styles.head}>
      <span className={styles.icon} aria-hidden="true">
        <UserPlus size={17} />
      </span>
      <div>
        <h2>{es ? "Asignar un creador" : "Assign a creator"}</h2>
        <p>
          {es
            ? "Comparte este brief en privado con su código de creador."
            : "Share this brief privately using their creator code."}
        </p>
      </div>
    </div>
  );

  if (account.kind !== "signed-in") {
    return (
      <section className={styles.card}>
        {head}
        <p className={styles.note}>
          {es
            ? "En la demo el brief solo se guarda en este navegador. Para asignarlo a un creador, entra con una cuenta de marca."
            : "In the demo this brief lives only in this browser. Sign in with a brand account to assign it to a creator."}
        </p>
      </section>
    );
  }
  if (role === "error") {
    return (
      <section className={styles.card}>
        {head}
        <Alert tone="error">
          {es
            ? "No se pudo cargar tu perfil. Recarga la página."
            : "Unable to load your profile. Please reload."}
        </Alert>
      </section>
    );
  }
  if (role !== "brand") return null;

  return (
    <section className={styles.card}>
      {head}
      {assignedId ? (
        <div className={styles.done}>
          <p className={styles.success} role="status">
            <CheckCircle2 size={16} aria-hidden="true" />
            <span>
              {es ? "Brief compartido con el creador." : "Brief shared with the creator."}
            </span>
          </p>
          <OnsetButtonLink
            href={`/app/brand/reviews/${assignedId}`}
            variant="primary"
            fullWidth
            transitionTypes={["nav-forward"]}
          >
            {es ? "Abrir asignación" : "Open assignment"}
          </OnsetButtonLink>
          <button
            type="button"
            className={styles.textLink}
            onClick={() => setAssignedId("")}
          >
            {es ? "Asignar otro creador" : "Assign another creator"}
          </button>
        </div>
      ) : (
        <form onSubmit={assign} className={styles.form}>
          <label className={styles.field}>
            <span>{es ? "Nombre del creador" : "Creator label"}</span>
            <input
              name="label"
              placeholder={es ? "p. ej. Alex" : "e.g. Alex"}
              required
              maxLength={80}
              className={styles.input}
            />
          </label>
          <label className={styles.field}>
            <span>{es ? "Código del creador" : "Creator code"}</span>
            <input
              name="code"
              required
              autoComplete="off"
              placeholder={es ? "Pega el código" : "Paste code"}
              className={styles.input}
            />
          </label>
          <p className={styles.note}>
            {es
              ? "El creador ve su nombre y una copia del brief. Tu presupuesto sigue privado."
              : "The creator sees the label and a copy of this brief. Your budget stays private."}
          </p>
          {error && (
            <Alert tone="error">
              {es
                ? "No se pudo asignar. Revisa el código y las asignaciones existentes."
                : "Could not assign. Check the code and existing assignments, then retry."}
            </Alert>
          )}
          <OnsetButton type="submit" variant="primary" fullWidth disabled={busy}>
            {busy ? (es ? "Compartiendo..." : "Sharing...") : es ? "Compartir brief" : "Share brief"}
          </OnsetButton>
        </form>
      )}
      <Link
        className={styles.textLink}
        href="/app/brand/reviews"
        transitionTypes={["nav-forward"]}
      >
        <span>{es ? "Ver entregas en Revisiones" : "See submissions in Reviews"}</span>
        <ArrowRight size={14} aria-hidden="true" />
      </Link>
    </section>
  );
}
