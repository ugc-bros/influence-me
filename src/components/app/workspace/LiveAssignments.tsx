"use client";

import Link from "next/link";
import { useState } from "react";
import { ArrowLeft, LockKeyhole, RefreshCw } from "lucide-react";
import { useLocale } from "@/lib/i18n";
import { useAccount, type Account } from "@/lib/use-account";
import { WorkspaceData } from "./AssignmentWorkspace";
import styles from "./workspace.module.css";

// Private assignments inside the app shell for a signed-in account. Brands
// review them from Reviews; creators upload from Campaign Videos.
export function LiveAssignments({
  account,
  id,
  basePath,
  title,
}: {
  account: Extract<Account, { kind: "signed-in" }>;
  id?: string;
  basePath: string;
  title?: string;
}) {
  const [locale] = useLocale();
  const es = locale === "es";
  const [reload, setReload] = useState(0);

  return (
    <div className={styles.embedded}>
      <div className={styles.topBar}>
        {id ? (
          <Link className={styles.backLink} href={basePath} transitionTypes={["nav-back"]}>
            <ArrowLeft size={16} aria-hidden="true" />
            <span>{title ?? (es ? "Asignaciones" : "Assignments")}</span>
          </Link>
        ) : (
          <span />
        )}
        <button
          type="button"
          className={styles.refreshButton}
          onClick={() => setReload((value) => value + 1)}
        >
          <RefreshCw size={15} aria-hidden="true" />
          <span>{es ? "Actualizar" : "Refresh"}</span>
        </button>
      </div>
      <WorkspaceData
        key={JSON.stringify([account.id, id, reload])}
        account={account}
        id={id}
        basePath={basePath}
        title={title}
      />
    </div>
  );
}

// One assignment opened from Reviews or Campaign Videos.
export function LiveAssignmentPage({
  id,
  basePath,
  title,
}: {
  id: string;
  basePath: string;
  title: string;
}) {
  const [locale] = useLocale();
  const es = locale === "es";
  const account = useAccount();

  if (account.kind === "signed-in") {
    return <LiveAssignments account={account} id={id} basePath={basePath} title={title} />;
  }
  if (account.kind === "loading") {
    return (
      <p role="status" className={styles.loadingText}>
        {es ? "Cargando la asignación..." : "Loading the assignment..."}
      </p>
    );
  }
  return (
    <section className={styles.statusCard}>
      <span className={styles.statusIcon} aria-hidden="true">
        <LockKeyhole size={22} />
      </span>
      <h1>{es ? "Asignación privada" : "Private assignment"}</h1>
      <p>
        {account.kind === "demo"
          ? es
            ? "Las asignaciones privadas necesitan Amplify. En la demo se usan entregas de ejemplo."
            : "Private assignments need Amplify. The demo uses sample submissions instead."
          : es
            ? "Inicia sesión para ver esta asignación."
            : "Sign in to view this assignment."}
      </p>
      <Link className={styles.textLink} href={account.kind === "demo" ? basePath : "/login"}>
        {account.kind === "demo" ? title : es ? "Iniciar sesión" : "Sign in"}
      </Link>
    </section>
  );
}
