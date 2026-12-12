import assert from "node:assert/strict";
import { test } from "node:test";
import { readFileSync } from "node:fs";
import { currencyOptions, displayCurrency } from "../src/lib/markets.ts";
import { BRAND_PLANS } from "../src/lib/domain.ts";
import { stripeCatalog } from "../scripts/stripe-catalog.mjs";

test("manual currency overrides country, then region, then USD", () => {
  assert.equal(displayCurrency("EUR", "MX", "en-US"), "EUR");
  assert.equal(displayCurrency("bogus", "mx", "es-ES"), "MXN");
  assert.equal(displayCurrency(undefined, "US", "es-MX"), "USD");
  assert.equal(displayCurrency("constructor", "XX", "es-CO,es;q=0.9"), "COP");
  assert.equal(displayCurrency(undefined, undefined, "es"), "USD");
  assert.equal(displayCurrency(undefined, undefined, "not_a_region"), "USD");
  assert.equal(displayCurrency(undefined, "JP", "en-GB"), "USD");
});

test("each suggested display currency has a market and each estimate has a rate", () => {
  const rates = JSON.parse(readFileSync("src/lib/reference-rates.json", "utf8"));
  const regions = ["US", "MX", "ES", "GB", "CA", "AU", "BR", "AR", "CL", "CO", "PE"];
  const options = currencyOptions.map(item => item.value);
  assert.deepEqual(regions.map(country => displayCurrency(undefined, country)), options);
  for (const code of options.filter(code => !["USD", "MXN"].includes(code))) {
    assert.ok(rates[code].rate > 0);
    assert.match(rates[code].date, /^\d{4}-\d{2}-\d{2}$/);
  }
});

test("Stripe draft uses full term prices in cents and excludes display-only estimates", () => {
  const rows = stripeCatalog();
  assert.equal(new Set(rows.map(({ price }) => price.lookup_key)).size, 9);
  for (const { plan, price } of rows) {
    const { prices } = BRAND_PLANS.find(item => item.name === plan);
    const term = price.recurring.interval_count;
    assert.equal(price.recurring.interval, "month");
    assert.equal(price.unit_amount, prices.USD[term] * 100);
    assert.deepEqual(Object.keys(price.currency_options), ["mxn"]);
    assert.equal(price.currency_options.mxn.unit_amount, prices.MXN[term] * 100);
  }
});
