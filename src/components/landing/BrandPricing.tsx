"use client";

import { useEffect, useRef, useState } from "react";
import Link from "next/link";
import { ArrowRight, Check, X } from "lucide-react";
import {
  BRAND_FEE_PCT,
  BRAND_PLANS,
  PROCESSING_ESTIMATE_PCT,
  campaignCosts,
  planPrice,
  quoteForPeriod,
  type BrandPlan,
  type PlanMonths,
} from "@/lib/domain";
import { useLocale } from "@/lib/i18n";
import {
  currencies,
  currencyOptions,
  detectBrowserCurrency,
  type DisplayCurrency,
} from "@/lib/markets";
import rates from "@/lib/reference-rates.json";
import { Comparison } from "./Comparison";
import { OnsetSelect } from "@/components/OnsetSelect";
import controls from "@/components/OnsetSelect.module.css";
import styles from "./BrandPricing.module.css";

function localPrice(
  plan: BrandPlan,
  currency: DisplayCurrency,
  months: PlanMonths,
) {
  if (currency === "USD" || currency === "MXN")
    return planPrice(plan, currency, months);
  const rate = rates[currency].rate;
  return quoteForPeriod(
    Math.round(plan.prices.USD[1] * rate),
    Math.round(plan.prices.USD[months] * rate),
    months,
  );
}

function formatter(currency: DisplayCurrency) {
  return (value: number) =>
    currencies[currency].symbol +
    value.toLocaleString("en-US", {
      minimumFractionDigits: Number.isInteger(value) ? 0 : 2,
      maximumFractionDigits: 2,
    });
}

function planDescription(plan: BrandPlan, es: boolean) {
  if (!es) return plan.description;
  if (plan.name === "Basic") return "Lanza tus primeras campañas en solitario.";
  if (plan.name === "Growth") return "Mide resultados por cada creador.";
  return "Gestiona un programa amplio de creadores.";
}

function planFeatures(plan: BrandPlan, es: boolean) {
  if (!es) {
    return [
      `${plan.campaigns ?? "Unlimited"} active campaigns`,
      `${plan.seats ?? "Unlimited"} team ${plan.seats === 1 ? "seat" : "seats"}`,
      `${plan.listings ?? "Unlimited"} open campaign ${plan.listings === 1 ? "listing" : "listings"}`,
      `${plan.invites} creator invites per day`,
      plan.reporting,
      plan.support,
    ];
  }
  const reportingEs =
    plan.name === "Basic"
      ? "Reportes de entregas y publicación"
      : plan.name === "Growth"
        ? "Vistas, interacción y CPM por creador"
        : "Reportes semanales personalizados";
  const supportEs =
    plan.name === "Basic"
      ? "Soporte por correo"
      : plan.name === "Growth"
        ? "Soporte por chat"
        : "Soporte prioritario dedicado";
  return [
    `${plan.campaigns ?? "Campañas"} ${plan.campaigns ? "campañas activas" : "activas ilimitadas"}`,
    `${plan.seats ?? "Asientos"} ${plan.seats === 1 ? "asiento de equipo" : plan.seats ? "asientos de equipo" : "de equipo ilimitados"}`,
    `${plan.listings ?? "Briefs"} ${plan.listings === 1 ? "brief abierto" : plan.listings ? "briefs abiertos" : "abiertos ilimitados"}`,
    `${plan.invites} invitaciones a creadores por día`,
    reportingEs,
    supportEs,
  ];
}

function Estimate({
  plan,
  months,
  currency,
  es,
}: {
  plan: BrandPlan;
  months: PlanMonths;
  currency: DisplayCurrency;
  es: boolean;
}) {
  const amount = formatter(currency);
  const [budget, setBudget] = useState(() => {
    if (currency === "USD") return "500";
    if (currency === "MXN") return "10000";
    return String(Math.round(500 * rates[currency].rate));
  });
  const { total, savings, monthlyBillingTotal } = localPrice(
    plan,
    currency,
    months,
  );
  const valid = /^\d{1,7}([.,]\d{1,2})?$/.test(budget);
  const costs = valid ? campaignCosts(Number(budget.replace(",", "."))) : null;
  const duration =
    months === 1
      ? es
        ? "1 mes"
        : "1 month"
      : es
        ? `${months} meses`
        : `${months} months`;

  return (
    <>
      <h3 id="estimate-title">
        {es ? `Estimado ${plan.name}` : `${plan.name} estimate`}
      </h3>
      <p>
        {es
          ? `Planea tu inversión para ${duration}. Sin cobros en este demo.`
          : `Plan your spend for ${duration}. No payments in this demo.`}
      </p>
      {currency !== "USD" && currency !== "MXN" && (
        <p>
          {es
            ? `Convertido desde una suscripción de USD ${plan.prices.USD[months]} al tipo de cambio de referencia del ${rates[currency].date}.`
            : `Converted from a USD ${plan.prices.USD[months]} subscription at the ${rates[currency].date} reference rate.`}
        </p>
      )}
      <label htmlFor="creator-budget">
        {es
          ? `Presupuesto para creadores en ${duration} (${currency})`
          : `Creator budget for ${duration} (${currency})`}
      </label>
      <input
        id="creator-budget"
        inputMode="decimal"
        value={budget}
        onChange={(event) => setBudget(event.target.value)}
        aria-invalid={!valid}
        aria-describedby={valid ? undefined : "budget-error"}
      />
      {!valid && (
        <p id="budget-error" role="alert">
          {es
            ? "Usa hasta 7 dígitos y 2 decimales, sin separadores de miles."
            : "Use up to 7 digits and 2 decimal places. Omit thousands separators."}
        </p>
      )}
      <dl>
        <div>
          <dt>
            {plan.name} · {duration}
          </dt>
          <dd>{amount(total)}</dd>
        </div>
        {savings > 0 && (
          <div className={styles.saved}>
            <dt>
              {es
                ? `${months} pagos mensuales costarían ${amount(monthlyBillingTotal)}`
                : `${months} monthly payments would cost ${amount(monthlyBillingTotal)}`}
            </dt>
            <dd>
              {es ? "Ahorras" : "Save"} {amount(savings)}
            </dd>
          </div>
        )}
        <div>
          <dt>
            {es ? "Comisión de campaña" : "Campaign fee"} ({BRAND_FEE_PCT}%)
          </dt>
          <dd>{costs ? amount(costs.fee) : "N/A"}</dd>
        </div>
        <div>
          <dt>
            {es ? "Procesamiento est." : "Est. processing"} (
            {PROCESSING_ESTIMATE_PCT}%)
          </dt>
          <dd>{costs ? amount(costs.processing) : "N/A"}</dd>
        </div>
        <div>
          <dt>{es ? "Total estimado" : "Estimated total"}</dt>
          <dd aria-live="polite" aria-atomic="true">
            {costs ? `${amount(total + costs.total)} ${currency}` : "N/A"}
          </dd>
        </div>
      </dl>
      <p>
        {es
          ? `Incluye tu presupuesto para creadores. El procesamiento aplica a ese presupuesto más la comisión. ${currency === "MXN" ? "El plan incluye IVA." : "Impuestos no incluidos."}`
          : `Includes your creator budget. Processing applies to that budget plus the campaign fee. ${currency === "MXN" ? "The plan includes VAT. Campaign taxes are excluded." : "Taxes are excluded."}`}
      </p>
      <Link className={styles.action} href="/demo/brand">
        {es ? "Probar demo de marca" : "Try the brand demo"}{" "}
        <ArrowRight size={18} aria-hidden="true" />
      </Link>
    </>
  );
}

export function BrandPricing({
  initialCurrency,
}: {
  initialCurrency: DisplayCurrency;
}) {
  const [locale] = useLocale();
  const es = locale === "es";
  const [months, setMonths] = useState<PlanMonths>(1);
  const [currency, setCurrency] = useState(initialCurrency);
  const amount = formatter(currency);

  useEffect(() => {
    if (initialCurrency !== "USD") return;
    const detected = detectBrowserCurrency();
    if (!detected || detected === "USD") return;
    const timer = window.setTimeout(() => setCurrency(detected), 0);
    return () => window.clearTimeout(timer);
  }, [initialCurrency]);
  const [selected, setSelected] = useState<BrandPlan | null>(null);
  const dialog = useRef<HTMLDialogElement>(null);

  const periods = es
    ? ([
        [1, "Mensual"],
        [6, "6 meses"],
        [12, "Anual"],
      ] as const)
    : ([
        [1, "Monthly"],
        [6, "6 months"],
        [12, "Annual"],
      ] as const);

  const offers = BRAND_PLANS.map((plan) => ({
    plan,
    price: localPrice(plan, currency, months),
    halfYear: localPrice(plan, currency, 6).savings,
    year: localPrice(plan, currency, 12).savings,
  }));

  function changeCurrency(next: DisplayCurrency) {
    setCurrency(next);
    document.cookie = `onset-currency=${next}; Path=/; Max-Age=15552000; SameSite=Lax`;
  }

  useEffect(() => {
    if (selected) dialog.current?.showModal();
  }, [selected]);

  return (
    <div
      className={
        ["ARS", "CLP", "COP"].includes(currency)
          ? styles.largeAmounts
          : undefined
      }
    >
      <p className={styles.intro}>
        {es
          ? `Empieza con 14 días gratis en cualquier plan. El pago a creadores, la comisión de campaña del ${BRAND_FEE_PCT}% y el procesamiento se calculan aparte.`
          : `Start with 14 days free on every plan. Creator pay, a ${BRAND_FEE_PCT}% campaign fee and processing are extra.`}
      </p>
      <div className={styles.controls}>
        <div
          className={`${controls.segments} ${styles.periods}`}
          role="group"
          aria-label={es ? "Periodo de facturación" : "Billing period"}
        >
          {periods.map(([duration, label]) => (
            <button
              key={duration}
              type="button"
              aria-pressed={months === duration}
              onClick={() => setMonths(duration)}
            >
              {label}
            </button>
          ))}
        </div>
        <OnsetSelect<DisplayCurrency>
          id="plan-currency"
          label={es ? "Moneda del plan" : "Plan currency"}
          variant="pill"
          value={currency}
          onChange={changeCurrency}
          options={currencyOptions}
        />
      </div>
      <Comparison
        id="brand-plans"
        label={es ? "Comparar tarifas mensuales" : "Compare monthly rates"}
        className={styles.plans}
        options={offers.map(({ plan, price }) => ({
          name: plan.name,
          value: amount(price.monthly),
        }))}
      >
        {offers.map(({ plan, price, halfYear, year }) => (
          <article
            key={plan.name}
            className={plan.featured ? styles.featured : undefined}
            aria-label={plan.name}
          >
            <h3>
              {plan.name}
              {plan.featured && (
                <span>{es ? "Recomendado" : "Recommended"}</span>
              )}
            </h3>
            <p className={styles.description}>{planDescription(plan, es)}</p>
            <div className={styles.quote} aria-live="polite" aria-atomic="true">
              <span className="sr-only">
                {plan.name} {months > 1 && (es ? "aprox. " : "about ")}
                {amount(price.monthly)} {currency} {es ? "por mes." : "per month."}{" "}
              </span>
              <p className={styles.price} aria-hidden="true">
                <strong>
                  {amount(price.monthly)
                    .split("")
                    .map((digit, i) => (
                      <span key={i + digit}>{digit}</span>
                    ))}
                </strong>{" "}
                {currency} / {es ? "mes" : "month"}
              </p>
              <p className={styles.billing} key={currency + months}>
                {months === 1 ? (
                  <>
                    <span>
                      6 {es ? "meses" : "mo"}{" "}
                      <strong>
                        {es ? "Ahorra" : "Save"} {amount(halfYear)}
                      </strong>
                    </span>
                    <span>
                      1 {es ? "año" : "yr"}{" "}
                      <strong>
                        {es ? "Ahorra" : "Save"} {amount(year)}
                      </strong>
                    </span>
                  </>
                ) : (
                  <>
                    <span>
                      <span className="sr-only">
                        {es
                          ? `Pagar mes a mes durante ${months} meses costaría `
                          : `Paying monthly for ${months} months would cost `}
                      </span>
                      <s>{amount(price.monthlyBillingTotal)}</s>{" "}
                      {amount(price.total)} {es ? "al inicio" : "upfront"}
                    </span>
                    <strong>
                      {es ? "Ahorra" : "Save"} {amount(price.savings)}
                    </strong>
                  </>
                )}
              </p>
            </div>
            <ul>
              {planFeatures(plan, es).map((label) => (
                <li key={label}>
                  <Check size={15} strokeWidth={3} aria-hidden="true" />
                  {label}
                </li>
              ))}
            </ul>
            <button
              className={styles.action}
              type="button"
              aria-label={
                es
                  ? `Estimar costos para ${plan.name}`
                  : `Estimate costs for ${plan.name}`
              }
              aria-haspopup="dialog"
              onClick={() => setSelected(plan)}
            >
              {es ? "Estimar costos" : "Estimate costs"}{" "}
              <ArrowRight size={18} aria-hidden="true" />
            </button>
          </article>
        ))}
      </Comparison>
      <p className={styles.note}>
        {currency === "USD" ? (
          es ? (
            "Briefs con IA y revisión de video incluidos. "
          ) : (
            "AI briefs and video review included. "
          )
        ) : currency === "MXN" ? (
          es ? (
            "Los planes incluyen IVA. "
          ) : (
            "Plans include VAT. "
          )
        ) : (
          <>
            {es ? "Estimado desde USD" : "Estimated from USD"} ·{" "}
            <time>{rates[currency].date}</time>.{" "}
          </>
        )}
        <strong>
          {es
            ? "Incluye 14 días gratis · Sin cargos en este demo."
            : "14-day free trial included · No charges in this demo."}
        </strong>
      </p>
      <dialog
        className={styles.estimate}
        ref={dialog}
        aria-labelledby="estimate-title"
        onClose={() => setSelected(null)}
      >
        <button
          type="button"
          aria-label={es ? "Cerrar estimado" : "Close estimate"}
          onClick={() => dialog.current?.close()}
        >
          <X size={20} aria-hidden="true" />
        </button>
        <Estimate
          key={currency}
          plan={selected ?? BRAND_PLANS[0]}
          currency={currency}
          months={months}
          es={es}
        />
      </dialog>
    </div>
  );
}
