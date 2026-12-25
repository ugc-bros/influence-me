import type { Metadata } from "next";
import { BrandOnboarding } from "./BrandOnboarding";

export const metadata: Metadata = { title: "Brand setup · Onset", robots: { index: false } };

export default function BrandOnboardingPage() {
  return <BrandOnboarding />;
}
