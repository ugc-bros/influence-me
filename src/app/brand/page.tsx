"use client";

import { useState } from "react";
import Link from "next/link";
import {
  Sparkles,
  CheckCircle2,
  XCircle,
  Loader2,
  ShieldCheck,
  ArrowRight,
  Globe,
} from "lucide-react";
import {
  calculatePayoutBreakdown,
  TIER_SPECS,
  type CampaignFormat,
  type CreatorTier,
  type GeneratedBrief,
} from "@/lib/domain";
import { getAmplifyBrowserClient } from "@/lib/amplify-client";
import { TierBadge } from "@/components/UiBadges";

const PRESET_URLS = [
  { label: "Parlate (AI Voice Notes)", url: "https://parlate.app", name: "Parlate" },
  { label: "ScanFlash (Study Scanner)", url: "https://scanflash.app", name: "ScanFlash" },
  { label: "AWS Amplify", url: "https://aws.amazon.com/amplify", name: "AWS Amplify" },
];

export default function BrandStudioPage() {
  const [productUrl, setProductUrl] = useState("https://parlate.app");
  const [brandName, setBrandName] = useState("Parlate");
  const [format, setFormat] = useState<CampaignFormat>("classic_ugc");
  const [tier, setTier] = useState<CreatorTier>("silver");
  const [videoCount, setVideoCount] = useState(4);
  const [goal, setGoal] = useState("Drive mobile app installs with organic UGC demos");
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [brief, setBrief] = useState<GeneratedBrief | null>(null);
  const [saveMessage, setSaveMessage] = useState<string | null>(null);

  const payout = calculatePayoutBreakdown(tier, format, videoCount);

  async function handleGenerate(e: React.FormEvent) {
    e.preventDefault();
    setLoading(true);
    setError(null);
    setSaveMessage(null);

    try {
      const res = await fetch("/api/ai/brief", {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({ productUrl, brandName, format, tier, goal }),
      });
      const data = await res.json();
      if (!res.ok) {
        setError(data.error ?? "Failed to generate brief.");
      } else {
        setBrief(data as GeneratedBrief);
      }
    } catch {
      setError("Network error while contacting the brief generator.");
    } finally {
      setLoading(false);
    }
  }

  async function handleSaveCampaign() {
    if (!brief) return;
    const client = getAmplifyBrowserClient();
    if (!client) {
      setSaveMessage(
        "Demo mode active: campaign brief cached locally. Connect Amplify Gen 3 backend (`aws amplifygen3 local run` or `deploy`) to persist to PostgreSQL 17 with RLS.",
      );
      return;
    }

    const { data: sessionData } = await client.auth.getSession();
    if (!sessionData?.session?.user) {
      setSaveMessage(
        "Sign in on /login to save this campaign to your private RLS-protected PostgreSQL workspace.",
      );
      return;
    }

    const { error: insertError } = await client.from("campaigns").insert({
      title: brief.campaignTitle,
      product_url: productUrl,
      format: brief.format,
      tier: brief.recommendedTier,
      target_duration_sec: brief.targetDurationSec,
      required_mentions: brief.requiredMentions,
      required_disclosure: brief.requiredDisclosure,
      cta: brief.cta,
      brief_json: brief,
      weekly_payout_cents: Math.round(payout.weeklyInstallmentUsd * 100),
      status: "active",
    });

    if (insertError) {
      setSaveMessage(`Could not save campaign: ${insertError.message}`);
    } else {
      setSaveMessage("Saved to AWS Amplify Gen 3 PostgreSQL 17 (RLS owner-scoped).");
    }
  }

  return (
    <div className="mx-auto max-w-6xl px-4 sm:px-6 py-10 space-y-10">
      <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-4">
        <div>
          <span className="inline-flex items-center gap-1.5 rounded-sm bg-action-tint px-2.5 py-1 text-xs font-semibold text-action">
            <Sparkles className="h-3.5 w-3.5" />
            Brand Studio · URL → Amazon Bedrock Brief
          </span>
          <h1 className="text-3xl sm:text-4xl font-extrabold text-ink mt-2">
            Build a UGC campaign brief in 15 seconds
          </h1>
          <p className="text-sm sm:text-base text-ink-muted mt-1 max-w-2xl">
            Paste any app or product URL. Influence.me extracts positioning,
            writes creator-native hooks, sets objective compliance rules, and
            calculates your protected weekly payout breakdown.
          </p>
        </div>
        <Link href="/deliverables" className="btn btn-secondary">
          Next: Test AI Reviewer
          <ArrowRight className="h-4 w-4" />
        </Link>
      </div>

      <div className="grid lg:grid-cols-12 gap-6 items-start">
        {/* Left: Input Form */}
        <form
          onSubmit={handleGenerate}
          className="lg:col-span-5 card p-6 space-y-5"
        >
          <div className="space-y-2">
            <div className="flex items-center justify-between">
              <label
                htmlFor="productUrl"
                className="text-xs font-semibold uppercase tracking-wide text-ink-muted"
              >
                Product or App URL
              </label>
              <span className="text-[11px] text-ink-faint">1-click presets</span>
            </div>
            <div className="flex flex-wrap gap-1.5">
              {PRESET_URLS.map((preset) => (
                <button
                  key={preset.url}
                  type="button"
                  onClick={() => {
                    setProductUrl(preset.url);
                    setBrandName(preset.name);
                  }}
                  className="text-xs rounded-sm border border-line bg-canvas px-2 py-1 hover:border-action text-ink-body cursor-pointer"
                >
                  {preset.label}
                </button>
              ))}
            </div>
            <div className="relative">
              <Globe className="h-4 w-4 text-ink-faint absolute left-3 top-3" />
              <input
                id="productUrl"
                type="url"
                required
                value={productUrl}
                onChange={(e) => setProductUrl(e.target.value)}
                placeholder="https://yourproduct.com"
                className="w-full rounded-md border border-line bg-surface pl-9 pr-3 py-2 text-sm text-ink"
              />
            </div>
          </div>

          <div className="grid grid-cols-2 gap-3">
            <div className="space-y-1.5">
              <label
                htmlFor="brandName"
                className="text-xs font-semibold uppercase tracking-wide text-ink-muted"
              >
                Brand Name
              </label>
              <input
                id="brandName"
                type="text"
                value={brandName}
                onChange={(e) => setBrandName(e.target.value)}
                className="w-full rounded-md border border-line bg-surface px-3 py-2 text-sm text-ink"
              />
            </div>

            <div className="space-y-1.5">
              <label
                htmlFor="format"
                className="text-xs font-semibold uppercase tracking-wide text-ink-muted"
              >
                Campaign Format
              </label>
              <select
                id="format"
                value={format}
                onChange={(e) => setFormat(e.target.value as CampaignFormat)}
                className="w-full rounded-md border border-line bg-surface px-3 py-2 text-sm text-ink"
              >
                <option value="classic_ugc">Classic UGC (per video)</option>
                <option value="canvas">Canvas (30 videos/mo + views)</option>
              </select>
            </div>
          </div>

          <div className="space-y-1.5">
            <span className="text-xs font-semibold uppercase tracking-wide text-ink-muted block">
              Creator Performance Tier
            </span>
            <div className="grid grid-cols-3 gap-2">
              {(["bronze", "silver", "gold"] as const).map((t) => (
                <button
                  key={t}
                  type="button"
                  onClick={() => setTier(t)}
                  className={`rounded-md border p-2.5 text-left transition-colors cursor-pointer ${
                    tier === t
                      ? "border-action bg-action-tint"
                      : "border-line bg-surface hover:border-ink-faint"
                  }`}
                >
                  <TierBadge tier={t} />
                  <p className="text-xs font-semibold text-ink mt-1.5">
                    {format === "canvas"
                      ? `$${TIER_SPECS[t].canvasBaseUsd}/mo`
                      : `$${TIER_SPECS[t].ugcStandardUsd}/vid`}
                  </p>
                  <p className="text-[11px] text-ink-muted">
                    {TIER_SPECS[t].creatorFeePct}% creator fee
                  </p>
                </button>
              ))}
            </div>
          </div>

          {format === "classic_ugc" && (
            <div className="space-y-1.5">
              <div className="flex justify-between text-xs">
                <label
                  htmlFor="videoCount"
                  className="font-semibold uppercase tracking-wide text-ink-muted"
                >
                  Number of Videos
                </label>
                <span className="font-bold text-ink">{videoCount} videos</span>
              </div>
              <input
                id="videoCount"
                type="range"
                min={1}
                max={12}
                value={videoCount}
                onChange={(e) => setVideoCount(Number(e.target.value))}
                className="w-full accent-action"
              />
            </div>
          )}

          <div className="space-y-1.5">
            <label
              htmlFor="goal"
              className="text-xs font-semibold uppercase tracking-wide text-ink-muted"
            >
              Campaign Goal
            </label>
            <textarea
              id="goal"
              rows={2}
              value={goal}
              onChange={(e) => setGoal(e.target.value)}
              className="w-full rounded-md border border-line bg-surface px-3 py-2 text-sm text-ink"
            />
          </div>

          {error && (
            <p className="rounded-md bg-error-bg text-error px-3 py-2 text-xs font-medium">
              {error}
            </p>
          )}

          <button
            type="submit"
            disabled={loading}
            className="btn btn-accent w-full"
          >
            {loading ? (
              <>
                <Loader2 className="h-4 w-4 animate-spin" />
                Generating brief with Amazon Bedrock...
              </>
            ) : (
              <>
                <Sparkles className="h-4 w-4" />
                Generate Campaign Brief
              </>
            )}
          </button>

          {/* Protected Weekly Payment Calculator */}
          <div className="rounded-md bg-canvas border border-line p-4 space-y-2.5 text-xs">
            <div className="flex items-center justify-between">
              <span className="font-display font-bold text-sm text-ink flex items-center gap-1.5">
                <ShieldCheck className="h-4 w-4 text-action" />
                Protected Payout Breakdown
              </span>
              <TierBadge tier={tier} />
            </div>
            <div className="flex justify-between text-ink-body">
              <span>Creator contract base</span>
              <span className="font-semibold">${payout.baseUsd.toFixed(2)}</span>
            </div>
            <div className="flex justify-between text-ink-muted">
              <span>Platform fee (10%) + payment processing (4.5%)</span>
              <span>
                +${(payout.brandFeeUsd + payout.processingUsd).toFixed(2)}
              </span>
            </div>
            <div className="flex justify-between pt-2 border-t border-line font-semibold text-ink text-sm">
              <span>Brand total</span>
              <span>${payout.brandTotalUsd.toFixed(2)} USD</span>
            </div>
            <div className="flex justify-between text-paid font-medium">
              <span>
                Creator receives ({payout.creatorFeePct}% tier fee)
              </span>
              <span>${payout.creatorNetUsd.toFixed(2)} USD</span>
            </div>
            {format === "canvas" && (
              <p className="text-[11px] text-ink-muted pt-1">
                Billed weekly (${payout.weeklyInstallmentUsd}/wk on Day 1) ·
                Validated Day 7 · Released Day 9.
              </p>
            )}
          </div>
        </form>

        {/* Right: Generated Brief Output */}
        <div className="lg:col-span-7">
          {!brief ? (
            <div className="card p-10 text-center space-y-3 border-dashed">
              <span className="inline-flex h-12 w-12 items-center justify-center rounded-md bg-action-tint text-action mx-auto">
                <Sparkles className="h-6 w-6" />
              </span>
              <h2 className="font-display text-xl font-bold text-ink">
                Your AI-generated campaign brief will appear here
              </h2>
              <p className="text-sm text-ink-muted max-w-md mx-auto">
                Click <strong>Generate Campaign Brief</strong> to analyze the
                product URL and build ready-to-shoot creator hooks plus
                objective compliance rules for the AI Video Reviewer.
              </p>
            </div>
          ) : (
            <div className="card p-6 space-y-6">
              <div className="flex flex-wrap items-start justify-between gap-3 pb-4 border-b border-line">
                <div>
                  <div className="flex items-center gap-2">
                    <span className="rounded-sm bg-lime px-2 py-0.5 text-[11px] font-semibold text-ink">
                      {brief.source === "amazon-bedrock"
                        ? `Amazon Bedrock (${brief.modelId})`
                        : "Demo Simulator (Bedrock-ready)"}
                    </span>
                    <TierBadge tier={brief.recommendedTier} />
                  </div>
                  <h2 className="font-display text-2xl font-extrabold text-ink mt-2">
                    {brief.campaignTitle}
                  </h2>
                  <p className="text-sm text-ink-muted mt-1">{brief.valueProp}</p>
                </div>
                <button
                  type="button"
                  onClick={handleSaveCampaign}
                  className="btn btn-primary"
                >
                  Save to Amplify DB
                </button>
              </div>

              {saveMessage && (
                <p className="rounded-md bg-action-tint text-action px-3 py-2 text-xs font-medium">
                  {saveMessage}
                </p>
              )}

              {/* Mandatory Compliance Rubric (passed to AI Video Reviewer) */}
              <div className="grid sm:grid-cols-3 gap-3 text-xs">
                <div className="rounded-md bg-canvas border border-line p-3">
                  <span className="text-ink-muted block">Target Duration</span>
                  <span className="font-display font-bold text-base text-ink">
                    ~{brief.targetDurationSec}s vertical 9:16
                  </span>
                </div>
                <div className="rounded-md bg-canvas border border-line p-3">
                  <span className="text-ink-muted block">Required Disclosure</span>
                  <span className="font-display font-bold text-base text-ink">
                    {brief.requiredDisclosure}
                  </span>
                </div>
                <div className="rounded-md bg-canvas border border-line p-3">
                  <span className="text-ink-muted block">Closing CTA</span>
                  <span className="font-semibold text-ink">{brief.cta}</span>
                </div>
              </div>

              {/* 3 Hooks */}
              <div className="space-y-2.5">
                <h3 className="font-display font-bold text-base text-ink">
                  3 Scroll-Stopping Hooks
                </h3>
                <div className="space-y-2">
                  {brief.hooks.map((hook, idx) => (
                    <div
                      key={idx}
                      className="rounded-md border border-line bg-canvas p-3.5"
                    >
                      <span className="text-xs font-semibold text-action">
                        Hook {idx + 1} · {hook.angle}
                      </span>
                      <p className="text-sm text-ink mt-1 font-medium">
                        {hook.script}
                      </p>
                    </div>
                  ))}
                </div>
              </div>

              {/* Shot list */}
              <div className="space-y-2">
                <h3 className="font-display font-bold text-base text-ink">
                  Shot List
                </h3>
                <ol className="space-y-1.5 text-sm text-ink-body list-decimal list-inside">
                  {brief.shotList.map((shot, idx) => (
                    <li key={idx}>{shot}</li>
                  ))}
                </ol>
              </div>

              {/* Do's and Don'ts */}
              <div className="grid sm:grid-cols-2 gap-4 pt-2 border-t border-line text-xs">
                <div className="space-y-1.5">
                  <span className="font-semibold text-paid flex items-center gap-1">
                    <CheckCircle2 className="h-4 w-4" /> Mandatory Do&apos;s
                  </span>
                  <ul className="space-y-1 text-ink-body">
                    {brief.dosAndDonts.dos.map((d, i) => (
                      <li key={i}>• {d}</li>
                    ))}
                  </ul>
                </div>
                <div className="space-y-1.5">
                  <span className="font-semibold text-error flex items-center gap-1">
                    <XCircle className="h-4 w-4" /> Strict Don&apos;ts
                  </span>
                  <ul className="space-y-1 text-ink-body">
                    {brief.dosAndDonts.donts.map((d, i) => (
                      <li key={i}>• {d}</li>
                    ))}
                  </ul>
                </div>
              </div>
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
