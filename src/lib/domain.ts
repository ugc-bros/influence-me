export type CreatorTier = "bronze" | "silver" | "gold";
export type CampaignFormat = "classic_ugc" | "canvas";
export type PayoutStage = "paid" | "pending_release" | "scheduled";

export interface FeaturedClip {
  brand: string;
  product: string;
  format: string;
  sector: string;
  views: string;
  durationSec: number;
  tone: string;
}

export interface CreatorProfile {
  handle: string;
  displayName: string;
  location: string;
  ageRange: string;
  languages: string[];
  tier: CreatorTier;
  tagline: string;
  bio: string;
  accentColor: string;
  niches: string[];
  formats: string[];
  completedJobs: number;
  rating: number;
  onTimePct: number;
  medianViews: number;
  ugcRateUsd: number;
  canvasBaseUsd: number;
  isVerified: boolean;
  featuredClips: FeaturedClip[];
}

export interface TierSpec {
  tier: CreatorTier;
  label: string;
  ugcStandardUsd: number;
  ugcBandUsd: string;
  canvasBaseUsd: number;
  canvasCpmUsd: number;
  creatorFeePct: number;
  brandFeePct: number;
  requirement: string;
}

export const TIER_SPECS: Record<CreatorTier, TierSpec> = {
  bronze: {
    tier: "bronze",
    label: "Bronze",
    ugcStandardUsd: 35,
    ugcBandUsd: "$25–$45",
    canvasBaseUsd: 300,
    canvasCpmUsd: 0.55,
    creatorFeePct: 7,
    brandFeePct: 10,
    requirement: "Verified identity + 1 sample video (or Academy certificate)",
  },
  silver: {
    tier: "silver",
    label: "Silver",
    ugcStandardUsd: 60,
    ugcBandUsd: "$48–$75",
    canvasBaseUsd: 500,
    canvasCpmUsd: 1.0,
    creatorFeePct: 5,
    brandFeePct: 10,
    requirement: "5 deliveries across 3 brands · 90% on-time · 70% first-try approval",
  },
  gold: {
    tier: "gold",
    label: "Gold",
    ugcStandardUsd: 110,
    ugcBandUsd: "$85–$140+",
    canvasBaseUsd: 800,
    canvasCpmUsd: 1.5,
    creatorFeePct: 0,
    brandFeePct: 10,
    requirement: "15 deliveries across 5 brands · 95% on-time · 30% rehire rate",
  },
};

export interface PayoutBreakdown {
  baseUsd: number;
  brandFeeUsd: number;
  processingUsd: number;
  brandTotalUsd: number;
  creatorFeePct: number;
  creatorFeeUsd: number;
  creatorNetUsd: number;
  weeklyInstallmentUsd: number;
}

export function calculatePayoutBreakdown(
  tier: CreatorTier,
  format: CampaignFormat,
  videoCount = 4,
): PayoutBreakdown {
  const spec = TIER_SPECS[tier];
  const baseUsd =
    format === "canvas" ? spec.canvasBaseUsd : spec.ugcStandardUsd * videoCount;
  const brandFeeUsd = +(baseUsd * (spec.brandFeePct / 100)).toFixed(2);
  const processingUsd = +((baseUsd + brandFeeUsd) * 0.045).toFixed(2);
  const brandTotalUsd = +(baseUsd + brandFeeUsd + processingUsd).toFixed(2);
  const creatorFeeUsd = +(baseUsd * (spec.creatorFeePct / 100)).toFixed(2);
  const creatorNetUsd = +(baseUsd - creatorFeeUsd).toFixed(2);
  const weeklyInstallmentUsd = +(brandTotalUsd / 4).toFixed(2);

  return {
    baseUsd,
    brandFeeUsd,
    processingUsd,
    brandTotalUsd,
    creatorFeePct: spec.creatorFeePct,
    creatorFeeUsd,
    creatorNetUsd,
    weeklyInstallmentUsd,
  };
}

export const WEEKLY_CYCLE = [
  {
    day: "Day 1",
    label: "Weekly charge to brand",
    stage: "paid" as PayoutStage,
    stageLabel: "Paid",
    detail: "Card charged up front so the creator never works unpaid.",
  },
  {
    day: "Day 7",
    label: "AI brief check + 48h objection window",
    stage: "pending_release" as PayoutStage,
    stageLabel: "Pending release",
    detail: "Amazon Bedrock validates mentions, #Ad, CTA & audio against the brief.",
  },
  {
    day: "Day 9",
    label: "Payout released to creator",
    stage: "scheduled" as PayoutStage,
    stageLabel: "Scheduled",
    detail: "Validated deliverables release automatically; missed clips refund to brand.",
  },
];

export const BRAND_PLANS = [
  {
    name: "Basic",
    priceUsd: "$19",
    cadence: "/mo",
    summary: "3 active campaigns · 1 seat · delivery & AI review reports",
    featured: false,
  },
  {
    name: "Growth",
    priceUsd: "$49",
    cadence: "/mo",
    summary: "10 active campaigns · 3 seats · views, engagement & CPM per creator",
    featured: true,
  },
  {
    name: "Scale",
    priceUsd: "$119",
    cadence: "/mo",
    summary: "Unlimited campaigns & seats · custom weekly executive reports",
    featured: false,
  },
];

export const DEMO_CREATORS: CreatorProfile[] = [
  {
    handle: "daniela-ugc",
    displayName: "Daniela R.",
    location: "Mexico City, MX",
    ageRange: "25–30",
    languages: ["EN", "ES"],
    tier: "silver",
    tagline: "High-converting app demos & skincare hooks that feel 100% organic.",
    bio: "Bilingual UGC creator focused on consumer apps, beauty, and food delivery. Known for crisp lighting, fast 72h turnarounds, and thumb-stopping first 3 seconds.",
    accentColor: "#2948e8",
    niches: ["Apps", "Beauty", "Food"],
    formats: ["App Walkthrough", "Hook Variants", "Testimonial", "Unboxing"],
    completedJobs: 14,
    rating: 4.92,
    onTimePct: 96,
    medianViews: 18400,
    ugcRateUsd: 60,
    canvasBaseUsd: 500,
    isVerified: true,
    featuredClips: [
      {
        brand: "Parlate",
        product: "Voice AI Notes",
        format: "App Walkthrough",
        sector: "Apps",
        views: "31.2k",
        durationSec: 34,
        tone: "from-[#dbe3f3] to-[#b9c7e6]",
      },
      {
        brand: "Luma Glow",
        product: "SPF Serum",
        format: "Testimonial",
        sector: "Beauty",
        views: "12.4k",
        durationSec: 28,
        tone: "from-[#f6d5e3] to-[#eab8cd]",
      },
      {
        brand: "Nori Box",
        product: "Matcha Kit",
        format: "Unboxing",
        sector: "Food",
        views: "8.9k",
        durationSec: 41,
        tone: "from-[#efe2d0] to-[#ddc6a6]",
      },
    ],
  },
  {
    handle: "mariana-fit",
    displayName: "Mariana G.",
    location: "Monterrey, MX",
    ageRange: "30–35",
    languages: ["EN", "ES"],
    tier: "gold",
    tagline: "Gold-tier Canvas specialist · 30+ verified campaigns, 100% on-time.",
    bio: "Former product marketer turned full-time UGC & Canvas creator. Specializes in fitness apps, fintech, and home wellness with verified organic retention.",
    accentColor: "#7d610b",
    niches: ["Fitness", "Home", "Apps"],
    formats: ["Canvas Daily", "Problem-Solution", "Tutorial", "Voiceover"],
    completedJobs: 31,
    rating: 5.0,
    onTimePct: 100,
    medianViews: 34500,
    ugcRateUsd: 110,
    canvasBaseUsd: 800,
    isVerified: true,
    featuredClips: [
      {
        brand: "ScanFlash",
        product: "Smart Study Scanner",
        format: "Problem-Solution",
        sector: "Apps",
        views: "48.7k",
        durationSec: 38,
        tone: "from-[#dfeadb] to-[#bdd3b4]",
      },
      {
        brand: "Kora Fit",
        product: "Recovery Tracker",
        format: "Canvas Daily",
        sector: "Fitness",
        views: "29.4k",
        durationSec: 31,
        tone: "from-[#f6e2cc] to-[#e7c49e]",
      },
      {
        brand: "Casa Verde",
        product: "Air Purifier",
        format: "Tutorial",
        sector: "Home",
        views: "19.8k",
        durationSec: 45,
        tone: "from-[#e7dcf2] to-[#cbb7e4]",
      },
    ],
  },
  {
    handle: "sofia-apps",
    displayName: "Sofía M.",
    location: "Guadalajara, MX",
    ageRange: "22–26",
    languages: ["EN", "ES"],
    tier: "bronze",
    tagline: "Gen-Z TikTok pacing for consumer apps, study tools, and daily essentials.",
    bio: "Academy-certified UGC creator ready for rapid hook testing and high-volume Canvas accounts. Natural on-camera delivery in both Spanish and English.",
    accentColor: "#8c5426",
    niches: ["Apps", "Education", "Lifestyle"],
    formats: ["Green Screen", "App Walkthrough", "Trend Remix"],
    completedJobs: 4,
    rating: 4.85,
    onTimePct: 95,
    medianViews: 9200,
    ugcRateUsd: 35,
    canvasBaseUsd: 300,
    isVerified: true,
    featuredClips: [
      {
        brand: "Azierto",
        product: "Exam Prep App",
        format: "Green Screen",
        sector: "Education",
        views: "14.1k",
        durationSec: 27,
        tone: "from-[#e8edff] to-[#c7d3ff]",
      },
      {
        brand: "Pulse Brew",
        product: "Cold Brew Concentrate",
        format: "Trend Remix",
        sector: "Lifestyle",
        views: "7.6k",
        durationSec: 22,
        tone: "from-[#fef3c7] to-[#fde68a]",
      },
      {
        brand: "Parlate",
        product: "Dictation Workflow",
        format: "App Walkthrough",
        sector: "Apps",
        views: "11.3k",
        durationSec: 33,
        tone: "from-[#dcfce7] to-[#bbf7d0]",
      },
    ],
  },
  {
    handle: "valentina-tech",
    displayName: "Valentina C.",
    location: "Querétaro, MX",
    ageRange: "26–32",
    languages: ["EN", "ES"],
    tier: "gold",
    tagline: "SaaS, AI tools & productivity creator · clear demos that drive trials.",
    bio: "Creates structured side-by-side comparisons and clear screen-plus-face walkthroughs for B2C and prosumer software teams across North America and LatAm.",
    accentColor: "#1f36b5",
    niches: ["SaaS", "Apps", "Productivity"],
    formats: ["Comparison", "App Walkthrough", "Hook Variants"],
    completedJobs: 22,
    rating: 4.96,
    onTimePct: 98,
    medianViews: 26800,
    ugcRateUsd: 110,
    canvasBaseUsd: 800,
    isVerified: true,
    featuredClips: [
      {
        brand: "CloudFlow",
        product: "AI Meeting Notes",
        format: "Comparison",
        sector: "SaaS",
        views: "41.5k",
        durationSec: 44,
        tone: "from-[#dbeafe] to-[#bfdbfe]",
      },
      {
        brand: "FocusPad",
        product: "Habit Planner",
        format: "Hook Variants",
        sector: "Productivity",
        views: "22.9k",
        durationSec: 29,
        tone: "from-[#f3e8ff] to-[#e9d5ff]",
      },
      {
        brand: "ScanFlash",
        product: "PDF Flashcards",
        format: "App Walkthrough",
        sector: "Apps",
        views: "18.6k",
        durationSec: 36,
        tone: "from-[#dcfce7] to-[#a7f3d0]",
      },
    ],
  },
];

export interface GeneratedBrief {
  brandName: string;
  category: string;
  targetAudience: string;
  valueProp: string;
  campaignTitle: string;
  format: CampaignFormat;
  recommendedTier: CreatorTier;
  targetDurationSec: number;
  requiredMentions: string[];
  requiredDisclosure: string;
  cta: string;
  hooks: { angle: string; script: string }[];
  shotList: string[];
  dosAndDonts: { dos: string[]; donts: string[] };
  source: "amazon-bedrock" | "demo-simulator";
  modelId?: string;
}

export interface DeliverableReviewResult {
  verdict: "ai_approved" | "changes_requested";
  score: number;
  summary: string;
  checks: {
    id: string;
    label: string;
    passed: boolean;
    evidence: string;
  }[];
  transcript: string;
  recommendedAction: string;
  source: "amazon-bedrock" | "demo-simulator";
  modelId?: string;
}
