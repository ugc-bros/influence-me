import type { Metadata } from "next";
import { cookies, headers } from "next/headers";
import { displayCurrency } from "@/lib/markets";
import { CreatorLandingClient } from "./CreatorLandingClient";

export const metadata: Metadata = {
  title: "Onset for Creators · Plan, Measure & Get Paid",
  description:
    "Plan weekly clips across TikTok, Instagram, YouTube, and Facebook, track verified views automatically, and receive protected Day 9 brand payouts.",
};

export default async function ForCreatorsPage() {
  const [requestHeaders, preferences] = await Promise.all([
    headers(),
    cookies(),
  ]);
  const currency = displayCurrency(
    preferences.get("onset-currency")?.value,
    requestHeaders.get("cloudfront-viewer-country") ||
      requestHeaders.get("x-vercel-ip-country") ||
      requestHeaders.get("cf-ipcountry"),
    requestHeaders.get("accept-language"),
  );

  return <CreatorLandingClient initialCurrency={currency} />;
}
