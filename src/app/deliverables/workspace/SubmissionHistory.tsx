"use client";

import { useEffect, useRef, useState, type ReactNode } from "react";
import { CheckCircle2, CircleAlert, Send } from "lucide-react";
import { campaignWorkspace, type Account } from "@/lib/use-account";
import { ClipError, requestVideoReview, uploadVideo } from "@/lib/video-client";
import { PrivateVideo } from "./PrivateVideo";
import {
  submitVersion, saveReview, reviewInput, decide, deliverySchema,
  type Assignment, type Decision, type Delivery, type Submission,
} from "@/lib/deliverables";

const labels = {
  approved: "Approved",
  pending_review: "Awaiting brand decision",
  changes_requested: "Changes requested",
};
const colors = {
  approved: "text-paid bg-paid-bg",
  pending_review: "text-action bg-action-tint",
  changes_requested: "text-pending bg-pending-bg",
};
const inputStyle = "mt-1 block w-full rounded-md border border-line bg-surface p-2.5 text-sm font-normal";

type Props = { account: Account; isBrand: boolean; job: Assignment; initial: Delivery[] };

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
      setError(e instanceof ClipError ? e.message : "Could not confirm the update. Refresh to check the latest version before retrying.");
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
      if (saved.id !== current.id || !saved.ai_review_json?.video) throw new ClipError("Video review unavailable.");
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
    <section className="min-w-0 space-y-4">
      {error && <p role="alert" className="rounded-lg p-3 bg-error-bg text-error text-sm">{error}</p>}
      {busy && <p role="status" className="text-sm text-action">Saving…</p>}
      {!isBrand && (!current || current.status === "changes_requested") && (
        <SubmitForm job={job} version={history.length + 1} busy={busy} feedback={current?.brand_feedback}
          send={sendVersion} />
      )}
      {isBrand && !current && (
        <p className="card p-6 text-sm text-ink-muted">Waiting for the creator’s first submission. Refresh to check for updates.</p>
      )}
      {history.map((item, index) => (
        <Version key={item.id} item={item} number={history.length - index}>
          {isBrand && !index && item.status === "pending_review" && (
            item.ai_review_json ? (
              <DecisionForm busy={busy} save={(status, notes) => persist(() => decide(workspace(), item, status, notes))} />
            ) : (
              <div className="space-y-2">
                <div className="flex gap-2 flex-wrap">
                  {item.s3_key && <button className="btn btn-accent" disabled={busy} onClick={reviewVideo}>Review video with Bedrock</button>}
                  <button className="btn btn-secondary" disabled={busy} onClick={review}>Run transcript simulation</button>
                </div>
                <p className="text-xs text-ink-muted">Choose one report for this version. Only preauthorized clips can use Bedrock. The simulator uses text and declared details.</p>
              </div>
            )
          )}
        </Version>
      ))}
    </section>
  );
}

function SubmitForm({ job, feedback, version, busy, send }: {
  job: Assignment; feedback?: string; version: number; busy: boolean;
  send: (draft: Submission, file?: File) => void;
}) {
  function submit(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const form = new FormData(event.currentTarget);
    const file = form.get("video");
    send({
      title: String(form.get("title")), transcript: String(form.get("transcript")),
      duration_sec: Number(form.get("duration")), disclosure_overlay: form.has("overlay"),
      face_on_camera: form.has("face"), audio_clear: form.has("audio"),
    }, file instanceof File && file.name ? file : undefined);
  }
  return (
    <form onSubmit={submit}>
      <fieldset disabled={busy} className="card min-w-0 p-5 space-y-4 text-sm">
        <h2 className="text-xl font-bold font-display">Submit version {version}</h2>
        {feedback && <p className="rounded-md p-3 bg-pending-bg text-pending whitespace-pre-wrap break-words">{feedback}</p>}
        <label className="block p-4 border border-dashed border-line rounded-lg bg-canvas font-semibold">
          Private video (optional)
          <input type="file" name="video" accept="video/mp4,video/quicktime,video/x-m4v,video/webm"
            className="block my-2 max-w-full text-xs font-normal file:mr-2 file:cursor-pointer file:rounded-md file:bg-action file:text-white file:px-3 file:py-2" />
          <span className="text-xs text-ink-muted font-normal">MP4, MOV, M4V or WebM · Up to 100 MiB. Visible to you and the brand for up to 30 days. The brand can review the video or simulate a text check.</span>
        </label>
        <div className="grid sm:grid-cols-[1fr_8rem] gap-3">
          <label className="font-semibold">Submission title
            <input className={inputStyle} name="title" required maxLength={180} pattern=".*\S.*" placeholder="First cut" />
          </label>
          <label className="font-semibold">Seconds
            <input className={inputStyle} name="duration" type="number" min={1} max={3600} required defaultValue={job.brief_json.targetDurationSec} />
          </label>
        </div>
        <label className="block font-semibold">Transcript
          <textarea name="transcript" rows={5} className={inputStyle} required maxLength={12000}
            placeholder="Paste the spoken words here" onChange={(e) => e.target.setCustomValidity(e.target.value.trim() ? "" : "Enter the transcript.")} />
        </label>
        <div className="flex gap-4 flex-wrap">
          <label><input type="checkbox" name="overlay" /> Disclosure overlay</label>
          <label><input type="checkbox" name="face" /> Face on camera</label>
          <label><input type="checkbox" name="audio" /> Clear audio</label>
        </div>
        <button className="btn btn-accent"><Send size={15} /> Submit for review</button>
      </fieldset>
    </form>
  );
}

function DecisionForm({ busy, save }: { busy: boolean; save: (status: Decision, notes: string) => void }) {
  const [notes, setNotes] = useState("");
  return (
    <fieldset disabled={busy} className="min-w-0 border-t border-line pt-4 space-y-3">
      <label className="block font-semibold">Brand feedback
        <textarea rows={3} maxLength={2000} value={notes} onChange={(e) => setNotes(e.target.value)}
          className={inputStyle} placeholder="Explain what worked or what needs to change" />
      </label>
      <p className="text-xs text-ink-muted">A change request requires feedback. A decision closes this version. Approval does not trigger payment.</p>
      <div className="flex flex-wrap gap-2">
        <button className="btn btn-primary" onClick={() => save("approved", notes)}>Approve version</button>
        <button className="btn btn-secondary" disabled={!notes.trim()} onClick={() => save("changes_requested", notes)}>Request changes</button>
      </div>
    </fieldset>
  );
}

function Version({ item, number, children }: { item: Delivery; number: number; children: ReactNode }) {
  const report = item.ai_review_json;
  const [jump, setJump] = useState<{ time: number } | null>(null);
  return (
    <article className="card p-5 space-y-4 text-sm [overflow-wrap:anywhere]">
      <div className="flex items-center justify-between gap-2 flex-wrap">
        <p className="text-ink-muted">Version {number} · {item.duration_sec}s</p>
        <span className={`rounded-md text-xs font-semibold px-2 py-1 ${colors[item.status]}`}>{labels[item.status]}</span>
      </div>
      <h2 className="font-display text-xl font-bold">{item.title}</h2>
      {item.s3_key && <PrivateVideo id={item.id} jump={jump} onClose={() => setJump(null)} />}
      <p className="whitespace-pre-wrap">{item.transcript}</p>
      <p className="text-xs text-ink-muted">
        Creator reports · Overlay {item.disclosure_overlay ? "yes" : "no"} · Face on camera {item.face_on_camera ? "yes" : "no"} · Clear audio {item.audio_clear ? "yes" : "no"}
      </p>
      {item.brand_feedback && (
        <div className="p-3 bg-action-tint rounded-md">
          <h3 className="font-semibold mb-1">Brand feedback</h3>
          <p className="whitespace-pre-wrap">{item.brand_feedback}</p>
        </div>
      )}
      {report && (
        <details className="border-t border-line pt-3" open={item.status === "pending_review"}>
          <summary className="cursor-pointer font-semibold">Brief checks · {report.score}/100</summary>
          {report.video ? (
            <div className="text-xs text-ink-muted mt-2 space-y-1">
              <p>Bedrock · {report.modelId} · Video frames · {report.video.duration.toFixed(1)}s</p>
              <p>{report.video.audioTrack ? "Audio track present" : "No audio track"} · Speech has not been verified.</p>
              <p>{report.video.latencyMs} ms · {report.video.inputTokens} input and {report.video.outputTokens} output tokens · Estimated USD ${report.video.estimatedUsd.toFixed(6)}</p>
            </div>
          ) : <p className="text-xs text-ink-muted mt-2">{report.source === "amazon-bedrock" ? "Bedrock text review" : "Local simulator"} · Transcript and creator-reported details</p>}
          <p className="mt-2">{report.summary}</p>
          <ul className="mt-3 space-y-2">
            {report.checks.map((check) => (
              <li key={check.id} className="flex items-start gap-2">
                {check.passed ? <CheckCircle2 className="shrink-0 text-paid" size={18} aria-label="Passed" />
                  : <CircleAlert className="shrink-0 text-error" size={18} aria-label="Needs attention" />}
                <div><p className="font-semibold">{check.label}</p><p className="text-xs text-ink-muted">{check.evidence}</p>
                  {item.s3_key && report.video && check.atSec != null && (
                    <button className="mt-1 text-action font-semibold" onClick={() => setJump({ time: check.atSec! })}>
                      View at {check.atSec.toFixed(1)}s
                    </button>
                  )}</div>
              </li>
            ))}
          </ul>
        </details>
      )}
      {children}
    </article>
  );
}
