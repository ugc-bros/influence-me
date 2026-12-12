import { connection } from "next/server";
import { readCreators } from "@/lib/creator-catalog";
import { CatalogRetry } from "@/components/CatalogRetry";
import Link from "next/link";
import {
  ArrowRight,
  CheckCircle2,
  ShieldCheck,
  Sparkles,
  Video,
  Layers,
  Clock,
} from "lucide-react";
import {
  BRAND_PLANS,
  TIER_SPECS,
  WEEKLY_CYCLE,
} from "@/lib/domain";
import { PayoutChip, TierBadge } from "@/components/UiBadges";

export default async function HomePage() {
  await connection();
  const catalog = await readCreators({ limit: 2 });

  return (
    <div className="mx-auto max-w-6xl px-4 sm:px-6 pt-10 sm:pt-14 pb-8 space-y-20">
      {/* Hero */}
      <section className="grid lg:grid-cols-12 gap-10 items-start">
        <div className="lg:col-span-7 space-y-6">
          <div className="inline-flex items-center gap-2 rounded-sm bg-action-tint border border-line px-3 py-1 text-xs font-semibold text-action">
            <Sparkles className="h-3.5 w-3.5" aria-hidden="true" />
            <span>
              AI-Verified UGC Marketplace · Powered by AWS Amplify Gen 3 &
              Bedrock
            </span>
          </div>

          <h1 className="text-4xl sm:text-5xl font-extrabold tracking-tight leading-[1.08] text-ink">
            Hire real UGC creators with{" "}
            <span className="bg-lime px-1.5 rounded-sm">verified briefs</span>{" "}
            and protected weekly payouts.
          </h1>

          <p className="text-base sm:text-lg text-ink-body max-w-2xl leading-relaxed">
            Paste your product URL to generate data-backed briefs with{" "}
            <strong className="text-ink">Amazon Bedrock</strong>, pick
            performance-tiered creators with transparent rates, and let AI check
            every delivered video against your brief before weekly payout
            release.
          </p>

          {/* 1-click Demo CTAs for judges and visitors */}
          <div className="flex flex-wrap items-center gap-3 pt-1">
            <Link href="/brand" className="btn btn-accent">
              <Sparkles className="h-4 w-4" aria-hidden="true" />
              Try Demo as Brand (URL → Brief)
              <ArrowRight className="h-4 w-4" aria-hidden="true" />
            </Link>
            <Link href="/deliverables" className="btn btn-primary">
              <Video className="h-4 w-4" aria-hidden="true" />
              Test AI Video Reviewer
            </Link>
            <Link href="/creators" className="btn btn-secondary">
              Browse Portfolios
            </Link>
          </div>

          {/* Core business guarantees */}
          <dl className="grid grid-cols-3 gap-4 pt-4 border-t border-line max-w-xl">
            <div>
              <dt className="text-xs text-ink-muted">UGC videos from</dt>
              <dd className="font-display text-2xl font-extrabold text-ink">
                $35 USD
              </dd>
            </div>
            <div>
              <dt className="text-xs text-ink-muted">Weekly review window</dt>
              <dd className="font-display text-2xl font-extrabold text-ink">
                48 hrs
              </dd>
            </div>
            <div>
              <dt className="text-xs text-ink-muted">Creator replacement</dt>
              <dd className="font-display text-2xl font-extrabold text-ink">
                72 hrs
              </dd>
            </div>
          </dl>
        </div>

        {/* Right visual stack: Creator cards + Weekly Protected Cycle */}
        <div className="lg:col-span-5 space-y-4">
          {catalog.source === "demo" && (
            <p className="text-xs font-semibold text-ink-muted">Demo profiles</p>
          )}
          {catalog.source === "error" ? (
            <CatalogRetry />
          ) : catalog.creators.length === 0 ? (
            <p className="card p-5 text-sm text-ink-muted">No public profiles yet.</p>
          ) : (
            <div className="grid sm:grid-cols-2 lg:grid-cols-1 gap-4">
              {catalog.creators.map((creator) => (
                <Link
                  key={creator.handle}
                  href={`/creator/${creator.handle}`}
                  className="card p-4 hover:border-action transition-colors block shadow-[var(--shadow-float)]"
                >
                  <div className="flex items-start justify-between gap-3">
                    <div>
                      <div className="flex items-center gap-2">
                        <span className="font-display font-bold text-base text-ink">
                          {creator.displayName}
                        </span>
                        <TierBadge tier={creator.tier} />
                      </div>
                      <p className="text-xs text-ink-muted mt-0.5">
                        {creator.location} · {creator.languages.join("/")}
                      </p>
                    </div>
                    <span className="text-xs font-semibold text-action bg-action-tint px-2 py-1 rounded-sm">
                      from ${creator.ugcRateUsd}
                    </span>
                  </div>

                  <div className="grid grid-cols-3 gap-2 mt-3">
                    {creator.featuredClips.slice(0, 3).map((clip) => (
                      <div
                        key={`${creator.handle}-${clip.brand}-${clip.product}`}
                        className={`h-20 rounded-md bg-gradient-to-br ${clip.tone} p-2 flex flex-col justify-between text-[11px] font-medium text-ink`}
                      >
                        <span className="truncate font-semibold">{clip.brand}</span>
                        <span className="bg-white/80 rounded-sm px-1.5 py-0.5 w-fit text-[10px]">
                          {clip.views} views
                        </span>
                      </div>
                    ))}
                  </div>

                  <div className="mt-3 pt-2.5 border-t border-line flex items-center justify-between text-xs text-ink-muted">
                    <span>{creator.completedJobs} verified jobs</span>
                    <span>★ {creator.rating.toFixed(1)}</span>
                    <span>{creator.onTimePct}% on-time</span>
                  </div>
                </Link>
              ))}
            </div>
          )}

          {/* Protected Weekly Cycle Card */}
          <div className="card p-4 bg-ink text-white border-ink">
            <div className="flex items-center justify-between mb-3">
              <div className="flex items-center gap-2">
                <ShieldCheck className="h-4 w-4 text-lime" aria-hidden="true" />
                <span className="font-display font-bold text-sm">
                  Protected Weekly Payout Cycle
                </span>
              </div>
              <span className="text-[11px] text-lime font-semibold">
                Zero unpaid work
              </span>
            </div>
            <div className="space-y-2.5">
              {WEEKLY_CYCLE.map((step) => (
                <div
                  key={step.day}
                  className="flex items-center justify-between gap-2 rounded-md bg-white/10 px-3 py-2 text-xs"
                >
                  <div>
                    <span className="font-semibold text-lime">{step.day}</span>
                    <span className="mx-1.5 text-white/40">·</span>
                    <span className="text-white/95">{step.label}</span>
                  </div>
                  <PayoutChip stage={step.stage} label={step.stageLabel} />
                </div>
              ))}
            </div>
          </div>
        </div>
      </section>

      {/* How it works (4-step value loop) */}
      <section className="space-y-6">
        <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-3">
          <div>
            <p className="text-xs font-semibold uppercase tracking-wider text-action">
              End-to-end workflow
            </p>
            <h2 className="text-2xl sm:text-3xl font-extrabold text-ink mt-1">
              From product URL to verified UGC in 4 steps
            </h2>
          </div>
          <Link href="/brand" className="text-sm font-semibold text-action hover:underline">
            Launch Brand Studio →
          </Link>
        </div>

        <div className="grid sm:grid-cols-2 lg:grid-cols-4 gap-4">
          {[
            {
              icon: Sparkles,
              title: "1. Paste your URL",
              body: "Amazon Bedrock extracts your positioning and drafts a structured brief with 3 scroll-stopping hooks.",
            },
            {
              icon: Layers,
              title: "2. Pick Classic or Canvas",
              body: "Pay per video (Classic UGC) or monthly base + verified views bonus (Canvas) with public tier rates.",
            },
            {
              icon: Video,
              title: "3. AI Deliverable Check",
              body: "Creators upload straight to Amazon S3. Bedrock checks brand mention, #Ad, CTA & audio against the brief.",
            },
            {
              icon: Clock,
              title: "4. Protected Day-9 Payout",
              body: "Brands only pay validated work (48h objection window); creators never chase invoices.",
            },
          ].map(({ icon: Icon, title, body }) => (
            <div key={title} className="card p-5 space-y-2.5">
              <span className="inline-flex h-9 w-9 items-center justify-center rounded-md bg-action-tint text-action">
                <Icon className="h-5 w-5" aria-hidden="true" />
              </span>
              <h3 className="font-display font-bold text-base text-ink">
                {title}
              </h3>
              <p className="text-sm text-ink-muted leading-relaxed">{body}</p>
            </div>
          ))}
        </div>
      </section>

      {/* Transparent Performance Tiers */}
      <section className="space-y-6">
        <div>
          <p className="text-xs font-semibold uppercase tracking-wider text-action">
            Performance-based pricing — never follower vanity
          </p>
          <h2 className="text-2xl sm:text-3xl font-extrabold text-ink mt-1">
            Transparent creator tiers where leveling up drops fees to 0%
          </h2>
        </div>

        <div className="card overflow-x-auto">
          <table className="w-full text-left text-sm">
            <thead className="bg-subtle text-xs uppercase text-ink-muted border-b border-line">
              <tr>
                <th className="px-4 py-3 font-semibold">Tier</th>
                <th className="px-4 py-3 font-semibold">Classic UGC / video</th>
                <th className="px-4 py-3 font-semibold">Canvas / month</th>
                <th className="px-4 py-3 font-semibold">Creator fee</th>
                <th className="px-4 py-3 font-semibold">Qualification</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-line">
              {(["bronze", "silver", "gold"] as const).map((key) => {
                const row = TIER_SPECS[key];
                return (
                  <tr key={key} className="hover:bg-canvas/60">
                    <td className="px-4 py-3.5">
                      <TierBadge tier={row.tier} />
                    </td>
                    <td className="px-4 py-3.5 font-semibold text-ink">
                      ${row.ugcStandardUsd}{" "}
                      <span className="text-xs font-normal text-ink-muted">
                        ({row.ugcBandUsd})
                      </span>
                    </td>
                    <td className="px-4 py-3.5 font-semibold text-ink">
                      ${row.canvasBaseUsd}{" "}
                      <span className="text-xs font-normal text-ink-muted">
                        + ${row.canvasCpmUsd}/1k views
                      </span>
                    </td>
                    <td className="px-4 py-3.5">
                      <span
                        className={`font-semibold ${
                          row.creatorFeePct === 0 ? "text-paid" : "text-ink"
                        }`}
                      >
                        {row.creatorFeePct}%
                      </span>
                      {row.creatorFeePct === 0 && (
                        <span className="ml-1.5 text-xs bg-paid-bg text-paid px-1.5 py-0.5 rounded-sm font-medium">
                          Keeps 100%
                        </span>
                      )}
                    </td>
                    <td className="px-4 py-3.5 text-ink-muted">
                      {row.requirement}
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      </section>

      {/* Brand SaaS Plans */}
      <section className="space-y-6">
        <div>
          <p className="text-xs font-semibold uppercase tracking-wider text-action">
            Commercial model
          </p>
          <h2 className="text-2xl sm:text-3xl font-extrabold text-ink mt-1">
            Brand subscription + 10% flat campaign fee
          </h2>
        </div>

        <div className="grid md:grid-cols-3 gap-4">
          {BRAND_PLANS.map((plan) => (
            <div
              key={plan.name}
              className={`card p-6 flex flex-col justify-between gap-4 ${
                plan.featured
                  ? "border-action ring-2 ring-action/15"
                  : ""
              }`}
            >
              <div>
                <div className="flex items-center justify-between">
                  <h3 className="font-display font-bold text-lg text-ink">
                    {plan.name}
                  </h3>
                  {plan.featured && (
                    <span className="rounded-sm bg-lime px-2 py-0.5 text-xs font-semibold text-ink">
                      Most popular
                    </span>
                  )}
                </div>
                <div className="mt-3 flex items-baseline gap-1">
                  <span className="font-display text-3xl font-extrabold text-ink">
                    {plan.priceUsd}
                  </span>
                  <span className="text-sm text-ink-muted">{plan.cadence}</span>
                </div>
                <p className="mt-3 text-sm text-ink-body">{plan.summary}</p>
              </div>
              <ul className="space-y-1.5 text-xs text-ink-muted pt-3 border-t border-line">
                <li className="flex items-center gap-1.5">
                  <CheckCircle2 className="h-3.5 w-3.5 text-paid shrink-0" />
                  Classic UGC + Canvas campaigns included
                </li>
                <li className="flex items-center gap-1.5">
                  <CheckCircle2 className="h-3.5 w-3.5 text-paid shrink-0" />
                  Amazon Bedrock brief generator & video compliance checks
                </li>
              </ul>
            </div>
          ))}
        </div>
      </section>
    </div>
  );
}
