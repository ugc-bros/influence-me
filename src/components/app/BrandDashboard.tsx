"use client";

import { useState, useSyncExternalStore } from "react";
import Image from "next/image";
import Link from "next/link";
import {
  ArrowRight,
  ArrowUpRight,
  Check,
  CheckCircle2,
  Clapperboard,
  Clock3,
  DollarSign,
  Plus,
  ShieldCheck,
  Sparkles,
  TrendingUp,
  Users,
} from "lucide-react";
import { toast } from "sonner";
import { useLocale } from "@/lib/i18n";
import {
  DEFAULT_WORKSPACE_PROFILE,
  readWorkspaceProfile,
  subscribeWorkspaceProfile,
  type CreatorSocialId,
} from "@/lib/workspace-preview";
import { AnimatedNumber, SegmentedControl } from "@/components/ui";
import { PlatformMark } from "@/components/ui/PlatformIcons";
import styles from "./BrandDashboard.module.css";

type DashRange = "7d" | "30d" | "90d";

interface PendingSubmission {
  id: string;
  creator: string;
  handle: string;
  campaignEn: string;
  campaignEs: string;
  version: string;
  score: string;
  ready: boolean;
  thumb: string;
  payoutUsd: number;
}

interface ActiveCampaignRow {
  id: string;
  title: string;
  format: string;
  done: number;
  total: number;
  views: string;
  weeklyUsd: number;
  platforms: CreatorSocialId[];
}

const RANGE_STATS: Record<
  DashRange,
  {
    viewsK: number;
    viewsDelta: string;
    clips: number;
    onTimePct: number;
    creators: number;
    spendUsd: number;
  }
> = {
  "7d": {
    viewsK: 48.6,
    viewsDelta: "+22%",
    clips: 5,
    onTimePct: 98,
    creators: 4,
    spendUsd: 420,
  },
  "30d": {
    viewsK: 184.2,
    viewsDelta: "+28%",
    clips: 17,
    onTimePct: 96,
    creators: 4,
    spendUsd: 1180,
  },
  "90d": {
    viewsK: 512.8,
    viewsDelta: "+41%",
    clips: 46,
    onTimePct: 97,
    creators: 6,
    spendUsd: 3420,
  },
};

const INITIAL_SUBMISSIONS: PendingSubmission[] = [
  {
    id: "rev-1",
    creator: "Daniela R.",
    handle: "@daniela-ugc",
    campaignEn: "App Walkthrough · 3 Hook Variants",
    campaignEs: "Demo de app · 3 variantes de hook",
    version: "Revision V2",
    score: "5/5 AI ready",
    ready: true,
    thumb: "/demo/orbit-v2.jpg",
    payoutUsd: 240,
  },
  {
    id: "rev-2",
    creator: "Sofía M.",
    handle: "@sofia-apps",
    campaignEn: "Back-to-Campus Hook Testing",
    campaignEs: "Hooks regreso a clases",
    version: "Draft V1",
    score: "3/5 checks",
    ready: false,
    thumb: "/creators/reel-fitness.jpg",
    payoutUsd: 160,
  },
];

const ACTIVE_CAMPAIGNS: ActiveCampaignRow[] = [
  {
    id: "cmp-orbit-ugc",
    title: "App Walkthrough · 3 Hooks",
    format: "Classic UGC",
    done: 3,
    total: 4,
    views: "82.4K",
    weeklyUsd: 240,
    platforms: ["tiktok", "instagram", "facebook"],
  },
  {
    id: "cmp-orbit-canvas",
    title: "Daily Study Canvas · 30/mo",
    format: "Canvas Retainer",
    done: 14,
    total: 30,
    views: "101.8K",
    weeklyUsd: 580,
    platforms: ["tiktok", "instagram", "youtube"],
  },
  {
    id: "cmp-spring-hooks",
    title: "Back-to-Campus Hook Testing",
    format: "Classic UGC",
    done: 1,
    total: 4,
    views: "14.2K",
    weeklyUsd: 160,
    platforms: ["tiktok", "instagram"],
  },
];

function useWorkspaceProfile() {
  return useSyncExternalStore(
    subscribeWorkspaceProfile,
    readWorkspaceProfile,
    () => DEFAULT_WORKSPACE_PROFILE,
  );
}

export function BrandDashboard() {
  const profile = useWorkspaceProfile();
  const [locale] = useLocale();
  const es = locale === "es";

  const [range, setRange] = useState<DashRange>("30d");
  const [approvedIds, setApprovedIds] = useState<string[]>([]);

  const stats = RANGE_STATS[range];
  const pendingCount = INITIAL_SUBMISSIONS.filter(
    (s) => !approvedIds.includes(s.id),
  ).length;

  function handleQuickApprove(sub: PendingSubmission) {
    if (approvedIds.includes(sub.id)) return;
    setApprovedIds((prev) => [...prev, sub.id]);
    toast.success(
      es
        ? `Aprobado: ${sub.creator} (${sub.version}) · Pago programado Día 9`
        : `Approved ${sub.creator} (${sub.version}) · Day 9 payout scheduled`,
    );
  }

  return (
    <div className={styles.page}>
      {/* Clean Studio Header */}
      <header className={styles.header}>
        <div className={styles.headerText}>
          <div className={styles.titleLine}>
            <h1>
              {es
                ? `Hola, ${profile.brandName}`
                : `Welcome back, ${profile.brandName}`}
            </h1>
            <span className={styles.protectedPill}>
              <ShieldCheck size={12} aria-hidden="true" />
              <span>
                {es ? "Pagos protegidos · Día 9" : "Protected payouts · Day 9"}
              </span>
            </span>
          </div>
          <p className={styles.headerSub}>
            <span>
              {ACTIVE_CAMPAIGNS.length + profile.createdCampaigns.length}{" "}
              {es ? "campañas activas" : "active campaigns"}
            </span>
            <span className={styles.metaDot} aria-hidden="true">
              ·
            </span>
            <span>
              {pendingCount}{" "}
              {es ? "videos por revisar" : "videos waiting for review"}
            </span>
          </p>
        </div>

        <div className={styles.headerActions}>
          <SegmentedControl
            label={es ? "Período" : "Time range"}
            variant="studio"
            size="sm"
            value={range}
            onChange={setRange}
            options={[
              { value: "7d" as const, label: es ? "7 d" : "7d" },
              { value: "30d" as const, label: es ? "30 d" : "30d" },
              { value: "90d" as const, label: es ? "90 d" : "90d" },
            ]}
          />

          <Link href="/app/brand/creators" className={styles.ghostBtn}>
            <span>{es ? "Creadores" : "Creators"}</span>
            <ArrowUpRight size={15} />
          </Link>

          <Link href="/app/brand/campaigns/new" className={styles.primaryBtn}>
            <Plus size={16} strokeWidth={2.4} className={styles.limeAccent} />
            <span>{es ? "Nueva campaña" : "New campaign"}</span>
          </Link>
        </div>
      </header>

      {/* 4 Tinted Horizontal KPI Cards with Animated Numbers */}
      <section className={styles.kpiGrid} aria-label="Brand metrics">
        <article className={`${styles.kpiCard} ${styles.kpiBlue}`}>
          <span className={`${styles.kpiIcon} ${styles.iconBlue}`}>
            <TrendingUp size={17} />
          </span>
          <div className={styles.kpiBody}>
            <div className={styles.kpiTop}>
              <span className={styles.kpiLabel}>
                {es ? "Vistas verificadas" : "Verified views"}
              </span>
              <span className={styles.greenPill}>{stats.viewsDelta}</span>
            </div>
            <div className={styles.kpiValRow}>
              <strong>
                <AnimatedNumber
                  value={stats.viewsK}
                  format={(n) => `${n.toFixed(1)}K`}
                />
              </strong>
            </div>
            <span className={styles.kpiSub}>
              {es ? "Sincronizado en 4 redes" : "Synced across 4 networks"}
            </span>
          </div>
        </article>

        <article className={`${styles.kpiCard} ${styles.kpiIndigo}`}>
          <span className={`${styles.kpiIcon} ${styles.iconIndigo}`}>
            <Clapperboard size={17} />
          </span>
          <div className={styles.kpiBody}>
            <div className={styles.kpiTop}>
              <span className={styles.kpiLabel}>
                {es ? "Videos aprobados" : "Videos approved"}
              </span>
              <span className={styles.bluePill}>
                {stats.onTimePct}% {es ? "a tiempo" : "on-time"}
              </span>
            </div>
            <div className={styles.kpiValRow}>
              <strong>
                <AnimatedNumber
                  value={stats.clips + approvedIds.length}
                  format={(n) => `${Math.round(n)}`}
                />
              </strong>
              <span className={styles.kpiUnit}>
                {es ? "clips" : "clips"}
              </span>
            </div>
            <span className={styles.kpiSub}>
              {pendingCount} {es ? "esperando tu clic" : "waiting for review"}
            </span>
          </div>
        </article>

        <article className={`${styles.kpiCard} ${styles.kpiSky}`}>
          <span className={`${styles.kpiIcon} ${styles.iconSky}`}>
            <Users size={17} />
          </span>
          <div className={styles.kpiBody}>
            <div className={styles.kpiTop}>
              <span className={styles.kpiLabel}>
                {es ? "Creadores activos" : "Active creators"}
              </span>
              <span className={styles.bluePill}>
                {es ? "Verificados" : "Vetted"}
              </span>
            </div>
            <div className={styles.kpiValRow}>
              <strong>
                <AnimatedNumber
                  value={Math.max(stats.creators, profile.invitedCreators.length)}
                  format={(n) => `${Math.round(n)}`}
                />
              </strong>
              <span className={styles.kpiUnit}>
                {es ? "perfiles" : "creators"}
              </span>
            </div>
            <span className={styles.kpiSub}>
              TikTok · IG · YT · FB
            </span>
          </div>
        </article>

        <article className={`${styles.kpiCard} ${styles.kpiGreen}`}>
          <span className={`${styles.kpiIcon} ${styles.iconGreen}`}>
            <DollarSign size={17} />
          </span>
          <div className={styles.kpiBody}>
            <div className={styles.kpiTop}>
              <span className={styles.kpiLabel}>
                {es ? "Presupuesto protegido" : "Protected spend"}
              </span>
              <span className={styles.greenPill}>
                {es ? "Día 9" : "Day 9"}
              </span>
            </div>
            <div className={styles.kpiValRow}>
              <strong>
                <AnimatedNumber
                  value={stats.spendUsd}
                  format={(n) => `$${Math.round(n).toLocaleString("en-US")}`}
                />
              </strong>
              <span className={styles.kpiUnit}>USD</span>
            </div>
            <span className={styles.kpiSub}>
              {es
                ? "Solo se libera al aprobar"
                : "Released only after approval"}
            </span>
          </div>
        </article>
      </section>

      {/* Main 2-Column Workspace */}
      <div className={styles.mainGrid}>
        {/* Left Column: Reviews Queue + Active Campaigns */}
        <div className={styles.leftCol}>
          {/* Pending Video Reviews Card */}
          <section className={styles.card} aria-label="Pending reviews">
            <div className={styles.cardHead}>
              <div>
                <span className={styles.overline}>
                  {es ? "Acción rápida" : "Needs your review"}
                </span>
                <h2>
                  {es ? "Videos listos para aprobar" : "Submissions awaiting review"}
                </h2>
              </div>
              <Link href="/app/brand/reviews" className={styles.textLink}>
                <span>{es ? "Ver revisiones" : "Open reviews"}</span>
                <ArrowRight size={14} />
              </Link>
            </div>

            <div className={styles.reviewList}>
              {INITIAL_SUBMISSIONS.map((sub) => {
                const isApproved = approvedIds.includes(sub.id);
                return (
                  <div key={sub.id} className={styles.reviewRow}>
                    <Image
                      src={sub.thumb}
                      alt={sub.creator}
                      width={46}
                      height={58}
                      className={styles.reviewThumb}
                    />
                    <div className={styles.reviewCopy}>
                      <div className={styles.reviewTitleRow}>
                        <strong>
                          {sub.creator} · {sub.version}
                        </strong>
                        <span
                          className={[
                            styles.scoreChip,
                            isApproved || sub.ready
                              ? styles.scoreChipPass
                              : styles.scoreChipWarn,
                          ].join(" ")}
                        >
                          {isApproved
                            ? es
                              ? "Aprobado"
                              : "Approved"
                            : sub.score}
                        </span>
                      </div>
                      <span className={styles.reviewSub}>
                        {es ? sub.campaignEs : sub.campaignEn} · ${sub.payoutUsd}
                      </span>
                    </div>

                    <div className={styles.reviewActions}>
                      {isApproved ? (
                        <span className={styles.doneBadge}>
                          <CheckCircle2 size={14} />
                          <span>{es ? "Listo" : "Done"}</span>
                        </span>
                      ) : sub.ready ? (
                        <button
                          type="button"
                          onClick={() => handleQuickApprove(sub)}
                          className={styles.approveBtn}
                        >
                          <Check size={13} strokeWidth={2.8} />
                          <span>{es ? "Aprobar" : "Approve"}</span>
                        </button>
                      ) : (
                        <Link
                          href="/app/brand/reviews"
                          className={styles.inspectBtn}
                        >
                          <span>{es ? "Revisar" : "Inspect"}</span>
                          <ArrowRight size={13} />
                        </Link>
                      )}
                    </div>
                  </div>
                );
              })}
            </div>
          </section>

          {/* Active Campaigns Progress Card */}
          <section className={styles.card} aria-label="Active campaigns">
            <div className={styles.cardHead}>
              <div>
                <span className={styles.overline}>
                  {es ? "En ejecución" : "Running now"}
                </span>
                <h2>{es ? "Campañas activas" : "Active campaigns"}</h2>
              </div>
              <Link href="/app/brand/campaigns" className={styles.textLink}>
                <span>{es ? "Todas las campañas" : "All campaigns"}</span>
                <ArrowRight size={14} />
              </Link>
            </div>

            <div className={styles.campaignList}>
              {ACTIVE_CAMPAIGNS.map((cmp) => {
                const pct = Math.round((cmp.done / cmp.total) * 100);
                return (
                  <Link
                    key={cmp.id}
                    href={`/app/brand/campaigns/${cmp.id}`}
                    className={styles.campaignRow}
                  >
                    <div className={styles.campaignTop}>
                      <div>
                        <strong>{cmp.title}</strong>
                        <span className={styles.campaignMeta}>
                          {cmp.format} · {cmp.views}{" "}
                          {es ? "vistas" : "views"} · ${cmp.weeklyUsd}/wk
                        </span>
                      </div>
                      <div className={styles.campaignRight}>
                        <div className={styles.platformRow}>
                          {cmp.platforms.map((p) => (
                            <PlatformMark key={p} platform={p} size={14} />
                          ))}
                        </div>
                        <span className={styles.progressCount}>
                          {cmp.done}/{cmp.total}
                        </span>
                      </div>
                    </div>
                    <div className={styles.progTrack} aria-hidden="true">
                      <div
                        className={styles.progFill}
                        style={{ width: `${pct}%` }}
                      />
                    </div>
                  </Link>
                );
              })}
            </div>
          </section>
        </div>

        {/* Right Rail: Light Protected Payout Cycle + Quick Links */}
        <aside className={styles.railCol}>
          <section className={styles.cycleCard}>
            <div className={styles.cycleHead}>
              <span className={styles.cycleIcon}>
                <ShieldCheck size={17} />
              </span>
              <span className={styles.greenPill}>
                {es ? "Ciclo activo" : "Protected cycle"}
              </span>
            </div>

            <span className={styles.overline}>
              {es ? "Próxima liberación Día 9" : "Next Day 9 release"}
            </span>
            <strong className={styles.cycleBig}>$240.00 USD</strong>
            <p className={styles.cycleSub}>
              {es
                ? "Daniela R. · Se libera automáticamente el 29 dic tras tu aprobación."
                : "Daniela R. · Releases automatically on Dec 29 after your approval."}
            </p>

            <div className={styles.miniProgress}>
              <div className={styles.progTrack}>
                <div className={styles.progFillGreen} style={{ width: "68%" }} />
              </div>
              <div className={styles.cycleDates}>
                <span>
                  <Clock3 size={11} /> {es ? "Día 5 de 9" : "Day 5 of 9"}
                </span>
                <span>{es ? "29 dic" : "Dec 29"}</span>
              </div>
            </div>

            <Link href="/app/brand/payouts" className={styles.railActionBtn}>
              <span>{es ? "Ver pagos de campaña" : "Open payout ledger"}</span>
              <ArrowRight size={14} />
            </Link>
          </section>

          <section className={styles.card}>
            <span className={styles.overline}>
              {es ? "Atajos rápidos" : "Quick actions"}
            </span>
            <div className={styles.quickList}>
              <Link href="/app/brand/campaigns/new" className={styles.quickRow}>
                <span className={`${styles.quickIcon} ${styles.iconBlue}`}>
                  <Sparkles size={15} />
                </span>
                <div>
                  <strong>{es ? "Crear brief con IA" : "Draft brief with AI"}</strong>
                  <span>
                    {es ? "Listo en 2 minutos" : "Ready to launch in 2 min"}
                  </span>
                </div>
                <ArrowRight size={14} className={styles.rowArrow} />
              </Link>

              <Link href="/app/brand/creators" className={styles.quickRow}>
                <span className={`${styles.quickIcon} ${styles.iconIndigo}`}>
                  <Users size={15} />
                </span>
                <div>
                  <strong>
                    {es ? "Invitar creadores" : "Invite vetted creators"}
                  </strong>
                  <span>
                    {es ? "Filtra por nicho y tarifa" : "Filter by niche & rate"}
                  </span>
                </div>
                <ArrowRight size={14} className={styles.rowArrow} />
              </Link>
            </div>
          </section>
        </aside>
      </div>
    </div>
  );
}
