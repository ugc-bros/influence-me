"use client";

import { useState } from "react";
import {
  ArrowUpRight,
  Check,
  CheckCircle2,
  CircleAlert,
} from "lucide-react";
import {
  Alert,
  Badge,
  ButtonAccentIcon,
  OnsetButton,
  OnsetButtonLink,
} from "@/components/ui";
import { useAccount } from "@/lib/use-account";
import { BrandCampaigns } from "./BrandCampaigns";
import { BrandCreators } from "./BrandCreators";
import { BrandPayouts } from "./BrandPayouts";
import { LiveAssignments } from "./workspace/LiveAssignments";
import { BrandDashboard } from "./BrandDashboard";
import styles from "./portal.module.css";

const SAMPLE_REVIEWS = [
  {
    id: "rev-1",
    creator: "Daniela R.",
    handle: "daniela-ugc",
    campaign: "Orbit Notes · App Walkthrough UGC",
    version: "Revision V2",
    score: 100,
    passed: true,
    summary: "All 5 brief checks passed including #Ad at 0:00 and CTA at 0:07.",
    checks: [
      { label: "Paid disclosure (#Ad)", ok: true, note: "Visible at 0:00 in V2" },
      { label: "Brand mention", ok: true, note: "Orbit Notes visible at 0:01" },
      { label: "Product demo", ok: true, note: "Notes organized into tasks at 0:04" },
      { label: "Closing CTA", ok: true, note: "Free trial CTA at 0:07" },
    ],
  },
  {
    id: "rev-2",
    creator: "Sofía M.",
    handle: "sofia-apps",
    campaign: "Back-to-Campus Hook Testing",
    version: "Draft V1",
    score: 60,
    passed: false,
    summary: "Missing #Ad disclosure in opening frames and closing free-trial CTA.",
    checks: [
      { label: "Paid disclosure (#Ad)", ok: false, note: "Not detected in opening 3s" },
      { label: "Brand mention", ok: true, note: "Spoken clearly at 0:02" },
      { label: "Product demo", ok: true, note: "Screen walkthrough present" },
      { label: "Closing CTA", ok: false, note: "Missing link-in-bio invitation" },
    ],
  },
];

export function BrandOverviewView() {
  return <BrandDashboard />;
}

export function BrandCampaignsView() {
  return <BrandCampaigns />;
}

export function BrandCreatorsView() {
  return <BrandCreators />;
}

// Signed-in brands review their real private submissions; the demo keeps
// the sample comparison below.
export function BrandReviewsView() {
  const account = useAccount();
  if (account.kind === "signed-in") {
    return <LiveAssignments account={account} basePath="/app/brand/reviews" title="Content Reviews" />;
  }
  if (account.kind === "loading") {
    return <p role="status" className="text-sm text-ink-muted py-10">Loading reviews...</p>;
  }
  return <SampleBrandReviews />;
}

function SampleBrandReviews() {
  const [selectedId, setSelectedId] = useState(SAMPLE_REVIEWS[0].id);
  const [decisions, setDecisions] = useState<
    Record<string, "approved" | "changes">
  >({});

  const active =
    SAMPLE_REVIEWS.find((item) => item.id === selectedId) ?? SAMPLE_REVIEWS[0];
  const decision = decisions[active.id];

  return (
    <div className={styles.stack}>
      <header className={styles.pageHeader}>
        <div>
          <h1 className={styles.pageTitle}>Content Reviews</h1>
          <p className={styles.pageSubtitle}>
            AI compliance checks run automatically on every uploaded cut before
            your final approval.
          </p>
        </div>
        <OnsetButtonLink href="/demo/brand" variant="secondary" size="md">
          <span>Full synced video player</span>
          <ArrowUpRight size={15} aria-hidden="true" />
        </OnsetButtonLink>
      </header>

      <div className={styles.twoCol}>
        <section className={styles.darkCard}>
          <div className={styles.cardHeader}>
            <div>
              <h2 className={styles.cardTitle}>
                {active.creator} · {active.version}
              </h2>
              <p className={styles.cardSub}>{active.campaign}</p>
            </div>
            <span className={styles.limeTag}>{active.score}/100 AI checks</span>
          </div>

          <div className={styles.videoRow}>
            <div className={styles.videoFrame}>
              <div className={styles.clipLabelBar}>
                <span>Original V1</span>
                <span className="text-white/70">3/5</span>
              </div>
              <video
                className={styles.video}
                src="/demo/orbit-v1.mp4"
                poster="/demo/orbit-v1.jpg"
                controls
                playsInline
                muted
              />
            </div>
            <div className={styles.videoFrame}>
              <div className={styles.clipLabelBar}>
                <span>Revision V2</span>
                <span style={{ color: "var(--color-lime)" }}>5/5</span>
              </div>
              <video
                className={styles.video}
                src="/demo/orbit-v2.mp4"
                poster="/demo/orbit-v2.jpg"
                controls
                playsInline
              />
            </div>
          </div>

          <p className={styles.cardSub}>{active.summary}</p>
        </section>

        <div className={styles.stack}>
          <section className={styles.card}>
            <h2 className={styles.cardTitle}>Review queue</h2>
            <div className={styles.list}>
              {SAMPLE_REVIEWS.map((item) => (
                <button
                  key={item.id}
                  type="button"
                  onClick={() => setSelectedId(item.id)}
                  className={styles.rowItem}
                  style={
                    item.id === active.id
                      ? { borderColor: "var(--color-action)", background: "#eff3ff" }
                      : undefined
                  }
                >
                  <div className={`${styles.rowLead} text-left`}>
                    <span className={styles.rowTitle}>
                      {item.creator} · {item.version}
                    </span>
                    <span className={styles.rowMeta}>{item.campaign}</span>
                  </div>
                  <Badge
                    tone={
                      decisions[item.id] === "approved"
                        ? "success"
                        : item.passed
                          ? "accent"
                          : "neutral"
                    }
                  >
                    {decisions[item.id] === "approved"
                      ? "Approved"
                      : decisions[item.id] === "changes"
                        ? "Changes sent"
                        : `${item.score}/100`}
                  </Badge>
                </button>
              ))}
            </div>
          </section>

          <section className={styles.card}>
            <h2 className={styles.cardTitle}>AI Brief Checks</h2>
            <div className={styles.list}>
              {active.checks.map((check) => (
                <div key={check.label} className={styles.rowItem}>
                  <div className="flex items-start gap-2.5">
                    {check.ok ? (
                      <CheckCircle2
                        size={17}
                        className="text-paid shrink-0 mt-0.5"
                      />
                    ) : (
                      <CircleAlert
                        size={17}
                        className="text-error shrink-0 mt-0.5"
                      />
                    )}
                    <div className={styles.rowLead}>
                      <span className={styles.rowTitle}>{check.label}</span>
                      <span className={styles.rowMeta}>{check.note}</span>
                    </div>
                  </div>
                </div>
              ))}
            </div>

            {decision ? (
              <Alert tone={decision === "approved" ? "success" : "warning"}>
                {decision === "approved"
                  ? "Revision approved. Protected payout scheduled for Day 9 release."
                  : "Changes requested. Creator notified with brief checklist notes."}
              </Alert>
            ) : (
              <div className={styles.headerActions}>
                <OnsetButton
                  type="button"
                  variant="primary"
                  onClick={() =>
                    setDecisions((prev) => ({ ...prev, [active.id]: "approved" }))
                  }
                >
                  <span>Approve cut</span>
                  <ButtonAccentIcon>
                    <Check size={16} />
                  </ButtonAccentIcon>
                </OnsetButton>
                <OnsetButton
                  type="button"
                  variant="secondary"
                  onClick={() =>
                    setDecisions((prev) => ({ ...prev, [active.id]: "changes" }))
                  }
                >
                  Request changes
                </OnsetButton>
              </div>
            )}
          </section>
        </div>
      </div>
    </div>
  );
}

export function BrandPayoutsView() {
  return <BrandPayouts />;
}
