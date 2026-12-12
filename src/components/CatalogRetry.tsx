"use client";

import { useTransition } from "react";
import { useRouter } from "next/navigation";

export function CatalogRetry() {
  const router = useRouter();
  const [pending, startTransition] = useTransition();
  return (
    <section className="card mx-auto my-8 max-w-lg space-y-3 p-6" aria-live="polite">
      <h2 className="font-display text-xl font-bold text-ink">We couldn’t load creator profiles.</h2>
      <p className="text-sm text-ink-muted">Please check your connection and try again.</p>
      <button
        type="button"
        className="btn btn-primary"
        disabled={pending}
        onClick={() => startTransition(() => router.refresh())}
      >
        {pending ? "Retrying…" : "Try again"}
      </button>
    </section>
  );
}
