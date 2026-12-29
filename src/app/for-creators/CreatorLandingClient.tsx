"use client";

import { useState } from "react";
import Image from "next/image";
import Link from "next/link";
import { useRouter } from "next/navigation";
import {
  ArrowRight,
  ArrowUpRight,
  BarChart3,
  CalendarDays,
  Check,
  CheckCircle2,
  ChevronDown,
  CircleAlert,
  Clock3,
  Copy,
  Flame,
  Link2,
  MessageSquareText,
  ShieldCheck,
  Sparkles,
} from "lucide-react";
import { useLocale } from "@/lib/i18n";
import type { DisplayCurrency } from "@/lib/markets";
import { Badge, OnsetMark, SegmentedControl } from "@/components/ui";
import {
  PlatformMark,
  type SocialPlatform,
} from "@/components/ui/PlatformIcons";
import { CreatorPricing } from "@/components/landing/CreatorPricing";
import { TierBadge } from "@/components/UiBadges";
import styles from "./for-creators.module.css";

type HeroTab = "planner" | "analytics" | "inbox" | "checks" | "mediakit";
type AnalyticsRange = "7d" | "30d" | "90d";

const CORE_PLATFORMS: {
  id: SocialPlatform;
  name: string;
  capabilityEn: string;
  capabilityEs: string;
}[] = [
  {
    id: "tiktok",
    name: "TikTok",
    capabilityEn: "Videos, Spark Ads & live views",
    capabilityEs: "Videos, Spark Ads y vistas en vivo",
  },
  {
    id: "instagram",
    name: "Instagram",
    capabilityEn: "Reels, Carousels & Stories",
    capabilityEs: "Reels, Carruseles e Historias",
  },
  {
    id: "youtube",
    name: "YouTube",
    capabilityEn: "Shorts & Channel analytics",
    capabilityEs: "Shorts y métricas de canal",
  },
  {
    id: "facebook",
    name: "Facebook",
    capabilityEn: "Reels & cross-posting sync",
    capabilityEs: "Reels y publicación cruzada",
  },
];

const HERO_WEEK_DATA = [
  {
    dayEn: "Mon",
    dayEs: "Lun",
    date: "19",
    peak: false,
    platform: "tiktok" as SocialPlatform,
    platformLabel: "TikTok",
    thumb: "/creators/reel-fitness.jpg",
    time: "19:00",
    titleEn: "Post-run recovery stretch",
    titleEs: "Estiramiento post-carrera",
    brand: "Kora Fit",
    statusEn: "Published · 34.2K",
    statusEs: "Publicado · 34.2K",
    done: true,
  },
  {
    dayEn: "Tue",
    dayEs: "Mar",
    date: "20",
    peak: true,
    platform: "instagram" as SocialPlatform,
    platformLabel: "Instagram",
    thumb: "/creators/reel-productivity.jpg",
    time: "18:30",
    titleEn: "Voice notes to daily plan",
    titleEs: "Notas de voz a plan diario",
    brand: "Orbit Notes",
    statusEn: "5/5 AI Ready",
    statusEs: "5/5 Listo IA",
    done: false,
  },
  {
    dayEn: "Wed",
    dayEs: "Mié",
    date: "21",
    peak: false,
    platform: "youtube" as SocialPlatform,
    platformLabel: "YouTube",
    thumb: "/creators/reel-skincare.jpg",
    time: "20:00",
    titleEn: "Morning glass-skin routine",
    titleEs: "Rutina glow de mañana",
    brand: "Luma Glow",
    statusEn: "Scheduled",
    statusEs: "Programado",
    done: false,
  },
  {
    dayEn: "Thu",
    dayEs: "Jue",
    date: "22",
    peak: true,
    platform: "tiktok" as SocialPlatform,
    platformLabel: "TikTok",
    thumb: "/creators/reel-fitness.jpg",
    time: "19:30",
    titleEn: "5-min desk mobility reset",
    titleEs: "Pausa activa de 5 min",
    brand: "Kora Fit",
    statusEn: "Peak · +38%",
    statusEs: "Pico · +38%",
    done: false,
  },
  {
    dayEn: "Fri",
    dayEs: "Vie",
    date: "23",
    peak: false,
    platform: "facebook" as SocialPlatform,
    platformLabel: "Facebook",
    thumb: "/creators/reel-productivity.jpg",
    time: "18:00",
    titleEn: "Study setup hook variant",
    titleEs: "Hook de estudio en 10s",
    brand: "Parlate",
    statusEn: "Day 9 · Paid",
    statusEs: "Día 9 · Pagado",
    done: true,
  },
];

const RANGE_STATS: Record<
  AnalyticsRange,
  {
    views: string;
    deltaEn: string;
    deltaEs: string;
    engagement: string;
    bars: number[];
    labels: string[];
    channels: { name: string; views: string; pct: number }[];
  }
> = {
  "7d": {
    views: "42.6K",
    deltaEn: "+24% vs prior 7d",
    deltaEs: "+24% vs 7d previos",
    engagement: "6.4%",
    bars: [34, 48, 39, 66, 54, 72, 62, 85, 76, 94],
    labels: ["M", "T", "W", "T", "F", "S", "S", "M", "T", "W"],
    channels: [
      { name: "TikTok", views: "23.8K", pct: 56 },
      { name: "Instagram", views: "10.6K", pct: 25 },
      { name: "YouTube", views: "5.1K", pct: 12 },
      { name: "Facebook", views: "3.1K", pct: 7 },
    ],
  },
  "30d": {
    views: "184.2K",
    deltaEn: "+38% vs prior 30d",
    deltaEs: "+38% vs 30d previos",
    engagement: "6.1%",
    bars: [38, 45, 52, 60, 56, 74, 68, 88, 82, 100],
    labels: ["1", "4", "7", "10", "13", "16", "19", "22", "25", "30"],
    channels: [
      { name: "TikTok", views: "103.2K", pct: 56 },
      { name: "Instagram", views: "46.1K", pct: 25 },
      { name: "YouTube", views: "22.1K", pct: 12 },
      { name: "Facebook", views: "12.8K", pct: 7 },
    ],
  },
  "90d": {
    views: "512.8K",
    deltaEn: "28 verified brand clips",
    deltaEs: "28 clips verificados",
    engagement: "5.9%",
    bars: [42, 50, 58, 63, 71, 67, 81, 86, 91, 98],
    labels: ["W1", "W2", "W3", "W4", "W5", "W6", "W7", "W8", "W9", "W12"],
    channels: [
      { name: "TikTok", views: "292.3K", pct: 57 },
      { name: "Instagram", views: "123.1K", pct: 24 },
      { name: "YouTube", views: "61.5K", pct: 12 },
      { name: "Facebook", views: "35.9K", pct: 7 },
    ],
  },
};

export function CreatorLandingClient({
  initialCurrency,
}: {
  initialCurrency: DisplayCurrency;
}) {
  const router = useRouter();
  const [locale] = useLocale();
  const es = locale === "es";

  const [email, setEmail] = useState("");
  const [heroTab, setHeroTab] = useState<HeroTab>("planner");
  const [bestTimesOn, setBestTimesOn] = useState(true);
  const [queueChannels, setQueueChannels] = useState<SocialPlatform[]>([
    "tiktok",
    "instagram",
  ]);
  const [queuedSlot, setQueuedSlot] = useState(false);
  const [range, setRange] = useState<AnalyticsRange>("30d");
  const [clipVersion, setClipVersion] = useState<"v1" | "v2">("v2");
  const [copiedLink, setCopiedLink] = useState(false);

  const stats = RANGE_STATS[range];

  const heroTabs: { id: HeroTab; label: string; icon: typeof CalendarDays }[] =
    [
      {
        id: "planner",
        label: es ? "Calendario" : "Planner",
        icon: CalendarDays,
      },
      {
        id: "analytics",
        label: es ? "Métricas IA" : "AI Analytics",
        icon: BarChart3,
      },
      {
        id: "inbox",
        label: es ? "Inbox y Flows" : "Inbox & Flows",
        icon: MessageSquareText,
      },
      { id: "checks", label: es ? "Revisión IA" : "AI Checks", icon: Sparkles },
      { id: "mediakit", label: "Media Kit", icon: Link2 },
    ];

  const workflowSteps = [
    {
      num: "01",
      icon: Sparkles,
      title: es ? "Ideas con IA" : "Hook with AI",
      desc: es
        ? "Genera ángulos de apertura adaptados a cada brief."
        : "Generate opening angles tailored to each brand brief.",
    },
    {
      num: "02",
      icon: CalendarDays,
      title: es ? "Publica en hora pico" : "Queue at peak hours",
      desc: es
        ? "Programa una vez en TikTok, IG, YouTube y Facebook."
        : "Schedule once across TikTok, IG, YouTube & Facebook.",
    },
    {
      num: "03",
      icon: CheckCircle2,
      title: es ? "Revisa antes de subir" : "Pre-check cuts",
      desc: es
        ? "Detecta si falta #Ad, mención o CTA en segundos."
        : "Catch missing #Ad tags or CTAs before upload.",
    },
    {
      num: "04",
      icon: BarChart3,
      title: es ? "Vistas automáticas" : "Auto-sync views",
      desc: es
        ? "Tu alcance verificado se actualiza cada 6h sin capturas."
        : "Verified reach refreshes every 6h with zero screenshots.",
    },
    {
      num: "05",
      icon: ShieldCheck,
      title: es ? "Pago protegido Día 9" : "Protected Day 9 pay",
      desc: es
        ? "Las marcas fondean el Día 1 y el pago se libera puntual."
        : "Brands fund Day 1 so approved clips pay out automatically.",
    },
  ];

  function handleHeroSignup(event: React.FormEvent) {
    event.preventDefault();
    const clean = email.trim();
    const target = clean
      ? `/onboarding?role=creator&email=${encodeURIComponent(clean)}`
      : "/onboarding?role=creator";
    router.push(target);
  }

  function toggleQueueChannel(id: SocialPlatform) {
    setQueueChannels((prev) =>
      prev.includes(id)
        ? prev.length > 1
          ? prev.filter((item) => item !== id)
          : prev
        : [...prev, id],
    );
    setQueuedSlot(false);
  }

  function copySmartLink() {
    navigator.clipboard
      ?.writeText("https://onset.so/daniela-ugc")
      .catch(() => {});
    setCopiedLink(true);
    setTimeout(() => setCopiedLink(false), 1800);
  }

  return (
    <div className={styles.page}>
      {/* ========================================================
          HERO — High-character Onset Creator Studio
         ======================================================== */}
      <section className={styles.hero} aria-labelledby="creator-hero-title">
        <div className={styles.heroInner}>
          <span className={styles.heroPill}>
            <span className={styles.heroDot} aria-hidden="true" />
            <span>
              {es
                ? "Onset para Creadores · Creator Studio"
                : "Onset for Creators · Creator Studio"}
            </span>
          </span>

          <h1 id="creator-hero-title">
            {es ? (
              <>
                Planea, mide y cobra en una sola pestaña<span>.</span>
              </>
            ) : (
              <>
                Plan, measure, and get paid in one tab<span>.</span>
              </>
            )}
          </h1>

          <p className={styles.lede}>
            {es
              ? "Programa clips en TikTok, Instagram, YouTube y Facebook, sincroniza tus vistas automáticamente y entrega briefs de marcas sin hojas de cálculo."
              : "Schedule clips across TikTok, Instagram, YouTube, and Facebook, sync real views automatically, and deliver brand briefs without spreadsheets."}
          </p>

          <form onSubmit={handleHeroSignup} className={styles.emailForm}>
            <input
              type="email"
              aria-label={es ? "Correo de creador" : "Creator email"}
              placeholder={es ? "Ingresa tu correo" : "Enter your email"}
              value={email}
              onChange={(e) => setEmail(e.target.value)}
              className={styles.emailInput}
            />
            <button type="submit" className={styles.primaryPill}>
              <span>{es ? "Comenzar" : "Get started"}</span>
              <ArrowRight size={18} aria-hidden="true" />
            </button>
          </form>

          <div className={styles.heroSubMeta}>
            <span>{es ? "Listo en 2 minutos" : "Set up in 2 minutes"}</span>
            <span>·</span>
            <Link href="/demo/creator" transitionTypes={["nav-forward"]}>
              {es ? "Probar demo interactivo" : "Try interactive demo"}{" "}
              <ArrowUpRight size={15} />
            </Link>
          </div>

          <div className={styles.partnerStrip} aria-label="Supported platforms">
            {CORE_PLATFORMS.map((platform) => (
              <span key={platform.id} className={styles.partnerBadge}>
                <PlatformMark platform={platform.id} size={22} />
                <span>{platform.name}</span>
              </span>
            ))}
          </div>
        </div>

        {/* Charismatic full-tab studio preview window */}
        <div className={styles.windowStage}>
          <div className={styles.windowGlowLeft} aria-hidden="true" />
          <div className={styles.windowGlowRight} aria-hidden="true" />

          <div className={styles.appWindow}>
            <div className={styles.appTopBar}>
              <div className={styles.appTopLeft}>
                <span className={styles.appBrandChip}>
                  <OnsetMark size={20} tone="dark" />
                  <span>Studio</span>
                </span>

                <div
                  className={styles.appTopTabs}
                  role="tablist"
                  aria-label="Creator Studio preview"
                >
                  {heroTabs.map(({ id, label, icon: Icon }) => {
                    const active = heroTab === id;
                    return (
                      <button
                        key={id}
                        type="button"
                        role="tab"
                        aria-selected={active}
                        onClick={() => setHeroTab(id)}
                        className={[
                          styles.appTabBtn,
                          active ? styles.appTabBtnActive : "",
                        ]
                          .filter(Boolean)
                          .join(" ")}
                      >
                        <Icon size={15} aria-hidden="true" />
                        <span>{label}</span>
                      </button>
                    );
                  })}
                </div>
              </div>

              <div className={styles.appUserPill}>
                <Image
                  src="/creators/creator-hero-portrait.jpg"
                  alt="Daniela R."
                  width={28}
                  height={28}
                  className={styles.appAvatar}
                />
                <span>@daniela-ugc</span>
              </div>
            </div>

            <div className={styles.appBody} role="tabpanel">
              <div key={heroTab} className={styles.appPanelInner}>
                {heroTab === "planner" && (
                <>
                  <div className={styles.appSubBar}>
                    <div className="flex items-center gap-3 flex-wrap">
                      <strong className="text-base font-semibold text-ink">
                        {es
                          ? "Calendario semanal de contenido"
                          : "Weekly Content Calendar"}
                      </strong>
                      <Badge tone="accent">
                        {es ? "14 / 30 clips publicados" : "14 / 30 clips live"}
                      </Badge>
                    </div>
                    <div className="flex items-center gap-3">
                      <button
                        type="button"
                        onClick={() => setBestTimesOn((v) => !v)}
                        className={[
                          styles.channelToggle,
                          bestTimesOn ? styles.channelToggleOn : "",
                        ]
                          .filter(Boolean)
                          .join(" ")}
                      >
                        <Flame size={14} />
                        <span>
                          {es
                            ? `Mejores horas ${bestTimesOn ? "ON" : "OFF"}`
                            : `Best times ${bestTimesOn ? "ON" : "OFF"}`}
                        </span>
                      </button>
                      <Link
                        href="/app/creator/calendar"
                        className="text-sm font-semibold text-action hover:underline"
                      >
                        {es ? "Abrir calendario →" : "Open calendar →"}
                      </Link>
                    </div>
                  </div>

                  <div className={styles.plannerGrid}>
                    {HERO_WEEK_DATA.map((col) => (
                      <div
                        key={col.dayEn}
                        className={[
                          styles.plannerDay,
                          bestTimesOn && col.peak ? styles.plannerDayPeak : "",
                        ]
                          .filter(Boolean)
                          .join(" ")}
                      >
                        <div className={styles.plannerDayHead}>
                          <span>
                            {es ? col.dayEs : col.dayEn} {col.date}
                          </span>
                          {bestTimesOn && col.peak && (
                            <span className={styles.peakPill}>
                              {es ? "Pico" : "Peak"}
                            </span>
                          )}
                        </div>

                        <div className={styles.thumbCard}>
                          <div className={styles.thumbMedia}>
                            <Image
                              src={col.thumb}
                              alt={es ? col.titleEs : col.titleEn}
                              width={260}
                              height={165}
                            />
                            <span className={styles.thumbPlatformPill}>
                              <PlatformMark platform={col.platform} size={16} />
                              <span>{col.platformLabel}</span>
                            </span>
                            <span className={styles.thumbTime}>{col.time}</span>
                          </div>
                          <div className={styles.thumbMeta}>
                            <span className={styles.thumbTitle}>
                              {es ? col.titleEs : col.titleEn}
                            </span>
                            <div className={styles.thumbFoot}>
                              <span>{col.brand}</span>
                              <span
                                className={
                                  col.done
                                    ? styles.statusDotGreen
                                    : styles.statusDotBlue
                                }
                              >
                                {es ? col.statusEs : col.statusEn}
                              </span>
                            </div>
                          </div>
                        </div>
                      </div>
                    ))}
                  </div>
                </>
              )}

              {heroTab === "analytics" && (
                <div className="grid gap-5 md:grid-cols-2 items-center">
                  <div className={styles.visualDarkCard}>
                    <div className="flex items-center justify-between gap-2">
                      <div>
                        <span className="text-sm text-white/70 block">
                          {es
                            ? "Vistas verificadas (30 días)"
                            : "Verified 30-day views"}
                        </span>
                        <strong className="text-4xl font-bold tracking-tight">
                          184.2K
                        </strong>
                      </div>
                      <span
                        className="px-3.5 py-1.5 rounded-full text-xs font-bold"
                        style={{
                          background: "var(--color-lime)",
                          color: "var(--color-ink)",
                        }}
                      >
                        {es ? "+38% alcance" : "+38% reach"}
                      </span>
                    </div>
                    <div className={styles.barChart}>
                      {RANGE_STATS["30d"].bars.map((val, i) => (
                        <div key={i} className={styles.barItem}>
                          <div
                            className={[
                              styles.barFill,
                              val === 100 ? styles.barFillPeak : "",
                            ]
                              .filter(Boolean)
                              .join(" ")}
                            style={{ height: `${val}%` }}
                          />
                          <span className={styles.barLabel}>
                            {RANGE_STATS["30d"].labels[i]}
                          </span>
                        </div>
                      ))}
                    </div>
                  </div>
                  <div className="grid gap-3">
                    <h3 className="text-xl font-semibold text-ink">
                      {es
                        ? "4 redes en un solo tablero en vivo"
                        : "4 networks, one live dashboard"}
                    </h3>
                    <p className="text-sm text-ink-muted">
                      {es
                        ? "Las vistas y la interacción se actualizan cada 6 horas automáticamente."
                        : "Views and engagement refresh every 6 hours automatically."}
                    </p>
                    {RANGE_STATS["30d"].channels.map((ch) => (
                      <div
                        key={ch.name}
                        className="p-3 rounded-2xl bg-white border border-[#e5eaf7] grid gap-1.5"
                      >
                        <div className="flex justify-between text-sm font-semibold text-ink">
                          <span>{ch.name}</span>
                          <span>{ch.views}</span>
                        </div>
                        <div className="h-2 rounded-full bg-[#e9effc] overflow-hidden">
                          <div
                            className="h-full rounded-full bg-[#2948e8]"
                            style={{ width: `${ch.pct}%` }}
                          />
                        </div>
                      </div>
                    ))}
                  </div>
                </div>
              )}

              {heroTab === "checks" && (
                <div className={styles.clipSplit}>
                  <div className={styles.clipFrame}>
                    <div className={styles.clipFrameBar}>
                      <span>{es ? "Revisión V2" : "Revision V2"}</span>
                      <span style={{ color: "var(--color-lime)" }}>5/5</span>
                    </div>
                    <div className={styles.clipFrameMedia}>
                      <Image
                        src="/creators/reel-skincare.jpg"
                        alt="Revision V2 preview"
                        width={220}
                        height={300}
                      />
                    </div>
                  </div>
                  <div className="grid gap-3 content-center">
                    <div className="flex items-center justify-between gap-2 flex-wrap">
                      <strong className="text-lg font-semibold text-ink">
                        {es
                          ? "Revisión IA del brief · Luma Glow"
                          : "AI Brief Pre-Check · Luma Glow"}
                      </strong>
                      <Badge tone="success">
                        {es ? "5 de 5 aprobados" : "All 5 checks passed"}
                      </Badge>
                    </div>
                    <div className={styles.auditList}>
                      {(es
                        ? [
                            ["Etiqueta comercial (#Ad)", "Visible en 0:00"],
                            ["Mención de marca", "Dicha en 0:02"],
                            ["Toma del producto", "Verificada en 0:04"],
                            ["Llamado a la acción", "Detectado en 0:07"],
                          ]
                        : [
                            ["Paid disclosure (#Ad)", "Visible at 0:00"],
                            ["Brand mention", "Spoken at 0:02"],
                            ["Product close-up", "Verified at 0:04"],
                            ["Closing CTA", "Detected at 0:07"],
                          ]
                      ).map(([label, detail]) => (
                        <div key={label} className={styles.auditRow}>
                          <span className="inline-flex items-center gap-2 font-semibold text-ink">
                            <CheckCircle2 size={16} className="text-paid" />
                            {label}
                          </span>
                          <span className="text-xs font-medium text-ink-muted">
                            {detail}
                          </span>
                        </div>
                      ))}
                    </div>
                  </div>
                </div>
              )}

              {heroTab === "mediakit" && (
                <div className="grid gap-4">
                  <div className="flex flex-wrap items-center justify-between gap-3">
                    <div className="flex items-center gap-3">
                      <Image
                        src="/creators/creator-hero-portrait.jpg"
                        alt="Daniela R."
                        width={52}
                        height={52}
                        className="rounded-2xl object-cover"
                      />
                      <div>
                        <strong className="text-base font-bold text-ink block">
                          Daniela R. · @daniela-ugc
                        </strong>
                        <span className="text-sm text-ink-muted">
                          {es
                            ? "184.2K vistas verificadas (30d) · 98% a tiempo"
                            : "184.2K verified 30d views · 98% on-time"}
                        </span>
                      </div>
                    </div>
                    <Badge tone="accent">onset.so/daniela-ugc</Badge>
                  </div>
                  <div className={styles.heroReelRow}>
                    {[
                      {
                        img: "/creators/reel-fitness.jpg",
                        brand: "Kora Fit",
                        views: es ? "68.4K vistas" : "68.4K views",
                      },
                      {
                        img: "/creators/reel-productivity.jpg",
                        brand: "Orbit Notes",
                        views: es ? "42.1K vistas" : "42.1K views",
                      },
                      {
                        img: "/creators/reel-skincare.jpg",
                        brand: "Luma Glow",
                        views: es ? "51.9K vistas" : "51.9K views",
                      },
                    ].map((clip) => (
                      <div key={clip.brand} className={styles.heroReelThumb}>
                        <Image
                          src={clip.img}
                          alt={clip.brand}
                          width={340}
                          height={300}
                        />
                        <div className={styles.reelOverlay}>
                          <strong>{clip.brand}</strong>
                          <span>{clip.views}</span>
                        </div>
                      </div>
                    ))}
                  </div>
                </div>
              )}

              {heroTab === "inbox" && (
                <div className="grid gap-3">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <strong className="text-base font-semibold text-ink">
                      {es
                        ? "Inbox unificado y respuestas automáticas (Flows)"
                        : "Unified Inbox & Auto-Replies (Flows)"}
                    </strong>
                    <Badge tone="success">
                      {es ? "Reglas IA activas" : "AI rules active"}
                    </Badge>
                  </div>
                  {(es
                    ? [
                        {
                          platform: "instagram" as SocialPlatform,
                          user: "@camila.fit",
                          trigger: "Comentó “LINK” en tu Reel de Kora Fit",
                          reply:
                            "Respuesta automática + DM enviado con tu enlace de campaña",
                          status: "Auto-enviado",
                        },
                        {
                          platform: "youtube" as SocialPlatform,
                          user: "@mateo.study",
                          trigger:
                            "Preguntó “¿Qué app usas para grabar notas?” en Shorts",
                          reply:
                            "IA respondió con mención a Orbit Notes y enlace en descripción",
                          status: "Respondido IA",
                        },
                        {
                          platform: "facebook" as SocialPlatform,
                          user: "@valeria.mx",
                          trigger: "Comentó “INFO” en tu Reel de Luma Glow",
                          reply:
                            "Respuesta automática + código de descuento enviado por mensaje",
                          status: "Auto-enviado",
                        },
                      ]
                    : [
                        {
                          platform: "instagram" as SocialPlatform,
                          user: "@camila.fit",
                          trigger: "Commented “LINK” on your Kora Fit Reel",
                          reply:
                            "Auto-reply posted + DM sent with your campaign link",
                          status: "Auto-sent",
                        },
                        {
                          platform: "youtube" as SocialPlatform,
                          user: "@mateo.study",
                          trigger:
                            "Asked “Which voice-notes app is that?” on Shorts",
                          reply:
                            "AI replied with Orbit Notes mention & pinned link",
                          status: "AI replied",
                        },
                        {
                          platform: "facebook" as SocialPlatform,
                          user: "@valeria.mx",
                          trigger: "Commented “INFO” on your Luma Glow Reel",
                          reply:
                            "Auto-reply posted + creator promo code sent via DM",
                          status: "Auto-sent",
                        },
                      ]
                  ).map((row) => (
                    <div
                      key={row.user}
                      className="flex flex-wrap items-center justify-between gap-3 p-3.5 rounded-2xl bg-white border border-[#e5eaf7]"
                    >
                      <div className="flex items-start gap-3 min-w-0 flex-1">
                        <PlatformMark platform={row.platform} size={28} />
                        <div className="min-w-0">
                          <strong className="text-sm text-ink block">
                            {row.user} ·{" "}
                            <span className="font-medium text-ink-muted">
                              {row.trigger}
                            </span>
                          </strong>
                          <span className="text-xs text-action font-medium block mt-0.5">
                            {row.reply}
                          </span>
                        </div>
                      </div>
                      <span className={styles.paidChip}>
                        <Check size={12} strokeWidth={3} /> {row.status}
                      </span>
                    </div>
                  ))}
                </div>
              )}
              </div>
            </div>
          </div>

          <div className={styles.floatLeft}>
            <span className={styles.floatIconCircle} aria-hidden="true">
              <Clock3 size={18} />
            </span>
            <div>
              <strong className="text-sm font-bold text-ink block">
                {es ? "Mejor horario para publicar" : "Best time to post"}
              </strong>
              <span className="text-xs font-medium text-ink-muted">
                {es ? "Jue 7:00 PM · +38% vistas" : "Thu 7:00 PM · +38% avg views"}
              </span>
            </div>
          </div>

          <div className={styles.floatRight}>
            <div>
              <strong className="text-sm font-bold text-ink block">
                {es ? "Pago Día 9 protegido" : "Day 9 Payout Protected"}
              </strong>
              <span className="text-xs font-medium text-ink-muted">
                {es
                  ? "Orbit Notes · Liberado automáticamente"
                  : "Orbit Notes · Auto-released"}
              </span>
            </div>
            <span className={styles.paidChip}>
              <Check size={13} strokeWidth={3} /> {es ? "Pagado" : "Paid"}
            </span>
          </div>
        </div>
      </section>

      {/* ========================================================
          COMPACT 3-PILLAR INTRO
         ======================================================== */}
      <section className={styles.section}>
        <div className={styles.container}>
          <div className={styles.sectionCenter}>
            <span className={`${styles.kicker} ${styles.kickerCenter}`}>
              {es ? "Hecho para creadores" : "Built for creators"}
            </span>
            <h2 className={styles.sectionHeading}>
              {es
                ? "Recupera 12 horas cada semana."
                : "Save 12 hours every week."}
            </h2>
            <p className={styles.sectionLede}>
              {es
                ? "Cambia las hojas de cálculo, las capturas manuales y los mensajes dispersos por un estudio pensado para tu ritmo."
                : "Replace spreadsheets, manual screenshots, and scattered brand DMs with one studio built around your workflow."}
            </p>
          </div>

          <div className={styles.threeCol}>
            <article className={styles.benefitCard}>
              <span className={styles.benefitIcon} aria-hidden="true">
                <CalendarDays size={22} />
              </span>
              <h3>{es ? "Planea mejor" : "Plan smarter"}</h3>
              <p>
                {es
                  ? "Programa en tus canales con horarios pico detectados automáticamente."
                  : "Schedule across your channels with peak-hour guidance built in."}
              </p>
            </article>

            <article className={styles.benefitCard}>
              <span className={styles.benefitIcon} aria-hidden="true">
                <Sparkles size={22} />
              </span>
              <h3>{es ? "Olvida lo repetitivo" : "Skip the busywork"}</h3>
              <p>
                {es
                  ? "Tus vistas se sincronizan solas y la IA revisa #Ad y CTA antes de enviar."
                  : "Views sync automatically and AI checks #Ad & CTAs before upload."}
              </p>
            </article>

            <article className={styles.benefitCard}>
              <span className={styles.benefitIcon} aria-hidden="true">
                <ShieldCheck size={22} />
              </span>
              <h3>{es ? "Cobra a tiempo" : "Get paid on time"}</h3>
              <p>
                {es
                  ? "Cada ciclo se fondea el Día 1 y se libera puntual el Día 9."
                  : "Every brand cycle funds on Day 1 and releases smoothly on Day 9."}
              </p>
            </article>
          </div>
        </div>
      </section>

      {/* ========================================================
          4 ALTERNATING VISUAL SHOWCASES
         ======================================================== */}
      <section className={styles.sectionTinted}>
        <div className={`${styles.container} ${styles.featureStack}`}>
          {/* 01 · PLANNER & QUEUE */}
          <div id="planner" className={styles.featureRow}>
            <div className={styles.featureCopy}>
              <span className={styles.kicker}>
                {es ? "01 · Calendario y cola" : "01 · Planner & Queue"}
              </span>
              <h3>
                {es
                  ? "Planea con tiempo, mantén la constancia."
                  : "Plan ahead, stay consistent."}
              </h3>
              <p>
                {es
                  ? "Organiza tus clips en TikTok, Instagram, YouTube y Facebook desde un mismo calendario y publica justo cuando tu audiencia responde mejor."
                  : "Queue clips once across TikTok, Instagram, YouTube, and Facebook and post right when your audience is most active."}
              </p>
              <ul className={styles.checkList}>
                <li>
                  <span className={styles.checkDot}>
                    <Check size={13} strokeWidth={3} />
                  </span>
                  <span>
                    {es
                      ? "Tablero semanal visual y cola automática"
                      : "Visual weekly calendar & auto-queue"}
                  </span>
                </li>
                <li>
                  <span className={styles.checkDot}>
                    <Check size={13} strokeWidth={3} />
                  </span>
                  <span>
                    {es
                      ? "Mapa de calor con tus mejores horas"
                      : "Audience best-time-to-post heatmap"}
                  </span>
                </li>
                <li>
                  <span className={styles.checkDot}>
                    <Check size={13} strokeWidth={3} />
                  </span>
                  <span>
                    {es
                      ? "Seguimiento automático de tu cadencia"
                      : "Live campaign cadence tracking"}
                  </span>
                </li>
              </ul>
              <Link
                href="/app/creator/calendar"
                className={styles.featureLink}
              >
                <span>
                  {es ? "Abrir calendario de publicación" : "Open Posting Calendar"}
                </span>
                <ArrowRight size={18} />
              </Link>
            </div>

            <div className={styles.visualStage}>
              <div className={styles.visualCard}>
                <div className="flex items-center justify-between gap-2 flex-wrap">
                  <strong className="text-base font-semibold text-ink">
                    {es ? "Programador multicanal" : "Cross-post scheduler"}
                  </strong>
                  <Badge tone="accent">
                    {es ? "Mejor hora: Jue 7:00 PM" : "Best slot: Thu 7:00 PM"}
                  </Badge>
                </div>

                <div className="flex gap-4 items-center">
                  <Image
                    src="/creators/reel-productivity.jpg"
                    alt="Scheduled productivity clip"
                    width={86}
                    height={118}
                    className="rounded-2xl object-cover shrink-0 aspect-[3/4]"
                  />
                  <div className="grid gap-2.5 flex-1 min-w-0">
                    <strong className="text-base font-semibold text-ink leading-snug">
                      {es
                        ? "“Convierte notas de voz en tu plan del día”"
                        : "“Turn 3-minute voice notes into a daily plan”"}
                    </strong>
                    <span className="text-sm text-ink-muted">
                      {es
                        ? "Orbit Notes · #Ad verificado · corte de 34s"
                        : "Orbit Notes · #Ad verified · 34s cut"}
                    </span>
                    <div className={styles.channelToggleRow}>
                      {CORE_PLATFORMS.map((plat) => {
                        const on = queueChannels.includes(plat.id);
                        return (
                          <button
                            key={plat.id}
                            type="button"
                            onClick={() => toggleQueueChannel(plat.id)}
                            className={[
                              styles.channelToggle,
                              on ? styles.channelToggleOn : "",
                            ]
                              .filter(Boolean)
                              .join(" ")}
                          >
                            <PlatformMark platform={plat.id} size={16} />
                            <span>{plat.name}</span>
                          </button>
                        );
                      })}
                    </div>
                  </div>
                </div>

                <div>
                  <span className="text-xs font-semibold uppercase tracking-wider text-ink-faint block mb-2">
                    {es
                      ? "Alcance estimado en horario nocturno (19:00 - 21:00)"
                      : "Evening reach heatmap (19:00 - 21:00)"}
                  </span>
                  <div className={styles.heatmapStrip}>
                    {[
                      { d: es ? "Lun" : "Mon", l: "+12%", c: styles.heatSoft },
                      { d: es ? "Mar" : "Tue", l: "+24%", c: styles.heatHigh },
                      { d: es ? "Mié" : "Wed", l: "+16%", c: styles.heatMid },
                      { d: es ? "Jue" : "Thu", l: "+38%", c: styles.heatBest },
                      { d: es ? "Vie" : "Fri", l: "+26%", c: styles.heatHigh },
                      { d: es ? "Sáb" : "Sat", l: "+14%", c: styles.heatMid },
                      { d: es ? "Dom" : "Sun", l: "+29%", c: styles.heatHigh },
                    ].map((slot) => (
                      <div key={slot.d} className={`${styles.heatBox} ${slot.c}`}>
                        <span>{slot.d}</span>
                        <span>{slot.l}</span>
                      </div>
                    ))}
                  </div>
                </div>

                <div className="flex flex-wrap items-center justify-between gap-2 pt-1">
                  <span className="text-sm font-medium text-ink-muted">
                    {queueChannels.length}{" "}
                    {es
                      ? queueChannels.length === 1
                        ? "canal seleccionado"
                        : "canales seleccionados"
                      : queueChannels.length === 1
                        ? "channel selected"
                        : "channels selected"}
                  </span>
                  <button
                    type="button"
                    onClick={() => setQueuedSlot(true)}
                    className={styles.primaryPill}
                    style={{
                      minHeight: 42,
                      padding: "0.5rem 1.15rem",
                      fontSize: "0.88rem",
                    }}
                  >
                    {queuedSlot ? (
                      <>
                        <Check size={16} />
                        <span>
                          {es ? "Programado Jue 7:00 PM" : "Queued for Thu 7:00 PM"}
                        </span>
                      </>
                    ) : (
                      <>
                        <span>{es ? "Agregar a la cola" : "Schedule to queue"}</span>
                        <ArrowRight size={16} />
                      </>
                    )}
                  </button>
                </div>
              </div>
            </div>
          </div>

          {/* 02 · LIVE ANALYTICS */}
          <div
            id="analytics"
            className={`${styles.featureRow} ${styles.featureRowReverse}`}
          >
            <div className={styles.visualStage}>
              <div className={styles.visualDarkCard}>
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div>
                    <span className="text-sm text-white/70 block">
                      {es
                        ? `Vistas verificadas (${range})`
                        : `Verified views (${range})`}
                    </span>
                    <strong className="text-4xl font-bold tracking-tight">
                      {stats.views}
                    </strong>
                    <span className="text-sm text-white/75 block mt-0.5">
                      {es ? stats.deltaEs : stats.deltaEn} · {stats.engagement}{" "}
                      {es ? "interacción" : "engagement"}
                    </span>
                  </div>
                  <SegmentedControl
                    label={es ? "Periodo de métricas" : "Analytics period"}
                    value={range}
                    options={[
                      { value: "7d", label: "7d" },
                      { value: "30d", label: "30d" },
                      { value: "90d", label: "90d" },
                    ]}
                    onChange={setRange}
                  />
                </div>

                <div className={styles.barChart}>
                  {stats.bars.map((val, idx) => (
                    <div key={idx} className={styles.barItem}>
                      <div
                        className={[
                          styles.barFill,
                          val === Math.max(...stats.bars)
                            ? styles.barFillPeak
                            : "",
                        ]
                          .filter(Boolean)
                          .join(" ")}
                        style={{ height: `${val}%` }}
                      />
                      <span className={styles.barLabel}>
                        {stats.labels[idx]}
                      </span>
                    </div>
                  ))}
                </div>

                <div className="grid gap-2.5 pt-2.5 border-t border-white/15">
                  {stats.channels.map((ch) => (
                    <div key={ch.name} className="grid gap-1">
                      <div className="flex items-center justify-between text-sm">
                        <span className="font-semibold text-white/95">
                          {ch.name}
                        </span>
                        <span className="text-white/80 tabular-nums">
                          {ch.views} ({ch.pct}%)
                        </span>
                      </div>
                      <div className={styles.progressTrack}>
                        <div
                          className={styles.progressFillLime}
                          style={{ width: `${ch.pct}%` }}
                        />
                      </div>
                    </div>
                  ))}
                </div>
              </div>
            </div>

            <div className={styles.featureCopy}>
              <span className={styles.kicker}>
                {es ? "02 · Métricas en vivo" : "02 · Live Analytics"}
              </span>
              <h3>
                {es
                  ? "Respuestas claras, no hojas de cálculo."
                  : "Answers, not spreadsheets."}
              </h3>
              <p>
                {es
                  ? "Consulta tus vistas verificadas, interacción y mejores hooks de cada red en un solo panel actualizado cada 6 horas."
                  : "See verified views, engagement, and top hooks across every channel in one place, updated automatically every 6 hours."}
              </p>
              <ul className={styles.checkList}>
                <li>
                  <span className={styles.checkDot}>
                    <Check size={13} strokeWidth={3} />
                  </span>
                  <span>
                    {es
                      ? "Cero capturas manuales para marcas"
                      : "Zero manual screenshots for brands"}
                  </span>
                </li>
                <li>
                  <span className={styles.checkDot}>
                    <Check size={13} strokeWidth={3} />
                  </span>
                  <span>
                    {es
                      ? "Desglose claro por cada red social"
                      : "Per-channel performance breakdown"}
                  </span>
                </li>
                <li>
                  <span className={styles.checkDot}>
                    <Check size={13} strokeWidth={3} />
                  </span>
                  <span>
                    {es
                      ? "Métricas verificadas conectadas a tu perfil"
                      : "Live reach badges synced to your profile"}
                  </span>
                </li>
              </ul>
              <Link
                href="/app/creator/analytics"
                className={styles.featureLink}
              >
                <span>
                  {es ? "Explorar métricas en vivo" : "Explore Live Analytics"}
                </span>
                <ArrowRight size={18} />
              </Link>
            </div>
          </div>

          {/* 03 · CREATE & AI PRE-CHECK */}
          <div id="create" className={styles.featureRow}>
            <div className={styles.featureCopy}>
              <span className={styles.kicker}>
                {es ? "03 · Revisión IA de entregas" : "03 · Create & AI Pre-Check"}
              </span>
              <h3>
                {es
                  ? "Logra aprobación desde el primer corte."
                  : "Get approved on the first cut."}
              </h3>
              <p>
                {es
                  ? "Ejecuta una revisión rápida con IA antes de subir tu video para que ningún #Ad, mención o CTA retrase la aprobación."
                  : "Run an instant AI check on your draft before submitting so missing #Ad tags, mentions, or CTAs never slow down approval."}
              </p>
              <ul className={styles.checkList}>
                <li>
                  <span className={styles.checkDot}>
                    <Check size={13} strokeWidth={3} />
                  </span>
                  <span>
                    {es
                      ? "Chequeo de 5 puntos antes de enviar"
                      : "5-point brief check before upload"}
                  </span>
                </li>
                <li>
                  <span className={styles.checkDot}>
                    <Check size={13} strokeWidth={3} />
                  </span>
                  <span>
                    {es
                      ? "Entregas privadas y comentarios claros"
                      : "Private draft uploads & clear feedback"}
                  </span>
                </li>
                <li>
                  <span className={styles.checkDot}>
                    <Check size={13} strokeWidth={3} />
                  </span>
                  <span>
                    {es
                      ? "Aprobaciones más rápidas y menos regrabaciones"
                      : "Faster brand sign-off with fewer reshoots"}
                  </span>
                </li>
              </ul>
              <Link href="/demo/creator" className={styles.featureLink}>
                <span>
                  {es ? "Probar demo de revisión" : "Try the revision demo"}
                </span>
                <ArrowRight size={18} />
              </Link>
            </div>

            <div className={styles.visualStage}>
              <div className={styles.visualCard}>
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <strong className="text-base font-semibold text-ink">
                    {es
                      ? "Revisión IA · Luma Glow"
                      : "AI Brief Pre-Check · Luma Glow"}
                  </strong>
                  <SegmentedControl
                    label={es ? "Versión del clip" : "Clip version"}
                    value={clipVersion}
                    options={[
                      {
                        value: "v1",
                        label: es ? "Borrador V1 (3/5)" : "Draft V1 (3/5)",
                      },
                      {
                        value: "v2",
                        label: es ? "Revisión V2 (5/5)" : "Revision V2 (5/5)",
                      },
                    ]}
                    onChange={setClipVersion}
                  />
                </div>

                <div className={styles.clipSplit}>
                  <div className={styles.clipFrame}>
                    <div className={styles.clipFrameBar}>
                      <span>
                        {clipVersion === "v1"
                          ? es
                            ? "Borrador V1"
                            : "Draft V1"
                          : es
                            ? "Revisión V2"
                            : "Revision V2"}
                      </span>
                      <span
                        style={{
                          color:
                            clipVersion === "v2"
                              ? "var(--color-lime)"
                              : "#fbbf24",
                        }}
                      >
                        {clipVersion === "v2"
                          ? es
                            ? "5/5 Listo"
                            : "5/5 Ready"
                          : es
                            ? "3/5 Ajustar"
                            : "3/5 Edit"}
                      </span>
                    </div>
                    <div className={styles.clipFrameMedia}>
                      <Image
                        src="/creators/reel-skincare.jpg"
                        alt="Creator clip preview"
                        width={220}
                        height={300}
                      />
                    </div>
                  </div>

                  <div className={styles.auditList}>
                    {[
                      {
                        label: es
                          ? "Etiqueta comercial (#Ad)"
                          : "Paid disclosure (#Ad)",
                        ok: clipVersion === "v2",
                        note:
                          clipVersion === "v2"
                            ? es
                              ? "Visible en 0:00"
                              : "Visible at 0:00"
                            : es
                              ? "Falta en 0:00"
                              : "Missing at 0:00",
                      },
                      {
                        label: es ? "Mención de marca" : "Brand mention",
                        ok: true,
                        note: es ? "Dicha en 0:02" : "Spoken at 0:02",
                      },
                      {
                        label: es ? "Toma del producto" : "Product close-up",
                        ok: true,
                        note: es ? "Clara en 0:04" : "Clear at 0:04",
                      },
                      {
                        label: es ? "CTA de cierre" : "Closing CTA",
                        ok: clipVersion === "v2",
                        note:
                          clipVersion === "v2"
                            ? es
                              ? "Detectado en 0:07"
                              : "Detected at 0:07"
                            : es
                              ? "Agregar CTA final"
                              : "Add closing CTA",
                      },
                    ].map((row) => (
                      <div key={row.label} className={styles.auditRow}>
                        <span className="inline-flex items-center gap-2 font-semibold text-ink">
                          {row.ok ? (
                            <CheckCircle2 size={16} className="text-paid" />
                          ) : (
                            <CircleAlert size={16} className="text-error" />
                          )}
                          <span>{row.label}</span>
                        </span>
                        <span className="text-xs font-medium text-ink-muted">
                          {row.note}
                        </span>
                      </div>
                    ))}
                  </div>
                </div>
              </div>
            </div>
          </div>

          {/* 04 · SMARTLINK & LIVE PORTFOLIO */}
          <div
            id="mediakit"
            className={`${styles.featureRow} ${styles.featureRowReverse}`}
          >
            <div className={styles.visualStage}>
              <div className={styles.visualCard}>
                <div className="flex flex-wrap items-center justify-between gap-3">
                  <div className="flex items-center gap-3">
                    <Image
                      src="/creators/creator-hero-portrait.jpg"
                      alt="Daniela R."
                      width={52}
                      height={52}
                      className="rounded-2xl object-cover"
                    />
                    <div>
                      <div className="flex items-center gap-2">
                        <strong className="text-base font-bold text-ink">
                          Daniela R.
                        </strong>
                        <TierBadge tier="silver" />
                      </div>
                      <span className="text-sm text-ink-muted">
                        @daniela-ugc ·{" "}
                        {es
                          ? "Apps, Bienestar y Belleza"
                          : "Apps, Wellness & Beauty"}
                      </span>
                    </div>
                  </div>
                  <button
                    type="button"
                    onClick={copySmartLink}
                    className={styles.channelToggle}
                  >
                    {copiedLink ? <Check size={14} /> : <Copy size={14} />}
                    <span>
                      {copiedLink
                        ? es
                          ? "¡Copiado!"
                          : "Copied!"
                        : "onset.so/daniela-ugc"}
                    </span>
                  </button>
                </div>

                <div className="grid grid-cols-3 gap-2.5">
                  {[
                    [
                      "184.2K",
                      es ? "Vistas verificadas (30d)" : "30d verified views",
                    ],
                    ["98%", es ? "Entregas a tiempo" : "On-time delivery"],
                    [
                      es ? "34 clips" : "34 clips",
                      es ? "Aprobados por marcas" : "Brand-approved",
                    ],
                  ].map(([val, label]) => (
                    <div
                      key={label}
                      className="p-3 rounded-2xl bg-[#f7f9ff] border border-[#e6ebf8]"
                    >
                      <strong className="text-lg font-bold text-ink block tabular-nums">
                        {val}
                      </strong>
                      <span className="text-xs font-medium text-ink-muted">
                        {label}
                      </span>
                    </div>
                  ))}
                </div>

                <div className={styles.reelRow}>
                  {[
                    {
                      img: "/creators/reel-fitness.jpg",
                      brand: "Kora Fit",
                      views: es ? "68.4K vistas" : "68.4K views",
                    },
                    {
                      img: "/creators/reel-productivity.jpg",
                      brand: "Orbit Notes",
                      views: es ? "42.1K vistas" : "42.1K views",
                    },
                    {
                      img: "/creators/reel-skincare.jpg",
                      brand: "Luma Glow",
                      views: es ? "51.9K vistas" : "51.9K views",
                    },
                  ].map((clip) => (
                    <div key={clip.brand} className={styles.reelThumb}>
                      <Image
                        src={clip.img}
                        alt={clip.brand}
                        width={220}
                        height={340}
                      />
                      <div className={styles.reelOverlay}>
                        <strong>{clip.brand}</strong>
                        <span>{clip.views}</span>
                      </div>
                    </div>
                  ))}
                </div>
              </div>
            </div>

            <div className={styles.featureCopy}>
              <span className={styles.kicker}>
                {es ? "04 · SmartLink y portafolio" : "04 · SmartLink & Portfolio"}
              </span>
              <h3>
                {es
                  ? "Un enlace vivo que demuestra tu alcance."
                  : "One live link that proves your reach."}
              </h3>
              <p>
                {es
                  ? "Deja atrás los PDF estáticos. Comparte un portafolio siempre actualizado con vistas verificadas, tus mejores clips e invitaciones directas."
                  : "Ditch static PDF media kits. Share one always-updated portfolio with verified views, top brand clips, and direct brief invites."}
              </p>
              <ul className={styles.checkList}>
                <li>
                  <span className={styles.checkDot}>
                    <Check size={13} strokeWidth={3} />
                  </span>
                  <span>
                    {es
                      ? "Insignia de vistas verificadas para marcas"
                      : "Verified views badge brands trust"}
                  </span>
                </li>
                <li>
                  <span className={styles.checkDot}>
                    <Check size={13} strokeWidth={3} />
                  </span>
                  <span>
                    {es
                      ? "Muestra tus mejores Reels, TikToks y Shorts"
                      : "Showcase top Reels, TikToks & Shorts"}
                  </span>
                </li>
                <li>
                  <span className={styles.checkDot}>
                    <Check size={13} strokeWidth={3} />
                  </span>
                  <span>
                    {es
                      ? "Recibe briefs privados en un clic"
                      : "Receive private brief invites in one click"}
                  </span>
                </li>
              </ul>
              <Link href="/creator/daniela-ugc" className={styles.featureLink}>
                <span>
                  {es ? "Ver portafolio en vivo" : "Preview live portfolio"}
                </span>
                <ArrowRight size={18} />
              </Link>
            </div>
          </div>
        </div>
      </section>

      {/* ========================================================
          4 CORE CHANNELS — Official brand icons
         ======================================================== */}
      <section id="channels" className={styles.section}>
        <div className={styles.container}>
          <div className={styles.sectionCenter}>
            <span className={`${styles.kicker} ${styles.kickerCenter}`}>
              {es ? "Integraciones" : "Integrations"}
            </span>
            <h2 className={styles.sectionHeading}>
              {es
                ? "Conecta tus canales y publica sin fricción."
                : "Connect your channels and publish effortlessly."}
            </h2>
            <p className={styles.sectionLede}>
              {es
                ? "Programa, publica y sincroniza vistas verificadas en las cuatro redes principales de video desde el día uno."
                : "Publish, schedule, and sync verified views across the four core video networks from day one."}
            </p>
          </div>

          <div className={styles.channelsGrid}>
            {CORE_PLATFORMS.map((ch) => (
              <article key={ch.id} className={styles.channelTile}>
                <div className={styles.channelTileTop}>
                  <PlatformMark platform={ch.id} size={46} />
                  <span className={styles.syncBadge}>
                    <span className={styles.syncDot} aria-hidden="true" />
                    <span>{es ? "Auto-sync" : "Auto-sync"}</span>
                  </span>
                </div>
                <div>
                  <strong className="text-lg font-semibold text-ink block">
                    Onset × {ch.name}
                  </strong>
                  <span className="text-sm text-ink-muted block mt-1">
                    {es ? ch.capabilityEs : ch.capabilityEn}
                  </span>
                </div>
              </article>
            ))}
          </div>

          <p className={styles.channelsFootnote}>
            {es
              ? "Próximamente integraremos más redes sociales."
              : "More social networks and integrations rolling out soon."}
          </p>
        </div>
      </section>

      {/* ========================================================
          01-05 FLOW + CREATOR QUOTE
         ======================================================== */}
      <section id="workflow" className={styles.sectionTinted}>
        <div className={styles.container}>
          <div className={styles.sectionCenter}>
            <span className={`${styles.kicker} ${styles.kickerCenter}`}>
              {es ? "Flujo todo en uno" : "All-in-one flow"}
            </span>
            <h2 className={styles.sectionHeading}>
              {es
                ? "Todo tu estudio en un flujo claro."
                : "Everything in one calm studio."}
            </h2>
            <p className={styles.sectionLede}>
              {es
                ? "Desde la primera idea de hook hasta el pago protegido el Día 9, sin cambiar de pestaña."
                : "From first hook idea to protected Day 9 payout without switching tabs."}
            </p>
          </div>

          <div className={styles.stepsGrid}>
            {workflowSteps.map(({ num, icon: Icon, title, desc }) => (
              <article key={num} className={styles.numCard}>
                <div className={styles.numHead}>
                  <span className={styles.numIcon} aria-hidden="true">
                    <Icon size={18} />
                  </span>
                  <span className={styles.numIndex}>{num}</span>
                </div>
                <h3>{title}</h3>
                <p>{desc}</p>
              </article>
            ))}
          </div>

          <figure className={styles.quoteBanner}>
            <div className="flex items-center gap-4 flex-1 min-w-[260px]">
              <Image
                src="/creators/creator-hero-portrait.jpg"
                alt="Daniela R."
                width={68}
                height={68}
                className={styles.quotePortrait}
              />
              <div>
                <blockquote className={styles.quoteText}>
                  {es
                    ? "“Antes pasaba mis domingos tomando capturas de TikTok y persiguiendo pagos. Hoy mi calendario, métricas y cobros del Día 9 corren solos.”"
                    : "“I used to spend Sunday nights screenshotting TikTok insights and chasing invoices. Now my calendar, metrics, and Day 9 payouts just run.”"}
                </blockquote>
                <figcaption className="text-sm text-white/75 mt-2">
                  {es
                    ? "Daniela R. · Creadora UGC y Canvas · 98% entregas a tiempo"
                    : "Daniela R. · UGC & Canvas Creator · 98% on-time approval"}
                </figcaption>
              </div>
            </div>
            <Link
              href="/onboarding?role=creator"
              className={styles.primaryPill}
              style={{
                background: "var(--color-lime)",
                color: "var(--color-ink)",
                boxShadow: "none",
              }}
            >
              <span>{es ? "Comenzar" : "Get started"}</span>
              <ArrowRight size={17} style={{ color: "var(--color-ink)" }} />
            </Link>
          </figure>
        </div>
      </section>

      {/* ========================================================
          CREATOR PACKAGES & PRICING (Same Onset craft as Brands)
         ======================================================== */}
      <section id="pricing" className={styles.section}>
        <div className={styles.container}>
          <div className={styles.sectionCenter}>
            <span className={`${styles.kicker} ${styles.kickerCenter}`}>
              {es ? "Paquetes Creator Studio" : "Creator Studio packages"}
            </span>
            <h2 className={styles.sectionHeading}>
              {es ? "Planes para creadores." : "Plans for creators."}
            </h2>
          </div>
          <CreatorPricing initialCurrency={initialCurrency} />
        </div>
      </section>

      {/* ========================================================
          FAQ — Animated accordions matching `/`
         ======================================================== */}
      <section id="faq" className={styles.sectionTinted}>
        <div className={styles.container}>
          <h2 className={styles.sectionHeading}>
            {es ? "Preguntas frecuentes." : "Frequently asked questions."}
          </h2>
          <div className={styles.questions}>
            <details open>
              <summary>
                {es
                  ? "¿Qué redes sociales puedo conectar ahora?"
                  : "Which social networks can I connect right now?"}{" "}
                <ChevronDown aria-hidden="true" />
              </summary>
              <p>
                {es
                  ? "Puedes conectar TikTok, Instagram, YouTube y Facebook para programar tu calendario semanal y sincronizar vistas verificadas automáticamente. Próximamente sumaremos más canales."
                  : "You can connect TikTok, Instagram, YouTube, and Facebook to plan your weekly queue and sync verified performance automatically. Additional channels will roll out next."}
              </p>
            </details>

            <details>
              <summary>
                {es
                  ? "¿Tengo que seguir enviando capturas de vistas a las marcas?"
                  : "Do I still need to send screenshots of my views to brands?"}{" "}
                <ChevronDown aria-hidden="true" />
              </summary>
              <p>
                {es
                  ? "No. Tus cuentas conectadas actualizan vistas e interacción verificadas cada 6 horas automáticamente, alimentando tu portafolio en vivo y los reportes de marca."
                  : "No. Connected profiles refresh verified views and engagement every 6 hours automatically, updating both your live portfolio and brand campaign reports."}
              </p>
            </details>

            <details>
              <summary>
                {es
                  ? "¿Cómo funcionan los pagos semanales protegidos del Día 9?"
                  : "How do protected weekly Day 9 payouts work?"}{" "}
                <ChevronDown aria-hidden="true" />
              </summary>
              <p>
                {es
                  ? "Las marcas fondean cada ciclo semanal desde el Día 1. El Día 7 corre la revisión IA del brief con una ventana de 48 horas, y el Día 9 las entregas aprobadas se liberan automáticamente."
                  : "Brands fund each weekly cycle up front on Day 1. On Day 7, AI brief checks run and open a 48-hour review window. On Day 9, approved deliverables release automatically."}
              </p>
            </details>

            <details>
              <summary>
                {es
                  ? "¿Buscas contratar creadores para tu marca?"
                  : "Looking to hire creators for your brand?"}{" "}
                <ChevronDown aria-hidden="true" />
              </summary>
              <p>
                {es ? (
                  <>
                    Cambia a <Link href="/">Onset para Marcas</Link> para crear
                    briefs desde un enlace de producto, comparar revisiones lado
                    a lado y gestionar campañas con creadores.
                  </>
                ) : (
                  <>
                    Switch over to <Link href="/">Onset for Brands</Link> to
                    draft briefs from a product link, compare revisions side by
                    side, and manage creator campaigns.
                  </>
                )}
              </p>
            </details>
          </div>
        </div>
      </section>

      {/* ========================================================
          CLOSER CTA
         ======================================================== */}
      <section className={styles.closer} aria-labelledby="creator-closer-title">
        <h2 id="creator-closer-title">
          {es
            ? "Planea, demuestra tu alcance y cobra en un solo estudio."
            : "Plan, prove your reach, and get paid in one studio."}
        </h2>
        <Link
          href="/onboarding?role=creator"
          transitionTypes={["nav-forward"]}
          className={styles.primaryPill}
          style={{
            minHeight: 58,
            padding: "0.88rem 1.9rem",
            fontSize: "1.06rem",
          }}
        >
          <span>
            {es ? "Crear mi cuenta de creador" : "Create your creator account"}
          </span>
          <ArrowRight size={20} aria-hidden="true" />
        </Link>
        <Link
          href="/"
          transitionTypes={["nav-back"]}
          className="text-sm font-semibold text-action hover:underline mt-1"
        >
          {es
            ? "¿Eres una marca o agencia? Visita Onset para Marcas →"
            : "Are you a brand or agency? Visit Onset for Brands →"}
        </Link>
      </section>
    </div>
  );
}
