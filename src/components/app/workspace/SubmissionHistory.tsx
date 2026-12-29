"use client";

import { useEffect, useRef, useState, type ReactNode } from "react";
import { Check, CheckCircle2, CircleAlert, Send, Sparkles } from "lucide-react";
import { campaignWorkspace, type Account } from "@/lib/use-account";
import { ClipError, requestVideoReview, uploadVideo } from "@/lib/video-client";
import { PrivateVideo } from "./PrivateVideo";
import {
  submitVersion,
  saveReview,
  reviewInput,
  decide,
  deliverySchema,
  type Assignment,
  type Decision,
  type Delivery,
  type Submission,
} from "@/lib/deliverables";
import { Alert, ButtonAccentIcon, OnsetButton } from "@/components/ui";
import styles from "./workspace.module.css";

const labels = {
  approved: "Approved",
  pending_review: "Awaiting brand decision",
  changes_requested: "Changes requested",
};

const statusClasses = {
  approved: styles.statusApproved,
  pending_review: styles.statusPending,
  changes_requested: styles.statusChanges,
};

type Props = {
  account: Account;
  isBrand: boolean;
  job: Assignment;
  initial: Delivery[];
};

export function SubmissionHistory({ account, isBrand, job, initial }: Props) {
  const [history, setHistory] = useState(initial);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const upload = useRef<AbortController | null>(null);
  useEffect(() => () => upload.current?.abort(), []);
  const current = history[0];

  async function persist(write: () => Promise<Delivery>) {
    if (busy) return;
    setBusy(true);
    setError("");
    try {
      const saved = await write();
      setHistory((rows) => [saved, ...rows.filter((r) => r.id !== saved.id)]);
    } catch (e) {
      setError(
        e instanceof ClipError
          ? e.message
          : "Could not confirm the update. Refresh to check the latest version before retrying.",
      );
    } finally {
      setBusy(false);
    }
  }

  function workspace() {
    const store = campaignWorkspace(account);
    if (store.kind !== "amplify") throw new Error("Sign in to continue.");
    return store;
  }

  function review() {
    return persist(async () => {
      const res = await fetch("/api/ai/review", {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify(reviewInput(job, current)),
      });
      if (!res.ok) throw new Error("Review failed.");
      return saveReview(workspace(), current, await res.json());
    });
  }

  function reviewVideo() {
    return persist(async () => {
      const saved = deliverySchema.parse(await requestVideoReview(current.id));
      if (saved.id !== current.id || !saved.ai_review_json?.video) {
        throw new ClipError("Video review unavailable.");
      }
      return saved;
    });
  }

  function sendVersion(draft: Submission, file?: File) {
    return persist(async () => {
      const store = workspace();
      if (!file) return submitVersion(store, job, draft);
      const controller = new AbortController();
      upload.current = controller;
      try {
        const key = await uploadVideo(job, file, controller.signal);
        controller.signal.throwIfAborted();
        return await submitVersion(store, job, draft, key);
      } finally {
        upload.current = null;
      }
    });
  }

  return (
    <section className={styles.historyStack}>
      {error && <Alert tone="error">{error}</Alert>}
      {busy && (
        <p role="status" className={styles.savingNote}>
          Saving...
        </p>
      )}
      {!isBrand && (!current || current.status === "changes_requested") && (
        <SubmitForm
          job={job}
          version={history.length + 1}
          busy={busy}
          feedback={current?.brand_feedback}
          send={sendVersion}
        />
      )}
      {isBrand && !current && (
        <div className={styles.surfaceCard}>
          <p className="text-ink-muted">
            Waiting for the creator’s first submission. Refresh to check for
            updates.
          </p>
        </div>
      )}
      {history.map((item, index) => (
        <Version key={item.id} item={item} number={history.length - index}>
          {isBrand &&
            !index &&
            item.status === "pending_review" &&
            (item.ai_review_json ? (
              <DecisionForm
                busy={busy}
                save={(status, notes) =>
                  persist(() => decide(workspace(), item, status, notes))
                }
              />
            ) : (
              <div className={styles.decisionBlock}>
                <div className={styles.actionRow}>
                  {item.s3_key && (
                    <OnsetButton
                      type="button"
                      variant="primary"
                      disabled={busy}
                      onClick={reviewVideo}
                    >
                      <ButtonAccentIcon>
                        <Sparkles size={16} />
                      </ButtonAccentIcon>
                      <span>Review video with Bedrock</span>
                    </OnsetButton>
                  )}
                  <OnsetButton
                    type="button"
                    variant="secondary"
                    disabled={busy}
                    onClick={review}
                  >
                    Run transcript simulation
                  </OnsetButton>
                </div>
                <p className={styles.actionHint}>
                  Choose one report for this version. Only preauthorized clips
                  can use Bedrock. The simulator uses text and declared details.
                </p>
              </div>
            ))}
        </Version>
      ))}
    </section>
  );
}

function SubmitForm({
  job,
  feedback,
  version,
  busy,
  send,
}: {
  job: Assignment;
  feedback?: string;
  version: number;
  busy: boolean;
  send: (draft: Submission, file?: File) => void;
}) {
  function submit(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const form = new FormData(event.currentTarget);
    const file = form.get("video");
    send(
      {
        title: String(form.get("title")),
        transcript: String(form.get("transcript")),
        duration_sec: Number(form.get("duration")),
        disclosure_overlay: form.has("overlay"),
        face_on_camera: form.has("face"),
        audio_clear: form.has("audio"),
      },
      file instanceof File && file.name ? file : undefined,
    );
  }

  return (
    <form onSubmit={submit}>
      <fieldset disabled={busy} className={styles.surfaceCard}>
        <h2>Submit version {version}</h2>
        {feedback && (
          <Alert tone="warning">
            <span className="whitespace-pre-wrap break-words">{feedback}</span>
          </Alert>
        )}

        <label className={styles.uploadZone}>
          <span>Private video (optional)</span>
          <input
            type="file"
            name="video"
            accept="video/mp4,video/quicktime,video/x-m4v,video/webm"
            className={styles.fileInput}
          />
          <span className={styles.uploadHint}>
            MP4, MOV, M4V or WebM · Up to 100 MiB. Visible to you and the brand
            for up to 30 days. The brand can review the video or simulate a text
            check.
          </span>
        </label>

        <div className={styles.splitFields}>
          <label className={styles.field}>
            <span>Submission title</span>
            <input
              className={styles.input}
              name="title"
              required
              maxLength={180}
              pattern=".*\S.*"
              placeholder="First cut"
            />
          </label>
          <label className={styles.field}>
            <span>Seconds</span>
            <input
              className={styles.input}
              name="duration"
              type="number"
              min={1}
              max={3600}
              required
              defaultValue={job.brief_json.targetDurationSec}
            />
          </label>
        </div>

        <label className={styles.field}>
          <span>Transcript</span>
          <textarea
            name="transcript"
            rows={5}
            className={styles.textarea}
            required
            maxLength={12000}
            placeholder="Paste the spoken words here"
            onChange={(e) =>
              e.target.setCustomValidity(
                e.target.value.trim() ? "" : "Enter the transcript.",
              )
            }
          />
        </label>

        <div className={styles.checkRow}>
          <label className={styles.checkChip}>
            <input type="checkbox" name="overlay" />
            <span>Disclosure overlay</span>
          </label>
          <label className={styles.checkChip}>
            <input type="checkbox" name="face" />
            <span>Face on camera</span>
          </label>
          <label className={styles.checkChip}>
            <input type="checkbox" name="audio" />
            <span>Clear audio</span>
          </label>
        </div>

        <div>
          <OnsetButton type="submit" variant="primary" size="md">
            <ButtonAccentIcon>
              <Send size={15} />
            </ButtonAccentIcon>
            <span>Submit for review</span>
          </OnsetButton>
        </div>
      </fieldset>
    </form>
  );
}

function DecisionForm({
  busy,
  save,
}: {
  busy: boolean;
  save: (status: Decision, notes: string) => void;
}) {
  const [notes, setNotes] = useState("");
  return (
    <fieldset disabled={busy} className={styles.decisionBlock}>
      <label className={styles.field}>
        <span>Brand feedback</span>
        <textarea
          rows={3}
          maxLength={2000}
          value={notes}
          onChange={(e) => setNotes(e.target.value)}
          className={styles.textarea}
          placeholder="Explain what worked or what needs to change"
        />
      </label>
      <p className={styles.actionHint}>
        A change request requires feedback. A decision closes this version.
        Approval does not trigger payment.
      </p>
      <div className={styles.actionRow}>
        <OnsetButton
          type="button"
          variant="primary"
          onClick={() => save("approved", notes)}
        >
          <span>Approve version</span>
          <ButtonAccentIcon>
            <Check size={16} />
          </ButtonAccentIcon>
        </OnsetButton>
        <OnsetButton
          type="button"
          variant="secondary"
          disabled={!notes.trim()}
          onClick={() => save("changes_requested", notes)}
        >
          Request changes
        </OnsetButton>
      </div>
    </fieldset>
  );
}

function Version({
  item,
  number,
  children,
}: {
  item: Delivery;
  number: number;
  children: ReactNode;
}) {
  const report = item.ai_review_json;
  const [jump, setJump] = useState<{ time: number } | null>(null);

  return (
    <article className={styles.surfaceCard}>
      <div className={styles.versionHeader}>
        <p className={styles.versionMeta}>
          Version {number} · {item.duration_sec}s
        </p>
        <span className={`${styles.statusBadge} ${statusClasses[item.status]}`}>
          {labels[item.status]}
        </span>
      </div>

      <h2>{item.title}</h2>

      {item.s3_key && (
        <PrivateVideo
          id={item.id}
          jump={jump}
          onClose={() => setJump(null)}
        />
      )}

      <p className={styles.transcript}>{item.transcript}</p>

      <div className={styles.declaredRow}>
        <span className={styles.declaredPill}>
          Overlay: {item.disclosure_overlay ? "yes" : "no"}
        </span>
        <span className={styles.declaredPill}>
          Face on camera: {item.face_on_camera ? "yes" : "no"}
        </span>
        <span className={styles.declaredPill}>
          Clear audio: {item.audio_clear ? "yes" : "no"}
        </span>
      </div>

      {item.brand_feedback && (
        <div className={styles.feedbackBox}>
          <h3>Brand feedback</h3>
          <p>{item.brand_feedback}</p>
        </div>
      )}

      {report && (
        <details
          className={styles.reviewDetails}
          open={item.status === "pending_review"}
        >
          <summary>Brief checks · {report.score}/100</summary>
          {report.video ? (
            <div className={styles.reviewMeta}>
              <p>
                Bedrock · {report.modelId} · Video frames ·{" "}
                {report.video.duration.toFixed(1)}s
              </p>
              <p>
                {report.video.audioTrack
                  ? "Audio track present"
                  : "No audio track"}{" "}
                · Speech has not been verified.
              </p>
              <p>
                {report.video.latencyMs} ms · {report.video.inputTokens} input
                and {report.video.outputTokens} output tokens · Estimated USD $
                {report.video.estimatedUsd.toFixed(6)}
              </p>
            </div>
          ) : (
            <p className={styles.reviewMeta}>
              {report.source === "amazon-bedrock"
                ? "Bedrock text review"
                : "Local simulator"}{" "}
              · Transcript and creator-reported details
            </p>
          )}
          <p className={styles.reviewSummary}>{report.summary}</p>
          <ul className={styles.reviewList}>
            {report.checks.map((check) => (
              <li key={check.id} className={styles.reviewItem}>
                {check.passed ? (
                  <CheckCircle2
                    className="shrink-0 text-paid mt-0.5"
                    size={18}
                    aria-label="Passed"
                  />
                ) : (
                  <CircleAlert
                    className="shrink-0 text-error mt-0.5"
                    size={18}
                    aria-label="Needs attention"
                  />
                )}
                <div>
                  <p className="font-semibold text-ink">{check.label}</p>
                  <p className="text-xs text-ink-muted mt-0.5">
                    {check.evidence}
                  </p>
                  {item.s3_key && report.video && check.atSec != null && (
                    <button
                      type="button"
                      className={styles.jumpButton}
                      onClick={() => setJump({ time: check.atSec! })}
                    >
                      View at {check.atSec.toFixed(1)}s
                    </button>
                  )}
                </div>
              </li>
            ))}
          </ul>
        </details>
      )}
      {children}
    </article>
  );
}
