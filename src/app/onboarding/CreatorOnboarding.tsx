"use client";

import { useEffect, useMemo, useRef, useState, type FormEvent } from "react";
import Image from "next/image";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { AnimatePresence, motion } from "motion/react";
import {
  ArrowLeft,
  ArrowRight,
  Check,
  ChevronRight,
  Clapperboard,
  Copy,
  ExternalLink,
  Layers,
  MapPin,
  Rocket,
  ShieldCheck,
  Sparkles,
  TrendingUp,
  X,
} from "lucide-react";
import { quoteForPeriod, type PlanMonths } from "@/lib/domain";
import { useLocale } from "@/lib/i18n";
import {
  COUNTRIES,
  findCountry,
  formatLocationLabel,
} from "@/lib/locations";
import {
  currencies,
  currencyForCountry,
  currencyOptions,
  detectBrowserCurrency,
  type DisplayCurrency,
} from "@/lib/markets";
import rates from "@/lib/reference-rates.json";
import {
  DEFAULT_WORKSPACE_PROFILE,
  saveWorkspaceProfile,
  type CreatorPlanId,
  type CreatorSocialId,
} from "@/lib/workspace-preview";
import { OnsetSelect } from "@/components/OnsetSelect";
import {
  ButtonAccentIcon,
  ComboboxSelect,
  OnsetButton,
  OnsetMark,
} from "@/components/ui";
import { LanguageSwitcher } from "@/components/ui/LanguageSwitcher";
import { PlatformMark } from "@/components/ui/PlatformIcons";
import styles from "./CreatorOnboarding.module.css";

type CreatorFocusId = "grow_personal" | "ugc_deals" | "multi_brand";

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

const FOCUS_OPTIONS: {
  id: CreatorFocusId;
  icon: typeof TrendingUp;
  tagEn: string;
  tagEs: string;
  titleEn: string;
  titleEs: string;
  subEn: string;
  subEs: string;
  iconBg: string;
  iconColor: string;
  recommendedPlan: CreatorPlanId;
}[] = [
  {
    id: "grow_personal",
    icon: TrendingUp,
    tagEn: "Creator",
    tagEs: "Creador",
    titleEn: "Grow my personal creator brand",
    titleEs: "Crecer mi marca personal",
    subEn: "Plan 4 networks, use AI best hours, and share a live Media Kit.",
    subEs: "Programa en 4 redes, usa horarios IA y comparte tu Media Kit.",
    iconBg: "linear-gradient(135deg, #eef3ff 0%, #dfe9ff 100%)",
    iconColor: "#2948e8",
    recommendedPlan: "pro",
  },
  {
    id: "ugc_deals",
    icon: Clapperboard,
    tagEn: "UGC Deals",
    tagEs: "Campañas UGC",
    titleEn: "Win paid UGC brand deals",
    titleEs: "Cerrar campañas pagadas de UGC",
    subEn: "Apply to open briefs, run AI checks, and get paid on Day 9.",
    subEs: "Postúlate a briefs, revisa con IA y cobra seguro el Día 9.",
    iconBg: "linear-gradient(135deg, #ecfdf5 0%, #d8fae8 100%)",
    iconColor: "#0f766e",
    recommendedPlan: "starter",
  },
  {
    id: "multi_brand",
    icon: Layers,
    tagEn: "Studio Team",
    tagEs: "Equipo Studio",
    titleEn: "Manage multiple brand profiles",
    titleEs: "Administrar varios perfiles y equipo",
    subEn: "Run up to 10 profiles with editors, approvals, and Auto-Flows.",
    subEs: "Opera hasta 10 perfiles con editores, aprobaciones y Flows.",
    iconBg: "linear-gradient(135deg, #f3efff 0%, #e7dfff 100%)",
    iconColor: "#5b3df5",
    recommendedPlan: "studio",
  },
];

const NICHES: readonly { id: string; en: string; es: string }[] = [
  { id: "Apps", en: "Apps", es: "Apps" },
  { id: "Beauty & Skincare", en: "Beauty & Skincare", es: "Belleza y Skincare" },
  { id: "Health & Fitness", en: "Health & Fitness", es: "Salud y Fitness" },
  { id: "Food & Drink", en: "Food & Drink", es: "Comida y Bebidas" },
  { id: "Education & Learning", en: "Education & Learning", es: "Educación" },
  { id: "Home & Lifestyle", en: "Home & Lifestyle", es: "Hogar y Estilo de vida" },
  { id: "SaaS & Productivity", en: "SaaS & Productivity", es: "SaaS y Productividad" },
  { id: "Fintech", en: "Fintech", es: "Fintech" },
];

const CHANNELS: {
  id: CreatorSocialId;
  name: string;
  descEn: string;
  descEs: string;
  tint: string;
}[] = [
  {
    id: "tiktok",
    name: "TikTok",
    descEn: "Short videos & automatic view sync",
    descEs: "Videos cortos y vistas automáticas",
    tint: "#f2f5ff",
  },
  {
    id: "instagram",
    name: "Instagram",
    descEn: "Reels, Stories & official Auto-DMs",
    descEs: "Reels, Historias y Auto-DMs oficiales",
    tint: "#fff3f7",
  },
  {
    id: "youtube",
    name: "YouTube",
    descEn: "Shorts & comment replies",
    descEs: "Shorts y respuestas a comentarios",
    tint: "#fff3f3",
  },
  {
    id: "facebook",
    name: "Facebook",
    descEn: "Reels & cross-posting",
    descEs: "Reels y publicación cruzada",
    tint: "#eff5ff",
  },
];

const PLAN_CATALOG: Record<
  CreatorPlanId,
  {
    USD: Record<PlanMonths, number>;
    MXN: Record<PlanMonths, number>;
  }
> = {
  starter: {
    USD: { 1: 9, 6: 46, 12: 86 },
    MXN: { 1: 149, 6: 749, 12: 1390 },
  },
  pro: {
    USD: { 1: 19, 6: 99, 12: 182 },
    MXN: { 1: 299, 6: 1549, 12: 2890 },
  },
  studio: {
    USD: { 1: 39, 6: 199, 12: 374 },
    MXN: { 1: 649, 6: 3290, 12: 6190 },
  },
};

function computePlanQuote(
  planId: CreatorPlanId,
  currency: DisplayCurrency,
  months: PlanMonths,
) {
  const entry = PLAN_CATALOG[planId];
  if (currency === "USD" || currency === "MXN") {
    const table = entry[currency];
    return quoteForPeriod(table[1], table[months], months);
  }
  const rate = rates[currency].rate;
  return quoteForPeriod(
    Math.round(entry.USD[1] * rate),
    Math.round(entry.USD[months] * rate),
    months,
  );
}

function formatMoney(currency: DisplayCurrency, value: number): string {
  return (
    currencies[currency].symbol +
    value.toLocaleString("en-US", {
      minimumFractionDigits: Number.isInteger(value) ? 0 : 2,
      maximumFractionDigits: 2,
    })
  );
}

export function CreatorOnboarding({
  initialPlan = "pro",
  initialEmail,
  initialCurrency = "USD",
  onSwitchToBrand,
}: {
  initialPlan?: CreatorPlanId;
  initialEmail?: string;
  initialCurrency?: DisplayCurrency;
  onSwitchToBrand: () => void;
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
  const [months, setMonths] = useState<PlanMonths>(1);
  const [copiedUrl, setCopiedUrl] = useState(false);

  // Step 1: Focus (1-click SideShift selection)
  const [focus, setFocus] = useState<CreatorFocusId | null>(null);

  // Step 2: Profile (empty by default so placeholders look like real placeholders!)
  const [name, setName] = useState(
    initialEmail
      ? initialEmail
          .split("@")[0]
          .replace(/[._-]+/g, " ")
          .replace(/\b\w/g, (c) => c.toUpperCase())
      : "",
  );
  const [handle, setHandle] = useState("");
  const [countryCode, setCountryCode] = useState("");
  const [city, setCity] = useState("");
  const [niches, setNiches] = useState<string[]>([]);
  const [handleCheck, setHandleCheck] = useState<{
    checkedHandle: string;
    status: "checking" | "available" | "taken" | "reserved";
    suggestions: string[];
  } | null>(null);

  // Step 3: Channels
  const [connected, setConnected] = useState<CreatorSocialId[]>([
    "tiktok",
    "instagram",
    "youtube",
    "facebook",
  ]);
  const [addSecondProfile, setAddSecondProfile] = useState(true);

  // Step 4: Package
  const [plan, setPlan] = useState<CreatorPlanId>(initialPlan);

  // Step 5: Smooth 60fps zero-jitter build simulation -> Media Kit reveal
  const [kitPhase, setKitPhase] = useState<"building" | "ready">("ready");
  const [buildProgress, setBuildProgress] = useState(0);

  // Auto-detect browser currency when server defaulted to USD
  useEffect(() => {
    if (initialCurrency !== "USD" || currencyManual) return;
    const detected = detectBrowserCurrency();
    if (!detected || detected === "USD") return;
    const timer = window.setTimeout(() => setCurrency(detected), 0);
    return () => window.clearTimeout(timer);
  }, [initialCurrency, currencyManual]);

  function handleCurrencyChange(next: DisplayCurrency) {
    setCurrency(next);
    setCurrencyManual(true);
    document.cookie = `onset-currency=${next}; Path=/; Max-Age=15552000; SameSite=Lax`;
  }

  function handleCountryChange(nextCode: string) {
    setCountryCode(nextCode);
    setCity("");
    if (!currencyManual && nextCode) {
      setCurrency(currencyForCountry(nextCode));
    }
  }

  const steps = es
    ? ["Objetivo", "Perfil", "Canales", "Paquete", "Media Kit"]
    : ["Focus", "Profile", "Channels", "Package", "Media Kit"];

  const cleanHandle = handle
    .trim()
    .toLowerCase()
    .replace(/^@/, "")
    .replace(/\s+/g, "-")
    .replace(/[^a-z0-9_-]/g, "");

  useEffect(() => {
    if (cleanHandle.length < 3) return;
    const controller = new AbortController();
    const timer = window.setTimeout(async () => {
      setHandleCheck({
        checkedHandle: cleanHandle,
        status: "checking",
        suggestions: [],
      });
      try {
        const res = await fetch(
          `/api/handles/check?handle=${encodeURIComponent(cleanHandle)}`,
          { signal: controller.signal },
        );
        if (!res.ok) return;
        const data = (await res.json()) as {
          available: boolean;
          reason: string;
          suggestions?: string[];
        };
        if (controller.signal.aborted) return;
        setHandleCheck({
          checkedHandle: cleanHandle,
          status: data.available
            ? "available"
            : data.reason === "reserved"
              ? "reserved"
              : "taken",
          suggestions: data.suggestions ?? [],
        });
      } catch {
        // Ignore abort/network hiccups during preview typing
      }
    }, 220);
    return () => {
      window.clearTimeout(timer);
      controller.abort();
    };
  }, [cleanHandle]);

  const activeHandleState =
    cleanHandle.length >= 3 && handleCheck?.checkedHandle === cleanHandle
      ? handleCheck
      : null;
  const isHandleUnavailable =
    activeHandleState?.status === "taken" ||
    activeHandleState?.status === "reserved";

  const countryOptions = useMemo(
    () =>
      COUNTRIES.map((c) => ({
        value: c.code,
        label: es ? c.nameEs : c.nameEn,
        prefix: c.flag,
        meta: c.code,
        keywords: `${c.nameEn} ${c.nameEs} ${c.code}`,
      })),
    [es],
  );

  const selectedCountry = useMemo(
    () => findCountry(countryCode),
    [countryCode],
  );

  const cityOptions = useMemo(
    () =>
      (selectedCountry?.cities ?? []).map((cityName) => ({
        value: cityName,
        label: cityName,
      })),
    [selectedCountry],
  );

  const safeHandle = cleanHandle || DEFAULT_WORKSPACE_PROFILE.creatorHandle;
  const displayName = name.trim() || DEFAULT_WORKSPACE_PROFILE.creatorName;
  const displayLocation =
    formatLocationLabel(city, countryCode) ||
    DEFAULT_WORKSPACE_PROFILE.creatorLocation;
  const effectiveNiches =
    niches.length > 0 ? niches : ["Apps", "Beauty & Skincare"];

  const localizedNicheLabels = effectiveNiches.map((id) => {
    const match = NICHES.find((n) => n.id === id);
    return match ? (es ? match.es : match.en) : id;
  });

  const generatedBio = es
    ? `Creadora especializada en ${localizedNicheLabels.slice(0, 2).join(" y ")}. Alcance verificado de 184.2K vistas en 30 días y 98% de entregas a tiempo.`
    : `Creator specializing in ${localizedNicheLabels.slice(0, 2).join(" & ")}. Verified 184.2K 30-day views with a 98% on-time delivery record.`;

  // Step 5A: single 60fps requestAnimationFrame driver (silky, zero-jitter)
  useEffect(() => {
    if (step !== 4 || kitPhase !== "building") return;
    const durationMs = 3600;
    const start = performance.now();
    let rafId = 0;

    function tick(now: number) {
      const t = Math.min(1, (now - start) / durationMs);
      setBuildProgress(t);
      if (t < 1) {
        rafId = window.requestAnimationFrame(tick);
      } else {
        setKitPhase("ready");
      }
    }

    rafId = window.requestAnimationFrame(tick);
    return () => window.cancelAnimationFrame(rafId);
  }, [step, kitPhase]);

  const buildTick =
    buildProgress < 0.22
      ? 0
      : buildProgress < 0.52
        ? 1
        : buildProgress < 0.86
          ? 2
          : 3;

  const channelPhase = Math.max(0, Math.min(1, (buildProgress - 0.22) / 0.28));
  const syncedChannelsCount = Math.round(channelPhase * connected.length);
  const viewsEased = 1 - Math.pow(1 - channelPhase, 3);
  const viewsCounter = Number((viewsEased * 184.2).toFixed(1));

  const bioPhase = Math.max(0, Math.min(1, (buildProgress - 0.52) / 0.32));
  const typedBioChars = Math.round(bioPhase * generatedBio.length);

  const progressPct = Math.round(((step + 1) / steps.length) * 100);

  function goToStep(target: number, animateBuild = false) {
    setDirection(target >= step ? "forward" : "back");
    if (target === 4 && animateBuild) {
      setBuildProgress(0);
      setKitPhase("building");
    }
    setStep(target);
    setMaxReached((prev) => Math.max(prev, target));
    stageRef.current?.scrollTo({ top: 0, behavior: "smooth" });
  }

  function pickFocus(opt: (typeof FOCUS_OPTIONS)[number]) {
    setFocus(opt.id);
    if (opt.id === "multi_brand") {
      setAddSecondProfile(true);
    }
    window.setTimeout(() => {
      goToStep(1);
    }, 180);
  }

  function fillSampleCreator() {
    setName(DEFAULT_WORKSPACE_PROFILE.creatorName);
    setHandle("daniela-studio");
    setCountryCode("MX");
    setCity("Ciudad de México");
    if (!currencyManual) setCurrency("MXN");
    setNiches(["Apps", "Beauty & Skincare"]);
  }

  function handleProfileSubmit(e: FormEvent) {
    e.preventDefault();
    if (isHandleUnavailable) return;
    goToStep(2);
  }

  function formatPlanPrice(id: CreatorPlanId): {
    amount: string;
    unit: string;
    saving: string | null;
  } {
    const quote = computePlanQuote(id, currency, months);
    const saving =
      months > 1 && quote.savings > 0
        ? `${es ? "Ahorra" : "Save"} ${formatMoney(currency, quote.savings)}`
        : null;
    return {
      amount: formatMoney(currency, quote.monthly),
      unit: `${currency} / ${es ? "mes" : "mo"}`,
      saving,
    };
  }

  const isWideCurrency = ["ARS", "CLP", "COP"].includes(currency);

  function toggleNiche(niche: string) {
    setNiches((prev) =>
      prev.includes(niche)
        ? prev.filter((item) => item !== niche)
        : prev.length >= 3
          ? [...prev.slice(1), niche]
          : [...prev, niche],
    );
  }

  function toggleChannel(id: CreatorSocialId) {
    setConnected((prev) =>
      prev.includes(id)
        ? prev.length > 1
          ? prev.filter((item) => item !== id)
          : prev
        : [...prev, id],
    );
  }

  function handleCopyMediaKit() {
    const url = `https://onset.so/${safeHandle}`;
    if (typeof navigator !== "undefined" && navigator.clipboard) {
      navigator.clipboard.writeText(url).catch(() => {});
    }
    setCopiedUrl(true);
    window.setTimeout(() => setCopiedUrl(false), 1800);
  }

  function persistWorkspace() {
    const primaryProfile = {
      id: "prof-personal",
      name: `${displayName} Personal`,
      handle: `@${safeHandle}`,
      kind: "personal" as const,
      channels: connected,
    };
    const profiles = addSecondProfile
      ? [
          primaryProfile,
          {
            id: "prof-korafit",
            name: "Kora Fit Canvas",
            handle: "@korafit.daily",
            kind: "brand" as const,
            channels: connected,
          },
        ]
      : [primaryProfile];

    saveWorkspaceProfile({
      role: "creator",
      creatorName: displayName,
      creatorHandle: safeHandle,
      creatorLocation: displayLocation,
      creatorNiches: effectiveNiches,
      creatorSocials: connected.map((c) =>
        c === "tiktok"
          ? "TikTok"
          : c === "instagram"
            ? "Instagram"
            : c === "youtube"
              ? "YouTube"
              : "Facebook",
      ),
      creatorPlan: plan,
      creatorProfiles: profiles,
      activeCreatorProfileId: primaryProfile.id,
      onboarded: true,
    });
  }

  function handleLaunchStudio() {
    persistWorkspace();
    router.push("/app/creator");
  }

  const plans: {
    id: CreatorPlanId;
    name: string;
    subtitle: string;
    tag?: string;
    featured?: boolean;
    bullets: string[];
  }[] = [
    {
      id: "starter",
      name: "Starter",
      subtitle: es
        ? "Hasta 2 perfiles completos con constancia."
        : "Up to 2 complete profiles consistently.",
      bullets: es
        ? [
            "Hasta 2 perfiles (4 redes c/u)",
            "10 publicaciones programadas / mes",
            "Métricas de los últimos 30 días",
            "Media Kit público en vivo",
            "Briefs abiertos y pagos Día 9",
          ]
        : [
            "Up to 2 profiles (4 networks each)",
            "10 scheduled posts / month",
            "30-day channel analytics",
            "Live public Media Kit",
            "Open briefs & Day-9 payouts",
          ],
    },
    {
      id: "pro",
      name: "Pro",
      subtitle: es
        ? "Automatiza respuestas y crece con IA."
        : "Automate replies and grow with AI.",
      tag: es ? "Más popular" : "Most popular",
      featured: true,
      bullets: es
        ? [
            "Hasta 4 perfiles (4 redes c/u)",
            "Publicaciones ilimitadas y colas",
            "Mejores días y horas con IA",
            "Auto-respuestas + Inbox unificado",
            "Hooks, captions y revisión IA",
          ]
        : [
            "Up to 4 profiles (4 networks each)",
            "Unlimited posts & smart queues",
            "AI best posting days & hours",
            "Auto-replies + unified Inbox",
            "Unlimited AI hooks & brief checks",
          ],
    },
    {
      id: "studio",
      name: "Studio",
      subtitle: es
        ? "Escala campañas con editores y equipo."
        : "Scale campaigns with editors & team.",
      bullets: es
        ? [
            "Hasta 10 perfiles (40 redes)",
            "Hasta 3 colaboradores con aprobación",
            "IA ilimitada y Flows sin límite",
            "Competidores y reportes",
            "Media Kits con marca y PDF",
          ]
        : [
            "Up to 10 profiles (40 channels)",
            "Up to 3 collaborators with approvals",
            "Unlimited AI & Flows",
            "Competitor tracking & reports",
            "Branded Media Kits & PDF export",
          ],
    },
  ];

  const planLabel =
    plan === "starter" ? "Starter" : plan === "studio" ? "Studio" : "Pro";

  const selectedPlanPrice = formatPlanPrice(plan);

  const recommendedPlanId: CreatorPlanId =
    focus === "multi_brand"
      ? "studio"
      : focus === "ugc_deals"
        ? "starter"
        : "pro";

  const isBuilding = step === 4 && kitPhase === "building";

  return (
    <div className={styles.shell}>
      {/* Slim, Clean Obsidian-Cobalt Sidebar */}
      <aside className={styles.rail} aria-label="Creator onboarding steps">
        <div className={styles.railHeader}>
          <div className={styles.railTop}>
            <Link href="/for-creators" className={styles.railBrand}>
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

        <nav className={styles.stepList} aria-label="Progress">
          {steps.map((label, idx) => {
            const active = step === idx;
            const done = step > idx;
            const canJump = idx <= maxReached || idx <= step + 1;
            return (
              <button
                key={label}
                type="button"
                disabled={!canJump}
                onClick={() => {
                  if (canJump) goToStep(idx, idx === 4 && step !== 4);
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
                    layoutId="creator-rail-active"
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
            onClick={onSwitchToBrand}
            className={styles.switchBrandBtn}
          >
            <span>{es ? "¿Eres una marca?" : "Joining as a brand?"}</span>
            <ChevronRight size={15} />
          </button>
        </div>
      </aside>

      {/* Open, Calm SideShift-Inspired White Canvas */}
      <div className={styles.canvasWrap}>
        <header className={styles.topBar}>
          <div className={styles.topBarLeft}>
            <AnimatePresence mode="wait" initial={false}>
              {!isBuilding &&
                (step > 0 ? (
                  <motion.button
                    key="creator-back-step"
                    type="button"
                    initial={{ opacity: 0, x: -6 }}
                    animate={{ opacity: 1, x: 0 }}
                    exit={{ opacity: 0, x: -6 }}
                    transition={{ duration: 0.16, ease: STEP_EASE }}
                    onClick={() => goToStep(step - 1)}
                    className={styles.topBackBtn}
                  >
                    <ArrowLeft size={15} />
                    <span>{es ? "Atrás" : "Back"}</span>
                  </motion.button>
                ) : (
                  <motion.div
                    key="creator-back-home"
                    initial={{ opacity: 0, x: -6 }}
                    animate={{ opacity: 1, x: 0 }}
                    exit={{ opacity: 0, x: -6 }}
                    transition={{ duration: 0.16, ease: STEP_EASE }}
                  >
                    <Link
                      href="/for-creators"
                      transitionTypes={["nav-back"]}
                      className={styles.topBackBtn}
                    >
                      <ArrowLeft size={15} />
                      <span>
                        {es ? "Volver a creadores" : "Back to creators"}
                      </span>
                    </Link>
                  </motion.div>
                ))}
            </AnimatePresence>
          </div>
          <LanguageSwitcher compact />
        </header>

        <main ref={stageRef} className={styles.stage}>
          <AnimatePresence mode="wait" custom={direction} initial={false}>
            {/* STEP 5A: LIVE SIDESHIFT-STYLE DATA-FILL SIMULATION */}
            {isBuilding ? (
              <motion.div
                key="creator-building"
                custom={direction}
                variants={STEP_VARIANTS}
                initial="enter"
                animate="center"
                exit="exit"
                className={styles.buildStage}
              >
              <div className={styles.sparkBadge} aria-hidden="true">
                <Sparkles size={22} />
              </div>
              <div className={styles.buildHeading}>
                <h1>
                  {es
                    ? "Armando tu Creator Studio"
                    : "Building your Creator Studio"}
                </h1>
                <p>
                  {es
                    ? "Llenamos tu perfil, sincronizamos tus redes y redactamos tu Media Kit en vivo."
                    : "Populating your profile, syncing channels, and writing your live Media Kit."}
                </p>
              </div>
              <div className={styles.buildBarTrack}>
                <div
                  className={styles.buildBarFill}
                  style={{ width: `${Math.max(4, Math.round(buildProgress * 100))}%` }}
                />
              </div>

              <div className={styles.taskStack}>
                {/* 1. Profile & niches (locked slot height from frame 0) */}
                <div
                  className={[
                    styles.taskCard,
                    buildTick === 0 ? styles.taskCardActive : styles.taskCardDone,
                  ].join(" ")}
                >
                  <span className={styles.taskCircle}>
                    {buildTick > 0 ? <Check size={13} strokeWidth={3} /> : 1}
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
                      {es
                        ? "Importando tu perfil y nichos"
                        : "Populating your profile & niches"}
                    </strong>
                    <div className={`${styles.simSlot} ${styles.simSlotVisible}`}>
                      <div className={styles.simPillRow}>
                        <span className={styles.simPill}>{displayName}</span>
                        <span className={styles.simPill}>@{safeHandle}</span>
                        <span className={styles.simPill}>{displayLocation}</span>
                        {localizedNicheLabels.slice(0, 2).map((label) => (
                          <span key={label} className={styles.simPillAccent}>
                            {label}
                          </span>
                        ))}
                      </div>
                    </div>
                  </div>
                </div>

                {/* 2. Channels + 60fps views counter (always mounted, zero jump!) */}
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
                    {buildTick > 1 ? <Check size={13} strokeWidth={3} /> : 2}
                  </span>
                  <div className={styles.taskBody}>
                    <span className={styles.taskTag}>
                      {buildTick > 1
                        ? es
                          ? "COMPLETADO"
                          : "COMPLETED"
                        : buildTick === 1
                          ? es
                            ? "SINCRONIZANDO"
                            : "SYNCING"
                          : es
                            ? "SIGUIENTE"
                            : "UP NEXT"}
                    </span>
                    <strong>
                      {es
                        ? `Sincronizando ${connected.length} canales y métricas`
                        : `Syncing ${connected.length} channels & verified views`}
                    </strong>
                    <div
                      className={[
                        styles.simSlot,
                        buildTick >= 1 ? styles.simSlotVisible : "",
                      ]
                        .filter(Boolean)
                        .join(" ")}
                    >
                      <div className={styles.simChannelRow}>
                        <div className={styles.simChannelIcons}>
                          {connected.map((ch, idx) => (
                            <span
                              key={ch}
                              className={[
                                styles.simChannelBadge,
                                idx < syncedChannelsCount
                                  ? styles.simChannelBadgeOn
                                  : "",
                              ]
                                .filter(Boolean)
                                .join(" ")}
                            >
                              <PlatformMark platform={ch} size={17} />
                            </span>
                          ))}
                        </div>
                        <span className={styles.simCounter}>
                          <strong>{viewsCounter.toFixed(1)}K</strong>{" "}
                          {es ? "vistas verificadas" : "verified views"}
                        </span>
                      </div>
                    </div>
                  </div>
                </div>

                {/* 3. Live AI bio typewriter with ghost height lock (0.00px vertical bounce!) */}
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
                    {buildTick > 2 ? <Check size={13} strokeWidth={3} /> : 3}
                  </span>
                  <div className={styles.taskBody}>
                    <span className={styles.taskTag}>
                      {buildTick > 2
                        ? es
                          ? "COMPLETADO"
                          : "COMPLETED"
                        : buildTick === 2
                          ? es
                            ? "REDACTANDO CON IA"
                            : "WRITING WITH AI"
                          : es
                            ? "SIGUIENTE"
                            : "UP NEXT"}
                    </span>
                    <strong>
                      {es
                        ? "Generando tu bio de Media Kit"
                        : "Writing your Media Kit bio"}
                    </strong>
                    <div
                      className={[
                        styles.simSlot,
                        styles.simTypewriterWrap,
                        buildTick >= 2 ? styles.simSlotVisible : "",
                      ]
                        .filter(Boolean)
                        .join(" ")}
                    >
                      <span className={styles.simGhost} aria-hidden="true">
                        {generatedBio}
                      </span>
                      <span className={styles.simLiveText}>
                        {generatedBio.slice(0, typedBioChars)}
                        {buildTick === 2 && typedBioChars < generatedBio.length && (
                          <span className={styles.typeCursor} aria-hidden="true" />
                        )}
                      </span>
                    </div>
                  </div>
                </div>

                {/* 4. Publishing Media Kit URL (pre-allocated slot, zero jump!) */}
                <div
                  className={[
                    styles.taskCard,
                    buildTick >= 3 ? styles.taskCardActive : "",
                  ]
                    .filter(Boolean)
                    .join(" ")}
                >
                  <span className={styles.taskCircle}>4</span>
                  <div className={styles.taskBody}>
                    <span className={styles.taskTag}>
                      {buildTick >= 3
                        ? es
                          ? "PUBLICANDO"
                          : "PUBLISHING"
                        : es
                          ? "SIGUIENTE"
                          : "UP NEXT"}
                    </span>
                    <strong>
                      {es
                        ? `Publicando onset.so/${safeHandle}`
                        : `Publishing onset.so/${safeHandle}`}
                    </strong>
                    <div
                      className={[
                        styles.simSlot,
                        buildTick >= 3 ? styles.simSlotVisible : "",
                      ]
                        .filter(Boolean)
                        .join(" ")}
                    >
                      <small>
                        {es
                          ? `${planLabel} Studio · 14 días gratis activados`
                          : `${planLabel} Studio · 14-day free trial activated`}
                      </small>
                    </div>
                  </div>
                </div>
              </div>

              <button
                type="button"
                onClick={() => setKitPhase("ready")}
                className={styles.subtleTextBtn}
              >
                {es ? "Ver Media Kit ahora →" : "Skip to Media Kit →"}
              </button>
            </motion.div>
          ) : (
            <motion.div
              key={`creator-step-${step}`}
              custom={direction}
              variants={STEP_VARIANTS}
              initial="enter"
              animate="center"
              exit="exit"
              className={[
                styles.stageInner,
                step === 3 ? styles.stageInnerWide : "",
                step === 4 ? styles.stageInnerKit : "",
              ]
                .filter(Boolean)
                .join(" ")}
            >
              {/* Header */}
              <div className={styles.headerRow}>
                <header className={styles.heading}>
                  <span className={styles.eyebrow}>
                    {es
                      ? `ONSET STUDIO · PASO ${step + 1} DE 5`
                      : `ONSET STUDIO · STEP ${step + 1} OF 5`}
                  </span>
                  <h1>
                    {step === 0 &&
                      (es
                        ? "¿Cómo quieres usar Onset Studio?"
                        : "How do you want to use Onset Studio?")}
                    {step === 1 &&
                      (es
                        ? "Cuéntanos sobre ti."
                        : "Tell us about yourself.")}
                    {step === 2 &&
                      (es
                        ? "Conecta tus 4 canales principales."
                        : "Connect your 4 core channels.")}
                    {step === 3 &&
                      (es
                        ? "Elige tu paquete de Studio."
                        : "Choose your Studio package.")}
                    {step === 4 &&
                      (es
                        ? "Tu Media Kit en vivo está listo."
                        : "Your live Media Kit is ready.")}
                  </h1>
                  <p>
                    {step === 0 &&
                      (es
                        ? "Personalizamos tus herramientas, horarios con IA y Media Kit según tu meta."
                        : "We tailor your planner, AI recommendations, and Media Kit to fit your goal.")}
                    {step === 1 &&
                      (es
                        ? "Esto arma tu perfil público para que marcas y seguidores te encuentren fácil."
                        : "This builds your public profile so brands and followers can find you cleanly.")}
                    {step === 2 &&
                      (es
                        ? "Cada perfil incluye TikTok, Instagram, YouTube y Facebook con métricas en vivo."
                        : "Each profile includes TikTok, Instagram, YouTube, and Facebook with live view sync.")}
                    {step === 3 &&
                      (es
                        ? "Empieza con 14 días gratis en cualquier plan. Cada perfil incluye tus 4 redes conectadas."
                        : "Start with 14 days free on any plan. Each profile includes all 4 connected networks.")}
                    {step === 4 &&
                      (es
                        ? "Comparte tu enlace en bio y entra a Creator Studio para empezar."
                        : "Share your link in bio and open Creator Studio to get started.")}
                  </p>
                </header>
              </div>

              {/* STEP 1: SIDESHIFT 1-CLICK FOCUS CARDS */}
              {step === 0 && (
                <div className={styles.focusSection}>
                  <div className={styles.sectionPrompt}>
                    <strong>
                      {es ? "Tu enfoque principal" : "Your primary goal"}{" "}
                      <span>*</span>
                    </strong>
                    <small>
                      {es
                        ? "Elige una opción para avanzar al instante."
                        : "Pick one option to continue right away."}
                    </small>
                  </div>

                  <div className={styles.optionStack}>
                    {FOCUS_OPTIONS.map((opt) => {
                      const Icon = opt.icon;
                      const selected = focus === opt.id;
                      return (
                        <button
                          key={opt.id}
                          type="button"
                          onClick={() => pickFocus(opt)}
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
                              background: selected ? undefined : opt.iconBg,
                              color: selected ? undefined : opt.iconColor,
                            }}
                            aria-hidden="true"
                          >
                            <Icon size={21} strokeWidth={2.1} />
                          </span>
                          <span className={styles.optionCopy}>
                            <span className={styles.optionTitleRow}>
                              <strong>{es ? opt.titleEs : opt.titleEn}</strong>
                              <span className={styles.optionTag}>
                                {es ? opt.tagEs : opt.tagEn}
                              </span>
                            </span>
                            <span className={styles.optionSub}>
                              {es ? opt.subEs : opt.subEn}
                            </span>
                          </span>
                          <span className={styles.optionChevronWrap} aria-hidden="true">
                            {selected ? (
                              <Check size={16} strokeWidth={3} />
                            ) : (
                              <ChevronRight size={17} />
                            )}
                          </span>
                        </button>
                      );
                    })}
                  </div>
                </div>
              )}

              {/* STEP 2: OPEN SIDESHIFT-STYLE PROFILE FORM (GENUINE PLACEHOLDERS!) */}
              {step === 1 && (
                <form
                  id="creator-profile-form"
                  onSubmit={handleProfileSubmit}
                  className={styles.openForm}
                >
                  <div className={styles.fieldGrid}>
                    <div className={styles.field}>
                      <div className={styles.fieldHead}>
                        <label htmlFor="co-name">
                          {es ? "Nombre visible" : "Display name"}{" "}
                          <span>*</span>
                        </label>
                        <small>
                          {es
                            ? "Como te verán las marcas."
                            : "How brands see you."}
                        </small>
                      </div>
                      <input
                        id="co-name"
                        value={name}
                        onChange={(e) => setName(e.target.value)}
                        placeholder={
                          es ? "ej. Daniela Rivera" : "e.g. Daniela Rivera"
                        }
                        className={styles.input}
                      />
                    </div>

                    <div className={styles.field}>
                      <div className={styles.fieldHead}>
                        <label htmlFor="co-handle">
                          {es ? "Usuario público" : "Public handle"}{" "}
                          <span>*</span>
                        </label>
                        <small>
                          {es
                            ? "Único para tu enlace de Media Kit."
                            : "Unique to your Media Kit link."}
                        </small>
                      </div>
                      <div
                        className={[
                          styles.prefixInput,
                          isHandleUnavailable ? styles.prefixInputError : "",
                        ]
                          .filter(Boolean)
                          .join(" ")}
                      >
                        <span className={styles.inputPrefix}>onset.so/</span>
                        <input
                          id="co-handle"
                          value={handle}
                          onChange={(e) => setHandle(e.target.value)}
                          placeholder="daniela-studio"
                        />
                        {activeHandleState?.status === "checking" && (
                          <span className={styles.checkingBadge}>
                            {es ? "Validando..." : "Checking..."}
                          </span>
                        )}
                        {activeHandleState?.status === "available" && (
                          <span className={styles.availBadge}>
                            <Check size={12} strokeWidth={3} />
                            <span>{es ? "Disponible" : "Available"}</span>
                          </span>
                        )}
                        {isHandleUnavailable && (
                          <span className={styles.takenBadge}>
                            <X size={12} strokeWidth={3} />
                            <span>
                              {activeHandleState?.status === "reserved"
                                ? es
                                  ? "Reservado"
                                  : "Reserved"
                                : es
                                  ? "Ocupado"
                                  : "Taken"}
                            </span>
                          </span>
                        )}
                      </div>
                      {isHandleUnavailable &&
                        activeHandleState &&
                        activeHandleState.suggestions.length > 0 && (
                          <div className={styles.suggestionRow}>
                            <span>
                              {es ? "Prueba disponibles:" : "Try available:"}
                            </span>
                            {activeHandleState.suggestions.map((alt) => (
                              <button
                                key={alt}
                                type="button"
                                onClick={() => setHandle(alt)}
                                className={styles.suggestionChip}
                              >
                                {alt}
                              </button>
                            ))}
                          </div>
                        )}
                    </div>
                  </div>

                  <div className={styles.fieldGrid}>
                    <div className={styles.field}>
                      <div className={styles.fieldHead}>
                        <label htmlFor="co-country">
                          {es ? "País" : "Country"}
                        </label>
                        <small>
                          {es
                            ? "Para envíos y campañas locales."
                            : "Matches local shipping & campaigns."}
                        </small>
                      </div>
                      <ComboboxSelect
                        id="co-country"
                        value={countryCode}
                        options={countryOptions}
                        onChange={handleCountryChange}
                        placeholder={
                          es ? "Selecciona tu país" : "Select your country"
                        }
                        searchPlaceholder={
                          es ? "Buscar país..." : "Search country..."
                        }
                        emptyLabel={
                          es ? "Sin coincidencias" : "No countries found"
                        }
                        ariaLabel={es ? "País" : "Country"}
                      />
                    </div>

                    <div className={styles.field}>
                      <div className={styles.fieldHead}>
                        <label htmlFor="co-city">
                          {es ? "Ciudad" : "City"}
                        </label>
                        <small>
                          {es
                            ? "Elige de la lista o escribe la tuya."
                            : "Pick from the list or type yours."}
                        </small>
                      </div>
                      <ComboboxSelect
                        id="co-city"
                        value={city}
                        options={cityOptions}
                        onChange={setCity}
                        disabled={!countryCode}
                        allowCustom
                        customActionPrefix={es ? "Usar" : "Use"}
                        placeholder={
                          countryCode
                            ? es
                              ? "Selecciona tu ciudad"
                              : "Select your city"
                            : es
                              ? "Primero elige un país"
                              : "Choose a country first"
                        }
                        searchPlaceholder={
                          es ? "Buscar o escribir ciudad..." : "Search or type city..."
                        }
                        emptyLabel={
                          es ? "Escribe el nombre de tu ciudad" : "Type your city name"
                        }
                        ariaLabel={es ? "Ciudad" : "City"}
                      />
                    </div>
                  </div>

                  <div className={styles.field}>
                    <div className={styles.fieldHeadRow}>
                      <div className={styles.fieldHead}>
                        <label>
                          {es ? "Tus nichos de contenido" : "Content niches"}{" "}
                          <span>*</span>
                        </label>
                        <small>
                          {es
                            ? "Elige hasta 3 temas en los que grabas mejor."
                            : "Pick up to 3 topics you create for best."}
                        </small>
                      </div>
                      <span className={styles.countTag}>
                        {niches.length}/3
                      </span>
                    </div>
                    <div className={styles.chipWrap}>
                      {NICHES.map((niche) => {
                        const active = niches.includes(niche.id);
                        return (
                          <button
                            key={niche.id}
                            type="button"
                            onClick={() => toggleNiche(niche.id)}
                            className={[
                              styles.chip,
                              active ? styles.chipActive : "",
                            ]
                              .filter(Boolean)
                              .join(" ")}
                          >
                            {active && <Check size={14} strokeWidth={3} />}
                            <span>{es ? niche.es : niche.en}</span>
                          </button>
                        );
                      })}
                    </div>
                  </div>

                  <footer className={styles.actions}>
                    <button
                      type="button"
                      onClick={fillSampleCreator}
                      className={styles.subtleTextBtn}
                    >
                      {es
                        ? "Llenar con perfil de ejemplo"
                        : "Fill with sample creator"}
                    </button>

                    <OnsetButton type="submit" variant="primary" size="lg">
                      <span>
                        {es ? "Continuar a Canales" : "Continue to Channels"}
                      </span>
                      <ButtonAccentIcon>
                        <ArrowRight size={17} />
                      </ButtonAccentIcon>
                    </OnsetButton>
                  </footer>
                </form>
              )}

              {/* STEP 3: SIDESHIFT-STYLE CLEAN CHANNELS + TOGGLES */}
              {step === 2 && (
                <div className={styles.channelsStage}>
                  <div className={styles.channelGrid}>
                    {CHANNELS.map((ch) => {
                      const isOn = connected.includes(ch.id);
                      return (
                        <button
                          key={ch.id}
                          type="button"
                          onClick={() => toggleChannel(ch.id)}
                          className={[
                            styles.channelCard,
                            isOn ? styles.channelCardOn : "",
                          ]
                            .filter(Boolean)
                            .join(" ")}
                        >
                          <div className={styles.channelLeft}>
                            <span
                              className={styles.channelIconBox}
                              style={{ background: ch.tint }}
                            >
                              <PlatformMark platform={ch.id} size={28} />
                            </span>
                            <div className={styles.channelMeta}>
                              <strong>{ch.name}</strong>
                              <span>{es ? ch.descEs : ch.descEn}</span>
                            </div>
                          </div>

                          <span
                            className={[
                              styles.switchTrack,
                              isOn ? styles.switchTrackOn : "",
                            ]
                              .filter(Boolean)
                              .join(" ")}
                            aria-hidden="true"
                          >
                            <span className={styles.switchThumb} />
                          </span>
                        </button>
                      );
                    })}
                  </div>

                  <button
                    type="button"
                    onClick={() => setAddSecondProfile((v) => !v)}
                    className={[
                      styles.toggleBanner,
                      addSecondProfile ? styles.toggleBannerOn : "",
                    ]
                      .filter(Boolean)
                      .join(" ")}
                  >
                    <div className={styles.toggleCopy}>
                      <div className="flex flex-wrap items-center gap-2">
                        <strong>
                          {es
                            ? "Incluir un 2.º perfil de marca de ejemplo (Kora Fit)"
                            : "Include a 2nd sample brand profile (Kora Fit)"}
                        </strong>
                        <span className={styles.multiBadge}>
                          {es ? "Multi-perfil" : "Multi-profile"}
                        </span>
                      </div>
                      <span>
                        {es
                          ? "Prueba cambiar entre tu cuenta personal y una de empresa desde el sidebar."
                          : "Test switching between your personal profile and a brand account in Studio."}
                      </span>
                    </div>
                    <span
                      className={[
                        styles.switchTrack,
                        addSecondProfile ? styles.switchTrackOn : "",
                      ]
                        .filter(Boolean)
                        .join(" ")}
                      aria-hidden="true"
                    >
                      <span className={styles.switchThumb} />
                    </span>
                  </button>

                  <footer className={styles.actions}>
                    <span className={styles.apiNote}>
                      <ShieldCheck size={15} />
                      <span>
                        {es
                          ? "Conexión oficial por OAuth · Auto-DMs en IG y Facebook."
                          : "Official OAuth · Auto-DMs via Meta API on IG & Facebook."}
                      </span>
                    </span>

                    <OnsetButton
                      type="button"
                      variant="primary"
                      size="lg"
                      onClick={() => goToStep(3)}
                    >
                      <span>
                        {es ? "Continuar a Paquete" : "Continue to Package"}
                      </span>
                      <ButtonAccentIcon>
                        <ArrowRight size={17} />
                      </ButtonAccentIcon>
                    </OnsetButton>
                  </footer>
                </div>
              )}

              {/* STEP 4: PACKAGE (Zero layout shift + 11 currencies + 14 days free) */}
              {step === 3 && (
                <div className={styles.packageStage}>
                  <div className={styles.packageToolbar}>
                    <div
                      className={styles.cycleTabs}
                      role="tablist"
                      aria-label={es ? "Periodo de pago" : "Billing period"}
                    >
                      {(
                        [
                          { id: 1 as PlanMonths, en: "Monthly", es: "Mensual" },
                          { id: 6 as PlanMonths, en: "6 months", es: "6 meses" },
                          {
                            id: 12 as PlanMonths,
                            en: "Annual",
                            es: "Anual",
                            badge: "-20%",
                          },
                        ] as const
                      ).map((item) => (
                        <button
                          key={item.id}
                          type="button"
                          role="tab"
                          aria-selected={months === item.id}
                          onClick={() => setMonths(item.id)}
                          className={[
                            styles.cycleTab,
                            months === item.id ? styles.cycleTabActive : "",
                          ]
                            .filter(Boolean)
                            .join(" ")}
                        >
                          <span>{es ? item.es : item.en}</span>
                          {"badge" in item && (
                            <span className={styles.cycleBadge}>
                              {item.badge}
                            </span>
                          )}
                        </button>
                      ))}
                    </div>

                    <OnsetSelect<DisplayCurrency>
                      id="onboarding-plan-currency"
                      label={es ? "Moneda del plan" : "Plan currency"}
                      variant="pill"
                      value={currency}
                      onChange={handleCurrencyChange}
                      options={currencyOptions}
                    />
                  </div>

                  <div className={styles.planGrid}>
                    {plans.map((item) => {
                      const active = plan === item.id;
                      const isGoalMatch =
                        focus !== null && recommendedPlanId === item.id;
                      const badgeText = isGoalMatch
                        ? es
                          ? "Ideal para tu meta"
                          : "Best for your goal"
                        : item.tag;
                      const price = formatPlanPrice(item.id);
                      return (
                        <button
                          key={item.id}
                          type="button"
                          onClick={() => setPlan(item.id)}
                          className={[
                            styles.planCard,
                            item.featured ? styles.planCardFeatured : "",
                            active ? styles.planCardSelected : "",
                          ]
                            .filter(Boolean)
                            .join(" ")}
                        >
                          <div className={styles.planCardHead}>
                            <div className={styles.planTitleRow}>
                              <strong className={styles.planName}>
                                {item.name}
                              </strong>
                              {badgeText && (
                                <span
                                  className={
                                    item.featured
                                      ? styles.popularBadgeDark
                                      : styles.matchBadgeLight
                                  }
                                >
                                  {badgeText}
                                </span>
                              )}
                            </div>
                            <p className={styles.planSub}>{item.subtitle}</p>
                          </div>

                          <div className={styles.planPriceBlock}>
                            <div className={styles.planPriceRow}>
                              <span
                                className={[
                                  styles.planPrice,
                                  isWideCurrency ? styles.planPriceCompact : "",
                                ]
                                  .filter(Boolean)
                                  .join(" ")}
                              >
                                {price.amount}
                              </span>
                              <span className={styles.planUnit}>
                                {price.unit}
                              </span>
                            </div>

                            {/* Fixed-height sub-row so switching periods NEVER moves the layout */}
                            <div className={styles.planSubMetaRow}>
                              {price.saving ? (
                                <>
                                  <span className={styles.savingPill}>
                                    {price.saving}
                                  </span>
                                  <span className={styles.trialSubText}>
                                    · {es ? "14 días gratis" : "14 days free"}
                                  </span>
                                </>
                              ) : (
                                <span className={styles.trialPill}>
                                  {es ? "14 días gratis incluidos" : "14-day free trial"}
                                </span>
                              )}
                            </div>
                          </div>

                          <ul className={styles.planList}>
                            {item.bullets.map((bullet) => (
                              <li key={bullet}>
                                <Check
                                  size={16}
                                  className={styles.planBulletIcon}
                                />
                                <span>{bullet}</span>
                              </li>
                            ))}
                          </ul>

                          <span
                            className={[
                              styles.planSelectBar,
                              active ? styles.planSelectBarOn : "",
                            ]
                              .filter(Boolean)
                              .join(" ")}
                          >
                            {active ? (
                              <>
                                <Check size={15} strokeWidth={2.8} />
                                <span>
                                  {es
                                    ? `14 días gratis · ${item.name}`
                                    : `14 days free · ${item.name}`}
                                </span>
                              </>
                            ) : es ? (
                              `14 días gratis · ${item.name}`
                            ) : (
                              `14 days free · ${item.name}`
                            )}
                          </span>
                        </button>
                      );
                    })}
                  </div>

                  <footer className={styles.actions}>
                    <div className={styles.selectedSummaryPill}>
                      <ShieldCheck size={15} />
                      <span>
                        <strong>{planLabel}</strong> ·{" "}
                        {es ? "14 días gratis, luego" : "14 days free, then"}{" "}
                        {selectedPlanPrice.amount} {selectedPlanPrice.unit}
                      </span>
                    </div>

                    <OnsetButton
                      type="button"
                      variant="primary"
                      size="lg"
                      onClick={() => goToStep(4, true)}
                    >
                      <span>
                        {es ? "Generar mi Media Kit" : "Build my Media Kit"}
                      </span>
                      <ButtonAccentIcon>
                        <Sparkles size={16} />
                      </ButtonAccentIcon>
                    </OnsetButton>
                  </footer>
                </div>
              )}

              {/* STEP 5B: 2-COLUMN EDITORIAL MEDIA KIT REVEAL */}
              {step === 4 && kitPhase === "ready" && (
                <div className={styles.kitStage}>
                  <div className={styles.kitGridCard}>
                    {/* Left Identity & Metrics Column */}
                    <div className={styles.kitLeftCol}>
                      <div className={styles.kitIdentity}>
                        <div className={styles.kitAvatarWrap}>
                          <Image
                            src="/creators/creator-hero-portrait.jpg"
                            alt={displayName}
                            width={66}
                            height={66}
                            className={styles.avatarImg}
                          />
                          <span
                            className={styles.verifiedDot}
                            aria-hidden="true"
                          >
                            <Check size={12} strokeWidth={3} />
                          </span>
                        </div>
                        <div className={styles.kitIdentityText}>
                          <strong>{displayName}</strong>
                          <span className={styles.kitMetaLine}>
                            <span>@{safeHandle}</span>
                            <span>·</span>
                            <MapPin size={12} />
                            <span>{displayLocation}</span>
                          </span>
                          <span className={styles.kitPlanBadge}>
                            {planLabel} · {selectedPlanPrice.amount}
                          </span>
                        </div>
                      </div>

                      <p className={styles.kitBio}>{generatedBio}</p>

                      <div className={styles.kitStats2x2}>
                        <div className={styles.kitMetric}>
                          <strong>184.2K</strong>
                          <span>{es ? "Vistas 30d" : "30d views"}</span>
                        </div>
                        <div className={styles.kitMetric}>
                          <strong>98%</strong>
                          <span>{es ? "A tiempo" : "On-time"}</span>
                        </div>
                        <div className={styles.kitMetric}>
                          <strong>{connected.length}/4</strong>
                          <span>{es ? "Canales" : "Channels"}</span>
                        </div>
                        <div className={styles.kitMetric}>
                          <strong>{es ? "Día 9" : "Day 9"}</strong>
                          <span>{es ? "Pago seguro" : "Protected"}</span>
                        </div>
                      </div>

                      <div className={styles.kitChips}>
                        {localizedNicheLabels.map((label) => (
                          <span key={label} className={styles.kitNiche}>
                            {label}
                          </span>
                        ))}
                      </div>

                      <div className={styles.kitIcons}>
                        {connected.map((ch) => (
                          <span key={ch} className={styles.kitIconChip}>
                            <PlatformMark platform={ch} size={18} />
                          </span>
                        ))}
                      </div>

                      <div className={styles.kitActionRow}>
                        <button
                          type="button"
                          onClick={handleCopyMediaKit}
                          className={styles.copyLinkBtn}
                        >
                          {copiedUrl ? <Check size={14} /> : <Copy size={14} />}
                          <span>
                            {copiedUrl
                              ? es
                                ? "Copiado"
                                : "Copied"
                              : `onset.so/${safeHandle}`}
                          </span>
                        </button>

                        <Link
                          href="/creator/daniela-ugc"
                          target="_blank"
                          onClick={persistWorkspace}
                          className={styles.previewLinkBtn}
                          title={es ? "Abrir vista pública" : "Open public view"}
                        >
                          <ExternalLink size={15} />
                        </Link>
                      </div>
                    </div>

                    {/* Right Vertical 9:16 Reels Showcase */}
                    <div className={styles.kitRightCol}>
                      <div className={styles.kitShowcaseHead}>
                        <span className={styles.liveSyncTag}>
                          <span className={styles.livePulseDot} />
                          <span>
                            {es
                              ? "REELS DESTACADOS · SYNC CADA 6H"
                              : "FEATURED REELS · SYNCED EVERY 6H"}
                          </span>
                        </span>
                        <span className={styles.profileCountTag}>
                          {addSecondProfile
                            ? es
                              ? "2 perfiles listos"
                              : "2 profiles ready"
                            : es
                              ? "1 perfil listo"
                              : "1 profile ready"}
                        </span>
                      </div>

                      <div className={styles.reelRow}>
                        {[
                          {
                            img: "/creators/reel-fitness.jpg",
                            brand: "Kora Fit",
                            duration: "0:32",
                            views: "68.4K",
                          },
                          {
                            img: "/creators/reel-productivity.jpg",
                            brand: "Orbit Notes",
                            duration: "0:28",
                            views: "42.1K",
                          },
                          {
                            img: "/creators/reel-skincare.jpg",
                            brand: "Luma Glow",
                            duration: "0:36",
                            views: "51.9K",
                          },
                        ].map((clip) => (
                          <div key={clip.brand} className={styles.reelThumb}>
                            <Image
                              src={clip.img}
                              alt={clip.brand}
                              width={240}
                              height={340}
                            />
                            <span className={styles.reelViewsPill}>
                              {clip.views}
                            </span>
                            <span className={styles.reelDurationPill}>
                              {clip.duration}
                            </span>
                            <div className={styles.reelOverlay}>
                              <strong>{clip.brand}</strong>
                              <span>{es ? "Verificado" : "Verified"}</span>
                            </div>
                          </div>
                        ))}
                      </div>
                    </div>
                  </div>

                  <footer className={styles.actions}>
                    <div className={styles.kitFooterLinks}>
                      <button
                        type="button"
                        onClick={() => goToStep(1)}
                        className={styles.subtleTextBtn}
                      >
                        {es ? "Editar mi perfil" : "Edit my profile"}
                      </button>
                      <span className={styles.dotSep}>·</span>
                      <button
                        type="button"
                        onClick={() => goToStep(4, true)}
                        className={styles.subtleTextBtn}
                      >
                        {es ? "Repetir simulación" : "Replay build"}
                      </button>
                    </div>

                    <OnsetButton
                      type="button"
                      variant="primary"
                      size="lg"
                      onClick={handleLaunchStudio}
                    >
                      <span>
                        {es ? "Abrir Creator Studio" : "Open Creator Studio"}
                      </span>
                      <ButtonAccentIcon>
                        <Rocket size={17} />
                      </ButtonAccentIcon>
                    </OnsetButton>
                  </footer>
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
