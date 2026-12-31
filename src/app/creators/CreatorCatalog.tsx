"use client";

import { useEffect, useMemo, useRef, useState } from "react";
import Image from "next/image";
import Link from "next/link";
import {
  ArrowRight,
  Check,
  CheckCircle2,
  ChevronDown,
  MapPin,
  Play,
  Search,
  ShieldCheck,
  SlidersHorizontal,
  Star,
  X,
} from "lucide-react";
import type { CreatorProfile, CreatorTier } from "@/lib/domain";
import { useLocale } from "@/lib/i18n";
import { SegmentedControl } from "@/components/ui";
import { PlatformMark } from "@/components/ui/PlatformIcons";
import styles from "./creators.module.css";

const REEL_COVERS = [
  "/creators/reel-fitness.jpg",
  "/creators/reel-productivity.jpg",
  "/creators/reel-skincare.jpg",
  "/demo/orbit-v2.jpg",
] as const;

function initials(name: string): string {
  const parts = name
    .replace(/[^a-zA-ZÀ-ÿ0-9\s]/g, "")
    .trim()
    .split(/\s+/);
  if (parts.length === 0) return "ON";
  if (parts.length === 1) return parts[0].slice(0, 2).toUpperCase();
  return (parts[0][0] + parts[parts.length - 1][0]).toUpperCase();
}

export function CreatorCatalog({
  creators,
  source,
}: {
  creators: CreatorProfile[];
  source: "amplify" | "demo";
}) {
  const [locale] = useLocale();
  const es = locale === "es";

  const [tierFilter, setTierFilter] = useState<"all" | CreatorTier>("all");
  const [nicheFilter, setNicheFilter] = useState<string>("All");
  const [search, setSearch] = useState("");
  const [nicheMenuOpen, setNicheMenuOpen] = useState(false);
  const nichePickerRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    if (!nicheMenuOpen) return;
    function onPointer(e: PointerEvent) {
      if (!nichePickerRef.current?.contains(e.target as Node)) {
        setNicheMenuOpen(false);
      }
    }
    function onKey(e: KeyboardEvent) {
      if (e.key === "Escape") setNicheMenuOpen(false);
    }
    document.addEventListener("pointerdown", onPointer);
    document.addEventListener("keydown", onKey);
    return () => {
      document.removeEventListener("pointerdown", onPointer);
      document.removeEventListener("keydown", onKey);
    };
  }, [nicheMenuOpen]);

  const allNiches = useMemo(() => {
    const set = new Set<string>();
    creators.forEach((c) => c.niches.forEach((n) => set.add(n)));
    return ["All", ...Array.from(set).sort()];
  }, [creators]);

  const filtered = useMemo(() => {
    const q = search.trim().toLowerCase();
    return creators.filter((c) => {
      if (tierFilter !== "all" && c.tier !== tierFilter) return false;
      if (nicheFilter !== "All" && !c.niches.includes(nicheFilter)) return false;
      if (
        q &&
        !c.displayName.toLowerCase().includes(q) &&
        !c.tagline.toLowerCase().includes(q) &&
        !c.handle.includes(q.replace(/^@/, "")) &&
        !c.formats.some((format) => format.toLowerCase().includes(q)) &&
        !c.niches.some((n) => n.toLowerCase().includes(q)) &&
        !c.location.toLowerCase().includes(q)
      ) {
        return false;
      }
      return true;
    });
  }, [creators, tierFilter, nicheFilter, search]);

  const hasFilters =
    tierFilter !== "all" || nicheFilter !== "All" || search.trim().length > 0;

  function clearFilters() {
    setSearch("");
    setNicheFilter("All");
    setTierFilter("all");
  }

  return (
    <div className={styles.page}>
      <div className={styles.container}>
        {/* Clean Sculpted Header */}
        <header className={styles.header}>
          <div className={styles.headerText}>
            <div className={styles.titleLine}>
              <h1>{es ? "Creadores verificados" : "Verified Creators"}</h1>
              <span className={styles.verifiedCountPill}>
                <ShieldCheck size={12} aria-hidden="true" />
                <span>
                  {creators.length} {es ? "activos" : "vetted"}
                </span>
              </span>
            </div>
            <p className={styles.subtitle}>
              {es
                ? "Explora portafolios reales de UGC y Canvas y conoce su trabajo."
                : "Browse real UGC & Canvas portfolios and see their work."}
            </p>
          </div>

          <Link
            href="/onboarding"
            transitionTypes={["nav-forward"]}
            className={styles.primaryCta}
          >
            <span>{es ? "Lanzar campaña" : "Start a campaign"}</span>
            <ArrowRight size={15} className={styles.limeAccent} />
          </Link>
        </header>

        {/* High-Contrast Single-Row Discovery Bar */}
        <div className={styles.toolbarWrap}>
          <div className={styles.toolbar}>
            <div className={styles.searchWrap}>
              <Search
                size={16}
                className={styles.searchIcon}
                aria-hidden="true"
              />
              <input
                type="search"
                aria-label={es ? "Buscar creadores" : "Search creators"}
                value={search}
                onChange={(event) => setSearch(event.target.value)}
                placeholder={
                  es
                    ? "Buscar por nicho, ciudad o creador..."
                    : "Search by niche, city, format, or creator..."
                }
                className={styles.searchInput}
              />
              {search && (
                <button
                  type="button"
                  onClick={() => setSearch("")}
                  aria-label={es ? "Limpiar búsqueda" : "Clear search"}
                  className={styles.clearBtn}
                >
                  <X size={13} aria-hidden="true" />
                </button>
              )}
            </div>

            <SegmentedControl
              label={es ? "Filtrar por nivel" : "Filter by tier"}
              variant="studio"
              value={tierFilter}
              onChange={setTierFilter}
              className={styles.tierControl}
              options={[
                { value: "all" as const, label: es ? "Todos" : "All" },
                { value: "bronze" as const, label: "Bronze" },
                { value: "silver" as const, label: "Silver" },
                { value: "gold" as const, label: "Gold" },
              ]}
            />

            {/* Custom Animated Niche Picker (Zero Native <select>) */}
            <div ref={nichePickerRef} className={styles.pickerWrap}>
              <button
                type="button"
                aria-haspopup="listbox"
                aria-expanded={nicheMenuOpen}
                onClick={() => setNicheMenuOpen((v) => !v)}
                className={[
                  styles.filterBtn,
                  nicheFilter !== "All" ? styles.filterBtnActive : "",
                ]
                  .filter(Boolean)
                  .join(" ")}
              >
                <SlidersHorizontal size={14} className={styles.filterIcon} />
                <span>
                  {nicheFilter === "All"
                    ? es
                      ? "Todos los nichos"
                      : "All niches"
                    : nicheFilter}
                </span>
                <ChevronDown size={14} className={styles.chevron} />
              </button>

              <div
                role="listbox"
                aria-label={es ? "Nichos" : "Niches"}
                className={styles.pickerMenu}
                hidden={!nicheMenuOpen}
                inert={!nicheMenuOpen}
              >
                {allNiches.map((niche) => {
                  const active = nicheFilter === niche;
                  return (
                    <button
                      key={niche}
                      type="button"
                      role="option"
                      aria-selected={active}
                      onClick={() => {
                        setNicheFilter(niche);
                        setNicheMenuOpen(false);
                      }}
                      className={[
                        styles.pickerOption,
                        active ? styles.pickerOptionActive : "",
                      ]
                        .filter(Boolean)
                        .join(" ")}
                    >
                      <span>
                        {niche === "All"
                          ? es
                            ? "Todos los nichos"
                            : "All niches"
                          : niche}
                      </span>
                      {active && <Check size={14} strokeWidth={2.8} />}
                    </button>
                  );
                })}
              </div>
            </div>
          </div>

          {hasFilters && (
            <div className={styles.resultsBar} role="status">
              <span>
                {es ? "Mostrando" : "Showing"} <strong>{filtered.length}</strong>{" "}
                {es ? "de" : "of"} {creators.length}
              </span>
              <button
                type="button"
                onClick={clearFilters}
                className={styles.clearLink}
              >
                {es ? "Limpiar filtros" : "Clear filters"}
              </button>
            </div>
          )}
        </div>

        {/* 2-Column Elevated Creator Cards */}
        {creators.length === 0 ? (
          <div className={styles.emptyCard} role="status">
            <p>
              {es
                ? "Todavía no hay creadores públicos."
                : "There are no public creators yet."}
            </p>
          </div>
        ) : filtered.length === 0 ? (
          <div className={styles.emptyCard} role="status">
            <p>
              {es
                ? "No hay creadores con estos filtros."
                : "No creators match these filters."}
            </p>
            <button
              type="button"
              onClick={clearFilters}
              className={styles.clearEmptyBtn}
            >
              {es ? "Ver todos" : "Show all creators"}
            </button>
          </div>
        ) : (
          <div className={styles.grid}>
            {filtered.map((creator, cIdx) => (
              <article key={creator.handle} className={styles.card}>
                <div className={styles.cardTop}>
                  <div className={styles.identity}>
                    {source === "demo" && creator.handle === "daniela-ugc" ? (
                      <Image
                        src="/creators/creator-hero-portrait.jpg"
                        alt={creator.displayName}
                        width={52}
                        height={52}
                        className={styles.avatarImg}
                      />
                    ) : (
                      <span
                        className={styles.avatarFallback}
                        style={{
                          background: `linear-gradient(135deg, ${creator.accentColor}, #171c37)`,
                        }}
                      >
                        {initials(creator.displayName)}
                      </span>
                    )}

                    <div className={styles.identityCopy}>
                      <div className={styles.nameLine}>
                        <Link
                          href={`/creator/${creator.handle}`}
                          transitionTypes={["nav-forward"]}
                          className={styles.creatorName}
                        >
                          {creator.displayName}
                        </Link>
                        {creator.isVerified && (
                          <span className={styles.verifiedChip}>
                            <CheckCircle2 size={11} />
                            <span>{es ? "Verificado" : "Verified"}</span>
                          </span>
                        )}
                      </div>
                      <span className={styles.metaLine}>
                        <MapPin size={11} />
                        <span>{creator.location}</span>
                        <span className={styles.dot}>·</span>
                        <span>{creator.languages.join(" / ")}</span>
                      </span>
                    </div>
                  </div>

                  {(creator.ugcRateUsd !== undefined || creator.canvasBaseUsd !== undefined) && (
                    <div className={styles.rateCol}>
                      {creator.ugcRateUsd !== undefined && (
                        <strong>
                          {es ? "desde" : "from"} ${creator.ugcRateUsd}
                        </strong>
                      )}
                      {creator.canvasBaseUsd !== undefined && (
                        <span>Canvas ${creator.canvasBaseUsd}/mo</span>
                      )}
                    </div>
                  )}
                </div>

                {creator.tagline && <p className={styles.tagline}>{creator.tagline}</p>}

                {/* Demo covers are illustrative; real creators show their own data only. */}
                <div className={styles.clipsRow}>
                  {creator.featuredClips.slice(0, 3).map((clip, i) => {
                    const img = REEL_COVERS[(cIdx + i) % REEL_COVERS.length];
                    return (
                      <Link
                        key={`${creator.handle}-${clip.brand}-${clip.product}-${i}`}
                        href={`/creator/${creator.handle}`}
                        className={styles.clipThumb}
                        style={source === "demo" ? undefined : {
                          background: `linear-gradient(135deg, ${creator.accentColor}, #171c37)`,
                        }}
                      >
                        {source === "demo" && (
                          <Image
                            src={img}
                            alt={clip.brand}
                            fill
                            sizes="160px"
                            className={styles.clipImg}
                          />
                        )}
                        <span className={styles.clipGrad} />
                        <span className={styles.clipBrand}>{clip.brand}</span>
                        <span className={styles.clipViews}>
                          {source === "demo" ? (
                            <>
                              <Play size={9} fill="currentColor" />
                              <span>{clip.views}</span>
                            </>
                          ) : (
                            <span>
                              {clip.verification === "verified"
                                ? es ? "Verificado" : "Verified"
                                : es ? "Declarado" : "Declared"}
                            </span>
                          )}
                        </span>
                      </Link>
                    );
                  })}
                </div>

                <div className={styles.tagsLine}>
                  {source === "demo" && (
                    <>
                      <div className={styles.platformsRow}>
                        {(["tiktok", "instagram", "youtube", "facebook"] as const).map(
                          (p) => (
                            <PlatformMark key={p} platform={p} size={15} />
                          ),
                        )}
                      </div>
                      <span className={styles.dot}>·</span>
                    </>
                  )}
                  <div className={styles.nicheRow}>
                    {creator.niches.map((niche) => (
                      <span key={niche} className={styles.nicheChip}>
                        {niche}
                      </span>
                    ))}
                  </div>
                </div>

                <div className={styles.cardFoot}>
                  {(creator.completedJobs !== undefined || creator.rating !== undefined ||
                    creator.onTimePct !== undefined) && (
                    <div className={styles.stats}>
                      {creator.completedJobs !== undefined && (
                        <span>
                          <strong>{creator.completedJobs}</strong>{" "}
                          {es ? "entregas" : "jobs"}
                        </span>
                      )}
                      {creator.rating !== undefined && (
                        <span className={styles.starStat}>
                          <Star size={12} fill="currentColor" />
                          <strong>{creator.rating.toFixed(1)}</strong>
                        </span>
                      )}
                      {creator.onTimePct !== undefined && (
                        <span>
                          <strong>{creator.onTimePct}%</strong>{" "}
                          {es ? "a tiempo" : "on-time"}
                        </span>
                      )}
                    </div>
                  )}

                  <Link
                    href={`/creator/${creator.handle}`}
                    transitionTypes={["nav-forward"]}
                    className={styles.openKitBtn}
                  >
                    <span>{es ? "Ver Media Kit" : "View Media Kit"}</span>
                    <ArrowRight size={14} className={styles.limeAccent} />
                  </Link>
                </div>
              </article>
            ))}
          </div>
        )}
      </div>
    </div>
  );
}
