"use client";

import { useEffect, useRef, useState, type ReactNode } from "react";
import { createPortal } from "react-dom";
import Image from "next/image";
import Link from "next/link";
import { toast } from "sonner";
import {
  ArrowRight,
  Check,
  ChevronLeft,
  ChevronRight,
  CircleAlert,
  CircleCheck,
  CircleMinus,
  Eye,
  Pause,
  Play,
  RotateCcw,
  Sparkles,
  Volume2,
  VolumeX,
  X,
} from "lucide-react";
import { PlatformMark } from "@/components/ui/PlatformIcons";
import {
  DAY9,
  DEMO_DELIVERABLES,
  campaignById,
  formatUsd,
  formatViews,
  resultsFor,
  reviewQueue,
  tx,
  updateBrandDemo,
  type BrandDemoState,
  type DemoDeliverable,
} from "@/lib/brand-demo";
import { useLocale } from "@/lib/i18n";
import { dayDate, fmtDay, replaceHash, useBrandDemo, useHash, useToday } from "@/lib/use-brand-demo";
import { Face, PageHeader, creatorName } from "./bits";
import hub from "./hub.module.css";
import styles from "./review.module.css";

const REVIEWABLE = DEMO_DELIVERABLES.filter((d) => d.review);
// What the AI approved on its own, newest first.
const AUTO_APPROVED = DEMO_DELIVERABLES.filter((d) => d.status === "published" && d.day <= 0)
  .sort((a, b) => b.day - a.day)
  .slice(0, 18);
const stamp = (seconds: number) => `0:${String(Math.floor(seconds)).padStart(2, "0")}`;

function decide(id: string, decision: { status: "approved" | "changes"; note?: string }) {
  updateBrandDemo((s) => ({ decisions: { ...s.decisions, [id]: decision } }));
}

function undoDecision(id: string) {
  updateBrandDemo((s) => {
    const next = { ...s.decisions };
    delete next[id];
    return { decisions: next };
  });
}

// Review is a gallery: what needs a person on top, what the AI already
// approved below. Opening a video shows it full screen next to the decision.
export function BrandReview() {
  const [locale] = useLocale();
  const es = locale === "es";
  const state = useBrandDemo();
  const hash = useHash();
  const today = useToday();
  const queue = reviewQueue(state);
  const payDay = fmtDay(dayDate(today, DAY9), es);
  const autoCount = resultsFor().posts;

  const openIndex = REVIEWABLE.findIndex((d) => d.id === hash);
  const open = openIndex >= 0 ? REVIEWABLE[openIndex] : null;
  const step = (by: number) =>
    replaceHash(REVIEWABLE[(openIndex + by + REVIEWABLE.length) % REVIEWABLE.length].id);
  const nextPending = open ? (queue.find((d) => d.id !== open.id) ?? null) : null;

  return (
    <div className={`${hub.page} ${styles.page}`}>
      <PageHeader
        title={es ? "Revisar" : "Review"}
        meta={[
          queue.length === 0
            ? es ? "Todo al día" : "All caught up"
            : es
              ? `${queue.length} ${queue.length === 1 ? "necesita" : "necesitan"} tu decisión`
              : `${queue.length} ${queue.length === 1 ? "needs" : "need"} your decision`,
          es ? "Solo llega aquí lo que necesita a una persona" : "Only what needs a person lands here",
        ]}
      />

      <section className={styles.needs} aria-labelledby="needs-title">
        <h2 id="needs-title" className={styles.sectionTitle}>
          {es ? "Necesita tu decisión" : "Needs your decision"}
          {queue.length > 0 ? (
            <span className={styles.count}>{queue.length}</span>
          ) : (
            <span className={`${styles.count} ${styles.countOk}`}>
              <Check size={12} strokeWidth={3} aria-label={es ? "Todo al día" : "All caught up"} />
            </span>
          )}
        </h2>
        <div className={styles.cards}>
          {REVIEWABLE.map((d) => (
            <DecisionCard
              key={d.id}
              item={d}
              es={es}
              state={state}
              payDay={payDay}
              onOpen={() => replaceHash(d.id)}
            />
          ))}
        </div>
      </section>

      <section className={styles.auto} aria-labelledby="auto-title">
        <header className={styles.autoHead}>
          <h2 id="auto-title" className={styles.sectionTitle}>
            <Sparkles size={15} aria-hidden="true" className={styles.sparkle} />
            {es ? "Aprobados por la IA" : "Approved by AI"}
            <span className={`${styles.count} ${styles.countOk}`}>
              {autoCount} · {es ? "28 días" : "28 days"}
            </span>
          </h2>
          <p>
            {es
              ? "Cumplieron cada requisito del brief y se publicaron sin esperarte."
              : "Met every requirement in the brief and went live without waiting for you."}
          </p>
          <Link href="/app/brand/calendar" className={hub.textLink}>
            {es ? "Ver calendario" : "See calendar"}
            <ArrowRight size={13} aria-hidden="true" />
          </Link>
        </header>
        <ul className={styles.strip}>
          {AUTO_APPROVED.map((d) => (
            <li key={d.id}>
              <Link
                href={`/app/brand/campaigns/${d.campaignId}#content`}
                className={styles.tile}
                title={`${tx(d.title, es)} · ${creatorName(d.creator)}`}
              >
                <Image src={d.thumb} alt="" fill sizes="120px" className={styles.tileImg} />
                <span className={styles.tileNet}>
                  <PlatformMark platform={d.platform} size={11} />
                </span>
                <span className={styles.tileFoot}>
                  <span className={styles.tileViews}>
                    <Eye size={11} aria-hidden="true" />
                    {formatViews(d.views ?? 0)}
                  </span>
                  <span className={styles.tileDay}>{fmtDay(dayDate(today, d.day), es)}</span>
                </span>
                <span className={styles.srOnly}>
                  {tx(d.title, es)} · {creatorName(d.creator)}
                </span>
              </Link>
            </li>
          ))}
        </ul>
      </section>

      {open && (
        <Lightbox
          es={es}
          label={`${creatorName(open.creator)} · ${tx(open.title, es)}`}
          position={openIndex + 1}
          total={REVIEWABLE.length}
          onClose={() => replaceHash("")}
          onPrev={() => step(-1)}
          onNext={() => step(1)}
        >
          <ReviewItem
            key={open.id}
            item={open}
            es={es}
            state={state}
            payDay={payDay}
            onNext={nextPending ? () => replaceHash(nextPending.id) : null}
            onDone={() => replaceHash("")}
          />
        </Lightbox>
      )}
    </div>
  );
}

function DecisionCard({
  item,
  es,
  state,
  payDay,
  onOpen,
}: {
  item: DemoDeliverable;
  es: boolean;
  state: BrandDemoState;
  payDay: string;
  onOpen: () => void;
}) {
  const review = item.review!;
  const campaign = campaignById(item.campaignId);
  const decision = state.decisions[item.id];
  const checks = review.checks;
  const failing = checks.filter((c) => !c.passed);
  const allPass = failing.length === 0;
  const name = creatorName(item.creator);
  const revision = (item.version ?? 1) > 1;

  return (
    <article className={`${styles.card} ${decision ? styles.cardDone : ""}`}>
      <button
        type="button"
        className={styles.poster}
        onClick={onOpen}
        aria-label={es ? `Ver el video de ${name}` : `Watch ${name}'s video`}
      >
        <Image src={item.thumb} alt="" fill sizes="160px" className={styles.posterImg} />
        <span className={styles.posterVersion}>
          {revision ? (es ? "V2 · corregida" : "V2 · revised") : es ? "V1 · borrador" : "V1 · draft"}
        </span>
        <span className={styles.posterNet}>
          <PlatformMark platform={item.platform} size={12} />
        </span>
        <span className={styles.posterPlay} aria-hidden="true">
          <Play size={18} fill="currentColor" />
        </span>
      </button>

      <div className={styles.cardBody}>
        <div className={styles.cardWho}>
          <Face handle={item.creator} size={30} />
          <span>
            <strong>{name}</strong>
            <small>
              {campaign && tx(campaign.title, es)} · {formatUsd(item.payUsd)}
            </small>
          </span>
          {decision && (
            <span className={decision.status === "approved" ? styles.tagOk : styles.tagBack}>
              {decision.status === "approved" ? (
                <Check size={12} strokeWidth={3} aria-hidden="true" />
              ) : (
                <RotateCcw size={11} strokeWidth={2.6} aria-hidden="true" />
              )}
              {decision.status === "approved"
                ? es ? "Aprobado" : "Approved"
                : es ? "Cambios enviados" : "Changes sent"}
            </span>
          )}
        </div>

        <h3 className={styles.cardTitle}>{tx(item.title, es)}</h3>

        <div className={styles.meter}>
          <span className={styles.meterBar} aria-hidden="true">
            {checks.map((c) => (
              <i key={c.id} className={c.passed ? styles.segOk : styles.segFail} />
            ))}
          </span>
          <span className={allPass ? styles.meterOk : styles.meterFail}>
            {allPass
              ? es ? `Cumple ${checks.length} de ${checks.length} requisitos` : `${checks.length} of ${checks.length} requirements met`
              : es
                ? `Faltan: ${failing.map((c) => tx(c.label, es)).join(", ")}`
                : `Missing: ${failing.map((c) => tx(c.label, es)).join(", ")}`}
          </span>
        </div>

        <p className={styles.aiNote}>
          <Sparkles size={13} aria-hidden="true" />
          <span>{tx(review.suggestion, es)}</span>
        </p>

        <div className={styles.cardFoot}>
          {decision ? (
            <>
              <span className={styles.doneLine}>
                {decision.status === "approved"
                  ? es ? `${name} cobra ${formatUsd(item.payUsd)} el ${payDay}` : `${name} gets ${formatUsd(item.payUsd)} on ${payDay}`
                  : es ? `${name} prepara la siguiente versión` : `${name} is working on the next version`}
              </span>
              <button type="button" className={hub.textLink} onClick={() => undoDecision(item.id)}>
                <RotateCcw size={13} aria-hidden="true" />
                {es ? "Deshacer" : "Undo"}
              </button>
            </>
          ) : (
            <>
              <button type="button" className={hub.primaryBtn} onClick={onOpen}>
                <Play size={14} fill="currentColor" aria-hidden="true" />
                {es ? "Ver y decidir" : "Watch and decide"}
              </button>
              {allPass && (
                <button
                  type="button"
                  className={hub.quietBtn}
                  onClick={() => {
                    decide(item.id, { status: "approved" });
                    toast(es ? `Aprobado. ${name} cobra el ${payDay}.` : `Approved. ${name} gets paid ${payDay}.`);
                  }}
                >
                  <Check size={14} strokeWidth={2.6} aria-hidden="true" />
                  {es ? "Aprobar" : "Approve"}
                </button>
              )}
            </>
          )}
        </div>
      </div>
    </article>
  );
}

function Lightbox({
  es,
  label,
  position,
  total,
  onClose,
  onPrev,
  onNext,
  children,
}: {
  es: boolean;
  label: string;
  position: number;
  total: number;
  onClose: () => void;
  onPrev: () => void;
  onNext: () => void;
  children: ReactNode;
}) {
  const root = useRef<HTMLDivElement>(null);
  const actions = useRef({ onClose, onPrev, onNext });
  useEffect(() => {
    actions.current = { onClose, onPrev, onNext };
  });

  // Focus moves into the viewer and back to what opened it on close.
  useEffect(() => {
    const opener = document.activeElement as HTMLElement | null;
    root.current?.focus();
    function onKey(event: KeyboardEvent) {
      const target = event.target as HTMLElement | null;
      if (target?.closest("input, textarea, select, [contenteditable='true']")) return;
      if (event.metaKey || event.ctrlKey || event.altKey) return;
      if (event.key === "Escape") actions.current.onClose();
      else if (event.key === "ArrowLeft") actions.current.onPrev();
      else if (event.key === "ArrowRight") actions.current.onNext();
      else return;
      event.preventDefault();
    }
    window.addEventListener("keydown", onKey);
    return () => {
      window.removeEventListener("keydown", onKey);
      opener?.focus?.();
    };
  }, []);

  return createPortal(
    <div
      ref={root}
      className={styles.lightbox}
      role="dialog"
      aria-modal="true"
      aria-label={label}
      tabIndex={-1}
      onMouseDown={(event) => {
        if (event.target === event.currentTarget) onClose();
      }}
    >
      <header className={styles.lbTop}>
        <span className={styles.lbCount}>
          {es ? "Necesita tu decisión" : "Needs your decision"} · {position} / {total}
        </span>
        <span className={styles.lbKeys} aria-hidden="true">
          <kbd>A</kbd> {es ? "aprobar" : "approve"} <kbd>C</kbd> {es ? "cambios" : "changes"} <kbd>←</kbd>
          <kbd>→</kbd> {es ? "mover" : "move"} <kbd>Esc</kbd> {es ? "cerrar" : "close"}
        </span>
        <button type="button" className={styles.lbClose} onClick={onClose} aria-label={es ? "Cerrar" : "Close"}>
          <X size={18} aria-hidden="true" />
        </button>
      </header>
      {total > 1 && (
        <button
          type="button"
          className={`${styles.lbArrow} ${styles.lbPrev}`}
          onClick={onPrev}
          aria-label={es ? "Video anterior" : "Previous video"}
        >
          <ChevronLeft size={22} aria-hidden="true" />
        </button>
      )}
      <div className={styles.lbBody}>{children}</div>
      {total > 1 && (
        <button
          type="button"
          className={`${styles.lbArrow} ${styles.lbNext}`}
          onClick={onNext}
          aria-label={es ? "Video siguiente" : "Next video"}
        >
          <ChevronRight size={22} aria-hidden="true" />
        </button>
      )}
    </div>,
    document.body,
  );
}

function ReviewItem({
  item,
  es,
  state,
  payDay,
  onNext,
  onDone,
}: {
  item: DemoDeliverable;
  es: boolean;
  state: BrandDemoState;
  payDay: string;
  onNext: (() => void) | null;
  onDone: () => void;
}) {
  const review = item.review!;
  const campaign = campaignById(item.campaignId);
  const decision = state.decisions[item.id];
  const compare = review.media.kind === "compare";
  const checks = review.checks;
  const failing = checks.filter((c) => !c.passed);
  const allPass = failing.length === 0;
  const name = creatorName(item.creator);

  const [view, setView] = useState<"after" | "before">("after");
  const [selected, setSelected] = useState(0);
  const [time, setTime] = useState(0);
  const [playing, setPlaying] = useState(false);
  const [muted, setMuted] = useState(true);
  const [failed, setFailed] = useState(false);
  const [writing, setWriting] = useState(false);
  const [note, setNote] = useState(() =>
    review.suggestedNote
      ? tx(review.suggestedNote, es)
      : failing.map((c) => tx(c.label, es)).join(", "),
  );
  const players = useRef<(HTMLVideoElement | null)[]>([]);
  const noteRef = useRef<HTMLTextAreaElement>(null);
  const timer = useRef<number | null>(null);

  // Viewing V1 shows what V1 missed; the decision is always about the latest version.
  const before = compare && view === "before";
  const okIn = (c: (typeof checks)[number]) => (before ? !!c.passedBefore : c.passed);
  const viewScore = checks.filter(okIn).length;

  function pause() {
    players.current.forEach((v) => v?.pause());
    if (timer.current) window.clearInterval(timer.current);
    timer.current = null;
    setPlaying(false);
  }

  useEffect(() => {
    const list = players.current;
    return () => {
      list.forEach((v) => v?.pause());
      if (timer.current) window.clearInterval(timer.current);
    };
  }, []);

  function seek(at: number) {
    players.current.forEach((v) => {
      if (v) v.currentTime = at;
    });
    setTime(at);
  }

  const indexAt = (at: number) => {
    let index = 0;
    checks.forEach((c, i) => {
      if (at >= c.time) index = i;
    });
    return index;
  };

  async function togglePlay() {
    if (playing) {
      setSelected(indexAt(time));
      return pause();
    }
    const end = review.durationSec - 0.01;
    const from = time >= end ? 0 : time;
    if (from !== time) seek(0);
    setFailed(false);
    setPlaying(true);
    if (compare) {
      try {
        await Promise.all(players.current.map((v) => v?.play()));
      } catch {
        pause();
        setFailed(true);
      }
      return;
    }
    // A still frame: move the playhead so the checklist still lines up.
    let t = from;
    timer.current = window.setInterval(() => {
      t = Math.min(review.durationSec, t + 0.1);
      setTime(t);
      if (t >= review.durationSec) {
        setSelected(checks.length - 1);
        pause();
      }
    }, 100);
  }

  function choose(index: number) {
    pause();
    setSelected(index);
    seek(checks[index].time);
  }

  function approve() {
    pause();
    setWriting(false);
    decide(item.id, { status: "approved" });
  }

  function sendChanges() {
    const text = note.trim();
    if (!text) {
      noteRef.current?.focus();
      return;
    }
    pause();
    setWriting(false);
    decide(item.id, { status: "changes", note: text });
  }

  function openChanges() {
    setWriting(true);
    window.setTimeout(() => noteRef.current?.focus(), 0);
  }

  // A and C read the latest handlers through a ref, so the listener is added once.
  const shortcuts = useRef({ approve, openChanges, decided: !!decision });
  useEffect(() => {
    shortcuts.current = { approve, openChanges, decided: !!decision };
  });
  useEffect(() => {
    function onKey(event: KeyboardEvent) {
      const target = event.target as HTMLElement | null;
      if (target?.closest("input, textarea, select, [contenteditable='true']")) return;
      if (event.metaKey || event.ctrlKey || event.altKey) return;
      const keys = shortcuts.current;
      const key = event.key.toLowerCase();
      if (key === "a" && !keys.decided) {
        event.preventDefault();
        keys.approve();
      } else if (key === "c" && !keys.decided) {
        event.preventDefault();
        keys.openChanges();
      }
    }
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, []);

  // While playing, the highlighted check follows the playhead.
  const shown = playing ? indexAt(time) : selected;
  const progress = Math.min(1, time / review.durationSec) * 100;

  return (
    <>
      <section className={styles.media} aria-label="Video">
        <div className={styles.screen} onClick={() => void togglePlay()}>
          {review.media.kind === "compare" ? (
            [
              { src: review.media.before, poster: review.media.posterBefore },
              { src: review.media.after, poster: review.media.posterAfter },
            ].map(({ src, poster }, index) => {
              const visible = (index === 0) === before;
              return (
                <video
                  key={src}
                  className={`${styles.video} ${visible ? "" : styles.videoHidden}`}
                  ref={(node) => {
                    players.current[index] = node;
                  }}
                  src={src}
                  poster={poster}
                  playsInline
                  muted={muted || !visible}
                  preload="metadata"
                  aria-hidden={!visible}
                  aria-label={`${name} V${index + 1}`}
                  onError={() => {
                    pause();
                    setFailed(true);
                  }}
                  onEnded={() => {
                    setSelected(checks.length - 1);
                    pause();
                  }}
                  onTimeUpdate={
                    index
                      ? undefined
                      : (event) => {
                          const t = event.currentTarget.currentTime;
                          setTime(t);
                          const after = players.current[1];
                          if (playing && after && Math.abs(t - after.currentTime) > 0.12) {
                            after.currentTime = t;
                          }
                        }
                  }
                />
              );
            })
          ) : (
            <Image
              src={review.media.image}
              alt={`${name} · ${tx(item.title, es)}`}
              fill
              sizes="420px"
              className={styles.video}
            />
          )}
          <span className={`${styles.bigPlay} ${playing ? styles.bigPlayHidden : ""}`} aria-hidden="true">
            <Play size={26} fill="currentColor" />
          </span>
        </div>

        <div className={styles.controls}>
          <button
            type="button"
            className={styles.playBtn}
            aria-label={playing ? (es ? "Pausar" : "Pause") : es ? "Reproducir" : "Play"}
            onClick={() => void togglePlay()}
          >
            {playing ? <Pause size={15} fill="currentColor" /> : <Play size={15} fill="currentColor" />}
          </button>
          <div className={styles.track}>
            <span className={styles.rail} aria-hidden="true">
              <span className={styles.fill} style={{ width: `${progress}%` }} />
            </span>
            <input
              type="range"
              className={styles.range}
              min={0}
              max={review.durationSec}
              step={0.05}
              value={Math.min(time, review.durationSec)}
              aria-label={es ? "Posición del video" : "Video position"}
              onChange={(event) => {
                pause();
                seek(Number(event.currentTarget.value));
              }}
            />
            {checks.map((c, i) => (
              <button
                key={c.id}
                type="button"
                className={`${styles.marker} ${okIn(c) ? "" : styles.markerFail} ${i === shown ? styles.markerOn : ""}`}
                style={{ left: `${(c.time / review.durationSec) * 100}%` }}
                onClick={() => choose(i)}
                aria-label={`${tx(c.label, es)} ${stamp(c.time)}`}
              />
            ))}
          </div>
          <span className={styles.timecode}>
            {stamp(time)} / {stamp(review.durationSec)}
          </span>
          {compare && (
            <button
              type="button"
              className={styles.muteBtn}
              aria-label={muted ? (es ? "Activar sonido" : "Unmute") : es ? "Silenciar" : "Mute"}
              onClick={() => setMuted(!muted)}
            >
              {muted ? <VolumeX size={15} /> : <Volume2 size={15} />}
            </button>
          )}
        </div>
        {failed && (
          <p className={styles.failed} role="alert">
            {es ? "El video no cargó. Prueba otra vez." : "The video didn't load. Try again."}
          </p>
        )}
      </section>

      <section className={styles.panel} aria-label={es ? "Decisión" : "Decision"}>
        <header className={styles.who}>
          <Face handle={item.creator} size={40} />
          <div>
            <strong>{tx(item.title, es)}</strong>
            <span>
              {name} · {campaign && tx(campaign.title, es)} · {formatUsd(item.payUsd)}
            </span>
          </div>
        </header>

        <div className={styles.versionRow}>
          {compare ? (
            <div className={styles.versions} role="group" aria-label={es ? "Versión" : "Version"}>
              {(["before", "after"] as const).map((v) => (
                <button
                  key={v}
                  type="button"
                  aria-pressed={view === v}
                  className={view === v ? styles.versionOn : ""}
                  onClick={() => setView(v)}
                >
                  {v === "before" ? (es ? "V1 · original" : "V1 · original") : es ? "V2 · nueva" : "V2 · new"}
                </button>
              ))}
            </div>
          ) : (
            <span className={styles.versionText}>
              V{item.version ?? 1} · {es ? "primer borrador · cuadro de muestra" : "first draft · sample frame"}
            </span>
          )}
          <span className={viewScore === checks.length ? styles.scoreOk : styles.scoreWarn}>
            {es ? `${viewScore} de ${checks.length}` : `${viewScore} of ${checks.length}`}
          </span>
        </div>

        <div className={allPass ? styles.verdictOk : styles.verdictWarn}>
          <span className={styles.verdictIcon} aria-hidden="true">
            {allPass ? <CircleCheck size={20} /> : <CircleAlert size={20} />}
          </span>
          <div>
            <strong>
              {allPass
                ? es ? "Listo para aprobar" : "Ready to approve"
                : es
                  ? `Faltan ${failing.length} ${failing.length === 1 ? "cosa" : "cosas"}`
                  : `${failing.length} ${failing.length === 1 ? "thing" : "things"} missing`}
            </strong>
            <span>{tx(review.suggestion, es)}</span>
          </div>
        </div>

        <p className={styles.checksLabel}>
          {es ? "Requisitos del brief" : "Brief requirements"}
          <span>{es ? "Toca uno para ir a su segundo" : "Tap one to jump to its second"}</span>
        </p>
        <ul className={styles.checks}>
          {checks.map((c, i) => {
            const on = i === shown;
            const fixed = compare && c.passed && c.passedBefore === false;
            // While writing the note, only what's missing stays in view.
            if (writing && c.passed) return null;
            return (
              <li key={c.id}>
                <button
                  type="button"
                  className={`${styles.check} ${on ? styles.checkOn : ""}`}
                  onClick={() => choose(i)}
                  aria-pressed={on}
                >
                  <PassIcon ok={okIn(c)} es={es} />
                  <span className={styles.checkLabel}>{tx(c.label, es)}</span>
                  {fixed && <span className={styles.fixedTag}>{es ? "Corregido en V2" : "Fixed in V2"}</span>}
                  <span className={styles.timeChip}>{stamp(c.time)}</span>
                </button>
                <div className={`${styles.evidence} ${on ? styles.evidenceOn : ""}`}>
                  <p>{tx(c.evidence, es)}</p>
                </div>
              </li>
            );
          })}
        </ul>

        <div className={styles.decision}>
          {decision ? (
            <div className={`${decision.status === "approved" ? styles.doneOk : styles.doneChanges} ${hub.enter}`}>
              <div>
                <strong>
                  {decision.status === "approved"
                    ? es ? "Aprobado" : "Approved"
                    : es ? "Cambios enviados" : "Changes sent"}
                </strong>
                <span>
                  {decision.status === "approved"
                    ? es
                      ? `${name} cobra ${formatUsd(item.payUsd)} el ${payDay}.`
                      : `${name} gets ${formatUsd(item.payUsd)} on ${payDay}.`
                    : `“${decision.note}”`}
                </span>
              </div>
              <div className={styles.doneActions}>
                <button type="button" className={hub.textLink} onClick={() => undoDecision(item.id)}>
                  <RotateCcw size={13} aria-hidden="true" />
                  {es ? "Deshacer" : "Undo"}
                </button>
                <button type="button" className={hub.primaryBtn} onClick={onNext ?? onDone}>
                  <span>{onNext ? (es ? "Siguiente" : "Next") : es ? "Listo" : "Done"}</span>
                  <ArrowRight size={15} aria-hidden="true" />
                </button>
              </div>
            </div>
          ) : writing ? (
            <form
              className={`${styles.changes} ${hub.enter}`}
              onSubmit={(event) => {
                event.preventDefault();
                sendChanges();
              }}
            >
              <label className={hub.field}>
                <span>{es ? `Qué debe cambiar ${name}` : `What ${name} should change`}</span>
                <textarea
                  ref={noteRef}
                  value={note}
                  onChange={(event) => setNote(event.target.value)}
                  onKeyDown={(event) => {
                    if (event.key === "Escape") setWriting(false);
                  }}
                  placeholder={es ? "Ej. Muestra el precio en los primeros 3 segundos" : "E.g. Show the price in the first 3 seconds"}
                  rows={3}
                />
              </label>
              <div className={hub.actions}>
                <button type="button" className={hub.quietBtn} onClick={() => setWriting(false)}>
                  {es ? "Cancelar" : "Cancel"}
                </button>
                <button type="submit" className={hub.primaryBtn}>
                  {es ? "Enviar cambios" : "Send changes"}
                </button>
              </div>
            </form>
          ) : allPass ? (
            <div className={styles.buttons}>
              <button type="button" className={hub.quietBtn} onClick={openChanges}>
                {es ? "Pedir cambios" : "Request changes"}
              </button>
              <button type="button" className={`${hub.primaryBtn} ${styles.mainBtn}`} onClick={approve}>
                <Check size={15} strokeWidth={2.6} aria-hidden="true" />
                {es ? `Aprobar y pagar ${formatUsd(item.payUsd)}` : `Approve and pay ${formatUsd(item.payUsd)}`}
              </button>
            </div>
          ) : (
            <div className={styles.buttons}>
              <button type="button" className={hub.quietBtn} onClick={approve}>
                {es ? "Aprobar igual" : "Approve anyway"}
              </button>
              <button type="button" className={`${hub.primaryBtn} ${styles.mainBtn}`} onClick={openChanges}>
                {es ? "Pedir cambios" : "Request changes"}
              </button>
            </div>
          )}
        </div>
      </section>
    </>
  );
}

function PassIcon({ ok, es }: { ok: boolean; es: boolean }) {
  return ok ? (
    <CircleCheck size={17} className={styles.pass} aria-label={es ? "Cumple" : "Passes"} />
  ) : (
    <CircleMinus size={17} className={styles.fail} aria-label={es ? "No cumple" : "Missing"} />
  );
}
