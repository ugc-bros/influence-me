import assert from "node:assert/strict";
import { randomUUID } from "node:crypto";
import { test } from "node:test";
import { ok, register, sql } from "../local/helpers.mjs";
import { call, refused } from "./call.mjs";

const basic = { kind: "classic", title: "Café de olla", brief: "Muestra la taza", min_level: "bronze", slots: 2 };

async function brandOwner() {
  const user = await register();
  const { body } = await call(user, "/api/v1/brands", {
    method: "POST", body: { name: "Café Lupita", country: "MX", charge_currency: "MXN" },
  });
  const path = `/api/v1/brands/${body.id}/campaigns`;
  return { user, id: body.id, path, create: (changes = {}, who = user) => call(who, path, { method: "POST", body: { ...basic, ...changes } }) };
}
const edit = (user, id, body) => call(user, `/api/v1/campaigns/${id}`, { method: "PATCH", body });
const read = (user, id) => call(user, `/api/v1/campaigns/${id}`);

async function memberOf(brandId, permissions) {
  const user = await register();
  await sql(`with role as (insert into brand_roles (brand_id, key, name) values ('${brandId}', 'r${randomUUID()}', 'Rol') returning id),
    granted as (insert into brand_role_permissions (role_id, permission_key) select id, p from role, unnest('{${permissions}}'::text[]) p)
    insert into brand_members (brand_id, user_id, role_id) select '${brandId}', '${user.id}', id from role`);
  return user;
}

test("the current rate card has what the campaign form needs", async () => {
  const user = await register();
  refused(await call(null, "/api/v1/rate-cards/current"), 401, "unauthenticated");
  const { status, body } = await call(user, "/api/v1/rate-cards/current");
  assert.equal(status, 200);
  assert.deepEqual(Object.keys(body).sort(), ["add_ons", "canvas_campaign_min_cents", "id", "level_rates", "valid_from", "version"]);
  assert.equal(body.version, 1);
  assert.deepEqual(body.level_rates.map((r) => `${r.contract_kind} ${r.level}`),
    ["classic bronze", "classic silver", "classic gold", "canvas bronze", "canvas silver", "canvas gold"]);
  assert.deepEqual(body.level_rates[0], {
    level: "bronze", contract_kind: "classic", standard_cents: 60000, band_min_cents: 45000, band_max_cents: 75000,
    floor_cents: 45000, half_time_cents: null, brand_fee_rate: 0.1, fixed_fee_cents: 4900, fixed_fee_below_videos: 3,
  });
});

test("a campaign starts as a draft with the standard price", async () => {
  const brand = await brandOwner();
  const { status, body } = await brand.create({ status: "published", rate_card_id: randomUUID() });
  assert.equal(status, 201);
  const { id, rate_card_id, created_at, updated_at, ...rest } = body;
  assert.ok(rate_card_id && created_at && updated_at);
  assert.deepEqual(rest, {
    ...basic, brand_id: brand.id, requirements: {}, visibility: "open", status: "draft", half_time: false,
    offered_amount_cents: 60000, brand_bonus_cents: 0, add_on_keys: [],
  });
  assert.deepEqual((await read(brand.user, id)).body, body);

  const [{ id: niche }] = await sql("select id from niches where key = 'food'");
  const all = {
    kind: "canvas", half_time: true, visibility: "invite_only", brand_bonus_cents: 5000, add_on_keys: ["raw_footage", "paid_ads_3m"],
    requirements: { niche_ids: [niche], languages: ["es"], states: ["JAL"], devices: ["ios"] },
  };
  const second = await brand.create(all);
  assert.equal(second.status, 201, JSON.stringify(second.body));
  for (const [field, value] of Object.entries({ ...all, offered_amount_cents: 300000, add_on_keys: ["paid_ads_3m", "raw_footage"] }))
    assert.deepEqual(second.body[field], value, field);
  assert.deepEqual((await call(brand.user, brand.path)).body, { campaigns: [second.body, body] }, "the newest first");
});

test("the server checks the amounts and the other fields", async () => {
  const brand = await brandOwner();
  for (const [changes, field] of [
    [{ offered_amount_cents: 44999 }, "offered_amount_cents"], [{ offered_amount_cents: 60001 }, "offered_amount_cents"],
    [{ kind: "canvas", offered_amount_cents: 479999 }, "offered_amount_cents"],
    [{ kind: "canvas", half_time: true, offered_amount_cents: 299999 }, "offered_amount_cents"],
    [{ half_time: true }, "half_time"], [{ kind: "canvas", min_level: "silver", half_time: true }, "half_time"],
    [{ add_on_keys: ["scarce_niche"] }, "add_on_keys"], [{ requirements: { niche_ids: [randomUUID()] } }, "requirements"],
    [{ title: "" }, "title"], [{ slots: "2" }, "body"],
  ]) refused(await brand.create(changes), 400, `invalid_${field}`);
  assert.deepEqual((await call(brand.user, brand.path)).body, { campaigns: [] }, "refused calls create nothing");
  assert.equal((await brand.create({ offered_amount_cents: 45000 })).body.offered_amount_cents, 45000);
  // An add-on that does not exist fails after the campaign is inserted.
  await assert.rejects(sql(`select * from create_campaign(jsonb_build_object('brand_id', '${brand.id}', 'created_by', '${brand.user.id}',
    'kind', 'classic', 'title', 'A', 'brief', 'B', 'requirements', '{}'::jsonb, 'min_level', 'bronze', 'visibility', 'open', 'slots', 1,
    'rate_card_id', (select id from current_rate_card()), 'half_time', false, 'offered_amount_cents', 1, 'brand_bonus_cents', 0), '{nothing}')`),
  /campaign_add_ons_add_on_key_fkey/);
  assert.equal((await call(brand.user, brand.path)).body.campaigns.length, 1);
});

test("an edit changes only what arrives", async () => {
  const brand = await brandOwner();
  const { body: { id, ...before } } = await brand.create({ offered_amount_cents: 50000, add_on_keys: ["raw_footage"], brand_bonus_cents: 100 });
  const changed = async (changes, expected = changes) => {
    const { status, body } = await edit(brand.user, id, changes);
    assert.equal(status, 200, JSON.stringify(body));
    Object.assign(before, expected, { updated_at: body.updated_at });
    assert.deepEqual(body, { id, ...before });
  };
  await changed({ title: "Otro", brief: null, status: "published" }, { title: "Otro" });
  await changed({ add_on_keys: ["paid_ads_3m"] });
  await changed({ add_on_keys: [], brand_bonus_cents: 0, requirements: { languages: ["en"] } });
  await changed({ requirements: {} });
  await changed({ min_level: "silver" }, { min_level: "silver", offered_amount_cents: 110000 });
  await changed({ kind: "canvas", min_level: "bronze", half_time: true }, { kind: "canvas", min_level: "bronze", half_time: true, offered_amount_cents: 300000 });
  refused(await edit(brand.user, id, { kind: "classic" }), 400, "invalid_half_time");
  refused(await edit(brand.user, id, { title: "No", offered_amount_cents: 1 }), 400, "invalid_offered_amount_cents");
  refused(await edit(brand.user, id, "{"), 400, "invalid_body");
  assert.deepEqual((await read(brand.user, id)).body, { id, ...before }, "a refused edit changes nothing");
});

test("only a draft can be edited", async () => {
  const brand = await brandOwner();
  const { body: { id } } = await brand.create();
  for (const status of ["published", "closed", "archived"]) {
    await sql(`update campaigns set status = '${status}' where id = '${id}'`);
    refused(await edit(brand.user, id, { title: "Otro" }), 409, "campaign_not_draft");
  }
  // It was published between the check of the route and the write.
  assert.deepEqual(await sql(`select outcome from update_draft_campaign('${id}', '{"title": "Otro"}', '{}')`), [{ outcome: "not_draft" }]);
  assert.equal((await read(brand.user, id)).body.title, basic.title);
});

test("each person reads and edits what they should", async () => {
  const brand = await brandOwner();
  const [manager, reader, other, creator] = await Promise.all([
    memberOf(brand.id, "campaigns.manage"), memberOf(brand.id, ""), brandOwner(), register(),
  ]);
  const { body: { id } } = await brand.create({}, manager);
  assert.equal((await edit(manager, id, { slots: 3 })).status, 200);

  assert.equal((await read(reader, id)).status, 200);
  assert.equal((await call(reader, brand.path)).body.campaigns.length, 1);
  refused(await brand.create({}, reader), 403, "permission_required");
  refused(await edit(reader, id, { slots: 4 }), 403, "permission_required");
  for (const [who, status, brandCode, campaignCode] of [
    [null, 401, "unauthenticated", "unauthenticated"], [other.user, 404, "brand_not_found", "campaign_not_found"], [creator, 404, "brand_not_found", "campaign_not_found"],
  ]) {
    refused(await call(who, brand.path), status, brandCode);
    refused(await brand.create({}, who), status, brandCode);
    refused(await read(who, id), status, campaignCode);
    refused(await edit(who, id, { slots: 4 }), status, campaignCode);
  }
  for (const missing of ["x", randomUUID()]) refused(await read(brand.user, missing), 404, "campaign_not_found");

  // Not even with a candidacy does a creator read a draft, through the API or the database.
  const profile = await call(creator, "/api/v1/me/creator", {
    method: "POST", body: { username: "t" + randomUUID().replaceAll("-", "").slice(0, 19), display_name: "Ana" },
  });
  await call(brand.user, `/api/v1/campaigns/${id}`, { method: "PATCH", body: { add_on_keys: ["raw_footage"] } });
  await sql(`insert into candidacies (campaign_id, creator_id, origin, status, initiated_by)
    values ('${id}', '${profile.body.id}', 'invitation', 'invited', '${brand.user.id}')`);
  refused(await read(creator, id), 404, "campaign_not_found");
  // Of this brand, because a creator reads the open campaigns of every brand.
  assert.deepEqual(await ok(creator.client.from("campaigns").select("id").eq("brand_id", brand.id)), []);
  assert.deepEqual(await ok(creator.client.from("campaign_add_ons").select("add_on_key").eq("campaign_id", id)), []);
  await sql(`update campaigns set status = 'published' where id = '${id}'`);
  assert.equal((await read(creator, id)).body.id, id);
  refused(await edit(creator, id, { slots: 4 }), 403, "permission_required");
});

const move = (user, id, action) => call(user, `/api/v1/campaigns/${id}/${action}`, { method: "POST" });
const set = (id, changes) => sql(`update campaigns set ${changes} where id = '${id}'`);
const setBrand = (id, status) => sql(`update brands set status = '${status}' where id = '${id}'`);

/** A brand that can publish. It has no subscription, so the limit of the Basic plan applies: 1. */
async function publisher() {
  const brand = await brandOwner();
  await setBrand(brand.id, "active");
  const draft = async (changes) => {
    const { status, body } = await brand.create(changes);
    assert.equal(status, 201, JSON.stringify(body));
    return body;
  };
  const refuses = async (action, id, status, code) => {
    const before = await read(brand.user, id);
    refused(await move(brand.user, id, action), status, code);
    assert.deepEqual((await read(brand.user, id)).body, before.body, "a refused change modifies nothing");
  };
  const moves = async (action, id, status) => {
    const { status: http, body } = await move(brand.user, id, action);
    assert.equal(http, 200, JSON.stringify(body));
    assert.equal(body.status, status);
    assert.deepEqual((await read(brand.user, id)).body, body);
    return body;
  };
  return { ...brand, draft, refuses, moves };
}

const subscribe = (brandId, plan, status) => sql(`insert into subscriptions (brand_id, plan_version_id, term_months, currency, status, current_term_starts_on, paid_through)
  select '${brandId}', (version->>'id')::uuid, 1, 'MXN', '${status}', current_date, current_date + 30 from current_plans() where key = '${plan}'`);

test("a campaign is published, closed and archived, in that order", async () => {
  const { draft, moves, refuses } = await publisher();
  const { updated_at, ...before } = await draft({ add_on_keys: ["raw_footage"] });
  const { id } = before;
  await refuses("close", id, 409, "campaign_not_published");
  const published = await moves("publish", id, "published");
  assert.notEqual(published.updated_at, updated_at);
  assert.deepEqual({ ...published, updated_at }, { ...before, status: "published", updated_at });
  await refuses("publish", id, 409, "campaign_not_draft");
  await refuses("archive", id, 409, "campaign_not_archivable");
  await moves("close", id, "closed");
  await refuses("publish", id, 409, "campaign_not_draft");
  await refuses("close", id, 409, "campaign_not_published");
  await moves("archive", id, "archived");
  await refuses("publish", id, 409, "campaign_not_draft");
  await refuses("close", id, 409, "campaign_not_published");
  await refuses("archive", id, 409, "campaign_not_archivable");
  await moves("archive", (await draft()).id, "archived");
});

test("only members with the permission change the status", async () => {
  const brand = await publisher();
  const { id } = await brand.draft();
  const [manager, reader, other] = await Promise.all([memberOf(brand.id, "campaigns.manage"), memberOf(brand.id, ""), register()]);
  for (const action of ["publish", "close", "archive"]) {
    refused(await move(null, id, action), 401, "unauthenticated");
    refused(await move(reader, id, action), 403, "permission_required");
    refused(await move(other, id, action), 404, "campaign_not_found");
    for (const missing of ["x", randomUUID()]) refused(await move(brand.user, missing, action), 404, "campaign_not_found");
  }
  assert.equal((await read(brand.user, id)).body.status, "draft");
  for (const action of ["publish", "close", "archive"]) assert.equal((await move(manager, id, action)).status, 200, action);
});

test("only an active brand publishes, and any brand closes and archives", async () => {
  const brand = await publisher();
  const { id } = await brand.draft();
  for (const status of ["onboarding", "suspended", "closed"]) {
    await setBrand(brand.id, status);
    await brand.refuses("publish", id, 409, "brand_not_active");
  }
  await set(id, "status = 'published'");
  await brand.moves("close", id, "closed");
  await brand.moves("archive", id, "archived");
});

test("the plan limits the open campaigns", async () => {
  const brand = await publisher();
  const [first, second, third, fourth] = [await brand.draft(), await brand.draft(), await brand.draft(), await brand.draft()];
  await brand.moves("publish", first.id, "published");
  await brand.refuses("publish", second.id, 409, "open_campaign_limit_reached");
  await brand.moves("publish", (await brand.draft({ visibility: "invite_only" })).id, "published");
  await brand.moves("close", first.id, "closed");
  await brand.moves("publish", second.id, "published");

  // Growth allows 3. An ended subscription does not replace the one that is current.
  await subscribe(brand.id, "growth", "active");
  await subscribe(brand.id, "basic", "ended");
  const extra = await brand.draft();
  await brand.moves("publish", third.id, "published");
  await brand.moves("publish", fourth.id, "published");
  await brand.refuses("publish", extra.id, 409, "open_campaign_limit_reached");
  const setPlan = (changes) => sql(`update subscriptions set ${changes} where brand_id = '${brand.id}' and status <> 'ended'`);
  await setPlan("plan_version_id = (select (version->>'id')::uuid from current_plans() where key = 'scale')");
  for (const status of ["past_due", "paused"]) {
    await setPlan(`status = '${status}'`);
    await brand.refuses("publish", extra.id, 409, "subscription_not_current");
  }
  await setPlan("status = 'trialing'");
  await brand.moves("publish", extra.id, "published");

  await setPlan("status = 'ended'");
  await brand.refuses("publish", (await brand.draft({ visibility: "invite_only" })).id, 409, "subscription_not_current");
});

test("a draft is checked against the current rate card when published", async () => {
  const brand = await publisher();
  const { body: card } = await call(brand.user, "/api/v1/rate-cards/current");
  // An older card, so that the current one stays the same for the other tests.
  const [{ id: old }] = await sql(`insert into rate_cards (version, valid_from, ambassador_discount_cap_cents, referral_bonus_cents, canvas_campaign_min_cents, published_by)
    values (-floor(1000 + random() * 1000000000)::int, '2020-01-01', 0, 0, 0, '${brand.user.id}') returning id`);
  const { id } = await brand.draft();
  for (const cents of [44999, 60001]) {
    await set(id, `rate_card_id = '${old}', offered_amount_cents = ${cents}`);
    await brand.refuses("publish", id, 400, "invalid_offered_amount_cents");
  }
  await set(id, "offered_amount_cents = 45000");
  await sql(`insert into campaign_add_ons (campaign_id, add_on_key) values ('${id}', 'scarce_niche')`);
  await brand.refuses("publish", id, 400, "invalid_add_on_keys");
  await sql(`delete from campaign_add_ons where campaign_id = '${id}'`);
  const published = await brand.moves("publish", id, "published");
  assert.equal(published.rate_card_id, card.id);
  assert.equal(published.offered_amount_cents, 45000);
});

test("a Canvas campaign reaches the minimum to be published", async () => {
  const brand = await publisher();
  const canvas = { kind: "canvas", visibility: "invite_only", slots: 1 };
  const { id } = await brand.draft({ ...canvas, offered_amount_cents: 480000 });
  await brand.refuses("publish", id, 409, "canvas_minimum_not_met");
  assert.equal((await edit(brand.user, id, { slots: 2 })).status, 200);
  await brand.moves("publish", id, "published");
  await brand.moves("publish", (await brand.draft({ ...canvas, half_time: true })).id, "published");
});

test("simultaneous requests change the status once", async () => {
  const brand = await publisher();
  const codes = async (...requests) => (await Promise.all(requests.map(([id, action]) => move(brand.user, id, action))))
    .map(({ status, body }) => (status === 200 ? "ok" : body.error.code)).sort();
  const [a, b] = [await brand.draft(), await brand.draft()];
  assert.deepEqual(await codes([a.id, "publish"], [b.id, "publish"]), ["ok", "open_campaign_limit_reached"]);
  const { body: { campaigns } } = await call(brand.user, brand.path);
  const open = campaigns.find((campaign) => campaign.status === "published").id;
  assert.deepEqual(await codes([open, "close"], [open, "close"]), ["campaign_not_published", "ok"]);
  assert.deepEqual(await codes([open, "archive"], [open, "archive"]), ["campaign_not_archivable", "ok"]);
  const { id } = await brand.draft();
  assert.deepEqual(await codes([id, "publish"], [id, "publish"]), ["campaign_not_draft", "ok"]);

  // It was edited between the check of the route and the write.
  const { id: edited } = await brand.draft({ visibility: "invite_only" });
  assert.deepEqual(await sql(`select outcome from publish_campaign('${edited}', now(), (select id from current_rate_card()))`), [{ outcome: "changed" }]);
  assert.equal((await read(brand.user, edited)).body.status, "draft");
});

test("closing keeps the candidacies and archiving expires the ones that wait", async () => {
  const brand = await publisher();
  const { id } = await brand.draft();
  await brand.moves("publish", id, "published");
  const statuses = ["invited", "pending", "accepted", "declined", "withdrawn", "contracted"];
  for (const status of statuses) {
    const profile = await call(await register(), "/api/v1/me/creator", {
      method: "POST", body: { username: "t" + randomUUID().replaceAll("-", "").slice(0, 19), display_name: "Ana" },
    });
    await sql(`insert into candidacies (campaign_id, creator_id, origin, status, initiated_by)
      values ('${id}', '${profile.body.id}', 'invitation', '${status}', '${brand.user.id}')`);
  }
  const saved = async () => (await sql(`select status from candidacies where campaign_id = '${id}' order by created_at`)).map((row) => row.status);
  await brand.moves("close", id, "closed");
  assert.deepEqual(await saved(), statuses);
  await brand.moves("archive", id, "archived");
  assert.deepEqual(await saved(), ["expired", "expired", ...statuses.slice(2)]);
});
