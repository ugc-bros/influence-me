"use client";

import Link from "next/link";
import { useEffect, useState } from "react";
import {
  ArrowLeft,
  ArrowRight,
  Copy,
  FolderOpen,
  LockKeyhole,
  RefreshCw,
} from "lucide-react";
import { campaignWorkspace, useAccount, type Account } from "@/lib/use-account";
import {
  getProfile,
  listAssignments,
  getHistory,
  type Assignment,
  type Delivery,
  type Profile,
} from "@/lib/deliverables";
import { Alert, ButtonAccentIcon, OnsetButtonLink } from "@/components/ui";
import { SubmissionHistory } from "./SubmissionHistory";
import styles from "./workspace.module.css";

type Data = { profile: Profile; jobs: Assignment[]; history: Delivery[] };

const LEGACY_BASE = "/deliverables/workspace";

// Full-page private assignments, kept at /deliverables/workspace until the
// Brand Hub and Creator Studio screens are verified against Amplify.
export function AssignmentWorkspace({ id }: { id?: string }) {
  const account = useAccount();
  const [reload, setReload] = useState(0);

  return (
    <div className={styles.page}>
      <div className={styles.container}>
        <div className={styles.topBar}>
          <Link
            className={styles.backLink}
            href={id ? LEGACY_BASE : "/login"}
            transitionTypes={["nav-back"]}
          >
            <ArrowLeft size={16} aria-hidden="true" />
            <span>{id ? "My assignments" : "My account"}</span>
          </Link>

          {account.kind === "signed-in" && (
            <button
              type="button"
              className={styles.refreshButton}
              onClick={() => setReload((value) => value + 1)}
            >
              <RefreshCw size={15} aria-hidden="true" />
              <span>Refresh</span>
            </button>
          )}
        </div>

        {account.kind === "loading" ? (
          <p role="status" className={styles.loadingText}>
            Checking session...
          </p>
        ) : account.kind === "error" ? (
          <Alert tone="error">
            Unable to verify your session. Reload to retry.
          </Alert>
        ) : account.kind !== "signed-in" ? (
          <section className={styles.statusCard}>
            <span className={styles.statusIcon} aria-hidden="true">
              <LockKeyhole size={22} />
            </span>
            <h1>Private assignments</h1>
            <p>
              {account.kind === "demo"
                ? "Connect Amplify to collaborate on private video submissions with another account."
                : "Sign in to view your assigned briefs, private videos, and review decisions."}
            </p>
            <OnsetButtonLink
              href={account.kind === "demo" ? "/demo/brand" : "/login"}
              variant="primary"
              transitionTypes={["nav-forward"]}
            >
              <span>
                {account.kind === "demo" ? "Try the sample review" : "Sign in"}
              </span>
              <ButtonAccentIcon>
                <ArrowRight size={16} />
              </ButtonAccentIcon>
            </OnsetButtonLink>
          </section>
        ) : (
          <WorkspaceData
            key={JSON.stringify([account.id, id, reload])}
            account={account}
            id={id}
            basePath={LEGACY_BASE}
          />
        )}
      </div>
    </div>
  );
}

// Live assignments for a signed-in account: the list, or one assignment with
// its submission history. basePath is where each assignment opens.
export function WorkspaceData({
  account,
  id,
  basePath,
  title = "My assignments",
}: {
  account: Account;
  id?: string;
  basePath: string;
  title?: string;
}) {
  const [data, setData] = useState<Data | "error" | null>(null);
  useEffect(() => {
    let active = true;
    async function load() {
      const store = campaignWorkspace(account);
      if (store.kind !== "amplify") return;
      const [profile, jobs] = await Promise.all([
        getProfile(store),
        listAssignments(store, id),
      ]);
      const history = id && jobs.length ? await getHistory(store, id) : [];
      if (active) setData({ profile, jobs, history });
    }
    load().catch(() => {
      if (active) setData("error");
    });
    return () => {
      active = false;
    };
  }, [account, id]);

  if (!data) {
    return (
      <p role="status" className={styles.loadingText}>
        Loading assignments...
      </p>
    );
  }
  if (data === "error") {
    return (
      <Alert tone="error">
        Could not load your profile or assignments. Use Refresh to retry.
      </Alert>
    );
  }

  const { profile, jobs, history } = data;
  const isBrand = profile.role === "brand";

  if (!id) {
    return (
      <>
        <header className={styles.headerBlock}>
          <div>
            <p className={styles.eyebrow}>
              {isBrand ? "Brand workspace" : "Creator workspace"}
            </p>
            <h1 className={styles.title}>{title}</h1>
          </div>
          {!profile.creator_code && (
            <OnsetButtonLink
              href="/app/brand/campaigns"
              variant="primary"
              transitionTypes={["nav-forward"]}
            >
              <span>Assign from My campaigns</span>
              <ButtonAccentIcon>
                <ArrowRight size={16} />
              </ButtonAccentIcon>
            </OnsetButtonLink>
          )}
        </header>

        {profile.creator_code && <CreatorCode code={profile.creator_code} />}

        {jobs.length === 0 ? (
          <section className={styles.statusCard}>
            <span className={styles.statusIcon} aria-hidden="true">
              <FolderOpen size={22} />
            </span>
            <h2>No assignments yet</h2>
            <p>
              {isBrand
                ? "Open a saved campaign to share a brief with a creator."
                : "Share your creator code with a brand, then refresh to see new briefs."}
            </p>
          </section>
        ) : (
          <ul className={styles.jobsGrid}>
            {jobs.map((job) => (
              <li key={job.id}>
                <Link
                  href={`${basePath}/${job.id}`}
                  transitionTypes={["nav-forward"]}
                  className={styles.jobCard}
                >
                  <div className={styles.jobCardBody}>
                    <p className={styles.jobLabel}>{job.creator_label}</p>
                    <h2 className={styles.jobTitle}>
                      {job.brief_json.campaignTitle}
                    </h2>
                  </div>
                  <ArrowRight
                    size={18}
                    className={styles.jobArrow}
                    aria-hidden="true"
                  />
                </Link>
              </li>
            ))}
          </ul>
        )}
      </>
    );
  }

  const job = jobs[0];
  if (!job) {
    return (
      <section className={styles.statusCard} role="status">
        <h2>Assignment unavailable</h2>
        <p>This assignment could not be found in your workspace.</p>
      </section>
    );
  }

  const brief = job.brief_json;
  return (
    <>
      <header className={styles.headerBlock}>
        <div>
          <p className={styles.eyebrow}>
            {job.creator_label} · {isBrand ? "Brand review" : "Creator submission"}
          </p>
          <h1 className={styles.title}>{brief.campaignTitle}</h1>
        </div>
      </header>

      <div className={styles.detailGrid}>
        <aside className={styles.sidebarCard}>
          <h2>Shared brief</h2>
          {brief.goal && <p>{brief.goal}</p>}

          <div className={styles.metaItem}>
            <span className={styles.metaLabel}>Target duration</span>
            <p>{brief.targetDurationSec}s</p>
          </div>

          <div className={styles.metaItem}>
            <span className={styles.metaLabel}>Required mentions</span>
            <p>{brief.requiredMentions.join(" · ")}</p>
          </div>

          <div className={styles.metaItem}>
            <span className={styles.metaLabel}>Disclosure</span>
            <p>{brief.requiredDisclosure}</p>
          </div>

          <div className={styles.metaItem}>
            <span className={styles.metaLabel}>Call to action</span>
            <p>{brief.cta}</p>
          </div>

          <details className={styles.detailsBox}>
            <summary>Shot list</summary>
            <ol>
              {brief.shotList.map((shot, i) => (
                <li key={i}>{shot}</li>
              ))}
            </ol>
          </details>

          {isBrand && (
            <Link
              href={`/app/brand/campaigns/${job.campaign_id}`}
              transitionTypes={["nav-back"]}
              className={styles.textLink}
            >
              Open campaign →
            </Link>
          )}
        </aside>

        <SubmissionHistory
          account={account}
          job={job}
          isBrand={isBrand}
          initial={history}
        />
      </div>
    </>
  );
}

function CreatorCode({ code }: { code: string }) {
  const [message, setMessage] = useState("");
  async function copy() {
    try {
      await navigator.clipboard.writeText(code);
      setMessage("Copied");
    } catch {
      setMessage("Select the code to copy it manually.");
    }
  }
  return (
    <section className={styles.codeCard}>
      <h2>Your creator code</h2>
      <p>Share this code with a brand to receive a private campaign brief.</p>
      <div className={styles.codeRow}>
        <code className={styles.codeChip}>{code}</code>
        <button type="button" className={styles.copyButton} onClick={copy}>
          <Copy size={15} aria-hidden="true" />
          <span>Copy code</span>
        </button>
        {message && (
          <span role="status" className={styles.codeStatus}>
            {message}
          </span>
        )}
      </div>
    </section>
  );
}
