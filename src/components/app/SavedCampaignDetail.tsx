"use client";

import Link from "next/link";
import {
  ArrowLeft,
  Clapperboard,
  DollarSign,
  Film,
  RotateCcw,
} from "lucide-react";
import { CampaignBrief } from "@/components/CampaignBrief";
import { TierBadge } from "@/components/UiBadges";
import { WEEKLY_CYCLE } from "@/lib/domain";
import { useLocale } from "@/lib/i18n";
import { useSavedCampaign } from "@/lib/use-saved-campaigns";
import { AssignCreator } from "./AssignCreator";
import dash from "./BrandDashboard.module.css";
import styles from "./SavedCampaignDetail.module.css";

const money = new Intl.NumberFormat("en-US", { style: "currency", currency: "USD" });

// A brief saved from the campaign wizard: the full brief plus the private
// creator assignment. Sample campaigns use BrandCampaignDetailView instead.
export function SavedCampaignDetail({ id }: { id: string }) {
  const [locale] = useLocale();
  const es = locale === "es";
  const { account, state, retry } = useSavedCampaign(id);
  const date = new Intl.DateTimeFormat(es ? "es-MX" : "en-US", { dateStyle: "medium" });

  const back = (
    <Link href="/app/brand/campaigns" className={styles.back}>
      <ArrowLeft size={15} aria-hidden="true" />
      <span>{es ? "Volver a campañas" : "Back to campaigns"}</span>
    </Link>
  );

  if (state.status !== "ready" || !state.data) {
    const message =
      state.status === "loading"
        ? es ? "Cargando el brief..." : "Loading the brief..."
        : state.status === "signed-out"
          ? es ? "Inicia sesión para abrir este brief." : "Sign in to open this brief."
          : state.status === "error"
            ? es ? "No se pudo leer el brief guardado." : "Could not read the saved brief."
            : es ? "Este brief no existe en tu espacio de trabajo." : "This brief is not in your current workspace.";
    return (
      <div className={dash.page}>
        {back}
        <section className={styles.status} role="status">
          <p>{message}</p>
          {state.status === "error" && (
            <button type="button" className={styles.retry} onClick={retry}>
              <RotateCcw size={14} aria-hidden="true" />
              <span>{es ? "Reintentar" : "Try again"}</span>
            </button>
          )}
          {state.status === "signed-out" && (
            <Link href="/login" className={styles.retry}>
              {es ? "Iniciar sesión" : "Sign in"}
            </Link>
          )}
        </section>
      </div>
    );
  }

  const c = state.data;
  const b = c.brief_json;
  const count = c.format === "canvas" ? 30 : (b.videoCount ?? 1);
  const unit = c.format === "canvas" ? "posts" : count === 1 ? "video" : "videos";

  return (
    <div className={dash.page}>
      {back}

      <header className={dash.header}>
        <div className={dash.headerText}>
          <div className={styles.chips}>
            <span className={styles.savedChip}>{es ? "Brief guardado" : "Brief saved"}</span>
            <TierBadge tier={c.tier} />
            <span className={styles.formatChip}>{c.format === "canvas" ? "Canvas" : "Classic UGC"}</span>
          </div>
          <div className={dash.titleLine}>
            <h1>{c.title}</h1>
          </div>
          <p className={dash.headerSub}>
            <span>{c.product_url}</span>
            <span className={dash.metaDot} aria-hidden="true">·</span>
            <span>
              {es ? "Guardado el" : "Saved"} {date.format(new Date(c.created_at))}
            </span>
            {account.kind === "demo" && (
              <>
                <span className={dash.metaDot} aria-hidden="true">·</span>
                <span>{es ? "Demo: guardado en este navegador" : "Demo: saved in this browser"}</span>
              </>
            )}
          </p>
        </div>
      </header>

      <section className={styles.kpis} aria-label={es ? "Datos del brief" : "Brief facts"}>
        <article className={`${dash.kpiCard} ${dash.kpiGreen}`}>
          <span className={`${dash.kpiIcon} ${dash.iconGreen}`}>
            <DollarSign size={17} />
          </span>
          <div className={dash.kpiBody}>
            <span className={dash.kpiLabel}>{es ? "Pago semanal protegido" : "Protected weekly payout"}</span>
            <div className={dash.kpiValRow}>
              <strong>{money.format(c.weekly_payout_cents / 100)}</strong>
            </div>
            <span className={dash.kpiSub}>{es ? "Se libera el Día 9" : "Released on Day 9"}</span>
          </div>
        </article>
        <article className={`${dash.kpiCard} ${dash.kpiIndigo}`}>
          <span className={`${dash.kpiIcon} ${dash.iconIndigo}`}>
            <Film size={17} />
          </span>
          <div className={dash.kpiBody}>
            <span className={dash.kpiLabel}>{es ? "Entregables" : "Deliverables"}</span>
            <div className={dash.kpiValRow}>
              <strong>{count}</strong>
              <span className={dash.kpiUnit}>{unit}</span>
            </div>
            <span className={dash.kpiSub}>
              {c.format === "canvas"
                ? es ? "Por creador cada mes" : "Per creator each month"
                : es ? "Por creador" : "Per creator"}
            </span>
          </div>
        </article>
        <article className={`${dash.kpiCard} ${dash.kpiBlue}`}>
          <span className={`${dash.kpiIcon} ${dash.iconBlue}`}>
            <Clapperboard size={17} />
          </span>
          <div className={dash.kpiBody}>
            <span className={dash.kpiLabel}>{es ? "Listo para grabar" : "Ready to film"}</span>
            <div className={dash.kpiValRow}>
              <strong>{b.hooks.length}</strong>
              <span className={dash.kpiUnit}>hooks</span>
            </div>
            <span className={dash.kpiSub}>
              {b.shotList.length} {es ? "tomas en la lista" : "shots in the list"} · {b.targetDurationSec}s
            </span>
          </div>
        </article>
      </section>

      <div className={styles.layout}>
        <CampaignBrief brief={b} />
        <aside className={styles.rail}>
          <AssignCreator account={account} campaign={c} />
          <section className={styles.cycle}>
            <h2>{es ? "Cómo se paga" : "How payment works"}</h2>
            <ol>
              {WEEKLY_CYCLE.map((step) => (
                <li key={step.day}>
                  <span className={styles.day}>{step.day}</span>
                  <span>{step.label}</span>
                </li>
              ))}
            </ol>
          </section>
        </aside>
      </div>
    </div>
  );
}
