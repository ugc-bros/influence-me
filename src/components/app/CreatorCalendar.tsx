"use client";

import {
  useEffect,
  useMemo,
  useRef,
  useState,
  useSyncExternalStore,
  type DragEvent,
  type FormEvent,
} from "react";
import Image from "next/image";
import Link from "next/link";
import {
  AlertCircle,
  ArrowRight,
  ArrowUpRight,
  CalendarDays,
  CalendarRange,
  Check,
  CheckCircle2,
  ChevronDown,
  ChevronLeft,
  ChevronRight,
  Clapperboard,
  Clock3,
  FileText,
  Hash,
  Layers,
  List,
  Plus,
  Sparkles,
  Trash2,
} from "lucide-react";
import { useLocale } from "@/lib/i18n";
import {
  DEFAULT_WORKSPACE_PROFILE,
  readWorkspaceProfile,
  subscribeWorkspaceProfile,
  type CreatorSocialId,
} from "@/lib/workspace-preview";
import { PlatformMark } from "@/components/ui/PlatformIcons";
import { CloseButton, SegmentedControl } from "@/components/ui";
import styles from "./CreatorCalendar.module.css";

type ChannelFilter = "all" | CreatorSocialId;
type ViewMode = "week" | "month" | "queue";
type PostStatus = "published" | "ready" | "attention" | "queued";

interface CalendarPost {
  id: string;
  dateKey: string; // YYYY-MM-DD
  slotHour: number; // 9 | 12 | 15 | 18 | 20 | 22
  time: string;
  channels: CreatorSocialId[];
  brand: string;
  thumb: string;
  titleEn: string;
  titleEs: string;
  status: PostStatus;
  views?: string;
  noteEn: string;
  noteEs: string;
}

interface DraftPost {
  id: string;
  brand: string;
  thumb: string;
  channels: CreatorSocialId[];
  titleEn: string;
  titleEs: string;
  noteEn: string;
  noteEs: string;
}

const CHANNELS: readonly { id: CreatorSocialId; name: string }[] = [
  { id: "tiktok", name: "TikTok" },
  { id: "instagram", name: "Instagram" },
  { id: "youtube", name: "YouTube" },
  { id: "facebook", name: "Facebook" },
];

const TIME_SLOTS = [
  { hour: 9, label: "09:00", tagEn: "Morning", tagEs: "Mañana" },
  { hour: 12, label: "12:00", tagEn: "Midday", tagEs: "Mediodía" },
  { hour: 15, label: "15:00", tagEn: "Afternoon", tagEs: "Tarde" },
  { hour: 18, label: "18:00", tagEn: "Evening", tagEs: "Tarde-noche" },
  { hour: 20, label: "20:00", tagEn: "Prime", tagEs: "Horario pico" },
  { hour: 22, label: "22:00", tagEn: "Night", tagEs: "Noche" },
] as const;

const DAY_HEADERS = [
  { shortEn: "Mon", shortEs: "Lun" },
  { shortEn: "Tue", shortEs: "Mar" },
  { shortEn: "Wed", shortEs: "Mié" },
  { shortEn: "Thu", shortEs: "Jue" },
  { shortEn: "Fri", shortEs: "Vie" },
  { shortEn: "Sat", shortEs: "Sáb" },
  { shortEn: "Sun", shortEs: "Dom" },
] as const;

interface WeekDef {
  id: number;
  rangeEn: string;
  rangeEs: string;
  days: readonly {
    dateKey: string;
    num: string;
    monthEn: string;
    monthEs: string;
    isToday?: boolean;
  }[];
}

// Real Dec 2026 weeks (Fri Dec 25, 2026 = Today)
const WEEKS: readonly WeekDef[] = [
  {
    id: 0,
    rangeEn: "Dec 14 - 20, 2026",
    rangeEs: "14 - 20 dic, 2026",
    days: [
      { dateKey: "2026-12-14", num: "14", monthEn: "Dec", monthEs: "dic" },
      { dateKey: "2026-12-15", num: "15", monthEn: "Dec", monthEs: "dic" },
      { dateKey: "2026-12-16", num: "16", monthEn: "Dec", monthEs: "dic" },
      { dateKey: "2026-12-17", num: "17", monthEn: "Dec", monthEs: "dic" },
      { dateKey: "2026-12-18", num: "18", monthEn: "Dec", monthEs: "dic" },
      { dateKey: "2026-12-19", num: "19", monthEn: "Dec", monthEs: "dic" },
      { dateKey: "2026-12-20", num: "20", monthEn: "Dec", monthEs: "dic" },
    ],
  },
  {
    id: 1,
    rangeEn: "Dec 21 - 27, 2026",
    rangeEs: "21 - 27 dic, 2026",
    days: [
      { dateKey: "2026-12-21", num: "21", monthEn: "Dec", monthEs: "dic" },
      { dateKey: "2026-12-22", num: "22", monthEn: "Dec", monthEs: "dic" },
      { dateKey: "2026-12-23", num: "23", monthEn: "Dec", monthEs: "dic" },
      { dateKey: "2026-12-24", num: "24", monthEn: "Dec", monthEs: "dic" },
      {
        dateKey: "2026-12-25",
        num: "25",
        monthEn: "Dec",
        monthEs: "dic",
        isToday: true,
      },
      { dateKey: "2026-12-26", num: "26", monthEn: "Dec", monthEs: "dic" },
      { dateKey: "2026-12-27", num: "27", monthEn: "Dec", monthEs: "dic" },
    ],
  },
  {
    id: 2,
    rangeEn: "Dec 28 - Jan 3",
    rangeEs: "28 dic - 3 ene",
    days: [
      { dateKey: "2026-12-28", num: "28", monthEn: "Dec", monthEs: "dic" },
      { dateKey: "2026-12-29", num: "29", monthEn: "Dec", monthEs: "dic" },
      { dateKey: "2026-12-30", num: "30", monthEn: "Dec", monthEs: "dic" },
      { dateKey: "2026-12-31", num: "31", monthEn: "Dec", monthEs: "dic" },
      { dateKey: "2027-01-01", num: "1", monthEn: "Jan", monthEs: "ene" },
      { dateKey: "2027-01-02", num: "2", monthEn: "Jan", monthEs: "ene" },
      { dateKey: "2027-01-03", num: "3", monthEn: "Jan", monthEs: "ene" },
    ],
  },
];

// Full 5-week December 2026 grid (Mon Nov 30 -> Sun Jan 3)
const MONTH_CELLS: readonly {
  dateKey: string;
  num: string;
  inMonth: boolean;
  isToday?: boolean;
}[] = [
  { dateKey: "2026-11-30", num: "30", inMonth: false },
  { dateKey: "2026-12-01", num: "1", inMonth: true },
  { dateKey: "2026-12-02", num: "2", inMonth: true },
  { dateKey: "2026-12-03", num: "3", inMonth: true },
  { dateKey: "2026-12-04", num: "4", inMonth: true },
  { dateKey: "2026-12-05", num: "5", inMonth: true },
  { dateKey: "2026-12-06", num: "6", inMonth: true },
  { dateKey: "2026-12-07", num: "7", inMonth: true },
  { dateKey: "2026-12-08", num: "8", inMonth: true },
  { dateKey: "2026-12-09", num: "9", inMonth: true },
  { dateKey: "2026-12-10", num: "10", inMonth: true },
  { dateKey: "2026-12-11", num: "11", inMonth: true },
  { dateKey: "2026-12-12", num: "12", inMonth: true },
  { dateKey: "2026-12-13", num: "13", inMonth: true },
  { dateKey: "2026-12-14", num: "14", inMonth: true },
  { dateKey: "2026-12-15", num: "15", inMonth: true },
  { dateKey: "2026-12-16", num: "16", inMonth: true },
  { dateKey: "2026-12-17", num: "17", inMonth: true },
  { dateKey: "2026-12-18", num: "18", inMonth: true },
  { dateKey: "2026-12-19", num: "19", inMonth: true },
  { dateKey: "2026-12-20", num: "20", inMonth: true },
  { dateKey: "2026-12-21", num: "21", inMonth: true },
  { dateKey: "2026-12-22", num: "22", inMonth: true },
  { dateKey: "2026-12-23", num: "23", inMonth: true },
  { dateKey: "2026-12-24", num: "24", inMonth: true },
  { dateKey: "2026-12-25", num: "25", inMonth: true, isToday: true },
  { dateKey: "2026-12-26", num: "26", inMonth: true },
  { dateKey: "2026-12-27", num: "27", inMonth: true },
  { dateKey: "2026-12-28", num: "28", inMonth: true },
  { dateKey: "2026-12-29", num: "29", inMonth: true },
  { dateKey: "2026-12-30", num: "30", inMonth: true },
  { dateKey: "2026-12-31", num: "31", inMonth: true },
  { dateKey: "2027-01-01", num: "1", inMonth: false },
  { dateKey: "2027-01-02", num: "2", inMonth: false },
  { dateKey: "2027-01-03", num: "3", inMonth: false },
];

// Metricool-inspired live audience heatmap matrix: [slotIdx 0..5][dayIdx 0..6] -> 0..100
const HEATMAP: Record<ChannelFilter, readonly (readonly number[])[]> = {
  all: [
    [22, 30, 26, 35, 40, 48, 42], // 09:00
    [45, 58, 52, 62, 68, 86, 72], // 12:00
    [38, 44, 48, 55, 60, 65, 58], // 15:00
    [76, 92, 74, 88, 96, 78, 90], // 18:00
    [68, 84, 72, 94, 88, 70, 82], // 20:00
    [32, 38, 34, 46, 54, 48, 36], // 22:00
  ],
  tiktok: [
    [18, 24, 22, 28, 35, 45, 38],
    [48, 55, 50, 64, 70, 92, 76],
    [42, 46, 52, 58, 66, 72, 60],
    [74, 88, 70, 90, 98, 80, 86],
    [82, 90, 78, 96, 92, 74, 92],
    [52, 56, 48, 68, 72, 62, 50],
  ],
  instagram: [
    [30, 38, 34, 42, 46, 52, 48],
    [54, 68, 60, 66, 74, 82, 74],
    [40, 48, 46, 52, 58, 60, 56],
    [80, 94, 76, 92, 94, 74, 88],
    [62, 78, 66, 86, 80, 64, 76],
    [24, 28, 26, 36, 40, 38, 28],
  ],
  youtube: [
    [20, 26, 24, 30, 34, 58, 62],
    [38, 44, 46, 50, 60, 84, 82],
    [52, 60, 58, 68, 82, 78, 74],
    [72, 78, 74, 88, 94, 76, 84],
    [64, 70, 68, 82, 86, 68, 72],
    [30, 34, 32, 40, 48, 44, 34],
  ],
  facebook: [
    [34, 42, 38, 44, 48, 56, 54],
    [62, 74, 66, 70, 76, 90, 84],
    [48, 54, 52, 58, 62, 68, 64],
    [68, 86, 64, 78, 82, 72, 86],
    [46, 56, 48, 62, 58, 50, 56],
    [18, 22, 20, 26, 28, 26, 20],
  ],
};

const INITIAL_POSTS: CalendarPost[] = [
  // Earlier in December (gives Month view realistic cadence)
  {
    id: "cal-early-1",
    dateKey: "2026-12-03",
    slotHour: 18,
    time: "18:00",
    channels: ["tiktok", "instagram"],
    brand: "Kora Fit",
    thumb: "/creators/reel-fitness.jpg",
    titleEn: "Morning warm-up flow (60s)",
    titleEs: "Calentamiento matutino (60 s)",
    status: "published",
    views: "28.1K",
    noteEn: "Published and verified. Strong early-month save rate.",
    noteEs: "Publicado y verificado. Alto nivel de guardados.",
  },
  {
    id: "cal-early-2",
    dateKey: "2026-12-06",
    slotHour: 12,
    time: "12:00",
    channels: ["instagram", "facebook"],
    brand: "Luma Glow",
    thumb: "/creators/reel-skincare.jpg",
    titleEn: "Glass skin SPF layering test",
    titleEs: "Prueba SPF efecto glass skin",
    status: "published",
    views: "21.3K",
    noteEn: "Verified across Reels & Facebook.",
    noteEs: "Verificado en Reels y Facebook.",
  },
  {
    id: "cal-early-3",
    dateKey: "2026-12-10",
    slotHour: 18,
    time: "18:30",
    channels: ["youtube", "tiktok"],
    brand: "Orbit Notes",
    thumb: "/creators/reel-productivity.jpg",
    titleEn: "Exam week voice-note workflow",
    titleEs: "Flujo de notas para exámenes",
    status: "published",
    views: "18.7K",
    noteEn: "Auto-synced via YouTube Shorts & TikTok.",
    noteEs: "Sincronizado en YouTube Shorts y TikTok.",
  },
  {
    id: "cal-early-4",
    dateKey: "2026-12-12",
    slotHour: 18,
    time: "18:00",
    channels: ["instagram", "tiktok"],
    brand: "Kora Fit",
    thumb: "/creators/reel-fitness.jpg",
    titleEn: "Weekend run cooldown stretch",
    titleEs: "Estiramiento post-carrera",
    status: "published",
    views: "26.4K",
    noteEn: "Counts toward monthly Kora Fit cadence.",
    noteEs: "Suma a tu cuota mensual con Kora Fit.",
  },
  // Previous week (visible in Month view & Prev week)
  {
    id: "cal-prev-1",
    dateKey: "2026-12-16",
    slotHour: 18,
    time: "18:00",
    channels: ["tiktok", "instagram"],
    brand: "Kora Fit",
    thumb: "/creators/reel-fitness.jpg",
    titleEn: "5-min desk mobility stretch",
    titleEs: "Estiramiento de escritorio en 5 min",
    status: "published",
    views: "31.4K",
    noteEn: "Published & synced. Top retention clip of the week.",
    noteEs: "Publicado y sincronizado. Clip con mayor retención de la semana.",
  },
  {
    id: "cal-prev-2",
    dateKey: "2026-12-18",
    slotHour: 18,
    time: "18:30",
    channels: ["instagram", "youtube"],
    brand: "Luma Glow",
    thumb: "/creators/reel-skincare.jpg",
    titleEn: "Winter barrier repair routine",
    titleEs: "Rutina de barrera hidratante",
    status: "published",
    views: "19.8K",
    noteEn: "Verified via Instagram Reels & Shorts sync.",
    noteEs: "Verificado en Instagram Reels y Shorts.",
  },
  // Current week (Dec 21 - 27, 2026, Fri Dec 25 = Today)
  {
    id: "cal-1",
    dateKey: "2026-12-21",
    slotHour: 18,
    time: "18:00",
    channels: ["tiktok", "instagram"],
    brand: "Kora Fit",
    thumb: "/creators/reel-fitness.jpg",
    titleEn: "Post-run recovery stretch routine",
    titleEs: "Rutina de estiramiento post-carrera",
    status: "published",
    views: "24.6K",
    noteEn:
      "Verified via TikTok & IG auto-sync. Counts toward your monthly Kora Fit cadence.",
    noteEs:
      "Verificado por sincronización automática. Suma a tu cuota mensual con Kora Fit.",
  },
  {
    id: "cal-2",
    dateKey: "2026-12-22",
    slotHour: 18,
    time: "18:30",
    channels: ["instagram", "facebook"],
    brand: "Orbit Notes",
    thumb: "/creators/reel-productivity.jpg",
    titleEn: "3 study hacks for messy voice notes",
    titleEs: "3 trucos de estudio con notas de voz",
    status: "published",
    views: "16.2K",
    noteEn:
      "Cross-posted to Reels & Facebook. #Ad disclosure and walkthrough verified.",
    noteEs:
      "Publicado en Reels y Facebook. Aviso #Ad y demo de la app verificados.",
  },
  {
    id: "cal-3",
    dateKey: "2026-12-24",
    slotHour: 20,
    time: "20:00",
    channels: ["youtube", "facebook"],
    brand: "Parlate",
    thumb: "/creators/reel-productivity.jpg",
    titleEn: "Meeting recap in 10 seconds (#Ad)",
    titleEs: "Resumen de junta en 10 segundos (#Ad)",
    status: "attention",
    noteEn:
      "AI pre-check flagged missing #Ad disclosure in the opening 3 seconds.",
    noteEs:
      "La revisión IA detectó que falta el aviso #Ad en los primeros 3 segundos.",
  },
  {
    id: "cal-4",
    dateKey: "2026-12-25",
    slotHour: 18,
    time: "18:00",
    channels: ["tiktok", "instagram", "youtube"],
    brand: "Kora Fit",
    thumb: "/creators/reel-fitness.jpg",
    titleEn: "Morning mobility myth bust (3s hook)",
    titleEs: "Mito de movilidad matutina (hook 3 s)",
    status: "ready",
    noteEn:
      "All 5 AI brief checks passed. Ready to publish during your peak evening window.",
    noteEs:
      "5/5 revisiones del brief aprobadas por IA. Listo para salir en tu mejor horario.",
  },
  {
    id: "cal-5",
    dateKey: "2026-12-26",
    slotHour: 12,
    time: "12:00",
    channels: ["tiktok", "instagram"],
    brand: "Luma Glow",
    thumb: "/creators/reel-skincare.jpg",
    titleEn: "Morning SPF routine + Auto-DM keyword",
    titleEs: "Rutina SPF de mañana + Auto-DM",
    status: "ready",
    noteEn:
      "Approved by brand. Auto-DM keyword flow activates automatically on publish.",
    noteEs:
      "Aprobado por la marca. El flujo Auto-DM se activa automáticamente al publicar.",
  },
  {
    id: "cal-6",
    dateKey: "2026-12-27",
    slotHour: 18,
    time: "18:00",
    channels: ["instagram", "tiktok"],
    brand: "Kora Fit",
    thumb: "/creators/reel-fitness.jpg",
    titleEn: "Sunday reset + weekly hydration check",
    titleEs: "Reset de domingo + hidratación semanal",
    status: "queued",
    noteEn:
      "Draft slot reserved in your Sunday peak window. Upload clip anytime.",
    noteEs:
      "Espacio reservado en tu pico de domingo. Sube tu clip cuando quieras.",
  },
  // Next week preview
  {
    id: "cal-next-1",
    dateKey: "2026-12-29",
    slotHour: 18,
    time: "18:00",
    channels: ["tiktok", "youtube"],
    brand: "Orbit Notes",
    thumb: "/creators/reel-productivity.jpg",
    titleEn: "2027 study setup with AI notes",
    titleEs: "Setup de estudio 2027 con notas IA",
    status: "queued",
    noteEn: "Planned for New Year productivity push.",
    noteEs: "Planeado para campaña de productividad de Año Nuevo.",
  },
];

const INITIAL_DRAFTS: DraftPost[] = [
  {
    id: "dr-1",
    brand: "Kora Fit",
    thumb: "/creators/reel-fitness.jpg",
    channels: ["tiktok", "instagram"],
    titleEn: "2-min posture reset between calls",
    titleEs: "Reset de postura de 2 min entre juntas",
    noteEn: "Unscheduled campaign concept ready to drop into any peak slot.",
    noteEs: "Concepto sin fecha listo para arrastrar a cualquier horario pico.",
  },
  {
    id: "dr-2",
    brand: "Luma Glow",
    thumb: "/creators/reel-skincare.jpg",
    channels: ["instagram", "facebook"],
    titleEn: "Travel skincare pouch essentials",
    titleEs: "Básicos de skincare para viaje",
    noteEn: "Hook approved by brand; pick a slot this week.",
    noteEs: "Hook aprobado por la marca; elige un horario esta semana.",
  },
];

const CAMPAIGN_PRESETS = [
  {
    id: "kora",
    brand: "Kora Fit",
    thumb: "/creators/reel-fitness.jpg",
  },
  {
    id: "orbit",
    brand: "Orbit Notes",
    thumb: "/creators/reel-productivity.jpg",
  },
  {
    id: "luma",
    brand: "Luma Glow",
    thumb: "/creators/reel-skincare.jpg",
  },
  {
    id: "parlate",
    brand: "Parlate",
    thumb: "/creators/reel-productivity.jpg",
  },
] as const;

const AI_HOOKS = {
  en: [
    "3 tiny 30-second habits that save me 2 hours every week (comment GUIDE for the link)",
    "Stop scrolling if your SPF pills under makeup. Here is the 1-step fix I tested for 14 days.",
    "POV: You turn messy lecture recordings into clean action notes in one tap.",
  ],
  es: [
    "3 cambios de 30 segundos en mi rutina que ahorran 2 horas cada semana (comenta GUÍA)",
    "Deja de scrollear si tu bloqueador se hace rollitos. Esta solución funcionó 14 días seguidos.",
    "POV: Conviertes grabaciones largas de clase en notas claras con un solo toque.",
  ],
} as const;

const PRECHECK_ITEMS = [
  { id: "hook", labelEn: "Hook < 3s", labelEs: "Hook < 3 s" },
  { id: "ad", labelEn: "#Ad disclosure", labelEs: "Aviso #Ad" },
  { id: "format", labelEn: "9:16 HD", labelEs: "9:16 HD" },
  { id: "product", labelEn: "Product frame", labelEs: "Toma producto" },
  { id: "sync", labelEn: "Auto-sync", labelEs: "Auto-sync" },
] as const;

function useWorkspaceProfile() {
  return useSyncExternalStore(
    subscribeWorkspaceProfile,
    readWorkspaceProfile,
    () => DEFAULT_WORKSPACE_PROFILE,
  );
}

function heatTier(score: number): 0 | 1 | 2 | 3 | 4 {
  if (score >= 90) return 4;
  if (score >= 76) return 3;
  if (score >= 58) return 2;
  if (score >= 40) return 1;
  return 0;
}

function formatDateBadge(dateKey: string, es: boolean) {
  const [, mm, dd] = dateKey.split("-");
  const dayNum = Number(dd);
  const month =
    mm === "01"
      ? es
        ? "ene"
        : "Jan"
      : mm === "11"
        ? es
          ? "nov"
          : "Nov"
        : es
          ? "dic"
          : "Dec";
  const foundWeekDay = WEEKS.flatMap((w) =>
    w.days.map((d, idx) => ({ ...d, idx })),
  ).find((d) => d.dateKey === dateKey);
  if (foundWeekDay) {
    const wd = es
      ? DAY_HEADERS[foundWeekDay.idx].shortEs
      : DAY_HEADERS[foundWeekDay.idx].shortEn;
    return es ? `${wd} ${dayNum} ${month}` : `${wd}, ${month} ${dayNum}`;
  }
  return es ? `${dayNum} ${month}` : `${month} ${dayNum}`;
}

const PHONE_QUERY = "(max-width: 720px)";

function subscribePhone(onChange: () => void) {
  const query = window.matchMedia(PHONE_QUERY);
  query.addEventListener("change", onChange);
  return () => query.removeEventListener("change", onChange);
}

export function CreatorCalendar() {
  const profile = useWorkspaceProfile();
  const [locale] = useLocale();
  const es = locale === "es";

  const [posts, setPosts] = useState<CalendarPost[]>(INITIAL_POSTS);
  const [drafts, setDrafts] = useState<DraftPost[]>(INITIAL_DRAFTS);

  const [channelFilter, setChannelFilter] = useState<ChannelFilter>("all");
  const [channelPickerOpen, setChannelPickerOpen] = useState(false);
  const channelPickerRef = useRef<HTMLDivElement>(null);
  const nextIdRef = useRef(1);

  // The hourly week grid needs width, so phones open on the queue.
  const isPhone = useSyncExternalStore(
    subscribePhone,
    () => window.matchMedia(PHONE_QUERY).matches,
    () => false,
  );
  const [pickedView, setViewMode] = useState<ViewMode | null>(null);
  const viewMode = pickedView ?? (isPhone ? "queue" : "week");
  const [weekCursor, setWeekCursor] = useState<number>(1);
  const [showHeatmap, setShowHeatmap] = useState<boolean>(true);
  const [draftsOpen, setDraftsOpen] = useState<boolean>(false);
  const [draftsClosing, setDraftsClosing] = useState<boolean>(false);
  const [quickDraftTitle, setQuickDraftTitle] = useState("");
  const [quickDraftCampaignId, setQuickDraftCampaignId] =
    useState<(typeof CAMPAIGN_PRESETS)[number]["id"]>("kora");
  const [schedulingDraftId, setSchedulingDraftId] = useState<string | null>(
    null,
  );

  // Drag & Drop state (works for both existing posts AND unscheduled drafts!)
  const [dragItem, setDragItem] = useState<{
    kind: "post" | "draft";
    id: string;
  } | null>(null);
  const [dropTarget, setDropTarget] = useState<string | null>(null);
  const [recentPostId, setRecentPostId] = useState<string | null>(null);
  const [toastMsg, setToastMsg] = useState<string | null>(null);

  // Slide-over Post Inspector Drawer (opens on post click — zero static bottom clutter!)
  const [drawerPostId, setDrawerPostId] = useState<string | null>(null);
  const [drawerClosing, setDrawerClosing] = useState(false);

  // Schedule Composer Modal
  const [composerOpen, setComposerOpen] = useState(false);
  const [composerClosing, setComposerClosing] = useState(false);
  const [draftChannels, setDraftChannels] = useState<CreatorSocialId[]>([
    "tiktok",
    "instagram",
  ]);
  const [draftCampaignId, setDraftCampaignId] =
    useState<(typeof CAMPAIGN_PRESETS)[number]["id"]>("kora");
  const [draftDateKey, setDraftDateKey] = useState<string>("2026-12-25");
  const [draftSlotHour, setDraftSlotHour] = useState<number>(18);
  const [draftCaption, setDraftCaption] = useState("");
  const [hookIndex, setHookIndex] = useState(0);

  function notify(message: string) {
    setToastMsg(message);
    window.setTimeout(() => {
      setToastMsg((cur) => (cur === message ? null : cur));
    }, 2400);
  }

  function closeDrawer() {
    if (!drawerPostId || drawerClosing) return;
    setDrawerClosing(true);
    window.setTimeout(() => {
      setDrawerPostId(null);
      setDrawerClosing(false);
    }, 180);
  }

  function closeDrafts() {
    if (!draftsOpen || draftsClosing) return;
    setDraftsClosing(true);
    window.setTimeout(() => {
      setDraftsOpen(false);
      setDraftsClosing(false);
    }, 180);
  }

  function closeComposer() {
    if (!composerOpen || composerClosing) return;
    setComposerClosing(true);
    window.setTimeout(() => {
      setComposerOpen(false);
      setComposerClosing(false);
      setSchedulingDraftId(null);
    }, 180);
  }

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

  useEffect(() => {
    if (!composerOpen && !drawerPostId && !draftsOpen) return;
    function onKeyDown(e: KeyboardEvent) {
      if (e.key !== "Escape") return;
      if (composerOpen) {
        setComposerClosing(true);
        window.setTimeout(() => {
          setComposerOpen(false);
          setComposerClosing(false);
          setSchedulingDraftId(null);
        }, 180);
      } else if (drawerPostId) {
        setDrawerClosing(true);
        window.setTimeout(() => {
          setDrawerPostId(null);
          setDrawerClosing(false);
        }, 180);
      } else if (draftsOpen) {
        setDraftsClosing(true);
        window.setTimeout(() => {
          setDraftsOpen(false);
          setDraftsClosing(false);
        }, 180);
      }
    }
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, [composerOpen, drawerPostId, draftsOpen]);

  const activeWeek = WEEKS[weekCursor] ?? WEEKS[1];
  const weekDateSet = useMemo(
    () => new Set(activeWeek.days.map((d) => d.dateKey)),
    [activeWeek],
  );

  const visiblePosts = useMemo(
    () =>
      channelFilter === "all"
        ? posts
        : posts.filter((p) => p.channels.includes(channelFilter)),
    [posts, channelFilter],
  );

  const weekPostCount = useMemo(
    () => visiblePosts.filter((p) => weekDateSet.has(p.dateKey)).length,
    [visiblePosts, weekDateSet],
  );

  const activeHeatMatrix = HEATMAP[channelFilter];
  const activeChannelObj =
    channelFilter === "all"
      ? null
      : (CHANNELS.find((c) => c.id === channelFilter) ?? null);

  const drawerPost = drawerPostId
    ? (posts.find((p) => p.id === drawerPostId) ?? null)
    : null;

  const publishedCount = posts.filter((p) => p.status === "published").length;
  const monthProgress = 6 + publishedCount;
  const monthTarget = 30;
  const cadencePct = Math.min(
    100,
    Math.round((monthProgress / monthTarget) * 100),
  );

  function openComposer(dateKey = "2026-12-25", slotHour = 18) {
    setComposerClosing(false);
    setDraftDateKey(dateKey);
    setDraftSlotHour(slotHour);
    if (channelFilter !== "all") {
      setDraftChannels([channelFilter]);
    } else {
      setDraftChannels(["tiktok", "instagram"]);
    }
    setComposerOpen(true);
  }

  function openPostDrawer(postId: string) {
    setDrawerClosing(false);
    setDrawerPostId(postId);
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

  function handleScheduleSubmit(e: FormEvent) {
    e.preventDefault();
    const caption = draftCaption.trim();
    if (!caption) return;
    const preset =
      CAMPAIGN_PRESETS.find((c) => c.id === draftCampaignId) ??
      CAMPAIGN_PRESETS[0];
    const slotLabel =
      TIME_SLOTS.find((s) => s.hour === draftSlotHour)?.label ?? "18:00";
    nextIdRef.current += 1;
    const created: CalendarPost = {
      id: `cal-new-${nextIdRef.current}`,
      dateKey: draftDateKey,
      slotHour: draftSlotHour,
      time: slotLabel,
      channels: draftChannels,
      brand: preset.brand,
      thumb: preset.thumb,
      titleEn: caption,
      titleEs: caption,
      status: "queued",
      noteEn:
        "Scheduled on your calendar. Upload the video cut anytime for instant 5-point AI pre-check.",
      noteEs:
        "Programado en tu calendario. Sube el clip cuando quieras para el pre-check IA de 5 puntos.",
    };
    setPosts((prev) => [...prev, created]);
    if (schedulingDraftId) {
      setDrafts((prev) => prev.filter((d) => d.id !== schedulingDraftId));
      setSchedulingDraftId(null);
    }
    setRecentPostId(created.id);
    window.setTimeout(() => setRecentPostId(null), 2000);
    setDraftCaption("");
    closeComposer();
    notify(
      es
        ? `Programado para ${formatDateBadge(draftDateKey, true)} · ${slotLabel}`
        : `Scheduled for ${formatDateBadge(draftDateKey, false)} · ${slotLabel}`,
    );
  }

  function openComposerFromDraft(draft: DraftPost) {
    const matchedPreset =
      CAMPAIGN_PRESETS.find((c) => c.brand === draft.brand)?.id ?? "kora";
    setDraftsOpen(false);
    setDraftsClosing(false);
    setSchedulingDraftId(draft.id);
    setDraftCampaignId(matchedPreset);
    setDraftChannels(draft.channels);
    setDraftCaption(es ? draft.titleEs : draft.titleEn);
    setDraftDateKey("2026-12-25");
    setDraftSlotHour(18);
    setComposerClosing(false);
    setComposerOpen(true);
  }

  function handleQuickAddDraft(e: FormEvent) {
    e.preventDefault();
    const title = quickDraftTitle.trim();
    if (!title) return;
    const preset =
      CAMPAIGN_PRESETS.find((c) => c.id === quickDraftCampaignId) ??
      CAMPAIGN_PRESETS[0];
    nextIdRef.current += 1;
    const created: DraftPost = {
      id: `dr-new-${nextIdRef.current}`,
      brand: preset.brand,
      thumb: preset.thumb,
      channels: ["tiktok", "instagram"],
      titleEn: title,
      titleEs: title,
      noteEn: "Saved as an unscheduled idea. Pick a slot anytime.",
      noteEs: "Guardado como borrador sin fecha. Agenda cuando quieras.",
    };
    setDrafts((prev) => [created, ...prev]);
    setQuickDraftTitle("");
    notify(es ? "Borrador guardado" : "Draft saved");
  }

  function deleteDraft(id: string) {
    setDrafts((prev) => prev.filter((d) => d.id !== id));
    notify(es ? "Borrador eliminado" : "Draft removed");
  }

  function handleDropOnSlot(
    e: DragEvent,
    targetDateKey: string,
    targetHour?: number,
  ) {
    e.preventDefault();
    setDropTarget(null);
    if (!dragItem) return;

    if (dragItem.kind === "post") {
      const moving = posts.find((p) => p.id === dragItem.id);
      if (!moving) {
        setDragItem(null);
        return;
      }
      const nextHour = targetHour ?? moving.slotHour;
      const nextTime =
        targetHour !== undefined
          ? (TIME_SLOTS.find((s) => s.hour === targetHour)?.label ??
            moving.time)
          : moving.time;

      if (moving.dateKey !== targetDateKey || moving.slotHour !== nextHour) {
        setPosts((prev) =>
          prev.map((p) =>
            p.id === moving.id
              ? { ...p, dateKey: targetDateKey, slotHour: nextHour, time: nextTime }
              : p,
          ),
        );
        setRecentPostId(moving.id);
        window.setTimeout(() => setRecentPostId(null), 1800);
        notify(
          es
            ? `Movido a ${formatDateBadge(targetDateKey, true)} · ${nextTime}`
            : `Moved to ${formatDateBadge(targetDateKey, false)} · ${nextTime}`,
        );
      }
    } else if (dragItem.kind === "draft") {
      const draft = drafts.find((d) => d.id === dragItem.id);
      if (draft) {
        const hour = targetHour ?? 18;
        const label =
          TIME_SLOTS.find((s) => s.hour === hour)?.label ?? "18:00";
        nextIdRef.current += 1;
        const promoted: CalendarPost = {
          id: `cal-draft-${nextIdRef.current}`,
          dateKey: targetDateKey,
          slotHour: hour,
          time: label,
          channels: draft.channels,
          brand: draft.brand,
          thumb: draft.thumb,
          titleEn: draft.titleEn,
          titleEs: draft.titleEs,
          status: "queued",
          noteEn: draft.noteEn,
          noteEs: draft.noteEs,
        };
        setPosts((prev) => [...prev, promoted]);
        setDrafts((prev) => prev.filter((d) => d.id !== draft.id));
        setRecentPostId(promoted.id);
        window.setTimeout(() => setRecentPostId(null), 1800);
        notify(
          es
            ? `Borrador agendado · ${formatDateBadge(targetDateKey, true)} ${label}`
            : `Draft scheduled · ${formatDateBadge(targetDateKey, false)} ${label}`,
        );
      }
    }

    setDragItem(null);
  }

  function scheduleDraftNextPeak(draft: DraftPost) {
    // Pick highest scoring empty slot in active week
    let bestDate = activeWeek.days[2].dateKey;
    let bestHour = 18;
    let bestScore = -1;
    TIME_SLOTS.forEach((slot, sIdx) => {
      activeWeek.days.forEach((day, dIdx) => {
        const occupied = posts.some(
          (p) => p.dateKey === day.dateKey && p.slotHour === slot.hour,
        );
        const score = activeHeatMatrix[sIdx]?.[dIdx] ?? 0;
        if (!occupied && score > bestScore) {
          bestScore = score;
          bestDate = day.dateKey;
          bestHour = slot.hour;
        }
      });
    });

    const label =
      TIME_SLOTS.find((s) => s.hour === bestHour)?.label ?? "18:00";
    nextIdRef.current += 1;
    const promoted: CalendarPost = {
      id: `cal-peak-${nextIdRef.current}`,
      dateKey: bestDate,
      slotHour: bestHour,
      time: label,
      channels: draft.channels,
      brand: draft.brand,
      thumb: draft.thumb,
      titleEn: draft.titleEn,
      titleEs: draft.titleEs,
      status: "queued",
      noteEn: draft.noteEn,
      noteEs: draft.noteEs,
    };
    setPosts((prev) => [...prev, promoted]);
    setDrafts((prev) => prev.filter((d) => d.id !== draft.id));
    setRecentPostId(promoted.id);
    window.setTimeout(() => setRecentPostId(null), 1800);
    notify(
      es
        ? `Agendado en pico IA (${bestScore}%) · ${formatDateBadge(bestDate, true)} ${label}`
        : `Scheduled in AI peak (${bestScore}%) · ${formatDateBadge(bestDate, false)} ${label}`,
    );
  }

  function advancePostStatus(id: string) {
    setPosts((prev) =>
      prev.map((post) => {
        if (post.id !== id) return post;
        if (post.status === "attention" || post.status === "queued") {
          return {
            ...post,
            status: "ready",
            noteEn:
              "All 5 AI brief checks passed. Ready to publish on schedule with auto-tracking.",
            noteEs:
              "5/5 revisiones del brief aprobadas. Listo para publicar con seguimiento automático.",
          };
        }
        if (post.status === "ready") {
          return {
            ...post,
            status: "published",
            views: es ? "En vivo" : "Live",
            noteEn:
              "Published and linked to campaign. Verified views refresh automatically every 6 hours.",
            noteEs:
              "Publicado y vinculado a la campaña. Las vistas se actualizan cada 6 h.",
          };
        }
        return post;
      }),
    );
  }

  function reschedulePost(id: string, dateKey: string, slotHour: number) {
    const label =
      TIME_SLOTS.find((s) => s.hour === slotHour)?.label ?? "18:00";
    setPosts((prev) =>
      prev.map((p) =>
        p.id === id ? { ...p, dateKey, slotHour, time: label } : p,
      ),
    );
    notify(
      es
        ? `Reprogramado · ${formatDateBadge(dateKey, true)} ${label}`
        : `Rescheduled · ${formatDateBadge(dateKey, false)} ${label}`,
    );
  }

  function deletePost(id: string) {
    setPosts((prev) => prev.filter((p) => p.id !== id));
    closeDrawer();
    notify(es ? "Publicación eliminada" : "Post removed from calendar");
  }

  function statusDotClass(status: PostStatus) {
    if (status === "published") return styles.tonePublished;
    if (status === "ready") return styles.toneReady;
    if (status === "attention") return styles.toneAttention;
    return styles.toneQueued;
  }

  function statusLabel(post: CalendarPost) {
    if (post.status === "published") {
      return post.views && post.views.includes("K")
        ? es
          ? `${post.views} vistas`
          : `${post.views} views`
        : post.views ?? (es ? "Publicado" : "Published");
    }
    if (post.status === "ready") return es ? "5/5 IA listo" : "5/5 AI ready";
    if (post.status === "attention") return es ? "Falta #Ad" : "Needs #Ad";
    return es ? "En cola" : "Queued";
  }

  const queueGroups = useMemo(() => {
    const byDate = new Map<string, CalendarPost[]>();
    const sorted = [...visiblePosts].sort((a, b) =>
      `${a.dateKey}-${a.time}`.localeCompare(`${b.dateKey}-${b.time}`),
    );
    for (const post of sorted) {
      if (viewMode === "queue" && post.dateKey < "2026-12-21") continue;
      const list = byDate.get(post.dateKey) ?? [];
      list.push(post);
      byDate.set(post.dateKey, list);
    }
    return Array.from(byDate.entries()).map(([dateKey, items]) => ({
      dateKey,
      items,
    }));
  }, [visiblePosts, viewMode]);

  return (
    <div className={styles.page}>
      {/* Clean Single-Row Studio Header */}
      <header className={styles.header}>
        <div className={styles.headerText}>
          <h1>{es ? "Publicar" : "Publish"}</h1>
          <p className={styles.headerSub}>
            <span className={styles.headerHandle}>@{profile.creatorHandle}</span>
            <span className={styles.metaDot} aria-hidden="true">
              ·
            </span>
            <span className={styles.headerMetric}>
              <strong>{weekPostCount}</strong>{" "}
              {es ? "en esta semana" : "scheduled this week"}
            </span>
            <span className={styles.metaDot} aria-hidden="true">
              ·
            </span>
            <span
              className={styles.goalInline}
              title={`Kora Fit · ${cadencePct}%`}
            >
              <svg
                className={styles.goalRing}
                viewBox="0 0 18 18"
                aria-hidden="true"
              >
                <circle
                  cx="9"
                  cy="9"
                  r="6.75"
                  fill="none"
                  stroke="#dce5fa"
                  strokeWidth="2.4"
                />
                <circle
                  cx="9"
                  cy="9"
                  r="6.75"
                  fill="none"
                  stroke="var(--color-action)"
                  strokeWidth="2.4"
                  strokeLinecap="round"
                  strokeDasharray={42.41}
                  strokeDashoffset={42.41 * (1 - cadencePct / 100)}
                  transform="rotate(-90 9 9)"
                />
              </svg>
              <strong>
                {monthProgress}/{monthTarget}
              </strong>{" "}
              <span>{es ? "meta mensual" : "monthly goal"}</span>
            </span>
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
              <span className={styles.pickerCount}>{weekPostCount}</span>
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
                    {posts.filter((p) => weekDateSet.has(p.dateKey)).length}
                  </span>
                  {channelFilter === "all" && (
                    <Check size={14} strokeWidth={2.8} aria-hidden="true" />
                  )}
                </span>
              </button>

              <div className={styles.pickerDivider} role="separator" />

              {CHANNELS.map((ch) => {
                const active = channelFilter === ch.id;
                const count = posts.filter(
                  (p) =>
                    weekDateSet.has(p.dateKey) && p.channels.includes(ch.id),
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

          {/* Reusable Animated Week / Month / Queue Toggle */}
          <SegmentedControl
            label={es ? "Vista del calendario" : "Calendar view"}
            variant="studio"
            size="sm"
            value={viewMode}
            onChange={setViewMode}
            options={[
              {
                value: "week" as const,
                label: es ? "Semana" : "Week",
                icon: <CalendarRange size={14} />,
              },
              {
                value: "month" as const,
                label: es ? "Mes" : "Month",
                icon: <CalendarDays size={14} />,
              },
              {
                value: "queue" as const,
                label: es ? "Cola" : "Queue",
                icon: <List size={14} />,
              },
            ]}
          />

          <button
            type="button"
            onClick={() => openComposer("2026-12-25", 18)}
            className={styles.primaryBtn}
          >
            <Plus size={16} strokeWidth={2.4} />
            <span>{es ? "Nueva publicación" : "New post"}</span>
          </button>
        </div>
      </header>

      {/* Unified Calendar Workspace Shell (Never Resizes When Drafts Opens!) */}
      <div className={styles.workspaceWrap}>
        <section className={styles.calendarSurface}>
          {/* Integrated Calendar Toolbar */}
          <div className={styles.calToolbar}>
            <div className={styles.calToolbarLeft}>
              {viewMode === "week" && (
                <div className={styles.weekNavGroup}>
                  <button
                    type="button"
                    className={styles.iconStepBtn}
                    disabled={weekCursor === 0}
                    onClick={() => setWeekCursor((c) => Math.max(0, c - 1))}
                    aria-label={es ? "Semana anterior" : "Previous week"}
                  >
                    <ChevronLeft size={15} />
                  </button>
                  <button
                    type="button"
                    className={[
                      styles.todayBtn,
                      weekCursor === 1 ? styles.todayBtnActive : "",
                    ]
                      .filter(Boolean)
                      .join(" ")}
                    onClick={() => setWeekCursor(1)}
                  >
                    {es ? "Hoy" : "Today"}
                  </button>
                  <button
                    type="button"
                    className={styles.iconStepBtn}
                    disabled={weekCursor === WEEKS.length - 1}
                    onClick={() =>
                      setWeekCursor((c) => Math.min(WEEKS.length - 1, c + 1))
                    }
                    aria-label={es ? "Siguiente semana" : "Next week"}
                  >
                    <ChevronRight size={15} />
                  </button>
                </div>
              )}

              <strong className={styles.calRangeTitle}>
                {viewMode === "month"
                  ? es
                    ? "Diciembre 2026"
                    : "December 2026"
                  : es
                    ? activeWeek.rangeEs
                    : activeWeek.rangeEn}
              </strong>

              <span className={styles.tzBadge}>CST</span>
            </div>

            <div className={styles.calToolbarRight}>
              {viewMode !== "week" && (
                <div
                  className={styles.statusLegend}
                  aria-label={es ? "Estados" : "Post statuses"}
                >
                  <span className={styles.legendItem}>
                    <i className={`${styles.legendSwatch} ${styles.tonePublished}`} />
                    {es ? "Publicado" : "Published"}
                  </span>
                  <span className={styles.legendItem}>
                    <i className={`${styles.legendSwatch} ${styles.toneReady}`} />
                    {es ? "Listo IA" : "AI Ready"}
                  </span>
                  <span className={styles.legendItem}>
                    <i className={`${styles.legendSwatch} ${styles.toneAttention}`} />
                    {es ? "Falta #Ad" : "Needs #Ad"}
                  </span>
                  <span className={styles.legendItem}>
                    <i className={`${styles.legendSwatch} ${styles.toneQueued}`} />
                    {es ? "En cola" : "Queued"}
                  </span>
                </div>
              )}

              {viewMode === "week" && (
                <div className={styles.heatControls}>
                  <button
                    type="button"
                    aria-pressed={showHeatmap}
                    onClick={() => setShowHeatmap((v) => !v)}
                    className={[
                      styles.toolToggleBtn,
                      showHeatmap ? styles.toolToggleBtnOn : "",
                    ]
                      .filter(Boolean)
                      .join(" ")}
                  >
                    <Sparkles size={13} />
                    <span>{es ? "Mapa de mejores horas" : "Best times"}</span>
                  </button>

                  {showHeatmap && (
                    <div
                      className={styles.heatLegend}
                      aria-label={
                        es ? "Escala de audiencia activa" : "Audience activity scale"
                      }
                    >
                      <span>{es ? "Bajo" : "Low"}</span>
                      <span className={`${styles.legendDot} ${styles.heat1}`} />
                      <span className={`${styles.legendDot} ${styles.heat2}`} />
                      <span className={`${styles.legendDot} ${styles.heat3}`} />
                      <span className={`${styles.legendDot} ${styles.heat4}`} />
                      <span>{es ? "Pico" : "Peak"}</span>
                    </div>
                  )}
                </div>
              )}

              <button
                type="button"
                aria-expanded={draftsOpen}
                onClick={() => {
                  setDraftsClosing(false);
                  setDraftsOpen(true);
                }}
                className={[
                  styles.toolToggleBtn,
                  draftsOpen ? styles.toolToggleBtnOn : "",
                ]
                  .filter(Boolean)
                  .join(" ")}
              >
                <FileText size={13} />
                <span>{es ? "Borradores" : "Drafts"}</span>
                {drafts.length > 0 && (
                  <span className={styles.tinyCount}>{drafts.length}</span>
                )}
              </button>
            </div>
          </div>

          {/* =====================================================
              VIEW 1: METRICOOL × BUFFER HOURLY HEATMAP WEEK GRID
             ===================================================== */}
          {viewMode === "week" && (
            <div className={styles.weekScroll}>
              <div className={styles.weekTable}>
                {/* Sticky Day Header Row */}
                <div className={styles.weekHeadRow}>
                  <div className={styles.timeHeaderCell}>
                    <Clock3 size={13} aria-hidden="true" />
                  </div>
                  {activeWeek.days.map((day, dIdx) => (
                    <div
                      key={day.dateKey}
                      className={[
                        styles.dayHeaderCell,
                        day.isToday ? styles.dayHeaderToday : "",
                      ]
                        .filter(Boolean)
                        .join(" ")}
                    >
                      <span className={styles.dayOverline}>
                        {es
                          ? DAY_HEADERS[dIdx].shortEs
                          : DAY_HEADERS[dIdx].shortEn}
                      </span>
                      <span
                        className={[
                          styles.dayDateNum,
                          day.isToday ? styles.dayDateNumToday : "",
                        ]
                          .filter(Boolean)
                          .join(" ")}
                      >
                        {day.num}
                      </span>
                    </div>
                  ))}
                </div>

                {/* Hourly Rows with Live Best-Time Heatmap & Drag/Drop Cells */}
                {TIME_SLOTS.map((slot, sIdx) => (
                  <div key={slot.hour} className={styles.hourRow}>
                    <div className={styles.timeAxisCell}>
                      <span className={styles.timeAxisLabel}>{slot.label}</span>
                    </div>

                    {activeWeek.days.map((day, dIdx) => {
                      const cellKey = `${day.dateKey}-${slot.hour}`;
                      const cellPosts = visiblePosts.filter(
                        (p) =>
                          p.dateKey === day.dateKey && p.slotHour === slot.hour,
                      );
                      const score = activeHeatMatrix[sIdx]?.[dIdx] ?? 0;
                      const tier = showHeatmap ? heatTier(score) : 0;
                      const isOver = dropTarget === cellKey;

                      return (
                        <div
                          key={cellKey}
                          onDragOver={(e) => {
                            e.preventDefault();
                            if (dropTarget !== cellKey) setDropTarget(cellKey);
                          }}
                          onDragLeave={() => {
                            if (dropTarget === cellKey) setDropTarget(null);
                          }}
                          onDrop={(e) =>
                            handleDropOnSlot(e, day.dateKey, slot.hour)
                          }
                          className={[
                            styles.gridCell,
                            day.isToday ? styles.gridCellToday : "",
                            tier === 1 ? styles.heat1 : "",
                            tier === 2 ? styles.heat2 : "",
                            tier === 3 ? styles.heat3 : "",
                            tier === 4 ? styles.heat4 : "",
                            isOver ? styles.gridCellDrop : "",
                          ]
                            .filter(Boolean)
                            .join(" ")}
                        >
                          {/* Subtle Metricool peak % tag in top-right when empty & high activity */}
                          {showHeatmap &&
                            score >= 88 &&
                            cellPosts.length === 0 && (
                              <span className={styles.peakCorner}>
                                {score}%
                              </span>
                            )}

                          {cellPosts.map((post) => (
                            <button
                              key={post.id}
                              type="button"
                              draggable
                              onDragStart={(e) => {
                                e.dataTransfer.effectAllowed = "move";
                                e.dataTransfer.setData("text/plain", post.id);
                                setDragItem({ kind: "post", id: post.id });
                              }}
                              onDragEnd={() => {
                                setDragItem(null);
                                setDropTarget(null);
                              }}
                              onClick={() => openPostDrawer(post.id)}
                              className={[
                                styles.slotPostCard,
                                statusDotClass(post.status),
                                drawerPostId === post.id
                                  ? styles.slotPostActive
                                  : "",
                                recentPostId === post.id
                                  ? styles.cardPulse
                                  : "",
                              ]
                                .filter(Boolean)
                                .join(" ")}
                            >
                              <div className={styles.slotPostTop}>
                                <Image
                                  src={post.thumb}
                                  alt={post.brand}
                                  width={24}
                                  height={30}
                                  className={styles.slotThumb}
                                />
                                <div className={styles.slotPostMeta}>
                                  <span className={styles.slotPostTime}>
                                    {post.time}
                                  </span>
                                  <div className={styles.slotPostIcons}>
                                    {post.channels.map((ch) => (
                                      <PlatformMark
                                        key={ch}
                                        platform={ch}
                                        size={12}
                                      />
                                    ))}
                                  </div>
                                </div>
                              </div>

                              <p className={styles.slotPostTitle}>
                                {es ? post.titleEs : post.titleEn}
                              </p>

                              <div className={styles.slotPostFoot}>
                                <span className={styles.slotPostBrand}>
                                  {post.brand}
                                </span>
                                <span
                                  className={[
                                    styles.miniStatus,
                                    statusDotClass(post.status),
                                  ].join(" ")}
                                >
                                  {post.status === "published" && post.views
                                    ? post.views
                                    : post.status === "attention"
                                      ? "#Ad"
                                      : post.status === "ready"
                                        ? "5/5"
                                        : es
                                          ? "Cola"
                                          : "Queue"}
                                </span>
                              </div>
                            </button>
                          ))}

                          {/* Click-to-Schedule directly on any cell (Metricool signature!) */}
                          <button
                            type="button"
                            onClick={() => openComposer(day.dateKey, slot.hour)}
                            className={[
                              styles.cellAddTrigger,
                              cellPosts.length > 0
                                ? styles.cellAddTriggerCompact
                                : "",
                            ]
                              .filter(Boolean)
                              .join(" ")}
                            aria-label={`${es ? "Programar" : "Schedule"} ${day.num} ${slot.label}`}
                          >
                            <Plus size={13} />
                            <span>
                              {cellPosts.length > 0
                                ? es
                                  ? "Añadir"
                                  : "Add"
                                : showHeatmap && score >= 88
                                  ? `${slot.label} · ${es ? "Pico" : "Peak"}`
                                  : slot.label}
                            </span>
                          </button>
                        </div>
                      );
                    })}
                  </div>
                ))}
              </div>
            </div>
          )}

          {/* =====================================================
              VIEW 2: BUFFER MACRO MONTH CALENDAR (DECEMBER 2026)
             ===================================================== */}
          {viewMode === "month" && (
            <div className={styles.monthWrap}>
              <div className={styles.monthHeadRow}>
                {DAY_HEADERS.map((d) => (
                  <div key={d.shortEn} className={styles.monthHeadCell}>
                    {es ? d.shortEs : d.shortEn}
                  </div>
                ))}
              </div>

              <div className={styles.monthGrid}>
                {MONTH_CELLS.map((cell) => {
                  const dayPosts = visiblePosts
                    .filter((p) => p.dateKey === cell.dateKey)
                    .sort((a, b) => a.time.localeCompare(b.time));
                  const isOver = dropTarget === cell.dateKey;
                  return (
                    <div
                      key={cell.dateKey}
                      onDragOver={(e) => {
                        e.preventDefault();
                        if (dropTarget !== cell.dateKey)
                          setDropTarget(cell.dateKey);
                      }}
                      onDragLeave={() => {
                        if (dropTarget === cell.dateKey) setDropTarget(null);
                      }}
                      onDrop={(e) => handleDropOnSlot(e, cell.dateKey)}
                      className={[
                        styles.monthCell,
                        !cell.inMonth ? styles.monthCellMuted : "",
                        cell.isToday ? styles.monthCellToday : "",
                        isOver ? styles.gridCellDrop : "",
                      ]
                        .filter(Boolean)
                        .join(" ")}
                    >
                      <div className={styles.monthCellTop}>
                        <span
                          className={[
                            styles.monthDateNum,
                            cell.isToday ? styles.dayDateNumToday : "",
                          ]
                            .filter(Boolean)
                            .join(" ")}
                        >
                          {cell.num}
                        </span>
                        <button
                          type="button"
                          onClick={() => openComposer(cell.dateKey, 18)}
                          className={styles.monthAddIcon}
                          aria-label={`${es ? "Programar" : "Schedule"} ${cell.dateKey}`}
                        >
                          <Plus size={12} />
                        </button>
                      </div>

                      <div className={styles.monthPostList}>
                        {dayPosts.map((post) => (
                          <button
                            key={post.id}
                            type="button"
                            draggable
                            onDragStart={(e) => {
                              e.dataTransfer.effectAllowed = "move";
                              e.dataTransfer.setData("text/plain", post.id);
                              setDragItem({ kind: "post", id: post.id });
                            }}
                            onDragEnd={() => {
                              setDragItem(null);
                              setDropTarget(null);
                            }}
                            onClick={() => openPostDrawer(post.id)}
                            className={[
                              styles.monthPill,
                              statusDotClass(post.status),
                              recentPostId === post.id ? styles.cardPulse : "",
                            ]
                              .filter(Boolean)
                              .join(" ")}
                          >
                            <span className={styles.monthPillTop}>
                              <span className={styles.monthPillIcons}>
                                {post.channels.slice(0, 2).map((ch) => (
                                  <PlatformMark
                                    key={ch}
                                    platform={ch}
                                    size={11}
                                  />
                                ))}
                              </span>
                              <span className={styles.monthPillTime}>
                                {post.time}
                              </span>
                            </span>
                            <span className={styles.monthPillTitle}>
                              {es ? post.titleEs : post.titleEn}
                            </span>
                          </button>
                        ))}
                      </div>
                    </div>
                  );
                })}
              </div>
            </div>
          )}

          {/* =====================================================
              VIEW 3: BUFFER CHRONOLOGICAL QUEUE STREAM
             ===================================================== */}
          {viewMode === "queue" && (
            <div className={styles.queueWrap}>
              {queueGroups.map((group) => (
                <div key={group.dateKey} className={styles.queueDayGroup}>
                  <div className={styles.queueDayHead}>
                    <div className={styles.queueDayHeadLeft}>
                      <h2 className={styles.queueDayHeading}>
                        {formatDateBadge(group.dateKey, es)}
                        {group.dateKey === "2026-12-25"
                          ? es
                            ? " · Hoy"
                            : " · Today"
                          : ""}
                      </h2>
                      <span className={styles.queueDayCount}>
                        {group.items.length}
                      </span>
                    </div>
                    <button
                      type="button"
                      onClick={() => openComposer(group.dateKey, 18)}
                      className={styles.queueAddDayBtn}
                    >
                      <Plus size={12} />
                      <span>{es ? "Agregar" : "Add"}</span>
                    </button>
                  </div>
                  <div className={styles.queueList}>
                    {group.items.map((post) => {
                      const isPeak = post.slotHour === 18 || post.slotHour === 20;
                      return (
                        <button
                          key={post.id}
                          type="button"
                          onClick={() => openPostDrawer(post.id)}
                          className={[
                            styles.queueRow,
                            statusDotClass(post.status),
                            drawerPostId === post.id ? styles.queueRowActive : "",
                            recentPostId === post.id ? styles.cardPulse : "",
                          ]
                            .filter(Boolean)
                            .join(" ")}
                        >
                          <Image
                            src={post.thumb}
                            alt={post.brand}
                            width={46}
                            height={58}
                            className={styles.queueThumb}
                          />
                          <div className={styles.queueBody}>
                            <p className={styles.queueTitle}>
                              {es ? post.titleEs : post.titleEn}
                            </p>
                            <div className={styles.queueMeta}>
                              <span className={styles.queueTime}>
                                <Clock3 size={12} />
                                <span>{post.time}</span>
                              </span>
                              <span className={styles.metaDot}>·</span>
                              <span className={styles.queueBrand}>
                                {post.brand}
                              </span>
                              {isPeak && (
                                <span className={styles.queuePeakBadge}>
                                  <Sparkles size={10} />
                                  <span>{es ? "Mejor hora" : "Peak"}</span>
                                </span>
                              )}
                            </div>
                          </div>

                          <div className={styles.queueRight}>
                            <div className={styles.queueIcons}>
                              {post.channels.map((ch) => (
                                <PlatformMark key={ch} platform={ch} size={16} />
                              ))}
                            </div>
                            <span
                              className={[
                                styles.statusPill,
                                statusDotClass(post.status),
                              ].join(" ")}
                            >
                              {statusLabel(post)}
                            </span>
                            <ArrowRight
                              size={14}
                              className={styles.queueArrow}
                              aria-hidden="true"
                            />
                          </div>
                        </button>
                      );
                    })}
                  </div>
                </div>
              ))}

              <button
                type="button"
                onClick={() => openComposer("2026-12-25", 20)}
                className={styles.emptySlotBtn}
              >
                <span className={styles.emptySlotLeft}>
                  <span className={styles.emptySlotIcon}>
                    <Plus size={14} />
                  </span>
                  <span className={styles.emptySlotCopy}>
                    {es ? "Agregar publicación para " : "Add a post for "}
                    <strong>
                      {es ? "Vie 25 · 20:00" : "Fri, Dec 25 · 20:00"}
                    </strong>
                  </span>
                </span>
                <span className={styles.emptySlotPill}>
                  <Sparkles size={11} />
                  <span>{es ? "Pico 92%" : "92% peak"}</span>
                </span>
              </button>
            </div>
          )}
        </section>
      </div>

      {/* Smooth Slide-Over Drafts Drawer (Never Resizes Calendar!) */}
      {draftsOpen && (
        <div
          className={[
            styles.drawerBackdrop,
            draftsClosing ? styles.backdropOut : "",
          ]
            .filter(Boolean)
            .join(" ")}
          role="dialog"
          aria-modal="true"
          aria-labelledby="drafts-drawer-title"
          onClick={(e) => {
            if (e.target === e.currentTarget) closeDrafts();
          }}
        >
          <aside
            className={[
              styles.drawerPanel,
              draftsClosing ? styles.drawerPanelOut : "",
            ]
              .filter(Boolean)
              .join(" ")}
          >
            <div className={styles.drawerHead}>
              <div>
                <span className={styles.draftsOverline}>
                  {es ? "Sin fecha" : "Unscheduled"}
                </span>
                <h2 id="drafts-drawer-title" className={styles.drawerTitle}>
                  {es ? "Borradores" : "Drafts"} ({drafts.length})
                </h2>
              </div>
              <CloseButton
                onClick={closeDrafts}
                label={es ? "Cerrar borradores" : "Close drafts"}
              />
            </div>

            <div className={styles.drawerBody}>
              {/* Inline Quick Draft Capture */}
              <form
                onSubmit={handleQuickAddDraft}
                className={styles.quickDraftForm}
              >
                <span className={styles.composerLabel}>
                  {es ? "Capturar idea rápida" : "Quick draft idea"}
                </span>
                <div className={styles.quickDraftRow}>
                  <input
                    value={quickDraftTitle}
                    onChange={(e) => setQuickDraftTitle(e.target.value)}
                    placeholder={
                      es
                        ? "Ej. Hook de 3 s para rutina nocturna..."
                        : "e.g. 3s hook for evening routine..."
                    }
                    className={styles.quickDraftInput}
                  />
                  <button
                    type="submit"
                    disabled={!quickDraftTitle.trim()}
                    className={styles.quickDraftAddBtn}
                    aria-label={es ? "Guardar borrador" : "Save draft"}
                  >
                    <Plus size={15} />
                  </button>
                </div>
                <div className={styles.quickBrandRow}>
                  {CAMPAIGN_PRESETS.map((camp) => (
                    <button
                      key={camp.id}
                      type="button"
                      onClick={() => setQuickDraftCampaignId(camp.id)}
                      className={[
                        styles.quickBrandChip,
                        quickDraftCampaignId === camp.id
                          ? styles.quickBrandChipActive
                          : "",
                      ]
                        .filter(Boolean)
                        .join(" ")}
                    >
                      {camp.brand}
                    </button>
                  ))}
                </div>
              </form>

              {drafts.length === 0 ? (
                <div className={styles.draftsEmpty}>
                  <CheckCircle2 size={22} className={styles.draftsEmptyIcon} />
                  <strong>
                    {es
                      ? "Todos tus borradores están agendados"
                      : "All drafts scheduled"}
                  </strong>
                  <p>
                    {es
                      ? "Guarda nuevas ideas arriba para tenerlas listas para tus próximos picos."
                      : "Capture new ideas above to keep your upcoming peak windows full."}
                  </p>
                </div>
              ) : (
                <div className={styles.draftsList}>
                  {drafts.map((draft) => (
                    <article key={draft.id} className={styles.draftCard}>
                      <div className={styles.draftTop}>
                        <Image
                          src={draft.thumb}
                          alt={draft.brand}
                          width={44}
                          height={56}
                          className={styles.draftThumb}
                        />
                        <div className={styles.draftCopy}>
                          <span className={styles.draftBrandLabel}>
                            {draft.brand}
                          </span>
                          <strong>
                            {es ? draft.titleEs : draft.titleEn}
                          </strong>
                          <p>{es ? draft.noteEs : draft.noteEn}</p>
                        </div>
                      </div>

                      <div className={styles.draftFoot}>
                        <div className={styles.slotPostIcons}>
                          {draft.channels.map((ch) => (
                            <PlatformMark key={ch} platform={ch} size={14} />
                          ))}
                        </div>
                        <div className={styles.draftBtns}>
                          <button
                            type="button"
                            onClick={() => openComposerFromDraft(draft)}
                            className={styles.pickSlotBtn}
                          >
                            {es ? "Elegir hora" : "Pick slot"}
                          </button>
                          <button
                            type="button"
                            onClick={() => {
                              scheduleDraftNextPeak(draft);
                              closeDrafts();
                            }}
                            className={styles.autoSlotBtn}
                          >
                            <Sparkles size={11} />
                            <span>{es ? "Pico IA" : "Next AI peak"}</span>
                          </button>
                          <button
                            type="button"
                            onClick={() => deleteDraft(draft.id)}
                            className={styles.draftDeleteBtn}
                            aria-label={es ? "Eliminar borrador" : "Delete draft"}
                          >
                            <Trash2 size={13} />
                          </button>
                        </div>
                      </div>
                    </article>
                  ))}
                </div>
              )}
            </div>
          </aside>
        </div>
      )}

      {/* Smooth Toast Feedback for Drag & Drop / Schedule Actions */}
      {toastMsg && (
        <div className={styles.toast} role="status" aria-live="polite">
          <CheckCircle2 size={15} className={styles.toastIcon} />
          <span>{toastMsg}</span>
        </div>
      )}

      {/* ============================================================
          SMOOTH SLIDE-OVER POST DETAIL DRAWER (On Click — Zero Page Clutter)
         ============================================================ */}
      {drawerPost && (
        <div
          className={[
            styles.drawerBackdrop,
            drawerClosing ? styles.backdropOut : "",
          ]
            .filter(Boolean)
            .join(" ")}
          role="dialog"
          aria-modal="true"
          aria-labelledby="post-drawer-title"
          onClick={(e) => {
            if (e.target === e.currentTarget) closeDrawer();
          }}
        >
          <aside
            className={[
              styles.drawerPanel,
              drawerClosing ? styles.drawerPanelOut : "",
            ]
              .filter(Boolean)
              .join(" ")}
          >
            <div className={styles.drawerHead}>
              <span
                className={[
                  styles.statusPill,
                  statusDotClass(drawerPost.status),
                ].join(" ")}
              >
                {statusLabel(drawerPost)}
              </span>
              <CloseButton
                onClick={closeDrawer}
                label={es ? "Cerrar panel" : "Close details"}
              />
            </div>

            <div className={styles.drawerBody}>
              <div className={styles.drawerHero}>
                <Image
                  src={drawerPost.thumb}
                  alt={drawerPost.brand}
                  width={76}
                  height={98}
                  className={styles.drawerThumb}
                />
                <div className={styles.drawerHeroCopy}>
                  <span className={styles.drawerOverline}>
                    {drawerPost.brand} · {formatDateBadge(drawerPost.dateKey, es)}{" "}
                    · {drawerPost.time}
                  </span>
                  <h2 id="post-drawer-title">
                    {es ? drawerPost.titleEs : drawerPost.titleEn}
                  </h2>
                  <div className={styles.drawerChannels}>
                    {drawerPost.channels.map((ch) => {
                      const cObj = CHANNELS.find((c) => c.id === ch);
                      return (
                        <span key={ch} className={styles.channelTag}>
                          <PlatformMark platform={ch} size={13} />
                          <span>{cObj?.name ?? ch}</span>
                        </span>
                      );
                    })}
                  </div>
                </div>
              </div>

              <p className={styles.drawerNote}>
                {es ? drawerPost.noteEs : drawerPost.noteEn}
              </p>

              {/* Quick Inline Reschedule */}
              {drawerPost.status !== "published" && (
                <div className={styles.drawerBlock}>
                  <span className={styles.composerLabel}>
                    {es ? "Mover horario rápido" : "Quick reschedule"}
                  </span>
                  <div className={styles.quickRescheduleGrid}>
                    {TIME_SLOTS.slice(1, 5).map((slot) => {
                      const active = drawerPost.slotHour === slot.hour;
                      return (
                        <button
                          key={slot.hour}
                          type="button"
                          onClick={() =>
                            reschedulePost(
                              drawerPost.id,
                              drawerPost.dateKey,
                              slot.hour,
                            )
                          }
                          className={[
                            styles.quickTimeBtn,
                            active ? styles.quickTimeBtnActive : "",
                          ]
                            .filter(Boolean)
                            .join(" ")}
                        >
                          {slot.label}
                        </button>
                      );
                    })}
                  </div>
                </div>
              )}

              {/* 5-Point AI Brief Pre-Check */}
              <div className={styles.drawerBlock}>
                <span className={styles.composerLabel}>
                  {es ? "Pre-check IA del brief" : "AI brief pre-check"}
                </span>
                <div className={styles.checkGrid}>
                  {PRECHECK_ITEMS.map((item) => {
                    const flagged =
                      drawerPost.status === "attention" && item.id === "ad";
                    const pending =
                      drawerPost.status === "queued" && item.id !== "sync";
                    return (
                      <div
                        key={item.id}
                        className={[
                          styles.checkRow,
                          flagged
                            ? styles.checkRowWarn
                            : pending
                              ? styles.checkRowMuted
                              : styles.checkRowPass,
                        ].join(" ")}
                      >
                        {flagged ? (
                          <AlertCircle size={14} />
                        ) : (
                          <Check size={14} strokeWidth={2.6} />
                        )}
                        <span>{es ? item.labelEs : item.labelEn}</span>
                      </div>
                    );
                  })}
                </div>
              </div>
            </div>

            <div className={styles.drawerFoot}>
              {drawerPost.status !== "published" && (
                <button
                  type="button"
                  onClick={() => advancePostStatus(drawerPost.id)}
                  className={styles.drawerPrimaryBtn}
                >
                  <CheckCircle2 size={15} />
                  <span>
                    {drawerPost.status === "ready"
                      ? es
                        ? "Marcar publicado y sincronizar"
                        : "Mark published & start sync"
                      : drawerPost.status === "attention"
                        ? es
                          ? "Corregir #Ad y aprobar 5/5"
                          : "Fix #Ad & pass 5/5 AI check"
                        : es
                          ? "Ejecutar pre-check IA (5/5)"
                          : "Run AI pre-check (5/5)"}
                  </span>
                </button>
              )}

              <div className={styles.drawerFootRow}>
                <Link
                  href="/app/creator/submissions"
                  className={styles.drawerGhostBtn}
                >
                  <span>
                    {es ? "Abrir revisión de video" : "Open video review"}
                  </span>
                  <ArrowUpRight size={14} />
                </Link>

                {drawerPost.status !== "published" && (
                  <button
                    type="button"
                    onClick={() => deletePost(drawerPost.id)}
                    className={styles.deleteBtn}
                    aria-label={es ? "Eliminar publicación" : "Delete post"}
                  >
                    <Trash2 size={15} />
                  </button>
                )}
              </div>
            </div>
          </aside>
        </div>
      )}

      {/* ============================================================
          ANIMATED SCHEDULE POST COMPOSER MODAL
         ============================================================ */}
      {composerOpen && (
        <div
          className={[
            styles.modalBackdrop,
            composerClosing ? styles.backdropOut : "",
          ]
            .filter(Boolean)
            .join(" ")}
          role="dialog"
          aria-modal="true"
          aria-labelledby="calendar-composer-title"
          onClick={(e) => {
            if (e.target === e.currentTarget) closeComposer();
          }}
        >
          <form
            onSubmit={handleScheduleSubmit}
            className={[
              styles.composerModal,
              composerClosing ? styles.modalOut : "",
            ]
              .filter(Boolean)
              .join(" ")}
          >
            <div className={styles.composerHead}>
              <div className={styles.composerHeadLead}>
                <span className={styles.composerHeadIcon} aria-hidden="true">
                  <Clapperboard size={18} />
                </span>
                <div>
                  <h2 id="calendar-composer-title">
                    {es ? "Programar publicación" : "Schedule post"}
                  </h2>
                  <span>
                    {formatDateBadge(draftDateKey, es)} ·{" "}
                    {TIME_SLOTS.find((s) => s.hour === draftSlotHour)?.label ??
                      "18:00"}{" "}
                    · @{profile.creatorHandle}
                  </span>
                </div>
              </div>
              <CloseButton
                onClick={closeComposer}
                label={es ? "Cerrar" : "Close"}
              />
            </div>

            <div className={styles.composerBody}>
              {/* 1. 4-Network Channel Selector */}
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

              {/* 2. Campaign + Caption Box */}
              <div className={styles.composerSection}>
                <label htmlFor="cal-caption" className={styles.composerLabel}>
                  {es ? "Campaña y caption" : "Campaign & caption"}
                </label>
                <div className={styles.composerBox}>
                  <div className={styles.clipPickerRow}>
                    {CAMPAIGN_PRESETS.map((camp) => {
                      const active = camp.id === draftCampaignId;
                      return (
                        <button
                          key={camp.id}
                          type="button"
                          onClick={() => setDraftCampaignId(camp.id)}
                          className={[
                            styles.clipChip,
                            active ? styles.clipChipActive : "",
                          ]
                            .filter(Boolean)
                            .join(" ")}
                        >
                          <Image
                            src={camp.thumb}
                            alt={camp.brand}
                            width={22}
                            height={26}
                            className={styles.clipMiniThumb}
                          />
                          <span>{camp.brand}</span>
                        </button>
                      );
                    })}
                  </div>

                  <textarea
                    id="cal-caption"
                    rows={3}
                    value={draftCaption}
                    onChange={(e) => setDraftCaption(e.target.value)}
                    placeholder={
                      es
                        ? "Escribe el hook de los primeros 3 segundos o idea del clip..."
                        : "Write your first 3-second hook or clip concept..."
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
                        <span>{es ? "Sugerir hook IA" : "Suggest AI hook"}</span>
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

              {/* 3. Day + Time Slot Picker */}
              <div className={styles.composerSection}>
                <span className={styles.composerLabel}>
                  {es ? "Día" : "Day"}
                </span>
                <div className={styles.dayPillGrid}>
                  {activeWeek.days.map((day, idx) => {
                    const active = draftDateKey === day.dateKey;
                    return (
                      <button
                        key={day.dateKey}
                        type="button"
                        onClick={() => setDraftDateKey(day.dateKey)}
                        className={[
                          styles.dayPillBtn,
                          active ? styles.dayPillBtnActive : "",
                        ]
                          .filter(Boolean)
                          .join(" ")}
                      >
                        <span>
                          {es
                            ? DAY_HEADERS[idx].shortEs
                            : DAY_HEADERS[idx].shortEn}
                        </span>
                        <strong>{day.num}</strong>
                      </button>
                    );
                  })}
                </div>
              </div>

              <div className={styles.composerSection}>
                <span className={styles.composerLabel}>
                  {es ? "Horario" : "Time slot"}
                </span>
                <div className={styles.timeGrid}>
                  {TIME_SLOTS.map((slot) => {
                    const active = draftSlotHour === slot.hour;
                    const isPeak = slot.hour === 18 || slot.hour === 20;
                    return (
                      <button
                        key={slot.hour}
                        type="button"
                        onClick={() => setDraftSlotHour(slot.hour)}
                        className={[
                          styles.slotCard,
                          active ? styles.slotCardActive : "",
                        ]
                          .filter(Boolean)
                          .join(" ")}
                      >
                        <strong className={styles.slotTime}>{slot.label}</strong>
                        <span
                          className={[
                            styles.slotTag,
                            isPeak ? styles.slotTagBest : "",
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

            <div className={styles.composerFoot}>
              <span className={styles.composerSummary}>
                <Clock3 size={14} />
                <span>
                  {draftChannels.length} {es ? "redes" : "channels"} ·{" "}
                  {formatDateBadge(draftDateKey, es)} ·{" "}
                  {TIME_SLOTS.find((s) => s.hour === draftSlotHour)?.label ??
                    "18:00"}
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
                  <span>{es ? "Agregar al calendario" : "Add to calendar"}</span>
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
