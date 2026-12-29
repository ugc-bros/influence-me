"use client";

import { useState } from "react";
import { Link2 } from "lucide-react";
import { toast } from "sonner";
import { SegmentedControl } from "@/components/ui";
import { useLocale } from "@/lib/i18n";
import { PageHeader } from "./bits";
import { ResultsPanel, campaignFilterOptions } from "./ResultsPanel";
import hub from "./hub.module.css";

export const REPORT_PATH = "/report/orbit-notes";

export async function copyReportLink(es: boolean) {
  const url = `${window.location.origin}${REPORT_PATH}`;
  try {
    await navigator.clipboard.writeText(url);
    toast.success(es ? "Link copiado: cualquiera con él ve el reporte, sin editar" : "Link copied: anyone with it can view the report, not edit it");
  } catch {
    toast(url);
  }
}

export function BrandResults() {
  const [locale] = useLocale();
  const es = locale === "es";
  const [campaign, setCampaign] = useState("all");

  return (
    <div className={hub.page}>
      <PageHeader
        title={es ? "Resultados" : "Results"}
        actions={
          <>
            <SegmentedControl
              label={es ? "Campaña" : "Campaign"}
              variant="studio"
              size="sm"
              value={campaign}
              onChange={setCampaign}
              options={campaignFilterOptions(es)}
            />
            <button type="button" className={hub.ghostBtn} onClick={() => void copyReportLink(es)}>
              <Link2 size={15} aria-hidden="true" />
              <span>{es ? "Compartir" : "Share report"}</span>
            </button>
          </>
        }
      />
      <ResultsPanel campaignId={campaign === "all" ? undefined : campaign} es={es} />
    </div>
  );
}
