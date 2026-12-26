"use client";

import { CreatorDashboard } from "./CreatorDashboard";
import { CreatorCalendar } from "./CreatorCalendar";
import { CreatorAnalytics } from "./CreatorAnalytics";
import { CreatorOpportunities } from "./CreatorOpportunities";
import { CreatorSubmissions } from "./CreatorSubmissions";
import { CreatorMediaKit } from "./CreatorMediaKit";
import { CreatorPayouts } from "./CreatorPayouts";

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

export function CreatorSubmissionsView() {
  return <CreatorSubmissions />;
}

export function CreatorPortfolioView() {
  return <CreatorMediaKit />;
}

export function CreatorEarningsView() {
  return <CreatorPayouts />;
}
