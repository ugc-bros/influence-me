"use client";

import { useState, type ReactNode } from "react";
import { CheckCircle2, CircleAlert, Send } from "lucide-react";
import { campaignWorkspace, type Account } from "@/lib/use-account";
import {
  submitVersion, saveReview, reviewInput, decide,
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
  const current = history[0];

  async function persist(write: () => Promise<Delivery>) {
    if (busy) return;
    setBusy(true);
    setError("");
    try {
      const saved = await write();
      setHistory((rows) => [saved, ...rows.filter((r) => r.id !== saved.id)]);
    } catch {
      setError("Could not confirm the update. Refresh to check the latest version before retrying.");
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

  return (
    <section className="min-w-0 space-y-4">
      {error && <p role="alert" className="rounded-lg p-3 bg-error-bg text-error text-sm">{error}</p>}
      {busy && <p role="status" className="text-sm text-action">Saving…</p>}
      {!isBrand && (!current || current.status === "changes_requested") && (
        <SubmitForm job={job} version={history.length + 1} busy={busy} feedback={current?.brand_feedback}
          send={(draft) => persist(() => submitVersion(workspace(), job, draft))} />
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
              <button className="btn btn-accent" disabled={busy} onClick={review}>Run brief checks</button>
            )
          )}
        </Version>
      ))}
    </section>
  );
}

function SubmitForm({ job, feedback, version, busy, send }: {
  job: Assignment; feedback?: string; version: number; busy: boolean;
  send: (draft: Submission) => void;
}) {
  function submit(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const form = new FormData(event.currentTarget);
    send({
      title: String(form.get("title")), transcript: String(form.get("transcript")),
      duration_sec: Number(form.get("duration")), disclosure_overlay: form.has("overlay"),
      face_on_camera: form.has("face"), audio_clear: form.has("audio"),
    });
  }
  return (
    <form onSubmit={submit}>
      <fieldset disabled={busy} className="card min-w-0 p-5 space-y-4 text-sm">
        <h2 className="text-xl font-bold font-display">Submit version {version}</h2>
        {feedback && <p className="rounded-md p-3 bg-pending-bg text-pending whitespace-pre-wrap break-words">{feedback}</p>}
        <p className="text-ink-muted">Share your transcript and clip details for review. Video upload is separate.</p>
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
  return (
    <article className="card p-5 space-y-4 text-sm [overflow-wrap:anywhere]">
      <div className="flex items-center justify-between gap-2 flex-wrap">
        <p className="text-ink-muted">Version {number} · {item.duration_sec}s</p>
        <span className={`rounded-md text-xs font-semibold px-2 py-1 ${colors[item.status]}`}>{labels[item.status]}</span>
      </div>
      <h2 className="font-display text-xl font-bold">{item.title}</h2>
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
          <p className="text-xs text-ink-muted mt-2">{report.source === "amazon-bedrock" ? "Bedrock" : "Local simulator"} · Transcript and creator-reported details</p>
          <p className="mt-2">{report.summary}</p>
          <ul className="mt-3 space-y-2">
            {report.checks.map((check) => (
              <li key={check.id} className="flex items-start gap-2">
                {check.passed ? <CheckCircle2 className="shrink-0 text-paid" size={18} aria-label="Passed" />
                  : <CircleAlert className="shrink-0 text-error" size={18} aria-label="Needs attention" />}
                <div><p className="font-semibold">{check.label}</p><p className="text-xs text-ink-muted">{check.evidence}</p></div>
              </li>
            ))}
          </ul>
        </details>
      )}
      {children}
    </article>
  );
}
