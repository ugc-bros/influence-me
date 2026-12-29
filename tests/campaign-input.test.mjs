import assert from "node:assert/strict";
import { test } from "node:test";
import { parseInput } from "../src/lib/api.ts";
import { campaignRules, newCampaignRules, offeredRange, reachesMinimum } from "../src/lib/campaign-input.ts";

const campaign = { kind: "classic", title: " Café ", brief: "Graba", min_level: "bronze", slots: 2 };
const refuses = (rules, input, field) => assert.throws(() => parseInput(rules, input),
  (error) => error.status === 400 && error.code === `invalid_${field}`, JSON.stringify(input));

test("a new campaign needs its basic fields, and an edit none", () => {
  assert.deepEqual(parseInput(newCampaignRules, { ...campaign, status: "published" }), { ...campaign, title: "Café" });
  for (const field of Object.keys(campaign)) {
    refuses(newCampaignRules, { ...campaign, [field]: undefined }, field);
    refuses(newCampaignRules, { ...campaign, [field]: null }, field);
  }
  assert.deepEqual(parseInput(campaignRules, {}), {});
  const none = Object.fromEntries(Object.keys(campaignRules.shape).map((field) => [field, null]));
  assert.deepEqual(parseInput(campaignRules, none), none);
});

test("each field has its rules", () => {
  for (const [input, field] of [
    [{ title: " " }, "title"], [{ title: "a".repeat(121) }, "title"], [{ brief: "a".repeat(3001) }, "brief"],
    [{ slots: 0 }, "slots"], [{ slots: 101 }, "slots"], [{ visibility: "public" }, "visibility"],
    [{ offered_amount_cents: 1.5 }, "offered_amount_cents"], [{ brand_bonus_cents: -1 }, "brand_bonus_cents"],
    [{ requirements: { age: ["18"] } }, "requirements"], [{ requirements: { states: ["TX"] } }, "requirements"],
    [{ requirements: { niche_ids: ["x"] } }, "requirements"], [{ requirements: { devices: ["fax"] } }, "requirements"],
  ]) for (const [rules, base] of [[campaignRules, {}], [newCampaignRules, campaign]]) refuses(rules, { ...base, ...input }, field);
  assert.deepEqual(parseInput(campaignRules, { requirements: { languages: ["es", "es"] }, add_on_keys: ["a", "a"] }),
    { requirements: { languages: ["es"] }, add_on_keys: ["a"] });
});

test("the Offered rate goes from the floor to the standard price", () => {
  const rate = (contract_kind, level, more) => ({ contract_kind, level, standard_cents: 100, band_min_cents: 80, floor_cents: null, half_time_cents: null, ...more });
  const card = { level_rates: [
    rate("classic", "bronze", { floor_cents: 70 }), rate("canvas", "bronze", { half_time_cents: 50 }), rate("canvas", "gold"),
  ] };
  const range = (kind, min_level, half_time = false) => offeredRange(card, { kind, min_level, half_time });
  assert.deepEqual(range("classic", "bronze"), { min: 70, standard: 100 });
  assert.deepEqual(range("canvas", "bronze"), { min: 80, standard: 100 });
  assert.deepEqual(range("canvas", "bronze", true), { min: 50, standard: 50 });
  assert.equal(range("canvas", "gold", true), null, "the Level has no half time");
  assert.equal(range("classic", "bronze", true), null, "only Canvas has half time");
});

test("a Canvas campaign reaches the minimum with all its creators, and half time with half", () => {
  const reaches = (offered_amount_cents, slots, more) =>
    reachesMinimum({ canvas_campaign_min_cents: 501 }, { kind: "canvas", half_time: false, offered_amount_cents, slots, ...more });
  assert.equal(reaches(501, 1), true);
  assert.equal(reaches(500, 1), false);
  assert.equal(reaches(400, 2), true);
  assert.equal(reaches(251, 1, { half_time: true }), true);
  assert.equal(reaches(250, 1, { half_time: true }), false);
  assert.equal(reaches(1, 1, { kind: "classic" }), true);
});
