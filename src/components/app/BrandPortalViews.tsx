"use client";

import { useAccount } from "@/lib/use-account";
import { BrandCampaigns } from "./BrandCampaigns";
import { BrandCreators } from "./BrandCreators";
import { LiveAssignments } from "./workspace/LiveAssignments";
import { BrandCalendar } from "./brand/BrandCalendar";
import { BrandHome } from "./brand/BrandHome";
import { BrandHomeLive } from "./brand/BrandHomeLive";
import { BrandReview } from "./brand/BrandReview";
import { BrandPayments } from "./brand/BrandPayments";
import { BrandResults } from "./brand/BrandResults";
import { Checking, SampleOnly } from "./SampleOnly";

// Signed-in brands see their own campaigns; the demo keeps the sample week.
export function BrandOverviewView() {
  const account = useAccount();
  if (account.kind === "signed-in") return <BrandHomeLive key={account.id} account={account} />;
  if (account.kind === "loading") return <Checking />;
  return <BrandHome />;
}

export function BrandCampaignsView() {
  return <BrandCampaigns />;
}

export function BrandCreatorsView() {
  return <SampleOnly title={["Creators", "Creadores"]}><BrandCreators /></SampleOnly>;
}

export function BrandCalendarView() {
  return <SampleOnly title={["Calendar", "Calendario"]}><BrandCalendar /></SampleOnly>;
}

export function BrandResultsView() {
  return <SampleOnly title={["Results", "Resultados"]}><BrandResults /></SampleOnly>;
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
  return <SampleOnly title={["Payouts", "Pagos"]}><BrandPayments /></SampleOnly>;
}
