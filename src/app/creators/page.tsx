"use client";

import { useEffect, useMemo, useState } from "react";
import Link from "next/link";
import { Search, CheckCircle2, ArrowUpRight } from "lucide-react";
import {
  DEMO_CREATORS,
  type CreatorProfile,
  type CreatorTier,
} from "@/lib/domain";
import { getAmplifyBrowserClient } from "@/lib/amplify-client";
import { TierBadge } from "@/components/UiBadges";

export default function CreatorsCatalogPage() {
  const [creators, setCreators] = useState<CreatorProfile[]>(DEMO_CREATORS);
  const [tierFilter, setTierFilter] = useState<"all" | CreatorTier>("all");
  const [nicheFilter, setNicheFilter] = useState<string>("All");
  const [search, setSearch] = useState("");
  const [sourceLabel, setSourceLabel] = useState("Demo catalog");

  useEffect(() => {
    const client = getAmplifyBrowserClient();
    if (!client) return;

    let cancelled = false;
    client
      .from("creator_profiles")
      .select("*")
      .eq("is_public", true)
      .then(({ data, error }) => {
        if (cancelled || error || !Array.isArray(data) || data.length === 0) {
          return;
        }
        const mapped: CreatorProfile[] = data.map((row: Record<string, unknown>) => ({
          handle: String(row.handle),
          displayName: String(row.display_name),
          location: String(row.location),
          ageRange: String(row.age_range),
          languages: Array.isArray(row.languages) ? (row.languages as string[]) : ["EN", "ES"],
          tier: (row.tier as CreatorTier) ?? "bronze",
          tagline: String(row.tagline ?? ""),
          bio: String(row.bio ?? ""),
          accentColor: String(row.accent_color ?? "#2948e8"),
          niches: Array.isArray(row.niches) ? (row.niches as string[]) : [],
          formats: Array.isArray(row.formats) ? (row.formats as string[]) : [],
          completedJobs: Number(row.completed_jobs ?? 0),
          rating: Number(row.rating ?? 5),
          onTimePct: Number(row.on_time_pct ?? 100),
          medianViews: Number(row.median_views ?? 0),
          ugcRateUsd: Math.round(Number(row.ugc_rate_cents ?? 3500) / 100),
          canvasBaseUsd: Math.round(Number(row.canvas_base_cents ?? 30000) / 100),
          isVerified: Boolean(row.is_verified),
          featuredClips: Array.isArray(row.featured_clips)
            ? (row.featured_clips as CreatorProfile["featuredClips"])
            : [],
        }));
        setCreators(mapped);
        setSourceLabel("Live AWS Amplify Gen 3 PostgreSQL 17");
      });

    return () => {
      cancelled = true;
    };
  }, []);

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
        !c.niches.some((n) => n.toLowerCase().includes(q)) &&
        !c.location.toLowerCase().includes(q)
      ) {
        return false;
      }
      return true;
    });
  }, [creators, tierFilter, nicheFilter, search]);

  return (
    <div className="mx-auto max-w-6xl px-4 sm:px-6 py-10 space-y-8">
      <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-4">
        <div>
          <span className="inline-flex items-center rounded-sm bg-action-tint px-2.5 py-1 text-xs font-semibold text-action">
            {sourceLabel}
          </span>
          <h1 className="text-3xl sm:text-4xl font-extrabold text-ink mt-2">
            Vetted UGC & Canvas Creators
          </h1>
          <p className="text-sm sm:text-base text-ink-muted mt-1 max-w-2xl">
            Every creator has a live, auto-updating public portfolio replacing
            static Canva PDFs — ranked by delivery reliability, not vanity
            followers.
          </p>
        </div>
        <Link href="/brand" className="btn btn-accent">
          Generate Campaign Brief
        </Link>
      </div>

      {/* Filters */}
      <div className="card p-4 flex flex-col md:flex-row items-stretch md:items-center gap-3">
        <div className="relative flex-1">
          <Search className="h-4 w-4 text-ink-faint absolute left-3 top-3" />
          <input
            type="search"
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder="Search by niche, city, format, or creator..."
            className="w-full rounded-md border border-line bg-canvas pl-9 pr-3 py-2 text-sm"
          />
        </div>

        <div className="flex flex-wrap items-center gap-1.5">
          {(["all", "bronze", "silver", "gold"] as const).map((t) => (
            <button
              key={t}
              type="button"
              onClick={() => setTierFilter(t)}
              className={`rounded-md px-3 py-1.5 text-xs font-semibold border cursor-pointer ${
                tierFilter === t
                  ? "bg-ink text-white border-ink"
                  : "bg-surface text-ink-body border-line hover:border-ink-faint"
              }`}
            >
              {t === "all" ? "All tiers" : t[0].toUpperCase() + t.slice(1)}
            </button>
          ))}
        </div>

        <select
          aria-label="Filter by niche"
          value={nicheFilter}
          onChange={(e) => setNicheFilter(e.target.value)}
          className="rounded-md border border-line bg-surface px-3 py-2 text-xs font-semibold text-ink"
        >
          {allNiches.map((niche) => (
            <option key={niche} value={niche}>
              {niche === "All" ? "All niches" : niche}
            </option>
          ))}
        </select>
      </div>

      {/* Grid */}
      <div className="grid md:grid-cols-2 gap-5">
        {filtered.map((creator) => (
          <div key={creator.handle} className="card p-5 flex flex-col justify-between gap-4">
            <div className="space-y-3">
              <div className="flex items-start justify-between gap-3">
                <div>
                  <div className="flex items-center gap-2">
                    <h2 className="font-display font-bold text-xl text-ink">
                      {creator.displayName}
                    </h2>
                    <TierBadge tier={creator.tier} />
                    {creator.isVerified && (
                      <span className="inline-flex items-center gap-1 text-[11px] font-semibold text-paid">
                        <CheckCircle2 className="h-3.5 w-3.5" />
                        Verified
                      </span>
                    )}
                  </div>
                  <p className="text-xs text-ink-muted mt-0.5">
                    {creator.location} · {creator.ageRange} ·{" "}
                    {creator.languages.join(" / ")}
                  </p>
                </div>
                <div className="text-right">
                  <span className="block text-sm font-extrabold text-ink">
                    from ${creator.ugcRateUsd}
                  </span>
                  <span className="text-[11px] text-ink-muted">
                    Canvas ${creator.canvasBaseUsd}/mo
                  </span>
                </div>
              </div>

              <p className="text-sm text-ink-body">{creator.tagline}</p>

              {/* 3 Featured clips */}
              <div className="grid grid-cols-3 gap-2">
                {creator.featuredClips.slice(0, 3).map((clip) => (
                  <div
                    key={`${creator.handle}-${clip.brand}-${clip.product}`}
                    className={`h-24 rounded-md bg-gradient-to-br ${clip.tone} p-2.5 flex flex-col justify-between text-[11px] text-ink`}
                  >
                    <div>
                      <span className="font-bold block truncate">
                        {clip.brand}
                      </span>
                      <span className="text-[10px] text-ink-body block truncate">
                        {clip.format}
                      </span>
                    </div>
                    <span className="bg-white/85 rounded-sm px-1.5 py-0.5 w-fit text-[10px] font-semibold">
                      {clip.views} views
                    </span>
                  </div>
                ))}
              </div>

              <div className="flex flex-wrap gap-1.5">
                {creator.niches.map((n) => (
                  <span
                    key={n}
                    className="rounded-sm bg-subtle px-2 py-0.5 text-[11px] font-medium text-ink-body"
                  >
                    {n}
                  </span>
                ))}
              </div>
            </div>

            <div className="pt-3 border-t border-line flex items-center justify-between gap-3">
              <div className="flex items-center gap-3 text-xs text-ink-muted">
                <span>
                  <strong className="text-ink">{creator.completedJobs}</strong>{" "}
                  jobs
                </span>
                <span>
                  <strong className="text-ink">
                    ★ {creator.rating.toFixed(1)}
                  </strong>
                </span>
                <span>
                  <strong className="text-ink">{creator.onTimePct}%</strong>{" "}
                  on-time
                </span>
              </div>

              <Link
                href={`/creator/${creator.handle}`}
                className="btn btn-secondary min-h-9 px-3 py-1.5 text-xs"
              >
                Open Portfolio
                <ArrowUpRight className="h-3.5 w-3.5" />
              </Link>
            </div>
          </div>
        ))}
      </div>
    </div>
  );
}
