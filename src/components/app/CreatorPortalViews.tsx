"use client";

import { CreatorDashboard } from "./CreatorDashboard";
import { CreatorCalendar } from "./CreatorCalendar";
import { CreatorAnalytics } from "./CreatorAnalytics";
import { CreatorOpportunities } from "./CreatorOpportunities";
import { LiveOpportunities } from "./LiveOpportunities";
import { CreatorSubmissions } from "./CreatorSubmissions";
import { CreatorMediaKit } from "./CreatorMediaKit";
import { CreatorPayouts } from "./CreatorPayouts";
import { useAccount } from "@/lib/use-account";
import { CreatorHomeLive } from "./CreatorHomeLive";
import { CreatorPayoutsLive } from "./CreatorPayoutAccount";
import { CreatorPortfolioLive } from "./CreatorPortfolioLive";
import { Checking, SampleOnly } from "./SampleOnly";
import { LiveAssignments } from "./workspace/LiveAssignments";

// Signed-in creators see what waits for them; the demo keeps the sample week.
export function CreatorOverviewView() {
  const account = useAccount();
  if (account.kind === "signed-in") return <CreatorHomeLive key={account.id} account={account} />;
  if (account.kind === "loading") return <Checking />;
  return <CreatorDashboard />;
}

export function CreatorCalendarView() {
  return <SampleOnly title={["Publish", "Publicar"]}><CreatorCalendar /></SampleOnly>;
}

export function CreatorAnalyticsView() {
  return <SampleOnly title={["Analytics", "Métricas"]}><CreatorAnalytics /></SampleOnly>;
}

// Signed-in creators see the real open campaigns; the demo keeps the sample deals.
export function CreatorOpportunitiesView() {
  const account = useAccount();
  if (account.kind === "signed-in") return <LiveOpportunities account={account} />;
  if (account.kind === "loading") {
    return <p role="status" className="text-sm text-ink-muted py-10">Loading campaigns...</p>;
  }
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
  const account = useAccount();
  if (account.kind === "signed-in") return <CreatorPortfolioLive key={account.id} account={account} />;
  if (account.kind === "loading") return <Checking />;
  return <SampleOnly title={["Media Kit", "Media Kit"]}><CreatorMediaKit /></SampleOnly>;
}

export function CreatorEarningsView() {
  const account = useAccount();
  if (account.kind === "signed-in") return <CreatorPayoutsLive key={account.id} account={account} />;
  if (account.kind === "loading") return <Checking />;
  return <CreatorPayouts />;
}
