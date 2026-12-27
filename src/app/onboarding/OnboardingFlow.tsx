"use client";

import { useState } from "react";
import { AnimatePresence, motion } from "motion/react";
import type { DisplayCurrency } from "@/lib/markets";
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
