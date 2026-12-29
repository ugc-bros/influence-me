import assert from "node:assert/strict";
import { test } from "node:test";
import { register, sql } from "../../local/helpers.mjs";
import { call, refused } from "../call.mjs";

// Runs after the other files: meanwhile, no brand has a rate card.
test("without a current rate card there is no proposal and nothing is published", async (t) => {
  const owner = await register();
  const { body: brand } = await call(owner, "/api/v1/brands", {
    method: "POST", body: { name: "Café Lupita", country: "MX", charge_currency: "MXN" },
  });
  const path = `/api/v1/brands/${brand.id}`;
  const answers = { goal: "paid_ads", experience: "some", target_age_ranges: ["18_24"], target_description: "Gente que madruga" };
  assert.equal((await call(owner, `${path}/onboarding`, { method: "PATCH", body: answers })).status, 200);
  const choices = { kind: "classic", slots: 2, min_level: "bronze", add_on_keys: ["raw_footage"] };
  const { status, body: draft } = await call(owner, `${path}/campaigns`, { method: "POST", body: { ...choices, title: "A", brief: "B" } });
  assert.equal(status, 201);

  t.after(() => sql("update rate_cards set valid_from = valid_from - 36500 where valid_from >= '2100-01-01'"));
  await sql("update rate_cards set valid_from = valid_from + 36500 where valid_from < '2100-01-01'");
  refused(await call(owner, `${path}/onboarding/plan`), 404, "rate_card_not_published");
  refused(await call(owner, `${path}/onboarding/build`, { method: "POST", body: choices }), 404, "rate_card_not_published");
  refused(await call(owner, `/api/v1/campaigns/${draft.id}/publish`, { method: "POST" }), 404, "rate_card_not_published");
  assert.deepEqual((await call(owner, `${path}/campaigns`)).body, { campaigns: [draft] });
});
