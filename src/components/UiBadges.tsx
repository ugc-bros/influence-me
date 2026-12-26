import type { CreatorTier, PayoutStage } from "@/lib/domain";

const TIER_STYLES: Record<CreatorTier, string> = {
  bronze: "bg-[#f8efe7] text-bronze border-[#e8d2bf]",
  silver: "bg-[#f1f3f8] text-silver border-[#d8dfeb]",
  gold: "bg-[#fef8e2] text-gold border-[#f0d88b]",
};

const TIER_LABELS: Record<CreatorTier, string> = {
  bronze: "Bronze",
  silver: "Silver",
  gold: "Gold",
};

export function TierBadge({ tier }: { tier: CreatorTier }) {
  return (
    <span
      className={`inline-flex items-center rounded-full border px-2.5 py-0.5 text-[11px] font-semibold tracking-tight ${TIER_STYLES[tier]}`}
    >
      {TIER_LABELS[tier]}
    </span>
  );
}

const STAGE_STYLES: Record<PayoutStage, string> = {
  paid: "bg-paid-bg text-paid",
  pending_release: "bg-pending-bg text-pending",
  scheduled: "bg-action-tint text-action",
};

export function PayoutChip({
  stage,
  label,
}: {
  stage: PayoutStage;
  label: string;
}) {
  return (
    <span
      className={`inline-flex items-center rounded-full px-2.5 py-0.5 text-xs font-semibold ${STAGE_STYLES[stage]}`}
    >
      {label}
    </span>
  );
}
