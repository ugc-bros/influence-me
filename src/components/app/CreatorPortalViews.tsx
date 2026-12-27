"use client";

import { CreatorDashboard } from "./CreatorDashboard";
import { CreatorCalendar } from "./CreatorCalendar";
import { CreatorAnalytics } from "./CreatorAnalytics";
import { CreatorOpportunities } from "./CreatorOpportunities";
import { CreatorSubmissions } from "./CreatorSubmissions";
import { CreatorMediaKit } from "./CreatorMediaKit";
import { CreatorPayouts } from "./CreatorPayouts";
import { useAccount } from "@/lib/use-account";
import { LiveAssignments } from "./workspace/LiveAssignments";

export function CreatorOverviewView() {
  return <CreatorDashboard />;
}

export function CreatorCalendarView() {
  return <CreatorCalendar />;
}

export function CreatorAnalyticsView() {
  return <CreatorAnalytics />;
}

export function CreatorOpportunitiesView() {
  return <CreatorOpportunities />;
}

// Signed-in creators upload to their real private assignments; the demo
// keeps the sample campaign videos.
export function CreatorSubmissionsView() {
  const account = useAccount();
  if (account.kind === "signed-in") {
    return (
      <LiveAssignments account={account} basePath="/app/creator/submissions" title="Campaign Videos" />
    );
  }
  if (account.kind === "loading") {
    return <p role="status" className="text-sm text-ink-muted py-10">Loading campaign videos...</p>;
  }
  return <CreatorSubmissions />;
}

export function CreatorPortfolioView() {
  return <CreatorMediaKit />;
}

export function CreatorEarningsView() {
  return <CreatorPayouts />;
}
