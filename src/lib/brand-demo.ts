import { campaignCosts, type CreatorTier } from "./domain";
import type { CreatorSocialId } from "./workspace-preview";

// One source of sample data for every Brand Hub screen, so Home, Campaigns,
// Review, Calendar, Results and Payouts always show the same numbers. Dates are
// day offsets from today, so the demo never goes stale.

export type Text = { en: string; es: string };
export const tx = (text: Text, es: boolean) => (es ? text.es : text.en);

export type CampaignId = "cmp-orbit-ugc" | "cmp-orbit-canvas" | "cmp-spring-hooks";
export type DeliverableStatus =
  | "planned"
  | "filming"
  | "review"
  | "changes"
  | "approved"
  | "scheduled"
  | "published";

export interface DemoCampaign {
  id: CampaignId;
  title: Text;
  format: "classic_ugc" | "canvas";
  tier: CreatorTier;
  platforms: CreatorSocialId[];
  target: number;
  creators: string[];
  startDay: number;
  weeklyPayUsd: number;
  thumb: string;
}

export interface ReviewCheck {
  id: string;
  label: Text;
  time: number;
  passed: boolean;
  passedBefore?: boolean;
  evidence: Text;
}

export interface ReviewSpec {
  media:
    | { kind: "compare"; before: string; after: string; posterBefore: string; posterAfter: string }
    | { kind: "still"; image: string };
  durationSec: number;
  checks: ReviewCheck[];
  suggestion: Text;
  suggestedNote?: Text;
}

export interface DemoDeliverable {
  id: string;
  campaignId: CampaignId;
  creator: string;
  title: Text;
  version?: number;
  status: DeliverableStatus;
  day: number;
  platform: CreatorSocialId;
  views?: number;
  payUsd: number;
  thumb: string;
  review?: ReviewSpec;
}

// The billing week runs Day 1 to Day 9; today is Day 8, so the 48-hour window
// to object is open and closes tomorrow.
export const CYCLE_DAY = 8;
export const DAY1 = 1 - CYCLE_DAY;
export const DAY7 = 7 - CYCLE_DAY;
export const DAY9 = 9 - CYCLE_DAY;
// Mariana's daily Canvas began 73 days ago.
export const CANVAS_START = -73;

export const DEMO_CAMPAIGNS: DemoCampaign[] = [
  {
    id: "cmp-orbit-ugc",
    title: { en: "App Walkthrough", es: "Demo de la app" },
    format: "classic_ugc",
    tier: "silver",
    platforms: ["tiktok", "instagram"],
    target: 4,
    creators: ["daniela-ugc", "valentina-tech"],
    startDay: DAY1,
    weeklyPayUsd: 340,
    thumb: "/demo/orbit-v2.jpg",
  },
  {
    id: "cmp-orbit-canvas",
    title: { en: "Daily Study Canvas", es: "Canvas de estudio diario" },
    format: "canvas",
    tier: "gold",
    platforms: ["tiktok", "instagram", "youtube"],
    target: 30,
    creators: ["mariana-fit"],
    startDay: CANVAS_START,
    weeklyPayUsd: 200,
    thumb: "/creators/reel-productivity.jpg",
  },
  {
    id: "cmp-spring-hooks",
    title: { en: "Back-to-Campus Hooks", es: "Hooks de regreso a clases" },
    format: "classic_ugc",
    tier: "bronze",
    platforms: ["tiktok", "instagram"],
    target: 4,
    creators: ["sofia-apps"],
    startDay: DAY1,
    weeklyPayUsd: 140,
    thumb: "/creators/reel-fitness.jpg",
  },
];

const ORBIT_V2_CHECKS: ReviewCheck[] = [
  {
    id: "disclosure",
    label: { en: "Paid disclosure (#Ad)", es: "Aviso de publicidad (#Ad)" },
    time: 0,
    passed: true,
    passedBefore: false,
    evidence: {
      en: "The revision shows #Ad from the first frame.",
      es: "La revisión muestra #Ad desde el primer cuadro.",
    },
  },
  {
    id: "brand",
    label: { en: "Brand name", es: "Nombre de la marca" },
    time: 1,
    passed: true,
    passedBefore: true,
    evidence: {
      en: "Orbit Notes appears in the top left of both cuts.",
      es: "Orbit Notes aparece arriba a la izquierda en ambas versiones.",
    },
  },
  {
    id: "demo",
    label: { en: "Product demo", es: "Demo del producto" },
    time: 4,
    passed: true,
    passedBefore: true,
    evidence: {
      en: "The app turns loose notes into three tasks.",
      es: "La app convierte notas sueltas en tres tareas.",
    },
  },
  {
    id: "cta",
    label: { en: "Call to action", es: "Llamada a la acción" },
    time: 7,
    passed: true,
    passedBefore: false,
    evidence: {
      en: "The revision adds “Try Orbit Notes free” and “Link in bio”.",
      es: "La revisión agrega “Prueba Orbit Notes gratis” y “Link en bio”.",
    },
  },
  {
    id: "length",
    label: { en: "Length 8 to 60 s", es: "Duración de 8 a 60 s" },
    time: 8,
    passed: true,
    passedBefore: true,
    evidence: { en: "The cut runs 9 seconds.", es: "El video dura 9 segundos." },
  },
];

const SOFIA_V1_CHECKS: ReviewCheck[] = [
  {
    id: "disclosure",
    label: { en: "Paid disclosure (#Ad)", es: "Aviso de publicidad (#Ad)" },
    time: 0,
    passed: false,
    evidence: {
      en: "No #Ad on screen or in the spoken intro.",
      es: "No hay #Ad en pantalla ni en la introducción hablada.",
    },
  },
  {
    id: "brand",
    label: { en: "Brand name", es: "Nombre de la marca" },
    time: 2,
    passed: true,
    evidence: {
      en: "She says “Orbit Notes” while opening the app.",
      es: "Dice “Orbit Notes” al abrir la app.",
    },
  },
  {
    id: "demo",
    label: { en: "Product demo", es: "Demo del producto" },
    time: 5,
    passed: true,
    evidence: {
      en: "Shows a class schedule turning into a study plan.",
      es: "Muestra un horario de clases que se vuelve plan de estudio.",
    },
  },
  {
    id: "cta",
    label: { en: "Call to action", es: "Llamada a la acción" },
    time: 9,
    passed: false,
    evidence: {
      en: "The clip ends without an invitation to try the app.",
      es: "El clip termina sin invitar a probar la app.",
    },
  },
  {
    id: "length",
    label: { en: "Length 8 to 60 s", es: "Duración de 8 a 60 s" },
    time: 11,
    passed: true,
    evidence: { en: "The cut runs 12 seconds.", es: "El video dura 12 segundos." },
  },
];

const CANVAS_THUMBS = [
  "/creators/reel-productivity.jpg",
  "/creators/creator-hero-portrait.jpg",
  "/creators/reel-skincare.jpg",
] as const;
const CANVAS_PLATFORMS: CreatorSocialId[] = ["tiktok", "instagram", "youtube"];
const CANVAS_THEMES: Text[] = [
  { en: "Study with me", es: "Estudia conmigo" },
  { en: "Morning plan in 60 s", es: "Plan de la mañana en 60 s" },
  { en: "Notes to tasks", es: "De notas a tareas" },
  { en: "Exam week setup", es: "Listos para exámenes" },
  { en: "Lecture recap", es: "Resumen de clase" },
  { en: "Sunday reset", es: "Reinicio del domingo" },
  { en: "Group project board", es: "Tablero del proyecto" },
];
// Mariana posts one Canvas video a day: two full months of 30, then this
// month's first 14 live and the next three scheduled. Views trend up.
function canvasPosts(): DemoDeliverable[] {
  const posts: DemoDeliverable[] = [];
  for (let k = 0; k < 77; k++) {
    const day = CANVAS_START + k;
    const month = Math.floor(k / 30) + 1;
    const number = (k % 30) + 1;
    const live = day <= 0;
    const theme = CANVAS_THEMES[k % CANVAS_THEMES.length];
    const fresh = day > -3 ? 0.55 : 1;
    posts.push({
      id: `cv-${month}-${number}`,
      campaignId: "cmp-orbit-canvas",
      creator: "mariana-fit",
      title: { en: `${theme.en} · #${number}`, es: `${theme.es} · #${number}` },
      status: live ? "published" : "scheduled",
      day,
      platform: CANVAS_PLATFORMS[k % 3],
      views: live ? Math.round((4100 + k * 62 + ((k * 7919) % 11) * 420) * fresh) : undefined,
      payUsd: 0,
      thumb: CANVAS_THUMBS[k % 3],
    });
  }
  return posts;
}

export const DEMO_DELIVERABLES: DemoDeliverable[] = [
  {
    id: "ugc-hook-1",
    campaignId: "cmp-orbit-ugc",
    creator: "daniela-ugc",
    title: { en: "Hook 1 · Problem first", es: "Hook 1 · Primero el problema" },
    status: "published",
    day: -5,
    platform: "tiktok",
    views: 18900,
    payUsd: 60,
    thumb: "/demo/orbit-v1.jpg",
  },
  {
    id: "ugc-hook-2",
    campaignId: "cmp-orbit-ugc",
    creator: "daniela-ugc",
    title: { en: "Hook 2 · Before and after", es: "Hook 2 · Antes y después" },
    version: 2,
    status: "review",
    day: 0,
    platform: "instagram",
    payUsd: 60,
    thumb: "/demo/orbit-v2.jpg",
    review: {
      media: {
        kind: "compare",
        before: "/demo/orbit-v1.mp4",
        after: "/demo/orbit-v2.mp4",
        posterBefore: "/demo/orbit-v1.jpg",
        posterAfter: "/demo/orbit-v2.jpg",
      },
      durationSec: 9,
      checks: ORBIT_V2_CHECKS,
      suggestion: {
        en: "All 5 brief requirements pass. V2 fixes the #Ad and call to action you asked for.",
        es: "Cumple los 5 requisitos del brief. La V2 corrige el #Ad y la llamada a la acción que pediste.",
      },
    },
  },
  {
    id: "ugc-hook-3",
    campaignId: "cmp-orbit-ugc",
    creator: "valentina-tech",
    title: { en: "Hook 3 · Side-by-side", es: "Hook 3 · Comparación" },
    status: "filming",
    day: 1,
    platform: "tiktok",
    payUsd: 110,
    thumb: "/creators/creator-hero-portrait.jpg",
  },
  {
    id: "ugc-hook-4",
    campaignId: "cmp-orbit-ugc",
    creator: "valentina-tech",
    title: { en: "Hook 4 · 30-second demo", es: "Hook 4 · Demo en 30 segundos" },
    status: "scheduled",
    day: 2,
    platform: "instagram",
    payUsd: 110,
    thumb: "/creators/reel-skincare.jpg",
  },
  ...canvasPosts(),
  {
    id: "campus-1",
    campaignId: "cmp-spring-hooks",
    creator: "sofia-apps",
    title: { en: "Hook 1 · First week of class", es: "Hook 1 · Primera semana de clases" },
    version: 1,
    status: "review",
    day: -1,
    platform: "tiktok",
    payUsd: 35,
    thumb: "/creators/reel-fitness.jpg",
    review: {
      media: { kind: "still", image: "/creators/reel-fitness.jpg" },
      durationSec: 12,
      checks: SOFIA_V1_CHECKS,
      suggestion: {
        en: "2 of 5 requirements are missing: the #Ad disclosure and the call to action.",
        es: "Faltan 2 de 5 requisitos: el aviso #Ad y la llamada a la acción.",
      },
      suggestedNote: {
        en: "Add #Ad in the first second and end with “Try Orbit Notes free, link in bio”.",
        es: "Agrega #Ad en el primer segundo y cierra con “Prueba Orbit Notes gratis, link en bio”.",
      },
    },
  },
  {
    id: "campus-2",
    campaignId: "cmp-spring-hooks",
    creator: "sofia-apps",
    title: { en: "Hook 2 · Exam week", es: "Hook 2 · Semana de exámenes" },
    status: "filming",
    day: 3,
    platform: "instagram",
    payUsd: 35,
    thumb: "/creators/reel-fitness.jpg",
  },
  {
    id: "campus-3",
    campaignId: "cmp-spring-hooks",
    creator: "sofia-apps",
    title: { en: "Hook 3 · Group project", es: "Hook 3 · Proyecto en equipo" },
    status: "planned",
    day: 6,
    platform: "tiktok",
    payUsd: 35,
    thumb: "/creators/reel-fitness.jpg",
  },
  {
    id: "campus-4",
    campaignId: "cmp-spring-hooks",
    creator: "sofia-apps",
    title: { en: "Hook 4 · Library hack", es: "Hook 4 · Truco de biblioteca" },
    status: "planned",
    day: 9,
    platform: "instagram",
    payUsd: 35,
    thumb: "/creators/reel-fitness.jpg",
  },
];

// Lucía accepted the Back-to-Campus invitation and is waiting for the brief.
export const ACCEPTED_INVITES = [{ creator: "lucia-daily", campaignId: "cmp-spring-hooks" as CampaignId }];

// ---------------------------------------------------------------------------
// Demo state the brand changes by acting: decisions, objections, settings.

export interface BrandDemoState {
  decisions: Record<string, { status: "approved" | "changes"; note?: string }>;
  briefsSent: string[];
  objection: { reason: string; detail: string; creators: string[] } | null;
  setupDismissed: boolean;
  team: { email: string; role: "admin" | "reviewer" }[];
  notify: Record<string, boolean>;
  // Creators are invited to a campaign, never to the brand in general.
  invites: Record<string, string>;
}

export const DEFAULT_BRAND_DEMO: BrandDemoState = {
  decisions: {},
  briefsSent: [],
  objection: null,
  setupDismissed: false,
  team: [],
  notify: { weekly: true, review: true, released: true, objection: true },
  invites: {},
};

const KEY = "onset-brand-demo-v1";
const listeners = new Set<() => void>();
let cachedRaw: string | null | undefined;
let cached: BrandDemoState = DEFAULT_BRAND_DEMO;

export function readBrandDemo(): BrandDemoState {
  if (typeof window === "undefined") return DEFAULT_BRAND_DEMO;
  try {
    const raw = window.localStorage.getItem(KEY);
    if (raw === cachedRaw) return cached;
    cachedRaw = raw;
    const parsed = raw ? (JSON.parse(raw) as Partial<BrandDemoState>) : {};
    cached = {
      ...DEFAULT_BRAND_DEMO,
      ...parsed,
      decisions: parsed.decisions && typeof parsed.decisions === "object" ? parsed.decisions : {},
      briefsSent: Array.isArray(parsed.briefsSent) ? parsed.briefsSent : [],
      team: Array.isArray(parsed.team) ? parsed.team : [],
      notify: { ...DEFAULT_BRAND_DEMO.notify, ...(parsed.notify ?? {}) },
      invites: parsed.invites && typeof parsed.invites === "object" ? parsed.invites : {},
    };
  } catch {
    cached = DEFAULT_BRAND_DEMO;
  }
  return cached;
}

export function updateBrandDemo(
  change: Partial<BrandDemoState> | ((state: BrandDemoState) => Partial<BrandDemoState>),
) {
  const current = readBrandDemo();
  const next = { ...current, ...(typeof change === "function" ? change(current) : change) };
  try {
    window.localStorage.setItem(KEY, JSON.stringify(next));
  } catch {
    // Private mode: keep the change for this page view only.
    cachedRaw = JSON.stringify(next);
    cached = next;
  }
  listeners.forEach((listener) => listener());
}

export function resetBrandDemo() {
  try {
    window.localStorage.removeItem(KEY);
  } catch {
    cachedRaw = null;
    cached = DEFAULT_BRAND_DEMO;
  }
  listeners.forEach((listener) => listener());
}

export function subscribeBrandDemo(listener: () => void) {
  listeners.add(listener);
  const onStorage = (event: StorageEvent) => {
    if (event.key === KEY) listener();
  };
  window.addEventListener("storage", onStorage);
  return () => {
    listeners.delete(listener);
    window.removeEventListener("storage", onStorage);
  };
}

// ---------------------------------------------------------------------------
// Derived views of the data, shared by every screen.

export function statusOf(d: DemoDeliverable, state: BrandDemoState): DeliverableStatus {
  const decision = state.decisions[d.id];
  if (!decision) return d.status;
  return decision.status === "approved" ? "approved" : "changes";
}

export function campaignById(id: string) {
  return DEMO_CAMPAIGNS.find((c) => c.id === id);
}

export function deliverablesOf(campaignId: string) {
  return DEMO_DELIVERABLES.filter((d) => d.campaignId === campaignId);
}

export function reviewQueue(state: BrandDemoState) {
  return DEMO_DELIVERABLES.filter((d) => d.review && statusOf(d, state) === "review");
}

const DONE: DeliverableStatus[] = ["approved", "scheduled", "published"];

// Classic UGC counts approved videos out of the brief; Canvas counts this
// month's posts that are live.
export function campaignProgress(c: DemoCampaign, state: BrandDemoState) {
  const items = deliverablesOf(c.id);
  if (c.format === "canvas") {
    const month = items.filter((d) => d.id.startsWith("cv-3-"));
    return { done: month.filter((d) => d.status === "published").length, total: c.target };
  }
  return { done: items.filter((d) => DONE.includes(statusOf(d, state))).length, total: c.target };
}

export function weeklyCost(payUsd: number) {
  const costs = campaignCosts(payUsd);
  return { pay: payUsd, fee: costs.fee, processing: costs.processing, total: costs.total };
}

export function activeCampaignsOn(day: number) {
  return DEMO_CAMPAIGNS.filter((c) => c.startDay <= day);
}

// One billing week: everything charged on its Day 1, with fees.
export function weekCharge(day1: number) {
  const pay = activeCampaignsOn(day1 + 6).reduce((sum, c) => sum + c.weeklyPayUsd, 0);
  return weeklyCost(pay);
}

export interface PayoutLine {
  id: string;
  creator: string;
  campaignId: CampaignId;
  payUsd: number;
  state: "release" | "awaiting" | "refund_risk" | "on_hold" | "objected";
  note: Text;
}

// What each creator gets for the current week and why.
export function currentPayouts(state: BrandDemoState, day9Label: Text): PayoutLine[] {
  const objected = new Set(state.objection?.creators ?? []);
  const line = (
    id: string,
    creator: string,
    campaignId: CampaignId,
    payUsd: number,
    base: Omit<PayoutLine, "id" | "creator" | "campaignId" | "payUsd">,
  ): PayoutLine =>
    objected.has(id)
      ? {
          id,
          creator,
          campaignId,
          payUsd,
          state: "objected",
          note: { en: "Objection sent · held until resolved", es: "Objeción enviada · retenido hasta resolver" },
        }
      : { id, creator, campaignId, payUsd, ...base };

  const hook2 = state.decisions["ugc-hook-2"]?.status;
  const campus = state.decisions["campus-1"]?.status;
  return [
    line("pay-daniela", "daniela-ugc", "cmp-orbit-ugc", 120, hook2 === "approved"
      ? { state: "release", note: { en: `Releases ${day9Label.en}`, es: `Se libera el ${day9Label.es}` } }
      : hook2 === "changes"
        ? { state: "on_hold", note: { en: "Hook 2 waiting for V3", es: "Hook 2 en espera de la V3" } }
        : { state: "awaiting", note: { en: "Hook 2 V2 is ready", es: "La V2 del Hook 2 está lista" } }),
    line("pay-valentina", "valentina-tech", "cmp-orbit-ugc", 220, {
      state: "refund_risk",
      note: { en: "Hook 3 or a $110 refund", es: "Hook 3 o reembolso de $110" },
    }),
    line("pay-mariana", "mariana-fit", "cmp-orbit-canvas", 200, {
      state: "release",
      note: { en: "7 of 7 posts live", es: "7 de 7 posts publicados" },
    }),
    line("pay-sofia", "sofia-apps", "cmp-spring-hooks", 140, campus === "approved"
      ? { state: "release", note: { en: `Releases ${day9Label.en}`, es: `Se libera el ${day9Label.es}` } }
      : campus === "changes"
        ? { state: "on_hold", note: { en: "On hold until V2 arrives", es: "En pausa hasta que llegue la V2" } }
        : { state: "awaiting", note: { en: "First draft is ready", es: "El primer borrador está listo" } }),
  ];
}

// ---------------------------------------------------------------------------
// Results: views of published videos in a window of days ending today.

export function publishedIn(from: number, to: number, campaignId?: string) {
  return DEMO_DELIVERABLES.filter(
    (d) =>
      d.status === "published" &&
      d.views &&
      d.day >= from &&
      d.day <= to &&
      (!campaignId || d.campaignId === campaignId),
  );
}

// Four-week windows, like Metricool's default: the last 28 days against the
// 28 before them, with weekly totals for both.
export const RESULTS_WINDOW = 28;

export function resultsFor(campaignId?: string) {
  const now = publishedIn(-27, 0, campaignId);
  const before = publishedIn(-55, -28, campaignId);
  const sum = (list: DemoDeliverable[]) => list.reduce((n, d) => n + (d.views ?? 0), 0);
  const views = sum(now);
  const prev = sum(before);
  const weeks = Array.from({ length: 8 }, (_, i) => {
    const from = -55 + i * 7;
    const to = from + 6;
    return {
      from,
      to,
      current: i >= 4,
      views: sum(publishedIn(from, to, campaignId)),
    };
  });
  const networks = (["tiktok", "instagram", "youtube"] as const).map((platform) => ({
    platform,
    views: sum(now.filter((d) => d.platform === platform)),
  }));
  const top = [...now].sort((a, b) => (b.views ?? 0) - (a.views ?? 0)).slice(0, 5);
  const campaigns = campaignId ? DEMO_CAMPAIGNS.filter((c) => c.id === campaignId) : DEMO_CAMPAIGNS;
  const byCampaign = campaigns.map((c) => ({ id: c.id, views: sum(now.filter((d) => d.campaignId === c.id)) }));
  const spend = [DAY1 - 21, DAY1 - 14, DAY1 - 7, DAY1].reduce((n, day1) => {
    const pay = campaigns
      .filter((c) => c.startDay <= day1 + 6)
      .reduce((s, c) => s + c.weeklyPayUsd, 0);
    return n + (pay ? weeklyCost(pay).total : 0);
  }, 0);
  return {
    views,
    prev,
    delta: prev ? Math.round(((views - prev) / prev) * 100) : null,
    posts: now.length,
    weeks,
    networks,
    top,
    byCampaign,
    spend: Math.round(spend * 100) / 100,
    costPer1k: views ? Math.round((spend / views) * 1000 * 100) / 100 : null,
  };
}

// ---------------------------------------------------------------------------
// Formatting.

export function formatUsd(n: number) {
  const digits = Number.isInteger(n) ? 0 : 2;
  return `$${n.toLocaleString("en-US", { minimumFractionDigits: digits, maximumFractionDigits: digits })}`;
}

export function formatViews(n: number) {
  if (n >= 999_950) return `${(n / 1_000_000).toFixed(1).replace(/\.0$/, "")}M`;
  if (n >= 999.5) return `${(n / 1_000).toFixed(1).replace(/\.0$/, "")}K`;
  return String(Math.round(n));
}
