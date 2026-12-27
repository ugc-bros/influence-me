"use client";

import { useEffect, useState } from "react";
import { useRouter } from "next/navigation";
import { AnimatePresence, motion } from "motion/react";
import type { DisplayCurrency } from "@/lib/markets";
import { useAccount } from "@/lib/use-account";
import type { CreatorPlanId } from "@/lib/workspace-preview";
import { BrandOnboarding } from "./BrandOnboarding";
import { CreatorOnboarding } from "./CreatorOnboarding";

const ROLE_EASE = [0.22, 1, 0.36, 1] as const;

export function OnboardingFlow({
  initialMode = "brand",
  initialPlan = "pro",
  initialEmail,
  initialCurrency = "USD",
}: {
  initialMode?: "brand" | "creator";
  initialPlan?: CreatorPlanId;
  initialEmail?: string;
  initialCurrency?: DisplayCurrency;
}) {
  const [mode, setMode] = useState<"brand" | "creator">(initialMode);
  const router = useRouter();
  const account = useAccount();
  // This brand flow is a preview kept in the browser. An account has the one that saves.
  const saves = mode === "brand" && account.kind === "signed-in";

  useEffect(() => {
    if (saves) router.replace("/brand-onboarding");
  }, [saves, router]);

  if (saves || (mode === "brand" && account.kind === "loading")) {
    return (
      <p role="status" className="px-4 py-14 text-center text-sm text-ink-muted">
        Opening your brand setup...
      </p>
    );
  }

  return (
    <AnimatePresence mode="wait" initial={false}>
      {mode === "creator" ? (
        <motion.div
          key="onboarding-creator"
          initial={{ opacity: 0, scale: 0.992 }}
          animate={{
            opacity: 1,
            scale: 1,
            transition: { duration: 0.24, ease: ROLE_EASE },
          }}
          exit={{
            opacity: 0,
            scale: 0.992,
            transition: { duration: 0.16, ease: ROLE_EASE },
          }}
        >
          <CreatorOnboarding
            initialPlan={initialPlan}
            initialEmail={initialEmail}
            initialCurrency={initialCurrency}
            onSwitchToBrand={() => setMode("brand")}
          />
        </motion.div>
      ) : (
        <motion.div
          key="onboarding-brand"
          initial={{ opacity: 0, scale: 0.992 }}
          animate={{
            opacity: 1,
            scale: 1,
            transition: { duration: 0.24, ease: ROLE_EASE },
          }}
          exit={{
            opacity: 0,
            scale: 0.992,
            transition: { duration: 0.16, ease: ROLE_EASE },
          }}
        >
          <BrandOnboarding
            initialEmail={initialEmail}
            initialCurrency={initialCurrency}
            onSwitchToCreator={() => setMode("creator")}
          />
        </motion.div>
      )}
    </AnimatePresence>
  );
}
