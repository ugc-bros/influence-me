import assert from "node:assert/strict";
import { randomUUID } from "node:crypto";
import { test } from "node:test";
import { register, sql } from "../local/helpers.mjs";
import { call, refused } from "./call.mjs";

const answers = {
  goal: "paid_ads", experience: "some", target_age_ranges: ["18_24"], target_description: "Gente que madruga",
};
const choices = { kind: "classic", slots: 2, min_level: "bronze", add_on_keys: ["raw_footage"] };

/** An owner with a new brand and these onboarding answers. */
async function brandWith(saved) {
  const owner = await register();
  const { body: brand } = await call(owner, "/api/v1/brands", {
    method: "POST", body: { name: "Café Lupita", country: "MX", charge_currency: "MXN" },
  });
  const path = `/api/v1/brands/${brand.id}/onboarding`;
  if (saved) assert.equal((await call(owner, path, { method: "PATCH", body: saved })).status, 200);
  return {
    owner, id: brand.id, path,
    plan: (query = "", user = owner) => call(user, `${path}/plan${query}`),
    build: (body = choices, user = owner) => call(user, `${path}/build`, { method: "POST", body }),
    campaigns: () => sql(`select id from campaigns where brand_id = '${brand.id}'`),
    state: async () => (await sql(`select onboarding_step as step, status from brands where id = '${brand.id}'`))[0],
  };
}

test("plan proposes a campaign, recalculates it and saves nothing", async () => {
  const brand = await brandWith(answers);
  const first = await brand.plan();
  assert.equal(first.status, 200);
  const { available_add_ons, ...proposal } = first.body;
  // Each creator: 60000 + 18000 (30%) + 4900 + 7800 (10%), and 4.5% of that (4081.5) + 300.
  assert.deepEqual(proposal, {
    kind: "classic", slots: 3, min_level: "bronze", add_on_keys: ["paid_ads_3m"], offered_amount_cents: 60000,
    budget: {
      base_pay_cents: 180000, add_ons_cents: 54000, fixed_fee_cents: 14700, brand_fee_cents: 23400,
      processing_fee_cents: 13146, total_cents: 285246,
    },
  });

  // The whole list, also the ones it does not propose, and only the ones with a price.
  const priced = await sql(`select add_on_key as key, rate::float8 from rate_card_add_ons
     where rate_card_id = (select id from current_rate_card()) order by add_on_key`);
  assert.deepEqual(available_add_ons, priced.map(({ key, rate }) => ({ key, rate: Number(rate) })));
  assert.ok(available_add_ons.some(({ key }) => key === "raw_footage"));
  assert.ok(!available_add_ons.some(({ key }) => key === "scarce_niche"));

  const none = await brand.plan("?slots=1&add_on_keys=");
  assert.deepEqual([none.body.slots, none.body.add_on_keys, none.body.budget.total_cents], [1, [], 74391]);
  const canvas = await brand.plan("?kind=canvas&min_level=gold&slots=1&add_on_keys=raw_footage,paid_ads_3m");
  assert.equal(canvas.body.offered_amount_cents, 1520000);
  assert.deepEqual(canvas.body.add_on_keys, ["paid_ads_3m", "raw_footage"]);
  await call(brand.owner, brand.path, { method: "PATCH", body: { goal: "creator_posts" } });
  assert.equal((await brand.plan()).body.kind, "canvas", "a changed answer changes the proposal");

  // scarce_niche exists, but has no price in version 1.
  for (const [query, field] of [["kind=ugc", "kind"], ["slots=", "slots"], ["slots=1.5", "slots"], ["min_level=wood", "min_level"],
    ["add_on_keys=scarce_niche", "add_on_keys"], ["add_on_keys=nothing", "add_on_keys"]])
    refused(await brand.plan("?" + query), 400, `invalid_${field}`);
  assert.deepEqual(await brand.campaigns(), []);
  assert.deepEqual(await brand.state(), { step: "goal", status: "onboarding" });
});

test("build creates the draft and finishes the onboarding", async () => {
  const brand = await brandWith(answers);
  for (const [body, code] of [["{", "body"], [{ ...choices, slots: "2" }, "body"], [{}, "kind"], [{ ...choices, slots: 0 }, "slots"],
    [{ ...choices, add_on_keys: ["scarce_niche"] }, "add_on_keys"]])
    refused(await brand.build(body), 400, `invalid_${code}`);
  assert.deepEqual(await brand.campaigns(), [], "refused calls create nothing");

  const built = await brand.build({ ...choices, offered_amount_cents: 1, status: "published", title: "Otra", budget: { total_cents: 1 } });
  assert.equal(built.status, 201);
  const { id, brief, rate_card_id, ...rest } = built.body;
  assert.deepEqual(rest, {
    ...choices, title: "Videos de UGC para Café Lupita", visibility: "open", status: "draft", offered_amount_cents: 60000,
  });
  assert.match(brief, /Público: Gente que madruga/);
  assert.deepEqual(await sql(`select c.brand_id, c.created_by, c.offered_amount_cents::text as offered, c.status, r.version::text, a.add_on_key
      from campaigns c join rate_cards r on r.id = c.rate_card_id join campaign_add_ons a on a.campaign_id = c.id
     where c.id = '${id}' and r.id = '${rate_card_id}'`),
  [{ brand_id: brand.id, created_by: brand.owner.id, offered: "60000", status: "draft", version: "1", add_on_key: "raw_footage" }]);
  assert.deepEqual(await brand.state(), { step: null, status: "active" });
  assert.deepEqual((await call(brand.owner, brand.path)).body, { ...answers, campaign_id: id });

  refused(await brand.build(), 409, "onboarding_finished");
  refused(await brand.plan(), 409, "onboarding_finished");
  assert.equal((await brand.campaigns()).length, 1);
});

test("simultaneous builds create one campaign", async () => {
  const brand = await brandWith(answers);
  const results = await Promise.all([1, 2, 3, 4].map(() => brand.build()));
  assert.deepEqual(results.map((r) => r.status).sort(), [201, 409, 409, 409]);
  for (const result of results.filter((r) => r.status === 409)) refused(result, 409, "onboarding_finished");
  assert.deepEqual(await brand.campaigns(), [{ id: results.find((r) => r.status === 201).body.id }]);
});

test("a build that fails halfway leaves nothing", async () => {
  const brand = await brandWith(answers);
  // An add-on that does not exist fails after the campaign is inserted.
  await assert.rejects(sql(`select * from build_first_campaign('${brand.id}', '${brand.owner.id}', 'classic', 1, 'bronze',
    '{nothing}', (select id from current_rate_card()), 1, 'A', 'B')`));
  assert.deepEqual(await brand.campaigns(), []);
  assert.deepEqual(await brand.state(), { step: "goal", status: "onboarding" });
});

test("a suspended brand is not activated by its onboarding", async () => {
  const brand = await brandWith(answers);
  await sql(`update brands set status = 'suspended' where id = '${brand.id}'`);
  assert.equal((await brand.build()).status, 201);
  assert.deepEqual(await brand.state(), { step: null, status: "suspended" });
});

test("plan and build need the answers and the permission", async () => {
  const [brand, member, other] = await Promise.all([brandWith(), register(), register()]);
  await sql(`insert into brand_members (brand_id, user_id, role_id)
    select '${brand.id}', '${member.id}', id from brand_roles where brand_id is null and key = 'member'`);
  const { target_description, ...some } = answers;
  for (const saved of [null, some]) {
    if (saved) await call(brand.owner, brand.path, { method: "PATCH", body: saved });
    refused(await brand.plan(), 409, "onboarding_incomplete");
    refused(await brand.build(), 409, "onboarding_incomplete");
  }
  await call(brand.owner, brand.path, { method: "PATCH", body: { target_description } });
  assert.equal((await brand.plan()).status, 200);
  for (const [user, status, code] of [[null, 401, "unauthenticated"], [member, 403, "permission_required"], [other, 404, "brand_not_found"]]) {
    refused(await brand.plan("", user), status, code);
    refused(await brand.build(choices, user), status, code);
  }
  refused(await call(brand.owner, `/api/v1/brands/${randomUUID()}/onboarding/plan`), 404, "brand_not_found");
  assert.deepEqual(await brand.campaigns(), []);
});

// Last: while it runs, no brand has a rate card.
test("without a current rate card there is no proposal", async (t) => {
  const brand = await brandWith(answers);
  const hide = () => sql("update rate_cards set valid_from = valid_from + 36500 where valid_from < '2100-01-01'");
  t.after(() => sql("update rate_cards set valid_from = valid_from - 36500 where valid_from >= '2100-01-01'"));
  // creator.test.mjs runs at the same time and can add a card in between.
  const without = async (request) => {
    for (let attempt = 0; ; attempt++) {
      await hide();
      const response = await request();
      if (response.status === 404 || attempt === 4) return response;
    }
  };
  refused(await without(() => brand.plan()), 404, "rate_card_not_published");
  // With a card this add-on answers 400, so a retry finds the onboarding unfinished.
  const unknown = { ...choices, add_on_keys: ["nothing"] };
  refused(await without(() => brand.build(unknown)), 404, "rate_card_not_published");
  assert.deepEqual(await brand.campaigns(), []);
});
