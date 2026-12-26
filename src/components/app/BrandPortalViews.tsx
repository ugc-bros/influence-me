"use client";

import { useMemo, useState, useSyncExternalStore } from "react";
import Link from "next/link";
import {
  ArrowUpRight,
  Check,
  CheckCircle2,
  CircleAlert,
  Loader2,
  Plus,
  ShieldCheck,
  Sparkles,
} from "lucide-react";
import demoCreators from "@/lib/demo-creators.json";
import {
  type CampaignFormat,
  type CreatorTier,
} from "@/lib/domain";
import {
  DEFAULT_WORKSPACE_PROFILE,
  readWorkspaceProfile,
  subscribeWorkspaceProfile,
} from "@/lib/workspace-preview";
import {
  Alert,
  Badge,
  ButtonAccentIcon,
  OnsetButton,
  OnsetButtonLink,
  SegmentedControl,
} from "@/components/ui";
import { PayoutChip, TierBadge } from "@/components/UiBadges";
import { CampaignBrief } from "@/components/CampaignBrief";
import type { GeneratedBrief } from "@/lib/domain";
import { BrandDashboard } from "./BrandDashboard";
import styles from "./portal.module.css";

const SAMPLE_CAMPAIGNS = [
  {
    id: "cmp-orbit-ugc",
    title: "Orbit Notes · App Walkthrough UGC",
    format: "Classic UGC",
    tier: "silver" as CreatorTier,
    creators: 2,
    deliverables: "3 / 4 approved",
    weeklyUsd: 274.8,
    status: "Active",
  },
  {
    id: "cmp-orbit-canvas",
    title: "Orbit Notes · Daily Study Canvas",
    format: "Canvas (30/mo)",
    tier: "gold" as CreatorTier,
    creators: 1,
    deliverables: "14 / 30 posted",
    weeklyUsd: 580.0,
    status: "Active",
  },
  {
    id: "cmp-spring-hooks",
    title: "Back-to-Campus Hook Testing",
    format: "Classic UGC",
    tier: "bronze" as CreatorTier,
    creators: 1,
    deliverables: "Waiting for V1",
    weeklyUsd: 160.3,
    status: "In review",
  },
];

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

const SAMPLE_PAYOUTS = [
  {
    id: "pay-1",
    creator: "Daniela R.",
    campaign: "Orbit Notes · App Walkthrough",
    format: "Classic UGC",
    amount: "$240.00",
    stage: "pending_release" as const,
    stageLabel: "Releases Day 9",
  },
  {
    id: "pay-2",
    creator: "Mariana G.",
    campaign: "Orbit Notes · Daily Study Canvas",
    format: "Canvas Weekly",
    amount: "$500.00",
    stage: "paid" as const,
    stageLabel: "Paid",
  },
  {
    id: "pay-3",
    creator: "Valentina C.",
    campaign: "SaaS Comparison Hooks",
    format: "Classic UGC",
    amount: "$440.00",
    stage: "scheduled" as const,
    stageLabel: "Reserved Day 1",
  },
];

function useWorkspaceProfile() {
  return useSyncExternalStore(
    subscribeWorkspaceProfile,
    readWorkspaceProfile,
    () => DEFAULT_WORKSPACE_PROFILE,
  );
}

function initials(name: string): string {
  const parts = name.trim().split(/\s+/);
  if (!parts[0]) return "ON";
  if (parts.length === 1) return parts[0].slice(0, 2).toUpperCase();
  return (parts[0][0] + parts[parts.length - 1][0]).toUpperCase();
}

export function BrandOverviewView() {
  return <BrandDashboard />;
}

export function BrandCampaignsView() {
  const profile = useWorkspaceProfile();
  const [creating, setCreating] = useState(false);
  const [productUrl, setProductUrl] = useState(profile.brandWebsite);
  const [format, setFormat] = useState<CampaignFormat>("classic_ugc");
  const [goal, setGoal] = useState("Drive trials with authentic 30s UGC demos");
  const [loading, setLoading] = useState(false);
  const [generated, setGenerated] = useState<GeneratedBrief | null>(null);
  const [error, setError] = useState<string | null>(null);

  async function handleGenerate(event: React.FormEvent) {
    event.preventDefault();
    setLoading(true);
    setError(null);
    try {
      const res = await fetch("/api/ai/brief", {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({
          productUrl,
          brandName: profile.brandName,
          format,
          tier: "silver",
          goal,
          videoCount: format === "canvas" ? 30 : 4,
        }),
      });
      const data = await res.json();
      if (!res.ok) {
        setError(data.error ?? "Could not generate brief.");
      } else {
        setGenerated(data as GeneratedBrief);
      }
    } catch {
      setError("Network error while drafting brief.");
    } finally {
      setLoading(false);
    }
  }

  return (
    <div className={styles.stack}>
      <header className={styles.pageHeader}>
        <div>
          <h1 className={styles.pageTitle}>Campaigns</h1>
          <p className={styles.pageSubtitle}>
            Manage active creator briefs or generate a new brief from a product
            URL.
          </p>
        </div>
        <div className={styles.headerActions}>
          <OnsetButton
            type="button"
            variant="secondary"
            size="md"
            onClick={() => setCreating((prev) => !prev)}
          >
            <Sparkles size={15} />
            <span>{creating ? "Close quick AI brief" : "Quick AI brief"}</span>
          </OnsetButton>
          <OnsetButtonLink
            href="/app/brand/campaigns/new"
            variant="primary"
            size="md"
          >
            <ButtonAccentIcon>
              <Plus size={16} />
            </ButtonAccentIcon>
            <span>New campaign</span>
          </OnsetButtonLink>
        </div>
      </header>

      {creating && (
        <section className={styles.card}>
          <div className={styles.cardHeader}>
            <h2 className={styles.cardTitle}>Draft a brief with AI</h2>
            <Badge tone="accent">Bedrock-ready</Badge>
          </div>

          <form onSubmit={handleGenerate} className={styles.stack}>
            <div className={styles.fieldGrid}>
              <div className={styles.field}>
                <label htmlFor="app-brief-url">Product URL</label>
                <input
                  id="app-brief-url"
                  type="url"
                  required
                  value={productUrl}
                  onChange={(e) => setProductUrl(e.target.value)}
                  className={styles.input}
                />
              </div>
              <div className={styles.field}>
                <label>Campaign format</label>
                <SegmentedControl
                  label="Campaign format"
                  value={format}
                  options={[
                    { value: "classic_ugc", label: "Classic UGC" },
                    { value: "canvas", label: "Canvas" },
                  ]}
                  onChange={setFormat}
                  fullWidth
                />
              </div>
            </div>

            <div className={styles.field}>
              <label htmlFor="app-brief-goal">Campaign goal</label>
              <textarea
                id="app-brief-goal"
                rows={2}
                value={goal}
                onChange={(e) => setGoal(e.target.value)}
                className={styles.textarea}
              />
            </div>

            {error && <Alert tone="error">{error}</Alert>}

            <div>
              <OnsetButton type="submit" variant="primary" disabled={loading}>
                {loading ? (
                  <>
                    <Loader2 size={16} className="animate-spin" />
                    <span>Generating brief...</span>
                  </>
                ) : (
                  <>
                    <ButtonAccentIcon>
                      <Sparkles size={16} />
                    </ButtonAccentIcon>
                    <span>Generate brief</span>
                  </>
                )}
              </OnsetButton>
            </div>
          </form>

          {generated && <CampaignBrief brief={generated} />}
        </section>
      )}

      <section className={styles.card}>
        <div className={styles.cardHeader}>
          <h2 className={styles.cardTitle}>Active &amp; draft campaigns</h2>
          <Link
            href="/brand/campaigns"
            className="text-sm font-semibold text-action hover:underline"
          >
            Open saved library →
          </Link>
        </div>

        <div className={styles.tableWrap}>
          <table className={styles.table}>
            <thead>
              <tr>
                <th>Campaign</th>
                <th>Format</th>
                <th>Tier</th>
                <th>Progress</th>
                <th>Weekly budget</th>
                <th>Status</th>
              </tr>
            </thead>
            <tbody>
              {[...profile.createdCampaigns, ...SAMPLE_CAMPAIGNS].map((cmp) => (
                <tr key={cmp.id}>
                  <td>
                    <Link
                      href={`/app/brand/campaigns/${cmp.id}`}
                      className="inline-flex items-center gap-1.5 font-semibold text-ink hover:text-action"
                    >
                      <span>{cmp.title}</span>
                      <ArrowUpRight size={13} />
                    </Link>
                  </td>
                  <td>{cmp.format}</td>
                  <td>
                    <TierBadge tier={cmp.tier} />
                  </td>
                  <td>{cmp.deliverables}</td>
                  <td>${cmp.weeklyUsd.toFixed(2)}/wk</td>
                  <td>
                    <Badge
                      tone={cmp.status === "Active" ? "success" : "accent"}
                    >
                      {cmp.status}
                    </Badge>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </section>
    </div>
  );
}

export function BrandCreatorsView() {
  const [search, setSearch] = useState("");
  const [tier, setTier] = useState<"all" | CreatorTier>("all");
  const [invited, setInvited] = useState<string[]>([]);

  const filtered = useMemo(() => {
    const q = search.trim().toLowerCase();
    return demoCreators.filter((c) => {
      if (tier !== "all" && c.tier !== tier) return false;
      if (
        q &&
        !c.display_name.toLowerCase().includes(q) &&
        !c.location.toLowerCase().includes(q) &&
        !c.niches.some((n) => n.toLowerCase().includes(q))
      ) {
        return false;
      }
      return true;
    });
  }, [search, tier]);

  function invite(handle: string) {
    setInvited((prev) => (prev.includes(handle) ? prev : [...prev, handle]));
  }

  return (
    <div className={styles.stack}>
      <header className={styles.pageHeader}>
        <div>
          <h1 className={styles.pageTitle}>Creators &amp; Roster</h1>
          <p className={styles.pageSubtitle}>
            Discover vetted creators and invite them straight to an active
            campaign brief.
          </p>
        </div>
      </header>

      <div className={styles.filterRow}>
        <input
          type="search"
          aria-label="Search roster"
          placeholder="Search creators by name, niche, or city..."
          value={search}
          onChange={(e) => setSearch(e.target.value)}
          className={styles.searchInput}
        />
        <SegmentedControl
          label="Filter tier"
          value={tier}
          options={[
            { value: "all", label: "All" },
            { value: "bronze", label: "Bronze" },
            { value: "silver", label: "Silver" },
            { value: "gold", label: "Gold" },
          ]}
          onChange={setTier}
        />
      </div>

      <div className={styles.twoColEqual}>
        {filtered.map((creator) => {
          const isInvited = invited.includes(creator.handle);
          return (
            <article key={creator.handle} className={styles.creatorCard}>
              <div className={styles.creatorHead}>
                <div className="flex items-start gap-3">
                  <span
                    className={styles.avatar}
                    aria-hidden="true"
                    style={{
                      background: `linear-gradient(135deg, ${creator.accent_color}, #171c37)`,
                    }}
                  >
                    {initials(creator.display_name)}
                  </span>
                  <div>
                    <div className="flex items-center gap-2 flex-wrap">
                      <h2 className="font-semibold text-base text-ink">
                        {creator.display_name}
                      </h2>
                      <TierBadge tier={creator.tier as CreatorTier} />
                    </div>
                    <p className="text-xs text-ink-muted mt-0.5">
                      {creator.location} · ★ {creator.rating.toFixed(1)} ·{" "}
                      {creator.on_time_pct}% on-time
                    </p>
                  </div>
                </div>

                <div className="text-right">
                  <strong className="text-sm font-bold text-ink block">
                    ${creator.ugc_rate_cents / 100}/vid
                  </strong>
                  <span className="text-[11px] text-ink-muted">
                    Canvas ${creator.canvas_base_cents / 100}/mo
                  </span>
                </div>
              </div>

              <p className="text-sm text-ink-body">{creator.tagline}</p>

              <div className={styles.pillRow}>
                {creator.niches.map((n) => (
                  <span key={n} className={styles.chip}>
                    {n}
                  </span>
                ))}
              </div>

              <div className="flex items-center justify-between gap-2 pt-2 border-t border-line">
                <Link
                  href={`/creator/${creator.handle}`}
                  className="inline-flex items-center gap-1 text-xs font-semibold text-action hover:underline"
                >
                  <span>View portfolio</span>
                  <ArrowUpRight size={13} aria-hidden="true" />
                </Link>
                <OnsetButton
                  type="button"
                  variant={isInvited ? "secondary" : "primary"}
                  size="md"
                  onClick={() => invite(creator.handle)}
                >
                  {isInvited ? (
                    <>
                      <Check size={14} aria-hidden="true" />
                      <span>Invited</span>
                    </>
                  ) : (
                    <span>Invite to brief</span>
                  )}
                </OnsetButton>
              </div>
            </article>
          );
        })}
      </div>
    </div>
  );
}

export function BrandReviewsView() {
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
  return (
    <div className={styles.stack}>
      <header className={styles.pageHeader}>
        <div>
          <h1 className={styles.pageTitle}>Payouts &amp; Billing</h1>
          <p className={styles.pageSubtitle}>
            Transparent weekly protected payouts with automatic release after
            approval.
          </p>
        </div>
      </header>

      <section className={styles.darkCard}>
        <div className={styles.cardHeader}>
          <span className="inline-flex items-center gap-2 text-sm font-semibold text-white/90">
            <ShieldCheck size={18} style={{ color: "var(--color-lime)" }} />
            <span>Protected balance this cycle</span>
          </span>
          <span className={styles.limeTag}>Weekly auto-release</span>
        </div>
        <p className={styles.bigAmount}>$1,180.00 USD</p>
        <p className={styles.cardSub}>
          10% platform fee · 4.5% payment processing · Demo preview (no live
          charges).
        </p>
      </section>

      <section className={styles.card}>
        <h2 className={styles.cardTitle}>Recent creator payouts</h2>
        <div className={styles.tableWrap}>
          <table className={styles.table}>
            <thead>
              <tr>
                <th>Creator</th>
                <th>Campaign</th>
                <th>Format</th>
                <th>Amount</th>
                <th>Status</th>
              </tr>
            </thead>
            <tbody>
              {SAMPLE_PAYOUTS.map((row) => (
                <tr key={row.id}>
                  <td>
                    <strong>{row.creator}</strong>
                  </td>
                  <td>{row.campaign}</td>
                  <td>{row.format}</td>
                  <td>
                    <strong>{row.amount}</strong>
                  </td>
                  <td>
                    <PayoutChip stage={row.stage} label={row.stageLabel} />
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </section>
    </div>
  );
}
