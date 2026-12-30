"use client";

import { useId, useState } from "react";
import Link from "next/link";
import { ArrowUpRight, Check, Copy, Pencil } from "lucide-react";
import type { Text } from "@/lib/creator-onboarding";
import { useLocale } from "@/lib/i18n";
import styles from "./CreatorDashboard.module.css";

/**
 * Why the public page is not offered yet. Suspended and banned profiles get no promise of
 * activation.
 */
const unpublished: Record<string, Text> = {
  onboarding: [
    "Your public page will be published once your profile is active.",
    "Tu página pública se publicará cuando tu perfil esté activo.",
  ],
  in_review: [
    "Your profile is under review. Your public page will be published once it is active.",
    "Tu perfil está en revisión. Tu página pública se publicará cuando esté activo.",
  ],
  suspended: [
    "Your profile is suspended, so your public page is not available.",
    "Tu perfil está suspendido, así que tu página pública no está disponible.",
  ],
  banned: [
    "Your profile is banned, so your public page is not available.",
    "Tu perfil está vetado, así que tu página pública no está disponible.",
  ],
};
const unavailable: Text = [
  "Your public page is not available while your profile is not active.",
  "Tu página pública no está disponible mientras tu perfil no esté activo.",
];

/**
 * The Creator's public page for the Home rail. It only links to it and copies its address while
 * the profile is active, because the public page answers 404 for every other status.
 */
export function CreatorPublicPageCard({ username, status }: { username: string; status: string }) {
  const es = useLocale()[0] === "es";
  const lang = es ? 1 : 0;
  const titleId = useId();
  const [copied, setCopied] = useState(false);
  const active = status === "active";
  const publicPath = `/creator/${encodeURIComponent(username)}`;
  const message = unpublished[status] ?? unavailable;

  async function copyLink() {
    try {
      await navigator.clipboard.writeText(`${window.location.origin}${publicPath}`);
    } catch {
      return; // The address is on the screen and can be copied by hand.
    }
    setCopied(true);
    window.setTimeout(() => setCopied(false), 1600);
  }

  return (
    <section className={styles.railCard} aria-labelledby={titleId}>
      <div className={styles.railCardHead}>
        <h2 id={titleId}>{es ? "Tu enlace en bio" : "Your link in bio"}</h2>
        {active && (
          <Link
            href={publicPath}
            target="_blank"
            rel="noreferrer"
            className={styles.tinyLink}
            aria-label={es ? "Abrir tu página pública en una pestaña nueva" : "Open your public page in a new tab"}
          >
            <span>{es ? "Abrir" : "Open"}</span>
            <ArrowUpRight size={13} aria-hidden="true" />
          </Link>
        )}
      </div>
      {active ? (
        <>
          <div className={styles.shareRow}>
            <span className={styles.shareText} title={publicPath}>{publicPath}</span>
            <button
              type="button"
              className={styles.iconCopyBtn}
              onClick={copyLink}
              aria-label={es ? "Copiar el enlace de tu página pública" : "Copy the link to your public page"}
            >
              {copied ? <Check size={14} aria-hidden="true" /> : <Copy size={14} aria-hidden="true" />}
            </button>
          </div>
          <span role="status" className="sr-only">{copied && (es ? "Enlace copiado" : "Link copied")}</span>
        </>
      ) : (
        <p className={styles.railNote}>{message[lang]}</p>
      )}
      <Link href="/app/creator/portfolio" className={styles.tinyLink}>
        <Pencil size={13} aria-hidden="true" />
        <span>{es ? "Editar tu Media Kit" : "Edit your Media Kit"}</span>
      </Link>
    </section>
  );
}
