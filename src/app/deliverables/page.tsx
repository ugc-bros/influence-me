"use client";

import { useState } from "react";
import Link from "next/link";
import {
  Video,
  CheckCircle2,
  XCircle,
  Loader2,
  Sparkles,
  ShieldCheck,
} from "lucide-react";
import type { DeliverableReviewResult } from "@/lib/domain";
import { PayoutChip } from "@/components/UiBadges";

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
    <div className="mx-auto max-w-6xl px-4 sm:px-6 py-10 space-y-8">
      <div>
        <span className="inline-flex items-center gap-1.5 rounded-sm bg-lime px-2.5 py-1 text-xs font-semibold text-ink">
          <Video className="h-3.5 w-3.5" />
          Reviewer demo · Transcript and form inputs
        </span>
        <h1 className="text-3xl sm:text-4xl font-extrabold text-ink mt-2">
          Check a sample submission against a brief
        </h1>
        <p className="text-sm sm:text-base text-ink-muted mt-1 max-w-3xl">
          Try the reviewer with a sample below. Demo decisions stay on this page.
          Open My assignments to submit real work or save feedback for a creator.
        </p>
        <Link href="/deliverables/workspace" className="btn btn-primary mt-4">My assignments</Link>
      </div>

      {/* 1-click sample buttons */}
      <div className="flex flex-wrap gap-2">
        {SAMPLE_PRESETS.map((preset) => (
          <button
            key={preset.id}
            type="button"
            onClick={() => loadPreset(preset)}
            className="btn btn-secondary min-h-9 px-3 py-1.5 text-xs"
          >
            {preset.label}
          </button>
        ))}
      </div>

      <div className="grid lg:grid-cols-12 gap-6 items-start">
        <form
          onSubmit={handleRunReview}
          className="lg:col-span-6 card p-6 space-y-5"
        >
          <p className="rounded-md border border-line bg-canvas p-4 text-sm text-ink-muted">
            This demo checks text and declared clip details. For a private video upload,
            open an assigned brief in <Link href="/deliverables/workspace" className="font-semibold text-action">My assignments</Link>.
          </p>

          <div className="grid grid-cols-2 gap-3">
            <div className="space-y-1">
              <label className="text-xs font-semibold uppercase text-ink-muted">
                Campaign Brand
              </label>
              <input
                type="text"
                value={brandName}
                onChange={(e) => setBrandName(e.target.value)}
                className="w-full rounded-md border border-line bg-surface px-3 py-2 text-sm"
              />
            </div>
            <div className="space-y-1">
              <label className="text-xs font-semibold uppercase text-ink-muted">
                Required Disclosure
              </label>
              <input
                type="text"
                value={requiredDisclosure}
                onChange={(e) => setRequiredDisclosure(e.target.value)}
                className="w-full rounded-md border border-line bg-surface px-3 py-2 text-sm"
              />
            </div>
          </div>

          <div className="grid grid-cols-2 gap-3">
            <div className="space-y-1">
              <label className="text-xs font-semibold uppercase text-ink-muted">
                Target Duration (sec)
              </label>
              <input
                type="number"
                value={targetDurationSec}
                onChange={(e) => setTargetDurationSec(Number(e.target.value))}
                className="w-full rounded-md border border-line bg-surface px-3 py-2 text-sm"
              />
            </div>
            <div className="space-y-1">
              <label className="text-xs font-semibold uppercase text-ink-muted">
                Clip Duration (sec)
              </label>
              <input
                type="number"
                value={durationSec}
                onChange={(e) => setDurationSec(Number(e.target.value))}
                className="w-full rounded-md border border-line bg-surface px-3 py-2 text-sm"
              />
            </div>
          </div>

          <div className="space-y-1">
            <label className="text-xs font-semibold uppercase text-ink-muted">
              Expected CTA
            </label>
            <input
              type="text"
              value={cta}
              onChange={(e) => setCta(e.target.value)}
              className="w-full rounded-md border border-line bg-surface px-3 py-2 text-sm"
            />
          </div>

          <div className="space-y-1">
            <label className="text-xs font-semibold uppercase text-ink-muted">
              Spoken Audio / Deliverable Transcript
            </label>
            <textarea
              rows={4}
              value={transcript}
              onChange={(e) => setTranscript(e.target.value)}
              className="w-full rounded-md border border-line bg-surface px-3 py-2 text-sm"
            />
          </div>

          <div className="flex flex-wrap gap-4 text-xs text-ink-body">
            <label className="inline-flex items-center gap-1.5 cursor-pointer">
              <input
                type="checkbox"
                checked={hasDisclosureOverlay}
                onChange={(e) => setHasDisclosureOverlay(e.target.checked)}
                className="accent-action"
              />
              Visible #Ad overlay
            </label>
            <label className="inline-flex items-center gap-1.5 cursor-pointer">
              <input
                type="checkbox"
                checked={hasFaceOnCamera}
                onChange={(e) => setHasFaceOnCamera(e.target.checked)}
                className="accent-action"
              />
              Real creator face visible
            </label>
            <label className="inline-flex items-center gap-1.5 cursor-pointer">
              <input
                type="checkbox"
                checked={audioClear}
                onChange={(e) => setAudioClear(e.target.checked)}
                className="accent-action"
              />
              Clear speech audio
            </label>
          </div>

          {error && (
            <p className="rounded-md bg-error-bg text-error px-3 py-2 text-xs font-medium">
              {error}
            </p>
          )}

          <button
            type="submit"
            disabled={reviewing}
            className="btn btn-accent w-full"
          >
            {reviewing ? (
              <>
                <Loader2 className="h-4 w-4 animate-spin" />
                Auditing deliverable against brief...
              </>
            ) : (
              <>
                <Sparkles className="h-4 w-4" />
                Run AI Compliance Audit
              </>
            )}
          </button>
        </form>

        {/* Right: Structured AI Compliance Report */}
        <div className="lg:col-span-6">
          {!review ? (
            <div className="card p-10 text-center space-y-3 border-dashed">
              <span className="inline-flex h-12 w-12 items-center justify-center rounded-md bg-action-tint text-action mx-auto">
                <ShieldCheck className="h-6 w-6" />
              </span>
              <h2 className="font-display text-xl font-bold text-ink">
                Ready to audit deliverable
              </h2>
              <p className="text-sm text-ink-muted max-w-md mx-auto">
                Run the audit on a sample or enter your own transcript to see
                how the simulator checks a transcript against the sample brief.
              </p>
            </div>
          ) : (
            <div className="card p-6 space-y-5">
              <div className="flex flex-wrap items-start justify-between gap-3 pb-4 border-b border-line">
                <div>
                  <div className="flex items-center gap-2">
                    <span
                      className={`rounded-sm px-2.5 py-0.5 text-xs font-bold ${
                        review.verdict === "ai_approved"
                          ? "bg-paid-bg text-paid"
                          : "bg-pending-bg text-pending"
                      }`}
                    >
                      {review.verdict === "ai_approved"
                        ? "SAMPLE CHECKS PASSED"
                        : "CHANGES REQUESTED"}
                    </span>
                    <span className="text-xs text-ink-muted">
                      {review.source === "amazon-bedrock"
                        ? `Bedrock (${review.modelId})`
                        : "Demo Simulator"}
                    </span>
                  </div>
                  <h2 className="font-display text-2xl font-extrabold text-ink mt-2">
                    Compliance Score: {review.score}/100
                  </h2>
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

              <p className="text-sm text-ink-body">{review.summary}</p>

              {/* Rubric items */}
              <div className="space-y-2.5">
                {review.checks.map((check) => (
                  <div
                    key={check.id}
                    className={`rounded-md border p-3.5 flex items-start gap-3 ${
                      check.passed
                        ? "border-line bg-canvas"
                        : "border-error/30 bg-error-bg/40"
                    }`}
                  >
                    {check.passed ? (
                      <CheckCircle2 className="h-5 w-5 text-paid shrink-0 mt-0.5" />
                    ) : (
                      <XCircle className="h-5 w-5 text-error shrink-0 mt-0.5" />
                    )}
                    <div className="text-xs space-y-0.5">
                      <p className="font-semibold text-sm text-ink">
                        {check.label}
                      </p>
                      <p className="text-ink-body">{check.evidence}</p>
                    </div>
                  </div>
                ))}
              </div>

              {/* 1-Click Human Sign-off */}
              <div className="pt-3 border-t border-line flex flex-wrap items-center gap-3">
                <button
                  type="button"
                  onClick={() => setDecisionStatus("approved")}
                  className="btn btn-accent flex-1"
                >
                  Simulate approval
                </button>
                <button
                  type="button"
                  onClick={() => setDecisionStatus("changes_sent")}
                  className="btn btn-secondary flex-1"
                >
                  Simulate changes
                </button>
              </div>

              {decisionStatus === "approved" && (
                <p className="rounded-md bg-paid-bg text-paid px-3 py-2 text-xs font-semibold">
                  Sample approved. No payment was scheduled.
                </p>
              )}
              {decisionStatus === "changes_sent" && (
                <p className="rounded-md bg-pending-bg text-pending px-3 py-2 text-xs font-semibold">
                  Sample changes requested. Nothing was sent to a creator.
                </p>
              )}
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
