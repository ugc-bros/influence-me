import assert from "node:assert/strict";
import { randomUUID } from "node:crypto";
import { test } from "node:test";
import { ok, register, sql } from "../local/helpers.mjs";
import { call, refused } from "./call.mjs";

const basic = { kind: "classic", title: "Café de olla", brief: "Muestra la taza", min_level: "bronze", slots: 2 };

/** A brand whose campaigns are published straight in the database, past the limit of its plan. */
async function brand() {
  const user = await register();
  const { body: { id } } = await call(user, "/api/v1/brands", {
    method: "POST", body: { name: "Café Lupita", country: "MX", charge_currency: "MXN" },
  });
  const campaign = async (changes = {}, status = "published") => {
    const created = await call(user, `/api/v1/brands/${id}/campaigns`, { method: "POST", body: { ...basic, ...changes } });
    assert.equal(created.status, 201, JSON.stringify(created.body));
    await sql(`update campaigns set status = '${status}' where id = '${created.body.id}'`);
    return (await call(user, `/api/v1/campaigns/${created.body.id}`)).body;
  };
  return { user, id, campaign };
}

async function creator(level = "bronze") {
  const user = await register();
  const { status, body } = await call(user, "/api/v1/me/creator", {
    method: "POST", body: { username: "t" + randomUUID().replaceAll("-", "").slice(0, 19), display_name: "Ana" },
  });
  assert.equal(status, 201, JSON.stringify(body));
  const set = (changes) => sql(`update creators set ${changes} where id = '${body.id}'`);
  await set(`level = '${level}', status = 'active'`);
  return { user, id: body.id, set };
}

const apply = (user, campaignId, cents) => call(user, `/api/v1/campaigns/${campaignId}/candidacies`, {
  method: "POST", body: typeof cents === "object" ? cents : { proposed_amount_cents: cents },
});
const mine = (user) => call(user, "/api/v1/me/candidacies");
const outcome = async (creatorId, campaignId, cents) =>
  (await sql(`select outcome from apply_to_campaign('${creatorId}', '${campaignId}', ${cents})`))[0].outcome;

test("a creator sees the open campaigns that their level reaches", async () => {
  const b = await brand();
  const bronze = await b.campaign();
  const silver = await b.campaign({ min_level: "silver" });
  const gold = await b.campaign({ min_level: "gold" });
  await b.campaign({ visibility: "invite_only" });
  for (const status of ["draft", "closed", "archived"]) await b.campaign({}, status);
  const ana = await creator();

  // The database keeps the open campaigns of other tests.
  const seen = async (who = ana) => {
    const { status, body } = await call(who.user, "/api/v1/campaigns");
    assert.equal(status, 200, JSON.stringify(body));
    assert.deepEqual(Object.keys(body), ["campaigns"]);
    const fromTable = await ok(who.user.client.from("campaigns").select("id").eq("brand_id", b.id));
    const ids = body.campaigns.filter((campaign) => campaign.brand_id === b.id).map((campaign) => campaign.id);
    assert.deepEqual(fromTable.map((row) => row.id).sort(), [...ids].sort(), "the row policy shows the same ones");
    return ids;
  };
  assert.deepEqual(await seen(), [bronze.id]);
  assert.deepEqual((await call(ana.user, "/api/v1/campaigns")).body.campaigns.find((c) => c.id === bronze.id), bronze);
  assert.deepEqual((await call(ana.user, `/api/v1/campaigns/${bronze.id}`)).body, bronze);
  refused(await call(ana.user, `/api/v1/campaigns/${silver.id}`), 404, "campaign_not_found");

  await ana.set("level = 'silver'");
  assert.deepEqual(await seen(), [silver.id, bronze.id], "the last published first");
  await ana.set("level = 'gold'");
  assert.deepEqual(await seen(), [gold.id, silver.id, bronze.id]);
  for (const status of ["onboarding", "in_review", "suspended", "banned"]) {
    await ana.set(`status = '${status}'`);
    assert.deepEqual(await seen(), [], status);
  }

  refused(await call(null, "/api/v1/campaigns"), 401, "unauthenticated");
  refused(await call(b.user, "/api/v1/campaigns"), 403, "not_creator");
  assert.equal((await ok((await register()).client.from("campaigns").select("id"))).length, 0, "nothing without a creator profile");
});

test("a creator applies with a price inside the band of their level", async () => {
  const b = await brand();
  const campaign = await b.campaign({ add_on_keys: ["raw_footage"] });
  const [ana, luz, other] = await Promise.all([creator(), creator("silver"), creator()]);

  for (const cents of [44999, 75001, 0, -45000]) refused(await apply(ana.user, campaign.id, cents), 400, "invalid_proposed_amount_cents");
  for (const body of [{}, { proposed_amount_cents: null }, { proposed_amount_cents: 450.5 }]) {
    refused(await apply(ana.user, campaign.id, body), 400, "invalid_proposed_amount_cents");
  }
  refused(await apply(ana.user, campaign.id, { proposed_amount_cents: "45000" }), 400, "invalid_body");
  assert.match((await apply(ana.user, campaign.id, 1)).body.error.message, /\$450 a \$750/);
  assert.deepEqual((await mine(ana.user)).body, { candidacies: [] }, "refused calls create nothing");

  const { status, body } = await apply(ana.user, campaign.id, 75000);
  assert.equal(status, 201, JSON.stringify(body));
  const { id, created_at, updated_at, ...rest } = body;
  assert.ok(id && created_at && updated_at);
  assert.deepEqual(rest, {
    campaign_id: campaign.id, creator_id: ana.id, origin: "application", status: "pending",
    proposed_amount_cents: 75000, responded_at: null, campaign,
  });
  assert.deepEqual(await sql(`select initiated_by from candidacies where id = '${id}'`), [{ initiated_by: ana.user.id }]);

  refused(await apply(ana.user, campaign.id, 45000), 409, "candidacy_exists");
  assert.deepEqual((await mine(ana.user)).body, { candidacies: [body] });
  assert.deepEqual((await mine(other.user)).body, { candidacies: [] });

  // Each one in the band of their own level, not of the campaign's.
  refused(await apply(luz.user, campaign.id, 75000), 400, "invalid_proposed_amount_cents");
  assert.equal((await apply(luz.user, campaign.id, 90000)).status, 201);
  assert.equal((await sql(`select id from candidacies where campaign_id = '${campaign.id}'`)).length, 2);
});

test("half time has one price, the one of the minimum level of the campaign", async () => {
  const b = await brand();
  const campaign = await b.campaign({ kind: "canvas", half_time: true });
  const [ana, luz] = await Promise.all([creator(), creator("silver")]);
  refused(await apply(ana.user, campaign.id, 480000), 400, "invalid_proposed_amount_cents");
  refused(await apply(luz.user, campaign.id, 800000), 400, "invalid_proposed_amount_cents");
  for (const { user } of [ana, luz]) {
    const { status, body } = await apply(user, campaign.id, 300000);
    assert.equal(status, 201, JSON.stringify(body));
    assert.equal(body.proposed_amount_cents, 300000);
  }
});

test("only the creators who can read an open campaign apply to it", async () => {
  const b = await brand();
  const open = await b.campaign();
  const ana = await creator();
  const notFound = async (campaign, who = ana.user) => refused(await apply(who, campaign.id, 45000), 404, "campaign_not_found");
  await notFound(await b.campaign({ min_level: "silver" }));
  await notFound(await b.campaign({ visibility: "invite_only" }));
  for (const status of ["draft", "closed", "archived"]) await notFound(await b.campaign({}, status));
  for (const id of ["x", randomUUID()]) await notFound({ id });

  refused(await apply(null, open.id, 45000), 401, "unauthenticated");
  refused(await apply(b.user, open.id, 45000), 403, "not_creator");
  refused(await apply(await register(), open.id, 45000), 403, "not_creator");
  await ana.set("status = 'suspended'");
  await notFound(open);
  assert.equal(await outcome(ana.id, open.id, 45000), "suspended");
  for (const status of ["onboarding", "in_review"]) {
    await ana.set(`status = '${status}'`);
    await notFound(open);
    assert.equal(await outcome(ana.id, open.id, 45000), "not_active");
  }
  await ana.set("status = 'active'");

  // What the database refuses if the campaign or the creator changes after the route read them.
  assert.equal(await outcome(ana.id, (await b.campaign({ min_level: "silver" })).id, 45000), "level_not_met");
  for (const changes of ["visibility = 'invite_only'", "status = 'closed'"]) {
    await sql(`update campaigns set ${changes} where id = '${open.id}'`);
    assert.equal(await outcome(ana.id, open.id, 45000), "not_open");
    await sql(`update campaigns set visibility = 'open', status = 'published' where id = '${open.id}'`);
  }
  assert.equal(await outcome(ana.id, randomUUID(), 45000), "not_open");
  assert.deepEqual(await sql(`select id from candidacies where creator_id = '${ana.id}'`), []);
});

test("simultaneous applications leave one candidacy", async () => {
  const b = await brand();
  const campaign = await b.campaign();
  const ana = await creator();
  const answers = await Promise.all([45000, 50000, 60000].map((cents) => apply(ana.user, campaign.id, cents)));
  assert.deepEqual(answers.map(({ status, body }) => (status === 201 ? "ok" : body.error.code)).sort(), ["candidacy_exists", "candidacy_exists", "ok"]);
  assert.equal((await mine(ana.user)).body.candidacies.length, 1);
});

test("a creator reads their candidacies, the invitations included", async () => {
  const b = await brand();
  const [first, second, hidden] = [await b.campaign(), await b.campaign({ visibility: "invite_only" }), await b.campaign({}, "draft")];
  const [ana, other] = await Promise.all([creator(), creator()]);
  const applied = (await apply(ana.user, first.id, 45000)).body;
  for (const [campaign, who] of [[second, ana], [hidden, ana], [second, other]]) {
    await sql(`insert into candidacies (campaign_id, creator_id, origin, status, initiated_by)
      values ('${campaign.id}', '${who.id}', 'invitation', 'invited', '${b.user.id}')`);
  }
  const { status, body } = await mine(ana.user);
  assert.equal(status, 200, JSON.stringify(body));
  assert.equal(body.candidacies.length, 2, "not the one of a draft, nor the ones of others");
  const [invited, application] = body.candidacies;
  assert.deepEqual(application, applied);
  assert.deepEqual(
    { ...invited, id: null, created_at: null, updated_at: null },
    { ...applied, id: null, created_at: null, updated_at: null, campaign_id: second.id, origin: "invitation", status: "invited", proposed_amount_cents: null, campaign: second },
  );
  // A campaign that closes still shows its candidacies.
  await sql(`update campaigns set status = 'closed' where id = '${first.id}'`);
  assert.equal((await mine(ana.user)).body.candidacies[1].campaign.status, "closed");

  refused(await mine(null), 401, "unauthenticated");
  refused(await mine(b.user), 403, "not_creator");
});
