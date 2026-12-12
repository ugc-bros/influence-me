"use client";

import { useEffect, useRef, useState } from "react";
import Link from "next/link";
import { ArrowRight, Check, X } from "lucide-react";
import {
  BRAND_FEE_PCT, BRAND_PLANS, PROCESSING_ESTIMATE_PCT, campaignCosts, planPrice,
  type BrandPlan, type PlanCurrency, type PlanMonths,
} from "@/lib/domain";
import { Comparison } from "./Comparison";
import { OnsetSelect } from "@/components/OnsetSelect";
import controls from "@/components/OnsetSelect.module.css";
import styles from "./BrandPricing.module.css";

const periods = [[1, "Monthly"], [6, "6 months"], [12, "Annual"]] as const;
// Both markets use the dollar sign. The selected currency is shown beside the price.
function amount(value: number) {
  return "$" + value.toLocaleString("en-US", {
    minimumFractionDigits: Number.isInteger(value) ? 0 : 2,
    maximumFractionDigits: 2,
  });
}

function features(plan: BrandPlan) {
  return [
    `${plan.campaigns ?? "Unlimited"} active campaigns`,
    `${plan.seats ?? "Unlimited"} team ${plan.seats === 1 ? "seat" : "seats"}`,
    `${plan.listings ?? "Unlimited"} open campaign ${plan.listings === 1 ? "listing" : "listings"}`,
    `${plan.invites} creator invites per day`,
    plan.reporting,
    plan.support,
  ];
}

function Estimate({ plan, months, currency }: {
  plan: BrandPlan;
  months: PlanMonths;
  currency: PlanCurrency;
}) {
  const [budget, setBudget] = useState(currency === "USD" ? "500" : "10000");
  const { total, savings, monthlyBillingTotal } = planPrice(plan, currency, months);
  const valid = /^\d{1,7}([.,]\d{1,2})?$/.test(budget);
  const costs = valid ? campaignCosts(Number(budget.replace(",", "."))) : null;
  const duration = months === 1 ? "1 month" : `${months} months`;

  return (
    <>
      <h3 id="estimate-title">{plan.name} estimate</h3>
      <p>Plan your spend for {duration}. No payments in this demo.</p>
      <label htmlFor="creator-budget">Creator budget for {duration} ({currency})</label>
      <input id="creator-budget" inputMode="decimal" value={budget}
        onChange={(event) => setBudget(event.target.value)}
        aria-invalid={!valid} aria-describedby={valid ? undefined : "budget-error"} />
      {!valid && <p id="budget-error" role="alert">Use up to 7 digits and 2 decimal places. Omit thousands separators.</p>}
      <dl>
        <div>
          <dt>{plan.name} · {duration}</dt>
          <dd>{amount(total)}</dd>
        </div>
        {savings > 0 && (
          <div className={styles.saved}>
            <dt>{months} monthly payments would cost {amount(monthlyBillingTotal)}</dt>
            <dd>Save {amount(savings)}</dd>
          </div>
        )}
        <div><dt>Campaign fee ({BRAND_FEE_PCT}%)</dt><dd>{costs ? amount(costs.fee) : "N/A"}</dd></div>
        <div><dt>Est. processing ({PROCESSING_ESTIMATE_PCT}%)</dt><dd>{costs ? amount(costs.processing) : "N/A"}</dd></div>
        <div><dt>Estimated total</dt><dd aria-live="polite" aria-atomic="true">{costs ? `${amount(total + costs.total)} ${currency}` : "N/A"}</dd></div>
      </dl>
      <p>Includes your creator budget. Processing applies to that budget plus the campaign fee. {currency === "MXN" ? "The plan includes VAT. Campaign taxes are excluded." : "Taxes are excluded."}</p>
      <Link className={styles.action} href="/demo/brand">Try the brand demo <ArrowRight size={18} aria-hidden="true" /></Link>
    </>
  );
}

export function BrandPricing() {
  const [months, setMonths] = useState<PlanMonths>(1);
  const [currency, setCurrency] = useState<PlanCurrency>("USD");
  const [selected, setSelected] = useState<BrandPlan | null>(null);
  const [activeIndex, setActiveIndex] = useState(0);
  const dialog = useRef<HTMLDialogElement>(null);
  const offers = BRAND_PLANS.map((plan) => ({
    plan,
    price: planPrice(plan, currency, months),
    halfYear: planPrice(plan, currency, 6).savings,
    year: planPrice(plan, currency, 12).savings,
  }));
  const maxHalfYear = amount(Math.max(...offers.map((offer) => offer.halfYear)));
  const benefits = { 1: "Regular price", 6: `Up to ${maxHalfYear} off`, 12: "2 months free" };

  const compactBenefits = { 1: "Full rate", 6: `Save ${amount(offers[activeIndex].halfYear)}`, 12: "2 mo free" };

  useEffect(() => {
    if (selected) dialog.current?.showModal();
  }, [selected]);

  return (
    <div>
      <p className={styles.intro}>
        Creator pay, a {BRAND_FEE_PCT}% campaign fee and processing are extra.
      </p>
      <div className={styles.controls}>
        <div className={`${controls.segments} ${styles.periods}`} role="group" aria-label="Billing period">
          {periods.map(([duration, label]) => (
            <button key={duration} type="button" aria-pressed={months === duration}
              onClick={() => setMonths(duration)}>
              {label}
              <small>
                <span className={styles.wide}>{benefits[duration]}</span>
                <span className={styles.compact}>{compactBenefits[duration]}</span>
              </small>
            </button>
          ))}
        </div>
        <OnsetSelect<PlanCurrency>
          id="plan-currency"
          label="Plan currency"
          variant="pill"
          value={currency}
          onChange={setCurrency}
          options={[
            { value: "USD", label: "USD", detail: "US dollar" },
            { value: "MXN", label: "MXN", detail: "Mexican peso" },
          ]}
        />
      </div>
      <p className={styles.hint}>
        {months === 1 && "Save when you pay upfront."}
        {months === 6 && "Compared with 6 monthly payments."}
        {months === 12 && "Pay for 10 months and get 12."}
        {currency === "MXN" && " VAT included."}
      </p>
      <Comparison id="brand-plans" label="Compare monthly rates" className={styles.plans}
        selection={{ index: activeIndex, onChange: setActiveIndex }}
        options={offers.map(({ plan, price }) => ({
          name: plan.name, value: amount(price.monthly),
        }))}>
        {offers.map(({ plan, price, halfYear, year }) => {
          return (
            <article key={plan.name} className={plan.featured ? styles.featured : undefined} aria-label={plan.name}>
              <h3>{plan.name}{plan.featured && <span>Recommended</span>}</h3>
              <p className={styles.description}>{plan.description}</p>
              <div className={styles.quote} aria-live="polite" aria-atomic="true">
                <span className="sr-only">{plan.name} {months > 1 && "about "}{amount(price.monthly)} {currency} per month. </span>
                <p className={styles.price} aria-hidden="true">
                  <strong>{amount(price.monthly).split("").map((digit, i) => (
                    <span key={i + digit}>{digit}</span>
                  ))}</strong> {currency} / month{months > 1 && " avg."}
                </p>
                <p className={styles.billing} key={currency + months}>
                  {months === 1 ? (
                    <>
                      <span>6 mo <strong>Save {amount(halfYear)}</strong></span>
                      <span>1 yr <strong>Save {amount(year)}</strong></span>
                    </>
                  ) : (
                    <>
                      <span>
                        <span className="sr-only">Paying monthly for {months} months would cost </span>
                        <s>{amount(price.monthlyBillingTotal)}</s> {amount(price.total)} upfront
                      </span>
                      <strong>Save {amount(price.savings)}</strong>
                    </>
                  )}
                </p>
              </div>
              <ul>
                {features(plan).map((label) => (
                  <li key={label}><Check size={15} strokeWidth={3} aria-hidden="true" />{label}</li>
                ))}
              </ul>
              <button className={styles.action} type="button" aria-label={`Estimate costs for ${plan.name}`}
                aria-haspopup="dialog" onClick={() => setSelected(plan)}>
                Estimate costs <ArrowRight size={18} aria-hidden="true" />
              </button>
            </article>
          );
        })}
      </Comparison>
      <p className={styles.note}>
        AI briefs and <span>video </span>review<span> included</span>. <strong>No charges in this demo.</strong>
      </p>
      <dialog className={styles.estimate} ref={dialog} aria-labelledby="estimate-title" onClose={() => setSelected(null)}>
        <button type="button" aria-label="Close estimate" onClick={() => dialog.current?.close()}>
          <X size={20} aria-hidden="true" />
        </button>
        <Estimate key={currency} plan={selected ?? BRAND_PLANS[0]} currency={currency} months={months} />
      </dialog>
    </div>
  );
}
