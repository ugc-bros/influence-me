import assert from "node:assert/strict";
import { test } from "node:test";
import {
  BRAND_PLANS, calculatePayoutBreakdown, campaignCosts, planPrice,
} from "../src/lib/domain.ts";

test("subscription totals use the fixed price for each market and period", () => {
  const periods = [1, 6, 12];
  const totals = {
    USD: [[19, 99, 190], [49, 265, 490], [119, 639, 1190]],
    MXN: [[299, 1599, 2990], [799, 4299, 7990], [1999, 10799, 19990]],
  };
  for (const [currency, prices] of Object.entries(totals)) {
    for (const [index, plan] of BRAND_PLANS.entries()) {
      for (const [term, months] of periods.entries()) {
        const quote = planPrice(plan, currency, months);
        assert.equal(quote.total, prices[index][term]);
        assert.equal(quote.monthlyBillingTotal, prices[index][0] * months);
        assert.equal(quote.savings, prices[index][0] * months - quote.total);
        assert.equal(quote.monthly, Math.round(quote.total / months));
      }
    }
  }
});

test("rounding a monthly equivalent never changes savings or the upfront total", () => {
  assert.deepEqual(planPrice(BRAND_PLANS[2], "MXN", 12), { monthly: 1666, total: 19990, monthlyBillingTotal: 23988, savings: 3998 });
  assert.deepEqual(planPrice(BRAND_PLANS[0], "USD", 6), { monthly: 17, total: 99, monthlyBillingTotal: 114, savings: 15 });
});

test("compare both prepaid offers with the same number of regular monthly payments", () => {
  for (const currency of ["USD", "MXN"]) {
    const sixMonthSavings = currency === "USD" ? [15, 29, 75] : [195, 495, 1195];
    for (const [index, plan] of BRAND_PLANS.entries()) {
      const monthly = planPrice(plan, currency, 1);
      const six = planPrice(plan, currency, 6);
      const year = planPrice(plan, currency, 12);
      assert.equal(monthly.savings, 0);
      assert.equal(six.savings, sixMonthSavings[index]);
      assert.equal(year.total, monthly.total * 10);
      assert.equal(year.savings, monthly.total * 2);
    }
  }
});

test("display whole monthly units for both discounts, including half units", () => {
  const rates = (currency, months) => BRAND_PLANS.map((plan) => planPrice(plan, currency, months).monthly);
  assert.deepEqual(rates("USD", 6), [17, 44, 107]);
  assert.deepEqual(rates("USD", 12), [16, 41, 99]);
  assert.deepEqual(rates("MXN", 6), [267, 717, 1800]);
  assert.deepEqual(rates("MXN", 12), [249, 666, 1666]);
});

test("campaign processing applies to creator spend plus the brand fee only", () => {
  assert.deepEqual(campaignCosts(0), { fee: 0, processing: 0, total: 0 });
  assert.deepEqual(campaignCosts(500), { fee: 50, processing: 24.75, total: 574.75 });
  assert.deepEqual(campaignCosts(10.05), { fee: 1.01, processing: 0.5, total: 11.56 });
  for (const tier of ["bronze", "silver", "gold"]) {
    for (const format of ["classic_ugc", "canvas"]) {
      const payout = calculatePayoutBreakdown(tier, format);
      assert.equal(payout.brandTotalUsd, campaignCosts(payout.baseUsd).total);
    }
  }
});
