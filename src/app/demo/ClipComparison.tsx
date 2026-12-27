"use client";

import { startTransition, useRef, useState } from "react";
import {
  ArrowRight,
  ArrowUpRight,
  Check,
  ChevronRight,
  CircleCheck,
  CircleMinus,
  Pause,
  Play,
  RotateCcw,
  Volume2,
  VolumeX,
} from "lucide-react";
import {
  Alert,
  Badge,
  ButtonAccentIcon,
  OnsetButton,
  OnsetButtonLink,
  SegmentedControl,
} from "@/components/ui";
import styles from "./demo.module.css";

type Role = "brand" | "creator";
type Stage = "draft" | "review" | "approved" | "changes";

// These are hand-annotated moments in the two bundled clips, independent of any model.
const comparisons = [
  {
    name: "Paid disclosure",
    time: 0,
    evidence: "The revision displays #Ad from the first frame.",
    fixed: true,
  },
  {
    name: "Brand name",
    time: 1,
    evidence: "Orbit Notes appears in the top left of both clips.",
    fixed: false,
  },
  {
    name: "Product demo",
    time: 4,
    evidence: "The app organizes loose notes into three tasks.",
    fixed: false,
  },
  {
    name: "Call to action",
    time: 7,
    evidence: "The revision adds “Try Orbit Notes free” and “Link in bio”.",
    fixed: true,
  },
  {
    name: "Length",
    time: 8,
    evidence: "Both cuts run for exactly nine seconds.",
    fixed: false,
  },
];

const ROLE_OPTIONS = [
  { value: "brand" as const, label: "Brand" },
  { value: "creator" as const, label: "Creator" },
];

const clips = [
  { name: "Original", version: "V1", score: "3/5" },
  { name: "Revision", version: "V2", score: "5/5" },
];

const stamp = (seconds: number) =>
  "0:" + String(Math.floor(seconds)).padStart(2, "0");

function stageBadge(stage: Stage): {
  label: string;
  tone: "neutral" | "accent" | "success" | "lime";
} {
  if (stage === "approved") return { label: "Approved", tone: "success" };
  if (stage === "changes") return { label: "Changes requested", tone: "lime" };
  if (stage === "review") return { label: "Ready for review", tone: "accent" };
  return { label: "Draft cut", tone: "neutral" };
}

export function ClipComparison({ initialRole }: { initialRole: Role }) {
  const [role, setRole] = useState<Role>(initialRole);
  const [stage, setStage] = useState<Stage>(
    initialRole === "brand" ? "review" : "draft",
  );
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
  const activeMoment = comparisons[selected];
  const currentStage = stageBadge(stage);

  function pause() {
    players.current.forEach((v) => v?.pause());
    setPlaying(false);
  }

  function seek(at: number) {
    players.current.forEach((v) => {
      if (v) v.currentTime = at;
    });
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

  function switchRole(next: Role) {
    startTransition(() => {
      setRole(next);
    });
  }

  function reset() {
    select(0);
    startTransition(() => {
      setRole(initialRole);
      setStage(initialRole === "brand" ? "review" : "draft");
      setComment("");
      setWriting(false);
      setMuted(true);
      setFailed(false);
    });
  }

  return (
    <div className={styles.page}>
      <div className={styles.container}>
        <header className={styles.headerRow}>
          <div className={styles.titleBlock}>
            <p className={styles.eyebrow}>
              <span className={styles.eyebrowDot} aria-hidden="true" />
              <span>Interactive demo</span>
              <span className={styles.eyebrowMuted}>· Sample campaign</span>
            </p>
            <h1 className={styles.title}>Orbit Notes</h1>
            <div className={styles.metaRow}>
              <span>One brief · Two cuts · 9 seconds each</span>
              <Badge tone={currentStage.tone}>{currentStage.label}</Badge>
            </div>
          </div>

          <div className={styles.controls}>
            <SegmentedControl
              label="Demo perspective"
              value={role}
              options={ROLE_OPTIONS}
              onChange={switchRole}
              className={styles.roleSwitch}
            />
            <button
              type="button"
              onClick={reset}
              className={styles.resetButton}
            >
              <RotateCcw size={15} aria-hidden="true" />
              <span>Reset</span>
            </button>
          </div>
        </header>

        <div className={styles.workspace}>
          <div ref={board} className={styles.stageCard}>
            <div className={styles.videoGrid}>
              {clips.map((clip, index) => (
                <div key={clip.name} className={styles.clipColumn}>
                  <div className={styles.clipHead}>
                    <span className={styles.clipLabel}>
                      <span>{clip.name}</span>
                      <span className={styles.clipVersion}>{clip.version}</span>
                    </span>
                    <span
                      className={[
                        styles.scoreBadge,
                        index ? styles.scoreBadgePass : "",
                      ]
                        .filter(Boolean)
                        .join(" ")}
                    >
                      {clip.score}
                    </span>
                  </div>

                  <div
                    className={[
                      styles.videoFrame,
                      index && activeMoment.fixed
                        ? styles.videoFrameHighlight
                        : "",
                    ]
                      .filter(Boolean)
                      .join(" ")}
                    onClick={() => void togglePlay()}
                  >
                    <video
                      className={styles.video}
                      ref={(node) => {
                        players.current[index] = node;
                      }}
                      src={`/demo/orbit-v${index + 1}.mp4`}
                      poster={`/demo/orbit-v${index + 1}.jpg`}
                      playsInline
                      muted={!index || muted}
                      preload="metadata"
                      aria-label={clip.name + " Orbit Notes clip"}
                      aria-describedby="clip-description"
                      onError={() => {
                        pause();
                        setFailed(true);
                      }}
                      onEnded={pause}
                      onTimeUpdate={
                        index
                          ? undefined
                          : (event) => {
                              const t = event.currentTarget.currentTime;
                              setTime(t);
                              const revision = players.current[1];
                              if (
                                playing &&
                                revision &&
                                Math.abs(t - revision.currentTime) > 0.12
                              ) {
                                revision.currentTime = t;
                              }
                            }
                      }
                    />
                  </div>
                </div>
              ))}
            </div>

            <div className={styles.playerBar}>
              <button
                type="button"
                aria-label={playing ? "Pause both videos" : "Play both videos"}
                onClick={() => void togglePlay()}
                className={styles.playButton}
              >
                {playing ? (
                  <Pause size={17} fill="currentColor" aria-hidden="true" />
                ) : (
                  <Play size={17} fill="currentColor" aria-hidden="true" />
                )}
              </button>

              <div className={styles.scrubberWrap}>
                <input
                  type="range"
                  aria-label="Video time"
                  min={0}
                  max={9}
                  step={0.05}
                  value={time}
                  onChange={(event) => {
                    pause();
                    seek(Number(event.target.value));
                  }}
                  className={styles.range}
                />
                <div className={styles.momentTicks}>
                  {comparisons.map((row, idx) => (
                    <button
                      key={row.name}
                      type="button"
                      style={{ left: `${(row.time / 9) * 100}%` }}
                      aria-label={`Jump to ${row.name} at ${stamp(row.time)}`}
                      onClick={() => select(idx)}
                      className={[
                        styles.tickButton,
                        row.fixed ? styles.tickFixed : "",
                        selected === idx ? styles.tickActive : "",
                      ]
                        .filter(Boolean)
                        .join(" ")}
                    >
                      <span className={styles.tickDot} aria-hidden="true" />
                    </button>
                  ))}
                </div>
              </div>

              <span className={styles.timecode}>{stamp(time)} / 0:09</span>

              <button
                type="button"
                aria-label={muted ? "Unmute revision" : "Mute revision"}
                className={styles.muteButton}
                onClick={() => setMuted(!muted)}
              >
                {muted ? (
                  <VolumeX size={17} aria-hidden="true" />
                ) : (
                  <Volume2 size={17} aria-hidden="true" />
                )}
              </button>
            </div>

            <p id="clip-description" className="sr-only">
              Both clips show scattered study notes turning into three checked
              tasks. The revision adds an ad disclosure and a free trial
              invitation. Instrumental music only.
            </p>

            {failed && (
              <p role="alert" className={styles.playbackAlert}>
                Playback interrupted. Press play to retry or inspect the
                evidence below.
              </p>
            )}

            <div className={styles.evidenceBar}>
              <span className={styles.evidenceStamp}>
                {stamp(activeMoment.time)}
              </span>
              <div className={styles.evidenceContent}>
                <div className={styles.evidenceTitleRow}>
                  <span className={styles.evidenceTitle}>
                    {activeMoment.name}
                  </span>
                  {activeMoment.fixed && (
                    <span className={styles.fixedTag}>Fixed in V2</span>
                  )}
                </div>
                <p className={styles.evidenceText} aria-live="polite">
                  {activeMoment.evidence}
                </p>
              </div>
            </div>
          </div>

          <div className={styles.sideColumn}>
            <section className={styles.surfaceCard}>
              <div className={styles.cardHeader}>
                <h2 className={styles.cardTitle}>Brief checklist</h2>
                <Badge tone="accent">2 fixes</Badge>
              </div>
              <p className={styles.cardSubtitle}>
                Select a requirement to jump to the same moment in both cuts.
              </p>

              <div className={styles.tableHeader}>
                <span>Requirement</span>
                <span>V1</span>
                <span>V2</span>
                <span>Time</span>
              </div>

              <div className={styles.checklist}>
                {comparisons.map((row, index) => {
                  const active = selected === index;
                  return (
                    <button
                      type="button"
                      key={row.name}
                      onClick={() => select(index)}
                      aria-pressed={active}
                      className={[
                        styles.checkRow,
                        active ? styles.checkRowActive : "",
                      ]
                        .filter(Boolean)
                        .join(" ")}
                    >
                      <span className={styles.checkName}>{row.name}</span>
                      {row.fixed ? (
                        <CircleMinus
                          className={styles.iconFail}
                          aria-label="Missing in version 1"
                          size={18}
                        />
                      ) : (
                        <CircleCheck
                          className={styles.iconPass}
                          aria-label="Passed in version 1"
                          size={18}
                        />
                      )}
                      <CircleCheck
                        className={styles.iconPass}
                        aria-label="Passed in version 2"
                        size={18}
                      />
                      <span
                        className={[
                          styles.timeChip,
                          active ? styles.timeChipActive : "",
                        ]
                          .filter(Boolean)
                          .join(" ")}
                      >
                        {stamp(row.time)}
                        <ChevronRight size={12} aria-hidden="true" />
                      </span>
                    </button>
                  );
                })}
              </div>

              <p className={styles.footnote}>
                Hand-marked examples · No live AI or payments
              </p>
            </section>

            <section className={styles.surfaceCard} aria-live="polite">
              <div className={styles.cardHeader}>
                <h2 className={styles.cardTitle}>
                  {isBrand ? "Your decision" : "Your revision"}
                </h2>
                <Badge tone={currentStage.tone}>{currentStage.label}</Badge>
              </div>

              <div className={styles.decisionBody}>
                {stage === "approved" ? (
                  <Alert tone="success">
                    Revision approved in this demo.
                  </Alert>
                ) : stage === "changes" ? (
                  <Alert tone="warning">
                    <span className="break-words">
                      <strong>Changes requested</strong> · {comment}
                    </span>
                  </Alert>
                ) : (
                  <p className={styles.decisionCopy}>
                    {isBrand
                      ? "You asked Alex to add #Ad and a free trial invitation. Both are visible in the revision."
                      : "The brand requested #Ad at the start and a free trial invitation at the end. Compare the cuts to check both edits."}
                  </p>
                )}

                {stage === "draft" &&
                  (isBrand ? (
                    <div className={styles.actionRow}>
                      <OnsetButton
                        type="button"
                        variant="secondary"
                        onClick={() => switchRole("creator")}
                      >
                        <span>See creator’s draft</span>
                        <ArrowRight size={16} aria-hidden="true" />
                      </OnsetButton>
                    </div>
                  ) : (
                    <div className={styles.actionRow}>
                      <OnsetButton
                        type="button"
                        variant="primary"
                        onClick={() => {
                          startTransition(() => {
                            setStage("review");
                            setRole("brand");
                          });
                        }}
                      >
                        <span>Submit revision for review</span>
                        <ButtonAccentIcon>
                          <ArrowRight size={16} />
                        </ButtonAccentIcon>
                      </OnsetButton>
                    </div>
                  ))}

                {stage === "review" &&
                  (isBrand ? (
                    writing ? (
                      <form
                        className={styles.feedbackForm}
                        onSubmit={(event) => {
                          event.preventDefault();
                          if (comment.trim()) {
                            startTransition(() => setStage("changes"));
                          }
                        }}
                      >
                        <div className={styles.feedbackLabelRow}>
                          <label htmlFor="demo-feedback">
                            Feedback for Alex
                          </label>
                          <span className={styles.charCount}>
                            {comment.length}/300
                          </span>
                        </div>
                        <textarea
                          id="demo-feedback"
                          className={styles.textarea}
                          required
                          maxLength={300}
                          placeholder="Note any timing, disclosure, or call-to-action tweak..."
                          value={comment}
                          onChange={(event) => setComment(event.target.value)}
                        />
                        <div className={styles.actionRow}>
                          <OnsetButton
                            type="submit"
                            variant="primary"
                            disabled={!comment.trim()}
                          >
                            <span>Save feedback</span>
                          </OnsetButton>
                          <OnsetButton
                            type="button"
                            variant="secondary"
                            onClick={() => setWriting(false)}
                          >
                            Cancel
                          </OnsetButton>
                        </div>
                      </form>
                    ) : (
                      <div className={styles.actionRow}>
                        <OnsetButton
                          type="button"
                          variant="primary"
                          onClick={() =>
                            startTransition(() => setStage("approved"))
                          }
                        >
                          <span>Approve revision</span>
                          <ButtonAccentIcon>
                            <Check size={16} />
                          </ButtonAccentIcon>
                        </OnsetButton>
                        <OnsetButton
                          type="button"
                          variant="secondary"
                          onClick={() => setWriting(true)}
                        >
                          Request changes
                        </OnsetButton>
                      </div>
                    )
                  ) : (
                    <div className={styles.actionRow}>
                      <OnsetButton
                        type="button"
                        variant="secondary"
                        onClick={() => switchRole("brand")}
                      >
                        <span>Review as brand</span>
                        <ArrowUpRight size={16} aria-hidden="true" />
                      </OnsetButton>
                    </div>
                  ))}

                {(stage === "approved" || stage === "changes") && (
                  <button
                    type="button"
                    className={styles.switchLink}
                    onClick={() => switchRole(isBrand ? "creator" : "brand")}
                  >
                    <span>See {isBrand ? "creator" : "brand"} view</span>
                    <ArrowRight size={15} aria-hidden="true" />
                  </button>
                )}
              </div>
            </section>
          </div>
        </div>

        <aside className={styles.nextStrip} aria-label="Next steps">
          <div className={styles.nextStripText}>
            <strong>Ready to run this on your own campaign?</strong>
            <span>
              Draft a brief in the Brand Hub or browse verified creators.
            </span>
          </div>
          <div className={styles.actionRow}>
            <OnsetButtonLink
              href="/app/brand/campaigns/new"
              variant="primary"
              size="md"
              transitionTypes={["nav-forward"]}
            >
              <span>Create a brief</span>
              <ButtonAccentIcon>
                <ArrowRight size={16} />
              </ButtonAccentIcon>
            </OnsetButtonLink>
            <OnsetButtonLink
              href="/creators"
              variant="secondary"
              size="md"
              transitionTypes={["nav-forward"]}
            >
              Browse creators
            </OnsetButtonLink>
          </div>
        </aside>
      </div>
    </div>
  );
}
