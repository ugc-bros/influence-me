"use client";

import { useState } from "react";
import {
  ArrowRight,
  FolderOpen,
  Globe,
  Loader2,
  ShieldCheck,
  Sparkles,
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
import {
  Alert,
  ButtonAccentIcon,
  OnsetButton,
  OnsetButtonLink,
} from "@/components/ui";
import styles from "./brand.module.css";

const PRESET_URLS = [
  {
    label: "Orbit Notes",
    url: "https://orbit-notes.example",
    name: "Orbit Notes",
  },
  { label: "Parlate", url: "https://parlate.app", name: "Parlate" },
  { label: "ScanFlash", url: "https://scanflash.app", name: "ScanFlash" },
  {
    label: "AWS Amplify",
    url: "https://aws.amazon.com/amplify",
    name: "AWS Amplify",
  },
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
  const [goal, setGoal] = useState(
    "Drive mobile app installs with organic UGC demos",
  );
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [draft, setDraft] = useState<Campaign | null>(null);
  const [saveState, setSaveState] = useState<
    "idle" | "saving" | "saved" | "error"
  >("idle");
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
      const session =
        account.kind === "signed-in"
          ? await getAmplifyBrowserClient()?.auth.getSession()
          : null;
      const token = session?.data.session?.access_token;
      const res = await fetch("/api/ai/brief", {
        method: "POST",
        headers: {
          "content-type": "application/json",
          ...(token && { Authorization: `Bearer ${token}` }),
        },
        body: JSON.stringify({
          productUrl,
          brandName,
          format,
          tier,
          goal,
          videoCount,
        }),
      });
      const data = await res.json();
      if (!res.ok) {
        setError(data.error ?? "Failed to generate brief.");
      } else {
        setDraft(
          makeCampaign(data, {
            productUrl,
            goal,
            videoCount: format === "canvas" ? 30 : videoCount,
            weeklyPayoutCents: Math.round(payout.weeklyInstallmentUsd * 100),
          }),
        );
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
    <div className={styles.page}>
      <div className={styles.container}>
        <header className={styles.headerRow}>
          <div className={styles.titleBlock}>
            <p className={styles.eyebrow}>
              <span className={styles.eyebrowDot} aria-hidden="true" />
              <span>Brand Studio</span>
              <span className={styles.eyebrowMuted}>· Campaign planner</span>
            </p>
            <h1 className={styles.title}>Build a UGC campaign brief</h1>
            <p className={styles.subtitle}>
              Choose a sample or enter a product URL to draft a brief with three
              hooks, a shot list, and a weekly cost estimate. Sample briefs use
              a local template.
            </p>
          </div>

          <div className={styles.headerActions}>
            <OnsetButtonLink
              href="/brand/campaigns"
              variant="primary"
              size="md"
              transitionTypes={["nav-forward"]}
            >
              <ButtonAccentIcon>
                <FolderOpen size={16} />
              </ButtonAccentIcon>
              <span>My campaigns</span>
            </OnsetButtonLink>
            <OnsetButtonLink
              href="/deliverables"
              variant="secondary"
              size="md"
              transitionTypes={["nav-forward"]}
            >
              <span>Test AI Reviewer</span>
              <ArrowRight size={15} aria-hidden="true" />
            </OnsetButtonLink>
          </div>
        </header>

        <div className={styles.workspace}>
          <div className={styles.leftColumn}>
            <form onSubmit={handleGenerate} onChange={clearDraft}>
              <fieldset disabled={busy} className={styles.formCard}>
                <div className={styles.fieldGroup}>
                  <div className={styles.fieldHeader}>
                    <label htmlFor="productUrl" className={styles.fieldLabel}>
                      Product or App URL
                    </label>
                    <span className={styles.fieldHint}>1-click presets</span>
                  </div>
                  <div className={styles.presetRow}>
                    {PRESET_URLS.map((preset) => {
                      const active = productUrl === preset.url;
                      return (
                        <button
                          key={preset.url}
                          type="button"
                          onClick={() => {
                            clearDraft();
                            setProductUrl(preset.url);
                            setBrandName(preset.name);
                          }}
                          className={[
                            styles.presetChip,
                            active ? styles.presetChipActive : "",
                          ]
                            .filter(Boolean)
                            .join(" ")}
                        >
                          {preset.label}
                        </button>
                      );
                    })}
                  </div>
                  <div className={styles.inputWrap}>
                    <Globe
                      size={16}
                      className={styles.inputIcon}
                      aria-hidden="true"
                    />
                    <input
                      id="productUrl"
                      type="url"
                      required
                      value={productUrl}
                      onChange={(e) => setProductUrl(e.target.value)}
                      placeholder="https://yourproduct.com"
                      className={`${styles.input} ${styles.inputWithIcon}`}
                    />
                  </div>
                </div>

                <div className={styles.twoCol}>
                  <div className={styles.fieldGroup}>
                    <label htmlFor="brandName" className={styles.fieldLabel}>
                      Brand Name
                    </label>
                    <input
                      id="brandName"
                      type="text"
                      value={brandName}
                      onChange={(e) => setBrandName(e.target.value)}
                      className={styles.input}
                    />
                  </div>

                  <div className={styles.fieldGroup}>
                    <label htmlFor="format" className={styles.fieldLabel}>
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
                        {
                          value: "canvas",
                          label: "Canvas (30 videos/mo + views)",
                        },
                      ]}
                    />
                  </div>
                </div>

                <div className={styles.fieldGroup}>
                  <span className={styles.fieldLabel}>
                    Creator Performance Tier
                  </span>
                  <div className={styles.tierGrid}>
                    {(["bronze", "silver", "gold"] as const).map((t) => {
                      const active = tier === t;
                      return (
                        <button
                          key={t}
                          type="button"
                          aria-pressed={active}
                          onClick={() => {
                            clearDraft();
                            setTier(t);
                          }}
                          className={[
                            styles.tierCard,
                            active ? styles.tierCardActive : "",
                          ]
                            .filter(Boolean)
                            .join(" ")}
                        >
                          <TierBadge tier={t} />
                          <span className={styles.tierRate}>
                            {format === "canvas"
                              ? `$${TIER_SPECS[t].canvasBaseUsd}/mo`
                              : `$${TIER_SPECS[t].ugcStandardUsd}/vid`}
                          </span>
                          <span className={styles.tierFee}>
                            {TIER_SPECS[t].creatorFeePct}% creator fee
                          </span>
                        </button>
                      );
                    })}
                  </div>
                </div>

                {format === "classic_ugc" && (
                  <div className={styles.fieldGroup}>
                    <div className={styles.fieldHeader}>
                      <label htmlFor="videoCount" className={styles.fieldLabel}>
                        Number of Videos
                      </label>
                      <span className={styles.countPill}>
                        {videoCount} {videoCount === 1 ? "video" : "videos"}
                      </span>
                    </div>
                    <input
                      id="videoCount"
                      type="range"
                      min={1}
                      max={12}
                      value={videoCount}
                      onChange={(e) => setVideoCount(Number(e.target.value))}
                      className={styles.range}
                    />
                  </div>
                )}

                <div className={styles.fieldGroup}>
                  <label htmlFor="goal" className={styles.fieldLabel}>
                    Campaign Goal
                  </label>
                  <textarea
                    id="goal"
                    rows={2}
                    value={goal}
                    onChange={(e) => setGoal(e.target.value)}
                    className={styles.textarea}
                  />
                </div>

                {error && <Alert tone="error">{error}</Alert>}

                <OnsetButton
                  type="submit"
                  variant="primary"
                  size="lg"
                  fullWidth
                  disabled={loading}
                >
                  {loading ? (
                    <>
                      <Loader2
                        size={17}
                        className="animate-spin"
                        aria-hidden="true"
                      />
                      <span>Generating campaign brief...</span>
                    </>
                  ) : (
                    <>
                      <ButtonAccentIcon>
                        <Sparkles size={17} />
                      </ButtonAccentIcon>
                      <span>Generate Campaign Brief</span>
                    </>
                  )}
                </OnsetButton>
              </fieldset>
            </form>

            <section className={styles.payoutCard} aria-label="Payout breakdown">
              <div className={styles.payoutHeader}>
                <span className={styles.payoutTitle}>
                  <ShieldCheck size={18} aria-hidden="true" />
                  <span>Protected Payout Breakdown</span>
                </span>
                <TierBadge tier={tier} />
              </div>

              <div className={styles.payoutRows}>
                <div className={styles.payoutRow}>
                  <span>Creator contract base</span>
                  <strong>${payout.baseUsd.toFixed(2)}</strong>
                </div>
                <div className={styles.payoutRow}>
                  <span>Platform fee (10%) + processing (4.5%)</span>
                  <span>
                    +${(payout.brandFeeUsd + payout.processingUsd).toFixed(2)}
                  </span>
                </div>
                <div className={`${styles.payoutRow} ${styles.payoutTotal}`}>
                  <span>Brand total</span>
                  <span>${payout.brandTotalUsd.toFixed(2)} USD</span>
                </div>
                <div className={`${styles.payoutRow} ${styles.payoutCreator}`}>
                  <span>
                    Creator receives ({payout.creatorFeePct}% tier fee)
                  </span>
                  <span>${payout.creatorNetUsd.toFixed(2)} USD</span>
                </div>
              </div>

              {format === "canvas" && (
                <p className={styles.payoutNote}>
                  Billed weekly (${payout.weeklyInstallmentUsd}/wk on Day 1) ·
                  Validated Day 7 · Released Day 9.
                </p>
              )}
            </section>
          </div>

          <div className={styles.rightColumn}>
            {!draft ? (
              <section className={styles.emptyCard}>
                <span className={styles.emptyIcon} aria-hidden="true">
                  <Sparkles size={24} />
                </span>
                <h2>Your AI-generated campaign brief will appear here</h2>
                <p>
                  Click <strong>Generate Campaign Brief</strong> to analyze the
                  product URL and build ready-to-shoot creator hooks plus
                  objective compliance rules for the AI Video Reviewer.
                </p>
                <div className={styles.emptyFeatures}>
                  <span className={styles.emptyPill}>3 scroll-stopping hooks</span>
                  <span className={styles.emptyPill}>Shot list &amp; disclosure</span>
                  <span className={styles.emptyPill}>Bedrock review rubric</span>
                </div>
              </section>
            ) : (
              <CampaignBrief brief={draft.brief_json}>
                <div className={styles.saveSlot}>
                  {account.kind === "signed-out" ? (
                    <>
                      <OnsetButtonLink
                        href="/login"
                        target="_blank"
                        rel="noopener"
                        variant="primary"
                        size="md"
                      >
                        Sign in to save campaigns
                      </OnsetButtonLink>
                      <p className={styles.saveHint}>
                        After signing in, return to this tab to save your brief.
                      </p>
                    </>
                  ) : account.kind === "error" ? (
                    <Alert tone="error">
                      Unable to check your session. Reload to try again.
                    </Alert>
                  ) : saveState === "saved" ? (
                    <>
                      <p role="status" className={styles.saveSuccess}>
                        {account.kind === "demo"
                          ? "Demo saved in this browser"
                          : "Saved to your private campaigns"}
                      </p>
                      <OnsetButtonLink
                        href={`/brand/campaigns/${draft.id}`}
                        variant="secondary"
                        size="md"
                        transitionTypes={["nav-forward"]}
                      >
                        <span>Open saved brief</span>
                        <ArrowRight size={15} aria-hidden="true" />
                      </OnsetButtonLink>
                    </>
                  ) : (
                    <>
                      <OnsetButton
                        type="button"
                        variant="primary"
                        size="md"
                        disabled={
                          saveState === "saving" || account.kind === "loading"
                        }
                        onClick={handleSaveCampaign}
                      >
                        {saveState === "saving"
                          ? "Saving..."
                          : account.kind === "demo"
                            ? "Save demo in this browser"
                            : "Save campaign"}
                      </OnsetButton>
                      {account.kind === "demo" && (
                        <p className={styles.saveHint}>
                          Anyone using this browser can open saved demos.
                        </p>
                      )}
                      {saveState === "error" && (
                        <Alert tone="error">
                          {account.kind === "demo"
                            ? "Could not save. Check browser storage and try again."
                            : "Save unconfirmed. Check your session and try again."}
                        </Alert>
                      )}
                    </>
                  )}
                </div>
              </CampaignBrief>
            )}
          </div>
        </div>
      </div>
    </div>
  );
}
