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
