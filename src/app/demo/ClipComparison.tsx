"use client";

import { useRef, useState } from "react";
import {
  ArrowRight, ArrowUpRight, Check, ChevronRight, CircleCheck, CircleMinus,
  Pause, Play, RotateCcw, Volume2, VolumeX,
} from "lucide-react";

type Role = "brand" | "creator";
type Stage = "draft" | "review" | "approved" | "changes";

// These are hand-annotated moments in the two bundled clips, independent of any model.
const comparisons = [
  { name: "Paid disclosure", time: 0, evidence: "The revision displays #Ad from the first frame.", fixed: true },
  { name: "Brand name", time: 1, evidence: "Orbit Notes appears in the top left of both clips.", fixed: false },
  { name: "Product demo", time: 4, evidence: "The app organizes loose notes into three tasks.", fixed: false },
  { name: "Call to action", time: 7, evidence: "The revision adds “Try Orbit Notes free” and “Link in bio”.", fixed: true },
  { name: "Length", time: 8, evidence: "Both cuts run for exactly nine seconds.", fixed: false },
];

const clips = ["Original", "Revision"];
const stamp = (seconds: number) => "0:" + String(Math.floor(seconds)).padStart(2, "0");

export function ClipComparison({ initialRole }: { initialRole: Role }) {
  const [role, setRole] = useState(initialRole);
  const [stage, setStage] = useState<Stage>(initialRole === "brand" ? "review" : "draft");
  const [comment, setComment] = useState("");
  const [writing, setWriting] = useState(false);
  const [selected, setSelected] = useState(0);
  const [playing, setPlaying] = useState(false);
  const [muted, setMuted] = useState(true);
  const [time, setTime] = useState(0);
  const [failed, setFailed] = useState(false);
  const players = useRef<(HTMLVideoElement | null)[]>([]);
  const board = useRef<HTMLDivElement>(null);
  const isBrand = role === "brand";

  function pause() {
    players.current.forEach((v) => v?.pause());
    setPlaying(false);
  }

  function seek(at: number) {
    players.current.forEach((v) => { if (v) v.currentTime = at; });
    setTime(at);
  }

  async function togglePlay() {
    if (playing) return pause();
    if (time >= 8.99) seek(0);
    setFailed(false);
    try {
      setPlaying(true);
      await Promise.all(players.current.map((v) => v?.play()));
    } catch {
      pause();
      setFailed(true);
    }
  }

  function select(index: number) {
    pause();
    setSelected(index);
    seek(comparisons[index].time);
    if ((board.current?.getBoundingClientRect().top ?? 0) < 0) {
      board.current?.scrollIntoView({ block: "start" });
    }
  }

  function reset() {
    select(0);
    setRole(initialRole);
    setStage(initialRole === "brand" ? "review" : "draft");
    setComment("");
    setWriting(false);
    setMuted(true);
    setFailed(false);
  }

  return (
    <div className="mx-auto max-w-6xl px-4 sm:px-6 pt-7 sm:pt-10 space-y-6">
      <div className="flex flex-wrap justify-between items-end gap-4">
        <div>
          <p className="flex items-center gap-2 font-semibold text-xs text-action tracking-wide">
            <span className="size-2 rounded-full bg-action" /> INTERACTIVE DEMO
            <span className="text-ink-muted font-medium tracking-normal">· Sample campaign</span>
          </p>
          <h1 className="text-4xl sm:text-5xl font-extrabold text-ink tracking-tight mt-2">Orbit Notes</h1>
          <p className="text-sm text-ink-muted mt-2">One brief · Two cuts · 9 seconds each</p>
        </div>
        <div className="flex gap-3 items-center">
          <div className="flex rounded-lg border border-line bg-surface p-1" role="group" aria-label="Demo perspective">
            {(["brand", "creator"] as const).map((name) => (
              <button key={name} type="button" aria-pressed={role === name}
                onClick={() => setRole(name)}
                className={`px-4 py-2 rounded-md text-sm font-semibold cursor-pointer ${role === name ? "bg-ink text-white" : "text-ink-muted hover:bg-canvas"}`}>
                {name === "brand" ? "Brand" : "Creator"}
              </button>
            ))}
          </div>
          <button onClick={reset} className="flex items-center gap-1 text-sm font-medium text-ink-muted cursor-pointer hover:text-action">
            <RotateCcw size={15} />Reset
          </button>
        </div>
      </div>

      <div className="grid items-start gap-5 lg:grid-cols-[1.08fr_1fr]">
        <div ref={board} className="bg-ink text-white rounded-2xl p-3 sm:p-5 min-w-0 scroll-mt-32 sm:scroll-mt-20">
          <div className="grid grid-cols-2 gap-3 sm:gap-4">
            {clips.map((name, index) => (
              <div key={name} className="min-w-0">
                <div className="flex items-center justify-between pb-3 text-xs sm:text-sm">
                  <span className="font-semibold">{name}</span>
                  <span className={`font-mono font-bold ${index ? "text-lime" : "text-white/75"}`}>{index ? "5/5" : "3/5"}</span>
                </div>
                <video
                  className="block rounded-lg w-full aspect-[9/16] bg-black object-cover"
                  ref={(node) => { players.current[index] = node; }}
                  src={`/demo/orbit-v${index + 1}.mp4`} poster={`/demo/orbit-v${index + 1}.jpg`}
                  playsInline muted={!index || muted} preload="metadata" aria-label={name + " Orbit Notes clip"}
                  aria-describedby="clip-description"
                  onError={() => { pause(); setFailed(true); }}
                  onEnded={pause}
                  onTimeUpdate={index ? undefined : (event) => {
                    const t = event.currentTarget.currentTime;
                    setTime(t);
                    const revision = players.current[1];
                    if (playing && revision && Math.abs(t - revision.currentTime) > 0.12) revision.currentTime = t;
                  }}
                />
              </div>
            ))}
          </div>
          <div className="flex gap-3 sm:gap-4 items-center mt-4">
            <button type="button" aria-label={playing ? "Pause both videos" : "Play both videos"} onClick={togglePlay}
              className="flex size-10 shrink-0 items-center justify-center rounded-full bg-lime text-ink cursor-pointer hover:brightness-95">
              {playing ? <Pause size={17} fill="currentColor" /> : <Play size={17} fill="currentColor" />}
            </button>
            <input type="range" aria-label="Video time" min={0} max={9} step={0.05} value={time}
              onChange={(e) => { pause(); seek(Number(e.target.value)); }}
              className="flex-1 min-w-0 accent-lime cursor-pointer" />
            <span className="text-xs font-mono tabular-nums">{stamp(time)} / 0:09</span>
            <button type="button" aria-label={muted ? "Unmute revision" : "Mute revision"}
              className="cursor-pointer p-1" onClick={() => setMuted(!muted)}>
              {muted ? <VolumeX size={19} /> : <Volume2 size={19} />}
            </button>
          </div>
          <p id="clip-description" className="sr-only">
            Both clips show scattered study notes turning into three checked tasks. The revision
            adds an ad disclosure and a free trial invitation. Instrumental music only.
          </p>
          {failed && <p role="alert" className="mt-3 text-sm">Playback interrupted. Press play to retry or read the evidence.</p>}
          <div className="mt-4 border-t border-white/15 pt-4 flex gap-3 items-start">
            <span className="shrink-0 text-lime font-mono text-xs pt-0.5">{stamp(comparisons[selected].time)}</span>
            <p className="text-sm text-white/90" aria-live="polite">{comparisons[selected].evidence}</p>
          </div>
        </div>

        <div className="min-w-0 space-y-4">
          <section className="card p-4 sm:p-6">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <h2 className="text-xl font-bold">Brief checklist</h2>
              <span className="text-xs font-semibold rounded-sm bg-action-tint px-2 py-1 text-action">2 fixes</span>
            </div>
            <p className="mt-1 text-sm text-ink-muted">Select a requirement to jump to the same moment in both cuts.</p>
            <div className="grid grid-cols-[1fr_42px_42px_62px] gap-1 mt-4 mb-1 text-xs text-ink-muted font-semibold text-center">
              <span className="text-left">Requirement</span><span>V1</span><span>V2</span><span>Time</span>
            </div>
            {comparisons.map((row, i) => (
              <button type="button" key={row.name} onClick={() => select(i)} aria-pressed={selected === i}
                className={`grid grid-cols-[1fr_42px_42px_62px] items-center gap-1 w-full border-t border-line py-3 text-sm text-left cursor-pointer hover:text-action ${selected === i ? "text-action" : "text-ink"}`}>
                <span className="font-semibold">{row.name}</span>
                {row.fixed ? <CircleMinus className="text-error mx-auto" aria-label="Missing in version 1" size={18} />
                  : <CircleCheck className="text-paid mx-auto" aria-label="Passed in version 1" size={18} />}
                <CircleCheck className="text-paid mx-auto" aria-label="Passed in version 2" size={18} />
                <span className={`inline-flex gap-1 items-center justify-center font-mono text-xs py-1 rounded-sm ${selected === i ? "bg-action text-white" : "bg-canvas text-ink-body"}`}>
                  {stamp(row.time)}<ChevronRight size={12} />
                </span>
              </button>
            ))}
            <p className="text-xs text-ink-muted mt-2">Hand-marked examples · No live AI or payments</p>
          </section>
          <section className="card p-4 sm:p-6 space-y-3" aria-live="polite">
            <h2 className="text-xl font-bold">{isBrand ? "Your decision" : "Your revision"}</h2>
            {stage === "approved" ? (
              <p className="text-paid font-semibold flex items-center gap-2"><Check size={18} />Revision approved in this demo</p>
            ) : stage === "changes" ? (
              <p className="text-sm break-words"><strong>Changes requested</strong> · {comment}</p>
            ) : (
              <p className="text-sm text-ink-body">
                {isBrand ? "You asked Alex to add #Ad and a free trial invitation. Both are visible in the revision."
                  : "The brand requested #Ad at the start and a free trial invitation at the end. Compare the cuts to check both edits."}
              </p>
            )}
            {stage === "draft" && (isBrand ? (
              <button className="btn btn-secondary" onClick={() => setRole("creator")}>See creator’s draft <ArrowRight size={15} /></button>
            ) : (
              <button className="btn btn-accent" onClick={() => { setStage("review"); setRole("brand"); }}>
                Submit revision for review <ArrowRight size={15} />
              </button>
            ))}
            {stage === "review" && (isBrand ? writing ? (
              <form className="space-y-2" onSubmit={(e) => { e.preventDefault(); if (comment.trim()) setStage("changes"); }}>
                <label className="block text-sm font-semibold">Feedback for Alex
                  <textarea className="block mt-2 text-sm border border-line p-2 rounded-md w-full font-normal" required maxLength={300}
                    value={comment} onChange={(e) => setComment(e.target.value)} />
                </label>
                <div className="flex flex-wrap gap-2">
                  <button disabled={!comment.trim()} className="btn btn-accent">Save feedback</button>
                  <button type="button" className="btn btn-secondary" onClick={() => setWriting(false)}>Cancel</button>
                </div>
              </form>
            ) : (
              <div className="flex flex-wrap gap-2">
                <button className="btn btn-accent" onClick={() => setStage("approved")}>Approve revision <Check size={16} /></button>
                <button className="btn btn-secondary" onClick={() => setWriting(true)}>Request changes</button>
              </div>
            ) : (
              <button className="btn btn-secondary" onClick={() => setRole("brand")}>Review as brand <ArrowUpRight size={15} /></button>
            ))}
            {(stage === "approved" || stage === "changes") && (
              <button className="text-sm font-semibold text-action cursor-pointer" onClick={() => setRole(isBrand ? "creator" : "brand")}>
                See {isBrand ? "creator" : "brand"} view →
              </button>
            )}
          </section>
        </div>
      </div>
    </div>
  );
}
