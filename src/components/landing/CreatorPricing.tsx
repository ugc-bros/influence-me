"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import { ArrowRight, Check } from "lucide-react";
import { quoteForPeriod, type PlanMonths } from "@/lib/domain";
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

interface CreatorPlan {
  id: "starter" | "pro" | "studio";
  name: string;
  featured: boolean;
  descriptionEn: string;
  descriptionEs: string;
  prices: {
    USD: Record<PlanMonths, number>;
    MXN: Record<PlanMonths, number>;
  };
  featuresEn: readonly string[];
  featuresEs: readonly string[];
}

const CREATOR_PLANS: readonly CreatorPlan[] = [
  {
    id: "starter",
    name: "Starter",
    featured: false,
    descriptionEn: "Manage up to 2 profiles and stay consistent.",
    descriptionEs: "Administra hasta 2 perfiles con constancia.",
    prices: {
      USD: { 1: 9, 6: 46, 12: 86 },
      MXN: { 1: 149, 6: 749, 12: 1390 },
    },
    featuresEn: [
      "Up to 2 profiles (4 networks each)",
      "10 scheduled posts / month",
      "30-day channel analytics",
      "Public live Media Kit",
      "Open brand briefs & Day 9 payouts",
    ],
    featuresEs: [
      "Hasta 2 perfiles (4 redes cada uno)",
      "10 publicaciones programadas / mes",
      "Métricas de los últimos 30 días",
      "Media Kit público en vivo",
      "Briefs abiertos y pagos Día 9",
    ],
  },
  {
    id: "pro",
    name: "Pro",
    featured: true,
    descriptionEn: "Automate replies, grow with AI, and scale deals.",
    descriptionEs: "Automatiza respuestas, crece con IA y escala campañas.",
    prices: {
      USD: { 1: 19, 6: 99, 12: 182 },
      MXN: { 1: 299, 6: 1549, 12: 2890 },
    },
    featuresEn: [
      "Up to 4 profiles (4 networks each)",
      "Unlimited posts & auto-queues",
      "AI best days & posting times",
      "Auto-replies to comments & DMs",
      "Unlimited AI hooks & brief checks",
      "Full analytics & verified views",
    ],
    featuresEs: [
      "Hasta 4 perfiles (4 redes cada uno)",
      "Publicaciones ilimitadas y colas",
      "Mejores días y horas con IA",
      "Respuestas automáticas e Inbox",
      "Hooks y revisión de briefs con IA",
      "Analítica completa y vistas verificadas",
    ],
  },
  {
    id: "studio",
    name: "Studio",
    featured: false,
    descriptionEn: "Scale multiple campaigns with your team.",
    descriptionEs: "Escala múltiples campañas con tu equipo.",
    prices: {
      USD: { 1: 39, 6: 199, 12: 374 },
      MXN: { 1: 649, 6: 3290, 12: 6190 },
    },
    featuresEn: [
      "Up to 10 profiles (4 networks each)",
      "Up to 3 collaborators with approvals",
      "Everything in Pro, unlimited",
      "Competitor benchmarking",
      "Branded Media Kits & PDF reports",
      "Priority support",
    ],
    featuresEs: [
      "Hasta 10 perfiles (4 redes cada uno)",
      "Hasta 3 colaboradores con aprobación",
      "Todo lo de Pro sin límites",
      "Análisis de competidores",
      "Media Kits y reportes en PDF",
      "Soporte prioritario",
    ],
  },
];

function localPrice(
  plan: CreatorPlan,
  currency: DisplayCurrency,
  months: PlanMonths,
) {
  if (currency === "USD" || currency === "MXN") {
    const table = plan.prices[currency];
    return quoteForPeriod(table[1], table[months], months);
  }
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

export function CreatorPricing({
  initialCurrency,
}: {
  initialCurrency: DisplayCurrency;
}) {
  const [locale] = useLocale();
  const es = locale === "es";
  const [months, setMonths] = useState<PlanMonths>(1);
  const [currency, setCurrency] = useState<DisplayCurrency>(initialCurrency);
  const amount = formatter(currency);

  useEffect(() => {
    if (initialCurrency !== "USD") return;
    const detected = detectBrowserCurrency();
    if (!detected || detected === "USD") return;
    const timer = window.setTimeout(() => setCurrency(detected), 0);
    return () => window.clearTimeout(timer);
  }, [initialCurrency]);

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

  const offers = CREATOR_PLANS.map((plan) => ({
    plan,
    price: localPrice(plan, currency, months),
    halfYear: localPrice(plan, currency, 6).savings,
    year: localPrice(plan, currency, 12).savings,
  }));

  function changeCurrency(next: DisplayCurrency) {
    setCurrency(next);
    document.cookie = `onset-currency=${next}; Path=/; Max-Age=15552000; SameSite=Lax`;
  }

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
          ? "Empieza con 14 días gratis en cualquier plan. Cada perfil incluye tus 4 redes conectadas (TikTok, Instagram, YouTube y Facebook)."
          : "Start with 14 days free on any plan. Each profile includes all 4 networks (TikTok, Instagram, YouTube & Facebook)."}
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
          id="creator-plan-currency"
          label={es ? "Moneda del plan" : "Plan currency"}
          variant="pill"
          value={currency}
          onChange={changeCurrency}
          options={currencyOptions}
        />
      </div>

      <Comparison
        id="creator-plans"
        label={es ? "Comparar paquetes de creador" : "Compare creator packages"}
        className={styles.plans}
        options={offers.map(({ plan, price }) => ({
          name: plan.name,
          value: amount(price.monthly),
        }))}
      >
        {offers.map(({ plan, price, halfYear, year }) => (
          <article
            key={plan.id}
            className={plan.featured ? styles.featured : undefined}
            aria-label={plan.name}
          >
            <h3>
              {plan.name}
              {plan.featured && (
                <span>{es ? "Más popular" : "Most popular"}</span>
              )}
            </h3>
            <p className={styles.description}>
              {es ? plan.descriptionEs : plan.descriptionEn}
            </p>
            <div className={styles.quote} aria-live="polite" aria-atomic="true">
              <span className="sr-only">
                {plan.name} {amount(price.monthly)} {currency}{" "}
                {es ? "por mes." : "per month."}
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
              {(es ? plan.featuresEs : plan.featuresEn).map((feat) => (
                <li key={feat}>
                  <Check size={15} strokeWidth={3} aria-hidden="true" />
                  {feat}
                </li>
              ))}
            </ul>
            <Link
              href={`/onboarding?role=creator&plan=${plan.id}`}
              transitionTypes={["nav-forward"]}
              className={styles.action}
            >
              <span>
                {es
                  ? `Probar ${plan.name} · 14 días gratis`
                  : `Start ${plan.name} · 14 days free`}
              </span>
              <ArrowRight size={18} aria-hidden="true" />
            </Link>
          </article>
        ))}
      </Comparison>

      <p className={styles.note}>
        {currency === "MXN" ? (
          es ? (
            "Los planes incluyen IVA. "
          ) : (
            "Plans include VAT. "
          )
        ) : currency !== "USD" ? (
          <>
            {es ? "Estimado desde USD" : "Estimated from USD"} ·{" "}
            <time>{rates[currency].date}</time>.{" "}
          </>
        ) : null}
        <strong>
          {es
            ? "14 días gratis al empezar · Pagos protegidos Día 9 en todos los paquetes · Auto-DMs vía API oficial en Instagram y Facebook."
            : "14-day free trial included · Protected Day 9 brand payouts on every package · Auto-DMs via official Instagram & Facebook APIs."}
        </strong>
      </p>
    </div>
  );
}
