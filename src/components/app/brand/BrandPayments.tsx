"use client";

import { useState } from "react";
import Link from "next/link";
import {
  ArrowRight,
  Check,
  CircleCheck,
  Clock3,
  CreditCard,
  Eye,
  Flag,
  Hourglass,
  Receipt,
  RotateCcw,
  ShieldCheck,
} from "lucide-react";
import { toast } from "sonner";
import {
  CYCLE_DAY,
  DAY1,
  DAY7,
  DAY9,
  campaignById,
  currentPayouts,
  formatUsd,
  tx,
  updateBrandDemo,
  weekCharge,
  type PayoutLine,
} from "@/lib/brand-demo";
import { useLocale } from "@/lib/i18n";
import { dayDate, dayText, fmtDay, useBrandDemo, useToday } from "@/lib/use-brand-demo";
import { Dialog, Face, PageHeader, creatorName } from "./bits";
import hub from "./hub.module.css";
import styles from "./payments.module.css";

const REASONS = [
  { id: "missing", en: "A video is missing", es: "Falta un video" },
  { id: "brief", en: "It doesn't meet the brief", es: "No cumple el brief" },
  { id: "late", en: "Posted late or deleted", es: "Publicado tarde o borrado" },
  { id: "other", en: "Something else in the brief", es: "Otro requisito del brief" },
] as const;

type Bucket = "release" | "waiting" | "due" | "held";

// Where this week's money stands, one colour per state.
const BUCKET: Record<PayoutLine["state"], Bucket> = {
  release: "release",
  awaiting: "waiting",
  on_hold: "waiting",
  refund_risk: "due",
  objected: "held",
};
const BUCKET_TONE: Record<Bucket, string> = {
  release: styles.toneOk,
  waiting: styles.toneWait,
  due: styles.toneNeutral,
  held: styles.toneAlert,
};
const BUCKETS: Bucket[] = ["release", "waiting", "due", "held"];

function bucketLabel(bucket: Bucket, es: boolean, day9: string) {
  switch (bucket) {
    case "release":
      return es ? `Se libera el ${day9}` : `Releases ${day9}`;
    case "waiting":
      return es ? "Espera una decisión" : "Waiting on a decision";
    case "due":
      return es ? "Vence mañana" : "Due tomorrow";
    case "held":
      return es ? "Retenido por objeción" : "Held by objection";
  }
}

const STATE_LABEL: Record<PayoutLine["state"], [string, string]> = {
  release: ["Ready", "Listo"],
  awaiting: ["Your review", "Tu revisión"],
  on_hold: ["On hold", "En pausa"],
  refund_risk: ["Due tomorrow", "Vence mañana"],
  objected: ["Objected", "Objetado"],
};
const STATE_ICON: Record<PayoutLine["state"], typeof Check> = {
  release: CircleCheck,
  awaiting: Eye,
  on_hold: Clock3,
  refund_risk: Hourglass,
  objected: Flag,
};

export function BrandPayments() {
  const [locale] = useLocale();
  const es = locale === "es";
  const state = useBrandDemo();
  const today = useToday();
  const day = (offset: number) => fmtDay(dayDate(today, offset), es);
  const [objecting, setObjecting] = useState(false);
  const [receipt, setReceipt] = useState<number | null>(null);

  const charge = weekCharge(DAY1);
  const lines = currentPayouts(state, dayText(today, DAY9));
  const objection = state.objection;
  const held = lines.filter((l) => l.state === "objected").reduce((n, l) => n + l.payUsd, 0);
  const objectionText = objection?.detail.replace(/[.!?]+$/, "") ?? "";
  const toCreators = lines.reduce((n, l) => n + l.payUsd, 0);
  const buckets = BUCKETS.map((bucket) => ({
    bucket,
    amount: lines.filter((l) => BUCKET[l.state] === bucket).reduce((n, l) => n + l.payUsd, 0),
  })).filter((b) => b.amount > 0);
  const history = [1, 2, 3].map((weeksAgo) => {
    const day1 = DAY1 - weeksAgo * 7;
    return { day1, charge: weekCharge(day1) };
  });
  const weeks = [{ day1: DAY1, charge, current: true }, ...history.map((w) => ({ ...w, current: false }))];
  const maxWeek = Math.max(...weeks.map((w) => w.charge.total));
  const receiptWeek = receipt === null ? null : receipt === 0 ? { day1: DAY1, charge } : history[receipt - 1];

  const steps = [
    { n: 1, offset: DAY1, label: es ? "Cobrado" : "Charged" },
    { n: 7, offset: DAY7, label: es ? "La IA revisó" : "AI checked" },
    { n: CYCLE_DAY, offset: 0, label: es ? "Hoy · puedes objetar" : "Today · you can object" },
    { n: 9, offset: DAY9, label: es ? "Se libera" : "Released" },
  ];

  return (
    <div className={hub.page}>
      <PageHeader
        title={es ? "Pagos" : "Payouts"}
        meta={[
          es ? "Cobro semanal por adelantado" : "Charged weekly up front",
          es ? "Se libera a los creadores el Día 9" : "Released to creators on Day 9",
        ]}
        actions={
          <>
            <button type="button" className={hub.ghostBtn} onClick={() => setReceipt(0)}>
              <Receipt size={15} aria-hidden="true" />
              {es ? "Recibo" : "Receipt"}
            </button>
            {objection ? (
              <button
                type="button"
                className={hub.quietBtn}
                onClick={() => {
                  updateBrandDemo({ objection: null });
                  toast(es ? "Objeción retirada" : "Objection withdrawn");
                }}
              >
                <RotateCcw size={15} aria-hidden="true" />
                {es ? "Retirar objeción" : "Withdraw objection"}
              </button>
            ) : (
              <button type="button" className={hub.primaryBtn} onClick={() => setObjecting(true)}>
                <Flag size={15} aria-hidden="true" />
                {es ? "Objetar con motivo" : "Object with a reason"}
              </button>
            )}
          </>
        }
      />

      <div className={styles.layout}>
        <section className={`${hub.card} ${styles.week}`} aria-label={es ? "Esta semana" : "This week"}>
          <div className={styles.weekHead}>
            <div className={styles.weekTitle}>
              <span className={hub.overline}>
                {es ? `Esta semana · ${day(DAY1)} – ${day(DAY9)}` : `This week · ${day(DAY1)} – ${day(DAY9)}`}
              </span>
              <strong className={styles.total}>{formatUsd(charge.total)}</strong>
              {objection ? (
                <span className={styles.subAlert}>
                  <Flag size={14} aria-hidden="true" />
                  {es
                    ? `Objeción: “${objectionText}”. Retenemos ${formatUsd(held)}; el resto se libera el ${day(DAY9)}.`
                    : `Objection: “${objectionText}”. We hold ${formatUsd(held)}; the rest releases ${day(DAY9)}.`}
                </span>
              ) : (
                <span className={styles.subOk}>
                  <ShieldCheck size={14} aria-hidden="true" />
                  {es
                    ? `Protegido: se libera el ${day(DAY9)} si no objetas.`
                    : `Protected: releases ${day(DAY9)} unless you object.`}
                </span>
              )}
            </div>
          </div>

          <ol className={styles.timeline} aria-label={es ? "Ciclo de la semana" : "Weekly cycle"}>
            <span className={styles.timelineTrack} aria-hidden="true">
              <span className={styles.timelineFill} />
            </span>
            {steps.map((step) => (
              <li
                key={step.n}
                className={step.offset < 0 ? styles.stepDone : step.offset === 0 ? styles.stepNow : styles.stepNext}
                aria-current={step.offset === 0 ? "step" : undefined}
              >
                <span className={styles.node} aria-hidden="true">
                  {step.offset < 0 ? <Check size={11} strokeWidth={3.2} /> : step.n}
                </span>
                <strong>
                  {es ? `Día ${step.n}` : `Day ${step.n}`}
                  <span className={styles.stepDot}> · </span>
                  <span className={styles.stepDate}>{day(step.offset)}</span>
                </strong>
                <small>{step.label}</small>
              </li>
            ))}
          </ol>

          <div className={styles.money}>
            <div className={styles.moneyHead}>
              <span>{es ? `A dónde van los ${formatUsd(toCreators)}` : `Where the ${formatUsd(toCreators)} goes`}</span>
              <span className={hub.muted}>
                {es ? `${lines.length} creadores` : `${lines.length} creators`}
              </span>
            </div>
            <div className={styles.bar} role="img" aria-label={buckets.map((b) => `${bucketLabel(b.bucket, es, day(DAY9))} ${formatUsd(b.amount)}`).join(", ")}>
              {buckets.map((b) => (
                <span
                  key={b.bucket}
                  className={`${styles.segment} ${BUCKET_TONE[b.bucket]}`}
                  style={{ flexGrow: b.amount }}
                  title={`${bucketLabel(b.bucket, es, day(DAY9))} · ${formatUsd(b.amount)}`}
                />
              ))}
            </div>
            <ul className={styles.moneyLegend}>
              {buckets.map((b) => (
                <li key={b.bucket} className={BUCKET_TONE[b.bucket]}>
                  <i aria-hidden="true" />
                  <span>{bucketLabel(b.bucket, es, day(DAY9))}</span>
                  <strong>{formatUsd(b.amount)}</strong>
                </li>
              ))}
            </ul>
          </div>

          <ul className={styles.lines}>
            {lines.map((l) => {
              const Icon = STATE_ICON[l.state];
              return (
                <li key={l.id}>
                  <Face handle={l.creator} size={34} />
                  <div className={styles.lineText}>
                    <strong>{creatorName(l.creator)}</strong>
                    <span>{tx(campaignById(l.campaignId)?.title ?? { en: "", es: "" }, es)}</span>
                  </div>
                  <div className={styles.lineState}>
                    <span className={`${styles.stateChip} ${BUCKET_TONE[BUCKET[l.state]]}`}>
                      <Icon size={12} strokeWidth={2.4} aria-hidden="true" />
                      {STATE_LABEL[l.state][es ? 1 : 0]}
                    </span>
                    <span className={styles.lineNote}>{tx(l.note, es)}</span>
                  </div>
                  <strong className={styles.amount}>{formatUsd(l.payUsd)}</strong>
                  {l.state === "awaiting" ? (
                    <Link href={`/app/brand/reviews#${l.id === "pay-sofia" ? "campus-1" : "ugc-hook-2"}`} className={styles.lineAction}>
                      {es ? "Revisar" : "Review"}
                      <ArrowRight size={13} aria-hidden="true" />
                    </Link>
                  ) : (
                    <span />
                  )}
                </li>
              );
            })}
          </ul>
        </section>

        <div className={styles.side}>
          <section className={hub.card} aria-label={es ? "Desglose" : "Breakdown"}>
            <div className={hub.cardHead}>
              <h2>{es ? "Desglose de la semana" : "This week's breakdown"}</h2>
            </div>
            <Breakdown charge={charge} es={es} />
            <p className={styles.card}>
              <CreditCard size={14} aria-hidden="true" />
              {es ? "Visa •••• 4242 · Stripe de prueba · ejemplo" : "Visa •••• 4242 · Stripe test · sample data"}
            </p>
          </section>

          <section className={hub.card} aria-label={es ? "Semanas" : "Weeks"}>
            <div className={hub.cardHead}>
              <h2>{es ? "Últimas 4 semanas" : "Last 4 weeks"}</h2>
              <span className={hub.muted} style={{ fontSize: "0.76rem" }}>
                {es ? "Sin reembolsos" : "No refunds"}
              </span>
            </div>
            <ul className={styles.weeks}>
              {weeks.map((w, i) => (
                <li key={w.day1} className={w.current ? styles.weekNow : ""}>
                  <span className={styles.weekDates}>
                    {w.current ? (es ? "Esta semana" : "This week") : `${day(w.day1)} – ${day(w.day1 + 8)}`}
                  </span>
                  <span className={styles.weekBar} aria-hidden="true">
                    <span style={{ width: `${(w.charge.total / maxWeek) * 100}%` }} />
                  </span>
                  <strong className={styles.weekAmount}>{formatUsd(w.charge.total)}</strong>
                  <button
                    type="button"
                    className={styles.weekReceipt}
                    onClick={() => setReceipt(i)}
                    aria-label={es ? `Recibo ${day(w.day1)}` : `Receipt ${day(w.day1)}`}
                  >
                    <Receipt size={14} aria-hidden="true" />
                  </button>
                </li>
              ))}
            </ul>
          </section>
        </div>
      </div>

      {objecting && (
        <ObjectionDialog
          es={es}
          lines={lines}
          closesOn={day(DAY9)}
          onClose={() => setObjecting(false)}
        />
      )}

      {receiptWeek && (
        <Dialog
          title={es ? "Recibo" : "Receipt"}
          subtitle={`ONS-${String(2400 + receiptWeek.day1 + 80).padStart(5, "0")} · ${day(receiptWeek.day1)}`}
          closeLabel={es ? "Cerrar" : "Close"}
          onClose={() => setReceipt(null)}
        >
          <p className={hub.muted} style={{ fontSize: "0.86rem" }}>
            {es ? "Orbit Notes · Visa •••• 4242 (prueba de Stripe)" : "Orbit Notes · Visa •••• 4242 (Stripe test)"}
          </p>
          <Breakdown charge={receiptWeek.charge} es={es} />
          <div className={hub.actions}>
            <button type="button" className={hub.quietBtn} onClick={() => window.print()}>
              {es ? "Imprimir" : "Print"}
            </button>
            <button type="button" className={hub.primaryBtn} onClick={() => setReceipt(null)}>
              {es ? "Listo" : "Done"}
            </button>
          </div>
        </Dialog>
      )}
    </div>
  );
}

function Breakdown({ charge, es }: { charge: ReturnType<typeof weekCharge>; es: boolean }) {
  return (
    <dl className={styles.breakdown}>
      <div>
        <dt>{es ? "A creadores" : "To creators"}</dt>
        <dd>{formatUsd(charge.pay)}</dd>
      </div>
      <div>
        <dt>{es ? "Comisión Onset 10 %" : "Onset fee 10%"}</dt>
        <dd>{formatUsd(charge.fee)}</dd>
      </div>
      <div>
        <dt>{es ? "Procesamiento 4.5 %" : "Processing 4.5%"}</dt>
        <dd>{formatUsd(charge.processing)}</dd>
      </div>
      <div className={styles.breakdownTotal}>
        <dt>{es ? "Total" : "Total"}</dt>
        <dd>{formatUsd(charge.total)}</dd>
      </div>
    </dl>
  );
}

// An objection must point at a brief requirement; taste is not a reason.
function ObjectionDialog({
  es,
  lines,
  closesOn,
  onClose,
}: {
  es: boolean;
  lines: PayoutLine[];
  closesOn: string;
  onClose: () => void;
}) {
  const [picked, setPicked] = useState<string[]>([]);
  const [reason, setReason] = useState<string>("");
  const [detail, setDetail] = useState("");
  const [tried, setTried] = useState(false);
  const tooShort = detail.trim().length < 20;
  const ready = picked.length > 0 && reason && !tooShort;

  function submit() {
    setTried(true);
    if (!ready) return;
    const amount = lines.filter((l) => picked.includes(l.id)).reduce((n, l) => n + l.payUsd, 0);
    updateBrandDemo({ objection: { reason, detail: detail.trim(), creators: picked } });
    toast.success(
      es
        ? `Objeción enviada. Retenemos ${formatUsd(amount)} y respondemos en menos de 2 días hábiles.`
        : `Objection sent. We hold ${formatUsd(amount)} and reply within 2 business days.`,
    );
    onClose();
  }

  return (
    <Dialog
      title={es ? "Objetar con motivo" : "Object with a reason"}
      subtitle={
        es
          ? `Puedes objetar hasta el ${closesOn}. Solo retenemos lo que objetes.`
          : `You can object until ${closesOn}. We only hold what you object to.`
      }
      closeLabel={es ? "Cerrar" : "Close"}
      onClose={onClose}
    >
      <form
        className={styles.form}
        onSubmit={(event) => {
          event.preventDefault();
          submit();
        }}
      >
        <fieldset className={styles.fieldset}>
          <legend>{es ? "¿Qué pago?" : "Which payment?"}</legend>
          {lines.map((l) => (
            <label key={l.id} className={styles.option}>
              <input
                type="checkbox"
                checked={picked.includes(l.id)}
                onChange={(event) =>
                  setPicked((now) => (event.target.checked ? [...now, l.id] : now.filter((x) => x !== l.id)))
                }
              />
              <span>
                {creatorName(l.creator)} · {formatUsd(l.payUsd)}
              </span>
            </label>
          ))}
        </fieldset>
        <fieldset className={styles.fieldset}>
          <legend>{es ? "Motivo" : "Reason"}</legend>
          {REASONS.map((r) => (
            <label key={r.id} className={styles.option}>
              <input type="radio" name="reason" checked={reason === r.id} onChange={() => setReason(r.id)} />
              <span>{es ? r.es : r.en}</span>
            </label>
          ))}
        </fieldset>
        <label className={hub.field}>
          <span>{es ? "Explica qué requisito no se cumplió" : "Explain which requirement was missed"}</span>
          <textarea
            value={detail}
            onChange={(event) => setDetail(event.target.value)}
            placeholder={es ? "Ej. El Hook 3 no se entregó el día acordado." : "E.g. Hook 3 wasn't delivered on the agreed day."}
            rows={3}
          />
          <span className={hub.hint}>
            {es
              ? "“No me gustó” no cuenta: la objeción debe señalar un requisito del brief."
              : "“I didn't like it” doesn't count: point to a requirement in the brief."}
          </span>
        </label>
        {tried && !ready && (
          <p className={styles.error} role="alert">
            {picked.length === 0
              ? es ? "Elige al menos un pago." : "Pick at least one payment."
              : !reason
                ? es ? "Elige un motivo." : "Pick a reason."
                : es ? "Escribe al menos 20 caracteres." : "Write at least 20 characters."}
          </p>
        )}
        <div className={hub.actions}>
          <button type="button" className={hub.quietBtn} onClick={onClose}>
            {es ? "Cancelar" : "Cancel"}
          </button>
          <button type="submit" className={hub.primaryBtn}>
            {es ? "Enviar objeción" : "Send objection"}
          </button>
        </div>
      </form>
    </Dialog>
  );
}
