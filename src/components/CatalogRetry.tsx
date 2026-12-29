"use client";

import { useTransition } from "react";
import { useRouter } from "next/navigation";
import { RotateCw } from "lucide-react";
import { OnsetButton, Surface } from "@/components/ui";

export function CatalogRetry() {
  const router = useRouter();
  const [pending, startTransition] = useTransition();
  return (
    <div className="mx-auto w-[min(92%,480px)] py-16">
      <Surface padding="lg">
        <div
          className="flex flex-col items-center text-center gap-4"
          aria-live="polite"
        >
          <span
            className="inline-flex size-12 items-center justify-center rounded-2xl bg-action-tint text-action"
            aria-hidden="true"
          >
            <RotateCw
              size={22}
              className={pending ? "animate-spin" : undefined}
            />
          </span>
          <div className="space-y-1.5">
            <h2 className="text-xl font-semibold tracking-tight text-ink">
              We couldn’t load creator profiles
            </h2>
            <p className="text-sm text-ink-muted">
              Please check your connection and try again.
            </p>
          </div>
          <OnsetButton
            type="button"
            variant="primary"
            disabled={pending}
            onClick={() => startTransition(() => router.refresh())}
          >
            {pending ? "Retrying..." : "Try again"}
          </OnsetButton>
        </div>
      </Surface>
    </div>
  );
}
