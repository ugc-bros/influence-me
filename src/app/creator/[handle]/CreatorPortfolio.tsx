"use client";

import { useMemo, useState } from "react";
import Link from "next/link";
import {
  ArrowLeft,
  CheckCircle2,
  Share2,
  Sparkles,
  Play,
} from "lucide-react";
import { type CreatorProfile, TIER_SPECS } from "@/lib/domain";
import { TierBadge } from "@/components/UiBadges";

export function CreatorPortfolio({
  creator,
  demo,
}: {
  creator: CreatorProfile;
  demo: boolean;
}) {
  const [selectedSector, setSelectedSector] = useState("All");
  const [copied, setCopied] = useState(false);
  const [invited, setInvited] = useState(false);

  const sectors = useMemo(() => {
    const s = new Set(creator.featuredClips.map((c) => c.sector));
    return ["All", ...Array.from(s)];
  }, [creator]);

  const clips = useMemo(() => {
    if (selectedSector === "All") return creator.featuredClips;
    return creator.featuredClips.filter((c) => c.sector === selectedSector);
  }, [creator, selectedSector]);

  const spec = TIER_SPECS[creator.tier];

  function handleCopyLink() {
    if (typeof window !== "undefined") {
      navigator.clipboard?.writeText(window.location.href).catch(() => {});
      setCopied(true);
      setTimeout(() => setCopied(false), 2000);
    }
  }

  return (
    <div className="mx-auto max-w-4xl px-4 sm:px-6 py-10 space-y-8">
      <div className="flex items-center justify-between gap-3">
        <Link
          href="/creators"
          className="inline-flex items-center gap-1.5 text-sm font-medium text-ink-muted hover:text-ink"
        >
          <ArrowLeft className="h-4 w-4" />
          Back to creators
        </Link>
        <button
          type="button"
          onClick={handleCopyLink}
          className="btn btn-secondary min-h-9 px-3 py-1.5 text-xs"
        >
          <Share2 className="h-3.5 w-3.5" />
          {copied ? "Portfolio URL copied!" : `Share /creator/${creator.handle}`}
        </button>
      </div>

      {/* Header card */}
      <section className="card overflow-hidden">
        <div
          className="h-24 w-full"
          style={{
            background: `linear-gradient(120deg, ${creator.accentColor}, #171c37)`,
          }}
        />
        <div className="p-6 space-y-5">
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
            <div>
              <div className="flex flex-wrap items-center gap-2">
                <h1 className="font-display text-3xl font-extrabold text-ink">
                  {creator.displayName}
                </h1>
                <TierBadge tier={creator.tier} />
                {demo && <span className="text-xs font-semibold text-ink-muted">Demo profile</span>}
                {creator.isVerified && (
                  <span className="inline-flex items-center gap-1 rounded-sm bg-paid-bg px-2 py-0.5 text-xs font-semibold text-paid">
                    <CheckCircle2 className="h-3.5 w-3.5" />
                    Verified Performance
                  </span>
                )}
              </div>
              <p className="text-sm text-ink-muted mt-1">
                @{creator.handle} · {creator.location} ·{" "}
                {creator.languages.join(" / ")} · {creator.ageRange} yrs
              </p>
            </div>

            <button
              type="button"
              onClick={() => setInvited(true)}
              className="btn btn-accent"
            >
              <Sparkles className="h-4 w-4" />
              {invited
                ? `Invited ${creator.displayName}!`
                : `Hire ${creator.displayName}`}
            </button>
          </div>

          {invited && (
            <p className="rounded-md bg-paid-bg text-paid px-3 py-2 text-xs font-semibold">
              Campaign invitation drafted for @{creator.handle}. Protected
              weekly payout terms apply automatically.
            </p>
          )}

          <p className="text-base text-ink-body">{creator.bio}</p>
          <ul className="flex flex-wrap gap-1.5" aria-label="Creator niches">
            {creator.niches.map((niche) => (
              <li key={niche} className="rounded-sm bg-subtle px-2 py-1 text-xs font-medium text-ink-body">
                {niche}
              </li>
            ))}
          </ul>

          {/* 3 Verified Metrics */}
          <dl className="grid grid-cols-3 gap-3 pt-2">
            <div className="rounded-md bg-canvas border border-line p-3.5">
              <dt className="text-xs text-ink-muted">Verified deliveries</dt>
              <dd className="font-display text-2xl font-extrabold text-ink">
                {creator.completedJobs}
              </dd>
            </div>
            <div className="rounded-md bg-canvas border border-line p-3.5">
              <dt className="text-xs text-ink-muted">On-time rate</dt>
              <dd className="font-display text-2xl font-extrabold text-ink">
                {creator.onTimePct}%
              </dd>
            </div>
            <div className="rounded-md bg-canvas border border-line p-3.5">
              <dt className="text-xs text-ink-muted">Median organic views</dt>
              <dd className="font-display text-2xl font-extrabold text-ink">
                {(creator.medianViews / 1000).toFixed(1)}k
              </dd>
            </div>
          </dl>
        </div>
      </section>

      {/* Interactive Sector Filter + Gallery (Canva-inspired UX made live) */}
      <section className="space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <h2 className="font-display text-2xl font-bold text-ink">
            Verified UGC Showcase
          </h2>
          <div className="flex flex-wrap gap-1.5">
            {sectors.map((sector) => (
              <button
                key={sector}
                type="button"
                aria-pressed={selectedSector === sector}
                onClick={() => setSelectedSector(sector)}
                className={`rounded-md px-3 py-1.5 text-xs font-semibold border cursor-pointer ${
                  selectedSector === sector
                    ? "bg-action text-white border-action"
                    : "bg-surface text-ink-body border-line hover:border-action"
                }`}
              >
                {sector}
              </button>
            ))}
          </div>
        </div>

        {clips.length === 0 && <p className="text-ink-muted">No samples published yet.</p>}
        <div className="grid sm:grid-cols-3 gap-4">
          {clips.map((clip) => (
            <div
              key={`${clip.brand}-${clip.product}`}
              className="card overflow-hidden flex flex-col"
            >
              <div
                className={`h-52 bg-gradient-to-br ${clip.tone} p-4 flex flex-col justify-between`}
              >
                <span className="rounded-sm bg-white/90 px-2 py-0.5 text-[11px] font-semibold text-ink w-fit">
                  {clip.sector}
                </span>
                <div className="mx-auto inline-flex h-11 w-11 items-center justify-center rounded-full bg-ink/80 text-white">
                  <Play className="h-5 w-5 fill-current ml-0.5" />
                </div>
                <div className="flex items-center justify-between text-[11px] font-semibold text-ink">
                  <span className="bg-white/90 rounded-sm px-2 py-0.5">
                    {clip.views} views
                  </span>
                  <span className="bg-white/90 rounded-sm px-2 py-0.5">
                    {clip.durationSec}s
                  </span>
                </div>
              </div>
              <div className="p-3.5 text-xs space-y-1">
                <p className="font-display font-bold text-sm text-ink">
                  {clip.brand} · {clip.product}
                </p>
                <p className="text-ink-muted">{clip.format}</p>
              </div>
            </div>
          ))}
        </div>
      </section>

      {/* Transparent Pricing Card */}
      <section className="card p-6 grid sm:grid-cols-2 gap-5">
        <div className="space-y-1.5">
          <span className="text-xs font-semibold uppercase text-action">
            Classic UGC (per video)
          </span>
          <p className="font-display text-3xl font-extrabold text-ink">
            ${creator.ugcRateUsd} USD
          </p>
          <p className="text-xs text-ink-muted">
            Vertical 15–60s video · approved script · 1 revision round · 12-mo
            organic usage · AI-verified before payout release.
          </p>
        </div>
        <div className="space-y-1.5">
          <span className="text-xs font-semibold uppercase text-action">
            Canvas Retainer (30 videos/mo)
          </span>
          <p className="font-display text-3xl font-extrabold text-ink">
            ${creator.canvasBaseUsd} USD{" "}
            <span className="text-sm font-semibold text-ink-muted">
              + ${spec.canvasCpmUsd}/1k views
            </span>
          </p>
          <p className="text-xs text-ink-muted">
            Posted on creator&apos;s own organic channel · weekly protected
            billing · {spec.creatorFeePct}% creator fee at {spec.label} tier.
          </p>
        </div>
      </section>
    </div>
  );
}
