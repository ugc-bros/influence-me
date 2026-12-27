"use client";

import { useState } from "react";
import { AnimatePresence, motion } from "motion/react";
import type { DisplayCurrency } from "@/lib/markets";
import { useLocale } from "@/lib/i18n";
import { useAccount } from "@/lib/use-account";
import type { CreatorPlanId } from "@/lib/workspace-preview";
import { BrandOnboarding } from "./BrandOnboarding";
import { BrandSetup } from "./BrandSetup";
import { CreatorOnboarding } from "./CreatorOnboarding";
import { SetupFrame } from "./CreatorParts";
import { CreatorSetup } from "./CreatorSetup";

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
  const account = useAccount();
  const es = useLocale()[0] === "es";

  if (account.kind === "signed-in") {
    return mode === "creator" ? (
      <CreatorSetup key={account.id} userId={account.id} initialCurrency={initialCurrency} onSwitchToBrand={() => setMode("brand")} />
    ) : (
      <BrandSetup key={account.id} userId={account.id} onSwitchToCreator={() => setMode("creator")} />
    );
  }
  // Until the session is known, the demo could take answers that are never saved.
  if (account.kind === "loading" || account.kind === "error") {
    const failed = account.kind === "error";
    return (
      <SetupFrame>
        <p role={failed ? "alert" : "status"} className={`px-4 py-14 text-center text-sm ${failed ? "text-error" : "text-ink-muted"}`}>
          {failed
            ? es ? "No pudimos comprobar tu sesión. Recarga la página para intentarlo de nuevo." : "Unable to check your session. Reload to try again."
            : es ? "Abriendo tu registro..." : "Opening your setup..."}
        </p>
      </SetupFrame>
    );
  }
  const signInHref = account.kind === "signed-out" ? `/login?next=${encodeURIComponent(`/onboarding?role=${mode}`)}` : undefined;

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
            signInHref={signInHref}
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
            signInHref={signInHref}
          />
        </motion.div>
      )}
    </AnimatePresence>
  );
}
