"use client";

import { useState } from "react";
import {
  Video,
  UploadCloud,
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
  const [cta, setCta] = useState("Try Parlate free today — link in bio");
  const [targetDurationSec, setTargetDurationSec] = useState(35);

  const [deliverableTitle, setDeliverableTitle] = useState(
    SAMPLE_PRESETS[0].deliverableTitle,
  );
  const [durationSec, setDurationSec] = useState(SAMPLE_PRESETS[0].durationSec);
  const [transcript, setTranscript] = useState(SAMPLE_PRESETS[0].transcript);
  const [hasDisclosureOverlay, setHasDisclosureOverlay] = useState(true);
  const [hasFaceOnCamera, setHasFaceOnCamera] = useState(true);
  const [audioClear, setAudioClear] = useState(true);

  const [s3Key, setS3Key] = useState<string | null>(null);
  const [uploadStatus, setUploadStatus] = useState<string | null>(null);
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

  async function handleFileSelect(e: React.ChangeEvent<HTMLInputElement>) {
    const file = e.target.files?.[0];
    if (!file) return;

    setUploadStatus("Requesting Amazon S3 presigned upload URL...");
    setError(null);

    try {
      const presignRes = await fetch("/api/storage/presign", {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({
          contentType: file.type || "video/mp4",
          fileSizeBytes: file.size,
        }),
      });
      const presign = await presignRes.json();
      if (!presignRes.ok) {
        setError(presign.error ?? "Upload check failed.");
        setUploadStatus(null);
        return;
      }

      if (presign.mode === "s3" && presign.uploadUrl) {
        const putRes = await fetch(presign.uploadUrl, {
          method: "PUT",
          headers: { "content-type": file.type || "video/mp4" },
          body: file,
        });
        if (!putRes.ok) {
          throw new Error("S3 direct upload failed.");
        }
        setS3Key(presign.key);
        setUploadStatus(`Uploaded directly to Amazon S3 (${presign.key})`);
      } else {
        setS3Key(presign.key);
        setUploadStatus(
          `Prepared local upload metadata (${file.name} → ${presign.key}). Connect S3 integration for cloud object storage.`,
        );
      }
      setDeliverableTitle(file.name);
    } catch {
      setError("Could not upload video file.");
      setUploadStatus(null);
    }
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
          requiredMentions: [brandName, "free trial"],
          requiredDisclosure,
          cta,
          targetDurationSec,
          deliverableTitle,
          durationSec,
          transcript,
          hasDisclosureOverlay,
          hasFaceOnCamera,
          audioClear,
          s3Key: s3Key ?? undefined,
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
          Core Differentiator · Amazon S3 + Amazon Bedrock Compliance Reviewer
        </span>
        <h1 className="text-3xl sm:text-4xl font-extrabold text-ink mt-2">
          Verify every UGC video against the brief before payout release
        </h1>
        <p className="text-sm sm:text-base text-ink-muted mt-1 max-w-3xl">
          Most UGC disputes happen because brands reject videos subjectively
          (&ldquo;I just didn&apos;t love it&rdquo;). Influence.me audits
          objective brief requirements automatically so valid work releases on
          Day 9 and missing items get specific, 1-click revision notes.
        </p>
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
          {/* S3 Direct Video Upload */}
          <div className="rounded-md border border-dashed border-line bg-canvas p-4 space-y-2">
            <div className="flex items-center justify-between">
              <span className="text-xs font-semibold text-ink flex items-center gap-1.5">
                <UploadCloud className="h-4 w-4 text-action" />
                Direct-to-S3 Video Upload (optional for demo)
              </span>
              <span className="text-[11px] text-ink-muted">MP4/MOV ≤ 100 MB</span>
            </div>
            <input
              type="file"
              accept="video/mp4,video/quicktime,video/webm"
              onChange={handleFileSelect}
              className="block w-full text-xs text-ink-muted file:mr-3 file:rounded-md file:border file:border-line file:bg-surface file:px-3 file:py-1.5 file:text-xs file:font-semibold file:text-ink hover:file:border-action cursor-pointer"
            />
            {uploadStatus && (
              <p className="text-xs text-action font-medium">{uploadStatus}</p>
            )}
          </div>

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
                Run the audit on either preset clip (or your own video) to see
                how Influence.me validates every requirement before triggering
                the Day 9 payout release.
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
                        ? "AI APPROVED · READY FOR PAYOUT"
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
                      ? "Day 9 payout scheduled"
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
                  Approve & Schedule Day 9 Payout
                </button>
                <button
                  type="button"
                  onClick={() => setDecisionStatus("changes_sent")}
                  className="btn btn-secondary flex-1"
                >
                  Send Revision Checklist
                </button>
              </div>

              {decisionStatus === "approved" && (
                <p className="rounded-md bg-paid-bg text-paid px-3 py-2 text-xs font-semibold">
                  Deliverable approved! 48h objection window cleared and Day 9
                  payout scheduled for creator.
                </p>
              )}
              {decisionStatus === "changes_sent" && (
                <p className="rounded-md bg-pending-bg text-pending px-3 py-2 text-xs font-semibold">
                  Structured revision notes sent to creator with exact brief
                  checks to fix.
                </p>
              )}
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
