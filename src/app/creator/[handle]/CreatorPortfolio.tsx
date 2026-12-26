"use client";

import { useEffect, useMemo, useState, type FormEvent } from "react";
import Image from "next/image";
import Link from "next/link";
import { AnimatePresence, motion } from "motion/react";
import {
  ArrowLeft,
  ArrowRight,
  Check,
  CheckCircle2,
  Clock3,
  Copy,
  MapPin,
  Play,
  ShieldCheck,
  Sparkles,
  TrendingUp,
  X,
} from "lucide-react";
import { toast } from "sonner";
import { type CreatorProfile, TIER_SPECS } from "@/lib/domain";
import { useLocale } from "@/lib/i18n";
import { AnimatedNumber, CloseButton, SegmentedControl } from "@/components/ui";
import { PlatformMark } from "@/components/ui/PlatformIcons";
import styles from "./portfolio.module.css";

type PublicCurrency = "USD" | "MXN" | "EUR";

const CURRENCY_FX: Record<PublicCurrency, { mult: number; symbol: string }> = {
  USD: { mult: 1, symbol: "$" },
  MXN: { mult: 18, symbol: "$" },
  EUR: { mult: 0.92, symbol: "€" },
};

const REEL_BACKDROPS = [
  "/creators/reel-fitness.jpg",
  "/creators/reel-productivity.jpg",
  "/creators/reel-skincare.jpg",
] as const;

const CHANNEL_REACH = [
  { id: "tiktok" as const, views: "82.4K" },
  { id: "instagram" as const, views: "54.1K" },
  { id: "youtube" as const, views: "31.2K" },
  { id: "facebook" as const, views: "16.5K" },
];

function initials(name: string): string {
  const parts = name
    .replace(/[^a-zA-ZÀ-ÿ0-9\s]/g, "")
    .trim()
    .split(/\s+/);
  if (parts.length === 0) return "ON";
  if (parts.length === 1) return parts[0].slice(0, 2).toUpperCase();
  return (parts[0][0] + parts[parts.length - 1][0]).toUpperCase();
}

export function CreatorPortfolio({
  creator,
}: {
  creator: CreatorProfile;
  demo: boolean;
}) {
  const [locale] = useLocale();
  const es = locale === "es";

  const [selectedSector, setSelectedSector] = useState("All");
  const [playingClipKey, setPlayingClipKey] = useState<string | null>(null);
  const [currency, setCurrency] = useState<PublicCurrency>("USD");
  const [inviteOpen, setInviteOpen] = useState(false);
  const [inviteClosing, setInviteClosing] = useState(false);
  const [inviteBrand, setInviteBrand] = useState("");
  const [inviteNote, setInviteNote] = useState("");
  const [invited, setInvited] = useState(false);

  const fx = CURRENCY_FX[currency];

  const sectors = useMemo(() => {
    const s = new Set(creator.featuredClips.map((c) => c.sector));
    return ["All", ...Array.from(s)];
  }, [creator]);

  const clips = useMemo(() => {
    if (selectedSector === "All") return creator.featuredClips;
    return creator.featuredClips.filter((c) => c.sector === selectedSector);
  }, [creator, selectedSector]);

  const spec = TIER_SPECS[creator.tier];

  function closeInviteModal() {
    if (!inviteOpen || inviteClosing) return;
    setInviteClosing(true);
    window.setTimeout(() => {
      setInviteOpen(false);
      setInviteClosing(false);
    }, 175);
  }

  useEffect(() => {
    if (!inviteOpen) return;
    function onKey(e: KeyboardEvent) {
      if (e.key === "Escape") {
        setInviteClosing(true);
        window.setTimeout(() => {
          setInviteOpen(false);
          setInviteClosing(false);
        }, 175);
      }
    }
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [inviteOpen]);

  function handleCopyLink() {
    if (typeof window !== "undefined") {
      navigator.clipboard?.writeText(window.location.href).catch(() => {});
    }
    toast.success(
      es
        ? `Enlace copiado: onset.app/${creator.handle}`
        : `Copied link: onset.app/${creator.handle}`,
    );
  }

  function handleSendInvite(e: FormEvent) {
    e.preventDefault();
    setInvited(true);
    closeInviteModal();
    toast.success(
      es
        ? `Invitación enviada a ${creator.displayName}`
        : `Campaign invite sent to ${creator.displayName}`,
    );
  }

  function fmtRate(usd: number) {
    return `${fx.symbol}${Math.round(usd * fx.mult).toLocaleString("en-US")}`;
  }

  return (
    <div className={styles.page}>
      <div className={styles.container}>
        {/* Clean Minimal Sub-Bar */}
        <div className={styles.topRow}>
          <Link
            href="/creators"
            transitionTypes={["nav-back"]}
            className={styles.backLink}
          >
            <ArrowLeft size={14} aria-hidden="true" />
            <span>{es ? "Explorar creadores" : "All creators"}</span>
          </Link>

          <button
            type="button"
            onClick={handleCopyLink}
            className={styles.shareBtn}
          >
            <Copy size={13} aria-hidden="true" />
            <span>onset.app/{creator.handle}</span>
          </button>
        </div>

        {/* Sculpted Light Onset Media Kit Hero Card */}
        <section className={styles.heroCard}>
          <div className={styles.heroTop}>
            <div className={styles.identity}>
              {creator.handle === "daniela-ugc" ? (
                <Image
                  src="/creators/creator-hero-portrait.jpg"
                  alt={creator.displayName}
                  width={84}
                  height={84}
                  className={styles.avatarImg}
                />
              ) : (
                <div className={styles.avatarFallback} aria-hidden="true">
                  {initials(creator.displayName)}
                </div>
              )}

              <div className={styles.identityCopy}>
                <div className={styles.nameLine}>
                  <h1>{creator.displayName}</h1>
                  {creator.isVerified && (
                    <span className={styles.verifiedPill}>
                      <CheckCircle2 size={12} aria-hidden="true" />
                      <span>{es ? "Verificada" : "Verified"}</span>
                    </span>
                  )}
                </div>
                <div className={styles.metaLine}>
                  <span className={styles.handle}>@{creator.handle}</span>
                  <span className={styles.dot}>·</span>
                  <span className={styles.locSpan}>
                    <MapPin size={12} aria-hidden="true" />
                    <span>{creator.location}</span>
                  </span>
                  <span className={styles.dot}>·</span>
                  <span>{creator.languages.join(" / ")}</span>
                </div>

                {/* Connected Channels with Live Views */}
                <div className={styles.networkPills}>
                  {CHANNEL_REACH.map((ch) => (
                    <span key={ch.id} className={styles.networkChip}>
                      <PlatformMark platform={ch.id} size={15} />
                      <span>{ch.views}</span>
                    </span>
                  ))}
                </div>
              </div>
            </div>

            <div className={styles.heroActions}>
              <button
                type="button"
                onClick={() => {
                  setInviteClosing(false);
                  setInviteOpen(true);
                }}
                className={styles.hireBtn}
              >
                <Sparkles size={15} className={styles.limeAccent} />
                <span>
                  {invited
                    ? es
                      ? "Invitación enviada"
                      : "Invite sent"
                    : es
                      ? `Invitar a ${creator.displayName}`
                      : `Invite ${creator.displayName}`}
                </span>
                <ArrowRight size={15} className={styles.limeAccent} />
              </button>
              <span className={styles.escrowHint}>
                <ShieldCheck size={12} />
                <span>
                  {es
                    ? "Pago protegido vía Onset"
                    : "Protected payout via Onset"}
                </span>
              </span>
            </div>
          </div>

          <p className={styles.bio}>{creator.bio}</p>

          <div className={styles.tagRow}>
            {creator.niches.map((niche) => (
              <span key={niche} className={styles.nichePill}>
                {niche}
              </span>
            ))}
            {creator.formats.map((format) => (
              <span key={format} className={styles.formatPill}>
                {format}
              </span>
            ))}
          </div>

          {/* 3 Tinted Horizontal Studio KPI Cards */}
          <dl className={styles.kpiRow}>
            <div className={`${styles.kpiTile} ${styles.kpiBlue}`}>
              <dt>
                <TrendingUp size={14} />
                <span>{es ? "Vistas promedio" : "Median views"}</span>
              </dt>
              <dd>{(creator.medianViews / 1000).toFixed(1)}K</dd>
            </div>
            <div className={`${styles.kpiTile} ${styles.kpiGreen}`}>
              <dt>
                <Clock3 size={14} />
                <span>{es ? "Entregas a tiempo" : "On-time rate"}</span>
              </dt>
              <dd>{creator.onTimePct}%</dd>
            </div>
            <div className={`${styles.kpiTile} ${styles.kpiIndigo}`}>
              <dt>
                <CheckCircle2 size={14} />
                <span>{es ? "Campañas completadas" : "Completed briefs"}</span>
              </dt>
              <dd>{creator.completedJobs}</dd>
            </div>
          </dl>
        </section>

        {/* Verified Showcase Section */}
        <section className={styles.section}>
          <div className={styles.sectionHead}>
            <div>
              <span className={styles.overline}>
                {es ? "Portafolio verificado" : "Verified showcase"}
              </span>
              <h2>{es ? "Clips destacados" : "Featured work"}</h2>
            </div>

            <SegmentedControl
              label={es ? "Filtrar por categoría" : "Filter showcase"}
              variant="studio"
              size="sm"
              value={selectedSector}
              onChange={(next) => {
                setSelectedSector(next);
                setPlayingClipKey(null);
              }}
              options={sectors.map((sector) => ({
                value: sector,
                label: sector === "All" ? (es ? "Todos" : "All") : sector,
              }))}
            />
          </div>

          <div className={styles.clipGrid}>
            <AnimatePresence mode="popLayout">
              {clips.map((clip, index) => {
                const key = `${clip.brand}-${clip.product}`;
                const isPlaying = playingClipKey === key;
                const backdrop = REEL_BACKDROPS[index % REEL_BACKDROPS.length];
                return (
                  <motion.article
                    key={key}
                    layout
                    initial={{ opacity: 0, scale: 0.94 }}
                    animate={{ opacity: 1, scale: 1 }}
                    exit={{ opacity: 0, scale: 0.92 }}
                    transition={{ type: "spring", stiffness: 460, damping: 34 }}
                    className={styles.clipCard}
                  >
                    <div className={styles.clipStage}>
                      {isPlaying ? (
                        <>
                          <video
                            src="/demo/orbit-v2.mp4"
                            poster={backdrop}
                            controls
                            autoPlay
                            playsInline
                            className={styles.clipVideo}
                            onEnded={() => setPlayingClipKey(null)}
                          />
                          <button
                            type="button"
                            onClick={() => setPlayingClipKey(null)}
                            className={styles.closeVideoBtn}
                            aria-label={es ? "Cerrar video" : "Close video"}
                          >
                            <X size={13} />
                          </button>
                        </>
                      ) : (
                        <button
                          type="button"
                          onClick={() => setPlayingClipKey(key)}
                          className={styles.clipPosterBtn}
                          aria-label={`${es ? "Reproducir" : "Play"} ${clip.brand}`}
                        >
                          <Image
                            src={backdrop}
                            alt={`${clip.brand} ${clip.product}`}
                            fill
                            sizes="(max-width: 760px) 100vw, 33vw"
                            className={styles.clipImg}
                          />
                          <span className={styles.clipGrad} aria-hidden="true" />
                          <span className={styles.clipTopPill}>
                            {clip.sector}
                          </span>
                          <span className={styles.clipPlayPill}>
                            <Play size={16} fill="currentColor" />
                            <span>{clip.durationSec}s</span>
                          </span>
                          <span className={styles.clipViewsPill}>
                            {clip.views} {es ? "vistas" : "views"}
                          </span>
                        </button>
                      )}
                    </div>

                    <div className={styles.clipCaption}>
                      <strong>
                        {clip.brand} · {clip.product}
                      </strong>
                      <span>{clip.format}</span>
                    </div>
                  </motion.article>
                );
              })}
            </AnimatePresence>
          </div>
        </section>

        {/* Starting Rates & Packages Section */}
        <section className={styles.section} aria-label="Creator rates">
          <div className={styles.sectionHead}>
            <div>
              <span className={styles.overline}>
                {es ? "Paquetes disponibles" : "Available packages"}
              </span>
              <h2>{es ? "Tarifas base" : "Starting rates"}</h2>
            </div>

            <SegmentedControl
              label={es ? "Moneda" : "Currency"}
              variant="studio"
              size="sm"
              value={currency}
              onChange={setCurrency}
              options={[
                { value: "USD" as const, label: "USD" },
                { value: "MXN" as const, label: "MXN" },
                { value: "EUR" as const, label: "EUR" },
              ]}
            />
          </div>

          <div className={styles.pricingGrid}>
            <article className={styles.priceCard}>
              <span className={styles.overline}>
                {es ? "UGC clásico · por video" : "Classic UGC · per video"}
              </span>
              <div className={styles.priceRow}>
                <strong className={styles.priceBig}>
                  <AnimatedNumber
                    value={creator.ugcRateUsd}
                    format={fmtRate}
                    duration={300}
                  />
                </strong>
                <span className={styles.priceCurrency}>{currency}</span>
              </div>
              <ul className={styles.priceList}>
                <li>
                  <Check size={14} strokeWidth={2.6} />
                  <span>
                    {es
                      ? "Video vertical HD (15 a 60 s) adaptado a tu brief"
                      : "Vertical HD video (15 to 60s) tailored to your brief"}
                  </span>
                </li>
                <li>
                  <Check size={14} strokeWidth={2.6} />
                  <span>
                    {es
                      ? "1 ronda de ajustes incluida con notas por segundo"
                      : "1 revision round included with timestamped notes"}
                  </span>
                </li>
                <li>
                  <Check size={14} strokeWidth={2.6} />
                  <span>
                    {es
                      ? "Derechos de uso orgánico por 12 meses"
                      : "12-month organic usage rights included"}
                  </span>
                </li>
              </ul>
            </article>

            <article className={`${styles.priceCard} ${styles.priceCardFeatured}`}>
              <div className={styles.priceHeadLine}>
                <span className={styles.overline}>
                  {es
                    ? "Retainer Canvas · 30 videos / mes"
                    : "Canvas Retainer · 30 videos / mo"}
                </span>
                <span className={styles.bonusPill}>
                  +${spec.canvasCpmUsd}/1k {es ? "vistas" : "views"}
                </span>
              </div>
              <div className={styles.priceRow}>
                <strong className={styles.priceBig}>
                  <AnimatedNumber
                    value={creator.canvasBaseUsd}
                    format={fmtRate}
                    duration={300}
                  />
                </strong>
                <span className={styles.priceCurrency}>
                  {currency} / {es ? "mes" : "mo"}
                </span>
              </div>
              <ul className={styles.priceList}>
                <li>
                  <Check size={14} strokeWidth={2.6} />
                  <span>
                    {es
                      ? "Publicado de forma orgánica en las redes de la creadora"
                      : "Posted natively across the creator's connected channels"}
                  </span>
                </li>
                <li>
                  <Check size={14} strokeWidth={2.6} />
                  <span>
                    {es
                      ? "Conteo automático de vistas verificadas para bonos"
                      : "Automated verified view tracking for performance bonuses"}
                  </span>
                </li>
                <li>
                  <Check size={14} strokeWidth={2.6} />
                  <span>
                    {es
                      ? "Calendario semanal y pagos protegidos vía Onset"
                      : "Weekly cadence and protected payouts via Onset"}
                  </span>
                </li>
              </ul>
            </article>
          </div>
        </section>
      </div>

      {/* Smooth Animated Quick Invite Modal */}
      {inviteOpen && (
        <div
          className={[
            styles.modalBackdrop,
            inviteClosing ? styles.backdropOut : "",
          ]
            .filter(Boolean)
            .join(" ")}
          role="dialog"
          aria-modal="true"
          aria-labelledby="invite-creator-title"
          onClick={(e) => {
            if (e.target === e.currentTarget) closeInviteModal();
          }}
        >
          <div
            className={[
              styles.modalPanel,
              inviteClosing ? styles.modalOut : "",
            ]
              .filter(Boolean)
              .join(" ")}
          >
            <div className={styles.modalHead}>
              <div>
                <span className={styles.overline}>@{creator.handle}</span>
                <h2 id="invite-creator-title">
                  {es
                    ? `Invitar a ${creator.displayName}`
                    : `Invite ${creator.displayName}`}
                </h2>
              </div>
              <CloseButton
                onClick={closeInviteModal}
                label={es ? "Cerrar" : "Close"}
              />
            </div>

            <form onSubmit={handleSendInvite} className={styles.modalBody}>
              <div className={styles.modalField}>
                <label htmlFor="inv-brand" className={styles.overline}>
                  {es ? "Tu marca o producto" : "Your brand or app"}
                </label>
                <input
                  id="inv-brand"
                  type="text"
                  required
                  value={inviteBrand}
                  onChange={(e) => setInviteBrand(e.target.value)}
                  placeholder="Orbit Notes"
                  className={styles.input}
                />
              </div>

              <div className={styles.modalField}>
                <label htmlFor="inv-note" className={styles.overline}>
                  {es ? "Idea de campaña" : "Campaign overview"}
                </label>
                <textarea
                  id="inv-note"
                  rows={3}
                  value={inviteNote}
                  onChange={(e) => setInviteNote(e.target.value)}
                  placeholder={
                    es
                      ? "Cuéntale brevemente qué videos buscas y fecha estimada..."
                      : "Share deliverables, timeline, and product angle..."
                  }
                  className={styles.textarea}
                />
              </div>

              <div className={styles.modalFoot}>
                <button
                  type="button"
                  onClick={closeInviteModal}
                  className={styles.modalCancelBtn}
                >
                  {es ? "Cancelar" : "Cancel"}
                </button>
                <button type="submit" className={styles.modalSubmitBtn}>
                  <span>{es ? "Enviar invitación" : "Send invite"}</span>
                  <ArrowRight size={14} className={styles.limeAccent} />
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
}
