import assert from "node:assert/strict";
import { test } from "node:test";
import { bodyOf, emptyForm, errorsOf, formOf, refusalOf, withTerms } from "../src/lib/campaign-form.ts";

const rate = (contract_kind, level, standard_cents, more) => ({ contract_kind, level, standard_cents, band_min_cents: standard_cents - 5000, floor_cents: null, half_time_cents: null, ...more });
const card = {
  level_rates: [rate("classic", "bronze", 60050), rate("canvas", "bronze", 570000, { half_time_cents: 300000 }), rate("canvas", "silver", 950000)],
  add_ons: [{ key: "raw_footage", rate: 0.2 }],
};
const written = { ...emptyForm(card), title: "A", brief: "B" };

test("a new campaign starts with the standard rate, and new terms bring their own", () => {
  assert.equal(emptyForm(card).rate, "600.5");
  const half = withTerms({ ...written, rate: "560" }, card, { kind: "canvas", half_time: true });
  assert.deepEqual([half.rate, half.half_time], ["3000", true]);
  const silver = withTerms(half, card, { min_level: "silver" });
  assert.deepEqual([silver.rate, silver.half_time], ["9500", false], "a level without half time turns it off");
});

test("the form sends cents and only the requirements that were chosen", () => {
  const body = bodyOf({ ...written, slots: "3", rate: "1,560.55", bonus: "", requirements: { ...written.requirements, languages: ["es"] } }, card);
  assert.equal(body.offered_amount_cents, 156055);
  assert.equal(body.brand_bonus_cents, 0);
  assert.equal(body.slots, 3);
  assert.deepEqual(body.requirements, { languages: ["es"] });
  const old = { ...written, kind: "canvas", half_time: true, rate: "1" };
  assert.equal(bodyOf(old, card).offered_amount_cents, 300000, "half time follows the current card");
});

test("each field says what is wrong", () => {
  assert.deepEqual(errorsOf(written, card), {});
  for (const [changes, field] of [
    [{ title: " " }, "title"], [{ brief: "" }, "brief"], [{ slots: "" }, "slots"], [{ slots: "1.5" }, "slots"],
    [{ bonus: "-1" }, "brand_bonus_cents"], [{ bonus: "x" }, "brand_bonus_cents"], [{ rate: "" }, "offered_amount_cents"],
    [{ rate: "550.49" }, "offered_amount_cents"], [{ rate: "600.51" }, "offered_amount_cents"], [{ half_time: true }, "half_time"],
    [{ add_on_keys: ["scarce_niche"] }, "add_on_keys"],
  ]) {
    const errors = errorsOf({ ...written, ...changes }, card);
    assert.deepEqual(Object.keys(errors), [field], JSON.stringify(changes));
    assert.equal(errors[field].length, 2);
  }
  assert.deepEqual(Object.keys(refusalOf("invalid_title")), ["title"]);
  for (const code of ["open_campaign_limit_reached", "internal"]) assert.deepEqual(Object.keys(refusalOf(code)), ["form"]);
});

test("a saved campaign fills the form without the niches that were retired", () => {
  const campaign = { ...bodyOf({ ...written, slots: "2", bonus: "10" }, card), requirements: { niche_ids: ["a", "b"] } };
  const form = formOf(campaign, [{ id: "b" }]);
  assert.deepEqual([form.slots, form.rate, form.bonus], ["2", "600.5", "10"]);
  assert.deepEqual(form.requirements, { niche_ids: ["b"], languages: [], states: [], devices: [] });
});
