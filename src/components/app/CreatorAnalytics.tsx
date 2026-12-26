"use client";

import {
  useEffect,
  useMemo,
  useRef,
  useState,
  useSyncExternalStore,
} from "react";
import Image from "next/image";
import Link from "next/link";
import {
  ArrowUpRight,
  BarChart3,
  Check,
  ChevronDown,
  Clock3,
  DollarSign,
  Eye,
  Heart,
  Layers,
  Play,
  RefreshCw,
  Sparkles,
  TrendingUp,
} from "lucide-react";
import { useLocale } from "@/lib/i18n";
import {
  DEFAULT_WORKSPACE_PROFILE,
  readWorkspaceProfile,
  subscribeWorkspaceProfile,
  type CreatorSocialId,
} from "@/lib/workspace-preview";
import { PlatformMark } from "@/components/ui/PlatformIcons";
import { AnimatedNumber, SegmentedControl } from "@/components/ui";
import styles from "./CreatorAnalytics.module.css";

type ChannelFilter = "all" | CreatorSocialId;
type AnalyticsRange = "7d" | "30d" | "90d";
type ChartMetric = "views" | "bonus";
type ClipSort = "views" | "watch" | "bonus";

interface BarPoint {
  labelEn: string;
  labelEs: string;
  dateEn: string;
  dateEs: string;
  viewsK: number;
  bonusUsd: number;
}

interface ChannelMetricRow {
  id: CreatorSocialId;
  name: string;
  viewsK: number;
  sharePct: number;
  engagement: string;
  delta: string;
}

interface ClipPerf {
  id: string;
  titleEn: string;
  titleEs: string;
  brand: string;
  platform: CreatorSocialId;
  thumb: string;
  viewsNum: number;
  viewsLabel: string;
  watchPct: number;
  bonusUsd: number;
  dateEn: string;
  dateEs: string;
}

const CHANNELS: readonly { id: CreatorSocialId; name: string }[] = [
  { id: "tiktok", name: "TikTok" },
  { id: "instagram", name: "Instagram" },
  { id: "youtube", name: "YouTube" },
  { id: "facebook", name: "Facebook" },
];

const CHANNEL_SCALE: Record<ChannelFilter, number> = {
  all: 1,
  tiktok: 0.45,
  instagram: 0.29,
  youtube: 0.17,
  facebook: 0.09,
};

const RANGE_BASE: Record<
  AnalyticsRange,
  {
    viewsK: number;
    delta: string;
    engagement: string;
    engDelta: string;
    avgPerClipK: number;
    clipsCount: number;
    bars: readonly BarPoint[];
    channels: readonly ChannelMetricRow[];
  }
> = {
  "7d": {
    viewsK: 48.6,
    delta: "+22%",
    engagement: "6.6%",
    engDelta: "+0.9%",
    avgPerClipK: 16.2,
    clipsCount: 3,
    bars: [
      { labelEn: "Dec 19", labelEs: "19 dic", dateEn: "Sat, Dec 19", dateEs: "Sáb 19 dic", viewsK: 4.4, bonusUsd: 4.4 },
      { labelEn: "Dec 20", labelEs: "20 dic", dateEn: "Sun, Dec 20", dateEs: "Dom 20 dic", viewsK: 6.9, bonusUsd: 6.9 },
      { labelEn: "Dec 21", labelEs: "21 dic", dateEn: "Mon, Dec 21", dateEs: "Lun 21 dic", viewsK: 5.2, bonusUsd: 5.2 },
      { labelEn: "Dec 22", labelEs: "22 dic", dateEn: "Tue, Dec 22", dateEs: "Mar 22 dic", viewsK: 8.6, bonusUsd: 8.6 },
      { labelEn: "Dec 23", labelEs: "23 dic", dateEn: "Wed, Dec 23", dateEs: "Mié 23 dic", viewsK: 6.1, bonusUsd: 6.1 },
      { labelEn: "Dec 24", labelEs: "24 dic", dateEn: "Thu, Dec 24", dateEs: "Jue 24 dic", viewsK: 10.2, bonusUsd: 10.2 },
      { labelEn: "Dec 25", labelEs: "25 dic", dateEn: "Fri, Dec 25", dateEs: "Vie 25 dic", viewsK: 7.2, bonusUsd: 7.2 },
    ],
    channels: [
      { id: "tiktok", name: "TikTok", viewsK: 21.9, sharePct: 45, engagement: "7.2%", delta: "+31%" },
      { id: "instagram", name: "Instagram", viewsK: 14.1, sharePct: 29, engagement: "6.4%", delta: "+22%" },
      { id: "youtube", name: "YouTube", viewsK: 8.3, sharePct: 17, engagement: "5.5%", delta: "+18%" },
      { id: "facebook", name: "Facebook", viewsK: 4.3, sharePct: 9, engagement: "4.8%", delta: "+12%" },
    ],
  },
  "30d": {
    viewsK: 184.2,
    delta: "+24%",
    engagement: "6.4%",
    engDelta: "+0.8%",
    avgPerClipK: 23.0,
    clipsCount: 8,
    bars: [
      { labelEn: "Dec 2", labelEs: "2 dic", dateEn: "Dec 1 - 2", dateEs: "1 - 2 dic", viewsK: 9.8, bonusUsd: 9.8 },
      { labelEn: "Dec 4", labelEs: "4 dic", dateEn: "Dec 3 - 4", dateEs: "3 - 4 dic", viewsK: 12.6, bonusUsd: 12.6 },
      { labelEn: "Dec 6", labelEs: "6 dic", dateEn: "Dec 5 - 6", dateEs: "5 - 6 dic", viewsK: 11.1, bonusUsd: 11.1 },
      { labelEn: "Dec 8", labelEs: "8 dic", dateEn: "Dec 7 - 8", dateEs: "7 - 8 dic", viewsK: 15.8, bonusUsd: 15.8 },
      { labelEn: "Dec 10", labelEs: "10 dic", dateEn: "Dec 9 - 10", dateEs: "9 - 10 dic", viewsK: 13.4, bonusUsd: 13.4 },
      { labelEn: "Dec 12", labelEs: "12 dic", dateEn: "Dec 11 - 12", dateEs: "11 - 12 dic", viewsK: 18.9, bonusUsd: 18.9 },
      { labelEn: "Dec 15", labelEs: "15 dic", dateEn: "Dec 13 - 15", dateEs: "13 - 15 dic", viewsK: 14.7, bonusUsd: 14.7 },
      { labelEn: "Dec 18", labelEs: "18 dic", dateEn: "Dec 16 - 18", dateEs: "16 - 18 dic", viewsK: 24.6, bonusUsd: 24.6 },
      { labelEn: "Dec 20", labelEs: "20 dic", dateEn: "Dec 19 - 20", dateEs: "19 - 20 dic", viewsK: 16.5, bonusUsd: 16.5 },
      { labelEn: "Dec 22", labelEs: "22 dic", dateEn: "Dec 21 - 22", dateEs: "21 - 22 dic", viewsK: 19.8, bonusUsd: 19.8 },
      { labelEn: "Dec 24", labelEs: "24 dic", dateEn: "Dec 23 - 24", dateEs: "23 - 24 dic", viewsK: 27.0, bonusUsd: 27.0 },
    ],
    channels: [
      { id: "tiktok", name: "TikTok", viewsK: 82.4, sharePct: 45, engagement: "7.1%", delta: "+31%" },
      { id: "instagram", name: "Instagram", viewsK: 54.1, sharePct: 29, engagement: "6.2%", delta: "+22%" },
      { id: "youtube", name: "YouTube", viewsK: 31.2, sharePct: 17, engagement: "5.4%", delta: "+18%" },
      { id: "facebook", name: "Facebook", viewsK: 16.5, sharePct: 9, engagement: "4.6%", delta: "+11%" },
    ],
  },
  "90d": {
    viewsK: 512.4,
    delta: "+39%",
    engagement: "6.1%",
    engDelta: "+0.6%",
    avgPerClipK: 21.3,
    clipsCount: 24,
    bars: [
      { labelEn: "Oct W1", labelEs: "Oct S1", dateEn: "Oct 1 - 7", dateEs: "1 - 7 oct", viewsK: 28.4, bonusUsd: 28.4 },
      { labelEn: "Oct W2", labelEs: "Oct S2", dateEn: "Oct 8 - 14", dateEs: "8 - 14 oct", viewsK: 34.2, bonusUsd: 34.2 },
      { labelEn: "Oct W3", labelEs: "Oct S3", dateEn: "Oct 15 - 21", dateEs: "15 - 21 oct", viewsK: 31.8, bonusUsd: 31.8 },
      { labelEn: "Oct W4", labelEs: "Oct S4", dateEn: "Oct 22 - 31", dateEs: "22 - 31 oct", viewsK: 42.6, bonusUsd: 42.6 },
      { labelEn: "Nov W1", labelEs: "Nov S1", dateEn: "Nov 1 - 7", dateEs: "1 - 7 nov", viewsK: 38.9, bonusUsd: 38.9 },
      { labelEn: "Nov W2", labelEs: "Nov S2", dateEn: "Nov 8 - 14", dateEs: "8 - 14 nov", viewsK: 48.1, bonusUsd: 48.1 },
      { labelEn: "Nov W3", labelEs: "Nov S3", dateEn: "Nov 15 - 21", dateEs: "15 - 21 nov", viewsK: 44.3, bonusUsd: 44.3 },
      { labelEn: "Nov W4", labelEs: "Nov S4", dateEn: "Nov 22 - 30", dateEs: "22 - 30 nov", viewsK: 56.4, bonusUsd: 56.4 },
      { labelEn: "Dec W1", labelEs: "Dic S1", dateEn: "Dec 1 - 7", dateEs: "1 - 7 dic", viewsK: 46.2, bonusUsd: 46.2 },
      { labelEn: "Dec W2", labelEs: "Dic S2", dateEn: "Dec 8 - 14", dateEs: "8 - 14 dic", viewsK: 52.8, bonusUsd: 52.8 },
      { labelEn: "Dec W3", labelEs: "Dic S3", dateEn: "Dec 15 - 25", dateEs: "15 - 25 dic", viewsK: 64.7, bonusUsd: 64.7 },
    ],
    channels: [
      { id: "tiktok", name: "TikTok", viewsK: 230.6, sharePct: 45, engagement: "6.8%", delta: "+42%" },
      { id: "instagram", name: "Instagram", viewsK: 148.6, sharePct: 29, engagement: "5.9%", delta: "+35%" },
      { id: "youtube", name: "YouTube", viewsK: 87.1, sharePct: 17, engagement: "5.2%", delta: "+29%" },
      { id: "facebook", name: "Facebook", viewsK: 46.1, sharePct: 9, engagement: "4.5%", delta: "+19%" },
    ],
  },
};

const DAY_LABELS = [
  { shortEn: "Mon", shortEs: "Lun", avgK: 16.4 },
  { shortEn: "Tue", shortEs: "Mar", avgK: 22.1 },
  { shortEn: "Wed", shortEs: "Mié", avgK: 15.8 },
  { shortEn: "Thu", shortEs: "Jue", avgK: 27.6 },
  { shortEn: "Fri", shortEs: "Vie", avgK: 24.3 },
  { shortEn: "Sat", shortEs: "Sáb", avgK: 19.2 },
  { shortEn: "Sun", shortEs: "Dom", avgK: 23.4 },
] as const;

const HEAT_HOURS = [
  { label: "09:00", scores: [28, 38, 30, 42, 46, 52, 44] },
  { label: "12:00", scores: [52, 64, 58, 68, 72, 86, 74] },
  { label: "15:00", scores: [44, 52, 54, 60, 66, 68, 60] },
  { label: "19:00", scores: [78, 92, 74, 98, 94, 80, 90] },
  { label: "21:30", scores: [62, 76, 68, 86, 82, 66, 74] },
] as const;

const TOP_CLIPS: readonly ClipPerf[] = [
  {
    id: "clip-1",
    titleEn: "Post-run recovery stretch routine",
    titleEs: "Rutina de estiramiento post-carrera",
    brand: "Kora Fit",
    platform: "tiktok",
    thumb: "/creators/reel-fitness.jpg",
    viewsNum: 34600,
    viewsLabel: "34.6K",
    watchPct: 48,
    bonusUsd: 34.6,
    dateEn: "Dec 21",
    dateEs: "21 dic",
  },
  {
    id: "clip-2",
    titleEn: "3 study hacks for messy voice notes",
    titleEs: "3 trucos de estudio con notas de voz",
    brand: "Orbit Notes",
    platform: "instagram",
    thumb: "/creators/reel-productivity.jpg",
    viewsNum: 26800,
    viewsLabel: "26.8K",
    watchPct: 44,
    bonusUsd: 26.8,
    dateEn: "Dec 22",
    dateEs: "22 dic",
  },
  {
    id: "clip-3",
    titleEn: "Morning SPF routine + Auto-DM keyword",
    titleEs: "Rutina SPF de mañana + Auto-DM",
    brand: "Luma Glow",
    platform: "instagram",
    thumb: "/creators/reel-skincare.jpg",
    viewsNum: 21400,
    viewsLabel: "21.4K",
    watchPct: 41,
    bonusUsd: 21.4,
    dateEn: "Dec 18",
    dateEs: "18 dic",
  },
  {
    id: "clip-4",
    titleEn: "Meeting recap in 10 seconds (#Ad)",
    titleEs: "Resumen de junta en 10 segundos (#Ad)",
    brand: "Parlate",
    platform: "youtube",
    thumb: "/creators/reel-productivity.jpg",
    viewsNum: 16200,
    viewsLabel: "16.2K",
    watchPct: 53,
    bonusUsd: 16.2,
    dateEn: "Dec 15",
    dateEs: "15 dic",
  },
  {
    id: "clip-5",
    titleEn: "Sunday reset + weekly hydration check",
    titleEs: "Reset de domingo + hidratación semanal",
    brand: "Kora Fit",
    platform: "facebook",
    thumb: "/creators/reel-fitness.jpg",
    viewsNum: 11800,
    viewsLabel: "11.8K",
    watchPct: 39,
    bonusUsd: 11.8,
    dateEn: "Dec 12",
    dateEs: "12 dic",
  },
];

function useWorkspaceProfile() {
  return useSyncExternalStore(
    subscribeWorkspaceProfile,
    readWorkspaceProfile,
    () => DEFAULT_WORKSPACE_PROFILE,
  );
}

function heatTier(score: number): 1 | 2 | 3 | 4 | 5 {
  if (score >= 92) return 5;
  if (score >= 78) return 4;
  if (score >= 62) return 3;
  if (score >= 45) return 2;
  return 1;
}

function liftForScore(score: number, es: boolean): string {
  if (score >= 92) return es ? "+38% vistas prom. (pico)" : "+38% avg views (peak)";
  if (score >= 78) return es ? "+26% vistas prom." : "+26% avg views";
  if (score >= 62) return es ? "+14% vistas prom." : "+14% avg views";
  if (score >= 45) return es ? "Alcance estable" : "Baseline reach";
  return es ? "Ventana baja" : "Lower traffic window";
}

function formatViewsK(val: number): string {
  return `${val.toFixed(1)}K`;
}

export function CreatorAnalytics() {
  const profile = useWorkspaceProfile();
  const [locale] = useLocale();
  const es = locale === "es";

  const [range, setRange] = useState<AnalyticsRange>("30d");
  const [channelFilter, setChannelFilter] = useState<ChannelFilter>("all");
  const [channelPickerOpen, setChannelPickerOpen] = useState(false);
  const channelPickerRef = useRef<HTMLDivElement>(null);

  const [chartMetric, setChartMetric] = useState<ChartMetric>("views");
  const [selectedBarIdx, setSelectedBarIdx] = useState<number>(10);
  const [hoveredBarIdx, setHoveredBarIdx] = useState<number | null>(null);
  const [clipSort, setClipSort] = useState<ClipSort>("views");
  const [selectedHeat, setSelectedHeat] = useState<{
    dayIdx: number;
    hourIdx: number;
  }>({ dayIdx: 3, hourIdx: 3 });

  useEffect(() => {
    if (!channelPickerOpen) return;
    function onPointer(e: PointerEvent) {
      if (!channelPickerRef.current?.contains(e.target as Node)) {
        setChannelPickerOpen(false);
      }
    }
    function onKey(e: KeyboardEvent) {
      if (e.key === "Escape") setChannelPickerOpen(false);
    }
    document.addEventListener("pointerdown", onPointer);
    document.addEventListener("keydown", onKey);
    return () => {
      document.removeEventListener("pointerdown", onPointer);
      document.removeEventListener("keydown", onKey);
    };
  }, [channelPickerOpen]);

  const activeProfile =
    profile.creatorProfiles.find(
      (p) => p.id === profile.activeCreatorProfileId,
    ) ?? profile.creatorProfiles[0];
  const displayHandle =
    activeProfile?.handle.replace(/^@/, "") || profile.creatorHandle;

  const base = RANGE_BASE[range];
  const scale = CHANNEL_SCALE[channelFilter];

  const scaledBars = useMemo(
    () =>
      base.bars.map((b) => ({
        ...b,
        viewsK: Number((b.viewsK * scale).toFixed(1)),
        bonusUsd: Number((b.bonusUsd * scale).toFixed(2)),
      })),
    [base.bars, scale],
  );

  const activeBarIdx =
    hoveredBarIdx !== null
      ? hoveredBarIdx
      : Math.min(selectedBarIdx, scaledBars.length - 1);
  const activeBar = scaledBars[activeBarIdx] ?? scaledBars[0];

  const maxMetricVal = Math.max(
    ...scaledBars.map((b) => (chartMetric === "views" ? b.viewsK : b.bonusUsd)),
    1,
  );
  const peakIdx = scaledBars.reduce(
    (best, cur, idx) => (cur.viewsK > scaledBars[best].viewsK ? idx : best),
    0,
  );

  const totalViewsK = Number((base.viewsK * scale).toFixed(1));
  const totalBonusUsd = Number((base.viewsK * scale).toFixed(2));
  const avgClipK = Number((base.avgPerClipK * (channelFilter === "all" ? 1 : 0.78)).toFixed(1));

  const activeChannelObj =
    channelFilter === "all"
      ? null
      : (CHANNELS.find((c) => c.id === channelFilter) ?? null);

  const maxDayAvg = Math.max(...DAY_LABELS.map((d) => d.avgK));

  const sortedClips = useMemo(() => {
    const scoped =
      channelFilter === "all"
        ? [...TOP_CLIPS]
        : TOP_CLIPS.filter((c) => c.platform === channelFilter);
    return scoped.sort((a, b) => {
      if (clipSort === "watch") return b.watchPct - a.watchPct;
      if (clipSort === "bonus") return b.bonusUsd - a.bonusUsd;
      return b.viewsNum - a.viewsNum;
    });
  }, [channelFilter, clipSort]);

  const activeHeatScore =
    HEAT_HOURS[selectedHeat.hourIdx]?.scores[selectedHeat.dayIdx] ?? 98;
  const activeHeatDay = DAY_LABELS[selectedHeat.dayIdx] ?? DAY_LABELS[3];
  const activeHeatHour = HEAT_HOURS[selectedHeat.hourIdx] ?? HEAT_HOURS[3];

  const yTicks = [
    Math.ceil(maxMetricVal),
    Math.ceil(maxMetricVal * 0.66),
    Math.ceil(maxMetricVal * 0.33),
    0,
  ];

  return (
    <div className={styles.page}>
      {/* Clean Single-Row Studio Header (1:1 Twin of Home, Publish & Inbox) */}
      <header className={styles.header}>
        <div className={styles.headerText}>
          <h1>{es ? "Analíticas" : "Analytics"}</h1>
          <p className={styles.headerSub}>
            <span className={styles.headerHandle}>@{displayHandle}</span>
            <span className={styles.metaDot} aria-hidden="true">
              ·
            </span>
            <span className={styles.syncMeta}>
              <RefreshCw size={12} aria-hidden="true" />
              <span>{es ? "Sincronizado hace 18 min" : "Synced 18m ago"}</span>
            </span>
            <span className={styles.metaDot} aria-hidden="true">
              ·
            </span>
            <span>
              {es
                ? "4 canales verificados · Sin capturas"
                : "4 verified channels · Zero screenshots"}
            </span>
          </p>
        </div>

        <div className={styles.headerActions}>
          {/* Animated Channel Picker */}
          <div ref={channelPickerRef} className={styles.channelPickerWrap}>
            <button
              type="button"
              className={styles.channelPickerBtn}
              aria-haspopup="listbox"
              aria-expanded={channelPickerOpen}
              aria-label={es ? "Filtrar por red" : "Filter by channel"}
              onClick={() => setChannelPickerOpen((v) => !v)}
            >
              {activeChannelObj ? (
                <PlatformMark platform={activeChannelObj.id} size={16} />
              ) : (
                <Layers
                  size={15}
                  className={styles.allIcon}
                  aria-hidden="true"
                />
              )}
              <span>
                {activeChannelObj
                  ? activeChannelObj.name
                  : es
                    ? "Todos los canales"
                    : "All channels"}
              </span>
              <ChevronDown
                size={14}
                className={styles.pickerChevron}
                aria-hidden="true"
              />
            </button>

            <div
              role="listbox"
              aria-label={es ? "Canales" : "Channels"}
              className={styles.channelPickerMenu}
              hidden={!channelPickerOpen}
              inert={!channelPickerOpen}
            >
              <button
                type="button"
                role="option"
                aria-selected={channelFilter === "all"}
                onClick={() => {
                  setChannelFilter("all");
                  setChannelPickerOpen(false);
                }}
                className={[
                  styles.pickerOption,
                  channelFilter === "all" ? styles.pickerOptionActive : "",
                ]
                  .filter(Boolean)
                  .join(" ")}
              >
                <span className={styles.pickerOptionLeft}>
                  <span className={styles.pickerOptionIcon}>
                    <Layers size={15} aria-hidden="true" />
                  </span>
                  <span>{es ? "Todos los canales" : "All channels"}</span>
                </span>
                <span className={styles.pickerOptionRight}>
                  <span className={styles.pickerOptionBadge}>
                    {formatViewsK(base.viewsK)}
                  </span>
                  {channelFilter === "all" && (
                    <Check size={14} strokeWidth={2.8} aria-hidden="true" />
                  )}
                </span>
              </button>

              <div className={styles.pickerDivider} role="separator" />

              {base.channels.map((ch) => {
                const active = channelFilter === ch.id;
                return (
                  <button
                    key={ch.id}
                    type="button"
                    role="option"
                    aria-selected={active}
                    onClick={() => {
                      setChannelFilter(ch.id);
                      setChannelPickerOpen(false);
                    }}
                    className={[
                      styles.pickerOption,
                      active ? styles.pickerOptionActive : "",
                    ]
                      .filter(Boolean)
                      .join(" ")}
                  >
                    <span className={styles.pickerOptionLeft}>
                      <PlatformMark platform={ch.id} size={18} />
                      <span>{ch.name}</span>
                    </span>
                    <span className={styles.pickerOptionRight}>
                      <span className={styles.pickerOptionBadge}>
                        {formatViewsK(ch.viewsK)}
                      </span>
                      {active && (
                        <Check size={14} strokeWidth={2.8} aria-hidden="true" />
                      )}
                    </span>
                  </button>
                );
              })}
            </div>
          </div>

          {/* Reusable Animated Date Range Switcher */}
          <SegmentedControl
            label={es ? "Rango de fechas" : "Date range"}
            variant="studio"
            size="sm"
            value={range}
            onChange={(next) => {
              setRange(next);
              setSelectedBarIdx(next === "7d" ? 5 : 10);
            }}
            options={[
              { value: "7d" as const, label: es ? "7 d" : "7d" },
              { value: "30d" as const, label: es ? "30 d" : "30d" },
              { value: "90d" as const, label: es ? "90 d" : "90d" },
            ]}
          />

          <Link
            href="/creator/daniela-ugc"
            target="_blank"
            className={styles.ghostBtn}
          >
            <span>Media Kit</span>
            <ArrowUpRight size={15} />
          </Link>
        </div>
      </header>

      {/* 4 Slim Horizontal KPI Cards (Matching Creator Home Typography) */}
      <section
        className={styles.kpiGrid}
        aria-label="Analytics summary"
      >
        <article className={styles.kpiCard}>
          <span className={`${styles.kpiIcon} ${styles.kpiIconBlue}`}>
            <Eye size={17} />
          </span>
          <div className={styles.kpiBody}>
            <div className={styles.kpiTopLine}>
              <span className={styles.metricLabel}>
                {es ? "Vistas verificadas" : "Verified views"}
              </span>
              <span className={styles.deltaPill}>{base.delta}</span>
            </div>
            <div className={styles.metricValRow}>
              <strong>
                <AnimatedNumber value={totalViewsK} format={formatViewsK} />
              </strong>
            </div>
            <span className={styles.metricSub}>
              {es
                ? `${base.clipsCount} clips verificados`
                : `${base.clipsCount} verified clips`}
            </span>
          </div>
        </article>

        <article className={styles.kpiCard}>
          <span className={`${styles.kpiIcon} ${styles.kpiIconIndigo}`}>
            <Heart size={17} />
          </span>
          <div className={styles.kpiBody}>
            <div className={styles.kpiTopLine}>
              <span className={styles.metricLabel}>
                {es ? "Engagement" : "Engagement"}
              </span>
              <span className={styles.deltaPill}>{base.engDelta}</span>
            </div>
            <div className={styles.metricValRow}>
              <strong>
                <AnimatedNumber
                  value={parseFloat(base.engagement)}
                  format={(n) => `${n.toFixed(1)}%`}
                />
              </strong>
            </div>
            <span className={styles.metricSub}>
              {es ? "Likes, guardados y envíos" : "Likes, saves & shares"}
            </span>
          </div>
        </article>

        <article className={styles.kpiCard}>
          <span className={`${styles.kpiIcon} ${styles.kpiIconSky}`}>
            <BarChart3 size={17} />
          </span>
          <div className={styles.kpiBody}>
            <div className={styles.kpiTopLine}>
              <span className={styles.metricLabel}>
                {es ? "Promedio / clip" : "Avg / clip"}
              </span>
              <span className={styles.aiPill}>Media Kit</span>
            </div>
            <div className={styles.metricValRow}>
              <strong>
                <AnimatedNumber value={avgClipK} format={formatViewsK} />
              </strong>
            </div>
            <span className={styles.metricSub}>
              {es ? "Visible en tu portafolio" : "Live on public portfolio"}
            </span>
          </div>
        </article>

        <article className={`${styles.kpiCard} ${styles.kpiCardBonus}`}>
          <span className={`${styles.kpiIcon} ${styles.kpiIconGreen}`}>
            <DollarSign size={17} />
          </span>
          <div className={styles.kpiBody}>
            <div className={styles.kpiTopLine}>
              <span className={styles.metricLabel}>
                {es ? "Bono CPM auto" : "Auto CPM bonus"}
              </span>
              <span className={styles.tierPill}>
                {es ? "$1 / 1k" : "$1 / 1k"}
              </span>
            </div>
            <div className={styles.metricValRow}>
              <strong>
                <AnimatedNumber
                  value={totalBonusUsd}
                  format={(n) => `$${n.toFixed(2)}`}
                />
              </strong>
              <span className={styles.kpiUnit}>USD</span>
            </div>
            <span className={styles.metricSub}>
              {es ? "Auto-calculado · Día 9" : "Auto-calculated · Day 9"}
            </span>
          </div>
        </article>
      </section>

      {/* Main Row: Elevated Light Bar Chart + 4 Connected Channels */}
      <div className={styles.mainGrid}>
        {/* LEFT (64%): Verified Views & Auto-Calculated Bonus Bar Chart */}
        <section className={styles.chartCard}>
          <div className={styles.chartHead}>
            <div>
              <span className={styles.cardOverline}>
                {es ? "Tendencia verificada" : "Verified performance"}
              </span>
              <h2>
                {chartMetric === "views"
                  ? es
                    ? "Vistas y bono CPM por período"
                    : "Verified views & CPM bonus"
                  : es
                    ? "Bono CPM auto-calculado"
                    : "Auto-calculated CPM bonus"}
              </h2>
            </div>

            <div className={styles.chartHeadRight}>
              <SegmentedControl
                label={es ? "Métrica de gráfica" : "Chart metric"}
                variant="studio"
                size="sm"
                value={chartMetric}
                onChange={setChartMetric}
                options={[
                  { value: "views" as const, label: es ? "Vistas" : "Views" },
                  { value: "bonus" as const, label: es ? "Bono $" : "Bonus $" },
                ]}
              />
            </div>
          </div>

          {/* Live Hover/Click Inspection Strip */}
          <div className={styles.readoutStrip}>
            <div className={styles.readoutBlock}>
              <span className={styles.readoutLabel}>
                {es ? activeBar.dateEs : activeBar.dateEn}
              </span>
              <strong className={styles.readoutViews}>
                <AnimatedNumber
                  value={activeBar.viewsK}
                  format={formatViewsK}
                  duration={300}
                />{" "}
                <span>{es ? "vistas verificadas" : "verified views"}</span>
              </strong>
            </div>

            <div className={styles.readoutDivider} aria-hidden="true" />

            <div className={styles.readoutBlock}>
              <span className={styles.readoutLabel}>
                {es ? "Bono auto-calculado" : "Auto-calculated bonus"}
              </span>
              <strong className={styles.readoutBonus}>
                <AnimatedNumber
                  value={activeBar.bonusUsd}
                  format={(n) => `+$${n.toFixed(2)} USD`}
                  duration={300}
                />
              </strong>
            </div>

            {activeBarIdx === peakIdx && (
              <span className={styles.peakPill}>
                <Sparkles size={11} />
                <span>{es ? "Pico del rango" : "Period peak"}</span>
              </span>
            )}
          </div>

          {/* Interactive Y-Axis Grid + Bars */}
          <div className={styles.chartPlotWrap}>
            <div className={styles.yAxis} aria-hidden="true">
              {yTicks.map((t, i) => (
                <span key={`${t}-${i}`}>
                  {chartMetric === "views" ? `${t}K` : `$${t}`}
                </span>
              ))}
            </div>

            <div className={styles.plotArea}>
              <div className={styles.gridLines} aria-hidden="true">
                <span />
                <span />
                <span />
                <span />
              </div>

              <div className={styles.barsRow} role="list">
                {scaledBars.map((bar, idx) => {
                  const metricVal =
                    chartMetric === "views" ? bar.viewsK : bar.bonusUsd;
                  const heightPct = Math.max(
                    12,
                    Math.round((metricVal / maxMetricVal) * 100),
                  );
                  const isActive = idx === activeBarIdx;
                  const isPeak = idx === peakIdx;

                  return (
                    <button
                      key={idx}
                      type="button"
                      role="listitem"
                      onMouseEnter={() => setHoveredBarIdx(idx)}
                      onMouseLeave={() => setHoveredBarIdx(null)}
                      onFocus={() => setHoveredBarIdx(idx)}
                      onBlur={() => setHoveredBarIdx(null)}
                      onClick={() => setSelectedBarIdx(idx)}
                      aria-label={`${bar.dateEn}: ${bar.viewsK}K views, $${bar.bonusUsd} bonus`}
                      className={[
                        styles.barCol,
                        isActive ? styles.barColActive : "",
                      ]
                        .filter(Boolean)
                        .join(" ")}
                    >
                      <span className={styles.barValueTag}>
                        {chartMetric === "views"
                          ? `${bar.viewsK}K`
                          : `$${bar.bonusUsd.toFixed(0)}`}
                      </span>
                      <div className={styles.barTrack}>
                        <div
                          className={[
                            styles.barFill,
                            chartMetric === "bonus" ? styles.barFillBonus : "",
                            isPeak ? styles.barFillPeak : "",
                            isActive ? styles.barFillActive : "",
                          ]
                            .filter(Boolean)
                            .join(" ")}
                          style={{ height: `${heightPct}%` }}
                        />
                      </div>
                      <span className={styles.barLabel}>
                        {es ? bar.labelEs : bar.labelEn}
                      </span>
                    </button>
                  );
                })}
              </div>
            </div>
          </div>

          {/* Transparent Auto-Calculated Bonus Formula Footer */}
          <div className={styles.bonusFormulaBar}>
            <div className={styles.formulaLeft}>
              <TrendingUp size={14} className={styles.formulaIcon} />
              <span>
                {es ? "Fórmula activa: " : "Live calculation: "}
                <AnimatedNumber value={totalViewsK} format={formatViewsK} />
                {es ? " vistas × $1.00 CPM = " : " views × $1.00 CPM = "}
                <strong>
                  <AnimatedNumber
                    value={totalBonusUsd}
                    format={(n) => `$${n.toFixed(2)} USD`}
                  />
                </strong>
              </span>
            </div>
            <Link href="/app/creator/earnings" className={styles.formulaLink}>
              <span>{es ? "Ver pagos" : "View payouts"}</span>
              <ArrowUpRight size={13} />
            </Link>
          </div>
        </section>

        {/* RIGHT (36%): All 4 Connected Channels Breakdown (Clickable Filter!) */}
        <section className={styles.channelsCard}>
          <div className={styles.cardHeadRow}>
            <div>
              <span className={styles.cardOverline}>
                {es ? "Desglose por red" : "Channel breakdown"}
              </span>
              <h2>{es ? "4 canales conectados" : "Connected channels"}</h2>
            </div>
            {channelFilter !== "all" && (
              <button
                type="button"
                onClick={() => setChannelFilter("all")}
                className={styles.resetFilterBtn}
              >
                {es ? "Ver todos" : "Show all"}
              </button>
            )}
          </div>

          <div className={styles.channelList}>
            {base.channels.map((ch) => {
              const selected = channelFilter === ch.id;
              return (
                <button
                  key={ch.id}
                  type="button"
                  onClick={() =>
                    setChannelFilter(selected ? "all" : ch.id)
                  }
                  className={[
                    styles.channelRowCard,
                    selected ? styles.channelRowActive : "",
                  ]
                    .filter(Boolean)
                    .join(" ")}
                >
                  <div className={styles.channelRowTop}>
                    <div className={styles.channelLead}>
                      <span className={styles.channelIconTile}>
                        <PlatformMark platform={ch.id} size={18} />
                      </span>
                      <div className={styles.channelNameWrap}>
                        <strong>{ch.name}</strong>
                        <span>@{displayHandle}</span>
                      </div>
                    </div>
                    <div className={styles.channelMetricRight}>
                      <strong>
                        <AnimatedNumber
                          value={ch.viewsK}
                          format={formatViewsK}
                        />
                      </strong>
                      <span className={styles.channelDelta}>{ch.delta}</span>
                    </div>
                  </div>

                  <div className={styles.shareTrack} aria-hidden="true">
                    <div
                      className={styles.shareFill}
                      style={{ width: `${ch.sharePct}%` }}
                    />
                  </div>

                  <div className={styles.channelFoot}>
                    <span>
                      <AnimatedNumber
                        value={ch.sharePct}
                        format={(n) => `${Math.round(n)}%`}
                      />{" "}
                      {es ? "del alcance" : "of reach"}
                    </span>
                    <span>
                      {ch.engagement} {es ? "eng." : "eng."}
                    </span>
                  </div>
                </button>
              );
            })}
          </div>
        </section>
      </div>

      {/* Bottom Row: Views by Day & Best Times Heatmap + Sortable Top Verified Clips */}
      <div className={styles.bottomGrid}>
        {/* LEFT (46%): Optimized Views by Day + Audience Heatmap */}
        <section className={styles.heatCard}>
          <div className={styles.cardHeadRow}>
            <div>
              <span className={styles.cardOverline}>
                {es ? "Vistas por día y hora" : "Views by day & hour"}
              </span>
              <h2>{es ? "Mejores días para publicar" : "Best days & hours"}</h2>
            </div>
            <Link
              href="/app/creator/calendar"
              className={styles.scheduleSlotLink}
            >
              <span>{es ? "Programar" : "Schedule"}</span>
              <ArrowUpRight size={13} />
            </Link>
          </div>

          {/* Compact Views-by-Day Bar Strip (Instant Day-of-Week Clarity!) */}
          <div className={styles.dayBarsWrap} aria-label="Average views by day">
            {DAY_LABELS.map((day, dIdx) => {
              const pct = Math.round((day.avgK / maxDayAvg) * 100);
              const isSelectedDay = selectedHeat.dayIdx === dIdx;
              const isTopDay = day.avgK === maxDayAvg;
              return (
                <button
                  key={day.shortEn}
                  type="button"
                  onClick={() =>
                    setSelectedHeat((prev) => ({ ...prev, dayIdx: dIdx }))
                  }
                  className={[
                    styles.dayMiniCol,
                    isSelectedDay ? styles.dayMiniColActive : "",
                  ]
                    .filter(Boolean)
                    .join(" ")}
                >
                  <span className={styles.dayMiniVal}>
                    {(day.avgK * scale).toFixed(0)}K
                  </span>
                  <div className={styles.dayMiniTrack}>
                    <div
                      className={[
                        styles.dayMiniFill,
                        isTopDay ? styles.dayMiniFillPeak : "",
                      ]
                        .filter(Boolean)
                        .join(" ")}
                      style={{ height: `${Math.max(24, pct)}%` }}
                    />
                  </div>
                  <span className={styles.dayMiniLabel}>
                    {es ? day.shortEs : day.shortEn}
                  </span>
                </button>
              );
            })}
          </div>

          {/* Architectural Cobalt Heatmap Matrix */}
          <div className={styles.heatMatrixWrap}>
            <div className={styles.heatMatrix}>
              <span />
              {DAY_LABELS.map((d, idx) => (
                <span
                  key={d.shortEn}
                  className={[
                    styles.heatDayHead,
                    selectedHeat.dayIdx === idx ? styles.heatDayHeadActive : "",
                  ]
                    .filter(Boolean)
                    .join(" ")}
                >
                  {es ? d.shortEs : d.shortEn}
                </span>
              ))}

              {HEAT_HOURS.map((row, hIdx) => (
                <div key={row.label} className={styles.heatRowContents}>
                  <span className={styles.heatTimeLabel}>{row.label}</span>
                  {row.scores.map((score, dIdx) => {
                    const tier = heatTier(score);
                    const isSelected =
                      selectedHeat.dayIdx === dIdx &&
                      selectedHeat.hourIdx === hIdx;
                    return (
                      <button
                        key={`${row.label}-${dIdx}`}
                        type="button"
                        onClick={() =>
                          setSelectedHeat({ dayIdx: dIdx, hourIdx: hIdx })
                        }
                        onMouseEnter={() =>
                          setSelectedHeat({ dayIdx: dIdx, hourIdx: hIdx })
                        }
                        aria-label={`${DAY_LABELS[dIdx].shortEn} ${row.label}: ${score}%`}
                        className={[
                          styles.heatCell,
                          styles[`heatTier${tier}`],
                          isSelected ? styles.heatCellActive : "",
                        ]
                          .filter(Boolean)
                          .join(" ")}
                      />
                    );
                  })}
                </div>
              ))}
            </div>

            <div className={styles.heatReadout}>
              <div className={styles.heatReadoutLeft}>
                <Clock3 size={14} className={styles.formulaIcon} />
                <strong>
                  {es ? activeHeatDay.shortEs : activeHeatDay.shortEn} ·{" "}
                  {activeHeatHour.label}
                </strong>
                <span>{liftForScore(activeHeatScore, es)}</span>
              </div>
              <span className={styles.heatScorePill}>
                <AnimatedNumber
                  value={activeHeatScore}
                  format={(n) => `${Math.round(n)}%`}
                  duration={260}
                />
              </span>
            </div>
          </div>
        </section>

        {/* RIGHT (54%): Sortable Top Verified Campaign Clips */}
        <section className={styles.clipsCard}>
          <div className={styles.cardHeadRow}>
            <div>
              <span className={styles.cardOverline}>
                {es ? "Rendimiento de clips" : "Clip leaderboard"}
              </span>
              <h2>{es ? "Mejores clips verificados" : "Top verified clips"}</h2>
            </div>

            <SegmentedControl
              label={es ? "Ordenar clips" : "Sort clips"}
              variant="studio"
              size="sm"
              value={clipSort}
              onChange={setClipSort}
              options={[
                { value: "views" as const, label: es ? "Vistas" : "Views" },
                { value: "watch" as const, label: es ? "Retención" : "Watch %" },
                { value: "bonus" as const, label: es ? "Bono" : "Bonus" },
              ]}
            />
          </div>

          <div className={styles.clipsList}>
            {sortedClips.map((clip, index) => (
              <Link
                key={clip.id}
                href="/app/creator/calendar"
                className={styles.clipRow}
              >
                <span className={styles.clipRank}>{index + 1}</span>

                <div className={styles.clipThumbWrap}>
                  <Image
                    src={clip.thumb}
                    alt={clip.brand}
                    width={38}
                    height={48}
                    className={styles.clipThumb}
                  />
                  <span className={styles.clipPlayPin} aria-hidden="true">
                    <Play size={9} fill="currentColor" />
                  </span>
                </div>

                <div className={styles.clipCopy}>
                  <strong className={styles.clipTitle}>
                    {es ? clip.titleEs : clip.titleEn}
                  </strong>
                  <div className={styles.clipMeta}>
                    <PlatformMark platform={clip.platform} size={13} />
                    <span>{clip.brand}</span>
                    <span className={styles.metaDot}>·</span>
                    <span>
                      {clip.watchPct}% {es ? "retención" : "watch"}
                    </span>
                    <span className={styles.metaDot}>·</span>
                    <span>{es ? clip.dateEs : clip.dateEn}</span>
                  </div>
                </div>

                <div className={styles.clipStatsRight}>
                  <strong>{clip.viewsLabel}</strong>
                  <span className={styles.clipBonus}>
                    +${clip.bonusUsd.toFixed(2)}
                  </span>
                </div>
              </Link>
            ))}
          </div>
        </section>
      </div>
    </div>
  );
}
