"use client";

import { useState, useSyncExternalStore, type FormEvent } from "react";
import Image from "next/image";
import Link from "next/link";
import { AnimatePresence, motion } from "motion/react";
import {
  ArrowUpRight,
  Check,
  Copy,
  Eye,
  Film,
  MapPin,
  Pin,
  Sparkles,
  Tag,
  UserRound,
} from "lucide-react";
import { toast } from "sonner";
import { useLocale } from "@/lib/i18n";
import {
  DEFAULT_WORKSPACE_PROFILE,
  readWorkspaceProfile,
  saveWorkspaceProfile,
  subscribeWorkspaceProfile,
  type CreatorSocialId,
} from "@/lib/workspace-preview";
import { AnimatedNumber, ComboboxSelect, SegmentedControl } from "@/components/ui";
import { PlatformMark } from "@/components/ui/PlatformIcons";
import styles from "./CreatorMediaKit.module.css";

type KitTab = "profile" | "rates" | "clips";
type KitCurrency = "USD" | "MXN" | "EUR";

interface PackageRate {
  id: string;
  nameEn: string;
  nameEs: string;
  descEn: string;
  descEs: string;
  priceUsd: number;
  unitEn: string;
  unitEs: string;
}

interface PortfolioClip {
  id: string;
  brand: string;
  titleEn: string;
  titleEs: string;
  platform: CreatorSocialId;
  views: string;
  watchPct: string;
  thumb: string;
}

const CURRENCY_FX: Record<KitCurrency, { mult: number; symbol: string }> = {
  USD: { mult: 1, symbol: "$" },
  MXN: { mult: 18, symbol: "$" },
  EUR: { mult: 0.92, symbol: "€" },
};

const LOCATION_OPTIONS = [
  { value: "Mexico City, MX", label: "Mexico City, Mexico" },
  { value: "Monterrey, MX", label: "Monterrey, Mexico" },
  { value: "Guadalajara, MX", label: "Guadalajara, Mexico" },
  { value: "Bogotá, CO", label: "Bogotá, Colombia" },
  { value: "Medellín, CO", label: "Medellín, Colombia" },
  { value: "Madrid, ES", label: "Madrid, Spain" },
  { value: "Barcelona, ES", label: "Barcelona, Spain" },
  { value: "Austin, TX · US", label: "Austin, United States" },
  { value: "Miami, FL · US", label: "Miami, United States" },
  { value: "Los Angeles, CA · US", label: "Los Angeles, United States" },
  { value: "Buenos Aires, AR", label: "Buenos Aires, Argentina" },
] as const;

const NICHE_OPTIONS = [
  "Apps",
  "Beauty & Skincare",
  "Health & Fitness",
  "SaaS",
  "Productivity",
  "Lifestyle",
  "Wellness",
] as const;

const CONNECTED_CHANNELS: readonly {
  id: CreatorSocialId;
  name: string;
  views30d: string;
  eng: string;
}[] = [
  { id: "tiktok", name: "TikTok", views30d: "82.4K", eng: "7.2%" },
  { id: "instagram", name: "Instagram", views30d: "54.1K", eng: "6.4%" },
  { id: "youtube", name: "YouTube", views30d: "31.2K", eng: "5.5%" },
  { id: "facebook", name: "Facebook", views30d: "16.5K", eng: "4.8%" },
];

const INITIAL_PACKAGES: PackageRate[] = [
  {
    id: "pkg-single",
    nameEn: "1 UGC Video (9:16)",
    nameEs: "1 Video UGC (9:16)",
    descEn: "Raw + edited cut with captions & 3s hook",
    descEs: "Corte editado con subtítulos y hook de 3 s",
    priceUsd: 110,
    unitEn: "/ video",
    unitEs: "/ video",
  },
  {
    id: "pkg-hooks",
    nameEn: "3-Hook Ad Bundle",
    nameEs: "Pack 3 Variantes de Hook",
    descEn: "1 core body + 3 distinct opening hooks for paid tests",
    descEs: "1 cuerpo base + 3 aperturas distintas para pauta",
    priceUsd: 260,
    unitEn: "/ pack",
    unitEs: "/ pack",
  },
  {
    id: "pkg-canvas",
    nameEn: "Monthly Canvas Retainer",
    nameEs: "Retainer Mensual Canvas",
    descEn: "30 organic short-form posts + verified view bonus",
    descEs: "30 clips orgánicos al mes + bono por vistas",
    priceUsd: 500,
    unitEn: "/ mo",
    unitEs: "/ mes",
  },
];

const SHOWCASE_CLIPS: readonly PortfolioClip[] = [
  {
    id: "clip-fit",
    brand: "Kora Fit",
    titleEn: "5-min post-run mobility",
    titleEs: "Movilidad post-carrera 5 min",
    platform: "tiktok",
    views: "38.4K",
    watchPct: "51%",
    thumb: "/creators/reel-fitness.jpg",
  },
  {
    id: "clip-orbit",
    brand: "Orbit Notes",
    titleEn: "Voice lecture to flashcards",
    titleEs: "Clase por voz a tarjetas",
    platform: "instagram",
    views: "29.1K",
    watchPct: "47%",
    thumb: "/demo/orbit-v2.jpg",
  },
  {
    id: "clip-luma",
    brand: "Luma Glow",
    titleEn: "Daylight mineral SPF test",
    titleEs: "Prueba SPF mineral con luz natural",
    platform: "instagram",
    views: "24.8K",
    watchPct: "44%",
    thumb: "/creators/reel-skincare.jpg",
  },
  {
    id: "clip-parlate",
    brand: "Parlate",
    titleEn: "10-sec AI meeting recap",
    titleEs: "Resumen IA de reunión en 10 s",
    platform: "youtube",
    views: "21.6K",
    watchPct: "53%",
    thumb: "/creators/reel-productivity.jpg",
  },
];

const AI_BIOS = {
  en: [
    "Bilingual UGC & Canvas creator turning apps, wellness, and skincare routines into high-retention vertical videos (48% avg watch time).",
    "Performance-driven creator specializing in natural daylight demos, 3-second problem hooks, and verified cross-platform growth.",
  ],
  es: [
    "Creadora UGC y Canvas bilingüe enfocada en apps, bienestar y skincare con 48% de retención promedio en video vertical.",
    "Especialista en demos con luz natural, hooks de 3 segundos y campañas orgánicas verificadas en TikTok, Reels y Shorts.",
  ],
} as const;

function useWorkspaceProfile() {
  return useSyncExternalStore(
    subscribeWorkspaceProfile,
    readWorkspaceProfile,
    () => DEFAULT_WORKSPACE_PROFILE,
  );
}

export function CreatorMediaKit() {
  const profile = useWorkspaceProfile();
  const [locale] = useLocale();
  const es = locale === "es";

  const [tab, setTab] = useState<KitTab>("profile");
  const [name, setName] = useState(profile.creatorName);
  const [handle, setHandle] = useState(profile.creatorHandle);
  const [location, setLocation] = useState(profile.creatorLocation);
  const [bio, setBio] = useState<string>(
    es ? AI_BIOS.es[0] : AI_BIOS.en[0],
  );
  const [bioIdx, setBioIdx] = useState(1);
  const [niches, setNiches] = useState<string[]>(profile.creatorNiches);
  const [visibleChannels, setVisibleChannels] = useState<CreatorSocialId[]>([
    "tiktok",
    "instagram",
    "youtube",
    "facebook",
  ]);
  const [showRates, setShowRates] = useState(true);
  const [currency, setCurrency] = useState<KitCurrency>("USD");
  const [packages, setPackages] = useState<PackageRate[]>(INITIAL_PACKAGES);
  const [rateDrafts, setRateDrafts] = useState<Record<string, string>>({});
  const [pinnedIds, setPinnedIds] = useState<string[]>([
    "clip-fit",
    "clip-orbit",
    "clip-luma",
  ]);

  const cleanHandle =
    handle
      .trim()
      .toLowerCase()
      .replace(/^@/, "")
      .replace(/[^a-z0-9_-]/g, "") || "daniela-ugc";

  const publicUrl = `onset.app/${cleanHandle}`;
  const fx = CURRENCY_FX[currency];

  function toggleNiche(n: string) {
    setNiches((prev) => {
      if (prev.includes(n)) {
        return prev.length > 1 ? prev.filter((x) => x !== n) : prev;
      }
      if (prev.length >= 4) {
        toast.info(
          es ? "Máximo 4 nichos visibles en tu Media Kit" : "Up to 4 niches on your Media Kit",
        );
        return prev;
      }
      return [...prev, n];
    });
  }

  function toggleChannel(id: CreatorSocialId) {
    setVisibleChannels((prev) =>
      prev.includes(id)
        ? prev.length > 1
          ? prev.filter((c) => c !== id)
          : prev
        : [...prev, id],
    );
  }

  function togglePinClip(id: string) {
    setPinnedIds((prev) => {
      if (prev.includes(id)) {
        return prev.length > 1 ? prev.filter((x) => x !== id) : prev;
      }
      if (prev.length >= 3) {
        return [...prev.slice(1), id];
      }
      return [...prev, id];
    });
  }

  function handleCurrencyChange(next: KitCurrency) {
    setCurrency(next);
    setRateDrafts({});
  }

  function updatePackagePrice(id: string, rawVal: string) {
    setRateDrafts((prev) => ({ ...prev, [id]: rawVal }));
    const parsed = Number(rawVal);
    if (!Number.isFinite(parsed) || parsed < 0) return;
    const clamped = Math.min(999999, parsed);
    const exactUsd = clamped / fx.mult;
    setPackages((prev) =>
      prev.map((p) => (p.id === id ? { ...p, priceUsd: exactUsd } : p)),
    );
  }

  function formatAutoConversions(usd: number): string {
    const others = (["USD", "MXN", "EUR"] as const).filter(
      (c) => c !== currency,
    );
    return others
      .map((c) => {
        const val = Math.round(usd * CURRENCY_FX[c].mult);
        return `${CURRENCY_FX[c].symbol}${val.toLocaleString("en-US")} ${c}`;
      })
      .join(" · ");
  }

  function polishBioWithAi() {
    const bank = es ? AI_BIOS.es : AI_BIOS.en;
    setBio(bank[bioIdx % bank.length]);
    setBioIdx((i) => i + 1);
    toast.success(
      es ? "Bio optimizada para marcas con IA" : "Pitch bio polished with AI",
    );
  }

  function handleCopyLink() {
    if (typeof navigator !== "undefined" && navigator.clipboard) {
      navigator.clipboard.writeText(`https://${publicUrl}`).catch(() => {});
    }
    toast.success(
      es ? `Enlace copiado: ${publicUrl}` : `Copied link: ${publicUrl}`,
    );
  }

  function handleSave(e?: FormEvent) {
    if (e) e.preventDefault();
    saveWorkspaceProfile({
      creatorName: name.trim() || profile.creatorName,
      creatorHandle: cleanHandle,
      creatorLocation: location.trim() || profile.creatorLocation,
      creatorNiches: niches.slice(0, 3),
    });
    toast.success(
      es
        ? "Media Kit actualizado · Ya visible para marcas"
        : "Media Kit saved · Live for brands",
    );
  }

  const pinnedClips = SHOWCASE_CLIPS.filter((c) => pinnedIds.includes(c.id));

  return (
    <div className={styles.page}>
      {/* Clean Studio Header */}
      <header className={styles.header}>
        <div className={styles.headerText}>
          <div className={styles.titleLine}>
            <h1>Media Kit</h1>
            <span className={styles.livePill}>
              <span className={styles.liveDot} aria-hidden="true" />
              <span>
                {es
                  ? "Métricas en vivo · Auto-actualizado"
                  : "Auto-synced · Live stats"}
              </span>
            </span>
          </div>
          <p className={styles.headerSub}>
            <span className={styles.headerUrl}>{publicUrl}</span>
            <span className={styles.metaDot} aria-hidden="true">
              ·
            </span>
            <span>
              {es
                ? "Tu portafolio público que se adjunta automáticamente al postularte"
                : "Your shareable brand pitch page attached automatically when you apply"}
            </span>
          </p>
        </div>

        <div className={styles.headerActions}>
          <button
            type="button"
            onClick={handleCopyLink}
            className={styles.ghostBtn}
          >
            <Copy size={14} />
            <span>{es ? "Copiar enlace" : "Copy link"}</span>
          </button>

          <Link
            href="/creator/daniela-ugc"
            target="_blank"
            className={styles.ghostBtn}
          >
            <span>{es ? "Ver público" : "Open public"}</span>
            <ArrowUpRight size={15} />
          </Link>

          <button
            type="button"
            onClick={() => handleSave()}
            className={styles.primaryBtn}
          >
            <Check size={15} strokeWidth={2.6} className={styles.limeAccent} />
            <span>{es ? "Guardar cambios" : "Save changes"}</span>
          </button>
        </div>
      </header>

      {/* 2-Column Studio Editor + Live Brand-View Preview */}
      <div className={styles.studioGrid}>
        {/* LEFT: Interactive Customizer Card */}
        <section className={styles.editorCard} aria-label="Media Kit editor">
          <div className={styles.editorHead}>
            <SegmentedControl
              label={es ? "Secciones de Media Kit" : "Media Kit sections"}
              variant="studio"
              size="sm"
              role="tablist"
              value={tab}
              onChange={setTab}
              options={[
                {
                  value: "profile" as const,
                  label: es ? "Perfil" : "Profile",
                  icon: <UserRound size={14} />,
                },
                {
                  value: "rates" as const,
                  label: es ? "Tarifas" : "Rates",
                  icon: <Tag size={14} />,
                },
                {
                  value: "clips" as const,
                  label: es ? "Clips destacados" : "Featured clips",
                  icon: <Film size={14} />,
                  count: pinnedIds.length,
                },
              ]}
            />
          </div>

          <form onSubmit={handleSave} className={styles.editorBody}>
            {tab === "profile" && (
              <>
                <div className={styles.fieldRow}>
                  <div className={styles.field}>
                    <label htmlFor="mk-name" className={styles.fieldLabel}>
                      {es ? "Nombre público" : "Display name"}
                    </label>
                    <input
                      id="mk-name"
                      type="text"
                      value={name}
                      onChange={(e) => setName(e.target.value)}
                      className={styles.input}
                    />
                  </div>

                  <div className={styles.field}>
                    <div className={styles.labelRow}>
                      <label htmlFor="mk-handle" className={styles.fieldLabel}>
                        {es ? "Usuario único" : "Public handle"}
                      </label>
                      <span className={styles.availPill}>
                        <Check size={10} strokeWidth={3} />
                        <span>{es ? "Disponible" : "Available"}</span>
                      </span>
                    </div>
                    <div className={styles.handleInputWrap}>
                      <span className={styles.handlePrefix}>onset.app/</span>
                      <input
                        id="mk-handle"
                        type="text"
                        value={handle}
                        onChange={(e) => setHandle(e.target.value)}
                        className={styles.handleInput}
                      />
                    </div>
                  </div>
                </div>

                <div className={styles.field}>
                  <label className={styles.fieldLabel}>
                    {es ? "Ubicación" : "Location"}
                  </label>
                  <ComboboxSelect
                    id="mk-location"
                    ariaLabel={es ? "Ubicación" : "Location"}
                    value={location}
                    onChange={setLocation}
                    options={[...LOCATION_OPTIONS]}
                    placeholder={es ? "Selecciona ciudad y país" : "Choose city & country"}
                    searchPlaceholder={es ? "Buscar ciudad o país..." : "Search city or country..."}
                  />
                </div>

                <div className={styles.field}>
                  <div className={styles.labelRow}>
                    <label htmlFor="mk-bio" className={styles.fieldLabel}>
                      {es ? "Bio para marcas" : "Short pitch for brands"}
                    </label>
                    <button
                      type="button"
                      onClick={polishBioWithAi}
                      className={styles.aiBtn}
                    >
                      <Sparkles size={11} />
                      <span>{es ? "Pulir con IA" : "Polish with AI"}</span>
                    </button>
                  </div>
                  <textarea
                    id="mk-bio"
                    rows={3}
                    value={bio}
                    onChange={(e) => setBio(e.target.value)}
                    className={styles.textarea}
                  />
                </div>

                <div className={styles.field}>
                  <div className={styles.labelRow}>
                    <span className={styles.fieldLabel}>
                      {es ? "Nichos (hasta 4)" : "Niches (up to 4)"}
                    </span>
                    <span className={styles.helperCount}>
                      {niches.length}/4
                    </span>
                  </div>
                  <div className={styles.nicheGrid}>
                    {NICHE_OPTIONS.map((n) => {
                      const on = niches.includes(n);
                      return (
                        <button
                          key={n}
                          type="button"
                          onClick={() => toggleNiche(n)}
                          className={[
                            styles.nichePill,
                            on ? styles.nichePillActive : "",
                          ]
                            .filter(Boolean)
                            .join(" ")}
                        >
                          {on && <Check size={12} strokeWidth={2.8} />}
                          <span>{n}</span>
                        </button>
                      );
                    })}
                  </div>
                </div>

                <div className={styles.field}>
                  <span className={styles.fieldLabel}>
                    {es
                      ? "Redes visibles en tu Media Kit"
                      : "Connected networks shown to brands"}
                  </span>
                  <div className={styles.channelGrid}>
                    {CONNECTED_CHANNELS.map((ch) => {
                      const on = visibleChannels.includes(ch.id);
                      return (
                        <button
                          key={ch.id}
                          type="button"
                          onClick={() => toggleChannel(ch.id)}
                          className={[
                            styles.channelToggleCard,
                            on ? styles.channelToggleOn : "",
                          ]
                            .filter(Boolean)
                            .join(" ")}
                        >
                          <div className={styles.channelToggleLead}>
                            <PlatformMark platform={ch.id} size={18} />
                            <div>
                              <strong>{ch.name}</strong>
                              <span>
                                {ch.views30d} · {ch.eng}
                              </span>
                            </div>
                          </div>
                          <span
                            className={[
                              styles.toggleSwitch,
                              on ? styles.toggleSwitchOn : "",
                            ]
                              .filter(Boolean)
                              .join(" ")}
                            aria-hidden="true"
                          />
                        </button>
                      );
                    })}
                  </div>
                </div>
              </>
            )}

            {tab === "rates" && (
              <>
                <div className={styles.ratesTopBar}>
                  <button
                    type="button"
                    onClick={() => setShowRates((v) => !v)}
                    className={styles.showRatesToggle}
                  >
                    <span
                      className={[
                        styles.toggleSwitch,
                        showRates ? styles.toggleSwitchOn : "",
                      ]
                        .filter(Boolean)
                        .join(" ")}
                      aria-hidden="true"
                    />
                    <div>
                      <strong>
                        {es
                          ? "Mostrar tarifas base en mi Media Kit"
                          : "Show starting rates on public page"}
                      </strong>
                      <span>
                        {es
                          ? "Ayuda a que las marcas te envíen invitaciones directas con presupuesto listo."
                          : "Helps brands send direct invites that match your budget right away."}
                      </span>
                    </div>
                  </button>

                  <SegmentedControl
                    label={es ? "Moneda" : "Currency"}
                    variant="studio"
                    size="sm"
                    value={currency}
                    onChange={handleCurrencyChange}
                    options={[
                      { value: "USD" as const, label: "USD" },
                      { value: "MXN" as const, label: "MXN" },
                      { value: "EUR" as const, label: "EUR" },
                    ]}
                  />
                </div>

                <div className={styles.packagesList}>
                  {packages.map((pkg) => {
                    const displayValue =
                      rateDrafts[pkg.id] !== undefined
                        ? rateDrafts[pkg.id]
                        : String(Math.round(pkg.priceUsd * fx.mult));
                    return (
                      <div key={pkg.id} className={styles.packageRow}>
                        <div className={styles.packageCopy}>
                          <strong>{es ? pkg.nameEs : pkg.nameEn}</strong>
                          <span>{es ? pkg.descEs : pkg.descEn}</span>
                        </div>
                        <div className={styles.priceRightCol}>
                          <div className={styles.priceInputWrap}>
                            <span className={styles.pricePrefix}>
                              {fx.symbol}
                            </span>
                            <input
                              type="number"
                              min={0}
                              max={999999}
                              value={displayValue}
                              onChange={(e) =>
                                updatePackagePrice(pkg.id, e.target.value)
                              }
                              aria-label={es ? pkg.nameEs : pkg.nameEn}
                              className={styles.priceInput}
                            />
                            <span className={styles.priceUnit}>
                              {currency} {es ? pkg.unitEs : pkg.unitEn}
                            </span>
                          </div>
                          <span className={styles.autoFxNote}>
                            ≈ {formatAutoConversions(pkg.priceUsd)}
                          </span>
                        </div>
                      </div>
                    );
                  })}
                </div>
              </>
            )}

            {tab === "clips" && (
              <>
                <div className={styles.clipsIntro}>
                  <span>
                    {es
                      ? "Fija hasta 3 clips verificados. Sus vistas y retención se actualizan automáticamente."
                      : "Pin up to 3 verified clips. Views and watch time stay synced live from your channels."}
                  </span>
                  <strong>{pinnedIds.length}/3</strong>
                </div>

                <div className={styles.clipsPickerGrid}>
                  {SHOWCASE_CLIPS.map((clip) => {
                    const pinned = pinnedIds.includes(clip.id);
                    return (
                      <motion.button
                        key={clip.id}
                        type="button"
                        layout
                        whileTap={{ scale: 0.97 }}
                        onClick={() => togglePinClip(clip.id)}
                        className={[
                          styles.clipPickCard,
                          pinned ? styles.clipPickCardOn : "",
                        ]
                          .filter(Boolean)
                          .join(" ")}
                      >
                        <div className={styles.clipPickThumbWrap}>
                          <Image
                            src={clip.thumb}
                            alt={clip.brand}
                            fill
                            sizes="180px"
                            className={styles.clipPickImg}
                          />
                          <motion.span
                            layout
                            animate={{ scale: pinned ? 1.04 : 1 }}
                            transition={{
                              type: "spring",
                              stiffness: 500,
                              damping: 30,
                            }}
                            className={[
                              styles.pinBadge,
                              pinned ? styles.pinBadgeOn : "",
                            ]
                              .filter(Boolean)
                              .join(" ")}
                          >
                            <Pin size={11} />
                            <span>
                              {pinned
                                ? es
                                  ? "Fijado"
                                  : "Pinned"
                                : es
                                  ? "Fijar"
                                  : "Pin"}
                            </span>
                          </motion.span>
                        </div>
                        <div className={styles.clipPickInfo}>
                          <div className={styles.clipPickBrandRow}>
                            <PlatformMark platform={clip.platform} size={13} />
                            <strong>{clip.brand}</strong>
                          </div>
                          <span className={styles.clipPickTitle}>
                            {es ? clip.titleEs : clip.titleEn}
                          </span>
                          <span className={styles.clipPickMeta}>
                            {clip.views} · {clip.watchPct}{" "}
                            {es ? "ret." : "watch"}
                          </span>
                        </div>
                      </motion.button>
                    );
                  })}
                </div>
              </>
            )}
          </form>
        </section>

        {/* RIGHT: Live Brand-View Preview Card */}
        <aside className={styles.previewCol} aria-label="Live Media Kit preview">
          <div className={styles.previewCard}>
            <div className={styles.previewBanner}>
              <span className={styles.previewTag}>
                <Eye size={12} />
                <span>
                  {es ? "Así te ven las marcas" : "Live brand preview"}
                </span>
              </span>
              <span className={styles.verifiedChip}>
                <Check size={11} strokeWidth={3} />
                <span>{es ? "Verificada" : "Verified"}</span>
              </span>
            </div>

            <div className={styles.previewBody}>
              <div className={styles.previewIdentity}>
                <Image
                  src="/creators/creator-hero-portrait.jpg"
                  alt={name}
                  width={62}
                  height={62}
                  className={styles.previewAvatar}
                />
                <div className={styles.previewNameCol}>
                  <h2>{name || profile.creatorName}</h2>
                  <span className={styles.previewHandle}>@{cleanHandle}</span>
                  <span className={styles.previewLoc}>
                    <MapPin size={11} />
                    <span>{location}</span>
                  </span>
                </div>
              </div>

              <p className={styles.previewBio}>{bio}</p>

              {/* Auto-synced Verified Metrics Strip */}
              <div className={styles.previewStats}>
                <div className={styles.previewStat}>
                  <strong>184.2K</strong>
                  <span>{es ? "Vistas 30 d" : "Views 30d"}</span>
                </div>
                <div className={styles.previewStat}>
                  <strong>6.8%</strong>
                  <span>{es ? "Engagement" : "Engagement"}</span>
                </div>
                <div className={styles.previewStat}>
                  <strong>48%</strong>
                  <span>{es ? "Retención" : "Watch avg"}</span>
                </div>
              </div>

              {/* Visible Networks + Niches */}
              <div className={styles.previewChipRow}>
                {CONNECTED_CHANNELS.filter((c) =>
                  visibleChannels.includes(c.id),
                ).map((ch) => (
                  <span key={ch.id} className={styles.previewNetChip}>
                    <PlatformMark platform={ch.id} size={13} />
                    <span>{ch.views30d}</span>
                  </span>
                ))}
              </div>

              <div className={styles.previewNicheRow}>
                {niches.map((n) => (
                  <span key={n} className={styles.previewNicheChip}>
                    {n}
                  </span>
                ))}
              </div>

              {/* Pinned Featured Clips Preview */}
              <div className={styles.previewSection}>
                <span className={styles.previewOverline}>
                  {es ? "Clips destacados" : "Featured clips"}
                </span>
                <div className={styles.previewClipsGrid}>
                  <AnimatePresence mode="popLayout">
                    {pinnedClips.map((clip) => (
                      <motion.div
                        key={clip.id}
                        layout
                        initial={{ opacity: 0, scale: 0.88 }}
                        animate={{ opacity: 1, scale: 1 }}
                        exit={{ opacity: 0, scale: 0.85 }}
                        transition={{
                          type: "spring",
                          stiffness: 460,
                          damping: 32,
                        }}
                        className={styles.miniClipCard}
                      >
                        <Image
                          src={clip.thumb}
                          alt={clip.brand}
                          fill
                          sizes="110px"
                          className={styles.miniClipImg}
                        />
                        <span className={styles.miniClipGrad} />
                        <span className={styles.miniClipBadge}>
                          {clip.views}
                        </span>
                      </motion.div>
                    ))}
                  </AnimatePresence>
                </div>
              </div>

              {/* Starting Rates Preview */}
              {showRates && (
                <div className={styles.previewSection}>
                  <span className={styles.previewOverline}>
                    {es ? "Tarifas base" : "Starting rates"}
                  </span>
                  <div className={styles.previewRatesList}>
                    {packages.map((pkg) => (
                      <div key={pkg.id} className={styles.previewRateRow}>
                        <span>{es ? pkg.nameEs : pkg.nameEn}</span>
                        <strong>
                          <AnimatedNumber
                            value={Math.round(pkg.priceUsd * fx.mult)}
                            format={(n) =>
                              `${fx.symbol}${Math.round(n).toLocaleString()} ${currency}`
                            }
                            duration={280}
                          />
                        </strong>
                      </div>
                    ))}
                  </div>
                </div>
              )}

              {/* Shareable URL Footer */}
              <div className={styles.previewShareFoot}>
                <span className={styles.previewUrlText}>{publicUrl}</span>
                <button
                  type="button"
                  onClick={handleCopyLink}
                  className={styles.previewCopyBtn}
                >
                  <Copy size={12} />
                  <span>{es ? "Copiar" : "Copy"}</span>
                </button>
              </div>
            </div>
          </div>
        </aside>
      </div>
    </div>
  );
}
