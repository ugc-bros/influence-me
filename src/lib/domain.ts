export type CreatorTier = "bronze" | "silver" | "gold";
export type CampaignFormat = "classic_ugc" | "canvas";
export type PayoutStage = "paid" | "pending_release" | "scheduled";

export interface FeaturedClip {
  brand: string;
  product: string;
  format: string;
  sector: string;
  views?: string;
  durationSec?: number;
  tone?: string;
  language?: string;
  verification?: "verified" | "declared";
  isFeatured?: boolean;
  sourceUrl?: string | null;
}

export interface CreatorProfile {
  handle: string;
  displayName: string;
  location: string;
  ageRange?: string;
  languages: string[];
  tier: CreatorTier;
  tagline: string;
  bio: string;
  accentColor: string;
  niches: string[];
  formats: string[];
  completedJobs?: number;
  rating?: number;
  onTimePct?: number;
  medianViews?: number;
  ugcRateUsd?: number;
  canvasBaseUsd?: number;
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

export const BRAND_FEE_PCT = 10;
export const PROCESSING_ESTIMATE_PCT = 4.5;

export const TIER_SPECS: Record<CreatorTier, TierSpec> = {
  bronze: {
    tier: "bronze",
    label: "Bronze",
    ugcStandardUsd: 35,
    ugcBandUsd: "$25–$45",
    canvasBaseUsd: 300,
    canvasCpmUsd: 0.55,
    creatorFeePct: 7,
    brandFeePct: BRAND_FEE_PCT,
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
    brandFeePct: BRAND_FEE_PCT,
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
    brandFeePct: BRAND_FEE_PCT,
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

// Both the campaign preview and plan estimator apply fees only to creator spend.
export function campaignCosts(budget: number, feePct = BRAND_FEE_PCT) {
  const budgetCents = Math.round(budget * 100);
  const feeCents = Math.round(budgetCents * feePct / 100);
  const processingCents = Math.round((budgetCents + feeCents) * PROCESSING_ESTIMATE_PCT / 100);
  return {
    fee: feeCents / 100,
    processing: processingCents / 100,
    total: (budgetCents + feeCents + processingCents) / 100,
  };
}

export function calculatePayoutBreakdown(
  tier: CreatorTier,
  format: CampaignFormat,
  videoCount = 4,
): PayoutBreakdown {
  const spec = TIER_SPECS[tier];
  const baseUsd =
    format === "canvas" ? spec.canvasBaseUsd : spec.ugcStandardUsd * videoCount;
  const { fee: brandFeeUsd, processing: processingUsd, total: brandTotalUsd } =
    campaignCosts(baseUsd, spec.brandFeePct);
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

export type PlanCurrency = "USD" | "MXN";
export type PlanMonths = 1 | 6 | 12;

// Fixed prices for the whole term in each market, not exchange-rate conversions.
export const BRAND_PLANS = [
  {
    name: "Basic",
    description: "Run your first campaigns solo.",
    prices: { USD: { 1: 19, 6: 99, 12: 190 }, MXN: { 1: 299, 6: 1599, 12: 2990 } },
    campaigns: 3,
    seats: 1,
    listings: 1,
    invites: 10,
    reporting: "Delivery and publishing reports",
    support: "Email support",
    featured: false,
  },
  {
    name: "Growth",
    description: "Track results across creators.",
    prices: { USD: { 1: 49, 6: 265, 12: 490 }, MXN: { 1: 799, 6: 4299, 12: 7990 } },
    campaigns: 10,
    seats: 3,
    listings: 3,
    invites: 50,
    reporting: "Views, engagement and CPM by creator",
    support: "Chat support",
    featured: true,
  },
  {
    name: "Scale",
    description: "Manage a large creator program.",
    prices: { USD: { 1: 119, 6: 639, 12: 1190 }, MXN: { 1: 1999, 6: 10799, 12: 19990 } },
    campaigns: null,
    seats: null,
    listings: null,
    invites: 200,
    reporting: "Custom weekly reports",
    support: "Dedicated priority support",
    featured: false,
  },
] as const;

export type BrandPlan = (typeof BRAND_PLANS)[number];

export function planPrice(plan: BrandPlan, currency: PlanCurrency, months: PlanMonths) {
  const prices = plan.prices[currency];
  return quoteForPeriod(prices[1], prices[months], months);
}

export function quoteForPeriod(monthlyRate: number, total: number, months: PlanMonths) {
  const monthlyBillingTotal = monthlyRate * months;
  return {
    total,
    monthlyBillingTotal,
    // Display only. Use the original term total for both estimates and savings.
    monthly: Math.round(total / months),
    savings: monthlyBillingTotal - total,
  };
}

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
