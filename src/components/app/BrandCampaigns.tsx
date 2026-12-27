"use client";

import { useMemo, useState, useSyncExternalStore } from "react";
import Image from "next/image";
import Link from "next/link";
import {
  ArrowRight,
  Clapperboard,
  DollarSign,
  FileText,
  Megaphone,
  Plus,
  RotateCcw,
  Sparkles,
  TrendingUp,
} from "lucide-react";
import type { CampaignSummary } from "@/lib/campaigns";
import type { CreatorTier } from "@/lib/domain";
import { useLocale } from "@/lib/i18n";
import { useSavedCampaigns } from "@/lib/use-saved-campaigns";
import {
  DEFAULT_WORKSPACE_PROFILE,
  readWorkspaceProfile,
  subscribeWorkspaceProfile,
} from "@/lib/workspace-preview";
import { SegmentedControl } from "@/components/ui";
import { PlatformMark, type SocialPlatform } from "@/components/ui/PlatformIcons";
import { TierBadge } from "@/components/UiBadges";
import dash from "./BrandDashboard.module.css";
import styles from "./BrandCampaigns.module.css";

type Filter = "all" | "running" | "review" | "saved";
type Stage = "running" | "review";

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
  stage: Stage;
  done: number;
  total: number;
  progressEn: string;
  progressEs: string;
  viewsK: number;
  weeklyUsd: number;
  platforms: SocialPlatform[];
  thumb: string;
  crew: Crew[];
  next: { en: string; es: string; href: string; warn?: boolean };
}

const DANIELA: Crew = { name: "Daniela R.", photo: "/creators/avatars/daniela.jpg", tint: "#2948e8" };
const MARIANA: Crew = { name: "Mariana G.", photo: "/creators/avatars/mariana.jpg", tint: "#0e7a48" };
const SOFIA: Crew = { name: "Sofía M.", photo: null, tint: "#b45309" };

// Sample campaigns: the demo workspace has no live campaign data yet.
const SAMPLE_CAMPAIGNS: RunningCampaign[] = [
  {
    id: "cmp-orbit-ugc",
    title: "Orbit Notes · App Walkthrough UGC",
    format: "Classic UGC",
    tier: "silver",
    stage: "running",
    done: 3,
    total: 4,
    progressEn: "3 of 4 videos approved",
    progressEs: "3 de 4 videos aprobados",
    viewsK: 86.4,
    weeklyUsd: 274.8,
    platforms: ["tiktok", "instagram"],
    thumb: "/demo/orbit-v2.jpg",
    crew: [DANIELA, MARIANA, SOFIA],
    next: {
      en: "Revision V2 is ready to approve",
      es: "La revisión V2 está lista para aprobar",
      href: "/app/brand/reviews",
    },
  },
  {
    id: "cmp-orbit-canvas",
    title: "Orbit Notes · Daily Study Canvas",
    format: "Canvas · 30 posts/mo",
    tier: "gold",
    stage: "running",
    done: 14,
    total: 30,
    progressEn: "14 of 30 posts live",
    progressEs: "14 de 30 posts publicados",
    viewsK: 162.2,
    weeklyUsd: 580,
    platforms: ["tiktok", "instagram", "youtube", "facebook"],
    thumb: "/creators/reel-productivity.jpg",
    crew: [MARIANA],
    next: {
      en: "Next payout releases on Day 9",
      es: "El próximo pago se libera el Día 9",
      href: "/app/brand/payouts",
    },
  },
  {
    id: "cmp-spring-hooks",
    title: "Back-to-Campus Hook Testing",
    format: "Classic UGC",
    tier: "bronze",
    stage: "review",
    done: 0,
    total: 4,
    progressEn: "Draft V1 in review",
    progressEs: "Borrador V1 en revisión",
    viewsK: 19.8,
    weeklyUsd: 160.3,
    platforms: ["tiktok", "instagram"],
    thumb: "/creators/reel-fitness.jpg",
    crew: [SOFIA],
    next: {
      en: "V1 is missing the #Ad disclosure",
      es: "A la V1 le falta el aviso #Ad",
      href: "/app/brand/reviews",
      warn: true,
    },
  },
];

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
  const { state: saved, retry } = useSavedCampaigns();
  const [filter, setFilter] = useState<Filter>("all");

  // Campaigns launched before briefs were saved live only in the preview profile.
  const running = useMemo<RunningCampaign[]>(
    () => [
      ...profile.createdCampaigns.map((c) => ({
        id: c.id,
        title: c.title,
        format: c.format,
        tier: c.tier,
        stage: "running" as const,
        done: 0,
        total: 1,
        progressEn: "Launching now",
        progressEs: "Lanzando ahora",
        viewsK: 0,
        weeklyUsd: c.weeklyUsd,
        platforms: (c.platforms ?? [])
          .map((p) => p.toLowerCase())
          .filter((p): p is SocialPlatform => ICON_PLATFORMS.includes(p)),
        thumb: "/demo/orbit-v1.jpg",
        crew: [],
        next: {
          en: "Invite creators to start",
          es: "Invita creadores para empezar",
          href: "/app/brand/creators",
        },
      })),
      ...SAMPLE_CAMPAIGNS,
    ],
    [profile.createdCampaigns],
  );

  const savedList: CampaignSummary[] = saved.status === "ready" ? saved.data : [];
  const counts = {
    all: running.length + savedList.length,
    running: running.filter((c) => c.stage === "running").length,
    review: running.filter((c) => c.stage === "review").length,
    saved: savedList.length,
  };
  const live = running.filter((c) => c.stage === "running");
  const approved = running.reduce((sum, c) => sum + c.done, 0);
  const planned = running.reduce((sum, c) => sum + c.total, 0);
  const viewsK = running.reduce((sum, c) => sum + c.viewsK, 0);
  const weekly = running.reduce((sum, c) => sum + c.weeklyUsd, 0);

  const showRunning = filter === "all" || filter === "running" || filter === "review";
  const visibleRunning = running.filter(
    (c) => filter === "all" || c.stage === filter,
  );
  const showSaved = filter === "all" || filter === "saved";
  const date = new Intl.DateTimeFormat(es ? "es-MX" : "en-US", { dateStyle: "medium" });

  return (
    <div className={dash.page}>
      <header className={dash.header}>
        <div className={dash.headerText}>
          <div className={dash.titleLine}>
            <h1>{es ? "Campañas" : "Campaigns"}</h1>
          </div>
          <p className={dash.headerSub}>
            <span>
              {live.length} {es ? "en curso" : "running"}
            </span>
            <span className={dash.metaDot} aria-hidden="true">·</span>
            <span>
              {counts.review} {es ? "en revisión" : "in review"}
            </span>
            <span className={dash.metaDot} aria-hidden="true">·</span>
            <span>
              {counts.saved} {es ? "briefs guardados" : "saved briefs"}
            </span>
          </p>
        </div>
        <div className={dash.headerActions}>
          <Link href="/app/brand/campaigns/new" className={dash.primaryBtn}>
            <Plus size={16} strokeWidth={2.4} className={dash.limeAccent} />
            <span>{es ? "Nueva campaña" : "New campaign"}</span>
          </Link>
        </div>
      </header>

      <section className={dash.kpiGrid} aria-label={es ? "Resumen de campañas" : "Campaign summary"}>
        <article className={`${dash.kpiCard} ${dash.kpiBlue}`}>
          <span className={`${dash.kpiIcon} ${dash.iconBlue}`}>
            <Megaphone size={17} />
          </span>
          <div className={dash.kpiBody}>
            <span className={dash.kpiLabel}>{es ? "Campañas en curso" : "Running campaigns"}</span>
            <div className={dash.kpiValRow}>
              <strong>{live.length}</strong>
              <span className={dash.kpiUnit}>
                + {counts.review} {es ? "en revisión" : "in review"}
              </span>
            </div>
            <span className={dash.kpiSub}>
              {running.reduce((n, c) => n + c.crew.length, 0)}{" "}
              {es ? "creadores asignados" : "creators assigned"}
            </span>
          </div>
        </article>
        <article className={`${dash.kpiCard} ${dash.kpiIndigo}`}>
          <span className={`${dash.kpiIcon} ${dash.iconIndigo}`}>
            <Clapperboard size={17} />
          </span>
          <div className={dash.kpiBody}>
            <span className={dash.kpiLabel}>{es ? "Entregas aprobadas" : "Deliverables approved"}</span>
            <div className={dash.kpiValRow}>
              <strong>{approved}</strong>
              <span className={dash.kpiUnit}>/ {planned}</span>
            </div>
            <span className={dash.kpiSub}>
              {es ? "Revisadas con IA" : "AI-checked first"}
            </span>
          </div>
        </article>
        <article className={`${dash.kpiCard} ${dash.kpiSky}`}>
          <span className={`${dash.kpiIcon} ${dash.iconSky}`}>
            <TrendingUp size={17} />
          </span>
          <div className={dash.kpiBody}>
            <span className={dash.kpiLabel}>{es ? "Vistas verificadas" : "Verified views"}</span>
            <div className={dash.kpiValRow}>
              <strong>{viewsK.toFixed(1)}K</strong>
            </div>
            <span className={dash.kpiSub}>
              {es ? "Suma de todas las campañas" : "Across all campaigns"}
            </span>
          </div>
        </article>
        <article className={`${dash.kpiCard} ${dash.kpiGreen}`}>
          <span className={`${dash.kpiIcon} ${dash.iconGreen}`}>
            <DollarSign size={17} />
          </span>
          <div className={dash.kpiBody}>
            <span className={dash.kpiLabel}>{es ? "Presupuesto semanal" : "Weekly budget"}</span>
            <div className={dash.kpiValRow}>
              <strong>{money(Math.round(weekly))}</strong>
              <span className={dash.kpiUnit}>USD</span>
            </div>
            <span className={dash.kpiSub}>
              {es ? "Protegido hasta el Día 9" : "Protected until Day 9"}
            </span>
          </div>
        </article>
      </section>

      <div className={styles.toolbar}>
        <SegmentedControl
          label={es ? "Filtrar campañas" : "Filter campaigns"}
          variant="studio"
          size="sm"
          value={filter}
          onChange={setFilter}
          options={[
            { value: "all" as const, label: `${es ? "Todas" : "All"} ${counts.all}` },
            { value: "running" as const, label: `${es ? "En curso" : "Running"} ${counts.running}` },
            { value: "review" as const, label: `${es ? "En revisión" : "In review"} ${counts.review}` },
            { value: "saved" as const, label: `${es ? "Briefs guardados" : "Saved briefs"} ${counts.saved}` },
          ]}
        />
        <span className={styles.sampleNote}>
          {es ? "Campañas en curso de ejemplo" : "Running campaigns are sample data"}
        </span>
      </div>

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
                      <span className={c.stage === "running" ? styles.stageLive : styles.stageReview}>
                        {c.stage === "running"
                          ? es ? "En curso" : "Running"
                          : es ? "En revisión" : "In review"}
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
                    <span>{es ? c.progressEs : c.progressEn}</span>
                    <span className={styles.pct}>{pct}%</span>
                  </div>
                  <div className={dash.progTrack} aria-hidden="true">
                    <div className={dash.progFill} style={{ width: `${pct}%` }} />
                  </div>
                </div>

                <dl className={styles.stats}>
                  <div>
                    <dt>{es ? "Vistas" : "Views"}</dt>
                    <dd>{c.viewsK ? `${c.viewsK.toFixed(1)}K` : "—"}</dd>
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
                  <span>{es ? c.next.es : c.next.en}</span>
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
                ? "Al lanzar una campaña desde el asistente, su brief se guarda aquí para asignarlo a creadores."
                : "When you launch a campaign from the wizard, its brief is saved here so you can assign creators."}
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
