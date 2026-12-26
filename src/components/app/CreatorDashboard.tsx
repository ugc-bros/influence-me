"use client";

import { useEffect, useRef, useState, useSyncExternalStore, type FormEvent } from "react";
import Image from "next/image";
import Link from "next/link";
import {
  ArrowRight,
  ArrowUpRight,
  CalendarDays,
  Check,
  ChevronDown,
  Clapperboard,
  Clock3,
  Copy,
  Hash,
  Inbox,
  Layers,
  Plus,
  ShieldCheck,
  Sparkles,
  TrendingUp,
  UploadCloud,
} from "lucide-react";
import { useLocale } from "@/lib/i18n";
import {
  DEFAULT_WORKSPACE_PROFILE,
  readWorkspaceProfile,
  subscribeWorkspaceProfile,
  type CreatorSocialId,
} from "@/lib/workspace-preview";
import { PlatformMark } from "@/components/ui/PlatformIcons";
import { AnimatedNumber, CloseButton } from "@/components/ui";
import styles from "./CreatorDashboard.module.css";

type ChannelFilter = "all" | CreatorSocialId;

interface QueueItem {
  id: string;
  dayGroupEn: string;
  dayGroupEs: string;
  time: string;
  isBestTime?: boolean;
  titleEn: string;
  titleEs: string;
  brand: string;
  channels: CreatorSocialId[];
  thumb: string;
}

const INITIAL_QUEUE: QueueItem[] = [
  {
    id: "q-1",
    dayGroupEn: "Today · Thu, Dec 25",
    dayGroupEs: "Hoy · Jue 25 dic",
    time: "19:00",
    isBestTime: true,
    titleEn: "Post-run recovery reel with 3-second hook",
    titleEs: "Reel de recuperación post-carrera con hook de 3 s",
    brand: "Kora Fit",
    channels: ["tiktok", "instagram", "youtube"],
    thumb: "/creators/reel-fitness.jpg",
  },
  {
    id: "q-2",
    dayGroupEn: "Tomorrow · Fri, Dec 26",
    dayGroupEs: "Mañana · Vie 26 dic",
    time: "17:30",
    titleEn: "Voice-to-notes study workflow V2 (#Ad)",
    titleEs: "Flujo de notas de voz para estudiar V2 (#Ad)",
    brand: "Orbit Notes",
    channels: ["instagram", "facebook"],
    thumb: "/creators/reel-productivity.jpg",
  },
  {
    id: "q-3",
    dayGroupEn: "Sat, Dec 27",
    dayGroupEs: "Sáb 27 dic",
    time: "12:00",
    titleEn: "Morning SPF routine + Auto-DM keyword trigger",
    titleEs: "Rutina SPF de mañana + Auto-DM por palabra clave",
    brand: "Luma Glow",
    channels: ["tiktok", "instagram"],
    thumb: "/creators/reel-skincare.jpg",
  },
];

const CHANNEL_STATS: Record<
  ChannelFilter,
  {
    views: string;
    delta: string;
    subEn: string;
    subEs: string;
    peakPrefixEn: string;
    peakPrefixEs: string;
    peakTimeEn: string;
    peakTimeEs: string;
  }
> = {
  all: {
    views: "184.2K",
    delta: "+24%",
    subEn: "Across 4 connected channels",
    subEs: "En tus 4 canales conectados",
    peakPrefixEn: "Next best time:",
    peakPrefixEs: "Mejor horario:",
    peakTimeEn: "Thu 19:00",
    peakTimeEs: "Jue 19:00",
  },
  tiktok: {
    views: "82.4K",
    delta: "+31%",
    subEn: "TikTok · Synced every 6h",
    subEs: "TikTok · Sync cada 6 h",
    peakPrefixEn: "TikTok peak:",
    peakPrefixEs: "Pico en TikTok:",
    peakTimeEn: "Thu 19:00 (+38%)",
    peakTimeEs: "Jue 19:00 (+38%)",
  },
  instagram: {
    views: "54.1K",
    delta: "+22%",
    subEn: "Instagram · 2 Auto-DM Flows live",
    subEs: "Instagram · 2 Auto-DM Flows activos",
    peakPrefixEn: "Reels peak:",
    peakPrefixEs: "Pico en Reels:",
    peakTimeEn: "Thu 19:30 (+29%)",
    peakTimeEs: "Jue 19:30 (+29%)",
  },
  youtube: {
    views: "31.2K",
    delta: "+18%",
    subEn: "YouTube Shorts · Synced live",
    subEs: "YouTube Shorts · Sync en vivo",
    peakPrefixEn: "Shorts peak:",
    peakPrefixEs: "Pico en Shorts:",
    peakTimeEn: "Fri 18:00 (+21%)",
    peakTimeEs: "Vie 18:00 (+21%)",
  },
  facebook: {
    views: "16.5K",
    delta: "+11%",
    subEn: "Facebook Reels · Cross-post ready",
    subEs: "Facebook Reels · Publicación cruzada",
    peakPrefixEn: "Reels peak:",
    peakPrefixEs: "Pico en Reels:",
    peakTimeEn: "Sat 12:00 (+16%)",
    peakTimeEs: "Sáb 12:00 (+16%)",
  },
};

const CHANNELS: readonly { id: CreatorSocialId; name: string }[] = [
  { id: "tiktok", name: "TikTok" },
  { id: "instagram", name: "Instagram" },
  { id: "youtube", name: "YouTube" },
  { id: "facebook", name: "Facebook" },
];

const CLIP_PRESETS = [
  {
    id: "clip-fit",
    brand: "Kora Fit",
    labelEn: "Fitness reel",
    labelEs: "Reel fitness",
    thumb: "/creators/reel-fitness.jpg",
  },
  {
    id: "clip-prod",
    brand: "Orbit Notes",
    labelEn: "App demo",
    labelEs: "Demo de app",
    thumb: "/creators/reel-productivity.jpg",
  },
  {
    id: "clip-skin",
    brand: "Luma Glow",
    labelEn: "Skincare cut",
    labelEs: "Clip skincare",
    thumb: "/creators/reel-skincare.jpg",
  },
] as const;

const AI_HOOKS = {
  en: [
    "3 tiny 30-second habits that save me 2 hours every week (comment GUIDE for the link)",
    "Stop scrolling if your skincare pills under makeup. Here is the 1-step fix I tested for 14 days.",
    "POV: You finally turn messy lecture notes into flashcards in one tap.",
  ],
  es: [
    "3 cambios de 30 segundos en mi rutina que ahorran 2 horas cada semana (comenta GUÍA para el link)",
    "Deja de scrollear si tu bloqueador se hace rollitos. Esta es la solución que probé 14 días.",
    "POV: Por fin conviertes tus apuntes desordenados en tarjetas de estudio con 1 toque.",
  ],
} as const;

const COMPOSER_SLOTS = [
  {
    id: "thu-19",
    time: "19:00",
    dayGroupEn: "Today · Thu, Dec 25",
    dayGroupEs: "Hoy · Jue 25 dic",
    dayEn: "Today",
    dayEs: "Hoy",
    tagEn: "Best time",
    tagEs: "Mejor hora",
    isBestTime: true,
  },
  {
    id: "thu-21",
    time: "21:00",
    dayGroupEn: "Today · Thu, Dec 25",
    dayGroupEs: "Hoy · Jue 25 dic",
    dayEn: "Today",
    dayEs: "Hoy",
    tagEn: "Recommended",
    tagEs: "Recomendado",
    isBestTime: true,
  },
  {
    id: "fri-18",
    time: "18:00",
    dayGroupEn: "Tomorrow · Fri, Dec 26",
    dayGroupEs: "Mañana · Vie 26 dic",
    dayEn: "Tomorrow",
    dayEs: "Mañana",
    tagEn: "Standard",
    tagEs: "Estándar",
    isBestTime: false,
  },
] as const;

function useWorkspaceProfile() {
  return useSyncExternalStore(
    subscribeWorkspaceProfile,
    readWorkspaceProfile,
    () => DEFAULT_WORKSPACE_PROFILE,
  );
}

export function CreatorDashboard() {
  const profile = useWorkspaceProfile();
  const [locale] = useLocale();
  const es = locale === "es";

  const [channelFilter, setChannelFilter] = useState<ChannelFilter>("all");
  const [channelPickerOpen, setChannelPickerOpen] = useState(false);
  const channelPickerRef = useRef<HTMLDivElement>(null);
  const [queue, setQueue] = useState<QueueItem[]>(INITIAL_QUEUE);
  const [copiedKey, setCopiedKey] = useState<"kit" | "code" | null>(null);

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

  // Buffer-style Quick Post Composer modal (with smooth open & close animation)
  const [composerOpen, setComposerOpen] = useState(false);
  const [composerClosing, setComposerClosing] = useState(false);
  const [recentPostId, setRecentPostId] = useState<string | null>(null);
  const [draftCaption, setDraftCaption] = useState("");
  const [hookIndex, setHookIndex] = useState(0);
  const [draftClipId, setDraftClipId] =
    useState<(typeof CLIP_PRESETS)[number]["id"]>("clip-fit");
  const [draftChannels, setDraftChannels] = useState<CreatorSocialId[]>([
    "tiktok",
    "instagram",
  ]);
  const [draftSlotId, setDraftSlotId] =
    useState<(typeof COMPOSER_SLOTS)[number]["id"]>("thu-19");

  function closeComposer() {
    if (!composerOpen || composerClosing) return;
    setComposerClosing(true);
    window.setTimeout(() => {
      setComposerOpen(false);
      setComposerClosing(false);
    }, 180);
  }

  useEffect(() => {
    if (!composerOpen) return;
    function onKeyDown(e: KeyboardEvent) {
      if (e.key === "Escape") {
        setComposerClosing(true);
        window.setTimeout(() => {
          setComposerOpen(false);
          setComposerClosing(false);
        }, 180);
      }
    }
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, [composerOpen]);

  const firstName = profile.creatorName.split(" ")[0] || profile.creatorName;
  const stats = CHANNEL_STATS[channelFilter];

  const visibleQueue =
    channelFilter === "all"
      ? queue
      : queue.filter((item) => item.channels.includes(channelFilter));

  const groupedQueue: { label: string; items: QueueItem[] }[] = [];
  for (const item of visibleQueue) {
    const label = es ? item.dayGroupEs : item.dayGroupEn;
    const existing = groupedQueue.find((g) => g.label === label);
    if (existing) {
      existing.items.push(item);
    } else {
      groupedQueue.push({ label, items: [item] });
    }
  }

  function openComposer(
    slotId: (typeof COMPOSER_SLOTS)[number]["id"] = "thu-19",
  ) {
    setComposerClosing(false);
    setDraftSlotId(slotId);
    if (channelFilter !== "all") {
      setDraftChannels([channelFilter]);
    } else {
      setDraftChannels(["tiktok", "instagram"]);
    }
    setComposerOpen(true);
  }

  function toggleDraftChannel(id: CreatorSocialId) {
    setDraftChannels((prev) =>
      prev.includes(id)
        ? prev.length > 1
          ? prev.filter((c) => c !== id)
          : prev
        : [...prev, id],
    );
  }

  function suggestAiHook() {
    const bank = es ? AI_HOOKS.es : AI_HOOKS.en;
    setDraftCaption(bank[hookIndex % bank.length]);
    setHookIndex((prev) => prev + 1);
  }

  function appendTags() {
    const tagStr = "#ugc #creator #onset";
    setDraftCaption((prev) =>
      prev.includes("#ugc")
        ? prev
        : prev.trim()
          ? `${prev.trim()} ${tagStr}`
          : tagStr,
    );
  }

  function handleAddToQueue(e: FormEvent) {
    e.preventDefault();
    const caption = draftCaption.trim();
    if (!caption) return;
    const slot =
      COMPOSER_SLOTS.find((s) => s.id === draftSlotId) ?? COMPOSER_SLOTS[0];
    const clip =
      CLIP_PRESETS.find((c) => c.id === draftClipId) ?? CLIP_PRESETS[0];
    const newItem: QueueItem = {
      id: `q-${Date.now()}`,
      dayGroupEn: slot.dayGroupEn,
      dayGroupEs: slot.dayGroupEs,
      time: slot.time,
      isBestTime: slot.isBestTime,
      titleEn: caption,
      titleEs: caption,
      brand: clip.brand,
      channels: draftChannels,
      thumb: clip.thumb,
    };
    setQueue((prev) => [newItem, ...prev]);
    setRecentPostId(newItem.id);
    window.setTimeout(() => setRecentPostId(null), 2200);
    setDraftCaption("");
    closeComposer();
  }

  function copyValue(kind: "kit" | "code", text: string) {
    if (typeof navigator !== "undefined" && navigator.clipboard) {
      navigator.clipboard.writeText(text).catch(() => {});
    }
    setCopiedKey(kind);
    window.setTimeout(() => setCopiedKey(null), 1600);
  }

  const activeSlot =
    COMPOSER_SLOTS.find((s) => s.id === draftSlotId) ?? COMPOSER_SLOTS[0];

  const activeChannelObj =
    channelFilter === "all"
      ? null
      : (CHANNELS.find((c) => c.id === channelFilter) ?? null);

  return (
    <div className={styles.dashboard}>
      {/* Compact Header with Animated Channel Picker + Media Kit + New Post */}
      <header className={styles.header}>
        <div className={styles.headerText}>
          <h1>{es ? `Hola, ${firstName}` : `Welcome back, ${firstName}`}</h1>
          <p className={styles.headerSub}>
            <span className={styles.headerHandle}>@{profile.creatorHandle}</span>
            <span className={styles.metaDot} aria-hidden="true">
              ·
            </span>
            <span>{es ? stats.peakPrefixEs : stats.peakPrefixEn}</span>{" "}
            <strong className={styles.headerPeakVal}>
              {es ? stats.peakTimeEs : stats.peakTimeEn}
            </strong>
          </p>
        </div>

        <div className={styles.headerActions}>
          {/* Animated Channel Filter Picker */}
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
                <Layers size={15} className={styles.allIcon} aria-hidden="true" />
              )}
              <span>
                {activeChannelObj
                  ? activeChannelObj.name
                  : es
                    ? "Todos los canales"
                    : "All channels"}
              </span>
              <span className={styles.pickerCount}>{visibleQueue.length}</span>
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
                  <span className={styles.pickerOptionBadge}>{queue.length}</span>
                  {channelFilter === "all" && (
                    <Check size={14} strokeWidth={2.8} aria-hidden="true" />
                  )}
                </span>
              </button>

              <div className={styles.pickerDivider} role="separator" />

              {CHANNELS.map((ch) => {
                const active = channelFilter === ch.id;
                const count = queue.filter((q) =>
                  q.channels.includes(ch.id),
                ).length;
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
                      <span className={styles.pickerOptionBadge}>{count}</span>
                      {active && (
                        <Check size={14} strokeWidth={2.8} aria-hidden="true" />
                      )}
                    </span>
                  </button>
                );
              })}
            </div>
          </div>

          <Link
            href="/creator/daniela-ugc"
            target="_blank"
            className={styles.ghostBtn}
          >
            <span>Media Kit</span>
            <ArrowUpRight size={15} />
          </Link>
          <button
            type="button"
            onClick={() => openComposer("thu-19")}
            className={styles.primaryBtn}
          >
            <Plus size={16} strokeWidth={2.4} />
            <span>{es ? "Nueva publicación" : "New post"}</span>
          </button>
        </div>
      </header>

      {/* 3 Slim Horizontal KPI Cards */}
      <section
        className={styles.kpiCards}
        aria-label="Overview metrics"
      >
        <article className={`${styles.kpiCard} ${styles.kpiCardBlue}`}>
          <span className={`${styles.kpiIcon} ${styles.kpiIconBlue}`}>
            <TrendingUp size={17} />
          </span>
          <div className={styles.kpiBody}>
            <div className={styles.kpiTopLine}>
              <span className={styles.metricLabel}>
                {es ? "Vistas (30 días)" : "Views (30d)"}
              </span>
              <span className={styles.deltaPill}>{stats.delta}</span>
            </div>
            <div className={styles.metricValRow}>
              <strong>
                <AnimatedNumber
                  value={parseFloat(stats.views)}
                  format={(n) => `${n.toFixed(1)}K`}
                />
              </strong>
              <svg
                className={styles.miniSpark}
                viewBox="0 0 64 20"
                fill="none"
                aria-hidden="true"
              >
                <path
                  d="M2 16L12 13.5L22 14.8L34 9L46 10.2L56 4.5L62 2.5"
                  stroke="#2948E8"
                  strokeWidth="2"
                  strokeLinecap="round"
                  strokeLinejoin="round"
                />
              </svg>
            </div>
            <span className={styles.metricSub}>
              {es ? stats.subEs : stats.subEn}
            </span>
          </div>
        </article>

        <article className={`${styles.kpiCard} ${styles.kpiCardIndigo}`}>
          <span className={`${styles.kpiIcon} ${styles.kpiIconIndigo}`}>
            <CalendarDays size={17} />
          </span>
          <div className={styles.kpiBody}>
            <div className={styles.kpiTopLine}>
              <span className={styles.metricLabel}>
                {es ? "En cola esta semana" : "Scheduled"}
              </span>
              <span className={styles.aiPill}>
                <Sparkles size={10} />
                <span>{es ? "Pico IA" : "AI Peak"}</span>
              </span>
            </div>
            <div className={styles.metricValRow}>
              <strong>
                <AnimatedNumber
                  value={visibleQueue.length}
                  format={(n) => `${Math.round(n)}`}
                  duration={260}
                />
              </strong>
              <span className={styles.kpiUnit}>
                {es ? "publicaciones" : "posts"}
              </span>
            </div>
            <span className={styles.metricSub}>
              {es ? stats.peakPrefixEs : stats.peakPrefixEn}{" "}
              {es ? stats.peakTimeEs : stats.peakTimeEn}
            </span>
          </div>
        </article>

        <article className={`${styles.kpiCard} ${styles.kpiCardGreen}`}>
          <span className={`${styles.kpiIcon} ${styles.kpiIconGreen}`}>
            <ShieldCheck size={17} />
          </span>
          <div className={styles.kpiBody}>
            <div className={styles.kpiTopLine}>
              <span className={styles.metricLabel}>
                {es ? "Próximo pago" : "Next payout"}
              </span>
              <span className={styles.day9Pill}>
                {es ? "Día 9" : "Day 9"}
              </span>
            </div>
            <div className={styles.metricValRow}>
              <strong>$228</strong>
              <span className={styles.kpiUnit}>USD</span>
            </div>
            <span className={styles.metricSub}>
              {es ? "En 4 días · 0% comisión" : "In 4 days · 0% fee"}
            </span>
          </div>
        </article>
      </section>

      {/* Clean 2-Column Buffer Workspace (66% Queue / 34% Action Rail) */}
      <div className={styles.grid}>
        <section className={styles.queueColumn}>
          <div className={styles.sectionHead}>
            <h2>{es ? "Próximas publicaciones" : "Upcoming queue"}</h2>
            <Link href="/app/creator/calendar" className={styles.textLink}>
              <CalendarDays size={15} />
              <span>{es ? "Ver calendario" : "Calendar view"}</span>
            </Link>
          </div>

          <div className={styles.queueGroups}>
            {groupedQueue.map((group) => (
              <div key={group.label} className={styles.dayGroup}>
                <h3 className={styles.dayHeading}>{group.label}</h3>
                <div className={styles.dayList}>
                  {group.items.map((item) => (
                    <Link
                      key={item.id}
                      href="/app/creator/calendar"
                      className={[
                        styles.postCard,
                        recentPostId === item.id ? styles.postCardNew : "",
                      ]
                        .filter(Boolean)
                        .join(" ")}
                    >
                      <Image
                        src={item.thumb}
                        alt={item.brand}
                        width={48}
                        height={60}
                        className={styles.postThumb}
                      />
                      <div className={styles.postBody}>
                        <p className={styles.postCaption}>
                          {es ? item.titleEs : item.titleEn}
                        </p>
                        <div className={styles.postMeta}>
                          <span className={styles.postTime}>
                            <Clock3 size={12} />
                            <span>{item.time}</span>
                          </span>
                          <span className={styles.metaDot} aria-hidden="true">
                            ·
                          </span>
                          <span className={styles.postBrand}>{item.brand}</span>
                          {item.isBestTime && (
                            <span className={styles.bestTimeLabel}>
                              <Sparkles size={10} />
                              <span>{es ? "Mejor hora" : "Best time"}</span>
                            </span>
                          )}
                        </div>
                      </div>

                      <div className={styles.postRight}>
                        <div className={styles.postIcons}>
                          {item.channels.map((ch) => (
                            <PlatformMark key={ch} platform={ch} size={16} />
                          ))}
                        </div>
                        <ArrowRight size={15} className={styles.rowArrow} />
                      </div>
                    </Link>
                  ))}
                </div>
              </div>
            ))}

            <button
              type="button"
              onClick={() => openComposer("thu-21")}
              className={styles.emptySlotBtn}
            >
              <span className={styles.emptySlotLeft}>
                <span className={styles.emptySlotIcon}>
                  <Plus size={14} />
                </span>
                <span className={styles.emptySlotCopy}>
                  {es ? "Agregar publicación para " : "Add a post for "}
                  <strong>{es ? "Hoy 21:00" : "Today 21:00"}</strong>
                </span>
              </span>
              <span className={styles.emptySlotPill}>
                <Sparkles size={11} />
                <span>{es ? "Horario IA" : "AI recommended"}</span>
              </span>
            </button>
          </div>
        </section>

        <aside className={styles.railColumn}>
          <section className={styles.railCard}>
            <div className={styles.railCardHead}>
              <h2>{es ? "Pendientes de hoy" : "Needs attention"}</h2>
            </div>

            <div className={styles.actionList}>
              <Link href="/app/creator/submissions" className={styles.actionRow}>
                <span className={`${styles.actionIcon} ${styles.iconBlue}`}>
                  <UploadCloud size={16} />
                </span>
                <div className={styles.actionCopy}>
                  <strong>
                    {es ? "Orbit Notes · Subir V2" : "Orbit Notes · Upload V2"}
                  </strong>
                  <span>
                    {es ? "#Ad en 0:00 · $240" : "#Ad at 0:00 · $240"}
                  </span>
                </div>
                <ArrowRight size={15} className={styles.rowArrow} />
              </Link>

              <Link href="/app/creator/inbox" className={styles.actionRow}>
                <span className={`${styles.actionIcon} ${styles.iconGreen}`}>
                  <Inbox size={16} />
                </span>
                <div className={styles.actionCopy}>
                  <strong>
                    {es ? "3 mensajes sin leer" : "3 unread messages"}
                  </strong>
                  <span>
                    {es
                      ? "Instagram y TikTok · 3 Flows activos"
                      : "Instagram & TikTok · 3 live Flows"}
                  </span>
                </div>
                <ArrowRight size={15} className={styles.rowArrow} />
              </Link>

              <Link
                href="/app/creator/opportunities"
                className={styles.actionRow}
              >
                <span className={`${styles.actionIcon} ${styles.iconViolet}`}>
                  <Sparkles size={16} />
                </span>
                <div className={styles.actionCopy}>
                  <strong>
                    {es ? "3 invitaciones a briefs" : "3 new brief invites"}
                  </strong>
                  <span>
                    {es ? "Hasta $500/mes + vistas" : "Up to $500/mo + views"}
                  </span>
                </div>
                <ArrowRight size={15} className={styles.rowArrow} />
              </Link>
            </div>
          </section>

          <section className={styles.railCard}>
            <div className={styles.railCardHead}>
              <h2>{es ? "Tu enlace en bio" : "Your link in bio"}</h2>
              <Link
                href="/creator/daniela-ugc"
                target="_blank"
                className={styles.tinyLink}
              >
                <span>{es ? "Abrir" : "Open"}</span>
                <ArrowUpRight size={13} />
              </Link>
            </div>

            <div className={styles.shareRow}>
              <span className={styles.shareText}>
                onset.so/{profile.creatorHandle}
              </span>
              <button
                type="button"
                onClick={() =>
                  copyValue("kit", `https://onset.so/${profile.creatorHandle}`)
                }
                className={styles.iconCopyBtn}
                aria-label={es ? "Copiar enlace" : "Copy link"}
              >
                {copiedKey === "kit" ? <Check size={14} /> : <Copy size={14} />}
              </button>
            </div>

            <button
              type="button"
              onClick={() =>
                copyValue(
                  "code",
                  `ONSET-${profile.creatorHandle.toUpperCase()}`,
                )
              }
              className={styles.codeStrip}
            >
              <span>
                {es ? "Código de marca:" : "Brand code:"}{" "}
                <strong>ONSET-{profile.creatorHandle.toUpperCase()}</strong>
              </span>
              <span className={styles.codeStripAction}>
                {copiedKey === "code"
                  ? es
                    ? "Copiado"
                    : "Copied"
                  : es
                    ? "Copiar"
                    : "Copy"}
              </span>
            </button>
          </section>
        </aside>
      </div>

      {/* Elevated Buffer × Onset Studio Post Composer Modal */}
      {composerOpen && (
        <div
          className={[
            styles.modalBackdrop,
            composerClosing ? styles.modalBackdropClosing : "",
          ]
            .filter(Boolean)
            .join(" ")}
          role="dialog"
          aria-modal="true"
          aria-labelledby="quick-composer-title"
          onClick={(e) => {
            if (e.target === e.currentTarget) closeComposer();
          }}
        >
          <form
            onSubmit={handleAddToQueue}
            className={[
              styles.composerModal,
              composerClosing ? styles.composerModalClosing : "",
            ]
              .filter(Boolean)
              .join(" ")}
          >
            {/* Refined Soft-Sky Modal Header */}
            <div className={styles.composerHead}>
              <div className={styles.composerHeadLead}>
                <span className={styles.composerHeadIcon} aria-hidden="true">
                  <Clapperboard size={18} />
                </span>
                <div>
                  <h2 id="quick-composer-title">
                    {es ? "Nueva publicación" : "Create post"}
                  </h2>
                  <span>
                    {es
                      ? `Publicando como @${profile.creatorHandle}`
                      : `Publishing as @${profile.creatorHandle}`}
                  </span>
                </div>
              </div>
              <CloseButton
                onClick={closeComposer}
                label={es ? "Cerrar" : "Close"}
              />
            </div>

            <div className={styles.composerBody}>
              {/* 1. Uniform 4-Column Channel Selector */}
              <div className={styles.composerSection}>
                <div className={styles.composerLabelRow}>
                  <span className={styles.composerLabel}>
                    {es ? "Publicar en" : "Publish to"}
                  </span>
                  <span className={styles.composerCount}>
                    {draftChannels.length}/4 {es ? "activas" : "selected"}
                  </span>
                </div>
                <div className={styles.composerChannelsGrid}>
                  {CHANNELS.map((ch) => {
                    const on = draftChannels.includes(ch.id);
                    return (
                      <button
                        key={ch.id}
                        type="button"
                        onClick={() => toggleDraftChannel(ch.id)}
                        className={[
                          styles.composerChTile,
                          on ? styles.composerChTileOn : "",
                        ]
                          .filter(Boolean)
                          .join(" ")}
                      >
                        <PlatformMark platform={ch.id} size={20} />
                        <span>{ch.name}</span>
                        {on && (
                          <span className={styles.chCheckDot} aria-hidden="true">
                            <Check size={10} strokeWidth={3} />
                          </span>
                        )}
                      </button>
                    );
                  })}
                </div>
              </div>

              {/* 2. Unified Composer Surface (Clip Cover + Caption + Embedded AI Toolbar) */}
              <div className={styles.composerSection}>
                <label htmlFor="quick-caption" className={styles.composerLabel}>
                  {es ? "Clip y caption" : "Clip & caption"}
                </label>
                <div className={styles.composerBox}>
                  <div className={styles.clipPickerRow}>
                    {CLIP_PRESETS.map((clip) => {
                      const active = clip.id === draftClipId;
                      return (
                        <button
                          key={clip.id}
                          type="button"
                          onClick={() => setDraftClipId(clip.id)}
                          className={[
                            styles.clipChip,
                            active ? styles.clipChipActive : "",
                          ]
                            .filter(Boolean)
                            .join(" ")}
                        >
                          <Image
                            src={clip.thumb}
                            alt={clip.brand}
                            width={24}
                            height={28}
                            className={styles.clipMiniThumb}
                          />
                          <span>{es ? clip.labelEs : clip.labelEn}</span>
                        </button>
                      );
                    })}
                  </div>

                  <textarea
                    id="quick-caption"
                    rows={3}
                    value={draftCaption}
                    onChange={(e) => setDraftCaption(e.target.value)}
                    placeholder={
                      es
                        ? "Escribe tu hook de los primeros 3 segundos o caption..."
                        : "Write your first 3-second hook or caption..."
                    }
                    className={styles.composerTextarea}
                  />

                  <div className={styles.composerToolbar}>
                    <div className={styles.composerToolbarLeft}>
                      <button
                        type="button"
                        onClick={suggestAiHook}
                        className={styles.aiAssistBtn}
                      >
                        <Sparkles size={13} />
                        <span>
                          {es ? "Sugerir hook IA" : "Suggest AI hook"}
                        </span>
                      </button>
                      <button
                        type="button"
                        onClick={appendTags}
                        className={styles.toolChipBtn}
                      >
                        <Hash size={13} />
                        <span>{es ? "Etiquetas" : "Tags"}</span>
                      </button>
                    </div>
                    <span className={styles.charCount}>
                      {draftCaption.length} / 2200
                    </span>
                  </div>
                </div>
              </div>

              {/* 3. Uniform 3-Column Schedule Cards (Never wraps awkwardly) */}
              <div className={styles.composerSection}>
                <span className={styles.composerLabel}>
                  {es ? "Horario programado" : "Schedule slot"}
                </span>
                <div className={styles.slotGrid}>
                  {COMPOSER_SLOTS.map((slot) => {
                    const active = draftSlotId === slot.id;
                    return (
                      <button
                        key={slot.id}
                        type="button"
                        onClick={() => setDraftSlotId(slot.id)}
                        className={[
                          styles.slotCard,
                          active ? styles.slotCardActive : "",
                        ]
                          .filter(Boolean)
                          .join(" ")}
                      >
                        <span className={styles.slotDay}>
                          {es ? slot.dayEs : slot.dayEn}
                        </span>
                        <strong className={styles.slotTime}>{slot.time}</strong>
                        <span
                          className={[
                            styles.slotTag,
                            slot.isBestTime ? styles.slotTagBest : "",
                          ]
                            .filter(Boolean)
                            .join(" ")}
                        >
                          {es ? slot.tagEs : slot.tagEn}
                        </span>
                      </button>
                    );
                  })}
                </div>
              </div>
            </div>

            {/* Clean Tinted Modal Footer */}
            <div className={styles.composerFoot}>
              <span className={styles.composerSummary}>
                <Clock3 size={14} />
                <span>
                  {draftChannels.length} {es ? "redes" : "channels"} ·{" "}
                  {es ? activeSlot.dayEs : activeSlot.dayEn} {activeSlot.time}
                </span>
              </span>

              <div className={styles.composerFootBtns}>
                <button
                  type="button"
                  onClick={closeComposer}
                  className={styles.ghostBtn}
                >
                  {es ? "Cancelar" : "Cancel"}
                </button>
                <button
                  type="submit"
                  disabled={!draftCaption.trim()}
                  className={styles.scheduleSubmitBtn}
                >
                  <span>{es ? "Programar clip" : "Schedule post"}</span>
                  <ArrowRight size={15} className={styles.limeArrow} />
                </button>
              </div>
            </div>
          </form>
        </div>
      )}
    </div>
  );
}
