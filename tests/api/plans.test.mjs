import assert from "node:assert/strict";
import { randomUUID } from "node:crypto";
import { test } from "node:test";
import { BRAND_PLANS } from "../../src/lib/domain.ts";
import { sql } from "../local/helpers.mjs";
import { call } from "./call.mjs";

async function read() {
  const { status, body } = await call(null, "/api/v1/plans");
  assert.equal(status, 200, JSON.stringify(body));
  assert.deepEqual(Object.keys(body), ["plans"]);
  return body.plans;
}

test("anyone reads the plans, with the limits and prices that the site shows", async () => {
  const tiers = { basic: ["basic", "email"], growth: ["advanced", "chat"], scale: ["custom", "dedicated"] };
  const ids = Object.fromEntries((await sql(`select id, key, name from plans`)).map((plan) => [plan.key, plan]));
  const plans = await read();
  assert.deepEqual(plans.map(({ version: { id, ...version }, ...plan }) => {
    assert.match(id, /^[\da-f-]{36}$/);
    return { ...plan, version };
  }), BRAND_PLANS.map((plan) => {
    const key = plan.name.toLowerCase();
    const [report_tier, support_tier] = tiers[key];
    return {
      ...ids[key],
      version: {
        valid_from: "2026-11-21", max_active_contracts: plan.campaigns, max_open_campaigns: plan.listings,
        max_members: plan.seats, max_daily_invitations: plan.invites, report_tier, support_tier,
      },
      prices: ["MXN", "USD"].flatMap((currency) => [1, 6, 12].map((term_months) => ({
        currency, term_months, amount_cents: plan.prices[currency][term_months] * 100, tax_included: currency === "MXN",
      }))),
    };
  }));
});

test("a plan shows its latest version that is not in the future, and none without one", async (t) => {
  const key = "test-" + randomUUID();
  t.after(() => sql(`delete from plan_prices where plan_version_id in (
      select v.id from plan_versions v join plans p on p.id = v.plan_id where p.key = '${key}');
    delete from plan_versions where plan_id in (select id from plans where key = '${key}');
    delete from plans where key = '${key}'`));
  await sql(`insert into plans (key, name) values ('${key}', 'Test')`);
  const publish = (daysAhead, invitations) => sql(`with version as (
      insert into plan_versions (plan_id, valid_from, max_daily_invitations, report_tier, support_tier)
        select id, business_date(now()) + ${daysAhead}, ${invitations}, 'basic', 'email' from plans where key = '${key}' returning id)
    insert into plan_prices (plan_version_id, currency, term_months, amount_cents, tax_included)
      select id, 'MXN', 1, ${invitations}, true from version`);
  const shown = async () => {
    const plan = (await read()).find((item) => item.key === key);
    return plan && [plan.version.max_daily_invitations, plan.prices.map((price) => price.amount_cents)];
  };

  assert.equal(await shown(), undefined, "without versions");
  await publish(1, 1);
  assert.equal(await shown(), undefined, "with a future version only");
  await publish(-1, 2);
  assert.deepEqual(await shown(), [2, [2]]);
  await publish(0, 3);
  assert.deepEqual(await shown(), [3, [3]], "from today");
  await publish(-2, 4);
  assert.deepEqual(await shown(), [3, [3]], "the date decides, not the order of creation");
  await publish(0, 5);
  assert.deepEqual(await shown(), [5, [5]], "the last one created with the same date");
});
