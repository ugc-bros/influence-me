"use client";

import { useAccount } from "@/lib/use-account";
import { BrandCampaigns } from "./BrandCampaigns";
import { BrandCreators } from "./BrandCreators";
import { LiveAssignments } from "./workspace/LiveAssignments";
import { BrandHome } from "./brand/BrandHome";
import { BrandReview } from "./brand/BrandReview";
import { BrandPayments } from "./brand/BrandPayments";

export function BrandOverviewView() {
  return <BrandHome />;
}

export function BrandCampaignsView() {
  return <BrandCampaigns />;
}

export function BrandCreatorsView() {
  return <BrandCreators />;
}

// Signed-in brands review their real private submissions; the demo walks
// through the sample queue.
export function BrandReviewsView() {
  const account = useAccount();
  if (account.kind === "signed-in") {
    return <LiveAssignments account={account} basePath="/app/brand/reviews" title="Content Reviews" />;
  }
  if (account.kind === "loading") {
    return <p role="status" className="text-sm text-ink-muted py-10">Loading reviews...</p>;
  }
  return <BrandReview />;
}

export function BrandPayoutsView() {
  return <BrandPayments />;
}
