"use client";

import { useSyncExternalStore } from "react";
import Link from "next/link";
import {
  ArrowLeft,
  ArrowRight,
  ArrowUpRight,
  CheckCircle2,
  Mail,
  Plus,
  ShieldCheck,
} from "lucide-react";
import { WEEKLY_CYCLE, type CreatorTier } from "@/lib/domain";
import { useLocale } from "@/lib/i18n";
import {
  DEFAULT_WORKSPACE_PROFILE,
  readWorkspaceProfile,
  subscribeWorkspaceProfile,
} from "@/lib/workspace-preview";
import { Badge, ButtonAccentIcon, OnsetButtonLink } from "@/components/ui";
import { PlatformMark, type SocialPlatform } from "@/components/ui/PlatformIcons";
import { PayoutChip, TierBadge } from "@/components/UiBadges";
import styles from "./portal.module.css";

const BUILTIN_CAMPAIGNS: Record<
  string,
  {
    title: string;
    format: string;
    tier: CreatorTier;
    status: string;
    weeklyUsd: number;
    views: string;
    deliverables: string;
    platforms: SocialPlatform[];
  }
> = {
  "cmp-orbit-ugc": {
    title: "Orbit Notes · App Walkthrough UGC",
    format: "Classic UGC",
    tier: "silver",
    status: "Active",
    weeklyUsd: 274.8,
    views: "86.4K",
    deliverables: "3 / 4 approved",
    platforms: ["tiktok", "instagram"],
  },
  "cmp-orbit-canvas": {
    title: "Orbit Notes · Daily Study Canvas",
    format: "Canvas (30/mo)",
    tier: "gold",
    status: "Active",
    weeklyUsd: 580.0,
    views: "162.2K",
    deliverables: "14 / 30 posted",
    platforms: ["tiktok", "instagram", "youtube", "facebook"],
  },
  "cmp-spring-hooks": {
    title: "Back-to-Campus Hook Testing",
    format: "Classic UGC",
    tier: "bronze",
    status: "In review",
    weeklyUsd: 160.3,
    views: "19.8K",
    deliverables: "Waiting for V1",
    platforms: ["tiktok", "instagram"],
  },
};

const ASSIGNED_CREATORS = [
  {
    name: "Daniela R.",
    handle: "daniela-ugc",
    tier: "silver" as CreatorTier,
    clips: "2 / 2 approved",
    views: "68.4K",
    stage: "pending_release" as const,
    stageLabel: "Releases Day 9",
  },
  {
    name: "Mariana G.",
    handle: "mariana-fit",
    tier: "gold" as CreatorTier,
    clips: "14 / 30 live",
    views: "93.8K",
    stage: "paid" as const,
    stageLabel: "Paid",
  },
  {
    name: "Sofía M.",
    handle: "sofia-apps",
    tier: "bronze" as CreatorTier,
    clips: "Revision V1 in check",
    views: "19.8K",
    stage: "scheduled" as const,
    stageLabel: "Reserved Day 1",
  },
];

export function BrandCampaignDetailView({
  campaignId,
}: {
  campaignId: string;
}) {
  const [locale] = useLocale();
  const es = locale === "es";

  const profile = useSyncExternalStore(
    subscribeWorkspaceProfile,
    readWorkspaceProfile,
    () => DEFAULT_WORKSPACE_PROFILE,
  );

  const customMatch = profile.createdCampaigns.find((c) => c.id === campaignId);
  const builtin = BUILTIN_CAMPAIGNS[campaignId];

  const campaign = customMatch
    ? {
        title: customMatch.title,
        format: customMatch.format,
        tier: customMatch.tier,
        status: customMatch.status,
        weeklyUsd: customMatch.weeklyUsd,
        views: "Syncing live",
        deliverables: customMatch.deliverables,
        platforms: ["tiktok", "instagram"] as SocialPlatform[],
      }
    : (builtin ?? BUILTIN_CAMPAIGNS["cmp-orbit-ugc"]);

  return (
    <div className={styles.stack}>
      <div>
        <Link
          href="/app/brand/campaigns"
          className="inline-flex items-center gap-1.5 text-sm font-semibold text-ink-muted hover:text-action mb-3"
        >
          <ArrowLeft size={15} />
          <span>{es ? "Volver a campañas" : "Back to campaigns"}</span>
        </Link>

        <header className={styles.pageHeader}>
          <div>
            <div className="flex items-center gap-2 flex-wrap mb-1.5">
              <TierBadge tier={campaign.tier} />
              <Badge tone="success">{campaign.status}</Badge>
              <Badge tone="neutral">{campaign.format}</Badge>
            </div>
            <h1 className={styles.pageTitle}>{campaign.title}</h1>
            <div className="flex items-center gap-2 mt-2">
              {campaign.platforms.map((plat) => (
                <PlatformMark key={plat} platform={plat} size={20} />
              ))}
              <span className="text-xs text-ink-muted">
                {es
                  ? "Sincronización automática de vistas cada 6h"
                  : "Automatic 6-hour verified view sync"}
              </span>
            </div>
          </div>

          <div className={styles.headerActions}>
            <OnsetButtonLink
              href="/app/brand/reviews"
              variant="primary"
              size="md"
            >
              <span>{es ? "Revisar entregas" : "Open Review Inbox"}</span>
              <ButtonAccentIcon>
                <ArrowRight size={15} />
              </ButtonAccentIcon>
            </OnsetButtonLink>
          </div>
        </header>
      </div>

      <section className={styles.kpiGrid} aria-label="Campaign metrics">
        <article className={styles.kpiCard}>
          <span className={styles.kpiLabel}>
            {es ? "Vistas verificadas" : "Verified views"}
          </span>
          <strong className={styles.kpiValue}>{campaign.views}</strong>
          <span className={styles.kpiHint}>
            {es ? "Sin capturas manuales" : "Synced automatically"}
          </span>
        </article>
        <article className={styles.kpiCard}>
          <span className={styles.kpiLabel}>
            {es ? "Entregables" : "Deliverables"}
          </span>
          <strong className={styles.kpiValue}>{campaign.deliverables}</strong>
          <span className={styles.kpiHint}>
            {es ? "Verificados con IA" : "AI brief checked"}
          </span>
        </article>
        <article className={styles.kpiCard}>
          <span className={styles.kpiLabel}>
            {es ? "Creadores activos" : "Active creators"}
          </span>
          <strong className={styles.kpiValue}>3</strong>
          <span className={styles.kpiHint}>
            {es ? "98% cumplimiento a tiempo" : "98% avg on-time"}
          </span>
        </article>
        <article className={styles.kpiCard}>
          <span className={styles.kpiLabel}>
            {es ? "Presupuesto semanal" : "Weekly budget"}
          </span>
          <strong className={styles.kpiValue}>
            ${campaign.weeklyUsd.toFixed(2)}
          </strong>
          <span className={styles.kpiHint}>
            {es ? "Ciclo protegido Día 9" : "Protected Day 9 release"}
          </span>
        </article>
      </section>

      <div className={styles.twoCol}>
        <section className={styles.card}>
          <div className={styles.cardHeader}>
            <div>
              <h2 className={styles.cardTitle}>
                {es ? "Creadores asignados y entregas" : "Assigned creators"}
              </h2>
              <p className={styles.cardSub}>
                {es
                  ? "Abre el Media Kit de cada creador o revisa sus cortes pendientes."
                  : "Inspect each creator's live Media Kit or review pending cuts."}
              </p>
            </div>
            <Link
              href="/app/brand/creators"
              className="text-sm font-semibold text-action hover:underline"
            >
              {es ? "+ Invitar más →" : "+ Invite more →"}
            </Link>
          </div>

          <div className={styles.tableWrap}>
            <table className={styles.table}>
              <thead>
                <tr>
                  <th>{es ? "Creador" : "Creator"}</th>
                  <th>{es ? "Avance" : "Progress"}</th>
                  <th>{es ? "Vistas" : "Views"}</th>
                  <th>{es ? "Pago" : "Payout"}</th>
                </tr>
              </thead>
              <tbody>
                {ASSIGNED_CREATORS.map((cr) => (
                  <tr key={cr.handle}>
                    <td>
                      <Link
                        href={`/creator/${cr.handle}`}
                        className="inline-flex items-center gap-1.5 font-semibold text-ink hover:text-action"
                      >
                        <span>{cr.name}</span>
                        <ArrowUpRight size={13} />
                      </Link>
                      <div className="mt-1">
                        <TierBadge tier={cr.tier} />
                      </div>
                    </td>
                    <td>{cr.clips}</td>
                    <td>
                      <strong>{cr.views}</strong>
                    </td>
                    <td>
                      <PayoutChip stage={cr.stage} label={cr.stageLabel} />
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </section>

        <aside className={styles.darkCard}>
          <div className={styles.cardHeader}>
            <span className="inline-flex items-center gap-2 text-sm font-semibold text-white">
              <ShieldCheck size={17} style={{ color: "var(--color-lime)" }} />
              <span>
                {es ? "Protección y reporte semanal" : "Protection & Digest"}
              </span>
            </span>
            <span className={styles.limeTag}>
              {es ? "Activo" : "Active"}
            </span>
          </div>

          <ol className={styles.cycleSteps}>
            {WEEKLY_CYCLE.map((step) => (
              <li key={step.day} className={styles.cycleStep}>
                <span className={styles.cycleDay}>{step.day}</span>
                <span>{step.label}</span>
              </li>
            ))}
          </ol>

          <div className="p-3.5 rounded-2xl bg-white/10 border border-white/15 grid gap-1.5 text-xs">
            <span className="inline-flex items-center gap-1.5 font-semibold text-white">
              <Mail size={14} style={{ color: "var(--color-lime)" }} />
              <span>
                {es ? "Weekly Campaign Digest" : "Weekly Campaign Digest"}
              </span>
            </span>
            <span className="text-white/75">
              {es
                ? "Se envía cada lunes 9:00 AM con KPIs, ranking de creadores y alertas IA."
                : "Sent every Monday 9:00 AM with KPIs, creator leaderboard, and AI callouts."}
            </span>
            <span className="inline-flex items-center gap-1 text-[#ddf76c] font-semibold mt-0.5">
              <CheckCircle2 size={13} />
              <span>{es ? "Revisión IA activada" : "AI brief checks ON"}</span>
            </span>
          </div>

          <OnsetButtonLink
            href="/app/brand/campaigns/new"
            variant="secondary"
            size="md"
          >
            <Plus size={15} />
            <span>
              {es ? "Lanzar otra campaña" : "Launch another campaign"}
            </span>
          </OnsetButtonLink>
        </aside>
      </div>
    </div>
  );
}
