"use client";

import Link from "next/link";
import { useEffect, useState } from "react";
import {
  ArrowLeft,
  ArrowRight,
  FolderOpen,
  LockKeyhole,
  Plus,
} from "lucide-react";
import { CampaignBrief } from "@/components/CampaignBrief";
import { TierBadge } from "@/components/UiBadges";
import {
  Alert,
  ButtonAccentIcon,
  OnsetButton,
  OnsetButtonLink,
} from "@/components/ui";
import {
  listCampaigns,
  readCampaign,
  type Campaign,
  type CampaignSummary,
} from "@/lib/campaigns";
import { useAccount, campaignWorkspace, type Account } from "@/lib/use-account";
import { AssignCreator } from "./AssignCreator";
import styles from "./campaigns.module.css";

const money = new Intl.NumberFormat("en-US", {
  style: "currency",
  currency: "USD",
});
const date = new Intl.DateTimeFormat("en-US", { dateStyle: "medium" });

export function CampaignLibrary({ id }: { id?: string }) {
  const account = useAccount();
  const [attempt, setAttempt] = useState(0);
  const identity = account.kind === "signed-in" ? account.id : account.kind;

  return (
    <div className={styles.page}>
      <div className={styles.container}>
        <Link
          href={id ? "/brand/campaigns" : "/brand"}
          transitionTypes={["nav-back"]}
          className={styles.backLink}
        >
          <ArrowLeft size={16} aria-hidden="true" />
          <span>{id ? "My campaigns" : "Brand Studio"}</span>
        </Link>

        <header className={styles.headerRow}>
          <div className={styles.titleBlock}>
            <h1 className={styles.title}>
              {id ? "Campaign brief" : "My campaigns"}
            </h1>
            {account.kind === "demo" && (
              <p className={styles.metaNote}>
                Demo · Saved on this browser and visible to anyone who uses it.
              </p>
            )}
            {account.kind === "signed-in" && (
              <p className={styles.metaNote}>
                <LockKeyhole size={15} aria-hidden="true" />
                <span>Only assigned creators can see shared briefs</span>
              </p>
            )}
          </div>

          <OnsetButtonLink
            href="/brand"
            variant="primary"
            size="md"
            transitionTypes={["nav-forward"]}
          >
            <ButtonAccentIcon>
              <Plus size={16} />
            </ButtonAccentIcon>
            <span>New campaign</span>
          </OnsetButtonLink>
        </header>

        {account.kind === "loading" ? (
          <p role="status" className={styles.loadingText}>
            Checking your session...
          </p>
        ) : account.kind === "error" ? (
          <Alert tone="error">
            Unable to verify your session. Reload to try again.
          </Alert>
        ) : account.kind === "signed-out" ? (
          <section className={styles.statusCard}>
            <span className={styles.statusIcon} aria-hidden="true">
              <LockKeyhole size={22} />
            </span>
            <h2>Sign in to open your private campaigns</h2>
            <p>
              Saved campaign briefs stay private to your workspace and assigned
              creators.
            </p>
            <OnsetButtonLink
              href="/login"
              variant="primary"
              transitionTypes={["nav-forward"]}
            >
              Sign in
            </OnsetButtonLink>
          </section>
        ) : (
          <SavedContent
            key={JSON.stringify([identity, id, attempt])}
            account={account}
            id={id}
            retry={() => setAttempt((value) => value + 1)}
          />
        )}
      </div>
    </div>
  );
}

type Result =
  | { list: CampaignSummary[] }
  | { campaign: Campaign | null }
  | { error: true };

function SavedContent({
  account,
  id,
  retry,
}: {
  account: Account;
  id?: string;
  retry: () => void;
}) {
  const [result, setResult] = useState<Result | null>(null);
  useEffect(() => {
    let current = true;
    async function load() {
      try {
        const store = campaignWorkspace(account);
        const data = id
          ? { campaign: await readCampaign(store, id) }
          : { list: await listCampaigns(store) };
        if (current) setResult(data);
      } catch {
        if (current) setResult({ error: true });
      }
    }
    void load();
    return () => {
      current = false;
    };
  }, [account, id]);

  if (!result) {
    return (
      <p role="status" className={styles.loadingText}>
        Loading campaigns...
      </p>
    );
  }
  if ("error" in result) {
    return (
      <section className={styles.statusCard}>
        <Alert tone="error">Could not read your saved campaigns.</Alert>
        <OnsetButton type="button" variant="secondary" onClick={retry}>
          Try again
        </OnsetButton>
      </section>
    );
  }
  if ("campaign" in result) {
    const c = result.campaign;
    if (!c) {
      return (
        <section className={styles.statusCard} role="status">
          <h2>Campaign unavailable</h2>
          <p>This saved brief could not be found in your current workspace.</p>
          <OnsetButtonLink
            href="/brand/campaigns"
            variant="secondary"
            transitionTypes={["nav-back"]}
          >
            Back to My campaigns
          </OnsetButtonLink>
        </section>
      );
    }
    return (
      <div className={styles.detailGrid}>
        <aside className={styles.sidebarCard}>
          <div>
            <p className={styles.brandHeading}>{c.brief_json.brandName}</p>
            <p className={styles.urlText}>{c.product_url}</p>
          </div>

          {c.brief_json.goal && (
            <div className={styles.metaItem}>
              <span className={styles.metaLabel}>Goal</span>
              <p>{c.brief_json.goal}</p>
            </div>
          )}

          <div className={styles.metaItem}>
            <span className={styles.metaLabel}>Format</span>
            <p>
              {c.format === "canvas" ? "Canvas" : "Classic UGC"}
              {c.brief_json.videoCount &&
                ` · ${c.brief_json.videoCount} ${c.brief_json.videoCount === 1 ? "video" : "videos"}`}
            </p>
          </div>

          <div className={styles.metaItem}>
            <span className={styles.metaLabel}>Protected payout</span>
            <p className={styles.payoutValue}>
              {money.format(c.weekly_payout_cents / 100)} / week
            </p>
          </div>

          <p className={styles.savedMeta}>
            Saved {date.format(new Date(c.created_at))} ·{" "}
            {c.brief_json.category}
          </p>

          {account.kind === "signed-in" && (
            <AssignCreator account={account} campaign={c} />
          )}
        </aside>
        <CampaignBrief brief={c.brief_json} />
      </div>
    );
  }
  if (!result.list.length) {
    return (
      <section className={styles.statusCard}>
        <span className={styles.statusIcon} aria-hidden="true">
          <FolderOpen size={22} />
        </span>
        <h2>No saved campaigns yet</h2>
        <p>Generate and save a brief in Brand Studio to see it here.</p>
        <OnsetButtonLink
          href="/brand"
          variant="primary"
          transitionTypes={["nav-forward"]}
        >
          <span>Open Brand Studio</span>
          <ButtonAccentIcon>
            <ArrowRight size={16} />
          </ButtonAccentIcon>
        </OnsetButtonLink>
      </section>
    );
  }
  return (
    <ul className={styles.grid}>
      {result.list.map((c) => (
        <li key={c.id}>
          <Link
            href={`/brand/campaigns/${c.id}`}
            transitionTypes={["nav-forward"]}
            className={styles.campaignCard}
          >
            <div className={styles.cardTop}>
              <TierBadge tier={c.tier} />
              <span>{date.format(new Date(c.created_at))}</span>
            </div>
            <h2 className={styles.cardTitle}>{c.title}</h2>
            <div className={styles.cardFooter}>
              <span>
                {c.format === "canvas" ? "Canvas" : "Classic UGC"} ·{" "}
                {money.format(c.weekly_payout_cents / 100)} / week
              </span>
              <ArrowRight
                size={16}
                className={styles.cardArrow}
                aria-hidden="true"
              />
            </div>
          </Link>
        </li>
      ))}
    </ul>
  );
}
