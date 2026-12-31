import assert from "node:assert/strict";
import { randomUUID } from "node:crypto";
import { test } from "node:test";
import { accounts, connect, links, notify, platform, secrets, state } from "../fixtures/stripe.mjs";
import { register, sql } from "../local/helpers.mjs";
import { call, refused } from "./call.mjs";
import { creator, post } from "./people.mjs";

const path = "/api/v1/me/payout-account";
const storedAccount = async (who) =>
  (await sql(`select stripe_account_id as id from creator_payout_accounts where creator_id = '${who.creatorId}'`))[0].id;
const finish = (id) => Object.assign(accounts.get(id), {
  details_submitted: true, payouts_enabled: true, capabilities: { transfers: "active" },
  requirements: { currently_due: [], past_due: [], disabled_reason: null, current_deadline: null },
});

const updated = (id, rest) => ({ type: "account.updated", account: id, data: { object: { id, object: "account" } }, ...rest });

test("a creator opens their payout account, resumes its setup and ends up able to be paid", async () => {
  const ana = await creator();
  refused(await call(ana, path), 404, "payout_account_not_found");
  refused(await post(ana, `${path}/sync`), 404, "payout_account_not_found");

  const opened = await post(ana, path);
  assert.equal(opened.status, 201, JSON.stringify(opened.body));
  assert.deepEqual(Object.keys(opened.body).sort(), ["expires_at", "url"]);
  const id = await storedAccount(ana);
  const { form } = accounts.get(id);
  assert.deepEqual([form.country, form["settings[payouts][schedule][interval]"], form["metadata[creator_id]"]],
    ["MX", "manual", ana.creatorId]);
  assert.deepEqual(Object.keys(form).filter((name) => name.startsWith("capabilities")), ["capabilities[transfers][requested]"]);
  const { body } = await call(ana, path);
  assert.deepEqual({ ...body, synced_at: null }, {
    details_submitted: false, transfers_status: "inactive", payouts_enabled: false, requirements_currently_due: ["external_account"],
    requirements_past_due: [], requirements_deadline: null, synced_at: null,
  });

  // Again: a new link to the same account.
  const again = await post(ana, path);
  assert.equal(again.status, 201);
  assert.notEqual(again.body.url, opened.body.url);
  assert.equal(links.filter((link) => link.account === id).length, 2);
  assert.ok(links.at(-1).return_url.endsWith("/app/creator/earnings?payout_account=return"));

  const details = { legal_first_name: "Ana", legal_last_name: "García", birth_date: "1998-05-01" };
  const saveDetails = (body) => call(ana, "/api/v1/me/creator/private-details", { method: "PUT", body });
  const verified = async () => (await call(ana, "/api/v1/me/creator/review")).body.identity_verified_at !== null;
  assert.equal((await saveDetails(details)).status, 200);
  assert.equal((await post(ana, `${path}/sync`)).status, 200);
  assert.equal(await verified(), false, "Stripe still asks for data");

  finish(id);
  const synced = await post(ana, `${path}/sync`);
  assert.equal(synced.status, 200);
  assert.deepEqual([synced.body.details_submitted, synced.body.transfers_status, synced.body.payouts_enabled], [true, "active", true]);
  assert.deepEqual((await call(ana, path)).body, synced.body);
  // An active account verifies the identity, which fixes the legal name.
  assert.equal(await verified(), true);
  refused(await saveDetails({ ...details, legal_first_name: "Eva" }), 409, "identity_verified");
});

test("simultaneous calls open one account", async () => {
  const ana = await creator();
  const answers = await Promise.all([1, 2, 3].map(() => post(ana, path)));
  assert.deepEqual(answers.map(({ status }) => status), [201, 201, 201]);
  const id = await storedAccount(ana);
  assert.equal([...accounts.values()].filter(({ form }) => form["metadata[creator_id]"] === ana.creatorId).length, 1);
  assert.ok(accounts.has(id));
});

test("only a creator with an account in Mexico opens one, and only theirs", async () => {
  const [ana, eva, person] = await Promise.all([creator(), creator(), register()]);
  for (const [method, to] of [["GET", path], ["POST", path], ["POST", `${path}/sync`]]) {
    refused(await call(null, to, { method }), 401, "unauthenticated");
    refused(await call(person, to, { method }), 403, "not_creator");
  }
  await sql(`update creators set country = 'US' where id = '${eva.creatorId}'`);
  refused(await post(eva, path), 409, "country_not_supported");
  await post(ana, path);
  refused(await call(eva, path), 404, "payout_account_not_found");
});

test("an event reads the account again, once, and an older read never wins", async () => {
  const ana = await creator();
  await post(ana, path);
  const id = await storedAccount(ana);
  finish(id);
  const event = updated(id, { id: `evt_${randomUUID()}` });
  assert.equal((await notify(connect, event)).status, 200);
  assert.equal((await call(ana, path)).body.payouts_enabled, true);

  // The same event again does nothing.
  accounts.get(id).payouts_enabled = false;
  assert.equal((await notify(connect, event)).status, 200);
  assert.equal((await call(ana, path)).body.payouts_enabled, true);

  // A copy read after this one starts stays.
  await sql(`update creator_payout_accounts set synced_at = now() + interval '1 hour' where creator_id = '${ana.creatorId}'`);
  assert.equal((await notify(connect, updated(id))).status, 200);
  assert.equal((await call(ana, path)).body.payouts_enabled, true);
  // An account that is not ours changes nothing.
  accounts.set("acct_other", { ...accounts.get(id), id: "acct_other" });
  assert.equal((await notify(connect, updated("acct_other"))).status, 200);
});

test("an event that could not be handled is handled on the next attempt", async () => {
  const ana = await creator();
  await post(ana, path);
  const id = await storedAccount(ana);
  finish(id);
  const event = updated(id, { id: `evt_${randomUUID()}` });
  state.accountsDown = true;
  try {
    refused(await notify(connect, event), 500, "internal");
  } finally {
    state.accountsDown = false;
  }
  assert.equal((await call(ana, path)).body.payouts_enabled, false);
  assert.equal((await notify(connect, event)).status, 200);
  assert.equal((await call(ana, path)).body.payouts_enabled, true);
});

test("an event without a valid signature is refused and not stored", async () => {
  const id = `evt_${randomUUID()}`;
  const event = { id, type: "charge.succeeded", data: { object: { id: "ch_x", object: "charge", status: "succeeded" } } };
  for (const to of [platform, connect]) {
    refused(await notify(to, event, { secret: "whsec_wrong" }), 400, "invalid_signature");
    refused(await notify(to, event, { timestamp: Math.floor(Date.now() / 1000) - 3600 }), 400, "invalid_signature");
    refused(await call(null, to, { method: "POST", body: event }), 400, "invalid_signature");
  }
  // Each endpoint has its own secret.
  refused(await notify(platform, event, { secret: secrets[connect] }), 400, "invalid_signature");
  // The events of the other mode are not ours.
  assert.equal((await notify(platform, { ...event, livemode: true })).status, 200);
  assert.equal(Number((await sql(`select count(*) as n from stripe_webhook_events where stripe_event_id = '${id}'`))[0].n), 0);
});

test("a charge reaches its final state and a late event does not move it back", async () => {
  const id = `ch_${randomUUID()}`;
  await sql(`insert into money_movements (kind, amount_cents, currency, stripe_object_id, idempotency_key, occurred_at)
    values ('charge', 1000, 'MXN', '${id}', '${randomUUID()}', now())`);
  const charge = (status) => notify(platform, { type: `charge.${status}`, data: { object: { id, object: "charge", status } } });
  const status = async () => (await sql(`select status from money_movements where stripe_object_id = '${id}'`))[0].status;
  assert.equal((await charge("pending")).status, 200);
  assert.equal(await status(), "pending");
  assert.equal((await charge("succeeded")).status, 200);
  assert.equal(await status(), "succeeded");
  assert.equal((await charge("failed")).status, 200);
  assert.equal(await status(), "succeeded");
});

test("a refund that fails after it succeeded ends up failed, and stays failed", async () => {
  const id = `re_${randomUUID()}`;
  await sql(`insert into money_movements (kind, amount_cents, currency, stripe_object_id, idempotency_key, occurred_at)
    values ('refund', 1000, 'MXN', '${id}', '${randomUUID()}', now())`);
  const refund = (type, status) => notify(platform, { type, data: { object: { id, object: "refund", status } } });
  const status = async () => (await sql(`select status from money_movements where stripe_object_id = '${id}'`))[0].status;
  assert.equal((await refund("refund.updated", "succeeded")).status, 200);
  assert.equal(await status(), "succeeded");
  // The bank can return the money minutes later.
  assert.equal((await refund("refund.failed", "failed")).status, 200);
  assert.equal(await status(), "failed");
  assert.equal((await refund("refund.updated", "succeeded")).status, 200);
  assert.equal(await status(), "failed");
});
