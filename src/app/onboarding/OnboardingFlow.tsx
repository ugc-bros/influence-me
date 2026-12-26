"use client";

import {
  addTransitionType,
  startTransition,
  useEffect,
  useMemo,
  useState,
  ViewTransition,
} from "react";
import Image from "next/image";
import Link from "next/link";
import { useRouter } from "next/navigation";
import {
  ArrowRight,
  Building2,
  Check,
  ChevronLeft,
  ChevronRight,
  Clapperboard,
  Eye,
  Megaphone,
  RefreshCw,
  Sparkles,
  Target,
  TrendingUp,
  Users,
  Video,
  Wallet,
  X,
} from "lucide-react";
import demoCreators from "@/lib/demo-creators.json";
import type { DisplayCurrency } from "@/lib/markets";
import {
  DEFAULT_WORKSPACE_PROFILE,
  saveWorkspaceProfile,
  type CreatorPlanId,
  type OnboardingGoal,
  type OnboardingMetric,
} from "@/lib/workspace-preview";
import { CreatorOnboarding } from "./CreatorOnboarding";
import styles from "./onboarding.module.css";

const BRAND_STEPS = [
  "Goal",
  "Experience",
  "Target",
  "Website",
  "Research",
  "Plan",
  "Build",
] as const;

const GOAL_OPTIONS = [
  {
    id: "paid_ads" as const,
    title: "Paid ad creatives",
    subtitle: "Classic UGC videos built to run as ads. Pay per approved cut.",
    icon: Target,
  },
  {
    id: "organic_canvas" as const,
    title: "Organic content",
    subtitle: "Daily Canvas posts that build reach on TikTok and Instagram.",
    icon: TrendingUp,
  },
  {
    id: "influencer" as const,
    title: "Creator launches & agency",
    subtitle: "Coordinated drops across multiple creators or brands.",
    icon: Megaphone,
  },
];

const EXPERIENCE_OPTIONS = [
  {
    id: "just_started",
    title: "Just getting started",
    subtitle: "No creator content running yet",
    icon: Sparkles,
  },
  {
    id: "in_house",
    title: "We create in-house",
    subtitle: "Your own team films the content",
    icon: Video,
  },
  {
    id: "agency",
    title: "We work with an agency",
    subtitle: "Someone else runs your creator content",
    icon: Building2,
  },
  {
    id: "other_platform",
    title: "We use another platform",
    subtitle: "Ready to switch to Onset",
    icon: RefreshCw,
  },
];

const TARGET_PRESETS: Record<
  OnboardingMetric,
  readonly { label: string; value: number }[]
> = {
  views: [
    { label: "100K views", value: 100_000 },
    { label: "500K views", value: 500_000 },
    { label: "1M views", value: 1_000_000 },
    { label: "5M views", value: 5_000_000 },
    { label: "10M views", value: 10_000_000 },
    { label: "25M+ views", value: 25_000_000 },
  ],
  installs: [
    { label: "2.5K installs", value: 2_500 },
    { label: "10K installs", value: 10_000 },
    { label: "20K installs", value: 20_000 },
    { label: "50K installs", value: 50_000 },
    { label: "100K installs", value: 100_000 },
    { label: "250K+ installs", value: 250_000 },
  ],
  customers: [
    { label: "100 customers", value: 100 },
    { label: "500 customers", value: 500 },
    { label: "1K customers", value: 1_000 },
    { label: "5K customers", value: 5_000 },
    { label: "10K customers", value: 10_000 },
    { label: "25K+ customers", value: 25_000 },
  ],
};

const APP_SUGGESTIONS = [
  {
    name: "Orbit Notes",
    domain: "orbit-notes.example",
    subtitle: "Voice & study notes app",
    type: "App",
    niches: ["Education & Learning", "Apps"],
    summary:
      "We build a study and voice-notes app that turns scattered ideas into structured daily tasks in seconds.",
  },
  {
    name: "Parlate",
    domain: "parlate.app",
    subtitle: "AI Voice Notes · Productivity",
    type: "App",
    niches: ["Apps", "SaaS & Productivity"],
    summary:
      "Parlate turns natural spoken thoughts into clean, structured notes and action items for mobile and desktop.",
  },
  {
    name: "ScanFlash",
    domain: "scanflash.app",
    subtitle: "Smart Study Scanner · Education",
    type: "App",
    niches: ["Education & Learning", "Apps"],
    summary:
      "ScanFlash converts textbook pages and handwritten notes into spaced-repetition flashcards in one tap.",
  },
] as const;

const BUSINESS_TYPES = ["DTC", "App", "Agency", "Service", "Other"] as const;

const ALL_NICHES = [
  "Apps",
  "Education & Learning",
  "Beauty & Skincare",
  "Health & Fitness",
  "Food & Drink",
  "SaaS & Productivity",
  "Fintech",
  "Home & Lifestyle",
  "Entertainment & Media",
  "Other",
] as const;

const SOCIAL_PROOF_BRANDS = [
  {
    initial: "P",
    name: "Parlate",
    category: "Voice-notes app",
    stat1: { value: "37", label: "Creators hired" },
    stat2: { value: "57", label: "Videos approved" },
    stat3: { value: "98%", label: "On-time rate" },
  },
  {
    initial: "S",
    name: "ScanFlash",
    category: "Study-scanner app",
    stat1: { value: "32", label: "Creators hired" },
    stat2: { value: "196K", label: "Verified views" },
    stat3: { value: "$0.45", label: "Avg CPM" },
  },
] as const;

interface MatchCreator {
  handle: string;
  name: string;
  initials: string;
  location: string;
  accent: string;
  views: string;
  rateLabel: string;
  approvedPct: string;
  jobs: number;
  onTime: string;
  niches: string[];
  clips: {
    brand: string;
    product: string;
    format: string;
    views: string;
    durationSec: number;
    tone: string;
  }[];
}

const EXTRA_CREATORS: MatchCreator[] = [
  {
    handle: "camila-daily",
    name: "Camila V.",
    initials: "CV",
    location: "Bogotá, CO",
    accent: "#4f46e5",
    views: "24.6M",
    rateLabel: "$75/vid",
    approvedPct: "100%",
    jobs: 19,
    onTime: "99%",
    niches: ["Apps", "Education & Learning", "Home & Lifestyle"],
    clips: [
      {
        brand: "StudyFlow",
        product: "Exam Timer",
        format: "App Walkthrough",
        views: "44.2k",
        durationSec: 32,
        tone: "from-[#dbeafe] to-[#bfdbfe]",
      },
      {
        brand: "Vela Calm",
        product: "Sleep Journal",
        format: "Hook Variants",
        views: "21.8k",
        durationSec: 26,
        tone: "from-[#f3e8ff] to-[#ddd6fe]",
      },
      {
        brand: "Orbit Notes",
        product: "Quick Capture",
        format: "Testimonial",
        views: "17.4k",
        durationSec: 29,
        tone: "from-[#dcfce7] to-[#bbf7d0]",
      },
    ],
  },
  {
    handle: "diego-growth",
    name: "Diego L.",
    initials: "DL",
    location: "Austin, US",
    accent: "#0f766e",
    views: "19.2M",
    rateLabel: "$110/vid",
    approvedPct: "97%",
    jobs: 27,
    onTime: "98%",
    niches: ["SaaS & Productivity", "Fintech", "Apps"],
    clips: [
      {
        brand: "Ledgerly",
        product: "Expense Cards",
        format: "Comparison",
        views: "52.1k",
        durationSec: 39,
        tone: "from-[#ccfbf1] to-[#99f6e4]",
      },
      {
        brand: "CloudFlow",
        product: "AI Meetings",
        format: "Screen Demo",
        views: "28.9k",
        durationSec: 35,
        tone: "from-[#e0e7ff] to-[#c7d2fe]",
      },
      {
        brand: "Parlate",
        product: "Voice Dictation",
        format: "Problem-Solution",
        views: "19.3k",
        durationSec: 31,
        tone: "from-[#fef3c7] to-[#fde68a]",
      },
    ],
  },
  {
    handle: "andrea-glow",
    name: "Andrea S.",
    initials: "AS",
    location: "Madrid, ES",
    accent: "#be185d",
    views: "31.4M",
    rateLabel: "$90/vid",
    approvedPct: "100%",
    jobs: 24,
    onTime: "97%",
    niches: ["Beauty & Skincare", "Health & Fitness", "Food & Drink"],
    clips: [
      {
        brand: "Luma Glow",
        product: "Barrier Cream",
        format: "GRWM Hook",
        views: "61.4k",
        durationSec: 36,
        tone: "from-[#fce7f3] to-[#fbcfe8]",
      },
      {
        brand: "Nori Box",
        product: "Daily Matcha",
        format: "Unboxing",
        views: "33.7k",
        durationSec: 28,
        tone: "from-[#fef3c7] to-[#fde68a]",
      },
      {
        brand: "Kora Fit",
        product: "Hydration Mix",
        format: "Testimonial",
        views: "24.1k",
        durationSec: 30,
        tone: "from-[#dcfce7] to-[#bbf7d0]",
      },
    ],
  },
  {
    handle: "mateo-shorts",
    name: "Mateo P.",
    initials: "MP",
    location: "Buenos Aires, AR",
    accent: "#1d4ed8",
    views: "15.8M",
    rateLabel: "$60/vid",
    approvedPct: "96%",
    jobs: 12,
    onTime: "96%",
    niches: ["Entertainment & Media", "Apps", "Education & Learning"],
    clips: [
      {
        brand: "Azierto",
        product: "Quiz Drills",
        format: "Green Screen",
        views: "38.2k",
        durationSec: 25,
        tone: "from-[#e0e7ff] to-[#bfdbfe]",
      },
      {
        brand: "FocusPad",
        product: "Pomodoro Mode",
        format: "Trend Remix",
        views: "19.6k",
        durationSec: 24,
        tone: "from-[#f3e8ff] to-[#e9d5ff]",
      },
      {
        brand: "ScanFlash",
        product: "OCR Notes",
        format: "App Walkthrough",
        views: "16.8k",
        durationSec: 31,
        tone: "from-[#dbeafe] to-[#c7d2fe]",
      },
    ],
  },
];

function getInitials(name: string): string {
  const parts = name
    .replace(/[^a-zA-ZÀ-ÿ0-9\s]/g, "")
    .trim()
    .split(/\s+/);
  if (!parts[0]) return "ON";
  if (parts.length === 1) return parts[0].slice(0, 2).toUpperCase();
  return (parts[0][0] + parts[parts.length - 1][0]).toUpperCase();
}

function formatCompact(n: number): string {
  if (n >= 1_000_000) {
    const val = n / 1_000_000;
    return `${val % 1 === 0 ? val.toFixed(0) : val.toFixed(1)}M`;
  }
  if (n >= 1_000) {
    const val = n / 1_000;
    return `${val % 1 === 0 ? val.toFixed(0) : val.toFixed(1)}K`;
  }
  return String(Math.round(n));
}

function domainFromInput(raw: string): string {
  const cleaned = raw
    .trim()
    .replace(/^https?:\/\//i, "")
    .replace(/\/.*$/, "");
  return cleaned || "orbit-notes.example";
}

function nameFromDomain(raw: string): string {
  const host = domainFromInput(raw).replace(/^www\./i, "");
  const base = host.split(".")[0] || "Orbit Notes";
  return base
    .split(/[-_]+/)
    .filter(Boolean)
    .map((part) => part[0].toUpperCase() + part.slice(1))
    .join(" ");
}

const MATCH_BENCH: MatchCreator[] = [
  ...demoCreators.map((c) => ({
    handle: c.handle,
    name: c.display_name,
    initials: getInitials(c.display_name),
    location: c.location,
    accent: c.accent_color,
    views: `${((c.median_views * c.completed_jobs * 12) / 1_000_000).toFixed(1)}M`,
    rateLabel: `$${c.ugc_rate_cents / 100}/vid`,
    approvedPct: "100%",
    jobs: c.completed_jobs,
    onTime: `${c.on_time_pct}%`,
    niches: c.niches,
    clips: c.featured_clips,
  })),
  ...EXTRA_CREATORS,
];

export function OnboardingFlow({
  initialMode = "brand",
  initialPlan = "pro",
  initialEmail,
  initialCurrency = "USD",
}: {
  initialMode?: "brand" | "creator";
  initialPlan?: CreatorPlanId;
  initialEmail?: string;
  initialCurrency?: DisplayCurrency;
}) {
  const router = useRouter();
  const [mode, setMode] = useState<"brand" | "creator">(initialMode);

  // Brand 7-step state
  const [step, setStep] = useState<number>(1);
  const [goal, setGoal] = useState<OnboardingGoal | null>(null);
  const [experience, setExperience] = useState<string | null>(null);
  const [metric, setMetric] = useState<OnboardingMetric>("installs");
  const [monthlyTarget, setMonthlyTarget] = useState<number>(100_000);
  const [sourceMode, setSourceMode] = useState<"website" | "app">("website");
  const [siteInput, setSiteInput] = useState("");
  const [brandName, setBrandName] = useState(
    DEFAULT_WORKSPACE_PROFILE.brandName,
  );
  const [brandSummary, setBrandSummary] = useState(
    DEFAULT_WORKSPACE_PROFILE.brandSummary,
  );
  const [brandType, setBrandType] = useState("App");
  const [brandNiches, setBrandNiches] = useState<string[]>([
    "Education & Learning",
    "Apps",
  ]);
  const [researchPhase, setResearchPhase] = useState<"animating" | "review">(
    "animating",
  );
  const [researchTick, setResearchTick] = useState(0);
  const [postsPerMonth, setPostsPerMonth] = useState(90);

  // Step 7 Build animation + Top 8 Bench
  const [buildPhase, setBuildPhase] = useState<"animating" | "bench">(
    "animating",
  );
  const [buildTick, setBuildTick] = useState(0);
  const [typedChars, setTypedChars] = useState(0);
  const [benchIndex, setBenchIndex] = useState(0);
  const [expandedProfile, setExpandedProfile] = useState(false);
  const [invitedHandles, setInvitedHandles] = useState<string[]>([]);
  const [skippedHandles, setSkippedHandles] = useState<string[]>([]);

  const maxReached = useMemo(() => {
    if (step >= 7) return 7;
    return step;
  }, [step]);

  function transitionStep(next: number, direction: "forward" | "back" = "forward") {
    startTransition(() => {
      addTransitionType(direction === "forward" ? "step-forward" : "step-back");
      setStep(next);
    });
  }

  function pickGoal(next: OnboardingGoal) {
    setGoal(next);
    window.setTimeout(() => transitionStep(2, "forward"), 170);
  }

  function pickExperience(next: string) {
    setExperience(next);
    window.setTimeout(() => transitionStep(3, "forward"), 170);
  }

  function pickTarget(value: number) {
    setMonthlyTarget(value);
    // Size default posts slider sensibly to target
    const suggestedPosts =
      metric === "views"
        ? Math.min(450, Math.max(30, Math.round(value / 350_000) * 30))
        : metric === "installs"
          ? Math.min(450, Math.max(30, Math.round(value / 3_500) * 30))
          : Math.min(450, Math.max(30, Math.round(value / 350) * 30));
    setPostsPerMonth(suggestedPosts);
    window.setTimeout(() => transitionStep(4, "forward"), 170);
  }

  function startResearch(custom?: (typeof APP_SUGGESTIONS)[number]) {
    if (custom) {
      setSiteInput(custom.domain);
      setBrandName(custom.name);
      setBrandType(custom.type);
      setBrandNiches([...custom.niches]);
      setBrandSummary(custom.summary);
    } else if (siteInput.trim()) {
      const matched = APP_SUGGESTIONS.find(
        (item) =>
          item.name.toLowerCase() === siteInput.trim().toLowerCase() ||
          item.domain.toLowerCase() === domainFromInput(siteInput).toLowerCase(),
      );
      if (matched) {
        setBrandName(matched.name);
        setBrandType(matched.type);
        setBrandNiches([...matched.niches]);
        setBrandSummary(matched.summary);
      } else {
        const inferred = nameFromDomain(siteInput);
        setBrandName(inferred);
        setBrandSummary(
          `${inferred} helps customers solve everyday workflows faster with clear product demos and creator-led short videos.`,
        );
      }
    }
    setResearchPhase("animating");
    setResearchTick(0);
    transitionStep(5, "forward");
  }

  // Step 5A research animation timers
  useEffect(() => {
    if (mode !== "brand" || step !== 5 || researchPhase !== "animating") return;
    const t1 = window.setTimeout(() => setResearchTick(1), 850);
    const t2 = window.setTimeout(() => setResearchTick(2), 1750);
    const t3 = window.setTimeout(() => setResearchTick(3), 2550);
    const t4 = window.setTimeout(() => {
      startTransition(() => {
        addTransitionType("step-forward");
        setResearchPhase("review");
      });
    }, 3150);
    return () => {
      window.clearTimeout(t1);
      window.clearTimeout(t2);
      window.clearTimeout(t3);
      window.clearTimeout(t4);
    };
  }, [mode, step, researchPhase]);

  function startBuild() {
    setBuildPhase("animating");
    setBuildTick(0);
    setTypedChars(0);
    setBenchIndex(0);
    setExpandedProfile(false);
    transitionStep(7, "forward");
  }

  // Step 7A 5-stage build animation + typewriter description
  useEffect(() => {
    if (mode !== "brand" || step !== 7 || buildPhase !== "animating") return;
    const t1 = window.setTimeout(() => setBuildTick(1), 750);
    const t2 = window.setTimeout(() => setBuildTick(2), 1600);
    const t3 = window.setTimeout(() => setBuildTick(3), 2950);
    const t4 = window.setTimeout(() => setBuildTick(4), 3950);
    const t5 = window.setTimeout(() => {
      startTransition(() => {
        addTransitionType("step-forward");
        setBuildPhase("bench");
      });
    }, 4550);
    return () => {
      window.clearTimeout(t1);
      window.clearTimeout(t2);
      window.clearTimeout(t3);
      window.clearTimeout(t4);
      window.clearTimeout(t5);
    };
  }, [mode, step, buildPhase]);

  useEffect(() => {
    if (mode !== "brand" || step !== 7 || buildPhase !== "animating" || buildTick !== 2) {
      return;
    }
    const interval = window.setInterval(() => {
      setTypedChars((prev) =>
        prev >= brandSummary.length ? brandSummary.length : prev + 4,
      );
    }, 32);
    return () => window.clearInterval(interval);
  }, [mode, step, buildPhase, buildTick, brandSummary.length]);

  const plannedCreators = Math.max(1, Math.round(postsPerMonth / 30));
  const projectedViews = postsPerMonth * 11_200;
  const projectedMetricValue =
    metric === "views"
      ? projectedViews
      : metric === "installs"
        ? Math.round(projectedViews * 0.0092)
        : Math.round(projectedViews * 0.0012);
  const plannedSpendUsd = plannedCreators * 800;

  function toggleBrandNiche(niche: string) {
    setBrandNiches((prev) =>
      prev.includes(niche)
        ? prev.length > 1
          ? prev.filter((item) => item !== niche)
          : prev
        : prev.length >= 4
          ? [...prev.slice(1), niche]
          : [...prev, niche],
    );
  }

  function finishBrandOnboarding(invitedList: string[] = invitedHandles) {
    saveWorkspaceProfile({
      role: "brand",
      brandName: brandName.trim() || DEFAULT_WORKSPACE_PROFILE.brandName,
      brandWebsite: siteInput.trim()
        ? siteInput.startsWith("http")
          ? siteInput.trim()
          : `https://${domainFromInput(siteInput)}`
        : DEFAULT_WORKSPACE_PROFILE.brandWebsite,
      brandSummary,
      brandType,
      brandNiches,
      brandFocus:
        goal === "paid_ads"
          ? "classic_ugc"
          : goal === "organic_canvas"
            ? "canvas"
            : "both",
      goal: goal ?? "organic_canvas",
      experience: experience ?? "just_started",
      metric,
      monthlyTarget,
      plannedPostsPerMonth: postsPerMonth,
      plannedCreators,
      plannedSpendUsd,
      invitedCreators: invitedList,
      onboarded: true,
    });
    router.push("/app/brand");
  }

  function handleCreatorDecision(action: "invite" | "skip") {
    const activeCreator = MATCH_BENCH[benchIndex];
    if (!activeCreator) return;
    let nextInvited = invitedHandles;
    if (action === "invite") {
      nextInvited = invitedHandles.includes(activeCreator.handle)
        ? invitedHandles
        : [...invitedHandles, activeCreator.handle];
      setInvitedHandles(nextInvited);
      setSkippedHandles((prev) =>
        prev.filter((item) => item !== activeCreator.handle),
      );
    } else {
      setSkippedHandles((prev) =>
        prev.includes(activeCreator.handle)
          ? prev
          : [...prev, activeCreator.handle],
      );
      nextInvited = invitedHandles.filter(
        (item) => item !== activeCreator.handle,
      );
      setInvitedHandles(nextInvited);
    }

    setExpandedProfile(false);
    if (benchIndex < MATCH_BENCH.length - 1) {
      setBenchIndex(benchIndex + 1);
    } else {
      finishBrandOnboarding(nextInvited);
    }
  }

  const hideRail = mode === "brand" && step === 7;
  const activeCreator = MATCH_BENCH[benchIndex] ?? MATCH_BENCH[0];
  const proofBrand = SOCIAL_PROOF_BRANDS[researchTick >= 2 ? 1 : 0];
  const domainText = domainFromInput(siteInput);

  if (mode === "creator") {
    return (
      <CreatorOnboarding
        initialPlan={initialPlan}
        initialEmail={initialEmail}
        initialCurrency={initialCurrency}
        onSwitchToBrand={() => setMode("brand")}
      />
    );
  }

  return (
    <div
      className={[styles.shell, hideRail ? styles.shellFull : ""]
        .filter(Boolean)
        .join(" ")}
    >
      {hideRail ? (
        <button
          type="button"
          aria-label="Back to plan"
          onClick={() => transitionStep(6, "back")}
          className={`${styles.closeCircle} ${styles.floatingClose}`}
        >
          <X size={16} aria-hidden="true" />
        </button>
      ) : (
        <aside className={styles.rail} aria-label="Onboarding steps">
          <div className={styles.railTop}>
            <Link
              href="/login"
              transitionTypes={["nav-back"]}
              aria-label="Exit onboarding"
              className={styles.closeCircle}
            >
              <X size={16} aria-hidden="true" />
            </Link>
            <ViewTransition
              name="onset-brand"
              share="brand-morph"
              default="none"
            >
              <Link
                href="/"
                transitionTypes={["nav-back"]}
                className={styles.railBrand}
              >
                <Image src="/onset.svg" width={24} height={24} alt="" />
                <span>Onset</span>
              </Link>
            </ViewTransition>
          </div>

          <nav className={styles.stepList} aria-label="Onboarding progress">
            {BRAND_STEPS.map((label, idx) => {
              const num = idx + 1;
              const isDone = num < step;
              const isActive = num === step;
              const canJump = num < maxReached && num <= 6;
              return (
                <button
                  key={label}
                  type="button"
                  disabled={!canJump}
                  onClick={() => {
                    if (canJump) {
                      if (num === 5) setResearchPhase("review");
                      transitionStep(num, "back");
                    }
                  }}
                  className={[
                    styles.stepItem,
                    isDone ? styles.stepItemDone : "",
                    isActive ? styles.stepItemActive : "",
                    canJump ? styles.stepItemClickable : "",
                  ]
                    .filter(Boolean)
                    .join(" ")}
                >
                  <span className={styles.stepDot} aria-hidden="true">
                    {isDone ? <Check size={13} strokeWidth={3} /> : num}
                  </span>
                  <span>{label}</span>
                </button>
              );
            })}
          </nav>

          <div className={styles.railFooter}>
            <button
              type="button"
              onClick={() => setMode("creator")}
              className={styles.switchModeButton}
            >
              <span className="inline-flex items-center gap-1.5">
                <Clapperboard size={14} aria-hidden="true" />
                <span>Joining as a creator?</span>
              </span>
              <ChevronRight size={14} aria-hidden="true" />
            </button>
          </div>
        </aside>
      )}

      <div className={styles.stage}>
        <ViewTransition
          key={`onb-${step}-${researchPhase}-${buildPhase}`}
          enter={{
            "step-forward": "step-forward",
            "step-back": "step-back",
            default: "step-fade",
          }}
          exit={{
            "step-forward": "step-forward",
            "step-back": "step-back",
            default: "step-fade",
          }}
          default="none"
        >
          <div
            className={[
              styles.stageInner,
              step === 5 && researchPhase === "review"
                ? styles.stageInnerWide
                : "",
              step === 7 && buildPhase === "bench" ? styles.stageInnerWide : "",
              step === 5 && researchPhase === "animating"
                ? styles.stageInnerCompact
                : "",
              step === 7 && buildPhase === "animating"
                ? styles.stageInnerCompact
                : "",
            ]
              .filter(Boolean)
              .join(" ")}
          >
            {/* STEP 1: GOAL */}
            {step === 1 && (
              <>
                <div className={styles.headingBlock}>
                  <span className={styles.eyebrow}>Your first campaign</span>
                  <h1>What do you want creators to make?</h1>
                  <p>Pick one. You can add the others later.</p>
                </div>

                <div className={styles.fieldSection}>
                  <div className={styles.fieldTitle}>
                    <strong>
                      Your goal <span>*</span>
                    </strong>
                    <small>
                      Pick one and we’ll build your whole first campaign around
                      it.
                    </small>
                  </div>

                  <div className={styles.optionStack}>
                    {GOAL_OPTIONS.map((opt) => {
                      const Icon = opt.icon;
                      const selected = goal === opt.id;
                      return (
                        <button
                          key={opt.id}
                          type="button"
                          onClick={() => pickGoal(opt.id)}
                          className={[
                            styles.optionCard,
                            selected ? styles.optionCardSelected : "",
                          ]
                            .filter(Boolean)
                            .join(" ")}
                        >
                          <span className={styles.optionIcon} aria-hidden="true">
                            <Icon size={20} />
                          </span>
                          <span className={styles.optionCopy}>
                            <strong>{opt.title}</strong>
                            <span>{opt.subtitle}</span>
                          </span>
                          <ChevronRight
                            size={18}
                            className={styles.optionChevron}
                            aria-hidden="true"
                          />
                        </button>
                      );
                    })}
                  </div>
                </div>
              </>
            )}

            {/* STEP 2: EXPERIENCE */}
            {step === 2 && (
              <>
                <div className={styles.headingBlock}>
                  <span className={styles.eyebrow}>Your first campaign</span>
                  <h1>Where are you at with creator marketing?</h1>
                  <p>So we set things up right for you.</p>
                </div>

                <div className={styles.fieldSection}>
                  <div className={styles.fieldTitle}>
                    <strong>
                      Your experience <span>*</span>
                    </strong>
                    <small>How you make content today.</small>
                  </div>

                  <div className={styles.optionStack}>
                    {EXPERIENCE_OPTIONS.map((opt) => {
                      const Icon = opt.icon;
                      const selected = experience === opt.id;
                      return (
                        <button
                          key={opt.id}
                          type="button"
                          onClick={() => pickExperience(opt.id)}
                          className={[
                            styles.optionCard,
                            selected ? styles.optionCardSelected : "",
                          ]
                            .filter(Boolean)
                            .join(" ")}
                        >
                          <span className={styles.optionIcon} aria-hidden="true">
                            <Icon size={20} />
                          </span>
                          <span className={styles.optionCopy}>
                            <strong>{opt.title}</strong>
                            <span>{opt.subtitle}</span>
                          </span>
                          <ChevronRight
                            size={18}
                            className={styles.optionChevron}
                            aria-hidden="true"
                          />
                        </button>
                      );
                    })}
                  </div>
                </div>
              </>
            )}

            {/* STEP 3: TARGET */}
            {step === 3 && (
              <>
                <div className={styles.headingBlock}>
                  <span className={styles.eyebrow}>Your first campaign</span>
                  <h1>What would make this a win?</h1>
                  <p>Content is the engine. Pick the outcome it should drive.</p>
                </div>

                <div className={styles.fieldSection}>
                  <div className={styles.fieldTitle}>
                    <strong>
                      Your metric <span>*</span>
                    </strong>
                    <small>What we optimize your first campaign for.</small>
                  </div>
                  <div className={styles.metricTabs} role="tablist">
                    {(["views", "installs", "customers"] as const).map((m) => (
                      <button
                        key={m}
                        type="button"
                        role="tab"
                        aria-selected={metric === m}
                        onClick={() => {
                          setMetric(m);
                          setMonthlyTarget(TARGET_PRESETS[m][3].value);
                        }}
                        className={[
                          styles.metricTab,
                          metric === m ? styles.metricTabActive : "",
                        ]
                          .filter(Boolean)
                          .join(" ")}
                      >
                        {m[0].toUpperCase() + m.slice(1)}
                      </button>
                    ))}
                  </div>
                </div>

                <div className={styles.fieldSection}>
                  <div className={styles.fieldTitle}>
                    <strong>
                      Your target, per month <span>*</span>
                    </strong>
                    <small>
                      Roughly, this sizes the plan, it isn’t a commitment.
                    </small>
                  </div>
                  <div className={styles.targetGrid}>
                    {TARGET_PRESETS[metric].map((preset) => (
                      <button
                        key={preset.label}
                        type="button"
                        onClick={() => pickTarget(preset.value)}
                        className={[
                          styles.targetButton,
                          monthlyTarget === preset.value
                            ? styles.targetButtonActive
                            : "",
                        ]
                          .filter(Boolean)
                          .join(" ")}
                      >
                        {preset.label}
                      </button>
                    ))}
                  </div>
                </div>
              </>
            )}

            {/* STEP 4: WEBSITE / APP */}
            {step === 4 && (
              <>
                <div className={styles.headingBlock}>
                  <span className={styles.eyebrow}>Your first campaign</span>
                  <h1>
                    Show us your site or app so we can build your campaign in 2
                    minutes.
                  </h1>
                  <p>
                    We read it and build your brief, your niche, and your
                    creator matches from it. Nothing to type twice.
                  </p>
                </div>

                <form
                  onSubmit={(event) => {
                    event.preventDefault();
                    startResearch();
                  }}
                  className={styles.fieldSection}
                >
                  <div className={styles.fieldTitle}>
                    <strong>
                      Your site or app <span>*</span>
                    </strong>
                    <small>Whichever tells your story better.</small>
                  </div>

                  <div className={styles.modePills}>
                    <button
                      type="button"
                      onClick={() => setSourceMode("website")}
                      className={[
                        styles.modePill,
                        sourceMode === "website" ? styles.modePillActive : "",
                      ]
                        .filter(Boolean)
                        .join(" ")}
                    >
                      Website
                    </button>
                    <button
                      type="button"
                      onClick={() => setSourceMode("app")}
                      className={[
                        styles.modePill,
                        sourceMode === "app" ? styles.modePillActive : "",
                      ]
                        .filter(Boolean)
                        .join(" ")}
                    >
                      App
                    </button>
                  </div>

                  <input
                    type="text"
                    value={siteInput}
                    onChange={(e) => setSiteInput(e.target.value)}
                    placeholder={
                      sourceMode === "website"
                        ? "yourbrand.com"
                        : "Search your app name (e.g. Parlate, Orbit Notes)"
                    }
                    className={styles.urlInput}
                  />

                  <div className={styles.suggestionBox}>
                    {APP_SUGGESTIONS.map((item) => (
                      <button
                        key={item.domain}
                        type="button"
                        onClick={() => startResearch(item)}
                        className={styles.suggestionItem}
                      >
                        <div>
                          <strong>{item.name}</strong>
                          <span>
                            {item.subtitle} · {item.domain}
                          </span>
                        </div>
                        <ChevronRight size={16} className="text-ink-faint" />
                      </button>
                    ))}
                  </div>

                  <div className={styles.bottomActionRow}>
                    <button
                      type="button"
                      onClick={() => {
                        setResearchPhase("review");
                        transitionStep(5, "forward");
                      }}
                      className={styles.subtleAction}
                    >
                      I have neither, answer a few questions instead
                    </button>
                    <button
                      type="submit"
                      disabled={!siteInput.trim()}
                      className={styles.primaryBtn}
                    >
                      <span>Build my campaign</span>
                      <ChevronRight
                        size={16}
                        className={styles.primaryBtnArrow}
                        aria-hidden="true"
                      />
                    </button>
                  </div>
                </form>
              </>
            )}

            {/* STEP 5A: ANIMATED AI RESEARCH */}
            {step === 5 && researchPhase === "animating" && (
              <div className={styles.progressStage}>
                <span className={styles.sparkBadge} aria-hidden="true">
                  {researchTick >= 3 ? (
                    <Check size={22} strokeWidth={2.8} />
                  ) : (
                    <Sparkles size={22} />
                  )}
                </span>

                <div className={styles.headingBlock}>
                  <h1>
                    {researchTick === 0
                      ? `Reading ${domainText}`
                      : researchTick === 1
                        ? "Extracting what you sell"
                        : researchTick === 2
                          ? "Building your profile"
                          : "Profile built."}
                  </h1>
                  <p>
                    {researchTick >= 3
                      ? "Fix anything we got wrong on the next screen."
                      : "We read your site once and build your brief, niche, and creator matches from it."}
                  </p>
                </div>

                <div className={styles.taskCardList}>
                  {[
                    `Reading ${domainText}`,
                    "Extracting what you sell",
                    "Building your profile",
                  ].map((label, idx) => {
                    const done = researchTick > idx;
                    const active = researchTick === idx;
                    return (
                      <div
                        key={label}
                        className={[
                          styles.taskRow,
                          done ? styles.taskRowDone : "",
                          active ? styles.taskRowActive : "",
                        ]
                          .filter(Boolean)
                          .join(" ")}
                      >
                        <span className={styles.taskNum} aria-hidden="true">
                          {done ? <Check size={13} strokeWidth={3} /> : idx + 1}
                        </span>
                        <div>
                          <span className={styles.taskStateLabel}>
                            {done
                              ? "Completed"
                              : active
                                ? "In progress"
                                : "Up next"}
                          </span>
                          <span className={styles.taskRowTitle}>{label}</span>
                        </div>
                      </div>
                    );
                  })}
                </div>

                <div key={proofBrand.name} className={styles.proofCard}>
                  <div className={styles.proofHeader}>
                    <span className={styles.proofLogo} aria-hidden="true">
                      {proofBrand.initial}
                    </span>
                    <div>
                      <strong className="block text-sm text-ink">
                        {proofBrand.name}
                      </strong>
                      <span className="text-xs text-ink-muted">
                        {proofBrand.category}
                      </span>
                    </div>
                  </div>
                  <div className={styles.proofStats}>
                    <div className={styles.proofStat}>
                      <strong>{proofBrand.stat1.value}</strong>
                      <span>{proofBrand.stat1.label}</span>
                    </div>
                    <div className={styles.proofStat}>
                      <strong>{proofBrand.stat2.value}</strong>
                      <span>{proofBrand.stat2.label}</span>
                    </div>
                    <div className={styles.proofStat}>
                      <strong>{proofBrand.stat3.value}</strong>
                      <span>{proofBrand.stat3.label}</span>
                    </div>
                  </div>
                  <div className={styles.proofFooter}>
                    <span className={styles.proofBadge}>
                      <Check size={11} strokeWidth={3} /> Repeat brand
                    </span>
                    <span>Verified from Onset campaigns</span>
                  </div>
                </div>
              </div>
            )}

            {/* STEP 5B: CONFIRM PROFILE */}
            {step === 5 && researchPhase === "review" && (
              <>
                <div className={styles.headingBlock}>
                  <h1>A few quick answers.</h1>
                  <p>Tell us what you do and we take it from here.</p>
                </div>

                <div className={styles.profileGrid}>
                  <div className={styles.brandTileCol}>
                    <span className={styles.brandMarkTile} aria-hidden="true">
                      {(brandName[0] || "O").toUpperCase()}
                    </span>
                    <input
                      aria-label="Brand name"
                      value={brandName}
                      onChange={(e) => setBrandName(e.target.value)}
                      className={styles.compactInput}
                    />
                    <span className="text-xs text-ink-muted">{domainText}</span>
                  </div>

                  <div className={styles.fieldSection}>
                    <div className={styles.fieldSection}>
                      <span className={styles.eyebrow}>Your business *</span>
                      <textarea
                        value={brandSummary}
                        onChange={(e) => setBrandSummary(e.target.value)}
                        className={styles.bioTextarea}
                      />
                    </div>

                    <div className={styles.fieldSection}>
                      <span className={styles.eyebrow}>Business type</span>
                      <div className={styles.chipWrap}>
                        {BUSINESS_TYPES.map((t) => (
                          <button
                            key={t}
                            type="button"
                            onClick={() => setBrandType(t)}
                            className={[
                              styles.chipButton,
                              brandType === t ? styles.chipButtonActive : "",
                            ]
                              .filter(Boolean)
                              .join(" ")}
                          >
                            {t}
                          </button>
                        ))}
                      </div>
                    </div>

                    <div className={styles.fieldSection}>
                      <span className={styles.eyebrow}>Your niches *</span>
                      <div className={styles.chipWrap}>
                        {ALL_NICHES.map((niche) => {
                          const active = brandNiches.includes(niche);
                          return (
                            <button
                              key={niche}
                              type="button"
                              aria-pressed={active}
                              onClick={() => toggleBrandNiche(niche)}
                              className={[
                                styles.chipButton,
                                active ? styles.chipButtonActive : "",
                              ]
                                .filter(Boolean)
                                .join(" ")}
                            >
                              {niche}
                            </button>
                          );
                        })}
                      </div>
                    </div>

                    <div className="flex justify-end pt-2">
                      <button
                        type="button"
                        onClick={() => transitionStep(6, "forward")}
                        className={styles.primaryBtn}
                      >
                        <span>Continue</span>
                        <ChevronRight
                          size={16}
                          className={styles.primaryBtnArrow}
                          aria-hidden="true"
                        />
                      </button>
                    </div>
                  </div>
                </div>
              </>
            )}

            {/* STEP 6: INTERACTIVE PLAN SLIDER */}
            {step === 6 && (
              <>
                <div className={styles.headingBlock}>
                  <h1>Your plan is ready. It hits your number.</h1>
                  <p>
                    Built from your answers. Change nothing, or slide the one
                    thing that matters.
                  </p>
                </div>

                <section className={styles.planCard}>
                  <div className={styles.planTopRow}>
                    <div>
                      <span className={styles.planColLabel}>Your target</span>
                      <p className={styles.planBigNum}>
                        {formatCompact(monthlyTarget)}{" "}
                        <span>{metric} / mo</span>
                      </p>
                      <span className="text-xs text-ink-faint">
                        Projection, not a guarantee.
                      </span>
                    </div>
                    <div>
                      <span className={styles.planColLabel}>
                        This plan projects
                      </span>
                      <p className={`${styles.planBigNum} ${styles.planProjected}`}>
                        {formatCompact(projectedMetricValue)}{" "}
                        <span>{metric} / mo</span>
                      </p>
                    </div>
                  </div>

                  <div className={styles.planStatsGrid}>
                    <div className={styles.planStat}>
                      <Users
                        size={17}
                        className={styles.planStatIcon}
                        aria-hidden="true"
                      />
                      <div>
                        <strong>{plannedCreators}</strong>
                        <small>Creators</small>
                      </div>
                    </div>
                    <div className={styles.planStat}>
                      <Video
                        size={17}
                        className={styles.planStatIcon}
                        aria-hidden="true"
                      />
                      <div>
                        <strong>{postsPerMonth}</strong>
                        <small>Posts / mo</small>
                      </div>
                    </div>
                    <div className={styles.planStat}>
                      <Eye
                        size={17}
                        className={styles.planStatIcon}
                        aria-hidden="true"
                      />
                      <div>
                        <strong>{formatCompact(projectedViews)}</strong>
                        <small>Views / mo</small>
                      </div>
                    </div>
                    <div className={styles.planStat}>
                      <Wallet
                        size={17}
                        className={styles.planStatIcon}
                        aria-hidden="true"
                      />
                      <div>
                        <strong>${plannedSpendUsd.toLocaleString()}</strong>
                        <small>Spend / mo</small>
                      </div>
                    </div>
                  </div>

                  <div className={styles.sliderBlock}>
                    <div className={styles.sliderHead}>
                      <label htmlFor="plan-posts-slider">
                        Posts this month · {postsPerMonth}
                      </label>
                      <button
                        type="button"
                        onClick={() => setPostsPerMonth(90)}
                        className={styles.presetBtn}
                      >
                        Preset to hit your target
                      </button>
                    </div>
                    <input
                      id="plan-posts-slider"
                      type="range"
                      min={30}
                      max={450}
                      step={30}
                      value={postsPerMonth}
                      onChange={(e) => setPostsPerMonth(Number(e.target.value))}
                      className={styles.sliderInput}
                    />
                    <span className={styles.sliderNote}>
                      Includes a 14-day free trial. You approve every post before
                      anyone is paid, with protected weekly billing.
                    </span>
                  </div>
                </section>

                <div className="flex justify-end">
                  <button
                    type="button"
                    onClick={startBuild}
                    className={styles.primaryBtn}
                  >
                    <span>Create &amp; review campaign</span>
                    <ChevronRight
                      size={16}
                      className={styles.primaryBtnArrow}
                      aria-hidden="true"
                    />
                  </button>
                </div>
              </>
            )}

            {/* STEP 7A: 5-STEP ANIMATED CAMPAIGN BUILD */}
            {step === 7 && buildPhase === "animating" && (
              <div className={styles.progressStage}>
                <span className={styles.sparkBadge} aria-hidden="true">
                  <Sparkles size={22} />
                </span>

                <div className={styles.headingBlock}>
                  <h1>
                    {buildTick === 0
                      ? "Building from your answers"
                      : buildTick === 1
                        ? "Projecting from your plan"
                        : buildTick === 2
                          ? "Writing your description"
                          : buildTick === 3
                            ? "Finding creators for your campaign"
                            : "Finalizing your matches"}
                  </h1>
                  <p>
                    We are matching creators to your brief and the goal you set.
                  </p>
                </div>

                <div className={styles.progressTrack} aria-hidden="true">
                  <div
                    className={styles.progressFill}
                    style={{ width: `${Math.min(100, (buildTick + 1) * 20)}%` }}
                  />
                </div>

                <div className={styles.taskCardList}>
                  {[
                    "Reading your answers",
                    "Projecting your results",
                    "Writing your description",
                    "Finding creators that match",
                    "Finalizing to meet your goal",
                  ].map((label, idx) => {
                    const done = buildTick > idx;
                    const active = buildTick === idx;
                    return (
                      <div
                        key={label}
                        className={[
                          styles.taskRow,
                          done ? styles.taskRowDone : "",
                          active ? styles.taskRowActive : "",
                        ]
                          .filter(Boolean)
                          .join(" ")}
                      >
                        <span className={styles.taskNum} aria-hidden="true">
                          {done ? <Check size={13} strokeWidth={3} /> : idx + 1}
                        </span>
                        <div>
                          <span className={styles.taskStateLabel}>
                            {done
                              ? "Completed"
                              : active
                                ? "In progress"
                                : "Up next"}
                          </span>
                          <span className={styles.taskRowTitle}>{label}</span>

                          {active && idx === 0 && (
                            <p className={styles.taskDetail}>
                              Niche: <strong>{brandNiches[0]}</strong> · Target:{" "}
                              <strong>
                                {formatCompact(monthlyTarget)} {metric}
                              </strong>
                            </p>
                          )}

                          {active && idx === 1 && (
                            <p className={styles.taskDetail}>
                              <strong>
                                {formatCompact(projectedMetricValue)} {metric} /
                                mo
                              </strong>{" "}
                              across {plannedCreators} creators
                            </p>
                          )}

                          {active && idx === 2 && (
                            <p className={styles.taskDetail}>
                              {brandSummary.slice(0, typedChars)}
                              <span
                                className={styles.typeCursor}
                                aria-hidden="true"
                              />
                            </p>
                          )}

                          {active && idx === 3 && (
                            <div className={styles.scanRow}>
                              {MATCH_BENCH.slice(0, 6).map((c, dotIdx) => (
                                <span
                                  key={c.handle}
                                  className={styles.scanAvatar}
                                  style={{
                                    background: c.accent,
                                    animationDelay: `${dotIdx * 110}ms`,
                                  }}
                                >
                                  {c.initials}
                                </span>
                              ))}
                            </div>
                          )}
                        </div>
                      </div>
                    );
                  })}
                </div>
              </div>
            )}

            {/* STEP 7B: TOP 8 CREATOR MATCH BENCH */}
            {step === 7 && buildPhase === "bench" && (
              <div className={styles.benchWrap}>
                <div className={styles.headingBlock}>
                  <h1>
                    You’re almost there. We picked the top 8 creators we think
                    will hit your goal.
                  </h1>
                  <p>
                    Check off the ones you like, then invite them in one tap.
                  </p>
                </div>

                <div className={styles.benchAvatars} role="list">
                  {MATCH_BENCH.map((creator, idx) => {
                    const isInvited = invitedHandles.includes(creator.handle);
                    const isSkipped = skippedHandles.includes(creator.handle);
                    return (
                      <button
                        key={creator.handle}
                        type="button"
                        aria-label={`Inspect ${creator.name}`}
                        onClick={() => {
                          setBenchIndex(idx);
                          setExpandedProfile(false);
                        }}
                        className={[
                          styles.benchAvatarBtn,
                          idx === benchIndex ? styles.benchAvatarActive : "",
                          isSkipped ? styles.benchAvatarSkipped : "",
                        ]
                          .filter(Boolean)
                          .join(" ")}
                      >
                        <span
                          className={styles.benchAvatarInner}
                          style={{
                            background: `linear-gradient(135deg, ${creator.accent}, #171c37)`,
                          }}
                        >
                          {creator.initials}
                        </span>
                        {isInvited && (
                          <span className={styles.benchCheck} aria-hidden="true">
                            <Check size={10} strokeWidth={3.2} />
                          </span>
                        )}
                      </button>
                    );
                  })}
                </div>
                <span className="text-xs text-ink-faint -mt-3">
                  Your bench fills as you pick · {invitedHandles.length} invited
                </span>

                <article
                  key={`${activeCreator.handle}-${expandedProfile}`}
                  className={[
                    styles.matchCard,
                    expandedProfile ? styles.matchCardExpanded : "",
                  ]
                    .filter(Boolean)
                    .join(" ")}
                >
                  <div className={styles.matchHeader}>
                    <div className={styles.matchIdentity}>
                      <span
                        className={styles.matchAvatarLg}
                        style={{
                          background: `linear-gradient(135deg, ${activeCreator.accent}, #171c37)`,
                        }}
                      >
                        {activeCreator.initials}
                      </span>
                      <div>
                        <span className={styles.matchBadge}>Great match</span>
                        <h2 className="text-xl font-bold text-ink mt-1">
                          {activeCreator.name}
                        </h2>
                        <p className="text-xs text-ink-muted">
                          {activeCreator.location} · @{activeCreator.handle}
                        </p>
                      </div>
                    </div>

                    <button
                      type="button"
                      onClick={() => setExpandedProfile((prev) => !prev)}
                      className={styles.presetBtn}
                    >
                      {expandedProfile
                        ? "Compact card"
                        : "Inspect clips & profile"}
                    </button>
                  </div>

                  <div className={styles.matchMetrics}>
                    <div>
                      <strong>{activeCreator.views}</strong>
                      <span>Verified views</span>
                    </div>
                    <div>
                      <strong>{activeCreator.rateLabel}</strong>
                      <span>Classic UGC</span>
                    </div>
                    <div>
                      <strong>{activeCreator.onTime}</strong>
                      <span>On-time ({activeCreator.jobs} jobs)</span>
                    </div>
                  </div>

                  <div className={styles.whyList}>
                    <span className={styles.whyTitle}>Why they fit</span>
                    <div className={styles.whyItem}>
                      <Check size={15} className="text-paid shrink-0" />
                      <span>
                        {activeCreator.niches[0]} · matches your brief
                      </span>
                    </div>
                    <div className={styles.whyItem}>
                      <Check size={15} className="text-paid shrink-0" />
                      <span>
                        {activeCreator.approvedPct} approval rate across recent
                        deliveries
                      </span>
                    </div>
                    <div className={styles.whyItem}>
                      <Check size={15} className="text-paid shrink-0" />
                      <span>
                        Ready for{" "}
                        {goal === "paid_ads"
                          ? "paid ad creatives"
                          : "organic Canvas & UGC"}
                      </span>
                    </div>
                  </div>

                  {expandedProfile && (
                    <div className={styles.expandedGrid}>
                      {activeCreator.clips.map((clip) => (
                        <div
                          key={`${activeCreator.handle}-${clip.brand}-${clip.product}`}
                          className={`${styles.sampleTile} bg-gradient-to-br ${clip.tone}`}
                        >
                          <span className={styles.samplePill}>
                            {clip.views} views
                          </span>
                          <div>
                            <strong className="block text-sm text-ink">
                              {clip.brand}
                            </strong>
                            <span className="text-xs text-ink-body">
                              {clip.format} · {clip.durationSec}s
                            </span>
                          </div>
                        </div>
                      ))}
                    </div>
                  )}
                </article>

                <div className={styles.matchActions}>
                  <button
                    type="button"
                    onClick={() => handleCreatorDecision("skip")}
                    className={styles.skipBtn}
                  >
                    <ChevronLeft size={16} aria-hidden="true" />
                    <span>Skip</span>
                  </button>

                  {invitedHandles.length > 0 && (
                    <button
                      type="button"
                      onClick={() => finishBrandOnboarding()}
                      className={styles.primaryBtn}
                    >
                      <span>
                        Continue ({invitedHandles.length} invited)
                      </span>
                      <ArrowRight
                        size={16}
                        className={styles.primaryBtnArrow}
                        aria-hidden="true"
                      />
                    </button>
                  )}

                  <button
                    type="button"
                    onClick={() => handleCreatorDecision("invite")}
                    className={styles.inviteBtn}
                  >
                    <span>Invite</span>
                    <ChevronRight size={16} aria-hidden="true" />
                  </button>
                </div>

                {invitedHandles.length === 0 && (
                  <button
                    type="button"
                    onClick={() => finishBrandOnboarding([])}
                    className={styles.subtleAction}
                  >
                    Skip bench and open workspace →
                  </button>
                )}
              </div>
            )}
          </div>
        </ViewTransition>
      </div>
    </div>
  );
}
