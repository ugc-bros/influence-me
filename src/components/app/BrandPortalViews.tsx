"use client";

import type { ReactNode } from "react";
import { useLocale } from "@/lib/i18n";
import { useAccount } from "@/lib/use-account";
import { BrandCampaigns } from "./BrandCampaigns";
import { BrandCreators } from "./BrandCreators";
import { LiveAssignments } from "./workspace/LiveAssignments";
import { PageHeader } from "./brand/bits";
import { BrandCalendar } from "./brand/BrandCalendar";
import { BrandHome } from "./brand/BrandHome";
import { BrandHomeLive } from "./brand/BrandHomeLive";
import { BrandReview } from "./brand/BrandReview";
import { BrandPayments } from "./brand/BrandPayments";
import { BrandResults } from "./brand/BrandResults";
import hub from "./brand/hub.module.css";

function Checking() {
  return <p role="status" className="text-sm text-ink-muted py-10">Loading...</p>;
}

/** A screen that only has sample data: the demo shows it, and a real account sees that it is empty. */
function SampleOnly({ title, children }: { title: [string, string]; children: ReactNode }) {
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

// Signed-in brands see their own campaigns; the demo keeps the sample week.
export function BrandOverviewView() {
  const account = useAccount();
  if (account.kind === "signed-in") return <BrandHomeLive key={account.id} account={account} />;
  if (account.kind === "loading") return <Checking />;
  return <BrandHome />;
}

export function BrandCampaignsView() {
  return <BrandCampaigns />;
}

export function BrandCreatorsView() {
  return <SampleOnly title={["Creators", "Creadores"]}><BrandCreators /></SampleOnly>;
}

export function BrandCalendarView() {
  return <SampleOnly title={["Calendar", "Calendario"]}><BrandCalendar /></SampleOnly>;
}

export function BrandResultsView() {
  return <SampleOnly title={["Results", "Resultados"]}><BrandResults /></SampleOnly>;
}

// Signed-in brands review their real private submissions; the demo walks
// through the sample queue.
export function BrandReviewsView() {
  const account = useAccount();
  if (account.kind === "signed-in") {
    return <LiveAssignments account={account} basePath="/app/brand/reviews" title="Content Reviews" />;
  }
  if (account.kind === "loading") {
    return <p role="status" className="text-sm text-ink-muted py-10">Loading reviews...</p>;
  }
  return <BrandReview />;
}

export function BrandPayoutsView() {
  return <SampleOnly title={["Payouts", "Pagos"]}><BrandPayments /></SampleOnly>;
}
