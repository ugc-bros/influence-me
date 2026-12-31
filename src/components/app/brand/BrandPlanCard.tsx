"use client";

import { useState } from "react";
import { useQuery } from "@tanstack/react-query";
import { CreditCard } from "lucide-react";
import { toast } from "sonner";
import { Loading } from "@/app/onboarding/CreatorParts";
import { callApi } from "@/lib/api-client";
import type { Brand } from "@/lib/brand-form";
import type { Text } from "@/lib/creator-onboarding";
import { useLocale } from "@/lib/i18n";
import type { useBrands } from "./BrandProfileCard";
import hub from "./hub.module.css";
import styles from "./settings.module.css";

type Status = "trialing" | "active" | "paused" | "past_due" | "ended";
type Subscription = {
  plan: { id: string; key: string; name: string }; term_months: number; status: Status; paid_through: string;
  cancel_at_period_end: boolean; payment_failed_at: string | null;
};
type Plan = { id: string; key: string; name: string; prices: { currency: string; term_months: number; amount_cents: number }[] };
type Card = { brand: string; last4: string; exp_month: number; exp_year: number };
type Charge = { id: string; amount_cents: number; tax_cents: number; currency: string; covers_from: string; covers_to: string };
type Loaded = { subscription: Subscription | null; plans: Plan[]; card: Card | null; charges: Charge[] };
type Action = "pause" | "resume" | "cancel";

const chips: Record<Status, [style: string, text: Text]> = {
  trialing: [hub.chip_scheduled, ["Free trial", "Prueba gratis"]],
  active: [hub.chip_approved, ["Active", "Activa"]],
  paused: [hub.chip_planned, ["Paused", "En pausa"]],
  past_due: [hub.chip_changes, ["Payment due", "Pago pendiente"]],
  ended: [hub.chip_planned, ["Ended", "Terminada"]],
};
const terms: [months: number, text: Text][] = [[1, ["Monthly", "Mensual"]], [6, ["6 months", "6 meses"]], [12, ["12 months", "12 meses"]]];

const failed: Text = ["Something went wrong. Please try again.", "Algo falló. Intenta de nuevo."];
const refusals: Record<string, Text> = {
  payment_failed: ["The bank declined the charge. Try another card.", "El banco rechazó el cobro. Prueba con otra tarjeta."],
  payment_method_required: ["Add a card first.", "Primero agrega una tarjeta."],
  subscription_exists: ["Your brand already has a subscription.", "Tu marca ya tiene una suscripción."],
  subscription_in_progress: ["Another request is still in progress. Try again in a minute.", "Hay otra solicitud en proceso. Intenta de nuevo en un minuto."],
  active_contracts: ["You cannot pause while you have active contracts.", "No puedes pausar mientras tengas contratos activos."],
  brand_not_active: ["Your brand is suspended or closed.", "Tu marca está suspendida o cerrada."],
};
const done: Record<Action, Text> = {
  pause: ["Subscription paused", "Suscripción en pausa"],
  resume: ["Subscription resumed", "Suscripción reanudada"],
  cancel: ["Your subscription will not renew", "Tu suscripción no se renovará"],
};

const capital = (word: string) => word[0].toUpperCase() + word.slice(1);
/** The API names the plans in Spanish. Their keys are the English names. */
const nameOf = ({ key, name }: { key: string; name: string }, es: boolean) => (es ? name : capital(key));

/** Whether the owner comes back from saving a card, which Stripe confirms to the server a moment later. */
const returned = () => new URLSearchParams(window.location.search).get("card") === "saved";

async function load(base: string, owner: boolean): Promise<{ data: Loaded; code?: undefined } | { data?: undefined; code: string }> {
  const [subscription, plans, charges, card] = await Promise.all([
    callApi<Subscription>(`${base}/subscription`),
    callApi<{ plans: Plan[] }>("/api/v1/plans"),
    callApi<{ subscription_charges: Charge[] }>(`${base}/subscription-charges`),
    // The API shows the card only to whoever manages the subscription.
    owner ? callApi<Card>(`${base}/payment-method`) : { code: "payment_method_not_found" },
  ]);
  if (subscription.code && subscription.code !== "subscription_not_found") return { code: subscription.code };
  if (card.code && card.code !== "payment_method_not_found") return { code: card.code };
  if (!plans.data) return { code: plans.code };
  if (!charges.data) return { code: charges.code };
  return { data: {
    subscription: subscription.data ?? null, plans: plans.data.plans, charges: charges.data.subscription_charges,
    card: ("data" in card && card.data) || null,
  } };
}

/** The plan, the card and the charges of a signed-in brand. */
export function BrandPlanCard({ brand, loaded, code, onRetry }: ReturnType<typeof useBrands>) {
  const es = useLocale()[0] === "es";
  // The profile card already says that there is no brand.
  if (loaded && !brand) return null;
  return (
    <section id="plan" className={hub.card} aria-label={es ? "Plan y tarjeta" : "Plan and card"}>
      <div className={hub.cardHead}>
        <h2>{es ? "Plan y tarjeta" : "Plan and card"}</h2>
      </div>
      {brand ? <PlanDetails key={brand.id} brand={brand} />
        : <Loading code={code} what={["your plan", "tu plan"]} onRetry={onRetry} />}
    </section>
  );
}

function PlanDetails({ brand }: { brand: Brand }) {
  const es = useLocale()[0] === "es";
  const lang = es ? 1 : 0;
  const base = `/api/v1/brands/${brand.id}`;
  // The API decides who can. This only avoids buttons that would be refused.
  const owner = brand.role === "owner";
  const { data, isFetching, refetch } = useQuery({
    queryKey: ["brand-plan", brand.id],
    queryFn: () => load(base, owner).catch(() => ({ data: undefined, code: "internal" })),
    staleTime: 0,
    gcTime: 0,
    refetchInterval: ({ state }) => (returned() && state.dataUpdateCount < 5 ? 2000 : false),
  });
  const [busy, setBusy] = useState(false);
  const [problem, setProblem] = useState<Text>();
  const [confirming, setConfirming] = useState<Action>();

  if (!data?.data) return <Loading code={isFetching ? undefined : data?.code} what={["your plan", "tu plan"]} onRetry={() => refetch()} />;
  const { subscription, plans, card, charges } = data.data;
  const current = subscription?.status !== "ended" ? subscription : null;

  const money = (cents: number, currency: string) =>
    new Intl.NumberFormat(es ? "es-MX" : "en-US", { style: "currency", currency, currencyDisplay: "code" }).format(cents / 100);
  // At noon, so that no time zone moves the day.
  const day = (date: string) => new Date(`${date}T12:00:00`).toLocaleDateString(es ? "es-MX" : "en-US", { dateStyle: "medium" });
  const priceOf = (planId: string, months: number) => plans.find(({ id }) => id === planId)?.prices
    .find((price) => price.currency === brand.charge_currency && price.term_months === months);

  async function send(path: string, body?: object) {
    setBusy(true);
    setProblem(undefined);
    const result = await callApi<{ url?: string }>(`${base}/${path}`, body, "POST")
      .catch(() => ({ data: undefined, code: "internal" }));
    if (!result.data) setProblem(refusals[result.code ?? ""] ?? failed);
    return result.data;
  }

  async function addCard() {
    const opened = await send("payment-method");
    // Stays busy while the browser leaves for Stripe.
    if (opened?.url) return window.location.assign(opened.url);
    setBusy(false);
  }

  async function change(path: string, text: Text, body?: object) {
    const changed = await send(path, body);
    await refetch();
    setConfirming(undefined);
    setBusy(false);
    if (changed) toast.success(text[lang]);
  }

  const resumePrice = current && priceOf(current.plan.id, current.term_months);
  const questions: Record<Action, Text> = {
    pause: [
      "The pause starts now: you lose the days left of this month, and you cannot publish or sign. Resuming charges a new month.",
      "La pausa empieza ahora: pierdes los días que quedan de este mes y no puedes publicar ni firmar. Al reanudar se cobra un mes nuevo.",
    ],
    resume: resumePrice ? [
      `We will charge ${money(resumePrice.amount_cents, brand.charge_currency)} now for a new month.`,
      `Cobraremos ${money(resumePrice.amount_cents, brand.charge_currency)} ahora por un mes nuevo.`,
    ] : failed,
    cancel: current?.status === "paused" || current?.payment_failed_at
      ? ["Your subscription ends now.", "Tu suscripción termina ahora."]
      : [`You keep your plan until ${current && day(current.paid_through)}, and it does not renew.`,
        `Conservas tu plan hasta el ${current && day(current.paid_through)} y no se renueva.`],
  };
  const labels: Record<Action, Text> = {
    pause: ["Pause", "Pausar"], resume: ["Resume", "Reanudar"], cancel: ["Do not renew", "No renovar"],
  };
  if (current?.status === "paused" || current?.payment_failed_at) labels.cancel = ["End subscription", "Terminar suscripción"];
  const actions: Action[] = !owner || !current ? [] : [
    ...(current.status === "paused" && resumePrice ? ["resume" as const] : []),
    ...(current.status === "active" && current.term_months === 1 && !current.payment_failed_at ? ["pause" as const] : []),
    ...(current.cancel_at_period_end ? [] : ["cancel" as const]),
  ];
  const [chip, status] = chips[current?.status ?? "ended"];

  return (
    <>
      {current && (
        <div className={styles.plan}>
          <div>
            <strong>{nameOf(current.plan, es)}</strong>
            <span>
              {terms.find(([months]) => months === current.term_months)?.[1][lang]}
              {current.status !== "paused" && current.status !== "past_due" && !current.payment_failed_at && ` · ${
                current.cancel_at_period_end ? (es ? "Termina el " : "Ends on ")
                  : current.status === "trialing" ? (es ? "Primer cobro el " : "First charge on ")
                    : es ? "Se renueva el " : "Renews on "}${day(current.paid_through)}`}
            </span>
          </div>
          <span className={`${hub.chip} ${chip}`}>{status[lang]}</span>
        </div>
      )}
      {current?.payment_failed_at && (
        <p role="alert" className="text-sm text-error">
          {current.status === "past_due"
            ? es ? "Tu pago sigue pendiente: no puedes publicar ni firmar contratos. Cambia la tarjeta para volver a intentar el cobro."
              : "Your payment is still due: you cannot publish or sign contracts. Change the card to try the charge again."
            : es ? "No pudimos cobrar la renovación. Cambia la tarjeta en 24 horas para no perder el acceso."
              : "We could not charge the renewal. Change the card within 24 hours to keep your access."}
        </p>
      )}
      {!current && !owner && <p className={hub.muted}>{es ? "Tu marca no tiene un plan." : "Your brand has no plan."}</p>}

      {owner && (
        <div className={styles.cardRow}>
          <CreditCard size={18} aria-hidden="true" />
          <span>
            <strong>{card ? `${capital(card.brand)} •••• ${card.last4}` : es ? "Sin tarjeta" : "No card yet"}</strong>
            <span>
              {card ? `${es ? "Vence" : "Expires"} ${String(card.exp_month).padStart(2, "0")}/${card.exp_year % 100}`
                : es ? "La guardas en Stripe, no aquí" : "You save it in Stripe, not here"}
            </span>
          </span>
          <button type="button" className={hub.textLink} disabled={busy} onClick={addCard}>
            {card ? (es ? "Cambiar" : "Change") : es ? "Agregar tarjeta" : "Add card"}
          </button>
        </div>
      )}

      {!current && owner && (
        <Subscribe plans={plans} currency={brand.charge_currency} trial={!subscription} ready={card !== null} busy={busy} money={money}
          onSubmit={(body) => change("subscription", ["Subscription started", "Suscripción contratada"], body)} />
      )}

      {confirming ? (
        <div className={styles.confirm} role="group" aria-label={labels[confirming][lang]}>
          <p>{questions[confirming][lang]}</p>
          <div className={hub.actions}>
            <button type="button" className={hub.quietBtn} disabled={busy} autoFocus onClick={() => setConfirming(undefined)}>
              {es ? "Volver" : "Go back"}
            </button>
            <button type="button" className={hub.primaryBtn} disabled={busy}
              onClick={() => change(`subscription/${confirming}`, done[confirming])}>
              {busy ? (es ? "Un momento..." : "One moment...") : labels[confirming][lang]}
            </button>
          </div>
        </div>
      ) : actions.length > 0 && (
        <div className={hub.actions}>
          {actions.map((action) => (
            <button key={action} type="button" className={action === "resume" ? hub.primaryBtn : hub.quietBtn} disabled={busy}
              onClick={() => { setProblem(undefined); setConfirming(action); }}>
              {labels[action][lang]}
            </button>
          ))}
        </div>
      )}
      {problem && <p role="alert" className="text-sm text-error">{problem[lang]}</p>}

      <h3 className={styles.chargesTitle}>{es ? "Cobros" : "Charges"}</h3>
      {charges.length === 0 && <p className={hub.muted} style={{ fontSize: "0.82rem" }}>{es ? "Todavía no hay cobros." : "No charges yet."}</p>}
      <ul className={styles.charges}>
        {charges.map((charge) => (
          <li key={charge.id}>
            <span>{day(charge.covers_from)} – {day(charge.covers_to)}</span>
            <span>
              <strong>{money(charge.amount_cents, charge.currency)}</strong>
              {charge.tax_cents > 0 && <span>{es ? "IVA incluido: " : "VAT included: "}{money(charge.tax_cents, charge.currency)}</span>}
            </span>
          </li>
        ))}
      </ul>
    </>
  );
}

function Subscribe({ plans, currency, trial, ready, busy, money, onSubmit }: {
  plans: Plan[]; currency: string; trial: boolean; ready: boolean; busy: boolean;
  money: (cents: number, currency: string) => string; onSubmit: (body: object) => void;
}) {
  const es = useLocale()[0] === "es";
  const lang = es ? 1 : 0;
  const [planId, setPlanId] = useState(plans[0]?.id);
  const [months, setMonths] = useState(1);
  const [free, setFree] = useState(true);
  const priceOf = (plan?: Plan) => plan?.prices.find((price) => price.currency === currency && price.term_months === months);
  const price = priceOf(plans.find(({ id }) => id === planId));
  const total = price && money(price.amount_cents, currency);
  const withTrial = trial && free;

  return (
    <form className={styles.form} onSubmit={(event) => {
      event.preventDefault();
      onSubmit({ plan_id: planId, term_months: months, currency, skip_trial: !withTrial });
    }}>
      <label className={hub.field}>
        <span>Plan</span>
        <select value={planId} onChange={(event) => setPlanId(event.target.value)}>
          {plans.map((plan) => {
            const offered = priceOf(plan);
            return offered && <option key={plan.id} value={plan.id}>{nameOf(plan, es)} · {money(offered.amount_cents, currency)}</option>;
          })}
        </select>
      </label>
      <label className={hub.field}>
        <span>{es ? "Plazo" : "Term"}</span>
        <select value={months} onChange={(event) => setMonths(Number(event.target.value))}>
          {terms.map(([value, text]) => <option key={value} value={value}>{text[lang]}</option>)}
        </select>
      </label>
      {trial && (
        <label className={styles.trial}>
          <input type="checkbox" checked={free} onChange={(event) => setFree(event.target.checked)} />
          <span>{es ? "Empezar con 1 mes gratis" : "Start with 1 month free"}</span>
        </label>
      )}
      <p className={hub.muted} style={{ fontSize: "0.82rem" }}>
        {withTrial
          ? es ? `Hoy no pagas nada. En un mes cobraremos ${total}.` : `You pay nothing today. We will charge ${total} in a month.`
          : es ? `Hoy cobraremos ${total}.` : `We will charge ${total} today.`}
        {" "}{es ? "Se renueva solo al mismo plazo; puedes evitarlo cuando quieras." : "It renews for the same term; you can stop it at any time."}
        {" "}{currency === "MXN" ? (es ? "Incluye IVA." : "VAT included.") : null}
      </p>
      <div className={hub.actions}>
        <button type="submit" className={hub.primaryBtn} disabled={busy || !ready || !price} aria-describedby={ready ? undefined : "card-first"}>
          {busy ? (es ? "Un momento..." : "One moment...") : withTrial ? (es ? "Empezar prueba" : "Start trial") : es ? "Contratar" : "Subscribe"}
        </button>
      </div>
      {!ready && <p id="card-first" className={hub.hint}>{refusals.payment_method_required[lang]}</p>}
    </form>
  );
}
