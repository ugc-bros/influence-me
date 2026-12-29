"use client";

import { LandingHeader } from "./LandingHeader";

export function CreatorLandingHeader({ signedIn }: { signedIn: boolean }) {
  return <LandingHeader signedIn={signedIn} mode="creators" />;
}
