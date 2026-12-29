import { cookies, headers } from "next/headers";
import { displayCurrency } from "@/lib/markets";
import { BrandLandingClient } from "@/components/landing/BrandLandingClient";

export default async function HomePage() {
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

  return <BrandLandingClient initialCurrency={currency} />;
}
