"use client";

import { useMemo, useRef, useState, useSyncExternalStore } from "react";
import Image from "next/image";
import Link from "next/link";
import { useRouter } from "next/navigation";
import {
  ArrowLeft,
  ArrowRight,
  Check,
  Loader2,
  Mail,
  Minus,
  Plus,
  Rocket,
  ShieldCheck,
  SlidersHorizontal,
  Sparkles,
  UploadCloud,
  X,
} from "lucide-react";
import {
  TIER_SPECS,
  campaignCosts,
  type CampaignFormat,
  type CreatorTier,
  type GeneratedBrief,
} from "@/lib/domain";
import { getAmplifyBrowserClient } from "@/lib/amplify-client";
import { makeCampaign, saveCampaign } from "@/lib/campaigns";
import { campaignWorkspace, useAccount } from "@/lib/use-account";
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
  SegmentedControl,
} from "@/components/ui";
import styles from "./CampaignWizard.module.css";

const WIZARD_STEPS = [
  { id: 0, label: "Campaign" },
  { id: 1, label: "Requirements" },
  { id: 2, label: "Payments" },
  { id: 3, label: "Settings" },
  { id: 4, label: "Brief" },
  { id: 5, label: "Review" },
] as const;

const ALL_PLATFORMS = [
  { id: "TikTok", defaultPosts: 15 },
  { id: "Instagram", defaultPosts: 10 },
  { id: "YouTube", defaultPosts: 5 },
  { id: "Facebook", defaultPosts: 4 },
  { id: "X", defaultPosts: 4 },
  { id: "LinkedIn", defaultPosts: 3 },
] as const;

const VIEW_MILESTONES = [
  { label: "100K views", views: 100_000 },
  { label: "500K views", views: 500_000 },
  { label: "1M views", views: 1_000_000 },
  { label: "2M views", views: 2_000_000 },
] as const;

interface DigestConfig {
  frequency: "Monday 9:00 AM" | "Friday 4:00 PM" | "Bi-weekly";
  channel: "Email" | "Slack" | "Email + Slack";
  recipient: string;
  showMetrics: boolean;
  showLeaderboard: boolean;
  showCallouts: boolean;
  showDueSoon: boolean;
}

function SwitchRow({
  title,
  description,
  checked,
  onToggle,
  featured,
  extra,
}: {
  title: string;
  description: string;
  checked: boolean;
  onToggle: () => void;
  featured?: boolean;
  extra?: React.ReactNode;
}) {
  return (
    <div
      className={[styles.switchRow, featured ? styles.switchRowFeatured : ""]
        .filter(Boolean)
        .join(" ")}
    >
      <div className={styles.switchMeta}>
        <span className={styles.switchTitle}>{title}</span>
        <span className={styles.switchDesc}>{description}</span>
      </div>
      <div className="flex items-center gap-2.5 shrink-0">
        {extra}
        <button
          type="button"
          role="switch"
          aria-checked={checked}
          aria-label={title}
          onClick={onToggle}
          className={[
            styles.switchToggle,
            checked ? styles.switchToggleOn : "",
          ]
            .filter(Boolean)
            .join(" ")}
        >
          <span className={styles.switchThumb} />
        </button>
      </div>
    </div>
  );
}

export function CampaignWizard() {
  const router = useRouter();
  const account = useAccount();
  const profile = useSyncExternalStore(
    subscribeWorkspaceProfile,
    readWorkspaceProfile,
    () => DEFAULT_WORKSPACE_PROFILE,
  );

  const [step, setStep] = useState(0);

  // Step 1: Campaign
  const [title, setTitle] = useState(
    `${profile.brandName} · Creator Growth Sprint`,
  );
  const [productUrl, setProductUrl] = useState(profile.brandWebsite);
  const [format, setFormat] = useState<CampaignFormat>("canvas");
  const [tier, setTier] = useState<CreatorTier>("silver");

  // Step 2: Requirements
  const [selectedPlatforms, setSelectedPlatforms] = useState<string[]>([
    "TikTok",
    "Instagram",
  ]);
  const [postsByPlatform, setPostsByPlatform] = useState<
    Record<string, number>
  >({
    TikTok: 15,
    Instagram: 10,
    YouTube: 5,
    Facebook: 4,
    X: 4,
    LinkedIn: 3,
  });
  const [warmups, setWarmups] = useState(2);
  const [trialPeriod, setTrialPeriod] = useState(true);
  const [hashtags, setHashtags] = useState<string[]>([
    "#Ad",
    `#${profile.brandName.replace(/[^a-zA-Z0-9]/g, "")}`,
  ]);
  const [tagInput, setTagInput] = useState("");
  const [verifyAccounts, setVerifyAccounts] = useState(true);
  const [requireAdsAccess, setRequireAdsAccess] = useState(true);

  // Step 3: Payments
  const [baseRate, setBaseRate] = useState(TIER_SPECS.silver.canvasBaseUsd);
  const [cpmRate, setCpmRate] = useState(TIER_SPECS.silver.canvasCpmUsd);
  const [bonusCap, setBonusCap] = useState(1200);
  const [videosPerCreator, setVideosPerCreator] = useState(4);
  const [crosspostMode, setCrosspostMode] = useState<
    "independent" | "combined"
  >("independent");
  const [selectedMilestoneIdx, setSelectedMilestoneIdx] = useState(1);

  // Step 4: Settings & Weekly Digest
  const [requireVerifiedId, setRequireVerifiedId] = useState(true);
  const [enableVideoReviews, setEnableVideoReviews] = useState(true);
  const [acceptPublishedLinks, setAcceptPublishedLinks] = useState(true);
  const [prorateShortCycles, setProrateShortCycles] = useState(true);
  const [createChatChannel, setCreateChatChannel] = useState(true);
  const [digestEnabled, setDigestEnabled] = useState(true);
  const [digestConfig, setDigestConfig] = useState<DigestConfig>({
    frequency: "Monday 9:00 AM",
    channel: "Email + Slack",
    recipient: "growth@orbit-notes.example",
    showMetrics: true,
    showLeaderboard: true,
    showCallouts: true,
    showDueSoon: true,
  });
  const digestDialogRef = useRef<HTMLDialogElement>(null);

  // Step 5: Brief
  const [briefTab, setBriefTab] = useState<"write" | "preview">("write");
  const [briefOverview, setBriefOverview] = useState(
    `Create authentic short-form clips showing how ${profile.brandName} solves daily workflow friction in under 30 seconds. Lead with a relatable hook, demonstrate the product on screen within 5 seconds, and close with a clear free-trial CTA.`,
  );
  const [hooks, setHooks] = useState<string[]>([
    `Stop wasting 30 minutes every night rewriting messy notes. Watch how ${profile.brandName} turns voice memos into a clear plan.`,
    `POV: You stopped typing everything out and let ${profile.brandName} organize your whole week in 10 seconds.`,
    `Three study workflow tweaks I wish I knew before finals (featuring ${profile.brandName}).`,
  ]);
  const [dos, setDos] = useState<string[]>([
    "Show the product clearly on screen within the first 5 seconds",
    "Place #Ad visibly in frame at 0:00 and in the caption",
    "Speak naturally in handheld 9:16 vertical framing",
  ]);
  const [donts, setDonts] = useState<string[]>([
    "Avoid scripted infomercial tone or studio-only backdrops",
    "Do not mention competitor pricing or unverified claims",
  ]);
  const [refAssets, setRefAssets] = useState<string[]>([
    "Brand-Kit-Logos-2026.zip",
    "Top-Converting-Hook-Reference.mp4",
  ]);
  const [aiLoading, setAiLoading] = useState(false);
  const [aiError, setAiError] = useState<string | null>(null);
  const [aiSource, setAiSource] = useState<string | null>(null);
  // The last brief from /api/ai/brief; launching saves it with the edits above.
  const [generatedBrief, setGeneratedBrief] = useState<GeneratedBrief | null>(null);
  const autoOverview = useRef(briefOverview);
  const [launching, setLaunching] = useState(false);
  const [launchError, setLaunchError] = useState<string | null>(null);

  // Copilot state
  const [copilotReply, setCopilotReply] = useState<string>(
    "I track your choices live across all 6 steps. Ask about pay structures, creator rates, or weekly payout protection anytime.",
  );

  const spec = TIER_SPECS[tier];
  const totalPostsPerCreator = useMemo(
    () =>
      selectedPlatforms.reduce(
        (sum, plat) => sum + (postsByPlatform[plat] ?? 4),
        0,
      ),
    [selectedPlatforms, postsByPlatform],
  );

  const creatorBaseSubtotal =
    format === "canvas" ? baseRate : spec.ugcStandardUsd * videosPerCreator;
  const costs = campaignCosts(creatorBaseSubtotal);
  const creatorFeeUsd = +(
    creatorBaseSubtotal *
    (spec.creatorFeePct / 100)
  ).toFixed(2);
  const creatorNetUsd = +(creatorBaseSubtotal - creatorFeeUsd).toFixed(2);
  const weeklyBudgetUsd = +(costs.total / 4).toFixed(2);
  const briefGoal = `${title} across ${selectedPlatforms.join(", ")}`;

  function payoutAtViews(views: number): number {
    if (format === "classic_ugc") return creatorBaseSubtotal;
    const bonus = Math.min(bonusCap, (views / 1000) * cpmRate);
    return Math.round(baseRate + bonus);
  }

  const activeMilestone =
    VIEW_MILESTONES[selectedMilestoneIdx] ?? VIEW_MILESTONES[1];
  const activeMilestonePayout = payoutAtViews(activeMilestone.views);

  function handleTierChange(nextTier: CreatorTier) {
    setTier(nextTier);
    setBaseRate(TIER_SPECS[nextTier].canvasBaseUsd);
    setCpmRate(TIER_SPECS[nextTier].canvasCpmUsd);
  }

  function togglePlatform(platformId: string) {
    setSelectedPlatforms((prev) => {
      if (prev.includes(platformId)) {
        return prev.length > 1 ? prev.filter((p) => p !== platformId) : prev;
      }
      return [...prev, platformId];
    });
  }

  function adjustPosts(platformId: string, delta: number) {
    setPostsByPlatform((prev) => ({
      ...prev,
      [platformId]: Math.max(1, Math.min(45, (prev[platformId] ?? 5) + delta)),
    }));
  }

  function addTag() {
    const clean = tagInput.trim();
    if (!clean) return;
    if (!hashtags.includes(clean)) {
      setHashtags((prev) => [...prev, clean]);
    }
    setTagInput("");
  }

  // Signed-in brands get Amazon Bedrock; everyone else gets the local template.
  async function requestBrief(): Promise<Response> {
    const session =
      account.kind === "signed-in"
        ? await getAmplifyBrowserClient()?.auth.getSession()
        : null;
    const token = session?.data.session?.access_token;
    return fetch("/api/ai/brief", {
      method: "POST",
      headers: {
        "content-type": "application/json",
        ...(token && { Authorization: `Bearer ${token}` }),
      },
      body: JSON.stringify({
        productUrl: productUrl || "https://orbit-notes.example",
        brandName: profile.brandName,
        format,
        tier,
        goal: briefGoal,
        videoCount: format === "canvas" ? totalPostsPerCreator : videosPerCreator,
      }),
    });
  }

  async function handleWriteWithAI() {
    setAiLoading(true);
    setAiError(null);
    try {
      const res = await requestBrief();
      const data = await res.json();
      if (!res.ok) {
        setAiError(data.error ?? "Could not draft brief right now.");
      } else {
        const brief = data as GeneratedBrief;
        setGeneratedBrief(brief);
        const overview = `${brief.valueProp} Target audience: ${brief.targetAudience}. Required closing CTA: "${brief.cta}" (${brief.targetDurationSec}s target clip).`;
        autoOverview.current = overview;
        setBriefOverview(overview);
        if (brief.hooks?.length) {
          setHooks(brief.hooks.map((h) => `${h.angle}: ${h.script}`));
        }
        if (brief.dosAndDonts?.dos?.length) setDos(brief.dosAndDonts.dos);
        if (brief.dosAndDonts?.donts?.length) setDonts(brief.dosAndDonts.donts);
        setAiSource(
          brief.source === "amazon-bedrock"
            ? "Drafted with Amazon Bedrock"
            : "Drafted with Onset Brief AI",
        );
      }
    } catch {
      setAiError("Network error while drafting brief.");
    } finally {
      setAiLoading(false);
    }
  }

  function handleCopilotQuestion(topic: "model" | "rates" | "protection") {
    if (topic === "model") {
      setCopilotReply(
        format === "canvas"
          ? `Canvas works best for steady organic reach (${totalPostsPerCreator} posts/creator across ${selectedPlatforms.join(" + ")}). You pay $${baseRate} base + $${cpmRate.toFixed(2)} CPM capped at $${bonusCap}.`
          : `Classic UGC is ideal for paid ads & hook testing: fixed $${spec.ugcStandardUsd}/video across ${videosPerCreator} clips with zero CPM variance.`,
      );
      return;
    }
    if (topic === "rates") {
      setCopilotReply(
        `${spec.label} creators average ${spec.ugcBandUsd}/video for Classic UGC and $${spec.canvasBaseUsd}/mo base + $${spec.canvasCpmUsd.toFixed(2)} CPM for Canvas. Platform fee for ${spec.label} creators is ${spec.creatorFeePct}%.`,
      );
      return;
    }
    setCopilotReply(
      `Every weekly cycle ($${weeklyBudgetUsd.toFixed(2)}/wk) charges on Day 1, runs Amazon Bedrock compliance checks on Day 7 with a 48h objection window, and releases funds on Day 9 automatically.`,
    );
  }

  // Saves the campaign brief (in this browser for the demo, in Amplify once
  // signed in) and opens it so the brand can assign creators.
  async function handleLaunch() {
    if (launching || account.kind === "loading") return;
    if (account.kind === "signed-out") {
      setLaunchError("Sign in to save and launch this campaign.");
      return;
    }
    if (account.kind === "error") {
      setLaunchError("Unable to check your session. Reload to try again.");
      return;
    }
    setLaunching(true);
    setLaunchError(null);
    try {
      let base = generatedBrief;
      if (!base) {
        const res = await requestBrief();
        if (!res.ok) throw new Error("brief");
        base = (await res.json()) as GeneratedBrief;
      }
      const briefHooks = hooks
        .map((text) => text.trim())
        .filter(Boolean)
        .map(
          (text) =>
            base.hooks.find((h) => `${h.angle}: ${h.script}` === text) ?? {
              angle: "",
              script: text,
            },
        );
      const overview = briefOverview.trim();
      const campaign = makeCampaign(
        {
          ...base,
          campaignTitle: title.trim() || base.campaignTitle,
          format,
          recommendedTier: tier,
          valueProp:
            overview && overview !== autoOverview.current ? overview : base.valueProp,
          hooks: briefHooks.length ? briefHooks : base.hooks,
          dosAndDonts: {
            dos: dos.map((d) => d.trim()).filter(Boolean),
            donts: donts.map((d) => d.trim()).filter(Boolean),
          },
        },
        {
          productUrl: productUrl || "https://orbit-notes.example",
          goal: briefGoal,
          videoCount: format === "canvas" ? 30 : videosPerCreator,
          weeklyPayoutCents: Math.max(1, Math.round(weeklyBudgetUsd * 100)),
        },
      );
      await saveCampaign(campaignWorkspace(account), campaign);
      router.push(`/app/brand/campaigns/${campaign.id}`);
    } catch {
      setLaunchError("Could not save the campaign. Please try again.");
      setLaunching(false);
    }
  }

  // SVG Earnings Curve Points
  const svgPoints = useMemo(() => {
    const xs = [24, 128, 232, 336, 440];
    const viewMarks = [0, 100_000, 500_000, 1_000_000, 2_000_000];
    const payouts = viewMarks.map((v) =>
      format === "classic_ugc"
        ? creatorBaseSubtotal
        : Math.round(baseRate + Math.min(bonusCap, (v / 1000) * cpmRate)),
    );
    const maxPay = Math.max(1, ...payouts) * 1.12;
    return xs.map((x, idx) => {
      const val = payouts[idx];
      const y = Math.round(138 - (val / maxPay) * 108);
      return { x, y, val, views: viewMarks[idx] };
    });
  }, [format, creatorBaseSubtotal, baseRate, bonusCap, cpmRate]);

  const curvePath = svgPoints
    .map((pt, i) => `${i === 0 ? "M" : "L"} ${pt.x} ${pt.y}`)
    .join(" ");
  const areaPath = `${curvePath} L ${svgPoints[svgPoints.length - 1].x} 148 L ${svgPoints[0].x} 148 Z`;

  return (
    <div className={styles.wizardShell}>
      {/* Left 6-Step Stepper Rail */}
      <aside className={styles.rail} aria-label="Campaign wizard steps">
        <div>
          <Link href="/app/brand/campaigns" className={styles.railBrand}>
            <Image src="/onset.svg" width={26} height={26} alt="" />
            <span>Onset</span>
          </Link>
          <p className={styles.railCaption}>New campaign draft</p>
        </div>

        <nav className={styles.stepList} aria-label="Wizard progress">
          {WIZARD_STEPS.map((item) => {
            const isActive = step === item.id;
            const isDone = step > item.id;
            return (
              <button
                key={item.id}
                type="button"
                onClick={() => setStep(item.id)}
                aria-current={isActive ? "step" : undefined}
                className={[
                  styles.stepBtn,
                  isActive ? styles.stepBtnActive : "",
                  isDone ? styles.stepBtnDone : "",
                ]
                  .filter(Boolean)
                  .join(" ")}
              >
                <span className={styles.stepDot} aria-hidden="true">
                  {isDone ? <Check size={13} strokeWidth={2.7} /> : item.id + 1}
                </span>
                <span>{item.label}</span>
              </button>
            );
          })}
        </nav>

        <div className={styles.railFooter}>
          <Link href="/app/brand/campaigns" className={styles.closeDraft}>
            <ArrowLeft size={14} aria-hidden="true" />
            <span>Close Draft</span>
          </Link>
        </div>
      </aside>

      {/* Center Step Workspace */}
      <section className={styles.stage} aria-live="polite">
        <header className={styles.stageHeader}>
          <span className={styles.stepEyebrow}>
            Step {step + 1} of {WIZARD_STEPS.length} · {WIZARD_STEPS[step].label}
          </span>
          <h1 className={styles.stageTitle}>
            {step === 0 && "Name your campaign and pick a format"}
            {step === 1 && "Define channels, cadence, and rules"}
            {step === 2 && "Configure creator payouts & CPM curve"}
            {step === 3 && "Set reviews, protections & weekly digest"}
            {step === 4 && "Write the brief or draft with AI"}
            {step === 5 && "Review and launch your campaign"}
          </h1>
          <p className={styles.stageSub}>
            {step === 0 &&
              "Set the core structure so Onset matches the right creator tier and payout protection."}
            {step === 1 &&
              "Choose where creators post, how many clips count per cycle, and mandatory disclosures."}
            {step === 2 &&
              "Visualize how creator payouts scale with verified views, backed by weekly Day 1 to Day 9 protection."}
            {step === 3 &&
              "Automate Bedrock video compliance checks and customize your team's weekly performance digest."}
            {step === 4 &&
              "Give creators clear hooks, visual Do's & Don'ts, and reference clips before they start filming."}
            {step === 5 &&
              "Double-check your settings before publishing the brief to your creator roster."}
          </p>
        </header>

        {/* STEP 1: CAMPAIGN */}
        {step === 0 && (
          <>
            <div className={styles.card}>
              <div className={styles.fieldGrid}>
                <div className={styles.field}>
                  <label htmlFor="wiz-title">Campaign title</label>
                  <input
                    id="wiz-title"
                    value={title}
                    onChange={(e) => setTitle(e.target.value)}
                    placeholder="e.g. Orbit Notes · Q4 Creator Sprint"
                    className={styles.input}
                  />
                </div>
                <div className={styles.field}>
                  <label htmlFor="wiz-url">Product or app URL</label>
                  <input
                    id="wiz-url"
                    type="url"
                    value={productUrl}
                    onChange={(e) => setProductUrl(e.target.value)}
                    placeholder="https://yourbrand.com"
                    className={styles.input}
                  />
                </div>
              </div>
            </div>

            <div className={styles.card}>
              <div className={styles.sectionHeading}>
                <h2 className={styles.sectionTitle}>Campaign format</h2>
                <Badge tone="accent">Switch anytime</Badge>
              </div>
              <div className={styles.optionGrid2}>
                <button
                  type="button"
                  onClick={() => setFormat("canvas")}
                  className={[
                    styles.choiceCard,
                    format === "canvas" ? styles.choiceCardActive : "",
                  ]
                    .filter(Boolean)
                    .join(" ")}
                >
                  <div className={styles.choiceHead}>
                    <span className={styles.choiceTitle}>
                      Canvas · Organic Engine
                    </span>
                    <Badge tone="accent">Popular</Badge>
                  </div>
                  <span className={styles.choiceMeta}>
                    Monthly base retainer + verified CPM bonus. Creators publish
                    on TikTok, Reels &amp; Shorts with automatic view tracking.
                  </span>
                </button>

                <button
                  type="button"
                  onClick={() => setFormat("classic_ugc")}
                  className={[
                    styles.choiceCard,
                    format === "classic_ugc" ? styles.choiceCardActive : "",
                  ]
                    .filter(Boolean)
                    .join(" ")}
                >
                  <div className={styles.choiceHead}>
                    <span className={styles.choiceTitle}>
                      Classic UGC · Fixed Video
                    </span>
                    <Badge tone="neutral">Paid ads</Badge>
                  </div>
                  <span className={styles.choiceMeta}>
                    Fixed rate per approved video delivered privately to S3 for
                    Meta, TikTok, or YouTube ad campaigns.
                  </span>
                </button>
              </div>
            </div>

            <div className={styles.card}>
              <div className={styles.sectionHeading}>
                <h2 className={styles.sectionTitle}>Creator tier</h2>
                <span className="text-xs text-ink-muted">
                  Transparent platform rates
                </span>
              </div>
              <div className={styles.optionGrid3}>
                {(["bronze", "silver", "gold"] as const).map((t) => {
                  const info = TIER_SPECS[t];
                  const active = tier === t;
                  return (
                    <button
                      key={t}
                      type="button"
                      onClick={() => handleTierChange(t)}
                      className={[
                        styles.choiceCard,
                        active ? styles.choiceCardActive : "",
                      ]
                        .filter(Boolean)
                        .join(" ")}
                    >
                      <div className={styles.choiceHead}>
                        <span className={styles.choiceTitle}>{info.label}</span>
                        <span className="text-xs font-bold text-action">
                          {format === "canvas"
                            ? `$${info.canvasBaseUsd}/mo`
                            : `$${info.ugcStandardUsd}/vid`}
                        </span>
                      </div>
                      <span className={styles.choiceMeta}>
                        {info.requirement}
                      </span>
                    </button>
                  );
                })}
              </div>
            </div>
          </>
        )}

        {/* STEP 2: REQUIREMENTS */}
        {step === 1 && (
          <>
            <div className={styles.card}>
              <div className={styles.sectionHeading}>
                <h2 className={styles.sectionTitle}>Target platforms</h2>
                <Badge tone="accent">
                  {selectedPlatforms.length} active · {totalPostsPerCreator}{" "}
                  posts / creator
                </Badge>
              </div>
              <div className={styles.platformChipGrid}>
                {ALL_PLATFORMS.map((plat) => {
                  const active = selectedPlatforms.includes(plat.id);
                  return (
                    <button
                      key={plat.id}
                      type="button"
                      onClick={() => togglePlatform(plat.id)}
                      className={[
                        styles.platformChip,
                        active ? styles.platformChipActive : "",
                      ]
                        .filter(Boolean)
                        .join(" ")}
                    >
                      {active && <Check size={14} strokeWidth={2.6} />}
                      <span>{plat.id}</span>
                    </button>
                  );
                })}
              </div>

              <div className={styles.stepperList}>
                {selectedPlatforms.map((plat) => (
                  <div key={plat} className={styles.stepperRow}>
                    <div>
                      <strong className="text-sm font-semibold text-ink">
                        {plat} posts per creator
                      </strong>
                      <span className="block text-xs text-ink-muted">
                        Tracked automatically via verified creator handle
                      </span>
                    </div>
                    <div className={styles.stepperControls}>
                      <button
                        type="button"
                        aria-label={`Decrease ${plat} posts`}
                        className={styles.stepperBtn}
                        onClick={() => adjustPosts(plat, -1)}
                      >
                        <Minus size={14} />
                      </button>
                      <span className={styles.stepperValue}>
                        {postsByPlatform[plat] ?? 5}
                      </span>
                      <button
                        type="button"
                        aria-label={`Increase ${plat} posts`}
                        className={styles.stepperBtn}
                        onClick={() => adjustPosts(plat, 1)}
                      >
                        <Plus size={14} />
                      </button>
                    </div>
                  </div>
                ))}
              </div>
            </div>

            <div className={styles.card}>
              <h2 className={styles.sectionTitle}>
                Warmups, trial &amp; qualifying tags
              </h2>

              <div className={styles.stepperRow}>
                <div>
                  <strong className="text-sm font-semibold text-ink">
                    Account warmup clips (optional)
                  </strong>
                  <span className="block text-xs text-ink-muted">
                    Organic clips before branded posts on fresh Canvas accounts
                  </span>
                </div>
                <div className={styles.stepperControls}>
                  <button
                    type="button"
                    aria-label="Decrease warmups"
                    className={styles.stepperBtn}
                    onClick={() => setWarmups((w) => Math.max(0, w - 1))}
                  >
                    <Minus size={14} />
                  </button>
                  <span className={styles.stepperValue}>{warmups}</span>
                  <button
                    type="button"
                    aria-label="Increase warmups"
                    className={styles.stepperBtn}
                    onClick={() => setWarmups((w) => Math.min(5, w + 1))}
                  >
                    <Plus size={14} />
                  </button>
                </div>
              </div>

              <div className={styles.field}>
                <label htmlFor="wiz-tag-input">
                  Required hashtags &amp; keywords (which posts count)
                </label>
                <div className={styles.tagRow}>
                  {hashtags.map((tag) => (
                    <span key={tag} className={styles.tagPill}>
                      <span>{tag}</span>
                      <button
                        type="button"
                        aria-label={`Remove ${tag}`}
                        className={styles.tagRemove}
                        onClick={() =>
                          setHashtags((prev) => prev.filter((t) => t !== tag))
                        }
                      >
                        <X size={12} />
                      </button>
                    </span>
                  ))}
                </div>
                <div className="flex gap-2 mt-1">
                  <input
                    id="wiz-tag-input"
                    value={tagInput}
                    onChange={(e) => setTagInput(e.target.value)}
                    onKeyDown={(e) => {
                      if (e.key === "Enter") {
                        e.preventDefault();
                        addTag();
                      }
                    }}
                    placeholder="Add hashtag or required keyword (e.g. #StudyHack)"
                    className={styles.input}
                  />
                  <OnsetButton
                    type="button"
                    variant="secondary"
                    size="md"
                    onClick={addTag}
                  >
                    Add
                  </OnsetButton>
                </div>
              </div>

              <div className={styles.switchList}>
                <SwitchRow
                  title="Include 7-day trial cycle"
                  description="Test creator hook chemistry for 1 protected week before committing to a full month."
                  checked={trialPeriod}
                  onToggle={() => setTrialPeriod((v) => !v)}
                />
                <SwitchRow
                  title="Verify creator accounts"
                  description="Connect official TikTok, IG, and YouTube handles for 6-hour view sync."
                  checked={verifyAccounts}
                  onToggle={() => setVerifyAccounts((v) => !v)}
                />
                <SwitchRow
                  title="Require Spark Ads / Partnership code"
                  description="Creators supply ad authorization codes for top-performing clips."
                  checked={requireAdsAccess}
                  onToggle={() => setRequireAdsAccess((v) => !v)}
                />
              </div>
            </div>
          </>
        )}

        {/* STEP 3: PAYMENTS */}
        {step === 2 && (
          <>
            <div className={styles.card}>
              <div className={styles.sectionHeading}>
                <h2 className={styles.sectionTitle}>Payout model</h2>
                <SegmentedControl
                  label="Payout model"
                  value={format}
                  options={[
                    { value: "canvas", label: "Hybrid Base + CPM" },
                    { value: "classic_ugc", label: "Fixed per Video" },
                  ]}
                  onChange={setFormat}
                />
              </div>

              {format === "canvas" ? (
                <div className={styles.fieldGrid}>
                  <div className={styles.field}>
                    <label htmlFor="wiz-base">
                      Base retainer (${baseRate} / mo)
                    </label>
                    <input
                      id="wiz-base"
                      type="range"
                      min={250}
                      max={1200}
                      step={50}
                      value={baseRate}
                      onChange={(e) => setBaseRate(Number(e.target.value))}
                      className={styles.rangeInput}
                    />
                  </div>
                  <div className={styles.field}>
                    <label htmlFor="wiz-cpm">
                      CPM bonus (${cpmRate.toFixed(2)} / 1k views)
                    </label>
                    <input
                      id="wiz-cpm"
                      type="range"
                      min={0.5}
                      max={2.5}
                      step={0.1}
                      value={cpmRate}
                      onChange={(e) => setCpmRate(Number(e.target.value))}
                      className={styles.rangeInput}
                    />
                  </div>
                  <div className={styles.field}>
                    <label htmlFor="wiz-cap">
                      Max CPM bonus cap (${bonusCap} / mo)
                    </label>
                    <input
                      id="wiz-cap"
                      type="range"
                      min={300}
                      max={2500}
                      step={100}
                      value={bonusCap}
                      onChange={(e) => setBonusCap(Number(e.target.value))}
                      className={styles.rangeInput}
                    />
                  </div>
                  <div className={styles.field}>
                    <label>Crosspost calculation</label>
                    <SegmentedControl
                      label="Crosspost calculation"
                      value={crosspostMode}
                      options={[
                        { value: "independent", label: "By platform" },
                        { value: "combined", label: "Combined" },
                      ]}
                      onChange={setCrosspostMode}
                      fullWidth
                    />
                  </div>
                </div>
              ) : (
                <div className={styles.stepperRow}>
                  <div>
                    <strong className="text-sm font-semibold text-ink">
                      Videos per creator (${spec.ugcStandardUsd} each ·{" "}
                      {spec.label} tier)
                    </strong>
                    <span className="block text-xs text-ink-muted">
                      Delivered privately to S3 with AI compliance audit
                    </span>
                  </div>
                  <div className={styles.stepperControls}>
                    <button
                      type="button"
                      aria-label="Decrease video count"
                      className={styles.stepperBtn}
                      onClick={() =>
                        setVideosPerCreator((c) => Math.max(1, c - 1))
                      }
                    >
                      <Minus size={14} />
                    </button>
                    <span className={styles.stepperValue}>
                      {videosPerCreator}
                    </span>
                    <button
                      type="button"
                      aria-label="Increase video count"
                      className={styles.stepperBtn}
                      onClick={() =>
                        setVideosPerCreator((c) => Math.min(12, c + 1))
                      }
                    >
                      <Plus size={14} />
                    </button>
                  </div>
                </div>
              )}
            </div>

            <section className={styles.darkCard}>
              <div className={styles.sectionHeading}>
                <div>
                  <h2 className={styles.sectionTitle}>
                    Creator earnings projection curve
                  </h2>
                  <p className="text-xs text-white/70 mt-0.5">
                    Click a view milestone to inspect live creator earnings.
                  </p>
                </div>
                <span
                  className="px-3 py-1 rounded-full text-xs font-bold"
                  style={{
                    background: "var(--color-lime)",
                    color: "var(--color-ink)",
                  }}
                >
                  {activeMilestone.label}: ${activeMilestonePayout}
                </span>
              </div>

              <svg
                viewBox="0 0 464 166"
                className={styles.curveSvg}
                role="img"
                aria-label="Creator earnings curve across verified views"
              >
                <defs>
                  <linearGradient id="curveArea" x1="0" y1="0" x2="0" y2="1">
                    <stop offset="0%" stopColor="#ddf76c" stopOpacity="0.34" />
                    <stop offset="100%" stopColor="#2948e8" stopOpacity="0.02" />
                  </linearGradient>
                </defs>
                <line
                  x1="24"
                  y1="148"
                  x2="440"
                  y2="148"
                  stroke="rgba(255,255,255,0.16)"
                  strokeWidth="1"
                />
                <path d={areaPath} fill="url(#curveArea)" />
                <path
                  d={curvePath}
                  fill="none"
                  stroke="#ddf76c"
                  strokeWidth="3"
                  strokeLinecap="round"
                  strokeLinejoin="round"
                />
                {svgPoints.map((pt, idx) => {
                  const isActive = idx === selectedMilestoneIdx + 1;
                  return (
                    <g key={pt.views}>
                      <circle
                        cx={pt.x}
                        cy={pt.y}
                        r={isActive ? 7 : 4.5}
                        fill={isActive ? "#ddf76c" : "#ffffff"}
                        stroke="#171c37"
                        strokeWidth="2"
                      />
                      <text
                        x={pt.x}
                        y={pt.y - 12}
                        textAnchor="middle"
                        fill={isActive ? "#ddf76c" : "rgba(255,255,255,0.78)"}
                        fontSize="11"
                        fontWeight="700"
                      >
                        ${pt.val}
                      </text>
                    </g>
                  );
                })}
              </svg>

              <div className={styles.milestoneRow}>
                {VIEW_MILESTONES.map((m, idx) => {
                  const active = idx === selectedMilestoneIdx;
                  return (
                    <button
                      key={m.label}
                      type="button"
                      onClick={() => setSelectedMilestoneIdx(idx)}
                      className={[
                        styles.milestoneBtn,
                        active ? styles.milestoneBtnActive : "",
                      ]
                        .filter(Boolean)
                        .join(" ")}
                    >
                      <span className="block text-[11px] opacity-75">
                        {m.label}
                      </span>
                      <strong className="text-sm font-bold">
                        ${payoutAtViews(m.views)}
                      </strong>
                    </button>
                  );
                })}
              </div>
            </section>

            <div className={styles.card}>
              <div className={styles.sectionHeading}>
                <span className="inline-flex items-center gap-2 font-semibold text-sm text-ink">
                  <ShieldCheck size={17} className="text-action" />
                  <span>Protected weekly cycle breakdown (per creator)</span>
                </span>
                <Badge tone="success">Day 1 → Day 7 → Day 9</Badge>
              </div>
              <div className={styles.costBreakdown}>
                <div className={styles.costRow}>
                  <span>Creator base budget</span>
                  <strong>${creatorBaseSubtotal.toFixed(2)}</strong>
                </div>
                <div className={styles.costRow}>
                  <span>Onset brand fee (10%)</span>
                  <span>${costs.fee.toFixed(2)}</span>
                </div>
                <div className={styles.costRow}>
                  <span>Payment processing estimate (4.5%)</span>
                  <span>${costs.processing.toFixed(2)}</span>
                </div>
                <div className={`${styles.costRow} ${styles.costTotal}`}>
                  <span>Total monthly (4 weekly cycles of ${weeklyBudgetUsd.toFixed(2)})</span>
                  <span>${costs.total.toFixed(2)} USD</span>
                </div>
                <div className={styles.costRow}>
                  <span className="text-xs text-ink-muted">
                    Creator net after {spec.label} {spec.creatorFeePct}% fee
                  </span>
                  <span className="text-xs font-semibold text-paid">
                    ${creatorNetUsd.toFixed(2)} USD net
                  </span>
                </div>
              </div>
            </div>
          </>
        )}

        {/* STEP 4: SETTINGS + WEEKLY DIGEST CUSTOMIZER */}
        {step === 3 && (
          <div className={styles.card}>
            <div className={styles.sectionHeading}>
              <h2 className={styles.sectionTitle}>
                Campaign controls &amp; automated reporting
              </h2>
              <Badge tone="accent">Protected by default</Badge>
            </div>

            <div className={styles.switchList}>
              <SwitchRow
                title="Require verified identity & country"
                description="Creators verify KYC and tax details (RFC / W-9) before funds release."
                checked={requireVerifiedId}
                onToggle={() => setRequireVerifiedId((v) => !v)}
              />
              <SwitchRow
                title="Enable AI + brand video reviews"
                description="Amazon Bedrock checks #Ad, brand mention, duration, and CTA before your sign-off."
                checked={enableVideoReviews}
                onToggle={() => setEnableVideoReviews((v) => !v)}
              />
              <SwitchRow
                title="Accept links to published posts"
                description="Sync cross-platform views every 6 hours without asking creators for screenshots."
                checked={acceptPublishedLinks}
                onToggle={() => setAcceptPublishedLinks((v) => !v)}
              />
              <SwitchRow
                title="Pro-rate short cycles"
                description="Automatically adjust Day 9 payouts when a creator joins mid-week."
                checked={prorateShortCycles}
                onToggle={() => setProrateShortCycles((v) => !v)}
              />
              <SwitchRow
                title="Create campaign chat channel"
                description="Keep brief clarifications and winning hook examples in one clean thread."
                checked={createChatChannel}
                onToggle={() => setCreateChatChannel((v) => !v)}
              />
              <SwitchRow
                featured
                title="Weekly campaign digest"
                description={`${digestConfig.frequency} via ${digestConfig.channel} · Metrics, creator leaderboard, AI callouts & due soon.`}
                checked={digestEnabled}
                onToggle={() => setDigestEnabled((v) => !v)}
                extra={
                  <OnsetButton
                    type="button"
                    variant="secondary"
                    size="md"
                    onClick={() => digestDialogRef.current?.showModal()}
                  >
                    <SlidersHorizontal size={14} />
                    <span>Customize</span>
                  </OnsetButton>
                }
              />
            </div>
          </div>
        )}

        {/* STEP 5: BRIEF */}
        {step === 4 && (
          <div className={styles.card}>
            <div className={styles.sectionHeading}>
              <SegmentedControl
                label="Brief mode"
                value={briefTab}
                options={[
                  { value: "write", label: "Write" },
                  { value: "preview", label: "Preview" },
                ]}
                onChange={setBriefTab}
              />
              <OnsetButton
                type="button"
                variant="primary"
                size="md"
                disabled={aiLoading}
                onClick={handleWriteWithAI}
              >
                {aiLoading ? (
                  <>
                    <Loader2 size={14} className="animate-spin" />
                    <span>Drafting brief...</span>
                  </>
                ) : (
                  <>
                    <Sparkles size={14} />
                    <span>Write with AI</span>
                  </>
                )}
              </OnsetButton>
            </div>

            {aiError && <Alert tone="error">{aiError}</Alert>}
            {aiSource && <Alert tone="success">{aiSource}. Review or tweak any line below.</Alert>}

            {briefTab === "write" ? (
              <>
                <div className={styles.field}>
                  <label htmlFor="wiz-brief-body">Campaign brief overview</label>
                  <textarea
                    id="wiz-brief-body"
                    rows={4}
                    value={briefOverview}
                    onChange={(e) => setBriefOverview(e.target.value)}
                    className={styles.textarea}
                  />
                </div>

                <div className={styles.field}>
                  <label>Opening hook ideas ({hooks.length})</label>
                  <div className="grid gap-2">
                    {hooks.map((hook, idx) => (
                      <input
                        key={idx}
                        value={hook}
                        aria-label={`Hook ${idx + 1}`}
                        onChange={(e) =>
                          setHooks((prev) =>
                            prev.map((h, i) =>
                              i === idx ? e.target.value : h,
                            ),
                          )
                        }
                        className={styles.input}
                      />
                    ))}
                  </div>
                </div>

                <div className={styles.optionGrid2}>
                  <div className={styles.reviewCard}>
                    <strong className="text-xs uppercase tracking-wider text-paid">
                      Do&apos;s
                    </strong>
                    <ul className="grid gap-1.5 text-sm text-ink-body">
                      {dos.map((item) => (
                        <li key={item} className="flex items-start gap-2">
                          <Check
                            size={14}
                            className="text-paid shrink-0 mt-1"
                          />
                          <span>{item}</span>
                        </li>
                      ))}
                    </ul>
                  </div>

                  <div className={styles.reviewCard}>
                    <strong className="text-xs uppercase tracking-wider text-error">
                      Don&apos;ts
                    </strong>
                    <ul className="grid gap-1.5 text-sm text-ink-body">
                      {donts.map((item) => (
                        <li key={item} className="flex items-start gap-2">
                          <X size={14} className="text-error shrink-0 mt-1" />
                          <span>{item}</span>
                        </li>
                      ))}
                    </ul>
                  </div>
                </div>

                <div className={styles.dropzone}>
                  <div className="flex items-center gap-3">
                    <UploadCloud size={20} className="text-action shrink-0" />
                    <div>
                      <strong className="text-sm font-semibold text-ink block">
                        Reference media ({refAssets.length} attached)
                      </strong>
                      <span className="text-xs text-ink-muted">
                        {refAssets.join(" · ")}
                      </span>
                    </div>
                  </div>
                  <OnsetButton
                    type="button"
                    variant="secondary"
                    size="md"
                    onClick={() =>
                      setRefAssets((prev) => [
                        ...prev,
                        `Winning-Hook-Sample-${prev.length + 1}.mp4`,
                      ])
                    }
                  >
                    + Add sample asset
                  </OnsetButton>
                </div>
              </>
            ) : (
              <div className="grid gap-4 p-4 rounded-2xl bg-[#f8faff] border border-[#e4eaf8]">
                <div className="flex items-center justify-between gap-2 flex-wrap">
                  <h3 className="text-lg font-bold text-ink">{title}</h3>
                  <Badge tone="accent">
                    {format === "canvas" ? "Canvas" : "Classic UGC"} ·{" "}
                    {spec.label}
                  </Badge>
                </div>
                <p className="text-sm text-ink-body leading-relaxed">
                  {briefOverview}
                </p>
                <div className="grid gap-1.5">
                  <strong className="text-xs uppercase tracking-wider text-ink-faint">
                    Hook Angles
                  </strong>
                  {hooks.map((hook, i) => (
                    <div
                      key={i}
                      className="p-2.5 rounded-xl bg-white border border-[#e6ebf8] text-sm text-ink"
                    >
                      &ldquo;{hook}&rdquo;
                    </div>
                  ))}
                </div>
                <div className={styles.tagRow}>
                  {hashtags.map((tag) => (
                    <span key={tag} className={styles.tagPill}>
                      {tag}
                    </span>
                  ))}
                </div>
              </div>
            )}
          </div>
        )}

        {/* STEP 6: REVIEW */}
        {step === 5 && (
          <div className={styles.card}>
            <div className={styles.optionGrid2}>
              <div className={styles.reviewCard}>
                <div className={styles.sectionHeading}>
                  <strong className="text-sm text-ink">1. Campaign</strong>
                  <button
                    type="button"
                    className={styles.editLink}
                    onClick={() => setStep(0)}
                  >
                    Edit
                  </button>
                </div>
                <p className="text-sm font-semibold text-ink">{title}</p>
                <p className="text-xs text-ink-muted">
                  {format === "canvas" ? "Canvas Retainer" : "Classic UGC"} ·{" "}
                  {spec.label} tier · {productUrl}
                </p>
              </div>

              <div className={styles.reviewCard}>
                <div className={styles.sectionHeading}>
                  <strong className="text-sm text-ink">2. Requirements</strong>
                  <button
                    type="button"
                    className={styles.editLink}
                    onClick={() => setStep(1)}
                  >
                    Edit
                  </button>
                </div>
                <p className="text-sm font-semibold text-ink">
                  {selectedPlatforms.join(", ")} ({totalPostsPerCreator}{" "}
                  posts/creator)
                </p>
                <p className="text-xs text-ink-muted">
                  Tags: {hashtags.join(" ")} · {warmups} warmup clips ·{" "}
                  {trialPeriod ? "7-day trial ON" : "No trial"}
                </p>
              </div>

              <div className={styles.reviewCard}>
                <div className={styles.sectionHeading}>
                  <strong className="text-sm text-ink">3. Payments</strong>
                  <button
                    type="button"
                    className={styles.editLink}
                    onClick={() => setStep(2)}
                  >
                    Edit
                  </button>
                </div>
                <p className="text-sm font-semibold text-ink">
                  {format === "canvas"
                    ? `$${baseRate}/mo + $${cpmRate.toFixed(2)} CPM (cap $${bonusCap})`
                    : `$${spec.ugcStandardUsd}/vid × ${videosPerCreator} videos`}
                </p>
                <p className="text-xs text-ink-muted">
                  Protected weekly cycle: ${weeklyBudgetUsd.toFixed(2)}/wk per
                  creator
                </p>
              </div>

              <div className={styles.reviewCard}>
                <div className={styles.sectionHeading}>
                  <strong className="text-sm text-ink">
                    4. Settings &amp; Digest
                  </strong>
                  <button
                    type="button"
                    className={styles.editLink}
                    onClick={() => setStep(3)}
                  >
                    Edit
                  </button>
                </div>
                <p className="text-sm font-semibold text-ink">
                  {enableVideoReviews
                    ? "AI + brand reviews enabled"
                    : "Direct publish"}
                </p>
                <p className="text-xs text-ink-muted">
                  {digestEnabled
                    ? `Weekly digest: ${digestConfig.frequency} (${digestConfig.channel})`
                    : "Weekly digest paused"}
                </p>
              </div>
            </div>

            <div className={styles.reviewCard}>
              <div className={styles.sectionHeading}>
                <strong className="text-sm text-ink">5. Brief &amp; Hooks</strong>
                <button
                  type="button"
                  className={styles.editLink}
                  onClick={() => setStep(4)}
                >
                  Edit
                </button>
              </div>
              <p className="text-xs text-ink-body leading-relaxed">
                {briefOverview}
              </p>
              <span className="text-xs text-ink-muted">
                {hooks.length} hook angles · {dos.length} Do&apos;s ·{" "}
                {refAssets.length} reference files attached
              </span>
            </div>
          </div>
        )}

        {/* Bottom Step Actions */}
        {launchError && (
          <Alert tone="error">
            {launchError}{" "}
            {account.kind === "signed-out" && (
              <Link href="/login" className="font-semibold underline">
                Sign in
              </Link>
            )}
          </Alert>
        )}
        <footer className={styles.stageActions}>
          <div>
            {step > 0 ? (
              <OnsetButton
                type="button"
                variant="secondary"
                size="md"
                onClick={() => setStep((s) => Math.max(0, s - 1))}
              >
                <ArrowLeft size={15} />
                <span>Back</span>
              </OnsetButton>
            ) : (
              <Link
                href="/app/brand/campaigns"
                className="text-sm font-semibold text-ink-muted hover:text-ink"
              >
                Cancel draft
              </Link>
            )}
          </div>

          <div>
            {step < WIZARD_STEPS.length - 1 ? (
              <OnsetButton
                type="button"
                variant="primary"
                size="lg"
                onClick={() =>
                  setStep((s) => Math.min(WIZARD_STEPS.length - 1, s + 1))
                }
              >
                <span>Continue to {WIZARD_STEPS[step + 1].label}</span>
                <ButtonAccentIcon>
                  <ArrowRight size={16} />
                </ButtonAccentIcon>
              </OnsetButton>
            ) : (
              <OnsetButton
                type="button"
                variant="primary"
                size="lg"
                onClick={handleLaunch}
                disabled={launching || account.kind === "loading"}
              >
                <span>{launching ? "Saving campaign..." : "Launch campaign"}</span>
                <ButtonAccentIcon>
                  {launching ? (
                    <Loader2 size={16} className="animate-spin" />
                  ) : (
                    <Rocket size={16} />
                  )}
                </ButtonAccentIcon>
              </OnsetButton>
            )}
          </div>
        </footer>
      </section>

      {/* Right Column: Onset Copilot Live Summary Rail */}
      <aside className={styles.copilotRail} aria-label="Onset Copilot summary">
        <div className={styles.copilotHeader}>
          <span className={styles.copilotBadge}>
            <span className={styles.copilotIcon} aria-hidden="true">
              <Sparkles size={15} />
            </span>
            <span>Onset Copilot</span>
          </span>
          <Badge tone="accent">Live draft</Badge>
        </div>

        <div className={styles.summaryList}>
          <button
            type="button"
            onClick={() => setStep(0)}
            className={[
              styles.summaryItem,
              step === 0 ? styles.summaryItemActive : "",
            ]
              .filter(Boolean)
              .join(" ")}
          >
            <span className={styles.summaryLabel}>1 · Campaign</span>
            <span className={styles.summaryValue}>
              {title || "Untitled"} ·{" "}
              {format === "canvas" ? "Canvas" : "Classic UGC"} ({spec.label})
            </span>
          </button>

          <button
            type="button"
            onClick={() => setStep(1)}
            className={[
              styles.summaryItem,
              step === 1 ? styles.summaryItemActive : "",
            ]
              .filter(Boolean)
              .join(" ")}
          >
            <span className={styles.summaryLabel}>2 · Requirements</span>
            <span className={styles.summaryValue}>
              {selectedPlatforms
                .map((p) => `${p} (${postsByPlatform[p] ?? 5})`)
                .join(" · ")}
            </span>
          </button>

          <button
            type="button"
            onClick={() => setStep(2)}
            className={[
              styles.summaryItem,
              step === 2 ? styles.summaryItemActive : "",
            ]
              .filter(Boolean)
              .join(" ")}
          >
            <span className={styles.summaryLabel}>3 · Payments</span>
            <span className={styles.summaryValue}>
              {format === "canvas"
                ? `$${baseRate} base + $${cpmRate.toFixed(2)} CPM`
                : `$${spec.ugcStandardUsd}/vid × ${videosPerCreator}`}{" "}
              · ${weeklyBudgetUsd.toFixed(2)}/wk
            </span>
          </button>

          <button
            type="button"
            onClick={() => setStep(3)}
            className={[
              styles.summaryItem,
              step === 3 ? styles.summaryItemActive : "",
            ]
              .filter(Boolean)
              .join(" ")}
          >
            <span className={styles.summaryLabel}>4 · Settings</span>
            <span className={styles.summaryValue}>
              {enableVideoReviews ? "AI Reviews ON" : "Direct publish"} ·{" "}
              {digestEnabled ? `Digest (${digestConfig.channel})` : "No digest"}
            </span>
          </button>

          <button
            type="button"
            onClick={() => setStep(4)}
            className={[
              styles.summaryItem,
              step === 4 ? styles.summaryItemActive : "",
            ]
              .filter(Boolean)
              .join(" ")}
          >
            <span className={styles.summaryLabel}>5 · Brief</span>
            <span className={styles.summaryValue}>
              {hooks.length} hooks · {hashtags.join(" ")}
            </span>
          </button>
        </div>

        <div className={styles.copilotBox}>
          <span className="text-xs font-semibold uppercase tracking-wider text-white/70">
            Ask Onset Copilot
          </span>
          <div className={styles.copilotReply}>{copilotReply}</div>
          <div className={styles.copilotPrompts}>
            <button
              type="button"
              className={styles.promptChip}
              onClick={() => handleCopilotQuestion("model")}
            >
              Which pay model fits?
            </button>
            <button
              type="button"
              className={styles.promptChip}
              onClick={() => handleCopilotQuestion("rates")}
            >
              Rates for {spec.label}?
            </button>
            <button
              type="button"
              className={styles.promptChip}
              onClick={() => handleCopilotQuestion("protection")}
            >
              How does Day 1 to 9 work?
            </button>
          </div>
        </div>
      </aside>

      {/* Native Dialog: Customize Weekly Campaign Digest Modal */}
      <dialog
        ref={digestDialogRef}
        className={styles.digestDialog}
        aria-labelledby="digest-modal-title"
      >
        <div className={styles.digestModalInner}>
          <div className={styles.digestModalHead}>
            <div className="flex items-center gap-2.5">
              <span className={styles.copilotIcon} aria-hidden="true">
                <Mail size={15} />
              </span>
              <div>
                <h2
                  id="digest-modal-title"
                  className="text-base font-bold text-ink"
                >
                  Customize Weekly Campaign Digest
                </h2>
                <p className="text-xs text-ink-muted">
                  Live preview of the report delivered to your team every week.
                </p>
              </div>
            </div>
            <button
              type="button"
              aria-label="Close modal"
              onClick={() => digestDialogRef.current?.close()}
              className={styles.stepperBtn}
            >
              <X size={15} />
            </button>
          </div>

          <div className={styles.digestModalBody}>
            {/* Left Live Email Preview */}
            <div className={styles.digestPreviewPane}>
              <span className="text-xs font-semibold uppercase tracking-wider text-ink-faint">
                Live email preview · {digestConfig.frequency}
              </span>
              <div className={styles.emailFrame}>
                <div className="flex items-center justify-between gap-2 pb-2.5 border-b border-[#edf1fa]">
                  <div className="flex items-center gap-2">
                    <Image src="/onset.svg" width={20} height={20} alt="" />
                    <strong className="text-sm text-ink">
                      Weekly Digest · {title}
                    </strong>
                  </div>
                  <Badge tone="accent">{digestConfig.channel}</Badge>
                </div>

                {digestConfig.showMetrics && (
                  <div className={styles.emailMetrics}>
                    <div className={styles.emailMetricBox}>
                      <span className="text-[11px] text-ink-muted">
                        Verified views
                      </span>
                      <strong className="text-base font-bold text-ink">
                        184.2k
                      </strong>
                    </div>
                    <div className={styles.emailMetricBox}>
                      <span className="text-[11px] text-ink-muted">
                        Posts live
                      </span>
                      <strong className="text-base font-bold text-ink">
                        18 / {totalPostsPerCreator}
                      </strong>
                    </div>
                    <div className={styles.emailMetricBox}>
                      <span className="text-[11px] text-ink-muted">
                        Effective CPM
                      </span>
                      <strong className="text-base font-bold text-action">
                        $2.94
                      </strong>
                    </div>
                  </div>
                )}

                {digestConfig.showLeaderboard && (
                  <div className="grid gap-2">
                    <strong className="text-xs uppercase tracking-wider text-ink-faint">
                      Creator Leaderboard
                    </strong>
                    {[
                      { name: "Daniela R.", views: "74.2k views", pct: 92 },
                      { name: "Mariana G.", views: "61.8k views", pct: 76 },
                      { name: "Valentina C.", views: "48.2k views", pct: 60 },
                    ].map((row) => (
                      <div key={row.name} className={styles.leaderRow}>
                        <div className="flex items-center justify-between text-xs">
                          <strong className="text-ink">{row.name}</strong>
                          <span className="text-ink-muted">{row.views}</span>
                        </div>
                        <div className={styles.leaderBarTrack}>
                          <div
                            className={styles.leaderBarFill}
                            style={{ width: `${row.pct}%` }}
                          />
                        </div>
                      </div>
                    ))}
                  </div>
                )}

                {digestConfig.showCallouts && (
                  <div className="p-3 rounded-xl bg-[#f1f5ff] border border-[#d7e2fc] text-xs text-ink-body">
                    <strong className="text-action block mb-0.5">
                      AI Callout
                    </strong>
                    100% of published clips passed #Ad disclosure. Opening hook
                    #2 drove +42% higher 3-second hold rate on TikTok.
                  </div>
                )}

                {digestConfig.showDueSoon && (
                  <div className="text-xs text-ink-muted flex items-center justify-between pt-2 border-t border-[#edf1fa]">
                    <span>Due soon: 4 clips awaiting V1 review</span>
                    <strong className="text-ink">Day 9 release Friday</strong>
                  </div>
                )}
              </div>
            </div>

            {/* Right Controls */}
            <div className={styles.digestControlsPane}>
              <div className={styles.field}>
                <label>Delivery schedule</label>
                <div className={styles.platformChipGrid}>
                  {(
                    ["Monday 9:00 AM", "Friday 4:00 PM", "Bi-weekly"] as const
                  ).map((freq) => (
                    <button
                      key={freq}
                      type="button"
                      onClick={() =>
                        setDigestConfig((c) => ({ ...c, frequency: freq }))
                      }
                      className={[
                        styles.platformChip,
                        digestConfig.frequency === freq
                          ? styles.platformChipActive
                          : "",
                      ]
                        .filter(Boolean)
                        .join(" ")}
                    >
                      {freq}
                    </button>
                  ))}
                </div>
              </div>

              <div className={styles.field}>
                <label>Channel</label>
                <SegmentedControl
                  label="Digest delivery channel"
                  value={digestConfig.channel}
                  options={[
                    { value: "Email", label: "Email" },
                    { value: "Slack", label: "Slack" },
                    { value: "Email + Slack", label: "Both" },
                  ]}
                  onChange={(channel) =>
                    setDigestConfig((c) => ({ ...c, channel }))
                  }
                  fullWidth
                />
              </div>

              <div className={styles.field}>
                <label htmlFor="digest-email">Recipient email</label>
                <input
                  id="digest-email"
                  type="email"
                  value={digestConfig.recipient}
                  onChange={(e) =>
                    setDigestConfig((c) => ({
                      ...c,
                      recipient: e.target.value,
                    }))
                  }
                  className={styles.input}
                />
              </div>

              <div className={styles.switchList}>
                <SwitchRow
                  title="Key KPI metrics"
                  description="Verified views, posts live, and effective CPM."
                  checked={digestConfig.showMetrics}
                  onToggle={() =>
                    setDigestConfig((c) => ({
                      ...c,
                      showMetrics: !c.showMetrics,
                    }))
                  }
                />
                <SwitchRow
                  title="Creator leaderboard"
                  description="Rank creators by verified cross-platform views."
                  checked={digestConfig.showLeaderboard}
                  onToggle={() =>
                    setDigestConfig((c) => ({
                      ...c,
                      showLeaderboard: !c.showLeaderboard,
                    }))
                  }
                />
                <SwitchRow
                  title="AI performance callouts"
                  description="Highlight top hooks and compliance score."
                  checked={digestConfig.showCallouts}
                  onToggle={() =>
                    setDigestConfig((c) => ({
                      ...c,
                      showCallouts: !c.showCallouts,
                    }))
                  }
                />
                <SwitchRow
                  title="Due soon reminders"
                  description="Upcoming deliverables before Day 9 release."
                  checked={digestConfig.showDueSoon}
                  onToggle={() =>
                    setDigestConfig((c) => ({
                      ...c,
                      showDueSoon: !c.showDueSoon,
                    }))
                  }
                />
              </div>
            </div>
          </div>

          <div className={styles.digestModalFoot}>
            <OnsetButton
              type="button"
              variant="secondary"
              size="md"
              onClick={() => digestDialogRef.current?.close()}
            >
              Cancel
            </OnsetButton>
            <OnsetButton
              type="button"
              variant="primary"
              size="md"
              onClick={() => {
                setDigestEnabled(true);
                digestDialogRef.current?.close();
              }}
            >
              <span>Save digest settings</span>
              <ButtonAccentIcon>
                <Check size={15} />
              </ButtonAccentIcon>
            </OnsetButton>
          </div>
        </div>
      </dialog>
    </div>
  );
}
