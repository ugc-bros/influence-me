"use client";

import { useEffect, useRef, useState, ViewTransition } from "react";
import Image from "next/image";
import Link from "next/link";
import { useRouter } from "next/navigation";
import {
  ArrowLeft,
  ArrowRight,
  Check,
  FileText,
  RotateCw,
  X,
} from "lucide-react";
import { Alert } from "@/components/ui";
import { LanguageSwitcher } from "@/components/ui/LanguageSwitcher";
import { useLocale } from "@/lib/i18n";
import {
  getAmplifyBrowserClient,
  isAmplifyBackendConfigured,
} from "@/lib/amplify-client";
import { useAccount } from "@/lib/use-account";
import styles from "./terms.module.css";

interface TermsDoc {
  template_version_id: string;
  version: number;
  content: string;
}

interface Block {
  kind: "subheading" | "paragraph" | "list";
  ordered?: boolean;
  text?: string;
  items?: string[];
}

interface ClauseSection {
  number: string;
  title: string;
  blocks: Block[];
}

const HIGHLIGHTS = [
  {
    title: "Passwordless account",
    detail: "Sign in with Apple, Google, or a 6-digit email code.",
  },
  {
    title: "Private video reviews",
    detail: "Draft cuts stay restricted to the assigned creator and brand.",
  },
  {
    title: "Protected payouts & records",
    detail: "Clear deliverables, usage rights, and versioned legal logs.",
  },
] as const;

const PREVIEW_TERMS: TermsDoc = {
  template_version_id: "preview-v1",
  version: 1,
  content: [
    "## 1. Platform scope",
    "Onset connects consumer brands with UGC and Canvas creators to draft campaign briefs, exchange private video cuts, and record review decisions.",
    "## 2. Accounts and passwordless access",
    "- Sign-in uses Apple, Google, or a one-time 6-digit email code through Amplify Auth.",
    "- You are responsible for keeping access to your inbox and connected provider accounts secure.",
    "## 3. Private media and review evidence",
    "- Private video submissions remain restricted to the assigned creator and owning brand.",
    "- Advisory review checks help verify disclosures and brief requirements; final approval always rests with the brand.",
    "## 4. Payments and legal records",
    "- Demo walkthroughs do not charge cards or initiate payouts.",
    "- Acceptance records are retained for compliance alongside the version you reviewed.",
  ].join("\n\n"),
};

function parseMarkdownSections(raw: string): ClauseSection[] {
  const lines = raw.replace(/\r\n/g, "\n").split("\n");
  const sections: ClauseSection[] = [];
  let current: ClauseSection | null = null;
  let i = 0;

  function ensureSection(): ClauseSection {
    if (!current) {
      current = {
        number: String(sections.length + 1).padStart(2, "0"),
        title: "Overview",
        blocks: [],
      };
      sections.push(current);
    }
    return current;
  }

  while (i < lines.length) {
    const line = lines[i].trim();
    if (!line) {
      i += 1;
      continue;
    }
    if (line.startsWith("## ") || line.startsWith("# ")) {
      const rawTitle = line.replace(/^#{1,2}\s+/, "").trim();
      const numbered = rawTitle.match(/^(\d+)\.\s+(.*)$/);
      const num = numbered
        ? numbered[1].padStart(2, "0")
        : String(sections.length + 1).padStart(2, "0");
      const title = numbered ? numbered[2].trim() : rawTitle;
      current = { number: num, title, blocks: [] };
      sections.push(current);
      i += 1;
      continue;
    }
    if (line.startsWith("### ")) {
      ensureSection().blocks.push({
        kind: "subheading",
        text: line.slice(4).trim(),
      });
      i += 1;
      continue;
    }
    if (/^[-*]\s+/.test(line)) {
      const items: string[] = [];
      while (i < lines.length && /^[-*]\s+/.test(lines[i].trim())) {
        items.push(lines[i].trim().replace(/^[-*]\s+/, ""));
        i += 1;
      }
      ensureSection().blocks.push({ kind: "list", ordered: false, items });
      continue;
    }
    if (/^\d+\.\s+/.test(line)) {
      const items: string[] = [];
      while (i < lines.length && /^\d+\.\s+/.test(lines[i].trim())) {
        items.push(lines[i].trim().replace(/^\d+\.\s+/, ""));
        i += 1;
      }
      ensureSection().blocks.push({ kind: "list", ordered: true, items });
      continue;
    }
    const paragraph: string[] = [];
    while (
      i < lines.length &&
      lines[i].trim() &&
      !lines[i].trim().startsWith("#") &&
      !/^[-*]\s+/.test(lines[i].trim()) &&
      !/^\d+\.\s+/.test(lines[i].trim())
    ) {
      paragraph.push(lines[i].trim());
      i += 1;
    }
    ensureSection().blocks.push({
      kind: "paragraph",
      text: paragraph.join(" "),
    });
  }

  return sections;
}

async function fetchPublishedTerms(): Promise<{
  doc: TermsDoc;
  previewNotice: string | null;
}> {
  const response = await fetch("/api/v1/terms", { cache: "no-store" });
  if (response.status === 404) {
    return {
      doc: PREVIEW_TERMS,
      previewNotice:
        "No published terms version is active on this backend yet. Showing the preview summary.",
    };
  }
  if (!response.ok) {
    throw new Error("Could not load the current terms.");
  }
  const data = (await response.json()) as TermsDoc;
  return { doc: data, previewNotice: null };
}

export function TermsFlow({
  returnTo,
  requireAcceptance = false,
}: {
  returnTo: string;
  requireAcceptance?: boolean;
}) {
  const router = useRouter();
  const account = useAccount();
  const [locale] = useLocale();
  const es = locale === "es";
  const dialogRef = useRef<HTMLDialogElement>(null);
  const backendReady = isAmplifyBackendConfigured();
  const needsAcceptance = requireAcceptance || account.kind === "signed-in";

  const [doc, setDoc] = useState<TermsDoc | null>(
    backendReady ? null : PREVIEW_TERMS,
  );
  const [loading, setLoading] = useState(backendReady);
  const [loadError, setLoadError] = useState<string | null>(null);
  const [agreed, setAgreed] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);

  async function reloadTerms() {
    if (!backendReady) {
      setDoc(PREVIEW_TERMS);
      setLoading(false);
      setLoadError(null);
      return;
    }
    setLoading(true);
    setLoadError(null);
    try {
      const result = await fetchPublishedTerms();
      setDoc(result.doc);
      if (result.previewNotice) setNotice(result.previewNotice);
    } catch {
      setLoadError("Could not load the current terms. Please try again.");
    } finally {
      setLoading(false);
    }
  }

  useEffect(() => {
    if (!backendReady) return;
    let cancelled = false;
    fetchPublishedTerms()
      .then((result) => {
        if (cancelled) return;
        setDoc(result.doc);
        if (result.previewNotice) setNotice(result.previewNotice);
        setLoadError(null);
      })
      .catch(() => {
        if (cancelled) return;
        setLoadError("Could not load the current terms. Please try again.");
      })
      .finally(() => {
        if (!cancelled) setLoading(false);
      });
    return () => {
      cancelled = true;
    };
  }, [backendReady]);

  async function handleAccept(event: React.FormEvent) {
    event.preventDefault();
    if (!doc || !agreed || busy) return;

    setError(null);
    setNotice(null);

    if (!backendReady || doc.template_version_id === "preview-v1") {
      setNotice(
        "Terms accepted in local preview. Once Amplify Auth and /api/v1/terms are active, acceptance is recorded in Postgres.",
      );
      router.push(returnTo);
      return;
    }

    setBusy(true);
    try {
      const client = getAmplifyBrowserClient();
      const tokenRes = await client?.auth.token();
      const token = tokenRes?.data?.token;
      if (!token) {
        router.push("/login?session=ended");
        return;
      }

      const response = await fetch("/api/v1/me/terms-acceptances", {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          Authorization: `Bearer ${token}`,
        },
        body: JSON.stringify({
          template_version_id: doc.template_version_id,
        }),
      });

      if (!response.ok) {
        const body = (await response.json().catch(() => null)) as {
          error?: { code?: string; message?: string };
        } | null;
        const code = body?.error?.code;
        if (code === "terms_outdated") {
          setAgreed(false);
          setError(
            "A newer version of the terms was published. Review the updated version before continuing.",
          );
          await reloadTerms();
          return;
        }
        setError(
          body?.error?.message ?? "Could not record your acceptance. Try again.",
        );
        return;
      }

      router.push(returnTo);
    } catch {
      setError("Could not reach the server. Please try again.");
    } finally {
      setBusy(false);
    }
  }

  function openModal() {
    dialogRef.current?.showModal();
  }

  function closeModal() {
    dialogRef.current?.close();
  }

  const sections = doc ? parseMarkdownSections(doc.content) : [];

  return (
    <div className={styles.shell}>
      <header className={styles.topBar}>
        <Link
          href="/login"
          transitionTypes={["nav-back"]}
          className={styles.backButton}
        >
          <ArrowLeft size={18} strokeWidth={2.2} aria-hidden="true" />
          <span className={styles.backLabelFull}>
            {es ? "Volver al login" : "Back to log in"}
          </span>
          <span className={styles.backLabelShort}>
            {es ? "Volver" : "Back"}
          </span>
        </Link>
        <ViewTransition name="onset-brand" share="brand-morph" default="none">
          <Link
            href="/"
            transitionTypes={["nav-back"]}
            aria-label="Onset home"
            className={styles.brandLink}
          >
            <Image src="/onset.svg" width={36} height={36} alt="" />
            <span>Onset</span>
          </Link>
        </ViewTransition>
        <div style={{ justifySelf: "end" }}>
          <LanguageSwitcher compact />
        </div>
      </header>

      <div className={styles.center}>
        <ViewTransition
          name="auth-card"
          share="card-morph"
          update="card-morph"
          default="none"
        >
          <section className={styles.card} aria-label="Platform terms">
            <div className={styles.header}>
              <div>
                <h1>
                  {needsAcceptance
                    ? es
                      ? "Antes de empezar"
                      : "Before you start"
                    : es
                      ? "Términos y Condiciones"
                      : "Terms & Conditions"}
                </h1>
                <p className={styles.subtitle}>
                  {needsAcceptance
                    ? es
                      ? "Acepta los términos de Onset para activar tu espacio."
                      : "Accept Onset’s platform terms to activate your workspace."
                    : es
                      ? "Términos principales para usar Onset como marca o creador."
                      : "Key terms for using Onset as a brand or creator."}
                </p>
              </div>
              {doc && (
                <span className={styles.versionTag}>v{doc.version}</span>
              )}
            </div>

            {notice && <Alert tone="info">{notice}</Alert>}
            {error && <Alert tone="error">{error}</Alert>}

            {loading ? (
              <p className={styles.loadingNote} role="status">
                Loading current terms...
              </p>
            ) : loadError ? (
              <div className={styles.form}>
                <Alert tone="error">{loadError}</Alert>
                <button
                  type="button"
                  onClick={() => void reloadTerms()}
                  className={styles.retryButton}
                >
                  <RotateCw size={15} aria-hidden="true" />
                  <span>Try again</span>
                </button>
              </div>
            ) : (
              <>
                <ul className={styles.summaryList}>
                  {HIGHLIGHTS.map((item) => (
                    <li key={item.title} className={styles.summaryItem}>
                      <span className={styles.summaryBullet} aria-hidden="true">
                        <Check size={12} strokeWidth={3} />
                      </span>
                      <div className={styles.summaryCopy}>
                        <strong>{item.title}</strong>
                        <span>{item.detail}</span>
                      </div>
                    </li>
                  ))}
                </ul>

                <button
                  type="button"
                  onClick={openModal}
                  className={styles.readFullButton}
                >
                  <FileText size={15} aria-hidden="true" />
                  <span>
                    Read full Platform Terms{doc ? ` (v${doc.version})` : ""}
                  </span>
                </button>

                <div className={styles.divider} aria-hidden="true" />

                {needsAcceptance ? (
                  <form onSubmit={handleAccept} className={styles.form}>
                    <label
                      htmlFor="accept-terms"
                      className={styles.agreeRow}
                      data-checked={agreed ? "true" : undefined}
                    >
                      <input
                        id="accept-terms"
                        type="checkbox"
                        checked={agreed}
                        disabled={busy}
                        onChange={(event) => setAgreed(event.target.checked)}
                        className={styles.hiddenCheck}
                      />
                      <span className={styles.checkBox} aria-hidden="true">
                        {agreed && <Check size={13} strokeWidth={3} />}
                      </span>
                      <span className={styles.agreeText}>
                        I have read and agree to the{" "}
                        <strong>
                          Onset Platform Terms{doc ? ` (v${doc.version})` : ""}
                        </strong>
                        .
                      </span>
                    </label>

                    <button
                      type="submit"
                      disabled={!agreed || busy}
                      className={styles.submitButton}
                    >
                      <span>{busy ? "Saving..." : "Accept and continue"}</span>
                      <ArrowRight
                        size={17}
                        className={styles.submitArrow}
                        aria-hidden="true"
                      />
                    </button>
                  </form>
                ) : (
                  <Link
                    href="/login"
                    transitionTypes={["nav-back"]}
                    className={styles.submitButton}
                  >
                    <ArrowLeft size={17} aria-hidden="true" />
                    <span>Back to log in</span>
                  </Link>
                )}
              </>
            )}
          </section>
        </ViewTransition>
      </div>

      <footer className={styles.footer}>
        <p>© 2026 Onset. Acceptance is recorded with the version reviewed.</p>
        <nav className={styles.footerLinks} aria-label="Footer links">
          <Link href="/" transitionTypes={["nav-back"]}>
            Back to home
          </Link>
          <Link href="/demo/brand" transitionTypes={["nav-forward"]}>
            Try as brand
          </Link>
          <Link href="/demo/creator" transitionTypes={["nav-forward"]}>
            Try as creator
          </Link>
        </nav>
      </footer>

      <dialog
        ref={dialogRef}
        className={styles.modal}
        aria-labelledby="full-terms-title"
        onClick={(event) => {
          if (event.target === dialogRef.current) closeModal();
        }}
      >
        <div className={styles.modalHeader}>
          <div className={styles.modalTitleGroup}>
            <h2 id="full-terms-title">Onset Platform Terms</h2>
            {doc && <span className={styles.versionTag}>v{doc.version}</span>}
          </div>
          <button
            type="button"
            onClick={closeModal}
            aria-label="Close terms"
            className={styles.modalClose}
          >
            <X size={18} aria-hidden="true" />
          </button>
        </div>

        <div className={styles.modalBody}>
          {sections.map((section, sectionIdx) => (
            <article
              key={`${section.number}-${sectionIdx}`}
              className={styles.sectionRow}
            >
              <span className={styles.clauseIndex} aria-hidden="true">
                {section.number}
              </span>
              <div className={styles.sectionBody}>
                <h3>{section.title}</h3>
                {section.blocks.map((block, blockIdx) => {
                  if (block.kind === "subheading") {
                    return <h4 key={blockIdx}>{block.text}</h4>;
                  }
                  if (block.kind === "list") {
                    return block.ordered ? (
                      <ol key={blockIdx} className={styles.orderedList}>
                        {block.items?.map((item, idx) => (
                          <li key={idx}>{item}</li>
                        ))}
                      </ol>
                    ) : (
                      <ul key={blockIdx} className={styles.bulletList}>
                        {block.items?.map((item, idx) => (
                          <li key={idx}>{item}</li>
                        ))}
                      </ul>
                    );
                  }
                  return <p key={blockIdx}>{block.text}</p>;
                })}
              </div>
            </article>
          ))}
        </div>

        <div className={styles.modalFooter}>
          <span>{sections.length} sections · Effective for active accounts</span>
          <button
            type="button"
            onClick={closeModal}
            className={styles.modalDone}
          >
            Done
          </button>
        </div>
      </dialog>
    </div>
  );
}
