"use client";

import { useState, useSyncExternalStore } from "react";
import Image from "next/image";
import Link from "next/link";
import { ArrowRight, FileText, Plus, RotateCcw, Sparkles } from "lucide-react";
import {
  ACCEPTED_INVITES,
  DAY1,
  DAY9,
  DEMO_CAMPAIGNS,
  campaignProgress,
  formatViews,
  resultsFor,
  reviewQueue,
  tx,
  weekCharge,
  weeklyCost,
  type BrandDemoState,
} from "@/lib/brand-demo";
import type { CampaignSummary } from "@/lib/campaigns";
import type { CreatorTier } from "@/lib/domain";
import { useLocale } from "@/lib/i18n";
import { creatorOf, dayDate, fmtDay, useBrandDemo, useToday } from "@/lib/use-brand-demo";
import { useSavedCampaigns } from "@/lib/use-saved-campaigns";
import {
  DEFAULT_WORKSPACE_PROFILE,
  readWorkspaceProfile,
  subscribeWorkspaceProfile,
} from "@/lib/workspace-preview";
import { SegmentedControl } from "@/components/ui";
import { PlatformMark, type SocialPlatform } from "@/components/ui/PlatformIcons";
import { TierBadge } from "@/components/UiBadges";
import { useAccount } from "@/lib/use-account";
import { PageHeader } from "./brand/bits";
import { MarketCampaigns } from "./brand/MarketCampaigns";
import hub from "./brand/hub.module.css";
import styles from "./BrandCampaigns.module.css";

type Filter = "all" | "running" | "review" | "saved";

interface Crew {
  name: string;
  photo: string | null;
  tint: string;
}

interface RunningCampaign {
  id: string;
  title: string;
  format: string;
  tier: CreatorTier;
  needsReview: boolean;
  done: number;
  total: number;
  progress: string;
  views: number;
  weeklyUsd: number;
  platforms: SocialPlatform[];
  thumb: string;
  crew: Crew[];
  next: { label: string; href: string; warn?: boolean };
}

// The three sample campaigns, built from the same data as every other screen.
function sampleCampaigns(state: BrandDemoState, es: boolean, payDay: string): RunningCampaign[] {
  const queue = reviewQueue(state);
  return DEMO_CAMPAIGNS.map((c) => {
    const progress = campaignProgress(c, state);
    const waiting = queue.find((d) => d.campaignId === c.id);
    const invite = ACCEPTED_INVITES.find((i) => i.campaignId === c.id && !state.briefsSent.includes(i.creator));
    const failing = waiting?.review?.checks.some((check) => !check.passed);
    const who = waiting ? creatorOf(waiting.creator)?.name ?? "" : "";
    const next = waiting
      ? {
          label: failing
            ? es ? `A la V${waiting.version} de ${who} le faltan requisitos` : `${who}'s V${waiting.version} is missing requirements`
            : es ? `La V${waiting.version} de ${who} está lista para aprobar` : `${who}'s V${waiting.version} is ready to approve`,
          href: `/app/brand/reviews#${waiting.id}`,
          warn: failing,
        }
      : invite
        ? {
            label: es ? `${creatorOf(invite.creator)?.name} aceptó: envía el brief` : `${creatorOf(invite.creator)?.name} accepted: send the brief`,
            href: `/app/brand/campaigns/${c.id}#creators`,
          }
        : {
            label: es ? `El pago se libera el ${payDay}` : `Payout releases ${payDay}`,
            href: "/app/brand/payouts",
          };
    return {
      id: c.id,
      title: tx(c.title, es),
      format: c.format === "canvas" ? (es ? "Canvas · 30 posts al mes" : "Canvas · 30 posts a month") : "Classic UGC",
      tier: c.tier,
      needsReview: !!waiting,
      done: progress.done,
      total: progress.total,
      progress:
        c.format === "canvas"
          ? es ? `${progress.done} de ${progress.total} posts publicados` : `${progress.done} of ${progress.total} posts live`
          : es ? `${progress.done} de ${progress.total} videos aprobados` : `${progress.done} of ${progress.total} videos approved`,
      views: resultsFor(c.id).views,
      weeklyUsd: weeklyCost(c.weeklyPayUsd).total,
      platforms: c.platforms,
      thumb: c.thumb,
      crew: c.creators.flatMap((h) => {
        const creator = creatorOf(h);
        return creator ? [{ name: creator.name, photo: creator.photo, tint: creator.tint }] : [];
      }),
      next,
    };
  });
}

const ICON_PLATFORMS: string[] = ["tiktok", "instagram", "youtube", "facebook"];

// Whole dollars stay whole ($1,015); cents always show two digits ($274.80).
const money = (usd: number) => {
  const digits = Number.isInteger(usd) ? 0 : 2;
  return `$${usd.toLocaleString("en-US", { minimumFractionDigits: digits, maximumFractionDigits: digits })}`;
};

function initials(name: string) {
  const parts = name.replace(".", "").trim().split(/\s+/);
  return ((parts[0]?.[0] ?? "") + (parts[1]?.[0] ?? "")).toUpperCase();
}

function CrewStack({ crew }: { crew: Crew[] }) {
  return (
    <span className={styles.crew}>
      {crew.map((c) =>
        c.photo ? (
          <Image
            key={c.name}
            src={c.photo}
            alt={c.name}
            title={c.name}
            width={26}
            height={26}
            className={styles.crewFace}
          />
        ) : (
          <span
            key={c.name}
            role="img"
            aria-label={c.name}
            title={c.name}
            className={`${styles.crewFace} ${styles.crewMono}`}
            style={{ background: c.tint }}
          >
            {initials(c.name)}
          </span>
        ),
      )}
    </span>
  );
}

function useWorkspaceProfile() {
  return useSyncExternalStore(
    subscribeWorkspaceProfile,
    readWorkspaceProfile,
    () => DEFAULT_WORKSPACE_PROFILE,
  );
}

export function BrandCampaigns() {
  const [locale] = useLocale();
  const es = locale === "es";
  const profile = useWorkspaceProfile();
  const state = useBrandDemo();
  const today = useToday();
  const { state: saved, retry } = useSavedCampaigns();
  const account = useAccount();
  const [filter, setFilter] = useState<Filter>("all");
  const payDay = fmtDay(dayDate(today, DAY9), es);
  // The sample campaigns and their numbers are only for the demo.
  const demo = account.kind === "demo" || account.kind === "signed-out";

  // Campaigns launched before briefs were saved live only in the preview profile.
  const running: RunningCampaign[] = !demo ? [] : [
    ...profile.createdCampaigns.map((c) => ({
      id: c.id,
      title: c.title,
      format: c.format,
      tier: c.tier,
      needsReview: false,
      done: 0,
      total: 1,
      progress: es ? "Lanzando ahora" : "Launching now",
      views: 0,
      weeklyUsd: c.weeklyUsd,
      platforms: (c.platforms ?? [])
        .map((p) => p.toLowerCase())
        .filter((p): p is SocialPlatform => ICON_PLATFORMS.includes(p)),
      thumb: "/demo/orbit-v1.jpg",
      crew: [],
      next: {
        label: es ? "Invita creadores para empezar" : "Invite creators to start",
        href: "/app/brand/creators",
      },
    })),
    ...sampleCampaigns(state, es, payDay),
  ];

  const savedList: CampaignSummary[] = saved.status === "ready" ? saved.data : [];
  const counts = {
    all: running.length + savedList.length,
    running: running.length,
    review: running.filter((c) => c.needsReview).length,
    saved: savedList.length,
  };
  const results = resultsFor();
  const charge = weekCharge(DAY1);
  const waiting = reviewQueue(state).length;

  const showRunning = filter === "all" || filter === "running" || filter === "review";
  const visibleRunning = running.filter((c) => filter !== "review" || c.needsReview);
  const showSaved = filter === "all" || filter === "saved";
  const date = new Intl.DateTimeFormat(es ? "es-MX" : "en-US", { dateStyle: "medium" });

  return (
    <div className={hub.page}>
      <PageHeader
        title={es ? "Campañas" : "Campaigns"}
        meta={[
          ...(demo ? [es ? `${counts.running} en curso` : `${counts.running} running`] : []),
          es ? `${counts.saved} briefs guardados` : `${counts.saved} saved briefs`,
        ]}
        actions={
          <Link href="/app/brand/campaigns/new" className={hub.primaryBtn}>
            <Plus size={16} strokeWidth={2.4} className={hub.limeAccent} />
            <span>
              {account.kind === "signed-in"
                ? es ? "Nuevo brief" : "New brief"
                : es ? "Nueva campaña" : "New campaign"}
            </span>
          </Link>
        }
      />

      {account.kind === "signed-in" && <MarketCampaigns key={account.id} account={account} />}

      {demo && <section className={styles.kpis} aria-label={es ? "Resumen de campañas" : "Campaign summary"}>
        <div className={styles.kpi}>
          <span>{es ? "Campañas en curso" : "Running campaigns"}</span>
          <strong>{counts.running}</strong>
          <small>
            {running.reduce((n, c) => n + c.crew.length, 0)} {es ? "creadores contratados" : "creators hired"}
          </small>
        </div>
        <Link href="/app/brand/reviews" className={styles.kpi}>
          <span>{es ? "Esperan tu revisión" : "Waiting for your review"}</span>
          <strong>{waiting}</strong>
          <small>{es ? "La IA ya revisó cada uno" : "AI checked each one first"}</small>
        </Link>
        <Link href="/app/brand/results" className={styles.kpi}>
          <span>{es ? "Vistas verificadas · 28 días" : "Verified views · 28 days"}</span>
          <strong>{formatViews(results.views)}</strong>
          <small>
            {results.delta !== null && `${results.delta >= 0 ? "+" : "−"}${Math.abs(results.delta)}% `}
            {es ? "contra los 28 días anteriores" : "vs the previous 28 days"}
          </small>
        </Link>
        <Link href="/app/brand/payouts" className={styles.kpi}>
          <span>{es ? "Esta semana" : "This week"}</span>
          <strong>{money(charge.total)}</strong>
          <small>{es ? `Protegido hasta el ${payDay}` : `Protected until ${payDay}`}</small>
        </Link>
      </section>}

      {demo && <div className={styles.toolbar}>
        <SegmentedControl
          label={es ? "Filtrar campañas" : "Filter campaigns"}
          variant="studio"
          size="sm"
          value={filter}
          onChange={setFilter}
          options={[
            { value: "all" as const, label: `${es ? "Todas" : "All"} ${counts.all}` },
            { value: "running" as const, label: `${es ? "En curso" : "Running"} ${counts.running}` },
            { value: "review" as const, label: `${es ? "Por revisar" : "To review"} ${counts.review}` },
            { value: "saved" as const, label: `${es ? "Briefs guardados" : "Saved briefs"} ${counts.saved}` },
          ]}
        />
        <span className={styles.sampleNote}>
          {es ? "Campañas en curso de ejemplo" : "Running campaigns are sample data"}
        </span>
      </div>}

      <div className={styles.grid}>
        {showRunning &&
          visibleRunning.map((c) => {
            const pct = Math.round((c.done / Math.max(1, c.total)) * 100);
            return (
              <article key={c.id} className={styles.card}>
                <Link href={`/app/brand/campaigns/${c.id}`} className={styles.cardLink}>
                  <span className={styles.thumb}>
                    <Image src={c.thumb} alt="" fill sizes="88px" className={styles.thumbImg} />
                  </span>
                  <span className={styles.body}>
                    <span className={styles.chips}>
                      <span className={c.needsReview ? styles.stageReview : styles.stageLive}>
                        {c.needsReview
                          ? es ? "Por revisar" : "To review"
                          : es ? "En curso" : "Running"}
                      </span>
                      <TierBadge tier={c.tier} />
                    </span>
                    <strong className={styles.title}>{c.title}</strong>
                    <span className={styles.meta}>
                      <span>{c.format}</span>
                      <span className={styles.platforms}>
                        {c.platforms.map((p) => (
                          <PlatformMark key={p} platform={p} size={14} />
                        ))}
                      </span>
                    </span>
                  </span>
                </Link>

                <div className={styles.progress}>
                  <div className={styles.progressHead}>
                    <span>{c.progress}</span>
                    <span className={styles.pct}>{pct}%</span>
                  </div>
                  <div className={styles.track} aria-hidden="true">
                    <div className={styles.fill} style={{ width: `${pct}%` }} />
                  </div>
                </div>

                <dl className={styles.stats}>
                  <div>
                    <dt>{es ? "Vistas · 28 d" : "Views · 28 d"}</dt>
                    <dd>{c.views ? formatViews(c.views) : "0"}</dd>
                  </div>
                  <div>
                    <dt>{es ? "Semanal" : "Weekly"}</dt>
                    <dd>{money(c.weeklyUsd)}</dd>
                  </div>
                  <div>
                    <dt>{es ? "Creadores" : "Creators"}</dt>
                    <dd>{c.crew.length ? <CrewStack crew={c.crew} /> : "0"}</dd>
                  </div>
                </dl>

                <Link href={c.next.href} className={c.next.warn ? styles.nextWarn : styles.next}>
                  <span>{c.next.label}</span>
                  <ArrowRight size={14} aria-hidden="true" />
                </Link>
              </article>
            );
          })}

        {showSaved &&
          saved.status === "ready" &&
          savedList.map((c) => (
            <article key={c.id} className={`${styles.card} ${styles.savedCard}`}>
              <Link href={`/app/brand/campaigns/${c.id}`} className={styles.cardLink}>
                <span className={`${styles.thumb} ${styles.briefThumb}`} aria-hidden="true">
                  <FileText size={26} />
                </span>
                <span className={styles.body}>
                  <span className={styles.chips}>
                    <span className={styles.stageSaved}>{es ? "Brief guardado" : "Brief saved"}</span>
                    <TierBadge tier={c.tier} />
                  </span>
                  <strong className={styles.title}>{c.title}</strong>
                  <span className={styles.meta}>
                    <span>
                      {c.format === "canvas" ? "Canvas" : "Classic UGC"} ·{" "}
                      {es ? "guardado el" : "saved"} {date.format(new Date(c.created_at))}
                    </span>
                  </span>
                </span>
              </Link>
              <dl className={styles.stats}>
                <div>
                  <dt>{es ? "Pago semanal" : "Weekly payout"}</dt>
                  <dd>{money(c.weekly_payout_cents / 100)}</dd>
                </div>
                <div>
                  <dt>{es ? "Creadores" : "Creators"}</dt>
                  <dd>{es ? "Sin asignar" : "Not assigned"}</dd>
                </div>
              </dl>
              <Link href={`/app/brand/campaigns/${c.id}`} className={styles.next}>
                <span>{es ? "Abrir brief y asignar creador" : "Open brief & assign a creator"}</span>
                <ArrowRight size={14} aria-hidden="true" />
              </Link>
            </article>
          ))}

        {showSaved && saved.status === "ready" && savedList.length === 0 && (
          <article className={`${styles.card} ${styles.emptyCard}`}>
            <span className={`${styles.thumb} ${styles.briefThumb}`} aria-hidden="true">
              <Sparkles size={24} />
            </span>
            <strong className={styles.title}>{es ? "Aún no hay briefs guardados" : "No saved briefs yet"}</strong>
            <p className={styles.emptyText}>
              {es
                ? "Al crear una campaña, su brief se guarda aquí para asignarlo a creadores."
                : "When you create a campaign, its brief is saved here so you can assign creators."}
            </p>
            <Link href="/app/brand/campaigns/new" className={styles.next}>
              <span>{es ? "Crear campaña" : "Create a campaign"}</span>
              <ArrowRight size={14} aria-hidden="true" />
            </Link>
          </article>
        )}

        {showSaved && saved.status === "loading" && (
          <article className={`${styles.card} ${styles.emptyCard}`} aria-busy="true">
            <p className={styles.emptyText} role="status">
              {es ? "Cargando briefs guardados..." : "Loading saved briefs..."}
            </p>
          </article>
        )}

        {showSaved && saved.status === "signed-out" && (
          <article className={`${styles.card} ${styles.emptyCard}`}>
            <strong className={styles.title}>{es ? "Tus briefs guardados" : "Your saved briefs"}</strong>
            <p className={styles.emptyText}>
              {es ? "Inicia sesión para ver los briefs de tu marca." : "Sign in to see your brand's saved briefs."}
            </p>
            <Link href="/login" className={styles.next}>
              <span>{es ? "Iniciar sesión" : "Sign in"}</span>
              <ArrowRight size={14} aria-hidden="true" />
            </Link>
          </article>
        )}

        {showSaved && saved.status === "error" && (
          <article className={`${styles.card} ${styles.emptyCard}`}>
            <strong className={styles.title}>{es ? "No se pudieron leer tus briefs" : "Could not read your saved briefs"}</strong>
            <button type="button" className={styles.retry} onClick={retry}>
              <RotateCcw size={14} aria-hidden="true" />
              <span>{es ? "Reintentar" : "Try again"}</span>
            </button>
          </article>
        )}
      </div>
    </div>
  );
}
