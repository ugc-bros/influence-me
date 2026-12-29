"use client";

import {
  useEffect,
  useMemo,
  useRef,
  useState,
  type CSSProperties,
  type FormEvent,
} from "react";
import Image from "next/image";
import { createPortal } from "react-dom";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { AnimatePresence, motion } from "motion/react";
import {
  ArrowLeft,
  ArrowRight,
  Building2,
  Check,
  ChevronRight,
  Eye,
  Globe,
  Megaphone,
  Play,
  RefreshCw,
  Search,
  Sparkles,
  Target,
  TrendingUp,
  UserPlus,
  Users,
  Video,
  Wallet,
  X,
} from "lucide-react";
import { toast } from "sonner";
import { useLocale } from "@/lib/i18n";
import {
  currencies,
  currencyOptions,
  detectBrowserCurrency,
  type DisplayCurrency,
} from "@/lib/markets";
import rates from "@/lib/reference-rates.json";
import {
  DEFAULT_WORKSPACE_PROFILE,
  saveWorkspaceProfile,
  type OnboardingGoal,
  type OnboardingMetric,
} from "@/lib/workspace-preview";
import { OnsetSelect } from "@/components/OnsetSelect";
import {
  AnimatedNumber,
  ButtonAccentIcon,
  OnsetButton,
  OnsetMark,
  SegmentedControl,
} from "@/components/ui";
import { LanguageSwitcher } from "@/components/ui/LanguageSwitcher";
import { PlatformMark } from "@/components/ui/PlatformIcons";
import { ClipViewer, CreatorAvatar } from "@/components/app/ClipViewer";
import { CREATOR_BENCH as MATCH_BENCH } from "@/lib/creator-bench";
import { SignInLink } from "./CreatorParts";
import styles from "./BrandOnboarding.module.css";

const STEP_EASE = [0.22, 1, 0.36, 1] as const;

const STEP_VARIANTS = {
  enter: (dir: "forward" | "back") => ({
    opacity: 0,
    x: dir === "forward" ? 30 : -30,
    scale: 0.992,
    filter: "blur(3px)",
  }),
  center: {
    opacity: 1,
    x: 0,
    scale: 1,
    filter: "blur(0px)",
    transition: {
      duration: 0.27,
      ease: STEP_EASE,
    },
  },
  exit: (dir: "forward" | "back") => ({
    opacity: 0,
    x: dir === "forward" ? -24 : 24,
    scale: 0.992,
    filter: "blur(3px)",
    transition: {
      duration: 0.16,
      ease: STEP_EASE,
    },
  }),
};

const BENCH_VARIANTS = {
  enter: (dir: number) => ({
    opacity: 0,
    x: dir >= 0 ? 22 : -22,
    scale: 0.994,
  }),
  center: {
    opacity: 1,
    x: 0,
    scale: 1,
    transition: {
      duration: 0.23,
      ease: STEP_EASE,
    },
  },
  exit: (dir: number) => ({
    opacity: 0,
    x: dir >= 0 ? -18 : 18,
    scale: 0.994,
    transition: {
      duration: 0.14,
      ease: STEP_EASE,
    },
  }),
};

const AGE_RANGES = ["18-24", "25-34", "35-44", "45-54", "55+"] as const;

const GOAL_OPTIONS: {
  id: OnboardingGoal;
  icon: typeof Target;
  tagEn: string;
  tagEs: string;
  titleEn: string;
  titleEs: string;
  subEn: string;
  subEs: string;
  iconBg: string;
  iconColor: string;
}[] = [
  {
    id: "paid_ads",
    icon: Target,
    tagEn: "Classic UGC",
    tagEs: "UGC clásico",
    titleEn: "Paid ad creatives",
    titleEs: "Creativos para anuncios pagados",
    subEn: "Videos made to run as ads. Pay only per approved video.",
    subEs: "Videos pensados para pauta. Paga solo por corte aprobado.",
    iconBg: "linear-gradient(135deg, #eef3ff 0%, #dfe9ff 100%)",
    iconColor: "#2948e8",
  },
  {
    id: "organic_canvas",
    icon: TrendingUp,
    tagEn: "Canvas",
    tagEs: "Canvas",
    titleEn: "Organic content",
    titleEs: "Contenido orgánico diario",
    subEn: "Posts that build daily reach on TikTok, Instagram, and YouTube.",
    subEs: "Publicaciones diarias que construyen alcance en TikTok, IG y YouTube.",
    iconBg: "linear-gradient(135deg, #ecfdf5 0%, #d8fae8 100%)",
    iconColor: "#0f766e",
  },
  {
    id: "influencer",
    icon: Megaphone,
    tagEn: "Multi-creator",
    tagEs: "Multi-creador",
    titleEn: "Creator launches & agency",
    titleEs: "Lanzamientos y agencia",
    subEn: "Coordinated drops across multiple creators or client brands.",
    subEs: "Lanzamientos coordinados con varios creadores o marcas de clientes.",
    iconBg: "linear-gradient(135deg, #f3efff 0%, #e7dfff 100%)",
    iconColor: "#5b3df5",
  },
];

const EXPERIENCE_OPTIONS: {
  id: string;
  icon: typeof Sparkles;
  titleEn: string;
  titleEs: string;
  subEn: string;
  subEs: string;
  iconBg: string;
  iconColor: string;
}[] = [
  {
    id: "just_started",
    icon: Sparkles,
    titleEn: "Just getting started",
    titleEs: "Recién empezando",
    subEn: "No creator content running yet.",
    subEs: "Aún no tenemos contenido con creadores corriendo.",
    iconBg: "linear-gradient(135deg, #eef3ff 0%, #dfe9ff 100%)",
    iconColor: "#2948e8",
  },
  {
    id: "in_house",
    icon: Video,
    titleEn: "We create in-house",
    titleEs: "Producimos in-house",
    subEn: "Your own team scripts and films the content.",
    subEs: "Tu equipo interno graba y edita el contenido hoy.",
    iconBg: "linear-gradient(135deg, #ecfdf5 0%, #d8fae8 100%)",
    iconColor: "#0f766e",
  },
  {
    id: "agency",
    icon: Building2,
    titleEn: "We work with an agency",
    titleEs: "Trabajamos con una agencia",
    subEn: "Someone else currently runs your creator content.",
    subEs: "Un socio externo opera hoy tu contenido UGC.",
    iconBg: "linear-gradient(135deg, #f3efff 0%, #e7dfff 100%)",
    iconColor: "#5b3df5",
  },
  {
    id: "other_platform",
    icon: RefreshCw,
    titleEn: "We use another platform",
    titleEs: "Usamos otra plataforma",
    subEn: "Ready to switch to faster reviews and cleaner tracking.",
    subEs: "Listos para cambiar a revisiones rápidas y mejor seguimiento.",
    iconBg: "linear-gradient(135deg, #fff5eb 0%, #ffe8cf 100%)",
    iconColor: "#c2570b",
  },
];

const TARGET_PRESETS: Record<
  OnboardingMetric,
  readonly { labelEn: string; labelEs: string; value: number }[]
> = {
  views: [
    { labelEn: "100K views", labelEs: "100K vistas", value: 100_000 },
    { labelEn: "500K views", labelEs: "500K vistas", value: 500_000 },
    { labelEn: "1M views", labelEs: "1M vistas", value: 1_000_000 },
    { labelEn: "5M views", labelEs: "5M vistas", value: 5_000_000 },
    { labelEn: "10M views", labelEs: "10M vistas", value: 10_000_000 },
    { labelEn: "25M+ views", labelEs: "25M+ vistas", value: 25_000_000 },
  ],
  installs: [
    { labelEn: "2.5K installs", labelEs: "2.5K descargas", value: 2_500 },
    { labelEn: "10K installs", labelEs: "10K descargas", value: 10_000 },
    { labelEn: "20K installs", labelEs: "20K descargas", value: 20_000 },
    { labelEn: "50K installs", labelEs: "50K descargas", value: 50_000 },
    { labelEn: "100K installs", labelEs: "100K descargas", value: 100_000 },
    { labelEn: "250K+ installs", labelEs: "250K+ descargas", value: 250_000 },
  ],
  customers: [
    { labelEn: "100 customers", labelEs: "100 clientes", value: 100 },
    { labelEn: "500 customers", labelEs: "500 clientes", value: 500 },
    { labelEn: "1K customers", labelEs: "1K clientes", value: 1_000 },
    { labelEn: "5K customers", labelEs: "5K clientes", value: 5_000 },
    { labelEn: "10K customers", labelEs: "10K clientes", value: 10_000 },
    { labelEn: "25K+ customers", labelEs: "25K+ clientes", value: 25_000 },
  ],
};

// Plan math measured frame by frame in references/SideShift-UI-recorte.mp4 (00:45 to 00:52).
// It is linear per post, not per creator:
//   30 posts    -> 1 creator,  337.9K views, 3.1K installs,   $800
//   40 posts    -> 2 creators, 450.6K views, 4.1K installs,   $1,066
//   690 posts   -> 23,         7.8M,         70.8K,           $18,400
//   2,520 posts -> 84,         28.4M,        258.4K,          $67,200
//   3,000 posts -> 100+,       33.8M+,       307.6K+,         $80,000+ (the slider stops here)
const POSTS_PER_CREATOR = 30;
const BASE_SPEND_PER_CREATOR_USD = 800; // per creator a month, plus view bonuses
const PLAN_MIN_POSTS = 30;
const PLAN_MAX_POSTS = 3000;
const PLAN_POST_STEP = 10;
const PLAN_DEFAULT_CAP = 450; // a big target opens at 450 posts, as in the video
const VIEWS_PER_POST = 11_264;
const INSTALLS_PER_VIEW = 0.009104; // about 102.5 installs per post
const CUSTOMERS_PER_VIEW = 0.0015; // the video never shows customers: our own estimate

// The slider is not linear either: the first 40% of the track covers 30 to 470
// posts, so small plans stay easy to set. Points are [track position, posts].
const SLIDER_CURVE: readonly (readonly [number, number])[] = [
  [0, 30],
  [0.4, 470],
  [0.55, 690],
  [0.86, 1920],
  [0.95, 2520],
  [1, 3000],
];
const SLIDER_MARKS = [30, 450, 1000, 2000, 3000] as const;

function clampPosts(posts: number): number {
  const snapped = Math.round(posts / PLAN_POST_STEP) * PLAN_POST_STEP;
  return Math.min(PLAN_MAX_POSTS, Math.max(PLAN_MIN_POSTS, snapped));
}

function sliderPositionToPosts(position: number): number {
  const x = Math.min(1, Math.max(0, position));
  for (let i = 1; i < SLIDER_CURVE.length; i++) {
    const [x0, y0] = SLIDER_CURVE[i - 1];
    const [x1, y1] = SLIDER_CURVE[i];
    if (x <= x1) return clampPosts(y0 + ((x - x0) / (x1 - x0)) * (y1 - y0));
  }
  return PLAN_MAX_POSTS;
}

function postsToSliderPosition(posts: number): number {
  const y = Math.min(PLAN_MAX_POSTS, Math.max(PLAN_MIN_POSTS, posts));
  for (let i = 1; i < SLIDER_CURVE.length; i++) {
    const [x0, y0] = SLIDER_CURVE[i - 1];
    const [x1, y1] = SLIDER_CURVE[i];
    if (y <= y1) return x0 + ((y - y0) / (y1 - y0)) * (x1 - x0);
  }
  return 1;
}

function metricPerView(metric: OnboardingMetric): number {
  return metric === "views"
    ? 1
    : metric === "installs"
      ? INSTALLS_PER_VIEW
      : CUSTOMERS_PER_VIEW;
}

function postsNeededForTarget(
  metric: OnboardingMetric,
  targetVal: number,
): number {
  const perPost = VIEWS_PER_POST * metricPerView(metric);
  const steps = Math.ceil(targetVal / perPost / PLAN_POST_STEP);
  return clampPosts(steps * PLAN_POST_STEP);
}

function estimatePlanMetrics(metric: OnboardingMetric, postsPerMonth: number) {
  const posts = clampPosts(postsPerMonth);
  const views = posts * VIEWS_PER_POST;
  return {
    posts,
    creators: Math.ceil(posts / POSTS_PER_CREATOR),
    views,
    projectedMetric: Math.round(views * metricPerView(metric)),
    // Integer math first, so 30 posts is exactly $800 and 40 floors to $1,066.
    spendUsd: Math.floor((posts * BASE_SPEND_PER_CREATOR_USD) / POSTS_PER_CREATOR),
    atMax: posts >= PLAN_MAX_POSTS,
  };
}

interface SampleBrand {
  name: string;
  domain: string;
  storeLabel: string;
  subtitleEn: string;
  subtitleEs: string;
  type: string;
  niches: readonly string[];
  summaryEn: string;
  summaryEs: string;
}

const APP_CATALOG: readonly SampleBrand[] = [
  {
    name: "Orbit Notes",
    domain: "orbit-notes.app",
    storeLabel: "apps.apple.com/orbit-notes",
    subtitleEn: "Voice & study notes app",
    subtitleEs: "App de notas por voz y estudio",
    type: "App",
    niches: ["Apps", "Education & Learning"],
    summaryEn:
      "Orbit Notes turns spoken ideas and lectures into structured daily tasks and study cards in seconds.",
    summaryEs:
      "Orbit Notes convierte ideas habladas y clases en tareas diarias y tarjetas de estudio en segundos.",
  },
  {
    name: "Parlate",
    domain: "parlate.app",
    storeLabel: "apps.apple.com/parlate",
    subtitleEn: "AI voice notes & productivity",
    subtitleEs: "Notas de voz con IA y productividad",
    type: "App",
    niches: ["Apps", "SaaS & Productivity"],
    summaryEn:
      "Parlate captures natural spoken thoughts and transforms them into crisp messages, notes, and follow-ups.",
    summaryEs:
      "Parlate captura ideas habladas y las transforma en notas, mensajes y pendientes claros al instante.",
  },
  {
    name: "ScanFlash",
    domain: "scanflash.app",
    storeLabel: "apps.apple.com/scanflash",
    subtitleEn: "Smart flashcard scanner",
    subtitleEs: "Escáner inteligente de tarjetas",
    type: "App",
    niches: ["Education & Learning", "Apps"],
    summaryEn:
      "ScanFlash converts textbook pages and handwritten notes into spaced-repetition flashcards in one tap.",
    summaryEs:
      "ScanFlash convierte páginas de libros y apuntes en tarjetas de estudio con repetición espaciada en un toque.",
  },
  {
    name: "Kora Fit",
    domain: "korafit.co",
    storeLabel: "apps.apple.com/korafit",
    subtitleEn: "Recovery & daily mobility",
    subtitleEs: "Recuperación y movilidad diaria",
    type: "DTC",
    niches: ["Health & Fitness", "Home & Lifestyle"],
    summaryEn:
      "Kora Fit designs everyday recovery gear and guided mobility routines for busy runners and athletes.",
    summaryEs:
      "Kora Fit diseña equipo de recuperación diario y rutinas guiadas de movilidad para corredores y atletas.",
  },
];

const BUSINESS_TYPES = [
  { value: "DTC", en: "DTC", es: "DTC" },
  { value: "App", en: "App", es: "App" },
  { value: "SaaS", en: "SaaS", es: "SaaS" },
  { value: "Agency", en: "Agency", es: "Agencia" },
  { value: "Service", en: "Service", es: "Servicios" },
  { value: "Other", en: "Other", es: "Otro" },
] as const;

const BRAND_NICHES: readonly { id: string; en: string; es: string }[] = [
  { id: "Apps", en: "Apps", es: "Apps" },
  { id: "Education & Learning", en: "Education & Learning", es: "Educación" },
  { id: "Beauty & Skincare", en: "Beauty & Skincare", es: "Belleza y Skincare" },
  { id: "Health & Fitness", en: "Health & Fitness", es: "Salud y Fitness" },
  { id: "Food & Drink", en: "Food & Drink", es: "Comida y Bebidas" },
  { id: "SaaS & Productivity", en: "SaaS & Productivity", es: "SaaS y Productividad" },
  { id: "Fintech", en: "Fintech", es: "Fintech" },
  { id: "Home & Lifestyle", en: "Home & Lifestyle", es: "Hogar y Estilo de vida" },
];


function cleanDomain(raw: string): string {
  const trimmed = raw.trim().replace(/^https?:\/\//i, "").replace(/^www\./i, "");
  return trimmed.split("/")[0] || "yourbrand.com";
}

function inferBrandName(raw: string): string {
  const host = cleanDomain(raw).split(".")[0] || "Your Brand";
  return host
    .replace(/[-_]+/g, " ")
    .replace(/\b\w/g, (c) => c.toUpperCase());
}

function formatCompact(num: number): string {
  // One decimal, dropping a trailing ".0": 1,013,760 reads "1M", like SideShift.
  const trim = (value: number) => value.toFixed(1).replace(/\.0$/, "");
  if (num >= 999_950) return `${trim(num / 1_000_000)}M`;
  if (num >= 999.5) return `${trim(num / 1_000)}K`;
  return Math.round(num).toLocaleString("en-US");
}

function convertUsd(usd: number, currency: DisplayCurrency): number {
  if (currency === "USD") return Math.round(usd);
  if (currency === "MXN") return Math.round(usd * 17.5);
  const rate = rates[currency].rate;
  return Math.round(usd * rate);
}

function formatCurrencyAmount(currency: DisplayCurrency, amount: number): string {
  return `${currencies[currency].symbol}${Math.round(amount).toLocaleString("en-US")}`;
}

export function BrandOnboarding({
  initialEmail,
  initialCurrency = "USD",
  onSwitchToCreator,
  signInHref,
}: {
  initialEmail?: string;
  initialCurrency?: DisplayCurrency;
  onSwitchToCreator: () => void;
  signInHref?: string;
}) {
  const router = useRouter();
  const [locale] = useLocale();
  const es = locale === "es";

  const [step, setStep] = useState(0);
  const [maxReached, setMaxReached] = useState(0);
  const [direction, setDirection] = useState<"forward" | "back">("forward");
  const stageRef = useRef<HTMLElement>(null);
  const [currency, setCurrency] = useState<DisplayCurrency>(initialCurrency);
  const [currencyManual, setCurrencyManual] = useState(false);

  // Step 1: Goal (1-click auto-advance)
  const [goal, setGoal] = useState<OnboardingGoal | null>(null);

  // Step 2: Experience (1-click auto-advance)
  const [experience, setExperience] = useState<string | null>(null);

  // Step 3: Target (1-click auto-advance, exact SideShift cadence!)
  const [metric, setMetric] = useState<OnboardingMetric>("installs");
  const [monthlyTarget, setMonthlyTarget] = useState<number | null>(null);

  // Step 4: Website / App (clean selection without vanishing!)
  const [sourceMode, setSourceMode] = useState<"website" | "app">("website");
  const [siteInput, setSiteInput] = useState(
    initialEmail && initialEmail.includes("@") && !initialEmail.includes("gmail")
      ? initialEmail.split("@")[1]
      : "",
  );
  const [selectedApp, setSelectedApp] = useState<SampleBrand | null>(null);
  const [appDropdownOpen, setAppDropdownOpen] = useState(false);

  // Step 5: AI Research & Editable Brand Details + Target Age Ranges
  const [researchPhase, setResearchPhase] = useState<"animating" | "review">(
    "review",
  );
  const [researchTick, setResearchTick] = useState(0);
  const [researchProgress, setResearchProgress] = useState(0);
  const [brandName, setBrandName] = useState("");
  const [brandDomain, setBrandDomain] = useState("");
  const [brandType, setBrandType] = useState("App");
  const [brandNiches, setBrandNiches] = useState<string[]>([
    "Apps",
    "Education & Learning",
  ]);
  const [ageRanges, setAgeRanges] = useState<string[]>(["18-24", "25-34"]);
  const [brandSummary, setBrandSummary] = useState("");

  // Step 6: Open Plan Builder Slider
  const [postsPerMonth, setPostsPerMonth] = useState(90);

  // Step 7: Campaign Build Simulation & Top 8 Creator Match Bench
  const [buildPhase, setBuildPhase] = useState<"animating" | "bench">("bench");
  const [buildTick, setBuildTick] = useState(0);
  const [buildProgress, setBuildProgress] = useState(0);
  const [benchIndex, setBenchIndex] = useState(0);
  const [benchDir, setBenchDir] = useState(1);
  const [clipViewer, setClipViewer] = useState<number | null>(null);
  const [invitedHandles, setInvitedHandles] = useState<string[]>([]);
  const [skippedHandles, setSkippedHandles] = useState<string[]>([]);
  const [benchSummary, setBenchSummary] = useState(false);

  useEffect(() => {
    if (currencyManual) return;
    const detected = detectBrowserCurrency();
    if (detected && detected !== initialCurrency) {
      const id = window.setTimeout(() => setCurrency(detected), 0);
      return () => window.clearTimeout(id);
    }
  }, [currencyManual, initialCurrency]);

  const steps = es
    ? [
        "Objetivo",
        "Experiencia",
        "Meta",
        "Sitio web",
        "Tu marca",
        "Plan",
        "Creadores",
      ]
    : [
        "Goal",
        "Experience",
        "Target",
        "Website",
        "Research",
        "Plan",
        "Build",
      ];

  const progressPct = Math.round(((step + 1) / steps.length) * 100);

  function goToStep(next: number) {
    setDirection(next >= step ? "forward" : "back");
    setStep(next);
    setMaxReached((prev) => Math.max(prev, next));
    stageRef.current?.scrollTo({ top: 0, behavior: "smooth" });
  }

  function handleCurrencyChange(next: DisplayCurrency) {
    setCurrency(next);
    setCurrencyManual(true);
    try {
      document.cookie = `onset-currency=${next}; path=/; max-age=31536000; samesite=lax`;
    } catch {
      // Ignore cookie write errors.
    }
  }

  // Step 1: 1-click instant advance (SideShift 00:00)
  function pickGoal(next: OnboardingGoal) {
    setGoal(next);
    window.setTimeout(() => goToStep(1), 170);
  }

  // Step 2: 1-click instant advance (SideShift 00:08)
  function pickExperience(next: string) {
    setExperience(next);
    window.setTimeout(() => goToStep(2), 170);
  }

  // Step 3: 1-click target pick -> auto-advance to Website (SideShift 00:24)
  function pickTarget(value: number) {
    setMonthlyTarget(value);
    // SideShift opens a big target at 450 posts; "Preset to hit your target" goes the rest of the way.
    setPostsPerMonth(Math.min(PLAN_DEFAULT_CAP, postsNeededForTarget(metric, value)));
    window.setTimeout(() => goToStep(3), 180);
  }

  // Step 4: App catalog filter (SideShift 00:32)
  const filteredApps = useMemo(() => {
    const q = siteInput.trim().toLowerCase();
    if (!q) return APP_CATALOG;
    return APP_CATALOG.filter(
      (item) =>
        item.name.toLowerCase().includes(q) ||
        item.domain.toLowerCase().includes(q) ||
        item.subtitleEn.toLowerCase().includes(q) ||
        item.subtitleEs.toLowerCase().includes(q),
    );
  }, [siteInput]);

  function selectSampleBrand(item: SampleBrand) {
    setSelectedApp(item);
    setSiteInput(sourceMode === "app" ? item.name : item.domain);
    setAppDropdownOpen(false);
  }

  function startResearch() {
    const chosen =
      selectedApp ??
      APP_CATALOG.find(
        (item) =>
          item.name.toLowerCase() === siteInput.trim().toLowerCase() ||
          item.domain.toLowerCase() === cleanDomain(siteInput).toLowerCase(),
      );

    if (chosen) {
      setBrandDomain(
        sourceMode === "app" ? chosen.storeLabel : chosen.domain,
      );
      setBrandName(chosen.name);
      setBrandType(chosen.type);
      setBrandNiches([...chosen.niches]);
      setBrandSummary(es ? chosen.summaryEs : chosen.summaryEn);
    } else if (siteInput.trim()) {
      const domain = cleanDomain(siteInput);
      const inferred = inferBrandName(siteInput);
      setBrandDomain(domain);
      setBrandName(inferred);
      setBrandType(sourceMode === "app" ? "App" : "DTC");
      setBrandSummary(
        es
          ? `${inferred} ayuda a sus clientes a resolver su día a día más rápido con demostraciones claras y videos auténticos.`
          : `${inferred} helps customers move faster with clear product walkthroughs and creator-led short videos.`,
      );
    }

    setResearchPhase("animating");
    setResearchTick(0);
    setResearchProgress(0.1);
    goToStep(4);
  }

  // Step 5A: Research animation timers
  useEffect(() => {
    if (step !== 4 || researchPhase !== "animating") return;
    const t1 = window.setTimeout(() => {
      setResearchTick(1);
      setResearchProgress(0.42);
    }, 620);
    const t2 = window.setTimeout(() => {
      setResearchTick(2);
      setResearchProgress(0.76);
    }, 1280);
    const t3 = window.setTimeout(() => {
      setResearchTick(3);
      setResearchProgress(1);
    }, 1880);
    const t4 = window.setTimeout(() => {
      setResearchPhase("review");
    }, 2250);
    return () => {
      window.clearTimeout(t1);
      window.clearTimeout(t2);
      window.clearTimeout(t3);
      window.clearTimeout(t4);
    };
  }, [step, researchPhase]);

  function toggleBrandNiche(nicheId: string) {
    setBrandNiches((prev) => {
      if (prev.includes(nicheId)) {
        return prev.length > 1 ? prev.filter((item) => item !== nicheId) : prev;
      }
      if (prev.length >= 4) return [...prev.slice(1), nicheId];
      return [...prev, nicheId];
    });
  }

  function toggleAgeRange(range: string) {
    setAgeRanges((prev) => {
      if (prev.includes(range)) {
        return prev.length > 1 ? prev.filter((item) => item !== range) : prev;
      }
      return [...prev, range];
    });
  }

  function refineSummaryWithAi() {
    const cleanName = brandName.trim() || DEFAULT_WORKSPACE_PROFILE.brandName;
    const focusLine =
      goal === "paid_ads"
        ? es
          ? "anuncios directos a conversión para TikTok, Reels y Shorts"
          : "conversion-ready ad hooks built for TikTok, Reels, and Shorts"
        : es
          ? "videos orgánicos diarios que convierten vistas en usuarios activos"
          : "authentic daily short videos that turn organic views into active users";
    setBrandSummary(
      es
        ? `${cleanName} ofrece resultados rápidos desde los primeros 3 segundos. Buscamos creadores que filmen ${focusLine} para edades ${ageRanges.join(", ")}.`
        : `${cleanName} delivers clear value viewers notice in the first 3 seconds. Looking for creators filming ${focusLine} for ages ${ageRanges.join(", ")}.`,
    );
    toast.success(
      es ? "Resumen optimizado con IA." : "Summary refined with AI.",
    );
  }

  // Step 6: SideShift-aligned dynamic slider & projection calculator
  const resolvedTarget = monthlyTarget ?? TARGET_PRESETS[metric][1].value;
  const planEstimate = useMemo(
    () => estimatePlanMetrics(metric, postsPerMonth),
    [metric, postsPerMonth],
  );
  const {
    posts: activeVideosPerMonth,
    creators: plannedCreators,
    views: projectedViews,
    projectedMetric: projectedMetricValue,
    spendUsd: plannedSpendUsd,
    atMax: planAtMax,
  } = planEstimate;
  const maxSuffix = planAtMax ? "+" : "";
  const targetPresets = TARGET_PRESETS[metric];
  const targetSuffix =
    resolvedTarget === targetPresets[targetPresets.length - 1].value ? "+" : "";
  const hitsTarget = projectedMetricValue >= resolvedTarget;
  const plannedSpendLocal = convertUsd(plannedSpendUsd, currency);
  const sliderPosition = postsToSliderPosition(activeVideosPerMonth);

  function matchPlanToTarget() {
    setPostsPerMonth(postsNeededForTarget(metric, resolvedTarget));
  }

  function startBuild() {
    setBuildPhase("animating");
    setBuildTick(0);
    setBuildProgress(0.1);
    goToStep(6);
  }

  // Step 7A: 4-step live campaign build timers
  useEffect(() => {
    if (step !== 6 || buildPhase !== "animating") return;
    const t1 = window.setTimeout(() => {
      setBuildTick(1);
      setBuildProgress(0.38);
    }, 520);
    const t2 = window.setTimeout(() => {
      setBuildTick(2);
      setBuildProgress(0.7);
    }, 1150);
    const t3 = window.setTimeout(() => {
      setBuildTick(3);
      setBuildProgress(1);
    }, 1780);
    const t4 = window.setTimeout(() => {
      setBuildPhase("bench");
    }, 2180);
    return () => {
      window.clearTimeout(t1);
      window.clearTimeout(t2);
      window.clearTimeout(t3);
      window.clearTimeout(t4);
    };
  }, [step, buildPhase]);

  const activeCreator = MATCH_BENCH[benchIndex] ?? MATCH_BENCH[0];
  const isCreatorInvited = invitedHandles.includes(activeCreator.handle);
  const isCreatorPassed = skippedHandles.includes(activeCreator.handle);
  const reviewedCount = invitedHandles.length + skippedHandles.length;
  const invitedCreators = MATCH_BENCH.filter((creator) =>
    invitedHandles.includes(creator.handle),
  );

  // Every decision moves to the next creator nobody has decided on yet; once all
  // 8 are decided the deck ends in a summary instead of looping back to the first.
  function decideActiveCreator(decision: "invite" | "pass") {
    const handle = activeCreator.handle;
    const nextInvited = invitedHandles.filter((item) => item !== handle);
    const nextSkipped = skippedHandles.filter((item) => item !== handle);
    if (decision === "invite") nextInvited.push(handle);
    else nextSkipped.push(handle);
    setInvitedHandles(nextInvited);
    setSkippedHandles(nextSkipped);
    setBenchDir(1);

    for (let offset = 1; offset <= MATCH_BENCH.length; offset++) {
      const idx = (benchIndex + offset) % MATCH_BENCH.length;
      const candidate = MATCH_BENCH[idx].handle;
      if (!nextInvited.includes(candidate) && !nextSkipped.includes(candidate)) {
        setBenchIndex(idx);
        return;
      }
    }
    setBenchSummary(true);
  }

  function undoInviteActiveCreator() {
    setInvitedHandles((prev) =>
      prev.filter((item) => item !== activeCreator.handle),
    );
  }

  function openBenchCreator(idx: number) {
    setBenchDir(benchSummary || idx >= benchIndex ? 1 : -1);
    setBenchIndex(idx);
    setBenchSummary(false);
    setClipViewer(null);
  }

  function inviteFromViewer() {
    setClipViewer(null);
    if (!isCreatorInvited) decideActiveCreator("invite");
  }

  // Arrow keys: left passes, right invites (shown on the buttons). With the clip
  // viewer open they move between clips instead, and Escape closes it.
  useEffect(() => {
    if (step !== 6 || buildPhase !== "bench") return;
    function onKeyDown(event: KeyboardEvent) {
      if (event.metaKey || event.ctrlKey || event.altKey || event.repeat) return;
      const target = event.target as HTMLElement | null;
      if (
        target &&
        (target.tagName === "INPUT" ||
          target.tagName === "TEXTAREA" ||
          target.isContentEditable)
      ) {
        return;
      }
      if (clipViewer !== null) {
        const count = activeCreator.clips.length;
        if (event.key === "Escape") setClipViewer(null);
        else if (event.key === "ArrowRight") setClipViewer((clipViewer + 1) % count);
        else if (event.key === "ArrowLeft") setClipViewer((clipViewer - 1 + count) % count);
        else return;
        event.preventDefault();
        return;
      }
      if (benchSummary) return;
      if (event.key === "ArrowRight") {
        event.preventDefault();
        decideActiveCreator("invite");
      } else if (event.key === "ArrowLeft") {
        event.preventDefault();
        decideActiveCreator("pass");
      }
    }
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  });

  function finishBrandOnboarding(overrideInvites?: string[]) {
    const finalName = brandName.trim() || DEFAULT_WORKSPACE_PROFILE.brandName;
    const finalDomain = brandDomain.trim() || cleanDomain(siteInput);
    const finalWebsite = finalDomain.startsWith("http")
      ? finalDomain
      : `https://${finalDomain}`;

    saveWorkspaceProfile({
      role: "brand",
      brandName: finalName,
      brandWebsite: finalWebsite,
      brandSummary:
        brandSummary.trim() || DEFAULT_WORKSPACE_PROFILE.brandSummary,
      brandType,
      brandNiches: brandNiches.length
        ? brandNiches
        : DEFAULT_WORKSPACE_PROFILE.brandNiches,
      brandFocus:
        goal === "paid_ads"
          ? "classic_ugc"
          : goal === "organic_canvas"
            ? "canvas"
            : "both",
      goal: goal ?? "organic_canvas",
      experience: experience ?? "just_started",
      metric,
      monthlyTarget: resolvedTarget,
      targetAgeRanges: ageRanges,
      targetAudienceNote: "",
      plannedPostsPerMonth: activeVideosPerMonth,
      plannedCreators,
      plannedSpendUsd,
      invitedCreators: overrideInvites ?? invitedHandles,
      onboarded: true,
    });

    toast.success(
      es
        ? `Workspace de ${finalName} listo con 14 días gratis.`
        : `${finalName} workspace ready with your 14-day free trial.`,
    );
    router.push("/app/brand");
  }

  const isAnimating =
    (step === 4 && researchPhase === "animating") ||
    (step === 6 && buildPhase === "animating");

  const displayBrandName =
    brandName.trim() || DEFAULT_WORKSPACE_PROFILE.brandName;
  const displayDomain = brandDomain.trim() || cleanDomain(siteInput);
  const metricUnitLabel =
    metric === "views"
      ? es
        ? "vistas / mes"
        : "views / mo"
      : metric === "installs"
        ? es
          ? "descargas / mes"
          : "installs / mo"
        : es
          ? "clientes / mes"
          : "customers / mo";

  const stageSizeClass =
    (step === 4 && researchPhase === "review") || step === 5
      ? styles.stageInnerWide
      : step === 6 && buildPhase === "bench"
        ? styles.stageInnerBench
        : "";

  const stageViewKey =
    step === 4 && researchPhase === "animating"
      ? "brand-research-sim"
      : step === 6 && buildPhase === "animating"
        ? "brand-build-sim"
        : `brand-step-${step}`;

  return (
    <div className={styles.shell}>
      {/* Slim Royal-Navy Left Rail */}
      <aside
        className={styles.rail}
        aria-label={
          es ? "Pasos de configuración de marca" : "Brand onboarding steps"
        }
      >
        <div className={styles.railHeader}>
          <div className={styles.railTop}>
            <Link href="/" className={styles.railBrand}>
              <OnsetMark size={28} tone="dark" />
              <span>Onset</span>
            </Link>
          </div>

          <div className={styles.progressBlock}>
            <div className={styles.progressMeta}>
              <span>{es ? "Configuración" : "Setup"}</span>
              <strong>
                {step + 1} / {steps.length}
              </strong>
            </div>
            <div className={styles.progressTrack} aria-hidden="true">
              <div
                className={styles.progressFill}
                style={{ width: `${progressPct}%` }}
              />
            </div>
          </div>
        </div>

        <nav
          className={styles.stepList}
          aria-label={es ? "Progreso" : "Progress"}
        >
          {steps.map((label, idx) => {
            const active = step === idx;
            const done = step > idx;
            const canJump =
              !isAnimating && (idx <= maxReached || idx <= step + 1);
            return (
              <button
                key={label}
                type="button"
                disabled={!canJump}
                onClick={() => {
                  if (!canJump) return;
                  if (idx === 4) setResearchPhase("review");
                  if (idx === 6) setBuildPhase("bench");
                  goToStep(idx);
                }}
                className={[
                  styles.stepBtn,
                  active ? styles.stepBtnActive : "",
                  done ? styles.stepBtnDone : "",
                ]
                  .filter(Boolean)
                  .join(" ")}
              >
                {active && (
                  <motion.span
                    layoutId="brand-rail-active"
                    className={styles.stepActiveBg}
                    transition={{ type: "spring", stiffness: 460, damping: 36 }}
                    aria-hidden="true"
                  />
                )}
                <span className={styles.stepDot} aria-hidden="true">
                  {done ? <Check size={13} strokeWidth={3} /> : idx + 1}
                </span>
                <span className={styles.stepLabel}>{label}</span>
              </button>
            );
          })}
        </nav>

        <div className={styles.railFooter}>
          <button
            type="button"
            onClick={onSwitchToCreator}
            className={styles.switchRoleBtn}
          >
            <span>{es ? "¿Eres creador?" : "Joining as a creator?"}</span>
            <ChevronRight size={15} />
          </button>
          {signInHref && <SignInLink href={signInHref} />}
        </div>
      </aside>

      {/* Seamless Floating White Canvas */}
      <div className={styles.canvasWrap}>
        <header className={styles.topBar}>
          <div className={styles.topBarLeft}>
            <AnimatePresence mode="wait" initial={false}>
              {!isAnimating &&
                (step > 0 ? (
                  <motion.button
                    key="back-step"
                    type="button"
                    initial={{ opacity: 0, x: -6 }}
                    animate={{ opacity: 1, x: 0 }}
                    exit={{ opacity: 0, x: -6 }}
                    transition={{ duration: 0.16, ease: STEP_EASE }}
                    onClick={() => {
                      if (step === 4) setResearchPhase("review");
                      if (step === 6) setBuildPhase("bench");
                      goToStep(step - 1);
                    }}
                    className={styles.topBackBtn}
                  >
                    <ArrowLeft size={15} />
                    <span>{es ? "Atrás" : "Back"}</span>
                  </motion.button>
                ) : (
                  <motion.div
                    key="back-home"
                    initial={{ opacity: 0, x: -6 }}
                    animate={{ opacity: 1, x: 0 }}
                    exit={{ opacity: 0, x: -6 }}
                    transition={{ duration: 0.16, ease: STEP_EASE }}
                  >
                    <Link
                      href="/"
                      transitionTypes={["nav-back"]}
                      className={styles.topBackBtn}
                    >
                      <ArrowLeft size={15} />
                      <span>{es ? "Volver al inicio" : "Back to home"}</span>
                    </Link>
                  </motion.div>
                ))}
            </AnimatePresence>
          </div>
          <LanguageSwitcher compact />
        </header>

        <main ref={stageRef} className={styles.stage}>
          <AnimatePresence mode="wait" custom={direction} initial={false}>
            {/* STEP 5A: LIVE AI RESEARCH SIMULATION (SideShift 00:36) */}
            {step === 4 && researchPhase === "animating" ? (
              <motion.div
                key={stageViewKey}
                custom={direction}
                variants={STEP_VARIANTS}
                initial="enter"
                animate="center"
                exit="exit"
                className={styles.buildStage}
              >
                <div className={styles.sparkBadge} aria-hidden="true">
                  {researchTick >= 3 ? (
                    <Check size={22} strokeWidth={2.8} />
                  ) : (
                    <Sparkles size={22} />
                  )}
                </div>

                <div className={styles.buildHeading}>
                  <h1>
                    {researchTick === 0
                      ? es
                        ? `Leyendo ${displayDomain}`
                        : `Reading ${displayDomain}`
                      : researchTick === 1
                        ? es
                          ? "Extrayendo lo que vendes"
                          : "Extracting what you sell"
                        : researchTick === 2
                          ? es
                            ? "Armando tu perfil"
                            : "Building your profile"
                          : es
                            ? "Perfil listo."
                            : "Profile built."}
                  </h1>
                  <p>
                    {es
                      ? "Leemos tu sitio una vez para armar tu brief, nicho y creadores compatibles."
                      : "We read your site once to build your brief, niche, and creator matches."}
                  </p>
                </div>

                <div className={styles.buildBarTrack} aria-hidden="true">
                  <div
                    className={styles.buildBarFill}
                    style={{ width: `${Math.round(researchProgress * 100)}%` }}
                  />
                </div>

                <div className={styles.taskStack}>
                  <div
                    className={[
                      styles.taskCard,
                      researchTick === 0
                        ? styles.taskCardActive
                        : styles.taskCardDone,
                    ].join(" ")}
                  >
                    <span className={styles.taskCircle}>
                      {researchTick > 0 ? (
                        <Check size={13} strokeWidth={3} />
                      ) : (
                        1
                      )}
                    </span>
                    <div className={styles.taskBody}>
                      <span className={styles.taskTag}>
                        {researchTick > 0
                          ? es
                            ? "COMPLETADO"
                            : "COMPLETED"
                          : es
                            ? "EN PROGRESO"
                            : "IN PROGRESS"}
                      </span>
                      <strong>
                        {es
                          ? `Leyendo ${displayDomain}`
                          : `Reading ${displayDomain}`}
                      </strong>
                      <div
                        className={`${styles.simSlot} ${styles.simSlotVisible}`}
                      >
                        <div className={styles.simPillRow}>
                          <span className={styles.simPill}>
                            {displayDomain}
                          </span>
                          <span className={styles.simPillAccent}>
                            {displayBrandName}
                          </span>
                        </div>
                      </div>
                    </div>
                  </div>

                  <div
                    className={[
                      styles.taskCard,
                      researchTick === 1
                        ? styles.taskCardActive
                        : researchTick > 1
                          ? styles.taskCardDone
                          : "",
                    ]
                      .filter(Boolean)
                      .join(" ")}
                  >
                    <span className={styles.taskCircle}>
                      {researchTick > 1 ? (
                        <Check size={13} strokeWidth={3} />
                      ) : (
                        2
                      )}
                    </span>
                    <div className={styles.taskBody}>
                      <span className={styles.taskTag}>
                        {researchTick > 1
                          ? es
                            ? "COMPLETADO"
                            : "COMPLETED"
                          : researchTick === 1
                            ? es
                              ? "EN PROGRESO"
                              : "IN PROGRESS"
                            : es
                              ? "SIGUIENTE"
                              : "UP NEXT"}
                      </span>
                      <strong>
                        {es
                          ? "Extrayendo lo que vendes"
                          : "Extracting what you sell"}
                      </strong>
                      <div
                        className={[
                          styles.simSlot,
                          researchTick >= 1 ? styles.simSlotVisible : "",
                        ]
                          .filter(Boolean)
                          .join(" ")}
                      >
                        <div className={styles.simPillRow}>
                          <span className={styles.simPill}>{brandType}</span>
                          {brandNiches.slice(0, 2).map((niche) => (
                            <span key={niche} className={styles.simPillAccent}>
                              {niche}
                            </span>
                          ))}
                        </div>
                      </div>
                    </div>
                  </div>

                  <div
                    className={[
                      styles.taskCard,
                      researchTick === 2
                        ? styles.taskCardActive
                        : researchTick > 2
                          ? styles.taskCardDone
                          : "",
                    ]
                      .filter(Boolean)
                      .join(" ")}
                  >
                    <span className={styles.taskCircle}>
                      {researchTick > 2 ? (
                        <Check size={13} strokeWidth={3} />
                      ) : (
                        3
                      )}
                    </span>
                    <div className={styles.taskBody}>
                      <span className={styles.taskTag}>
                        {researchTick > 2
                          ? es
                            ? "COMPLETADO"
                            : "COMPLETED"
                          : researchTick === 2
                            ? es
                              ? "EN PROGRESO"
                              : "IN PROGRESS"
                            : es
                              ? "SIGUIENTE"
                              : "UP NEXT"}
                      </span>
                      <strong>
                        {es ? "Armando tu perfil" : "Building your profile"}
                      </strong>
                      <div
                        className={[
                          styles.simSlot,
                          researchTick >= 2 ? styles.simSlotVisible : "",
                        ]
                          .filter(Boolean)
                          .join(" ")}
                      >
                        <p className={styles.simSnippet}>
                          {(
                            brandSummary ||
                            DEFAULT_WORKSPACE_PROFILE.brandSummary
                          ).slice(0, 94)}
                          ...
                        </p>
                      </div>
                    </div>
                  </div>
                </div>

                <div className={styles.proofStrip}>
                  <div className={styles.proofBrand}>
                    <span className={styles.proofMonogram}>P</span>
                    <div>
                      <strong className="block text-sm text-ink">
                        Parlate
                      </strong>
                      <span className="text-xs text-ink-muted">
                        {es
                          ? "Marca recurrente en Onset"
                          : "Repeat Onset brand"}
                      </span>
                    </div>
                  </div>
                  <div className={styles.proofMetrics}>
                    <div className={styles.proofStat}>
                      <strong>2.4M</strong>
                      <span>{es ? "Vistas / mes" : "Views / mo"}</span>
                    </div>
                    <div className={styles.proofStat}>
                      <strong>57</strong>
                      <span>{es ? "Videos aprobados" : "Approved cuts"}</span>
                    </div>
                    <div className={styles.proofStat}>
                      <strong>48h</strong>
                      <span>{es ? "Revisión media" : "Avg. review"}</span>
                    </div>
                  </div>
                </div>
              </motion.div>
            ) : step === 6 && buildPhase === "animating" ? (
              /* STEP 7A: LIVE CAMPAIGN BUILD SIMULATION (SideShift 01:04–01:12) */
              <motion.div
                key={stageViewKey}
                custom={direction}
                variants={STEP_VARIANTS}
                initial="enter"
                animate="center"
                exit="exit"
                className={styles.buildStage}
              >
                <div className={styles.sparkBadge} aria-hidden="true">
                  {buildTick >= 3 ? (
                    <Check size={22} strokeWidth={2.8} />
                  ) : (
                    <Sparkles size={22} />
                  )}
                </div>

                <div className={styles.buildHeading}>
                  <h1>
                    {buildTick === 0
                      ? es
                        ? "Leyendo tus respuestas"
                        : "Reading your answers"
                      : buildTick === 1
                        ? es
                          ? "Proyectando tu plan"
                          : "Projecting from your plan"
                        : buildTick === 2
                          ? es
                            ? "Buscando creadores ideales"
                            : "Finding creators for your campaign"
                          : es
                            ? "Tus 8 creadores están listos."
                            : "Your top 8 matches are ready."}
                  </h1>
                  <p>
                    {es
                      ? "Emparejamos creadores verificados con tu brief y la meta que elegiste."
                      : "We are matching vetted creators to your brief and the goal you set."}
                  </p>
                </div>

                <div className={styles.buildBarTrack} aria-hidden="true">
                  <div
                    className={styles.buildBarFill}
                    style={{ width: `${Math.round(buildProgress * 100)}%` }}
                  />
                </div>

                <div className={styles.taskStack}>
                  <div
                    className={[
                      styles.taskCard,
                      buildTick === 0
                        ? styles.taskCardActive
                        : styles.taskCardDone,
                    ].join(" ")}
                  >
                    <span className={styles.taskCircle}>
                      {buildTick > 0 ? (
                        <Check size={13} strokeWidth={3} />
                      ) : (
                        1
                      )}
                    </span>
                    <div className={styles.taskBody}>
                      <span className={styles.taskTag}>
                        {buildTick > 0
                          ? es
                            ? "COMPLETADO"
                            : "COMPLETED"
                          : es
                            ? "EN PROGRESO"
                            : "IN PROGRESS"}
                      </span>
                      <strong>
                        {es ? "Leyendo tus respuestas" : "Reading your answers"}
                      </strong>
                      <div
                        className={`${styles.simSlot} ${styles.simSlotVisible}`}
                      >
                        <div className={styles.simPillRow}>
                          <span className={styles.simPill}>
                            {displayBrandName}
                          </span>
                          {brandNiches.slice(0, 2).map((niche) => (
                            <span key={niche} className={styles.simPillAccent}>
                              {niche}
                            </span>
                          ))}
                        </div>
                      </div>
                    </div>
                  </div>

                  <div
                    className={[
                      styles.taskCard,
                      buildTick === 1
                        ? styles.taskCardActive
                        : buildTick > 1
                          ? styles.taskCardDone
                          : "",
                    ]
                      .filter(Boolean)
                      .join(" ")}
                  >
                    <span className={styles.taskCircle}>
                      {buildTick > 1 ? (
                        <Check size={13} strokeWidth={3} />
                      ) : (
                        2
                      )}
                    </span>
                    <div className={styles.taskBody}>
                      <span className={styles.taskTag}>
                        {buildTick > 1
                          ? es
                            ? "COMPLETADO"
                            : "COMPLETED"
                          : buildTick === 1
                            ? es
                              ? "EN PROGRESO"
                              : "IN PROGRESS"
                            : es
                              ? "SIGUIENTE"
                              : "UP NEXT"}
                      </span>
                      <strong>
                        {es
                          ? "Proyectando tus resultados"
                          : "Projecting your results"}
                      </strong>
                      <div
                        className={[
                          styles.simSlot,
                          buildTick >= 1 ? styles.simSlotVisible : "",
                        ]
                          .filter(Boolean)
                          .join(" ")}
                      >
                        <div className={styles.simPillRow}>
                          <span className={styles.simPill}>
                            {activeVideosPerMonth.toLocaleString("en-US")}
                            {maxSuffix} {es ? "videos / mes" : "posts / mo"}
                          </span>
                          <span className={styles.simPillAccent}>
                            {formatCompact(projectedMetricValue)}
                            {maxSuffix} {metricUnitLabel}
                          </span>
                        </div>
                      </div>
                    </div>
                  </div>

                  <div
                    className={[
                      styles.taskCard,
                      buildTick === 2
                        ? styles.taskCardActive
                        : buildTick > 2
                          ? styles.taskCardDone
                          : "",
                    ]
                      .filter(Boolean)
                      .join(" ")}
                  >
                    <span className={styles.taskCircle}>
                      {buildTick > 2 ? (
                        <Check size={13} strokeWidth={3} />
                      ) : (
                        3
                      )}
                    </span>
                    <div className={styles.taskBody}>
                      <span className={styles.taskTag}>
                        {buildTick > 2
                          ? es
                            ? "COMPLETADO"
                            : "COMPLETED"
                          : buildTick === 2
                            ? es
                              ? "EN PROGRESO"
                              : "IN PROGRESS"
                            : es
                              ? "SIGUIENTE"
                              : "UP NEXT"}
                      </span>
                      <strong>
                        {es
                          ? "Encontrando creadores que encajan"
                          : "Finding creators that match"}
                      </strong>
                      <div
                        className={[
                          styles.simSlot,
                          buildTick >= 2 ? styles.simSlotVisible : "",
                        ]
                          .filter(Boolean)
                          .join(" ")}
                      >
                        <div className={styles.scanAvatarRow}>
                          {MATCH_BENCH.slice(0, 8).map((creator) => (
                            <CreatorAvatar
                              key={creator.handle}
                              creator={creator}
                              size={28}
                              className={styles.scanPhoto}
                            />
                          ))}
                        </div>
                      </div>
                    </div>
                  </div>
                </div>
              </motion.div>
            ) : (
              <motion.div
                key={stageViewKey}
                custom={direction}
                variants={STEP_VARIANTS}
                initial="enter"
                animate="center"
                exit="exit"
                className={[styles.stageInner, stageSizeClass]
                  .filter(Boolean)
                  .join(" ")}
              >
                {/* STEP 1: GOAL (SideShift 00:00: 1 Click, ZERO Continue) */}
                {step === 0 && (
                  <>
                    <div className={styles.heading}>
                      <span className={styles.eyebrow}>
                        {es ? "Tu primera campaña" : "Your first campaign"}
                      </span>
                      <h1>
                        {es
                          ? "¿Qué quieres que produzcan los creadores?"
                          : "What do you want creators to make?"}
                      </h1>
                      <p>
                        {es
                          ? "Elige uno para empezar. Después podrás sumar más formatos."
                          : "Pick one. You can add the others later."}
                      </p>
                    </div>

                    <div className={styles.sectionBlock}>
                      <div className={styles.sectionPrompt}>
                        <strong>
                          {es ? "Tu objetivo" : "Your goal"} <span>*</span>
                        </strong>
                        <small>
                          {es
                            ? "Al elegir una opción avanzamos directo al siguiente paso."
                            : "Pick one and we build your first campaign around it."}
                        </small>
                      </div>

                      <div className={styles.optionStack}>
                        {GOAL_OPTIONS.map((opt) => {
                          const Icon = opt.icon;
                          const selected = goal === opt.id;
                          return (
                            <button
                              key={opt.id}
                              type="button"
                              onClick={() => pickGoal(opt.id)}
                              className={[
                                styles.optionCard,
                                selected ? styles.optionCardSelected : "",
                              ]
                                .filter(Boolean)
                                .join(" ")}
                            >
                              <span
                                className={styles.optionIcon}
                                style={{
                                  background: opt.iconBg,
                                  color: opt.iconColor,
                                }}
                                aria-hidden="true"
                              >
                                <Icon size={21} />
                              </span>
                              <span className={styles.optionCopy}>
                                <span className={styles.optionTitleRow}>
                                  <strong>
                                    {es ? opt.titleEs : opt.titleEn}
                                  </strong>
                                  <span className={styles.optionTag}>
                                    {es ? opt.tagEs : opt.tagEn}
                                  </span>
                                </span>
                                <span className={styles.optionSub}>
                                  {es ? opt.subEs : opt.subEn}
                                </span>
                              </span>
                              <span
                                className={styles.optionChevronWrap}
                                aria-hidden="true"
                              >
                                <ChevronRight size={16} />
                              </span>
                            </button>
                          );
                        })}
                      </div>
                    </div>
                  </>
                )}

                {/* STEP 2: EXPERIENCE (SideShift 00:04: Vertical Stack, 1 Click, ZERO Continue) */}
                {step === 1 && (
                  <>
                    <div className={styles.heading}>
                      <span className={styles.eyebrow}>
                        {es ? "Tu primera campaña" : "Your first campaign"}
                      </span>
                      <h1>
                        {es
                          ? "¿Dónde están hoy con creator marketing?"
                          : "Where are you at with creator marketing?"}
                      </h1>
                      <p>
                        {es
                          ? "Para dejar tu workspace configurado a tu medida."
                          : "So we set things up right for you."}
                      </p>
                    </div>

                    <div className={styles.sectionBlock}>
                      <div className={styles.sectionPrompt}>
                        <strong>
                          {es ? "Tu experiencia" : "Your experience"}{" "}
                          <span>*</span>
                        </strong>
                        <small>
                          {es
                            ? "Cómo producen contenido actualmente."
                            : "How you make content today."}
                        </small>
                      </div>

                      <div className={styles.optionStack}>
                        {EXPERIENCE_OPTIONS.map((opt) => {
                          const Icon = opt.icon;
                          const selected = experience === opt.id;
                          return (
                            <button
                              key={opt.id}
                              type="button"
                              onClick={() => pickExperience(opt.id)}
                              className={[
                                styles.optionCard,
                                selected ? styles.optionCardSelected : "",
                              ]
                                .filter(Boolean)
                                .join(" ")}
                            >
                              <span
                                className={styles.optionIcon}
                                style={{
                                  background: opt.iconBg,
                                  color: opt.iconColor,
                                }}
                                aria-hidden="true"
                              >
                                <Icon size={20} />
                              </span>
                              <span className={styles.optionCopy}>
                                <span className={styles.optionTitleRow}>
                                  <strong>
                                    {es ? opt.titleEs : opt.titleEn}
                                  </strong>
                                </span>
                                <span className={styles.optionSub}>
                                  {es ? opt.subEs : opt.subEn}
                                </span>
                              </span>
                              <span
                                className={styles.optionChevronWrap}
                                aria-hidden="true"
                              >
                                <ChevronRight size={15} />
                              </span>
                            </button>
                          );
                        })}
                      </div>
                    </div>
                  </>
                )}

                {/* STEP 3: TARGET (SideShift 00:24: 1 Click Target Auto-Advances, ZERO Continue) */}
                {step === 2 && (
                  <>
                    <div className={styles.heading}>
                      <span className={styles.eyebrow}>
                        {es ? "Tu primera campaña" : "Your first campaign"}
                      </span>
                      <h1>
                        {es
                          ? "¿Qué haría de esto un éxito?"
                          : "What would make this a win?"}
                      </h1>
                      <p>
                        {es
                          ? "El contenido es el motor. Elige el resultado que debe impulsar."
                          : "Content is the engine. Pick the outcome it should drive."}
                      </p>
                    </div>

                    <div className={styles.targetWrap}>
                      <div className={styles.sectionBlock}>
                        <div className={styles.sectionPrompt}>
                          <strong>
                            {es ? "Tu métrica" : "Your metric"} <span>*</span>
                          </strong>
                          <small>
                            {es
                              ? "Para qué optimizamos tu primera campaña."
                              : "What we optimize your first campaign for."}
                          </small>
                        </div>

                        <SegmentedControl<OnboardingMetric>
                          variant="studio"
                          size="md"
                          fullWidth
                          value={metric}
                          onChange={(next) => {
                            setMetric(next);
                            setMonthlyTarget(null);
                          }}
                          label={es ? "Métrica principal" : "Primary metric"}
                          options={[
                            { value: "views", label: es ? "Vistas" : "Views" },
                            {
                              value: "installs",
                              label: es ? "Descargas" : "Installs",
                            },
                            {
                              value: "customers",
                              label: es ? "Clientes" : "Customers",
                            },
                          ]}
                        />
                      </div>

                      <div className={styles.sectionBlock}>
                        <div className={styles.sectionPrompt}>
                          <strong>
                            {es
                              ? "Tu meta mensual"
                              : "Your target, per month"}{" "}
                            <span>*</span>
                          </strong>
                          <small>
                            {es
                              ? "Solo dimensiona el plan sugerido, sin compromiso. Elige uno para seguir."
                              : "Roughly, this sizes the plan, not a commitment. Tap one to move on."}
                          </small>
                        </div>

                        <AnimatePresence mode="wait" initial={false}>
                          <motion.div
                            key={metric}
                            initial={{ opacity: 0, y: 6 }}
                            animate={{ opacity: 1, y: 0 }}
                            exit={{ opacity: 0, y: -6 }}
                            transition={{ duration: 0.16, ease: STEP_EASE }}
                            className={styles.targetGrid2}
                          >
                            {TARGET_PRESETS[metric].map((preset) => {
                              const active = monthlyTarget === preset.value;
                              return (
                                <button
                                  key={preset.value}
                                  type="button"
                                  onClick={() => pickTarget(preset.value)}
                                  className={[
                                    styles.targetBtn,
                                    active ? styles.targetBtnActive : "",
                                  ]
                                    .filter(Boolean)
                                    .join(" ")}
                                >
                                  {es ? preset.labelEs : preset.labelEn}
                                </button>
                              );
                            })}
                          </motion.div>
                        </AnimatePresence>
                      </div>
                    </div>
                  </>
                )}

                {/* STEP 4: WEBSITE / APP (SideShift 00:28 & 00:32: Selects Cleanly Without Vanishing) */}
                {step === 3 && (
                  <>
                    <div className={styles.heading}>
                      <span className={styles.eyebrow}>
                        {es ? "Tu primera campaña" : "Your first campaign"}
                      </span>
                      <h1>
                        {es
                          ? "Muéstranos tu web o app para armar tu campaña en 2 minutos."
                          : "Show us your site or app so we can build your campaign in 2 minutes."}
                      </h1>
                      <p>
                        {es
                          ? "La leemos y creamos tu brief, tu nicho y tus creadores ideales. Sin escribir dos veces."
                          : "We read it and build your brief, your niche, and your creator matches from it. Nothing to type twice."}
                      </p>
                    </div>

                    <form
                      onSubmit={(event: FormEvent) => {
                        event.preventDefault();
                        if (siteInput.trim()) startResearch();
                      }}
                      className={styles.websiteForm}
                    >
                      <div className={styles.sectionPrompt}>
                        <strong>
                          {es ? "Tu sitio web o app" : "Your site or app"}{" "}
                          <span>*</span>
                        </strong>
                        <small>
                          {es
                            ? "La opción que cuente mejor la historia de tu producto."
                            : "Whichever tells your story better."}
                        </small>
                      </div>

                      <div>
                        <SegmentedControl<"website" | "app">
                          variant="studio"
                          size="sm"
                          value={sourceMode}
                          onChange={(next) => {
                            setSourceMode(next);
                            setSelectedApp(null);
                            setSiteInput("");
                            setAppDropdownOpen(next === "app");
                          }}
                          label={es ? "Tipo de fuente" : "Brand source type"}
                          options={[
                            {
                              value: "website",
                              label: es ? "Sitio web" : "Website",
                            },
                            { value: "app", label: "App" },
                          ]}
                        />
                      </div>

                      <div className={styles.inputShell}>
                        <div className={styles.inputWithIcon}>
                          {sourceMode === "website" ? (
                            <Globe size={18} className={styles.inputLeadIcon} />
                          ) : (
                            <Search
                              size={18}
                              className={styles.inputLeadIcon}
                            />
                          )}
                          <input
                            type="text"
                            value={siteInput}
                            onFocus={() => {
                              if (sourceMode === "app")
                                setAppDropdownOpen(true);
                            }}
                            onChange={(e) => {
                              setSiteInput(e.target.value);
                              setSelectedApp(null);
                              if (sourceMode === "app")
                                setAppDropdownOpen(true);
                            }}
                            placeholder={
                              sourceMode === "website"
                                ? "yourbrand.com"
                                : es
                                  ? "Busca tu app (ej. Orbit Notes, Parlate, ScanFlash)"
                                  : "Search your app (e.g. Orbit Notes, Parlate, ScanFlash)"
                            }
                            className={styles.input}
                          />
                          {siteInput && (
                            <button
                              type="button"
                              aria-label={es ? "Limpiar" : "Clear"}
                              onClick={() => {
                                setSiteInput("");
                                setSelectedApp(null);
                                if (sourceMode === "app")
                                  setAppDropdownOpen(true);
                              }}
                              className={styles.inputClearBtn}
                            >
                              <X size={14} />
                            </button>
                          )}
                        </div>

                        {/* App mode inline search dropdown (SideShift 00:32) */}
                        <AnimatePresence initial={false}>
                          {sourceMode === "app" &&
                            appDropdownOpen &&
                            !selectedApp && (
                              <motion.div
                                initial={{ opacity: 0, y: -4 }}
                                animate={{ opacity: 1, y: 0 }}
                                exit={{ opacity: 0, y: -4 }}
                                transition={{
                                  duration: 0.16,
                                  ease: STEP_EASE,
                                }}
                                className={styles.appDropdown}
                              >
                                {filteredApps.length > 0 ? (
                                  filteredApps.map((item) => (
                                    <button
                                      key={item.domain}
                                      type="button"
                                      onClick={() => selectSampleBrand(item)}
                                      className={styles.appOption}
                                    >
                                      <span className={styles.appOptionLeft}>
                                        <span className={styles.appMonogram}>
                                          {item.name[0]}
                                        </span>
                                        <span className={styles.appMeta}>
                                          <strong>{item.name}</strong>
                                          <span>
                                            {es
                                              ? item.subtitleEs
                                              : item.subtitleEn}{" "}
                                            · {item.storeLabel}
                                          </span>
                                        </span>
                                      </span>
                                      <ChevronRight
                                        size={15}
                                        className="text-ink-faint"
                                      />
                                    </button>
                                  ))
                                ) : (
                                  <button
                                    type="button"
                                    onClick={() => setAppDropdownOpen(false)}
                                    className={styles.appOption}
                                  >
                                    <span className={styles.appMeta}>
                                      <strong>{siteInput.trim()}</strong>
                                      <span>
                                        {es
                                          ? "Usar esta app para el análisis"
                                          : "Use this app for brand analysis"}
                                      </span>
                                    </span>
                                  </button>
                                )}
                                <div className={styles.appStoreFoot}>
                                  <span>
                                    {es
                                      ? "Selecciona tu app arriba o pega un enlace del App Store."
                                      : "Select your app above or paste an App Store link."}
                                  </span>
                                </div>
                              </motion.div>
                            )}
                        </AnimatePresence>

                        {/* Selected confirmation pill (never vanishes silently!) */}
                        <AnimatePresence initial={false}>
                          {selectedApp && (
                            <motion.div
                              initial={{ opacity: 0, y: -4 }}
                              animate={{ opacity: 1, y: 0 }}
                              exit={{ opacity: 0, y: -4 }}
                              transition={{ duration: 0.16, ease: STEP_EASE }}
                              className={styles.selectedSourceChip}
                            >
                              <div className={styles.selectedSourceLeft}>
                                <span className={styles.appMonogram}>
                                  {selectedApp.name[0]}
                                </span>
                                <div className={styles.appMeta}>
                                  <strong>{selectedApp.name}</strong>
                                  <span>
                                    {es
                                      ? selectedApp.subtitleEs
                                      : selectedApp.subtitleEn}{" "}
                                    ·{" "}
                                    {sourceMode === "app"
                                      ? selectedApp.storeLabel
                                      : selectedApp.domain}
                                  </span>
                                </div>
                              </div>
                              <span className={styles.selectedSourceBadge}>
                                {es ? "Seleccionado" : "Selected"}
                              </span>
                            </motion.div>
                          )}
                        </AnimatePresence>

                        {/* Website mode subtle fill chips (click fills input cleanly, does NOT vanish!) */}
                        {sourceMode === "website" && (
                          <div className={styles.quickChipsRow}>
                            <span className={styles.quickChipsLabel}>
                              {es ? "Ejemplos rápidos:" : "Try an example:"}
                            </span>
                            {APP_CATALOG.slice(0, 3).map((item) => {
                              const active = selectedApp?.domain === item.domain;
                              return (
                                <button
                                  key={item.domain}
                                  type="button"
                                  onClick={() => selectSampleBrand(item)}
                                  className={[
                                    styles.quickChip,
                                    active ? styles.quickChipActive : "",
                                  ]
                                    .filter(Boolean)
                                    .join(" ")}
                                >
                                  {item.domain}
                                </button>
                              );
                            })}
                          </div>
                        )}
                      </div>

                      <div className={styles.actionsRow}>
                        <button
                          type="button"
                          onClick={() => {
                            setResearchPhase("review");
                            goToStep(4);
                          }}
                          className={styles.subtleBtn}
                        >
                          {es
                            ? "No tengo ninguno, responder preguntas manuales"
                            : "I have neither, answer a few questions instead"}
                        </button>

                        <OnsetButton
                          type="submit"
                          variant="primary"
                          size="lg"
                          disabled={!siteInput.trim()}
                        >
                          <span>
                            {es ? "Crear mi campaña" : "Build my campaign"}
                          </span>
                          <ButtonAccentIcon>
                            <ArrowRight size={17} />
                          </ButtonAccentIcon>
                        </OnsetButton>
                      </div>
                    </form>
                  </>
                )}

                {/* STEP 5B: RESEARCH REVIEW (Elevated Brand Card + Calm Visual Hierarchy) */}
                {step === 4 && researchPhase === "review" && (
                  <>
                    <div className={styles.heading}>
                      <span className={styles.eyebrow}>
                        {es ? "Paso 5 · Tu marca" : "Step 5 · Brand profile"}
                      </span>
                      <h1>
                        {es
                          ? "Confirma los detalles de tu marca."
                          : "Confirm your brand details."}
                      </h1>
                      <p>
                        {es
                          ? "Los creadores verán este resumen en tus briefs e invitaciones."
                          : "Creators see this snapshot on your campaign briefs and invites."}
                      </p>
                    </div>

                    <div className={styles.detailsGrid}>
                      <aside className={styles.identityCard}>
                        <div className={styles.brandTileRow}>
                          <span
                            className={styles.brandTileLg}
                            aria-hidden="true"
                          >
                            {(displayBrandName[0] || "O").toUpperCase()}
                          </span>
                          <span className={styles.aiScannedBadge}>
                            <span
                              className={styles.aiScannedDot}
                              aria-hidden="true"
                            />
                            <span>{es ? "Detectado" : "Detected"}</span>
                          </span>
                        </div>

                        <div className={styles.field}>
                          <label
                            htmlFor="bo-brand-name"
                            className={styles.fieldLabel}
                          >
                            {es ? "Nombre" : "Brand name"} <span>*</span>
                          </label>
                          <input
                            id="bo-brand-name"
                            type="text"
                            value={brandName}
                            onChange={(e) => setBrandName(e.target.value)}
                            placeholder="Orbit Notes"
                            className={styles.compactInput}
                          />
                        </div>

                        <div className={styles.domainPill}>
                          <Globe size={13} className="shrink-0" />
                          <span>{displayDomain}</span>
                        </div>

                        <div className={styles.previewDivider} />

                        <div className={styles.previewSummaryBlock}>
                          <span className={styles.previewCaption}>
                            {es
                              ? "Así te verán los creadores"
                              : "Creator card preview"}
                          </span>
                          <div className={styles.previewTagRow}>
                            <span
                              className={`${styles.previewTag} ${styles.previewTagBlue}`}
                            >
                              {brandType}
                            </span>
                            {brandNiches.slice(0, 2).map((niche) => (
                              <span key={niche} className={styles.previewTag}>
                                {niche}
                              </span>
                            ))}
                            {ageRanges.length > 0 && (
                              <span className={styles.previewTag}>
                                {ageRanges.slice(0, 2).join(", ")}
                              </span>
                            )}
                          </div>
                        </div>
                      </aside>

                      <div className={styles.detailsRightCol}>
                        <div className={styles.field}>
                          <div className={styles.fieldLabelRow}>
                            <label
                              htmlFor="bo-summary"
                              className={styles.fieldLabel}
                            >
                              {es ? "Tu negocio" : "Your business"}{" "}
                              <span>*</span>
                            </label>
                            <button
                              type="button"
                              onClick={refineSummaryWithAi}
                              className={styles.aiPolishBtn}
                            >
                              <Sparkles size={13} />
                              <span>
                                {es ? "Pulir con IA" : "Refine with AI"}
                              </span>
                            </button>
                          </div>
                          <textarea
                            id="bo-summary"
                            maxLength={400}
                            value={brandSummary}
                            onChange={(e) => setBrandSummary(e.target.value)}
                            placeholder={
                              es
                                ? "Describe tu producto en 2 líneas para que los creadores entiendan el gancho..."
                                : "Describe what you sell in 2 lines so creators nail the angle..."
                            }
                            className={styles.textarea}
                          />
                        </div>

                        <div className={styles.field}>
                          <span className={styles.fieldLabel}>
                            {es ? "Tipo de negocio" : "Business type"}
                          </span>
                          <SegmentedControl<string>
                            variant="studio"
                            size="sm"
                            fullWidth
                            value={brandType}
                            onChange={setBrandType}
                            label={es ? "Tipo de negocio" : "Business type"}
                            options={BUSINESS_TYPES.map((t) => ({
                              value: t.value,
                              label: es ? t.es : t.en,
                            }))}
                          />
                        </div>

                        <div className={styles.field}>
                          <div className={styles.fieldLabelRow}>
                            <span className={styles.fieldLabel}>
                              {es ? "Tus nichos" : "Your niches"} <span>*</span>
                            </span>
                            <span className={styles.fieldCount}>
                              {brandNiches.length} / 4
                            </span>
                          </div>
                          <div className={styles.chipWrap}>
                            {BRAND_NICHES.map((niche) => {
                              const active = brandNiches.includes(niche.id);
                              return (
                                <button
                                  key={niche.id}
                                  type="button"
                                  aria-pressed={active}
                                  onClick={() => toggleBrandNiche(niche.id)}
                                  className={[
                                    styles.chipBtn,
                                    active ? styles.chipBtnSoftActive : "",
                                  ]
                                    .filter(Boolean)
                                    .join(" ")}
                                >
                                  {active && (
                                    <Check size={13} strokeWidth={2.8} />
                                  )}
                                  <span>{es ? niche.es : niche.en}</span>
                                </button>
                              );
                            })}
                          </div>
                        </div>

                        <div className={styles.field}>
                          <span className={styles.fieldLabel}>
                            {es ? "Edades de tu audiencia" : "Target ages"}
                          </span>
                          <div className={styles.chipWrap}>
                            {AGE_RANGES.map((range) => {
                              const active = ageRanges.includes(range);
                              return (
                                <button
                                  key={range}
                                  type="button"
                                  aria-pressed={active}
                                  onClick={() => toggleAgeRange(range)}
                                  className={[
                                    styles.chipBtn,
                                    active ? styles.chipBtnInkActive : "",
                                  ]
                                    .filter(Boolean)
                                    .join(" ")}
                                >
                                  {active && (
                                    <Check size={13} strokeWidth={2.8} />
                                  )}
                                  <span>{range}</span>
                                </button>
                              );
                            })}
                          </div>
                        </div>

                        <div className={styles.detailsFooterRow}>
                          <span className={styles.detailsHelper}>
                            {es
                              ? "Editable luego en Configuración de marca."
                              : "Editable anytime in Brand Settings."}
                          </span>
                          <OnsetButton
                            type="button"
                            variant="primary"
                            size="lg"
                            onClick={() => goToStep(5)}
                          >
                            <span>{es ? "Ver mi plan" : "See my plan"}</span>
                            <ButtonAccentIcon>
                              <ArrowRight size={17} />
                            </ButtonAccentIcon>
                          </OnsetButton>
                        </div>
                      </div>
                    </div>
                  </>
                )}

                {/* STEP 6: EXECUTIVE OPEN PLAN BUILDER */}
                {step === 5 && (
                  <>
                    <div className={styles.headerRow}>
                      <div className={styles.heading}>
                        <span className={styles.eyebrow}>
                          {es ? "Paso 6 · Tu plan mensual" : "Step 6 · Monthly plan"}
                        </span>
                        <h1>
                          {es
                            ? "Tu plan está listo. Cumple tu meta."
                            : "Your plan is ready. It hits your number."}
                        </h1>
                        <p>
                          {es
                            ? "Armado con tus respuestas. Déjalo así o desliza el volumen mensual."
                            : "Built from your answers. Change nothing, or slide the one thing that matters."}
                        </p>
                      </div>

                      <OnsetSelect<DisplayCurrency>
                        id="brand-plan-currency"
                        label={es ? "Moneda" : "Currency"}
                        variant="pill"
                        value={currency}
                        onChange={handleCurrencyChange}
                        options={currencyOptions}
                      />
                    </div>

                    <section className={styles.planOpenCard}>
                      <div className={styles.planCompareBand}>
                        <div className={styles.planMetricCol}>
                          <div className={styles.planMetricHead}>
                            <span className={styles.planMetricLabel}>
                              {es ? "Tu meta mensual" : "Your target"}
                            </span>
                          </div>
                          <div className={styles.planBigNumber}>
                            <span>
                              {formatCompact(resolvedTarget)}
                              {targetSuffix}
                            </span>
                            <span className={styles.planBigUnit}>
                              {metricUnitLabel}
                            </span>
                          </div>
                          <span className={styles.planCaption}>
                            {es
                              ? "Referencia estimada, sin permanencia."
                              : "Projection benchmark, not a fixed lock-in."}
                          </span>
                        </div>

                        <div
                          className={styles.planCompareDivider}
                          aria-hidden="true"
                        />

                        <div className={styles.planMetricCol}>
                          <div className={styles.planMetricHead}>
                            <span className={styles.planMetricLabel}>
                              {es ? "Este plan proyecta" : "This plan projects"}
                            </span>
                            <span
                              className={
                                hitsTarget
                                  ? styles.planHitBadge
                                  : styles.planScaleBadge
                              }
                            >
                              {hitsTarget ? (
                                <>
                                  <Check size={11} strokeWidth={3} />
                                  <span>
                                    {es ? "Cumple tu meta" : "Hits target"}
                                  </span>
                                </>
                              ) : (
                                <span>
                                  {es ? "Escala volumen" : "Room to scale"}
                                </span>
                              )}
                            </span>
                          </div>
                          <div
                            className={`${styles.planBigNumber} ${styles.planBigProjected}`}
                          >
                            <AnimatedNumber
                              value={projectedMetricValue}
                              format={(n) => `${formatCompact(n)}${maxSuffix}`}
                            />
                            <span className={styles.planBigUnit}>
                              {metricUnitLabel}
                            </span>
                          </div>
                          <span className={styles.planCaption}>
                            {es
                              ? `${plannedCreators}${maxSuffix} ${plannedCreators === 1 ? "creador" : "creadores"} · ~338K vistas/creador · base + bonos por vistas.`
                              : `${plannedCreators}${maxSuffix} ${plannedCreators === 1 ? "creator" : "creators"} · ~338K views/creator · base + view bonuses.`}
                          </span>
                        </div>
                      </div>

                      <div className={styles.planBody}>
                        <div className={styles.planStatsRow}>
                          <div className={styles.planStatItem}>
                            <div className={styles.planStatTop}>
                              <span
                                className={`${styles.planStatIcon} ${styles.planStatIconBlue}`}
                                aria-hidden="true"
                              >
                                <Users size={17} />
                              </span>
                            </div>
                            <div className={styles.planStatCopy}>
                              <strong>
                                <AnimatedNumber
                                  value={plannedCreators}
                                  format={(n) => `${Math.round(n)}${maxSuffix}`}
                                />
                              </strong>
                              <small>{es ? "Creadores" : "Creators"}</small>
                            </div>
                          </div>

                          <div className={styles.planStatItem}>
                            <div className={styles.planStatTop}>
                              <span
                                className={`${styles.planStatIcon} ${styles.planStatIconSky}`}
                                aria-hidden="true"
                              >
                                <Video size={17} />
                              </span>
                            </div>
                            <div className={styles.planStatCopy}>
                              <strong>
                                <AnimatedNumber
                                  value={activeVideosPerMonth}
                                  format={(n) =>
                                    `${Math.round(n).toLocaleString("en-US")}${maxSuffix}`
                                  }
                                />
                              </strong>
                              <small>
                                {es ? "Videos / mes" : "Posts / mo"}
                              </small>
                            </div>
                          </div>

                          <div className={styles.planStatItem}>
                            <div className={styles.planStatTop}>
                              <span
                                className={`${styles.planStatIcon} ${styles.planStatIconViolet}`}
                                aria-hidden="true"
                              >
                                <Eye size={17} />
                              </span>
                            </div>
                            <div className={styles.planStatCopy}>
                              <strong>
                                <AnimatedNumber
                                  value={projectedViews}
                                  format={(n) => `${formatCompact(n)}${maxSuffix}`}
                                />
                              </strong>
                              <small>
                                {es ? "Vistas / mes" : "Views / mo"}
                              </small>
                            </div>
                          </div>

                          <div
                            className={`${styles.planStatItem} ${styles.planStatItemSpend}`}
                          >
                            <div className={styles.planStatTop}>
                              <span
                                className={`${styles.planStatIcon} ${styles.planStatIconGreen}`}
                                aria-hidden="true"
                              >
                                <Wallet size={17} />
                              </span>
                              <span className={styles.planCurrencyTag}>
                                {currency}
                              </span>
                            </div>
                            <div className={styles.planStatCopy}>
                              <strong>
                                <AnimatedNumber
                                  value={plannedSpendLocal}
                                  format={(n) =>
                                    `${formatCurrencyAmount(currency, n)}${maxSuffix}`
                                  }
                                />
                              </strong>
                              <small>
                                {es
                                  ? "+ bonos por vistas · gasto / mes"
                                  : "+ view bonuses · spend / mo"}
                              </small>
                            </div>
                          </div>
                        </div>

                        <div className={styles.sliderBlock}>
                          <div className={styles.sliderHead}>
                            <div className={styles.sliderTitleGroup}>
                              <label htmlFor="brand-posts-slider">
                                {es ? "Videos este mes" : "Posts this month"}
                              </label>
                              <span className={styles.sliderValuePill}>
                                {activeVideosPerMonth.toLocaleString("en-US")}
                                {maxSuffix} {es ? "videos / mes" : "posts / mo"}
                              </span>
                            </div>
                            <button
                              type="button"
                              onClick={matchPlanToTarget}
                              className={styles.presetBtn}
                            >
                              {es
                                ? "Ajustar a tu meta"
                                : "Preset to hit your target"}
                            </button>
                          </div>

                          <input
                            id="brand-posts-slider"
                            type="range"
                            min={0}
                            max={1000}
                            step={1}
                            value={Math.round(sliderPosition * 1000)}
                            onChange={(e) =>
                              setPostsPerMonth(
                                sliderPositionToPosts(
                                  Number(e.target.value) / 1000,
                                ),
                              )
                            }
                            onKeyDown={(e) => {
                              // The track is curved, so arrows step by 10 posts instead of by one track unit.
                              const delta =
                                e.key === "ArrowRight" || e.key === "ArrowUp"
                                  ? PLAN_POST_STEP
                                  : e.key === "ArrowLeft" || e.key === "ArrowDown"
                                    ? -PLAN_POST_STEP
                                    : 0;
                              if (!delta) return;
                              e.preventDefault();
                              setPostsPerMonth(
                                clampPosts(activeVideosPerMonth + delta),
                              );
                            }}
                            aria-valuetext={`${activeVideosPerMonth.toLocaleString("en-US")}${maxSuffix} ${es ? "videos al mes" : "posts a month"}`}
                            className={styles.rangeInput}
                            style={
                              {
                                "--pct": `${sliderPosition * 100}%`,
                              } as CSSProperties
                            }
                          />

                          <div className={styles.sliderMarks}>
                            {SLIDER_MARKS.map((mark) => (
                              <button
                                key={mark}
                                type="button"
                                onClick={() => setPostsPerMonth(mark)}
                                className={[
                                  styles.sliderMarkBtn,
                                  activeVideosPerMonth === mark
                                    ? styles.sliderMarkBtnActive
                                    : "",
                                ]
                                  .filter(Boolean)
                                  .join(" ")}
                                style={
                                  {
                                    "--mark": postsToSliderPosition(mark),
                                  } as CSSProperties
                                }
                              >
                                {mark.toLocaleString("en-US")}
                                {mark === PLAN_MAX_POSTS ? "+" : ""}
                              </button>
                            ))}
                          </div>
                        </div>
                      </div>
                    </section>

                    <div className={styles.planBottomBar}>
                      <div className={styles.trustGroup}>
                        <span className={styles.trialPill}>
                          <Sparkles size={12} />
                          <span>
                            {es ? "14 días gratis" : "14-day free trial"}
                          </span>
                        </span>
                        <span>
                          {es
                            ? "Apruebas cada video antes de pagar."
                            : "Approve every post before anyone is paid."}
                        </span>
                        <span className={styles.networkPill}>
                          <PlatformMark platform="tiktok" size={14} />
                          <PlatformMark platform="instagram" size={14} />
                          <PlatformMark platform="youtube" size={14} />
                          <PlatformMark platform="facebook" size={14} />
                        </span>
                      </div>

                      <OnsetButton
                        type="button"
                        variant="primary"
                        size="lg"
                        onClick={startBuild}
                      >
                        <span>
                          {es
                            ? "Empezar 14 días gratis"
                            : "Start 14-day free trial"}
                        </span>
                        <ButtonAccentIcon>
                          <ArrowRight size={17} />
                        </ButtonAccentIcon>
                      </OnsetButton>
                    </div>
                  </>
                )}

                {/* STEP 7B: TOP 8 CREATOR BENCH (SideShift 01:16 Compact <-> 01:32 Expanded!) */}
                {step === 6 && buildPhase === "bench" && (
                  <div className={styles.benchCenter}>
                    <div className={styles.headingCenter}>
                      <span className={styles.eyebrow}>
                        {es ? "Último paso · Ya casi terminas" : "Last step · Almost there"}
                      </span>
                      <h1 className={styles.benchTitle}>
                        {es
                          ? "Elegimos los 8 creadores ideales para tu meta."
                          : "We picked the top 8 creators to hit your goal."}
                      </h1>
                      <p>
                        {es
                          ? "Revísalos uno por uno: invita a los que te gusten y pasa al resto."
                          : "Go through them one by one: invite the ones you like, pass on the rest."}
                      </p>
                    </div>

                    <div className={styles.benchAvatarStrip}>
                      <div
                        className={styles.benchAvatars}
                        role="group"
                        aria-label={es ? "Tus 8 creadores" : "Your 8 matches"}
                      >
                        {MATCH_BENCH.map((creator, idx) => {
                          const invited = invitedHandles.includes(
                            creator.handle,
                          );
                          const passed = skippedHandles.includes(
                            creator.handle,
                          );
                          const current = !benchSummary && idx === benchIndex;
                          const statusLabel = invited
                            ? es
                              ? "invitado"
                              : "invited"
                            : passed
                              ? es
                                ? "pasado"
                                : "passed"
                              : es
                                ? "por revisar"
                                : "to review";
                          return (
                            <button
                              key={creator.handle}
                              type="button"
                              title={`${creator.name} · ${statusLabel}`}
                              aria-label={`${creator.name}, ${statusLabel}`}
                              aria-current={current ? "true" : undefined}
                              onClick={() => openBenchCreator(idx)}
                              className={[
                                styles.benchAvatarBtn,
                                current ? styles.benchAvatarActive : "",
                                invited ? styles.benchAvatarInvited : "",
                                passed ? styles.benchAvatarSkipped : "",
                              ]
                                .filter(Boolean)
                                .join(" ")}
                            >
                              <CreatorAvatar
                                creator={creator}
                                size={44}
                                className={styles.benchAvatarImg}
                              />
                              {invited && (
                                <span
                                  className={styles.benchCheckBadge}
                                  aria-hidden="true"
                                >
                                  <Check size={10} strokeWidth={3.2} />
                                </span>
                              )}
                              {passed && (
                                <span
                                  className={styles.benchPassBadge}
                                  aria-hidden="true"
                                >
                                  <X size={9} strokeWidth={3.2} />
                                </span>
                              )}
                            </button>
                          );
                        })}
                      </div>
                      <div className={styles.benchProgress}>
                        <span
                          className={styles.benchProgressTrack}
                          aria-hidden="true"
                        >
                          <span
                            style={{
                              width: `${(reviewedCount / MATCH_BENCH.length) * 100}%`,
                            }}
                          />
                        </span>
                        <span>
                          {es
                            ? `${reviewedCount} de ${MATCH_BENCH.length} revisados`
                            : `${reviewedCount} of ${MATCH_BENCH.length} reviewed`}
                        </span>
                      </div>
                    </div>

                    <AnimatePresence
                      mode="wait"
                      custom={benchDir}
                      initial={false}
                    >
                      {benchSummary ? (
                        <motion.section
                          key="bench-summary"
                          custom={benchDir}
                          variants={BENCH_VARIANTS}
                          initial="enter"
                          animate="center"
                          exit="exit"
                          className={styles.benchSummary}
                        >
                          <span
                            className={styles.benchSummaryIcon}
                            aria-hidden="true"
                          >
                            <Check size={20} strokeWidth={2.8} />
                          </span>
                          <h2>
                            {invitedCreators.length > 0
                              ? es
                                ? `Listo: ${invitedCreators.length} ${invitedCreators.length === 1 ? "creador" : "creadores"} en tu lista`
                                : `Done: ${invitedCreators.length} ${invitedCreators.length === 1 ? "creator" : "creators"} on your list`
                              : es
                                ? "Esta vez no elegiste a nadie"
                                : "You passed on everyone this time"}
                          </h2>
                          <p>
                            {invitedCreators.length > 0
                              ? es
                                ? "Les mandamos la invitación al abrir Brand Hub. Puedes sumar más cuando quieras."
                                : "We send the invites when you open Brand Hub. You can add more anytime."
                              : es
                                ? "Sin problema: seguimos buscando y te mostramos más opciones en Brand Hub."
                                : "No problem: we keep matching and show you more options in Brand Hub."}
                          </p>
                          {invitedCreators.length > 0 && (
                            <div className={styles.benchSummaryList}>
                              {invitedCreators.map((creator) => (
                                <span
                                  key={creator.handle}
                                  className={styles.benchSummaryChip}
                                >
                                  <CreatorAvatar
                                    creator={creator}
                                    size={24}
                                    className={styles.benchChipAvatar}
                                  />
                                  {creator.name}
                                </span>
                              ))}
                            </div>
                          )}
                          <button
                            type="button"
                            onClick={() => openBenchCreator(0)}
                            className={styles.linkBtn}
                          >
                            {es ? "Volver a revisar los 8" : "Review the 8 again"}
                          </button>
                        </motion.section>
                      ) : (
                        <motion.article
                          key={activeCreator.handle}
                          custom={benchDir}
                          variants={BENCH_VARIANTS}
                          initial="enter"
                          animate="center"
                          exit="exit"
                          className={styles.creatorCard}
                        >
                          <div className={styles.creatorMain}>
                            <div className={styles.creatorHeadRow}>
                              <div className={styles.creatorProfileHead}>
                                <CreatorAvatar
                                  creator={activeCreator}
                                  size={60}
                                  className={styles.creatorPhotoLg}
                                />
                                <div className={styles.creatorIdentity}>
                                  <div className={styles.creatorBadgeRow}>
                                    <span className={styles.matchPill}>
                                      {activeCreator.matchScore}%{" "}
                                      {es ? "afinidad" : "match"}
                                    </span>
                                    <span className={styles.tierPill}>
                                      {activeCreator.tier}
                                    </span>
                                    {isCreatorInvited && (
                                      <span className={styles.statusPillInvited}>
                                        <Check size={11} strokeWidth={3} />
                                        {es ? "Invitado" : "Invited"}
                                      </span>
                                    )}
                                    {isCreatorPassed && (
                                      <span className={styles.statusPillPassed}>
                                        {es ? "Pasado" : "Passed"}
                                      </span>
                                    )}
                                  </div>
                                  <h2>{activeCreator.name}</h2>
                                  <p>
                                    @{activeCreator.handle} ·{" "}
                                    {activeCreator.location}
                                  </p>
                                </div>
                              </div>
                              <span className={styles.benchCounter}>
                                {benchIndex + 1} / {MATCH_BENCH.length}
                              </span>
                            </div>

                            <div className={styles.creatorStatsGrid}>
                              <div className={styles.creatorStat}>
                                <strong>{activeCreator.viewsLabel}</strong>
                                <span>
                                  {es ? "Vistas medias" : "Median views"}
                                </span>
                              </div>
                              <div className={styles.creatorStat}>
                                <strong>
                                  {formatCurrencyAmount(
                                    currency,
                                    convertUsd(activeCreator.rateUsd, currency),
                                  )}
                                </strong>
                                <span>{es ? "Por video" : "Per video"}</span>
                              </div>
                              <div className={styles.creatorStat}>
                                <strong>{activeCreator.onTime}</strong>
                                <span>{es ? "A tiempo" : "On time"}</span>
                              </div>
                              <div className={styles.creatorStat}>
                                <strong>{activeCreator.jobs}</strong>
                                <span>{es ? "Entregas" : "Jobs done"}</span>
                              </div>
                            </div>

                            <div className={styles.whyBox}>
                              <span className={styles.whyTitle}>
                                {es ? "Por qué encaja" : "Why they fit"}
                              </span>
                              <div className={styles.whyRow}>
                                <Check size={15} className="text-paid shrink-0" />
                                <span>
                                  {activeCreator.niches.slice(0, 2).join(" · ")}{" "}
                                  {es
                                    ? "encaja con tu brief"
                                    : "matches your brief"}
                                </span>
                              </div>
                              <div className={styles.whyRow}>
                                <Check size={15} className="text-paid shrink-0" />
                                <span>
                                  {es
                                    ? `Llega a edades ${ageRanges.slice(0, 2).join(", ")} de forma orgánica`
                                    : `Reaches ages ${ageRanges.slice(0, 2).join(", ")} organically`}
                                </span>
                              </div>
                              <div className={styles.whyRow}>
                                <Check size={15} className="text-paid shrink-0" />
                                <span>
                                  {goal === "paid_ads"
                                    ? es
                                      ? "Experiencia probada en hooks para anuncios"
                                      : "Proven experience in paid ad hooks"
                                    : es
                                      ? "Listo para publicaciones orgánicas y UGC"
                                      : "Ready for organic Canvas & UGC"}
                                </span>
                              </div>
                            </div>
                          </div>

                          <div className={styles.clipSection}>
                            <div className={styles.clipSectionHead}>
                              <span className={styles.whyTitle}>
                                {es ? "Clips recientes" : "Recent clips"}
                              </span>
                              <span className={styles.networkIcons}>
                                <PlatformMark platform="tiktok" size={15} />
                                <PlatformMark platform="instagram" size={15} />
                                <PlatformMark platform="youtube" size={15} />
                                <PlatformMark platform="facebook" size={15} />
                              </span>
                            </div>
                            <div className={styles.reelGrid}>
                              {activeCreator.clips.map((clip, clipIdx) => (
                                <button
                                  type="button"
                                  key={`${activeCreator.handle}-${clip.brand}-${clip.format}`}
                                  onClick={() => setClipViewer(clipIdx)}
                                  className={styles.reelCard}
                                  aria-label={
                                    es
                                      ? `Ver clip de ${clip.brand}, ${clip.format}`
                                      : `Watch ${clip.brand} clip, ${clip.format}`
                                  }
                                >
                                  <Image
                                    src={clip.image}
                                    alt=""
                                    width={260}
                                    height={360}
                                  />
                                  <span className={styles.reelViews}>
                                    <Eye size={11} strokeWidth={2.4} />
                                    {clip.views}
                                  </span>
                                  <span
                                    className={styles.reelPlay}
                                    aria-hidden="true"
                                  >
                                    <Play size={15} fill="currentColor" />
                                  </span>
                                  <span className={styles.reelCaption}>
                                    <strong>{clip.brand}</strong>
                                    <span>
                                      {clip.format} · {clip.durationSec}s
                                    </span>
                                  </span>
                                </button>
                              ))}
                            </div>
                          </div>
                        </motion.article>
                      )}
                    </AnimatePresence>

                    {!benchSummary && (
                      <div className={styles.decisionBar}>
                        <button
                          type="button"
                          onClick={() => decideActiveCreator("pass")}
                          aria-keyshortcuts="ArrowLeft"
                          className={[
                            styles.passBtn,
                            isCreatorPassed ? styles.passBtnActive : "",
                          ]
                            .filter(Boolean)
                            .join(" ")}
                        >
                          <X size={16} strokeWidth={2.4} />
                          <span>{es ? "Pasar" : "Pass"}</span>
                          <kbd className={styles.keyHint}>←</kbd>
                        </button>

                        {isCreatorInvited ? (
                          <button
                            type="button"
                            onClick={undoInviteActiveCreator}
                            aria-pressed="true"
                            className={`${styles.inviteBtn} ${styles.inviteBtnActive}`}
                          >
                            <Check size={16} strokeWidth={2.8} />
                            <span>
                              {es ? "Invitado · Deshacer" : "Invited · Undo"}
                            </span>
                          </button>
                        ) : (
                          <button
                            type="button"
                            onClick={() => decideActiveCreator("invite")}
                            aria-keyshortcuts="ArrowRight"
                            className={styles.inviteBtn}
                          >
                            <UserPlus size={16} strokeWidth={2.4} />
                            <span>{es ? "Invitar" : "Invite"}</span>
                            <kbd className={styles.keyHint}>→</kbd>
                          </button>
                        )}
                      </div>
                    )}

                    <div className={styles.benchFooter}>
                      <div className={styles.benchFooterInfo}>
                        {invitedCreators.length > 0 && (
                          <span
                            className={styles.footerAvatars}
                            aria-hidden="true"
                          >
                            {invitedCreators.slice(0, 4).map((creator) => (
                              <CreatorAvatar
                                key={creator.handle}
                                creator={creator}
                                size={26}
                                className={styles.footerAvatar}
                              />
                            ))}
                          </span>
                        )}
                        <span>
                          {invitedCreators.length === 0
                            ? es
                              ? "Aún no invitas a nadie"
                              : "No invites yet"
                            : es
                              ? `${invitedCreators.length} ${invitedCreators.length === 1 ? "invitado" : "invitados"}`
                              : `${invitedCreators.length} invited`}
                        </span>
                      </div>

                      {invitedCreators.length > 0 ? (
                        <OnsetButton
                          type="button"
                          variant="primary"
                          size="md"
                          onClick={() => finishBrandOnboarding()}
                        >
                          <span>
                            {es
                              ? `Enviar ${invitedCreators.length === 1 ? "1 invitación" : `${invitedCreators.length} invitaciones`} y abrir Brand Hub`
                              : `Send ${invitedCreators.length === 1 ? "1 invite" : `${invitedCreators.length} invites`} & open Brand Hub`}
                          </span>
                          <ButtonAccentIcon>
                            <ArrowRight size={16} />
                          </ButtonAccentIcon>
                        </OnsetButton>
                      ) : (
                        <button
                          type="button"
                          onClick={() => finishBrandOnboarding([])}
                          className={styles.subtleBtn}
                        >
                          {es
                            ? "Saltar por ahora y abrir Brand Hub"
                            : "Skip for now & open Brand Hub"}
                        </button>
                      )}
                    </div>

                    {/* The viewer is portaled: the animated step wrapper uses a filter,
                        which would trap a fixed overlay inside the stage. */}
                    {clipViewer !== null &&
                      activeCreator.clips[clipViewer] &&
                      typeof document !== "undefined" &&
                      createPortal(
                        <ClipViewer
                          creator={activeCreator}
                          clipIndex={clipViewer}
                          es={es}
                          invited={isCreatorInvited}
                          onClose={() => setClipViewer(null)}
                          onSelect={setClipViewer}
                          onInvite={inviteFromViewer}
                        />,
                        document.body,
                      )}
                  </div>
                )}
              </motion.div>
            )}
          </AnimatePresence>
        </main>
      </div>
    </div>
  );
}
