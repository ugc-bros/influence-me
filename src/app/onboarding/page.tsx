import type { Metadata } from "next";
import { cookies, headers } from "next/headers";
import { displayCurrency } from "@/lib/markets";
import type { CreatorPlanId } from "@/lib/workspace-preview";
import { ScreenTransition } from "@/components/ui";
import { OnboardingFlow } from "./OnboardingFlow";

export const metadata: Metadata = {
  title: "Get started | Onset",
  description: "Choose your workspace role and set up your Onset account.",
};

type SearchValue = string | string[] | undefined;

export default async function OnboardingPage({
  searchParams,
}: {
  searchParams: Promise<Record<string, SearchValue>>;
}) {
  const [params, requestHeaders, preferences] = await Promise.all([
    searchParams,
    headers(),
    cookies(),
  ]);
  const rawRole = Array.isArray(params.role) ? params.role[0] : params.role;
  const rawPlan = Array.isArray(params.plan) ? params.plan[0] : params.plan;
  const rawEmail = Array.isArray(params.email) ? params.email[0] : params.email;
  const initialMode = rawRole === "creator" ? "creator" : "brand";
  const initialPlan: CreatorPlanId =
    rawPlan === "starter" || rawPlan === "studio" ? rawPlan : "pro";
  const initialCurrency = displayCurrency(
    preferences.get("onset-currency")?.value,
    requestHeaders.get("cloudfront-viewer-country") ||
      requestHeaders.get("x-vercel-ip-country") ||
      requestHeaders.get("cf-ipcountry"),
    requestHeaders.get("accept-language"),
  );

  return (
    <ScreenTransition>
      <OnboardingFlow
        initialMode={initialMode}
        initialPlan={initialPlan}
        initialEmail={rawEmail}
        initialCurrency={initialCurrency}
      />
    </ScreenTransition>
  );
}
