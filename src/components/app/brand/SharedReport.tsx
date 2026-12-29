"use client";

import { Eye } from "lucide-react";
import { RESULTS_WINDOW } from "@/lib/brand-demo";
import { useLocale } from "@/lib/i18n";
import { ResultsPanel } from "./ResultsPanel";
import hub from "./hub.module.css";
import styles from "./report.module.css";

// The read-only link a brand shares with its team or a client. The site
// header and footer come from the root layout.
export function SharedReport() {
  const [locale] = useLocale();
  const es = locale === "es";
  return (
    <div className={`${hub.page} ${styles.main}`}>
      <header className={hub.header}>
        <div className={hub.headerText}>
          <h1>{es ? "Reporte de Orbit Notes" : "Orbit Notes report"}</h1>
          <p className={hub.headerSub}>
            {es
              ? `Contenido UGC con Onset · últimos ${RESULTS_WINDOW} días · datos de ejemplo`
              : `UGC content with Onset · last ${RESULTS_WINDOW} days · sample data`}
          </p>
        </div>
        <span className={styles.readOnly}>
          <Eye size={14} aria-hidden="true" />
          {es ? "Solo lectura" : "View only"}
        </span>
      </header>
      <ResultsPanel es={es} />
    </div>
  );
}
