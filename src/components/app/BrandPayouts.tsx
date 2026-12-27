"use client";

import { useSyncExternalStore } from "react";
import Link from "next/link";
import { ArrowRight, Check, CircleAlert, ShieldCheck, Sparkles } from "lucide-react";
import { CREATOR_BENCH } from "@/lib/creator-bench";
import { useLocale } from "@/lib/i18n";
import {
  DEFAULT_WORKSPACE_PROFILE,
  readWorkspaceProfile,
  subscribeWorkspaceProfile,
} from "@/lib/workspace-preview";
import { CreatorAvatar } from "./ClipViewer";
import dash from "./BrandDashboard.module.css";
import styles from "./BrandPayouts.module.css";

// Sample cycle: charged on Day 1 (Dec 21), AI check on Day 7, release on Day 9.
const CYCLE_DAY = 5;
const STEPS = [
  { day: 1, en: "Charged to your card", es: "Cobro a tu tarjeta", dateEn: "Dec 21", dateEs: "21 dic" },
  { day: 7, en: "AI check + 48h to object", es: "Revisión IA + 48 h para objetar", dateEn: "Dec 27", dateEs: "27 dic" },
  { day: 9, en: "Released to creators", es: "Se libera a los creadores", dateEn: "Dec 29", dateEs: "29 dic" },
];

type Stage = 0 | 1 | 2;

interface Payout {
  id: string;
  handle: string;
  campaignEn: string;
  campaignEs: string;
  amount: number;
  // 0 charged and waiting for the AI check, 1 checked, 2 released
  stage: Stage;
  noteEn: string;
  noteEs: string;
  hold?: boolean;
}

const PAYOUTS: Payout[] = [
  {
    id: "p1",
    handle: "daniela-ugc",
    campaignEn: "App Walkthrough · Revision V2",
    campaignEs: "Demo de app · Revisión V2",
    amount: 240,
    stage: 1,
    noteEn: "Releases Dec 29",
    noteEs: "Se libera el 29 dic",
  },
  {
    id: "p2",
    handle: "valentina-tech",
    campaignEn: "SaaS Comparison Hooks",
    campaignEs: "Hooks de comparación SaaS",
    amount: 440,
    stage: 0,
    noteEn: "AI check on Dec 27",
    noteEs: "Revisión IA el 27 dic",
  },
  {
    id: "p3",
    handle: "mariana-fit",
    campaignEn: "Daily Study Canvas · this week",
    campaignEs: "Canvas de estudio · esta semana",
    amount: 340,
    stage: 0,
    noteEn: "AI check on Dec 27",
    noteEs: "Revisión IA el 27 dic",
  },
  {
    id: "p4",
    handle: "sofia-apps",
    campaignEn: "Back-to-Campus Hook Testing",
    campaignEs: "Hooks regreso a clases",
    amount: 160,
    stage: 0,
    noteEn: "On hold: V1 needs changes",
    noteEs: "En pausa: la V1 necesita cambios",
    hold: true,
  },
  {
    id: "p5",
    handle: "mariana-fit",
    campaignEn: "Daily Study Canvas · last week",
    campaignEs: "Canvas de estudio · semana pasada",
    amount: 500,
    stage: 2,
    noteEn: "Paid Dec 20",
    noteEs: "Pagado el 20 dic",
  },
];

const HISTORY = [
  { en: "Week of Dec 21", es: "Semana del 21 dic", amount: 1180, open: true },
  { en: "Week of Dec 14", es: "Semana del 14 dic", amount: 1020, open: false },
  { en: "Week of Dec 7", es: "Semana del 7 dic", amount: 860, open: false },
];

const usd = (n: number) =>
  `$${n.toLocaleString("en-US", { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`;

function useWorkspaceProfile() {
  return useSyncExternalStore(
    subscribeWorkspaceProfile,
    readWorkspaceProfile,
    () => DEFAULT_WORKSPACE_PROFILE,
  );
}

export function BrandPayouts() {
  const [locale] = useLocale();
  const es = locale === "es";
  const profile = useWorkspaceProfile();
  const protectedUsd = PAYOUTS.filter((p) => p.stage < 2).reduce((n, p) => n + p.amount, 0);
  const stageLabels = es
    ? ["Cobrado", "Revisado", "Liberado"]
    : ["Charged", "Checked", "Released"];

  return (
    <div className={dash.page}>
      <header className={dash.header}>
        <div className={dash.headerText}>
          <div className={dash.titleLine}>
            <h1>{es ? "Pagos y facturación" : "Payouts & Billing"}</h1>
          </div>
          <p className={dash.headerSub}>
            <span>{es ? "Ciclo semanal protegido" : "Protected weekly cycle"}</span>
            <span className={dash.metaDot} aria-hidden="true">·</span>
            <span>
              {es ? "Próxima liberación: lunes 29 dic" : "Next release: Mon, Dec 29"}
            </span>
          </p>
        </div>
      </header>

      <div className={styles.top}>
        <section className={styles.cycleCard} aria-label={es ? "Ciclo actual" : "Current cycle"}>
          <div className={styles.cycleHead}>
            <span className={styles.cycleLabel}>
              <ShieldCheck size={16} aria-hidden="true" />
              {es ? "Protegido en este ciclo" : "Protected this cycle"}
            </span>
            <span className={styles.dayPill}>
              {es ? `Día ${CYCLE_DAY} de 9` : `Day ${CYCLE_DAY} of 9`}
            </span>
          </div>
          <p className={styles.bigAmount}>
            {usd(protectedUsd)} <span>USD</span>
          </p>
          <p className={styles.cycleSub}>
            {es
              ? "El dinero queda retenido hasta que apruebas cada video. Si un clip no llega, se te devuelve."
              : "Money is held until you approve each video. Missed clips are refunded to you."}
          </p>
          <ol className={styles.timeline}>
            {STEPS.map((step) => {
              const state = CYCLE_DAY >= step.day ? "done" : step === STEPS.find((s) => s.day > CYCLE_DAY) ? "next" : "later";
              return (
                <li key={step.day} className={styles[`step_${state}`]}>
                  <span className={styles.stepDot} aria-hidden="true">
                    {state === "done" ? <Check size={12} strokeWidth={3} /> : step.day}
                  </span>
                  <span className={styles.stepText}>
                    <strong>{es ? `Día ${step.day}` : `Day ${step.day}`} · {es ? step.dateEs : step.dateEn}</strong>
                    <span>{es ? step.es : step.en}</span>
                  </span>
                </li>
              );
            })}
          </ol>
          <div className={styles.cycleTrack} aria-hidden="true">
            <span style={{ width: `${(CYCLE_DAY / 9) * 100}%` }} />
          </div>
        </section>

        <section className={styles.planCard} aria-label={es ? "Tu plan" : "Your plan"}>
          <div className={styles.planHead}>
            <span className={styles.planIcon} aria-hidden="true">
              <Sparkles size={16} />
            </span>
            <div>
              <strong>Onset Pro</strong>
              <span>{es ? "14 días gratis · termina el 9 ene" : "14-day free trial · ends Jan 9"}</span>
            </div>
          </div>
          <dl className={styles.planFacts}>
            <div>
              <dt>{es ? "Plan de contenido" : "Content plan"}</dt>
              <dd>
                {profile.plannedPostsPerMonth.toLocaleString("en-US")} {es ? "posts al mes" : "posts / month"}
              </dd>
            </div>
            <div>
              <dt>{es ? "Gasto estimado en creadores" : "Estimated creator spend"}</dt>
              <dd>
                ${profile.plannedSpendUsd.toLocaleString("en-US")} {es ? "al mes" : "/ month"}
              </dd>
            </div>
            <div>
              <dt>{es ? "Comisiones" : "Fees"}</dt>
              <dd>{es ? "10% plataforma · 4.5% procesamiento" : "10% platform · 4.5% processing"}</dd>
            </div>
          </dl>
          <p className={styles.demoNote}>
            {es ? "Demo: no se hacen cobros reales." : "Demo: no real charges are made."}
          </p>
          <Link href="/#pricing" className={dash.textLink}>
            <span>{es ? "Comparar planes" : "Compare plans"}</span>
            <ArrowRight size={14} />
          </Link>
        </section>
      </div>

      <div className={styles.bottom}>
        <section className={dash.card} aria-label={es ? "Pagos a creadores" : "Creator payouts"}>
          <div className={dash.cardHead}>
            <div>
              <span className={dash.overline}>{es ? "Por video aprobado" : "Per approved video"}</span>
              <h2>{es ? "Pagos a creadores" : "Creator payouts"}</h2>
            </div>
            <Link href="/app/brand/reviews" className={dash.textLink}>
              <span>{es ? "Ir a revisiones" : "Open reviews"}</span>
              <ArrowRight size={14} />
            </Link>
          </div>
          <ul className={styles.payouts}>
            {PAYOUTS.map((p) => {
              const creator = CREATOR_BENCH.find((c) => c.handle === p.handle);
              if (!creator) return null;
              return (
                <li key={p.id} className={styles.payoutRow}>
                  <CreatorAvatar creator={creator} size={38} className={styles.payoutAvatar} />
                  <div className={styles.payoutWho}>
                    <strong>{creator.name}</strong>
                    <span>{es ? p.campaignEs : p.campaignEn}</span>
                  </div>
                  <ol className={styles.stages} aria-label={es ? "Avance del pago" : "Payout progress"}>
                    {stageLabels.map((label, idx) => {
                      const done = idx <= p.stage;
                      return (
                        <li key={label} className={done ? styles.stageDone : styles.stageTodo}>
                          <span aria-hidden="true" />
                          {label}
                        </li>
                      );
                    })}
                  </ol>
                  <div className={styles.payoutAmount}>
                    <strong>{usd(p.amount)}</strong>
                    <span className={p.hold ? styles.noteHold : p.stage === 2 ? styles.notePaid : styles.note}>
                      {p.hold && <CircleAlert size={12} aria-hidden="true" />}
                      {es ? p.noteEs : p.noteEn}
                    </span>
                  </div>
                </li>
              );
            })}
          </ul>
        </section>

        <section className={dash.card} aria-label={es ? "Historial de cobros" : "Billing history"}>
          <div className={dash.cardHead}>
            <div>
              <span className={dash.overline}>{es ? "Cobros semanales" : "Weekly charges"}</span>
              <h2>{es ? "Historial" : "Billing history"}</h2>
            </div>
          </div>
          <ul className={styles.history}>
            {HISTORY.map((h) => (
              <li key={h.en}>
                <span>
                  <strong>{es ? h.es : h.en}</strong>
                  <span className={h.open ? styles.note : styles.notePaid}>
                    {h.open
                      ? es ? "Retenido hasta el Día 9" : "Held until Day 9"
                      : es ? "Liberado a creadores" : "Released to creators"}
                  </span>
                </span>
                <strong>{usd(h.amount)}</strong>
              </li>
            ))}
          </ul>
          <p className={styles.demoNote}>
            {es ? "Pagos y cobros de ejemplo." : "Sample payouts and charges."}
          </p>
        </section>
      </div>
    </div>
  );
}
