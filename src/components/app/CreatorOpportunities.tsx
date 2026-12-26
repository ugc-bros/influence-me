"use client";

import {
  useEffect,
  useMemo,
  useRef,
  useState,
  useSyncExternalStore,
  type FormEvent,
} from "react";
import Image from "next/image";
import Link from "next/link";
import {
  ArrowRight,
  ArrowUpDown,
  ArrowUpRight,
  Bookmark,
  Briefcase,
  Check,
  CheckCircle2,
  ChevronDown,
  Clock3,
  Film,
  Search,
  ShieldCheck,
  SlidersHorizontal,
  Sparkles,
  X,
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
import styles from "./CreatorOpportunities.module.css";

type DealFormat = "all" | "retainer" | "ugc";
type DealTab = "explore" | "invites" | "saved" | "applied";
type DealSort = "match" | "pay" | "fast";

interface BrandDeal {
  id: string;
  brand: string;
  brandInitials: string;
  brandTone: "blue" | "violet" | "emerald" | "rose" | "amber" | "slate";
  thumb: string;
  format: "retainer" | "ugc";
  isInvite?: boolean;
  matchPct: number;
  titleEn: string;
  titleEs: string;
  payHeadlineEn: string;
  payHeadlineEs: string;
  paySubEn: string;
  paySubEs: string;
  paySortValue: number;
  deadlineDays: number;
  deadlineEn: string;
  deadlineEs: string;
  deliverablesEn: string;
  deliverablesEs: string;
  platforms: CreatorSocialId[];
  niches: readonly string[];
  payoutCycleEn: string;
  payoutCycleEs: string;
  usageEn: string;
  usageEs: string;
  briefEn: string;
  briefEs: string;
  requirementsEn: readonly string[];
  requirementsEs: readonly string[];
  aiPitchEn: string;
  aiPitchEs: string;
}

const BRAND_DEALS: readonly BrandDeal[] = [
  {
    id: "deal-kora",
    brand: "Kora Fit",
    brandInitials: "KF",
    brandTone: "blue",
    thumb: "/creators/reel-fitness.jpg",
    format: "retainer",
    isInvite: true,
    matchPct: 98,
    titleEn: "Daily Recovery Canvas · 30 Shorts / mo",
    titleEs: "Canvas de recuperación diaria · 30 clips / mes",
    payHeadlineEn: "$500 / mo",
    payHeadlineEs: "$500 / mes",
    paySubEn: "+ $2.00 / 1k verified views",
    paySubEs: "+ $2.00 / 1k vistas verificadas",
    paySortValue: 900,
    deadlineDays: 7,
    deadlineEn: "Weekly cadence",
    deadlineEs: "Cadencia semanal",
    deliverablesEn: "30 clips / mo",
    deliverablesEs: "30 clips / mes",
    platforms: ["tiktok", "instagram", "youtube"],
    niches: ["Fitness", "Apps"],
    payoutCycleEn: "Every 30 days · Day 9 release",
    payoutCycleEs: "Cada 30 días · Liberación Día 9",
    usageEn: "Organic + Cross-posting allowed",
    usageEs: "Orgánico + publicación cruzada",
    briefEn:
      "Show authentic 5-minute post-run or desk recovery routines using Kora Fit. Natural lighting, 3-second problem hook, and automatic view tracking via Onset.",
    briefEs:
      "Muestra rutinas reales de 5 min post-carrera o descanso de escritorio con Kora Fit. Luz natural, hook en los primeros 3 s y conteo automático de vistas en Onset.",
    requirementsEn: [
      "9:16 vertical HD (20 to 40 seconds)",
      "Show mobile app screen within first 5 seconds",
      "Include #Ad disclosure at 0:00",
      "Cross-posting counts independently per platform",
    ],
    requirementsEs: [
      "Video vertical 9:16 HD (20 a 40 segundos)",
      "Mostrar pantalla de la app en los primeros 5 segundos",
      "Incluir aviso #Ad desde el segundo 0:00",
      "Publicación cruzada suma de forma independiente por red",
    ],
    aiPitchEn:
      "Hi Kora Fit team! I already film daily post-run mobility routines (avg 24.6K views, 48% completion on TikTok & Reels). Happy to start this week with 3 hook angles.",
    aiPitchEs:
      "¡Hola equipo Kora Fit! Ya grabo rutinas diarias de movilidad post-carrera (promedio 24.6K vistas y 48% retención en TikTok y Reels). Lista para arrancar esta semana con 3 hooks.",
  },
  {
    id: "deal-orbit",
    brand: "Orbit Notes",
    brandInitials: "ON",
    brandTone: "violet",
    thumb: "/creators/reel-productivity.jpg",
    format: "ugc",
    isInvite: true,
    matchPct: 95,
    titleEn: "App Walkthrough · 3 Hook Variants",
    titleEs: "Demo de app · 3 variantes de hook",
    payHeadlineEn: "$240 total",
    payHeadlineEs: "$240 total",
    paySubEn: "$60 / video · 4 videos",
    paySubEs: "$60 / video · 4 videos",
    paySortValue: 240,
    deadlineDays: 5,
    deadlineEn: "Deliver in 5 days",
    deadlineEs: "Entrega en 5 días",
    deliverablesEn: "4 videos",
    deliverablesEs: "4 videos",
    platforms: ["tiktok", "instagram", "facebook"],
    niches: ["Apps", "Productivity"],
    payoutCycleEn: "Day 9 escrow release · 0% fee",
    payoutCycleEs: "Liberación Día 9 en garantía · 0% comisión",
    usageEn: "90-day paid social usage",
    usageEs: "Uso en pauta social por 90 días",
    briefEn:
      "Film a clean screen-plus-face walkthrough demonstrating how Orbit Notes records voice lectures offline and turns them into organized study cards.",
    briefEs:
      "Graba una demo a cámara + pantalla mostrando cómo Orbit Notes graba clases por voz sin internet y crea tarjetas de estudio ordenadas.",
    requirementsEn: [
      "1 core body + 3 distinct 3-second opening hooks",
      "Demonstrate offline voice recording feature clearly",
      "Clean captions and natural desk audio",
    ],
    requirementsEs: [
      "1 cuerpo principal + 3 hooks distintos de 3 segundos",
      "Demostrar claramente la grabación de voz sin conexión",
      "Subtítulos limpios y audio natural de escritorio",
    ],
    aiPitchEn:
      "Hey Orbit Notes! Productivity app demos are my top-converting niche (26.8K avg views on study workflows). I can deliver all 4 cuts within 4 days.",
    aiPitchEs:
      "¡Hola Orbit Notes! Los demos de apps de productividad son mi nicho con mejor conversión (26.8K vistas promedio). Puedo entregar los 4 clips en 4 días.",
  },
  {
    id: "deal-parlate",
    brand: "Parlate",
    brandInitials: "PA",
    brandTone: "slate",
    thumb: "/creators/reel-productivity.jpg",
    format: "ugc",
    isInvite: true,
    matchPct: 93,
    titleEn: "Voice AI Notes · Problem-Solution Demo",
    titleEs: "Notas de voz IA · Demo problema-solución",
    payHeadlineEn: "$330 total",
    payHeadlineEs: "$330 total",
    paySubEn: "$110 / video · 3 videos",
    paySubEs: "$110 / video · 3 videos",
    paySortValue: 330,
    deadlineDays: 4,
    deadlineEn: "Deliver in 4 days",
    deadlineEs: "Entrega en 4 días",
    deliverablesEn: "3 videos",
    deliverablesEs: "3 videos",
    platforms: ["youtube", "tiktok", "instagram"],
    niches: ["Apps", "SaaS"],
    payoutCycleEn: "Day 9 escrow release · 0% fee",
    payoutCycleEs: "Liberación Día 9 en garantía · 0% comisión",
    usageEn: "Organic + 60-day paid ads",
    usageEs: "Orgánico + anuncios por 60 días",
    briefEn:
      "Contrast messy meeting notes with Parlate's 10-second AI voice recap. Keep pacing brisk and show the live summary appearing on screen.",
    briefEs:
      "Contrasta apuntes desordenados contra el resumen con IA en 10 segundos de Parlate. Ritmo ágil mostrando el resumen aparecer en pantalla.",
    requirementsEn: [
      "Fast cut pacing (25 to 35 seconds max)",
      "Screen capture of summary generation on iOS or Mac",
      "Clear spoken CTA pointing to free 14-day trial",
    ],
    requirementsEs: [
      "Edición ágil (máximo 25 a 35 segundos)",
      "Captura real del resumen generándose en iOS o Mac",
      "CTA hablado invitando a probar 14 días gratis",
    ],
    aiPitchEn:
      "Hi Parlate! My recent audio-workflow Short hit 53% watch completion on YouTube. I have 2 crisp desk-setup hook ideas ready for this campaign.",
    aiPitchEs:
      "¡Hola Parlate! Mi último Short de productividad logró 53% de retención en YouTube. Ya tengo 2 ideas concretas de hook listas para esta campaña.",
  },
  {
    id: "deal-luma",
    brand: "Luma Glow",
    brandInitials: "LG",
    brandTone: "rose",
    thumb: "/creators/reel-skincare.jpg",
    format: "retainer",
    matchPct: 91,
    titleEn: "Mineral SPF Routine · Auto-DM Reels Pack",
    titleEs: "Rutina SPF mineral · Paquete Reels + Auto-DM",
    payHeadlineEn: "$420 / mo",
    payHeadlineEs: "$420 / mes",
    paySubEn: "+ $1.50 / 1k views · Product gifted",
    paySubEs: "+ $1.50 / 1k vistas · Producto incluido",
    paySortValue: 640,
    deadlineDays: 6,
    deadlineEn: "Deliver in 6 days",
    deadlineEs: "Entrega en 6 días",
    deliverablesEn: "8 Reels / mo",
    deliverablesEs: "8 Reels / mes",
    platforms: ["instagram", "tiktok", "facebook"],
    niches: ["Skincare", "Lifestyle"],
    payoutCycleEn: "Every 30 days · Day 9 release",
    payoutCycleEs: "Cada 30 días · Liberación Día 9",
    usageEn: "Organic + Auto-DM keyword trigger",
    usageEs: "Orgánico + activación de Auto-DM",
    briefEn:
      "Show the zero-white-cast application of Luma Glow Mineral SPF 50 under daily makeup. Include a natural comment trigger ('Comment SPF for the link').",
    briefEs:
      "Muestra la aplicación sin efecto blanco del bloqueador mineral SPF 50 debajo del maquillaje diario con llamado a comentar ('Comenta SPF para el link').",
    requirementsEn: [
      "Window daylight texture close-up (no beauty filters)",
      "Mention zero pilling under foundation",
      "Activate Onset Auto-DM flow for keyword SPF",
    ],
    requirementsEs: [
      "Toma de textura con luz natural de ventana (sin filtros)",
      "Mencionar que no hace rollitos bajo la base",
      "Activar flujo Auto-DM de Onset con la palabra SPF",
    ],
    aiPitchEn:
      "Hi Luma Glow! I love daylight skincare wear-tests and already run Auto-DM flows on Instagram & Facebook with 42% DM link CTR.",
    aiPitchEs:
      "¡Hola Luma Glow! Me encantan las pruebas de textura con luz natural y ya uso Auto-DM en Instagram y Facebook con 42% de clics.",
  },
  {
    id: "deal-noma",
    brand: "Noma Matcha",
    brandInitials: "NM",
    brandTone: "emerald",
    thumb: "/creators/reel-skincare.jpg",
    format: "ugc",
    matchPct: 87,
    titleEn: "Morning Ritual Aesthetic · 2 POV Cuts",
    titleEs: "Ritual matutino estético · 2 clips POV",
    payHeadlineEn: "$180 total",
    payHeadlineEs: "$180 total",
    paySubEn: "$90 / video · 2 videos",
    paySubEs: "$90 / video · 2 videos",
    paySortValue: 180,
    deadlineDays: 8,
    deadlineEn: "Deliver in 8 days",
    deadlineEs: "Entrega en 8 días",
    deliverablesEn: "2 videos",
    deliverablesEs: "2 videos",
    platforms: ["tiktok", "instagram"],
    niches: ["Lifestyle", "Wellness"],
    payoutCycleEn: "Day 9 escrow release · 0% fee",
    payoutCycleEs: "Liberación Día 9 en garantía · 0% comisión",
    usageEn: "Organic + brand repost rights",
    usageEs: "Orgánico + republicación de marca",
    briefEn:
      "Capture crisp ASMR pour shots and morning energy story replacing afternoon coffee crashes with ceremonial grade matcha.",
    briefEs:
      "Graba tomas ASMR de preparación y tu rutina matutina cambiando el bajón del café por matcha ceremonial.",
    requirementsEn: [
      "Crisp ice-pour & whisk ASMR sound design",
      "Natural morning kitchen light",
      "Deliver raw + edited captions version",
    ],
    requirementsEs: [
      "Audio ASMR limpio al servir hielo y batir",
      "Luz natural de mañana en cocina",
      "Entregar versión editada con subtítulos y corte limpio",
    ],
    aiPitchEn:
      "Hey Noma Matcha! Morning routine Reels are one of my highest-saved formats. Would love to shoot 2 ASMR pour variations for you.",
    aiPitchEs:
      "¡Hola Noma Matcha! Los Reels de rutina matutina son de mis formatos más guardados. Me encantaría grabar 2 variantes ASMR para ustedes.",
  },
  {
    id: "deal-pulse",
    brand: "Pulse Audio",
    brandInitials: "PU",
    brandTone: "amber",
    thumb: "/creators/reel-fitness.jpg",
    format: "ugc",
    matchPct: 85,
    titleEn: "Run Club Sound Check · Noise-Cancel Test",
    titleEs: "Prueba en carrera · Cancelación de ruido",
    payHeadlineEn: "$260 total",
    payHeadlineEs: "$260 total",
    paySubEn: "$130 / video · 2 videos",
    paySubEs: "$130 / video · 2 videos",
    paySortValue: 260,
    deadlineDays: 6,
    deadlineEn: "Deliver in 6 days",
    deadlineEs: "Entrega en 6 días",
    deliverablesEn: "2 videos",
    deliverablesEs: "2 videos",
    platforms: ["tiktok", "youtube", "instagram"],
    niches: ["Fitness", "Apps"],
    payoutCycleEn: "Day 9 escrow release · 0% fee",
    payoutCycleEs: "Liberación Día 9 en garantía · 0% comisión",
    usageEn: "90-day whitelisting included",
    usageEs: "Incluye whitelisting 90 días",
    briefEn:
      "Outdoor running test showing sweat-proof fit and instant transparency mode toggle during city runs.",
    briefEs:
      "Prueba real corriendo al aire libre mostrando el ajuste resistente al sudor y el cambio rápido a modo transparencia.",
    requirementsEn: [
      "Outdoor city or park movement shots",
      "Demonstrate 1-tap transparency switch",
      "Clear audio comparison clip",
    ],
    requirementsEs: [
      "Tomas en movimiento en parque o ciudad",
      "Demostrar el cambio con un toque a modo transparencia",
      "Comparación clara de audio",
    ],
    aiPitchEn:
      "Hi Pulse Audio! I film outdoor run content weekly in CDMX and can deliver a real street noise-cancel test within 5 days.",
    aiPitchEs:
      "¡Hola Pulse Audio! Grabo contenido de running en exteriores cada semana y puedo entregar una prueba real de cancelación en 5 días.",
  },
];

const NICHE_FILTERS = [
  "All",
  "Apps",
  "Fitness",
  "Skincare",
  "SaaS",
  "Productivity",
  "Lifestyle",
] as const;

function useWorkspaceProfile() {
  return useSyncExternalStore(
    subscribeWorkspaceProfile,
    readWorkspaceProfile,
    () => DEFAULT_WORKSPACE_PROFILE,
  );
}

export function CreatorOpportunities() {
  const profile = useWorkspaceProfile();
  const [locale] = useLocale();
  const es = locale === "es";

  const [tab, setTab] = useState<DealTab>("explore");
  const [formatFilter, setFormatFilter] = useState<DealFormat>("all");
  const [nicheFilter, setNicheFilter] = useState<string>("All");
  const [filtersOpen, setFiltersOpen] = useState(false);
  const filtersRef = useRef<HTMLDivElement>(null);

  const [searchQuery, setSearchQuery] = useState("");
  const [sortBy, setSortBy] = useState<DealSort>("match");
  const [sortPickerOpen, setSortPickerOpen] = useState(false);
  const sortPickerRef = useRef<HTMLDivElement>(null);

  const [savedIds, setSavedIds] = useState<string[]>(["deal-luma"]);
  const [appliedIds, setAppliedIds] = useState<string[]>([]);
  const [drawerDealId, setDrawerDealId] = useState<string | null>(null);
  const [drawerClosing, setDrawerClosing] = useState(false);
  const [pitchText, setPitchText] = useState("");
  const [toastMsg, setToastMsg] = useState<string | null>(null);

  function notify(msg: string) {
    setToastMsg(msg);
    window.setTimeout(() => {
      setToastMsg((cur) => (cur === msg ? null : cur));
    }, 2400);
  }

  function closeDrawer() {
    if (!drawerDealId || drawerClosing) return;
    setDrawerClosing(true);
    window.setTimeout(() => {
      setDrawerDealId(null);
      setDrawerClosing(false);
    }, 180);
  }

  useEffect(() => {
    if (!filtersOpen && !sortPickerOpen) return;
    function onPointer(e: PointerEvent) {
      if (filtersOpen && !filtersRef.current?.contains(e.target as Node)) {
        setFiltersOpen(false);
      }
      if (
        sortPickerOpen &&
        !sortPickerRef.current?.contains(e.target as Node)
      ) {
        setSortPickerOpen(false);
      }
    }
    function onKey(e: KeyboardEvent) {
      if (e.key === "Escape") {
        setFiltersOpen(false);
        setSortPickerOpen(false);
      }
    }
    document.addEventListener("pointerdown", onPointer);
    document.addEventListener("keydown", onKey);
    return () => {
      document.removeEventListener("pointerdown", onPointer);
      document.removeEventListener("keydown", onKey);
    };
  }, [filtersOpen, sortPickerOpen]);

  useEffect(() => {
    if (!drawerDealId) return;
    function onKey(e: KeyboardEvent) {
      if (e.key === "Escape") {
        setDrawerClosing(true);
        window.setTimeout(() => {
          setDrawerDealId(null);
          setDrawerClosing(false);
        }, 180);
      }
    }
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [drawerDealId]);

  const activeProfile =
    profile.creatorProfiles.find(
      (p) => p.id === profile.activeCreatorProfileId,
    ) ?? profile.creatorProfiles[0];
  const displayHandle =
    activeProfile?.handle.replace(/^@/, "") || profile.creatorHandle;

  const visibleDeals = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    const list = BRAND_DEALS.filter((deal) => {
      if (tab === "invites" && !deal.isInvite) return false;
      if (tab === "saved" && !savedIds.includes(deal.id)) return false;
      if (tab === "applied" && !appliedIds.includes(deal.id)) return false;
      if (formatFilter === "retainer" && deal.format !== "retainer")
        return false;
      if (formatFilter === "ugc" && deal.format !== "ugc") return false;
      if (nicheFilter !== "All" && !deal.niches.includes(nicheFilter))
        return false;
      if (q) {
        const hay = `${deal.brand} ${deal.titleEn} ${deal.titleEs} ${deal.niches.join(" ")}`.toLowerCase();
        if (!hay.includes(q)) return false;
      }
      return true;
    });

    return [...list].sort((a, b) => {
      if (sortBy === "pay") return b.paySortValue - a.paySortValue;
      if (sortBy === "fast") return a.deadlineDays - b.deadlineDays;
      return b.matchPct - a.matchPct;
    });
  }, [tab, formatFilter, nicheFilter, searchQuery, sortBy, savedIds, appliedIds]);

  const drawerDeal = drawerDealId
    ? (BRAND_DEALS.find((d) => d.id === drawerDealId) ?? null)
    : null;

  function openDealDrawer(deal: BrandDeal) {
    setDrawerClosing(false);
    setDrawerDealId(deal.id);
    setPitchText("");
  }

  function toggleSaved(id: string) {
    const exists = savedIds.includes(id);
    setSavedIds((prev) =>
      exists ? prev.filter((x) => x !== id) : [...prev, id],
    );
    notify(
      exists
        ? es
          ? "Quitado de guardados"
          : "Removed from saved"
        : es
          ? "Brief guardado"
          : "Saved to your list",
    );
  }

  function submitApplication(deal: BrandDeal, e?: FormEvent) {
    if (e) e.preventDefault();
    if (appliedIds.includes(deal.id)) return;
    setAppliedIds((prev) => [...prev, deal.id]);
    setPitchText("");
    closeDrawer();
    notify(
      es
        ? `Postulación enviada a ${deal.brand} con tu Media Kit`
        : `Application sent to ${deal.brand} with your live Media Kit`,
    );
  }

  const formatLabels: Record<DealFormat, { en: string; es: string }> = {
    all: { en: "All formats", es: "Todos los formatos" },
    retainer: { en: "Canvas retainers", es: "Retainers Canvas" },
    ugc: { en: "Classic UGC", es: "UGC clásico" },
  };

  const sortLabels: Record<DealSort, { en: string; es: string }> = {
    match: { en: "Best match", es: "Mayor afinidad" },
    pay: { en: "Highest pay", es: "Mayor pago" },
    fast: { en: "Fastest delivery", es: "Entrega más rápida" },
  };

  const inviteCount = BRAND_DEALS.filter((d) => d.isInvite).length;
  const activeFilterCount =
    (formatFilter !== "all" ? 1 : 0) + (nicheFilter !== "All" ? 1 : 0);
  const hasActiveFilters =
    activeFilterCount > 0 || Boolean(searchQuery.trim());

  return (
    <div className={styles.page}>
      {/* Clean Studio Header */}
      <header className={styles.header}>
        <div className={styles.headerText}>
          <div className={styles.titleLine}>
            <h1>{es ? "Campañas de marcas" : "Brand Deals"}</h1>
            <span className={styles.escrowPill}>
              <ShieldCheck size={12} aria-hidden="true" />
              <span>
                {es ? "Garantía · 0% comisión" : "Escrow · 0% creator fee"}
              </span>
            </span>
          </div>
          <p className={styles.headerSub}>
            <span className={styles.headerHandle}>@{displayHandle}</span>
            <span className={styles.metaDot} aria-hidden="true">
              ·
            </span>
            <span>
              {es
                ? `${BRAND_DEALS.length} briefs activos para tus redes`
                : `${BRAND_DEALS.length} verified paid briefs matched to your channels`}
            </span>
          </p>
        </div>

        <div className={styles.headerActions}>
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
            onClick={() =>
              setTab((cur) => (cur === "invites" ? "explore" : "invites"))
            }
            className={styles.invitesCtaBtn}
          >
            <Sparkles size={14} className={styles.limeSpark} />
            <span>
              {es
                ? `Ver ${inviteCount} invitaciones`
                : `Review ${inviteCount} invites`}
            </span>
          </button>
        </div>
      </header>

      {/* Simplified High-Contrast Search + Scope + Filters Toolbar */}
      <section className={styles.toolbarWrap} aria-label="Filter deals">
        <div className={styles.toolbar}>
          {/* Prominent High-Contrast Search Bar */}
          <div className={styles.searchWrap}>
            <Search
              size={16}
              className={styles.searchIcon}
              aria-hidden="true"
            />
            <input
              type="search"
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              placeholder={
                es
                  ? "Buscar marca, nicho o brief..."
                  : "Search brand, niche or brief..."
              }
              className={styles.searchInput}
            />
            {searchQuery && (
              <button
                type="button"
                onClick={() => setSearchQuery("")}
                className={styles.searchClearBtn}
                aria-label={es ? "Limpiar búsqueda" : "Clear search"}
              >
                <X size={13} />
              </button>
            )}
          </div>

          {/* Reusable Animated Scope Switcher */}
          <SegmentedControl
            label={es ? "Filtrar por categoría" : "Filter deals"}
            variant="studio"
            role="tablist"
            value={tab}
            onChange={setTab}
            className={styles.scopeControl}
            options={[
              {
                value: "explore" as const,
                label: es ? "Todas" : "All",
                count: BRAND_DEALS.length,
              },
              {
                value: "invites" as const,
                label: es ? "Invitaciones" : "Invites",
                count: inviteCount,
              },
              {
                value: "saved" as const,
                label: es ? "Guardadas" : "Saved",
                count: savedIds.length,
              },
              {
                value: "applied" as const,
                label: es ? "Postulaciones" : "Applied",
                count: appliedIds.length,
              },
            ]}
          />

          {/* Elevated Tactile Filters + Sort Controls */}
          <div className={styles.actionGroup}>
            <div ref={filtersRef} className={styles.pickerWrap}>
              <button
                type="button"
                className={[
                  styles.filterActionBtn,
                  activeFilterCount > 0 ? styles.filterActionBtnActive : "",
                ]
                  .filter(Boolean)
                  .join(" ")}
                aria-haspopup="dialog"
                aria-expanded={filtersOpen}
                onClick={() => {
                  setSortPickerOpen(false);
                  setFiltersOpen((v) => !v);
                }}
              >
                <SlidersHorizontal
                  size={15}
                  className={styles.filterBtnIcon}
                  aria-hidden="true"
                />
                <span>{es ? "Filtros" : "Filters"}</span>
                {activeFilterCount > 0 && (
                  <span className={styles.filterCountBadge}>
                    {activeFilterCount}
                  </span>
                )}
                <ChevronDown
                  size={14}
                  className={styles.pickerChevron}
                  aria-hidden="true"
                />
              </button>

              <div
                role="dialog"
                aria-label={es ? "Filtros de campañas" : "Deal filters"}
                className={styles.filterPopover}
                hidden={!filtersOpen}
                inert={!filtersOpen}
              >
                <div className={styles.popoverHead}>
                  <strong>{es ? "Filtrar campañas" : "Filter deals"}</strong>
                  {activeFilterCount > 0 && (
                    <button
                      type="button"
                      onClick={() => {
                        setFormatFilter("all");
                        setNicheFilter("All");
                      }}
                      className={styles.clearLinkBtn}
                    >
                      {es ? "Restablecer" : "Reset"}
                    </button>
                  )}
                </div>

                <div className={styles.popoverSection}>
                  <span className={styles.popoverLabel}>
                    {es ? "Formato" : "Format"}
                  </span>
                  <div className={styles.popoverChips}>
                    {(["all", "retainer", "ugc"] as const).map((fmt) => {
                      const active = formatFilter === fmt;
                      return (
                        <button
                          key={fmt}
                          type="button"
                          onClick={() => setFormatFilter(fmt)}
                          className={[
                            styles.popChip,
                            active ? styles.popChipActive : "",
                          ]
                            .filter(Boolean)
                            .join(" ")}
                        >
                          {es ? formatLabels[fmt].es : formatLabels[fmt].en}
                        </button>
                      );
                    })}
                  </div>
                </div>

                <div className={styles.popoverSection}>
                  <span className={styles.popoverLabel}>
                    {es ? "Nicho" : "Niche"}
                  </span>
                  <div className={styles.popoverChips}>
                    {NICHE_FILTERS.map((niche) => {
                      const active = nicheFilter === niche;
                      return (
                        <button
                          key={niche}
                          type="button"
                          onClick={() => setNicheFilter(niche)}
                          className={[
                            styles.popChip,
                            active ? styles.popChipActive : "",
                          ]
                            .filter(Boolean)
                            .join(" ")}
                        >
                          {niche === "All" ? (es ? "Todos" : "All") : niche}
                        </button>
                      );
                    })}
                  </div>
                </div>
              </div>
            </div>

            <div ref={sortPickerRef} className={styles.pickerWrap}>
              <button
                type="button"
                className={[
                  styles.filterActionBtn,
                  sortBy !== "match" ? styles.filterActionBtnActive : "",
                ]
                  .filter(Boolean)
                  .join(" ")}
                aria-haspopup="listbox"
                aria-expanded={sortPickerOpen}
                onClick={() => {
                  setFiltersOpen(false);
                  setSortPickerOpen((v) => !v);
                }}
              >
                <ArrowUpDown
                  size={14}
                  className={styles.filterBtnIcon}
                  aria-hidden="true"
                />
                <span>
                  {es ? sortLabels[sortBy].es : sortLabels[sortBy].en}
                </span>
                <ChevronDown
                  size={14}
                  className={styles.pickerChevron}
                  aria-hidden="true"
                />
              </button>

              <div
                role="listbox"
                aria-label={es ? "Ordenar por" : "Sort by"}
                className={styles.pickerMenu}
                hidden={!sortPickerOpen}
                inert={!sortPickerOpen}
              >
                {(["match", "pay", "fast"] as const).map((s) => {
                  const active = sortBy === s;
                  return (
                    <button
                      key={s}
                      type="button"
                      role="option"
                      aria-selected={active}
                      onClick={() => {
                        setSortBy(s);
                        setSortPickerOpen(false);
                      }}
                      className={[
                        styles.pickerOption,
                        active ? styles.pickerOptionActive : "",
                      ]
                        .filter(Boolean)
                        .join(" ")}
                    >
                      <span>{es ? sortLabels[s].es : sortLabels[s].en}</span>
                      {active && <Check size={14} strokeWidth={2.8} />}
                    </button>
                  );
                })}
              </div>
            </div>
          </div>
        </div>

        {/* Active Filter Chips (Only Shown When Filtering) */}
        {hasActiveFilters && (
          <div className={styles.activeStrip}>
            <span className={styles.resultsCount}>
              {visibleDeals.length}{" "}
              {visibleDeals.length === 1
                ? es
                  ? "resultado"
                  : "result"
                : es
                  ? "resultados"
                  : "results"}
            </span>
            {formatFilter !== "all" && (
              <button
                type="button"
                onClick={() => setFormatFilter("all")}
                className={styles.activeChip}
              >
                <span>
                  {es
                    ? formatLabels[formatFilter].es
                    : formatLabels[formatFilter].en}
                </span>
                <X size={12} />
              </button>
            )}
            {nicheFilter !== "All" && (
              <button
                type="button"
                onClick={() => setNicheFilter("All")}
                className={styles.activeChip}
              >
                <span>{nicheFilter}</span>
                <X size={12} />
              </button>
            )}
            {searchQuery.trim() && (
              <button
                type="button"
                onClick={() => setSearchQuery("")}
                className={styles.activeChip}
              >
                <span>&ldquo;{searchQuery.trim()}&rdquo;</span>
                <X size={12} />
              </button>
            )}
            <button
              type="button"
              onClick={() => {
                setFormatFilter("all");
                setNicheFilter("All");
                setSearchQuery("");
              }}
              className={styles.clearLinkBtn}
            >
              {es ? "Limpiar todo" : "Clear all"}
            </button>
          </div>
        )}
      </section>

      {/* 2-Column SideShift × Onset Brand Deals Grid */}
      {visibleDeals.length === 0 ? (
        <section className={styles.emptyCard}>
          <Briefcase size={24} className={styles.emptyIcon} />
          <h3>
            {tab === "applied"
              ? es
                ? "Aún no te postulas a una campaña"
                : "No applications submitted yet"
              : es
                ? "No hay campañas con este filtro"
                : "No brand deals match this filter"}
          </h3>
          <p>
            {tab === "applied"
              ? es
                ? "Explora los briefs abiertos y envía tu Media Kit en 1 clic."
                : "Browse open briefs and apply with your verified Media Kit in 1 click."
              : es
                ? "Prueba quitando un filtro o cambiando el formato."
                : "Try clearing a niche filter or switching the format."}
          </p>
          <button
            type="button"
            onClick={() => {
              setTab("explore");
              setFormatFilter("all");
              setNicheFilter("All");
              setSearchQuery("");
            }}
            className={styles.primaryBtn}
          >
            {es ? "Ver todas las campañas" : "Browse all deals"}
          </button>
        </section>
      ) : (
        <section
          className={styles.dealsGrid}
          aria-label="Open brand deals"
        >
          {visibleDeals.map((deal) => {
            const isSaved = savedIds.includes(deal.id);
            const isApplied = appliedIds.includes(deal.id);
            return (
              <article
                key={deal.id}
                className={[
                  styles.dealCard,
                  isApplied ? styles.dealCardApplied : "",
                ]
                  .filter(Boolean)
                  .join(" ")}
              >
                {/* Card Top: Brand Avatar + Format/Invite Pill + Save Bookmark */}
                <div className={styles.dealHead}>
                  <div className={styles.brandLead}>
                    <span
                      className={[
                        styles.brandAvatar,
                        styles[`tone_${deal.brandTone}`],
                      ].join(" ")}
                    >
                      {deal.brandInitials}
                    </span>
                    <div className={styles.brandCopy}>
                      <div className={styles.brandTitleRow}>
                        <strong>{deal.brand}</strong>
                        <span className={styles.formatPill}>
                          {deal.format === "retainer"
                            ? "Canvas Retainer"
                            : "Classic UGC"}
                        </span>
                      </div>
                      <span className={styles.matchText}>
                        {deal.matchPct}% {es ? "afinidad con tu perfil" : "match"}
                      </span>
                    </div>
                  </div>

                  <div className={styles.dealHeadRight}>
                    {deal.isInvite && (
                      <span className={styles.inviteBadge}>
                        <Sparkles size={10} />
                        <span>{es ? "Invitación" : "Invite"}</span>
                      </span>
                    )}
                    <button
                      type="button"
                      onClick={() => toggleSaved(deal.id)}
                      className={[
                        styles.bookmarkBtn,
                        isSaved ? styles.bookmarkBtnOn : "",
                      ]
                        .filter(Boolean)
                        .join(" ")}
                      aria-label={es ? "Guardar brief" : "Save brief"}
                    >
                      <Bookmark
                        size={14}
                        fill={isSaved ? "currentColor" : "none"}
                      />
                    </button>
                  </div>
                </div>

                {/* Deal Headline + Crisp Brief Excerpt */}
                <div
                  role="button"
                  tabIndex={0}
                  onClick={() => openDealDrawer(deal)}
                  onKeyDown={(e) => {
                    if (e.key === "Enter" || e.key === " ") {
                      e.preventDefault();
                      openDealDrawer(deal);
                    }
                  }}
                  className={styles.dealClickableBody}
                >
                  <h2 className={styles.dealTitle}>
                    {es ? deal.titleEs : deal.titleEn}
                  </h2>
                  <p className={styles.dealExcerpt}>
                    {es ? deal.briefEs : deal.briefEn}
                  </p>
                </div>

                {/* SideShift-Inspired Structured Pay & Specs Strip */}
                <div className={styles.payStrip}>
                  <div className={styles.payLeft}>
                    <strong className={styles.payHeadline}>
                      {es ? deal.payHeadlineEs : deal.payHeadlineEn}
                    </strong>
                    <span className={styles.paySub}>
                      {es ? deal.paySubEs : deal.paySubEn}
                    </span>
                  </div>

                  <div className={styles.specChips}>
                    <span className={styles.specItem}>
                      <Film size={12} />
                      <span>
                        {es ? deal.deliverablesEs : deal.deliverablesEn}
                      </span>
                    </span>
                    <span className={styles.specItem}>
                      <Clock3 size={12} />
                      <span>{es ? deal.deadlineEs : deal.deadlineEn}</span>
                    </span>
                  </div>
                </div>

                {/* Card Footer: Platforms + Niches + Actions */}
                <div className={styles.dealFoot}>
                  <div className={styles.footLeft}>
                    <div className={styles.platformRow}>
                      {deal.platforms.map((p) => (
                        <PlatformMark key={p} platform={p} size={15} />
                      ))}
                    </div>
                    <span className={styles.metaDot}>·</span>
                    <div className={styles.nicheMiniRow}>
                      {deal.niches.map((n) => (
                        <span key={n} className={styles.nicheMini}>
                          {n}
                        </span>
                      ))}
                    </div>
                  </div>

                  <div className={styles.footBtns}>
                    <button
                      type="button"
                      onClick={() => openDealDrawer(deal)}
                      className={styles.inspectBtn}
                    >
                      {es ? "Ver brief" : "View brief"}
                    </button>

                    {isApplied ? (
                      <span className={styles.appliedPill}>
                        <Check size={13} strokeWidth={2.6} />
                        <span>{es ? "Postulado" : "Applied"}</span>
                      </span>
                    ) : (
                      <button
                        type="button"
                        onClick={() => openDealDrawer(deal)}
                        className={styles.applyBtn}
                      >
                        <span>{es ? "Postularme" : "Apply"}</span>
                        <ArrowRight size={13} className={styles.limeArrow} />
                      </button>
                    )}
                  </div>
                </div>
              </article>
            );
          })}
        </section>
      )}

      {/* Smooth Toast Feedback */}
      {toastMsg && (
        <div className={styles.toast} role="status" aria-live="polite">
          <CheckCircle2 size={15} className={styles.toastIcon} />
          <span>{toastMsg}</span>
        </div>
      )}

      {/* ============================================================
          SLIDE-OVER CAMPAIGN BRIEF & 1-CLICK APPLICATION DRAWER
         ============================================================ */}
      {drawerDeal && (
        <div
          className={[
            styles.drawerBackdrop,
            drawerClosing ? styles.backdropOut : "",
          ]
            .filter(Boolean)
            .join(" ")}
          role="dialog"
          aria-modal="true"
          aria-labelledby="brief-drawer-title"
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
              <div className={styles.drawerHeadBrand}>
                <span
                  className={[
                    styles.brandAvatarSmall,
                    styles[`tone_${drawerDeal.brandTone}`],
                  ].join(" ")}
                >
                  {drawerDeal.brandInitials}
                </span>
                <div>
                  <span className={styles.drawerOverline}>
                    {drawerDeal.brand} ·{" "}
                    {drawerDeal.format === "retainer"
                      ? "Canvas Retainer"
                      : "Classic UGC"}
                  </span>
                  <h2 id="brief-drawer-title" className={styles.drawerTitle}>
                    {es ? drawerDeal.titleEs : drawerDeal.titleEn}
                  </h2>
                </div>
              </div>
              <CloseButton
                onClick={closeDrawer}
                label={es ? "Cerrar brief" : "Close brief"}
              />
            </div>

            <div className={styles.drawerBody}>
              {/* Visual Preview + SideShift Payment Summary */}
              <div className={styles.drawerSummaryCard}>
                <Image
                  src={drawerDeal.thumb}
                  alt={drawerDeal.brand}
                  width={68}
                  height={88}
                  className={styles.drawerThumb}
                />
                <div className={styles.drawerPayMeta}>
                  <span className={styles.drawerOverline}>
                    {es ? "Compensación garantizada" : "Protected payout"}
                  </span>
                  <strong className={styles.drawerPayBig}>
                    {es ? drawerDeal.payHeadlineEs : drawerDeal.payHeadlineEn}
                  </strong>
                  <span className={styles.drawerPaySub}>
                    {es ? drawerDeal.paySubEs : drawerDeal.paySubEn}
                  </span>
                  <div className={styles.drawerPillsRow}>
                    <span className={styles.escrowTag}>
                      <ShieldCheck size={12} />
                      <span>
                        {es
                          ? drawerDeal.payoutCycleEs
                          : drawerDeal.payoutCycleEn}
                      </span>
                    </span>
                  </div>
                </div>
              </div>

              {/* Structured Specs Grid (SideShift Review Pattern) */}
              <div className={styles.specsGrid}>
                <div className={styles.specBox}>
                  <span>{es ? "Entregables" : "Deliverables"}</span>
                  <strong>
                    {es ? drawerDeal.deliverablesEs : drawerDeal.deliverablesEn}
                  </strong>
                </div>
                <div className={styles.specBox}>
                  <span>{es ? "Plazo" : "Timeline"}</span>
                  <strong>
                    {es ? drawerDeal.deadlineEs : drawerDeal.deadlineEn}
                  </strong>
                </div>
                <div className={styles.specBox}>
                  <span>{es ? "Uso" : "Usage rights"}</span>
                  <strong>{es ? drawerDeal.usageEs : drawerDeal.usageEn}</strong>
                </div>
                <div className={styles.specBox}>
                  <span>{es ? "Redes" : "Platforms"}</span>
                  <div className={styles.specPlatforms}>
                    {drawerDeal.platforms.map((p) => (
                      <PlatformMark key={p} platform={p} size={15} />
                    ))}
                  </div>
                </div>
              </div>

              {/* Brief Overview */}
              <div className={styles.drawerSection}>
                <span className={styles.drawerOverline}>
                  {es ? "Resumen del brief" : "Creative brief"}
                </span>
                <p className={styles.drawerParagraph}>
                  {es ? drawerDeal.briefEs : drawerDeal.briefEn}
                </p>
              </div>

              {/* Requirements Checklist */}
              <div className={styles.drawerSection}>
                <span className={styles.drawerOverline}>
                  {es ? "Requisitos clave" : "Requirements"}
                </span>
                <ul className={styles.reqList}>
                  {(es
                    ? drawerDeal.requirementsEs
                    : drawerDeal.requirementsEn
                  ).map((req) => (
                    <li key={req}>
                      <Check size={13} strokeWidth={2.6} />
                      <span>{req}</span>
                    </li>
                  ))}
                </ul>
              </div>
            </div>

            {/* Pinned Application Footer */}
            <form
              onSubmit={(e) => submitApplication(drawerDeal, e)}
              className={styles.drawerFoot}
            >
              {appliedIds.includes(drawerDeal.id) ? (
                <div className={styles.appliedBanner}>
                  <CheckCircle2 size={18} />
                  <div>
                    <strong>
                      {es
                        ? "Postulación enviada con éxito"
                        : "Application submitted"}
                    </strong>
                    <span>
                      {es
                        ? `${drawerDeal.brand} revisará tu Media Kit en las próximas 24 h.`
                        : `${drawerDeal.brand} will review your live Media Kit within 24 hours.`}
                    </span>
                  </div>
                </div>
              ) : (
                <>
                  <div className={styles.pitchHead}>
                    <span className={styles.drawerOverline}>
                      {es
                        ? "Nota breve (opcional) · Media Kit adjunto"
                        : "Short pitch (optional) · Live Media Kit attached"}
                    </span>
                    <button
                      type="button"
                      onClick={() =>
                        setPitchText(
                          es ? drawerDeal.aiPitchEs : drawerDeal.aiPitchEn,
                        )
                      }
                      className={styles.aiPitchBtn}
                    >
                      <Sparkles size={11} />
                      <span>{es ? "Redactar con IA" : "Draft with AI"}</span>
                    </button>
                  </div>

                  <textarea
                    rows={2}
                    value={pitchText}
                    onChange={(e) => setPitchText(e.target.value)}
                    placeholder={
                      es
                        ? `Cuéntale a ${drawerDeal.brand} tu ángulo o idea de hook...`
                        : `Share a quick hook idea for ${drawerDeal.brand}...`
                    }
                    className={styles.pitchTextarea}
                  />

                  <button type="submit" className={styles.drawerSubmitBtn}>
                    <span>
                      {es
                        ? `Enviar postulación a ${drawerDeal.brand}`
                        : `Submit application to ${drawerDeal.brand}`}
                    </span>
                    <ArrowRight size={15} className={styles.limeArrow} />
                  </button>
                </>
              )}
            </form>
          </aside>
        </div>
      )}
    </div>
  );
}
