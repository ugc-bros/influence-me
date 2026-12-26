"use client";

import { useState } from "react";
import Link from "next/link";
import {
  ArrowRight,
  Check,
  CheckCircle2,
  CircleAlert,
  Loader2,
  ShieldCheck,
  Sparkles,
  XCircle,
} from "lucide-react";
import type { DeliverableReviewResult } from "@/lib/domain";
import { PayoutChip } from "@/components/UiBadges";
import {
  Alert,
  ButtonAccentIcon,
  OnsetButton,
  OnsetButtonLink,
} from "@/components/ui";
import styles from "./deliverables.module.css";

const SAMPLE_PRESETS = [
  {
    id: "pass",
    label: "Load Passing Clip (All 5 checks pass)",
    deliverableTitle: "Parlate · Hook A App Walkthrough (9:16)",
    durationSec: 34,
    hasDisclosureOverlay: true,
    hasFaceOnCamera: true,
    audioClear: true,
    transcript:
      "Stop wasting 30 minutes every night rewriting voice notes! Watch what happens when I open Parlate on my phone: I just speak naturally and Parlate formats clean notes in 10 seconds. #Ad Try Parlate free today using the link in my bio.",
  },
  {
    id: "changes",
    label: "Load Non-Compliant Clip (Missing #Ad & Brand Mention)",
    deliverableTitle: "Draft v1 · Missing Disclosure & Brand Name",
    durationSec: 64,
    hasDisclosureOverlay: false,
    hasFaceOnCamera: true,
    audioClear: true,
    transcript:
      "Hey everyone, I found this cool voice dictation tool that helps me organize my study schedule super quickly. I really like how clean the interface looks and I use it almost every day now.",
  },
];

export default function DeliverablesReviewerPage() {
  const [activePreset, setActivePreset] = useState<string>("pass");
  const [brandName, setBrandName] = useState("Parlate");
  const [requiredDisclosure, setRequiredDisclosure] = useState("#Ad");
  const [cta, setCta] = useState("Try Parlate free today. Link in bio.");
  const [targetDurationSec, setTargetDurationSec] = useState(35);

  const [deliverableTitle, setDeliverableTitle] = useState(
    SAMPLE_PRESETS[0].deliverableTitle,
  );
  const [durationSec, setDurationSec] = useState(SAMPLE_PRESETS[0].durationSec);
  const [transcript, setTranscript] = useState(SAMPLE_PRESETS[0].transcript);
  const [hasDisclosureOverlay, setHasDisclosureOverlay] = useState(true);
  const [hasFaceOnCamera, setHasFaceOnCamera] = useState(true);
  const [audioClear, setAudioClear] = useState(true);

  const [reviewing, setReviewing] = useState(false);
  const [review, setReview] = useState<DeliverableReviewResult | null>(null);
  const [decisionStatus, setDecisionStatus] = useState<
    "none" | "approved" | "changes_sent"
  >("none");
  const [error, setError] = useState<string | null>(null);

  function loadPreset(preset: (typeof SAMPLE_PRESETS)[number]) {
    setActivePreset(preset.id);
    setDeliverableTitle(preset.deliverableTitle);
    setDurationSec(preset.durationSec);
    setTranscript(preset.transcript);
    setHasDisclosureOverlay(preset.hasDisclosureOverlay);
    setHasFaceOnCamera(preset.hasFaceOnCamera);
    setAudioClear(preset.audioClear);
    setReview(null);
    setDecisionStatus("none");
  }

  async function handleRunReview(e: React.FormEvent) {
    e.preventDefault();
    setReviewing(true);
    setError(null);
    setDecisionStatus("none");

    try {
      const res = await fetch("/api/ai/review", {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({
          brandName,
          requiredMentions: [brandName],
          requiredDisclosure,
          cta,
          targetDurationSec,
          deliverableTitle,
          durationSec,
          transcript,
          hasDisclosureOverlay,
          hasFaceOnCamera,
          audioClear,
        }),
      });
      const data = await res.json();
      if (!res.ok) {
        setError(data.error ?? "AI review failed.");
      } else {
        setReview(data as DeliverableReviewResult);
      }
    } catch {
      setError("Network error while running AI compliance review.");
    } finally {
      setReviewing(false);
    }
  }

  return (
    <div className={styles.page}>
      <div className={styles.container}>
        <header className={styles.headerRow}>
          <div className={styles.titleBlock}>
            <p className={styles.eyebrow}>
              <span className={styles.eyebrowDot} aria-hidden="true" />
              <span>Reviewer demo</span>
              <span className={styles.eyebrowMuted}>
                · Transcript and form inputs
              </span>
            </p>
            <h1 className={styles.title}>
              Check a sample submission against a brief
            </h1>
            <p className={styles.subtitle}>
              Try the reviewer with a sample below. Demo decisions stay on this
              page. Open My assignments to submit real work or save feedback for
              a creator.
            </p>
          </div>

          <OnsetButtonLink
            href="/deliverables/workspace"
            variant="primary"
            size="md"
            transitionTypes={["nav-forward"]}
          >
            <span>My assignments</span>
            <ButtonAccentIcon>
              <ArrowRight size={16} />
            </ButtonAccentIcon>
          </OnsetButtonLink>
        </header>

        <div className={styles.presetRow}>
          {SAMPLE_PRESETS.map((preset) => {
            const active = activePreset === preset.id;
            return (
              <button
                key={preset.id}
                type="button"
                aria-pressed={active}
                onClick={() => loadPreset(preset)}
                className={[
                  styles.presetButton,
                  active ? styles.presetButtonActive : "",
                ]
                  .filter(Boolean)
                  .join(" ")}
              >
                {preset.id === "pass" ? (
                  <CheckCircle2
                    size={15}
                    className={styles.presetPassIcon}
                    aria-hidden="true"
                  />
                ) : (
                  <CircleAlert
                    size={15}
                    className={styles.presetWarnIcon}
                    aria-hidden="true"
                  />
                )}
                <span>{preset.label}</span>
              </button>
            );
          })}
        </div>

        <div className={styles.workspace}>
          <form onSubmit={handleRunReview} className={styles.formCard}>
            <p className={styles.demoBanner}>
              This demo checks text and declared clip details. For a private
              video upload, open an assigned brief in{" "}
              <Link
                href="/deliverables/workspace"
                transitionTypes={["nav-forward"]}
              >
                My assignments
              </Link>
              .
            </p>

            <div className={styles.twoCol}>
              <div className={styles.field}>
                <label htmlFor="review-brand" className={styles.label}>
                  Campaign Brand
                </label>
                <input
                  id="review-brand"
                  type="text"
                  value={brandName}
                  onChange={(e) => setBrandName(e.target.value)}
                  className={styles.input}
                />
              </div>
              <div className={styles.field}>
                <label htmlFor="review-disclosure" className={styles.label}>
                  Required Disclosure
                </label>
                <input
                  id="review-disclosure"
                  type="text"
                  value={requiredDisclosure}
                  onChange={(e) => setRequiredDisclosure(e.target.value)}
                  className={styles.input}
                />
              </div>
            </div>

            <div className={styles.twoCol}>
              <div className={styles.field}>
                <label htmlFor="review-target-sec" className={styles.label}>
                  Target Duration (sec)
                </label>
                <input
                  id="review-target-sec"
                  type="number"
                  value={targetDurationSec}
                  onChange={(e) => setTargetDurationSec(Number(e.target.value))}
                  className={styles.input}
                />
              </div>
              <div className={styles.field}>
                <label htmlFor="review-clip-sec" className={styles.label}>
                  Clip Duration (sec)
                </label>
                <input
                  id="review-clip-sec"
                  type="number"
                  value={durationSec}
                  onChange={(e) => setDurationSec(Number(e.target.value))}
                  className={styles.input}
                />
              </div>
            </div>

            <div className={styles.field}>
              <label htmlFor="review-cta" className={styles.label}>
                Expected CTA
              </label>
              <input
                id="review-cta"
                type="text"
                value={cta}
                onChange={(e) => setCta(e.target.value)}
                className={styles.input}
              />
            </div>

            <div className={styles.field}>
              <label htmlFor="review-transcript" className={styles.label}>
                Spoken Audio / Deliverable Transcript
              </label>
              <textarea
                id="review-transcript"
                rows={4}
                value={transcript}
                onChange={(e) => setTranscript(e.target.value)}
                className={styles.textarea}
              />
            </div>

            <div className={styles.checkRow}>
              <label
                className={styles.checkPill}
                data-checked={hasDisclosureOverlay ? "true" : undefined}
              >
                <input
                  type="checkbox"
                  checked={hasDisclosureOverlay}
                  onChange={(e) => setHasDisclosureOverlay(e.target.checked)}
                />
                <span>Visible #Ad overlay</span>
              </label>
              <label
                className={styles.checkPill}
                data-checked={hasFaceOnCamera ? "true" : undefined}
              >
                <input
                  type="checkbox"
                  checked={hasFaceOnCamera}
                  onChange={(e) => setHasFaceOnCamera(e.target.checked)}
                />
                <span>Real creator face visible</span>
              </label>
              <label
                className={styles.checkPill}
                data-checked={audioClear ? "true" : undefined}
              >
                <input
                  type="checkbox"
                  checked={audioClear}
                  onChange={(e) => setAudioClear(e.target.checked)}
                />
                <span>Clear speech audio</span>
              </label>
            </div>

            {error && <Alert tone="error">{error}</Alert>}

            <OnsetButton
              type="submit"
              variant="primary"
              size="lg"
              fullWidth
              disabled={reviewing}
            >
              {reviewing ? (
                <>
                  <Loader2
                    size={17}
                    className="animate-spin"
                    aria-hidden="true"
                  />
                  <span>Auditing deliverable against brief...</span>
                </>
              ) : (
                <>
                  <ButtonAccentIcon>
                    <Sparkles size={17} />
                  </ButtonAccentIcon>
                  <span>Run AI Compliance Audit</span>
                </>
              )}
            </OnsetButton>
          </form>

          <div>
            {!review ? (
              <section className={styles.emptyCard}>
                <span className={styles.emptyIcon} aria-hidden="true">
                  <ShieldCheck size={24} />
                </span>
                <h2>Ready to audit deliverable</h2>
                <p>
                  Run the audit on a sample or enter your own transcript to see
                  how the simulator checks a submission against the sample
                  brief.
                </p>
                <div className={styles.emptyFeatures}>
                  <span className={styles.emptyPill}>
                    Disclosure &amp; brand mention
                  </span>
                  <span className={styles.emptyPill}>
                    Duration &amp; closing CTA
                  </span>
                  <span className={styles.emptyPill}>
                    1-click human sign-off
                  </span>
                </div>
              </section>
            ) : (
              <section className={styles.reportCard} aria-live="polite">
                <div className={styles.scoreBanner}>
                  <div className={styles.bannerTop}>
                    <div className={styles.bannerBadges}>
                      <span
                        className={
                          review.verdict === "ai_approved"
                            ? styles.verdictPass
                            : styles.verdictChanges
                        }
                      >
                        {review.verdict === "ai_approved"
                          ? "SAMPLE CHECKS PASSED"
                          : "CHANGES REQUESTED"}
                      </span>
                      <span className={styles.sourceText}>
                        {review.source === "amazon-bedrock"
                          ? `Bedrock (${review.modelId})`
                          : "Demo Simulator"}
                      </span>
                    </div>
                    <PayoutChip
                      stage={
                        decisionStatus === "approved"
                          ? "scheduled"
                          : "pending_release"
                      }
                      label={
                        decisionStatus === "approved"
                          ? "Simulated payout"
                          : "Pending release"
                      }
                    />
                  </div>

                  <div className={styles.scoreRow}>
                    <h2 className={styles.scoreTitle}>
                      Compliance Score: {review.score}/100
                    </h2>
                  </div>

                  <div className={styles.scoreBarTrack} aria-hidden="true">
                    <div
                      className={
                        review.verdict === "ai_approved"
                          ? styles.scoreBarFillPass
                          : styles.scoreBarFillWarn
                      }
                      style={{
                        width: `${Math.max(4, Math.min(100, review.score))}%`,
                      }}
                    />
                  </div>

                  <p className={styles.summaryText}>{review.summary}</p>
                </div>

                <div className={styles.reportBody}>
                  <div className={styles.checksList}>
                    {review.checks.map((check) => (
                      <div
                        key={check.id}
                        className={[
                          styles.checkCard,
                          !check.passed ? styles.checkCardFail : "",
                        ]
                          .filter(Boolean)
                          .join(" ")}
                      >
                        {check.passed ? (
                          <CheckCircle2
                            size={19}
                            className={styles.checkIconPass}
                            aria-hidden="true"
                          />
                        ) : (
                          <XCircle
                            size={19}
                            className={styles.checkIconFail}
                            aria-hidden="true"
                          />
                        )}
                        <div className={styles.checkContent}>
                          <p className={styles.checkLabel}>{check.label}</p>
                          <p className={styles.checkEvidence}>
                            {check.evidence}
                          </p>
                        </div>
                      </div>
                    ))}
                  </div>

                  <div className={styles.decisionBar}>
                    <OnsetButton
                      type="button"
                      variant="primary"
                      size="md"
                      fullWidth
                      onClick={() => setDecisionStatus("approved")}
                    >
                      <span>Simulate approval</span>
                      <ButtonAccentIcon>
                        <Check size={16} />
                      </ButtonAccentIcon>
                    </OnsetButton>
                    <OnsetButton
                      type="button"
                      variant="secondary"
                      size="md"
                      fullWidth
                      onClick={() => setDecisionStatus("changes_sent")}
                    >
                      Simulate changes
                    </OnsetButton>
                  </div>

                  {decisionStatus === "approved" && (
                    <Alert tone="success">
                      Sample approved. No payment was scheduled.
                    </Alert>
                  )}
                  {decisionStatus === "changes_sent" && (
                    <Alert tone="warning">
                      Sample changes requested. Nothing was sent to a creator.
                    </Alert>
                  )}
                </div>
              </section>
            )}
          </div>
        </div>
      </div>
    </div>
  );
}
