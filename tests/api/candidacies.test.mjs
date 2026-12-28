import assert from "node:assert/strict";
import { randomUUID } from "node:crypto";
import { test } from "node:test";
import { ok, register, sql } from "../local/helpers.mjs";
import { call, refused } from "./call.mjs";

const post = (user, path, body) => call(user, path, { method: "POST", body });
const invite = (user, campaignId, creator_id) => post(user, `/api/v1/campaigns/${campaignId}/invitations`, { creator_id });
const list = (user, campaignId) => call(user, `/api/v1/campaigns/${campaignId}/candidacies`);
const act = (user, id, action, body) => post(user, `/api/v1/candidacies/${id}/${action}`, body);
const statusOf = async (id) => (await sql(`select status from candidacies where id = '${id}'`))[0].status;

/** A creator that a brand can choose: with a complete profile and a niche. */
async function creator() {
  const user = await register();
  await ok(user.client.from("profiles").insert({ role: "creator", display_name: "Ana" }));
  const username = "t" + randomUUID().replaceAll("-", "").slice(0, 19);
  const { body } = await post(user, "/api/v1/me/creator", {
    username, display_name: "Ana", state: "JAL", languages: ["es"], tagline: "Recetas", bio: "Cocino en casa.",
  });
  await sql(`insert into creator_niches (creator_id, niche_id) select '${body.id}', id from niches where key = 'food'`);
  return { ...user, username, creatorId: body.id };
}

/** An active brand without a subscription, so the limits of the Basic plan apply: 10 invitations a day. */
async function brand() {
  const user = await register();
  const { body: { id } } = await post(user, "/api/v1/brands", { name: "Café Lupita", country: "MX", charge_currency: "MXN" });
  await sql(`update brands set status = 'active' where id = '${id}'`);
  const draft = async (changes = {}) => {
    const { status, body } = await post(user, `/api/v1/brands/${id}/campaigns`, {
      kind: "classic", title: "Café de olla", brief: "Muestra la taza", min_level: "bronze", slots: 2, visibility: "invite_only", ...changes,
    });
    assert.equal(status, 201, JSON.stringify(body));
    return body.id;
  };
  const campaign = async (changes) => {
    const campaignId = await draft(changes);
    assert.equal((await post(user, `/api/v1/campaigns/${campaignId}/publish`)).status, 200);
    return campaignId;
  };
  /** An invitation that waits for the creator. */
  const invited = async (campaignId, who) => {
    const { status, body } = await invite(user, campaignId, who.creatorId);
    assert.equal(status, 201, JSON.stringify(body));
    return body.id;
  };
  return { user, id, draft, campaign, invited };
}

async function memberOf(brandId, permissions) {
  const user = await register();
  await sql(`with role as (insert into brand_roles (brand_id, key, name) values ('${brandId}', 'r${randomUUID()}', 'Rol') returning id),
    granted as (insert into brand_role_permissions (role_id, permission_key) select id, p from role, unnest('{${permissions}}'::text[]) p)
    insert into brand_members (brand_id, user_id, role_id) select '${brandId}', '${user.id}', id from role`);
  return user;
}

/** An application of the creator, which the API cannot create yet. */
const applied = async (campaignId, who) => (await sql(`insert into candidacies (campaign_id, creator_id, origin, status, initiated_by, proposed_amount_cents)
  values ('${campaignId}', '${who.creatorId}', 'application', 'pending', '${who.id}', 50000) returning id`))[0].id;

test("a brand invites a creator, who answers with their price", async () => {
  const [b, ana] = await Promise.all([brand(), creator()]);
  const campaignId = await b.campaign();
  const { status, body } = await invite(b.user, campaignId, ana.creatorId);
  assert.equal(status, 201, JSON.stringify(body));
  const { id, created_at, updated_at, ...rest } = body;
  assert.ok(created_at && updated_at);
  assert.deepEqual(rest, {
    campaign_id: campaignId, creator_id: ana.creatorId, origin: "invitation", status: "invited",
    proposed_amount_cents: null, responded_at: null,
  });
  const person = { id: ana.creatorId, username: ana.username, display_name: "Ana", level: "bronze" };
  assert.deepEqual((await list(b.user, campaignId)).body, { candidacies: [{ ...body, creator: person }] });
  assert.equal((await call(ana, `/api/v1/campaigns/${campaignId}`)).status, 200, "the invited creator reads the campaign");

  // The band of Bronze in Classic UGC goes from 45000 to 75000.
  for (const cents of [44999, 75001, 0, 1.5]) {
    refused(await act(ana, id, "respond", { proposed_amount_cents: cents }), 400, "invalid_proposed_amount_cents");
  }
  for (const wrong of [{}, { proposed_amount_cents: "50000" }]) refused(await act(ana, id, "respond", wrong), 400, "invalid_body");
  assert.equal(await statusOf(id), "invited");
  const answered = await act(ana, id, "respond", { proposed_amount_cents: 75000 });
  assert.equal(answered.status, 200, JSON.stringify(answered.body));
  assert.ok(answered.body.responded_at);
  assert.deepEqual({ ...answered.body, responded_at: null, updated_at }, { ...body, status: "pending", proposed_amount_cents: 75000 });
  refused(await act(ana, id, "respond", { proposed_amount_cents: 50000 }), 409, "not_your_turn");
  assert.deepEqual((await list(b.user, campaignId)).body.candidacies, [{ ...answered.body, creator: person }]);

  // A closed campaign still lets the ones that wait answer. In half time the price is fixed.
  const halfTime = await b.campaign({ kind: "canvas", half_time: true, slots: 1 });
  const second = await b.invited(halfTime, ana);
  assert.equal((await post(b.user, `/api/v1/campaigns/${halfTime}/close`)).status, 200);
  for (const cents of [299999, 300001, 480000]) {
    refused(await act(ana, second, "respond", { proposed_amount_cents: cents }), 400, "invalid_proposed_amount_cents");
  }
  assert.equal((await act(ana, second, "respond", { proposed_amount_cents: 300000 })).body.status, "pending");
});

test("only who manages a published campaign invites, and only creators that can be chosen", async () => {
  const [b, ana, other] = await Promise.all([brand(), creator(), register()]);
  const [campaignId, reader, manager] = await Promise.all([b.campaign(), memberOf(b.id, ""), memberOf(b.id, "campaigns.manage")]);
  refused(await invite(null, campaignId, ana.creatorId), 401, "unauthenticated");
  refused(await invite(reader, campaignId, ana.creatorId), 403, "permission_required");
  refused(await invite(other, campaignId, ana.creatorId), 404, "campaign_not_found");
  refused(await invite(b.user, randomUUID(), ana.creatorId), 404, "campaign_not_found");
  refused(await invite(b.user, campaignId, "x"), 400, "invalid_creator_id");
  refused(await invite(b.user, campaignId, randomUUID()), 404, "creator_not_found");
  const unfinished = await post(await register(), "/api/v1/me/creator", { username: "t" + randomUUID().replaceAll("-", "").slice(0, 19), display_name: "Eva" });
  refused(await invite(b.user, campaignId, unfinished.body.id), 404, "creator_not_found");
  refused(await invite(b.user, await b.campaign({ min_level: "silver" }), ana.creatorId), 409, "creator_below_min_level");
  refused(await invite(b.user, await b.draft(), ana.creatorId), 409, "campaign_not_published");

  refused(await list(null, campaignId), 401, "unauthenticated");
  refused(await list(other, campaignId), 404, "campaign_not_found");
  assert.deepEqual((await list(reader, campaignId)).body, { candidacies: [] }, "refused calls create nothing");

  await sql(`update brands set status = 'suspended' where id = '${b.id}'`);
  refused(await invite(b.user, campaignId, ana.creatorId), 409, "brand_not_active");
  await sql(`update brands set status = 'active' where id = '${b.id}'`);
  assert.equal((await invite(manager, campaignId, ana.creatorId)).status, 201);
  refused(await invite(b.user, campaignId, ana.creatorId), 409, "candidacy_exists");
  refused(await list(ana, campaignId), 404, "campaign_not_found");

  assert.equal((await post(b.user, `/api/v1/campaigns/${campaignId}/close`)).status, 200);
  refused(await invite(b.user, campaignId, (await creator()).creatorId), 409, "campaign_not_published");
});

test("the plan limits the invitations of a day", async () => {
  const [b, ana, luz, eva] = await Promise.all([brand(), creator(), creator(), creator()]);
  const [first, second] = [await b.campaign(), await b.campaign()];
  // A plan version that allows one a day, which is not the current one of any plan.
  await sql(`with version as (insert into plan_versions (plan_id, valid_from, max_daily_invitations, report_tier, support_tier)
      select id, '2020-01-01', 1, 'basic', 'email' from plans where key = 'basic' returning id)
    insert into subscriptions (brand_id, plan_version_id, term_months, currency, status, current_term_starts_on, paid_through)
    select '${b.id}', id, 1, 'MXN', 'active', current_date, current_date + 30 from version`);
  const codes = (await Promise.all([invite(b.user, first, ana.creatorId), invite(b.user, second, luz.creatorId)]))
    .map(({ status, body }) => (status === 201 ? "ok" : body.error.code)).sort();
  assert.deepEqual(codes, ["daily_invitation_limit_reached", "ok"], "two at once do not pass the limit together");

  const [{ id }] = await sql(`select k.id from candidacies k join campaigns c on c.id = k.campaign_id where c.brand_id = '${b.id}'`);
  assert.equal((await act(b.user, id, "withdraw")).status, 204);
  refused(await invite(b.user, first, eva.creatorId), 409, "daily_invitation_limit_reached");
  // An application does not count, and neither does the invitation of another day.
  await applied(second, eva);
  await sql(`update candidacies set created_at = now() - interval '2 days' where id = '${id}'`);
  assert.equal((await invite(b.user, first, eva.creatorId)).status, 201);

  await sql(`update subscriptions set status = 'past_due' where brand_id = '${b.id}'`);
  refused(await invite(b.user, second, ana.creatorId), 409, "subscription_not_current");
});

test("only who has the turn declines, and only who started it withdraws", async () => {
  const [b, ana, luz, other] = await Promise.all([brand(), creator(), creator(), creator()]);
  const [campaignId, reader] = await Promise.all([b.campaign(), memberOf(b.id, "")]);
  const refuses = async (who, id, action, status, code) => {
    const before = await statusOf(id);
    refused(await act(who, id, action, { proposed_amount_cents: 50000 }), status, code);
    assert.equal(await statusOf(id), before, "a refused answer changes nothing");
  };
  const does = async (who, id, action, status) => {
    const answer = await act(who, id, action);
    assert.equal(answer.status, 204, JSON.stringify(answer.body));
    assert.equal(answer.body, null);
    assert.equal(await statusOf(id), status);
  };

  // An invitation waits for the creator.
  const invitation = await b.invited(campaignId, ana);
  for (const action of ["respond", "decline", "withdraw"]) {
    refused(await act(null, invitation, action), 401, "unauthenticated");
    await refuses(other, invitation, action, 404, "candidacy_not_found");
    for (const missing of ["x", randomUUID()]) refused(await act(ana, missing, action), 404, "candidacy_not_found");
  }
  await refuses(b.user, invitation, "respond", 409, "not_your_turn");
  await refuses(b.user, invitation, "decline", 409, "not_your_turn");
  await refuses(reader, invitation, "decline", 409, "not_your_turn");
  await refuses(ana, invitation, "withdraw", 403, "not_initiator");
  await refuses(reader, invitation, "withdraw", 403, "permission_required");
  await does(ana, invitation, "decline", "declined");
  for (const [who, action] of [[ana, "respond"], [ana, "decline"], [b.user, "decline"], [b.user, "withdraw"]]) {
    await refuses(who, invitation, action, 409, "candidacy_not_waiting");
  }

  // Once it has a price, it waits for the brand.
  const priced = await b.invited(campaignId, luz);
  assert.equal((await act(luz, priced, "respond", { proposed_amount_cents: 50000 })).status, 200);
  await refuses(luz, priced, "decline", 409, "not_your_turn");
  await refuses(luz, priced, "withdraw", 403, "not_initiator");
  await refuses(reader, priced, "decline", 403, "permission_required");
  await does(b.user, priced, "decline", "declined");

  // The brand withdraws its invitations, with or without a price.
  const [second, third] = [await b.campaign(), await b.campaign()];
  await does(b.user, await b.invited(second, ana), "withdraw", "withdrawn");
  const answered = await b.invited(third, ana);
  assert.equal((await act(ana, answered, "respond", { proposed_amount_cents: 50000 })).status, 200);
  await does(await memberOf(b.id, "campaigns.manage"), answered, "withdraw", "withdrawn");

  // The creator withdraws their applications, and the brand declines them.
  const application = await applied(second, luz);
  await refuses(b.user, application, "withdraw", 403, "not_initiator");
  await refuses(luz, application, "decline", 409, "not_your_turn");
  await refuses(luz, application, "respond", 409, "not_your_turn");
  await does(luz, application, "withdraw", "withdrawn");
  await does(b.user, await applied(third, luz), "decline", "declined");
});

test("two answers at once leave only one", async () => {
  const [b, ana] = await Promise.all([brand(), creator()]);
  const outcomes = async (id, ...requests) => (await Promise.all(requests.map(([who, action]) => act(who, id, action, { proposed_amount_cents: 50000 }))))
    .map(({ status }) => status).sort();
  const twice = await b.invited(await b.campaign(), ana);
  const [won, other] = await outcomes(twice, [ana, "respond"], [ana, "respond"]);
  assert.deepEqual([won, other], [200, 409]);

  // The creator answers while the brand withdraws: whichever is second finds another state.
  const raced = await b.invited(await b.campaign(), ana);
  const [answer, withdrawal] = await Promise.all([
    act(ana, raced, "respond", { proposed_amount_cents: 50000 }), act(b.user, raced, "withdraw"),
  ]);
  assert.deepEqual([answer.status, withdrawal.status].sort(), answer.status === 200 ? [200, 409] : [204, 409]);
  assert.equal(await statusOf(raced), answer.status === 200 ? "pending" : "withdrawn");

  // The state changed between the check of the route and the write.
  const stale = await b.invited(await b.campaign(), ana);
  assert.equal((await act(ana, stale, "respond", { proposed_amount_cents: 50000 })).status, 200);
  assert.deepEqual(await sql(`select outcome from end_candidacy('${stale}', 'invited', 'declined')`), [{ outcome: "changed" }]);
  assert.deepEqual(await sql(`select outcome from answer_invitation('${stale}', 50000)`), [{ outcome: "changed" }]);
  assert.deepEqual(await sql(`select outcome from end_candidacy('${stale}', 'pending', 'accepted')`), [{ outcome: "changed" }]);
  assert.equal(await statusOf(stale), "pending");
});
