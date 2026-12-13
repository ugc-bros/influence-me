"use client";

import { useState } from "react";
import Link from "next/link";
import {
  Sparkles,
  FolderOpen,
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
} from "@/lib/domain";
import { useAccount, campaignWorkspace, type Account } from "@/lib/use-account";
import { getAmplifyBrowserClient } from "@/lib/amplify-client";
import { makeCampaign, saveCampaign, type Campaign } from "@/lib/campaigns";
import { CampaignBrief } from "@/components/CampaignBrief";
import { OnsetSelect } from "@/components/OnsetSelect";
import { TierBadge } from "@/components/UiBadges";

const PRESET_URLS = [
  { label: "Orbit Notes (sample)", url: "https://orbit-notes.example", name: "Orbit Notes" },
  { label: "Parlate (AI Voice Notes)", url: "https://parlate.app", name: "Parlate" },
  { label: "ScanFlash (Study Scanner)", url: "https://scanflash.app", name: "ScanFlash" },
  { label: "AWS Amplify", url: "https://aws.amazon.com/amplify", name: "AWS Amplify" },
];

export default function BrandStudioPage() {
  const account = useAccount();
  // Keep a guest's draft when they sign in. Clear the form when an owner leaves.
  const id = account.kind === "signed-in" ? account.id : null;
  const [scope, setScope] = useState({ id, version: 0 });
  if (id !== scope.id) {
    setScope({ id, version: scope.version + (scope.id ? 1 : 0) });
  }
  return <Studio key={scope.version} account={account} />;
}

function Studio({ account }: { account: Account }) {
  const [productUrl, setProductUrl] = useState(PRESET_URLS[0].url);
  const [brandName, setBrandName] = useState(PRESET_URLS[0].name);
  const [format, setFormat] = useState<CampaignFormat>("classic_ugc");
  const [tier, setTier] = useState<CreatorTier>("silver");
  const [videoCount, setVideoCount] = useState(4);
  const [goal, setGoal] = useState("Drive mobile app installs with organic UGC demos");
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [draft, setDraft] = useState<Campaign | null>(null);
  const [saveState, setSaveState] = useState<"idle" | "saving" | "saved" | "error">("idle");
  const busy = loading || saveState === "saving";

  function clearDraft() {
    setDraft(null);
    setSaveState("idle");
    setError(null);
  }

  const payout = calculatePayoutBreakdown(tier, format, videoCount);

  async function handleGenerate(e: React.FormEvent) {
    e.preventDefault();
    if (busy) return;
    clearDraft();
    setLoading(true);

    try {
      const session = account.kind === "signed-in" ? await getAmplifyBrowserClient()?.auth.getSession() : null;
      const token = session?.data.session?.access_token;
      const res = await fetch("/api/ai/brief", {
        method: "POST",
        headers: { "content-type": "application/json", ...(token && { Authorization: `Bearer ${token}` }) },
        body: JSON.stringify({ productUrl, brandName, format, tier, goal, videoCount }),
      });
      const data = await res.json();
      if (!res.ok) {
        setError(data.error ?? "Failed to generate brief.");
      } else {
        setDraft(makeCampaign(data, {
          productUrl, goal, videoCount: format === "canvas" ? 30 : videoCount,
          weeklyPayoutCents: Math.round(payout.weeklyInstallmentUsd * 100),
        }));
      }
    } catch {
      setError("Could not generate a complete brief. Please try again.");
    } finally {
      setLoading(false);
    }
  }

  async function handleSaveCampaign() {
    if (!draft || saveState === "saving" || saveState === "saved") return;
    setSaveState("saving");
    try {
      await saveCampaign(campaignWorkspace(account), draft);
      setSaveState("saved");
    } catch {
      setSaveState("error");
    }
  }

  return (
    <div className="mx-auto max-w-6xl px-4 sm:px-6 py-10 space-y-10">
      <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-4">
        <div>
          <span className="inline-flex items-center gap-1.5 rounded-sm bg-action-tint px-2.5 py-1 text-xs font-semibold text-action">
            <Sparkles className="h-3.5 w-3.5" />
            Brand Studio · Campaign planner
          </span>
          <h1 className="text-3xl sm:text-4xl font-extrabold text-ink mt-2">
            Build a UGC campaign brief
          </h1>
          <p className="text-sm sm:text-base text-ink-muted mt-1 max-w-2xl">
            Choose a sample or enter a product URL to draft a brief with three hooks,
            a shot list and a weekly cost estimate. Sample briefs use a local template.
          </p>
        </div>
        <div className="flex flex-wrap gap-2 sm:flex-col shrink-0">
          <Link href="/brand/campaigns" className="btn btn-primary">
            <FolderOpen className="h-4 w-4" /> My campaigns
          </Link>
          <Link href="/deliverables" className="btn btn-secondary">
            Test AI Reviewer <ArrowRight className="h-4 w-4" />
          </Link>
        </div>
      </div>

      <div className="grid lg:grid-cols-12 gap-6 items-start">
        {/* Left: Input Form */}
        <form onSubmit={handleGenerate} onChange={clearDraft} className="lg:col-span-5 min-w-0">
          <fieldset disabled={busy} className="card min-w-0 p-5 sm:p-6 space-y-5">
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
                      clearDraft();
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

            <div className="grid sm:grid-cols-2 gap-3">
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
                <OnsetSelect<CampaignFormat>
                  id="format"
                  label="Campaign format"
                  value={format}
                  onChange={(next) => {
                    if (next === format) return;
                    clearDraft();
                    setFormat(next);
                  }}
                  options={[
                    { value: "classic_ugc", label: "Classic UGC (per video)" },
                    { value: "canvas", label: "Canvas (30 videos/mo + views)" },
                  ]}
                />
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
                    onClick={() => { clearDraft(); setTier(t); }}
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
                  Generating campaign brief…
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
          </fieldset>
        </form>

        {/* Right: Generated Brief Output */}
        <div className="lg:col-span-7 min-w-0">
          {!draft ? (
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
            <CampaignBrief brief={draft.brief_json}>
              <div className="space-y-2">
                {account.kind === "signed-out" ? (
                  <>
                    <Link href="/login" target="_blank" rel="noopener" className="btn btn-primary">Sign in to save campaigns</Link>
                    <p className="text-xs text-ink-muted">After signing in, return to this tab to save your brief.</p>
                  </>
                ) : account.kind === "error" ? (
                  <p role="alert" className="text-error text-sm">Unable to check your session. Reload to try again.</p>
                ) : saveState === "saved" ? (
                  <>
                    <p role="status" className="text-paid font-semibold text-sm">
                      {account.kind === "demo" ? "Demo saved in this browser" : "Saved to your private campaigns"}
                    </p>
                    <Link href={`/brand/campaigns/${draft.id}`} className="btn btn-secondary">
                      Open saved brief <ArrowRight className="h-4 w-4" />
                    </Link>
                  </>
                ) : (
                  <>
                    <button
                      type="button"
                      disabled={saveState === "saving" || account.kind === "loading"}
                      onClick={handleSaveCampaign}
                      className="btn btn-primary"
                    >
                      {saveState === "saving" ? "Saving…" : account.kind === "demo" ? "Save demo in this browser" : "Save campaign"}
                    </button>
                    {account.kind === "demo" && <p className="text-xs text-ink-muted">Anyone using this browser can open saved demos.</p>}
                    {saveState === "error" && (
                      <p role="alert" className="text-sm text-error">
                        {account.kind === "demo" ? "Could not save. Check browser storage and try again." : "Save unconfirmed. Check your session and try again."}
                      </p>
                    )}
                  </>
                )}
              </div>
            </CampaignBrief>
          )}
        </div>
      </div>
    </div>
  );
}
