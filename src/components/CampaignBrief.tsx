import type { ReactNode } from "react";
import { CheckCircle2, XCircle } from "lucide-react";
import { TierBadge } from "@/components/UiBadges";
import type { GeneratedBrief } from "@/lib/domain";
import styles from "./CampaignBrief.module.css";

export function CampaignBrief({
  brief,
  children,
  es = false,
}: {
  brief: GeneratedBrief;
  children?: ReactNode;
  es?: boolean;
}) {
  const t = (en: string, spanish: string) => (es ? spanish : en);
  return (
    <article className={styles.briefCard}>
      <div className={styles.header}>
        <div className={styles.headerLead}>
          <div className={styles.badges}>
            <span className={styles.sourcePill}>
              {brief.source === "amazon-bedrock"
                ? `Amazon Bedrock (${brief.modelId})`
                : t("Demo Simulator (Bedrock-ready)", "Simulador de demo (listo para Bedrock)")}
            </span>
            <TierBadge tier={brief.recommendedTier} />
          </div>
          <h2 className={styles.title}>{brief.campaignTitle}</h2>
          <p className={styles.valueProp}>{brief.valueProp}</p>
        </div>
        {children && <div className={styles.headerActions}>{children}</div>}
      </div>

      <div className={styles.metaGrid}>
        <div className={styles.metaBlock}>
          <h3 className={styles.label}>{t("Target audience", "Audiencia")}</h3>
          <p>{brief.targetAudience}</p>
        </div>
        <div className={styles.metaBlock}>
          <h3 className={styles.label}>{t("Required mentions", "Menciones obligatorias")}</h3>
          <p>{brief.requiredMentions.join(" · ")}</p>
        </div>
      </div>

      <div className={styles.rubricGrid}>
        <div className={styles.rubricTile}>
          <span className={styles.rubricLabel}>{t("Target Duration", "Duración")}</span>
          <span className={styles.rubricValue}>
            ~{brief.targetDurationSec}s {t("vertical", "vertical")} 9:16
          </span>
        </div>
        <div className={styles.rubricTile}>
          <span className={styles.rubricLabel}>{t("Required Disclosure", "Aviso obligatorio")}</span>
          <span className={styles.rubricValue}>{brief.requiredDisclosure}</span>
        </div>
        <div className={styles.rubricTile}>
          <span className={styles.rubricLabel}>{t("Closing CTA", "Llamada a la acción")}</span>
          <span className={styles.rubricValue}>{brief.cta}</span>
        </div>
      </div>

      <div className={styles.section}>
        <h3 className={styles.sectionTitle}>
          {brief.hooks.length} {t("Scroll-Stopping Hooks", "hooks para detener el scroll")}
        </h3>
        <div className={styles.hookList}>
          {brief.hooks.map((hook, idx) => (
            <div key={idx} className={styles.hookCard}>
              <span className={styles.hookIndex} aria-hidden="true">
                {String(idx + 1).padStart(2, "0")}
              </span>
              <div className={styles.hookContent}>
                <span className={styles.hookAngle}>
                  Hook {idx + 1}
                  {hook.angle ? ` · ${hook.angle}` : ""}
                </span>
                <p className={styles.hookScript}>{hook.script}</p>
              </div>
            </div>
          ))}
        </div>
      </div>

      <div className={styles.section}>
        <h3 className={styles.sectionTitle}>{t("Shot List", "Lista de tomas")}</h3>
        <ol className={styles.shotList}>
          {brief.shotList.map((shot, idx) => (
            <li key={idx} className={styles.shotItem}>
              <span className={styles.shotNum} aria-hidden="true">
                {idx + 1}
              </span>
              <span>{shot}</span>
            </li>
          ))}
        </ol>
      </div>

      <div className={styles.rulesGrid}>
        <div className={`${styles.ruleBox} ${styles.ruleDos}`}>
          <span className={styles.ruleHeading}>
            <CheckCircle2 size={15} aria-hidden="true" />
            <span>{t("Mandatory Do’s", "Sí hacer")}</span>
          </span>
          <ul className={styles.ruleList}>
            {brief.dosAndDonts.dos.map((d, i) => (
              <li key={i}>{d}</li>
            ))}
          </ul>
        </div>
        <div className={`${styles.ruleBox} ${styles.ruleDonts}`}>
          <span className={styles.ruleHeading}>
            <XCircle size={15} aria-hidden="true" />
            <span>{t("Strict Don’ts", "No hacer")}</span>
          </span>
          <ul className={styles.ruleList}>
            {brief.dosAndDonts.donts.map((d, i) => (
              <li key={i}>{d}</li>
            ))}
          </ul>
        </div>
      </div>
    </article>
  );
}
