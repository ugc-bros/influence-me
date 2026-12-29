"use client";

import type { ReactNode } from "react";
import { useLocale } from "@/lib/i18n";
import { useAccount } from "@/lib/use-account";
import { PageHeader } from "./brand/bits";
import hub from "./brand/hub.module.css";

export function Checking() {
  return <p role="status" className="text-sm text-ink-muted py-10">Loading...</p>;
}

/** A screen that only has sample data: the demo shows it, and a real account sees that it is empty. */
export function SampleOnly({ title, children }: { title: [string, string]; children: ReactNode }) {
  const account = useAccount();
  const es = useLocale()[0] === "es";
  if (account.kind === "demo" || account.kind === "signed-out") return children;
  if (account.kind === "loading") return <Checking />;
  return (
    <div className={hub.page}>
      <PageHeader title={title[es ? 1 : 0]} />
      <div className={hub.empty}>
        <strong>{es ? "Todavía no hay nada aquí" : "Nothing here yet"}</strong>
        <p>
          {es
            ? "Esta sección se llenará con la actividad de tus campañas."
            : "This section will fill up with the activity of your campaigns."}
        </p>
      </div>
    </div>
  );
}
