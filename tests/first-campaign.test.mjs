import assert from "node:assert/strict";
import { test } from "node:test";
import { parseInput } from "../src/lib/api.ts";
import { buildRules, planRules } from "../src/lib/brand-input.ts";
import { proposeCampaign, writeCampaign } from "../src/lib/first-campaign.ts";

const rate = (level, contract_kind, standard_cents, fixed_fee_cents = null, fixed_fee_below_videos = null) => ({
  level, contract_kind, standard_cents, brand_fee_rate: 0.1, fixed_fee_cents, fixed_fee_below_videos,
});
const card = {
  id: "card",
  canvas_campaign_min_cents: 570000,
  level_rates: [
    rate("bronze", "classic", 60000, 4900, 3), rate("silver", "classic", 110000),
    rate("bronze", "canvas", 570000), rate("silver", "canvas", 950000),
  ],
  add_ons: [{ key: "paid_ads_3m", rate: 0.3 }, { key: "raw_footage", rate: 0.2 }],
};
const answers = {
  goal: "own_channels", experience: "none", target_age_ranges: ["18_24", "55_plus"], target_description: "Gente que madruga",
};
const propose = (changed, changes, rates = card) => proposeCampaign({ ...answers, ...changed }, rates, changes);

test("the answers decide the proposal", () => {
  const chosen = (changed) => {
    const { kind, slots, min_level, add_on_keys } = propose(changed);
    return [kind, slots, min_level, add_on_keys];
  };
  assert.deepEqual(chosen({}), ["classic", 1, "bronze", []]);
  assert.deepEqual(chosen({ goal: "paid_ads", experience: "some" }), ["classic", 3, "bronze", ["paid_ads_3m"]]);
  assert.deepEqual(chosen({ goal: "not_sure", experience: "regular" }), ["classic", 5, "bronze", []]);
  assert.deepEqual(chosen({ goal: "creator_posts" }), ["canvas", 1, "bronze", []]);
});

test("Bronze Classic UGC pays the fixed fee once per creator", () => {
  // 4.5% of 60000 + 4900 + 6000 is 3190.5, plus 300.
  const one = { base_pay_cents: 60000, add_ons_cents: 0, fixed_fee_cents: 4900, brand_fee_cents: 6000, processing_fee_cents: 3491, total_cents: 74391 };
  assert.deepEqual(propose().budget, one);
  assert.equal(propose().offered_amount_cents, 60000);
  assert.deepEqual(propose({ experience: "some" }).budget,
    Object.fromEntries(Object.entries(one).map(([name, cents]) => [name, cents * 3])));
  assert.equal(propose({}, { min_level: "silver" }).budget.fixed_fee_cents, 0);
  // It is for contracts with fewer videos than the limit, and each creator records one.
  const limit = { ...card, level_rates: [rate("bronze", "classic", 60000, 4900, 1)] };
  assert.equal(propose({}, {}, limit).budget.fixed_fee_cents, 0);
});

test("add-ons raise the fee and the processing", () => {
  assert.deepEqual(propose({}, { slots: 1, add_on_keys: ["raw_footage", "paid_ads_3m", "raw_footage"] }), {
    kind: "classic", slots: 1, min_level: "bronze", add_on_keys: ["paid_ads_3m", "raw_footage"], offered_amount_cents: 60000,
    // 4.5% of 90000 + 4900 + 9000 is 4675.5, plus 300.
    budget: { base_pay_cents: 60000, add_ons_cents: 30000, fixed_fee_cents: 4900, brand_fee_cents: 9000, processing_fee_cents: 4976, total_cents: 108876 },
  });
  assert.deepEqual(propose({ goal: "paid_ads" }, { add_on_keys: [] }).add_on_keys, [], "the brand can ask for none");
});

test("Canvas counts a month, with its 5 weekly charges, and reaches the minimum", () => {
  // 4.5% of 570000 + 57000 is 28215, plus 5 times 300.
  assert.deepEqual(propose({}, { kind: "canvas" }).budget, {
    base_pay_cents: 570000, add_ons_cents: 0, fixed_fee_cents: 0, brand_fee_cents: 57000, processing_fee_cents: 29715, total_cents: 656715,
  });
  const higher = { ...card, canvas_campaign_min_cents: 1200000 };
  assert.equal(propose({}, { kind: "canvas" }, higher).slots, 3);
  assert.equal(propose({}, { kind: "canvas", min_level: "silver" }, higher).slots, 2);
  assert.equal(propose({ experience: "regular" }, { kind: "canvas" }, higher).slots, 5);
  assert.equal(propose({}, { kind: "canvas", slots: 1 }, higher).slots, 1, "the brand decides");
});

test("plan accepts any of the four fields and build needs them all", () => {
  const valid = { kind: "canvas", slots: 2, min_level: "gold", add_on_keys: [] };
  assert.deepEqual(parseInput(planRules, {}), {});
  assert.deepEqual(parseInput(buildRules, { ...valid, offered_amount_cents: 1, budget: {} }), valid);
  const wrong = { kind: ["ugc", ""], slots: [0, 1.5, 101, NaN], min_level: ["wood"], add_on_keys: ["raw_footage"] };
  for (const [field, values] of Object.entries(wrong)) {
    const refuses = (rules, value) => assert.throws(() => parseInput(rules, { ...valid, [field]: value }),
      { status: 400, code: `invalid_${field}` });
    for (const value of values) refuses(planRules, value);
    for (const value of [undefined, null]) refuses(buildRules, value);
  }
});

const facts = { brand: { name: "Café Lupita", category: null, description: "Café de Oaxaca" }, answers, kind: "classic" };
const model = (doGenerate) => ({ specificationVersion: "v4", provider: "test", modelId: "test", supportedUrls: {}, doGenerate });
const says = (text) => model(async () => ({
  content: [{ type: "text", text }], finishReason: { unified: "stop", raw: "end_turn" }, warnings: [],
  usage: { inputTokens: { total: 1 }, outputTokens: { total: 1 } },
}));

test("the AI writes the title and the brief", async () => {
  let sent;
  const answer = says('```json\n{"title": " Mañanas con café ", "brief": "Muestra tu taza."}\n```');
  const result = await writeCampaign(facts, model(async (options) => { sent = options; return answer.doGenerate(); }));
  assert.deepEqual(result, { title: "Mañanas con café", brief: "Muestra tu taza." });
  assert.match(JSON.stringify(sent.prompt), /Gente que madruga/);
  assert.equal(sent.temperature, undefined, "current Claude models refuse it");
});

test("a template replaces an AI that is missing, fails or answers something else", async (t) => {
  const logged = t.mock.method(console, "error", () => {});
  const template = await writeCampaign(facts, null);
  assert.equal(template.title, "Videos de UGC para Café Lupita");
  assert.equal(template.brief, ["Marca: Café Lupita", "Qué ofrece: Café de Oaxaca", "Uso de los videos: Las redes o el sitio web de la Marca.",
    "Público: Gente que madruga", "Edades: 18 a 24, 55 o más años"].join("\n"));
  assert.equal(logged.mock.callCount(), 0);
  const broken = [
    model(async () => { throw new Error("Gente que madruga"); }),
    ...["Sorry", "{", '{"title": "Solo título"}', '{"title": "", "brief": "x"}', JSON.stringify({ title: "a".repeat(121), brief: "x" })].map(says),
  ];
  for (const each of broken) assert.deepEqual(await writeCampaign(facts, each), template);
  assert.equal(logged.mock.callCount(), broken.length);
  assert.doesNotMatch(JSON.stringify(logged.mock.calls.map((call) => call.arguments)), /madruga/);
});
