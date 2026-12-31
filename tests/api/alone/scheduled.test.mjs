import assert from "node:assert/strict";
import { randomUUID } from "node:crypto";
import { existsSync } from "node:fs";
import { registerHooks } from "node:module";
import path from "node:path";
import { test } from "node:test";
import { pathToFileURL } from "node:url";
import {
  capture, completeAuthentication, notify, paymentIntents, platform, sessions, state, transfers,
  transferCreations,
} from "../../fixtures/stripe.mjs";
import { endpoint, key, sql } from "../../local/helpers.mjs";
import { call } from "../call.mjs";
import { brand, creator, post } from "../people.mjs";

process.env.AMPLIFY_BACKEND_URL = endpoint;
process.env.AMPLIFY_BACKEND_PUBLISHABLE_KEY = key;
process.env.ONSET_LOCAL_STRIPE_URL = "http://127.0.0.1:12112";
process.env.STRIPE_SECRET_KEY = "sk_test_local";
process.env.STRIPE_WEBHOOK_SECRET = "whsec_onset_local";
process.env.STRIPE_CONNECT_WEBHOOK_SECRET = "whsec_onset_local_connect";

const sourceRoot = path.resolve("src");
registerHooks({
  resolve(specifier, context, nextResolve) {
    if (specifier.startsWith("@/")) {
      const base = path.resolve(sourceRoot, specifier.slice(2));
      for (const candidate of [`${base}.ts`, `${base}.tsx`, path.join(base, "index.ts"), base]) {
        if (existsSync(candidate)) return nextResolve(pathToFileURL(candidate).href, context);
      }
    }
    return nextResolve(specifier, context);
  },
});

// The scheduled operation runs in this process, without a route. The fake Stripe is the one
// that tests/fixtures/stripe.mjs starts on port 12112.
const { runScheduledOperations } = await import(pathToFileURL(path.resolve("src/lib/scheduled.ts")).href);
const { chargePeriod } = await import(pathToFileURL(path.resolve("src/lib/period-charge.ts")).href);

const rows = async (query) => JSON.parse((await sql(`select coalesce(jsonb_agg(q), '[]') as found from (${query}) q`))[0].found);
const sign = (user, id) => post(user, `/api/v1/contracts/${id}/sign`, { method: "click" });
const payPath = (id) => `/api/v1/contracts/${id}/pay`;

async function readyCreator() {
  const who = await creator();
  const payoutAccount = `acct_${randomUUID()}`;
  await sql(`update creators set status = 'active' where id = '${who.creatorId}';
    insert into creator_payout_accounts (creator_id, stripe_account_id, transfers_status, payouts_enabled, synced_at)
    values ('${who.creatorId}', '${payoutAccount}', 'active', true, now())`);
  return { ...who, payoutAccount };
}

async function drawUp(b, ana, { campaign, cents = 60000 } = {}) {
  const campaignId = await b.campaign(campaign);
  const candidacy = await b.invited(campaignId, ana);
  const answered = await post(ana, `/api/v1/candidacies/${candidacy}/respond`, { proposed_amount_cents: cents });
  assert.equal(answered.status, 200, JSON.stringify(answered.body));
  const accepted = await post(b.user, `/api/v1/candidacies/${candidacy}/accept`);
  assert.equal(accepted.status, 201, JSON.stringify(accepted.body));
  return accepted.body;
}

async function signBoth(b, ana, contractId) {
  const first = await sign(ana, contractId);
  assert.equal(first.status, 200, JSON.stringify(first.body));
  const second = await sign(b.user, contractId);
  assert.equal(second.status, 200, JSON.stringify(second.body));
  return second.body;
}

async function giveCard(b, card = {}) {
  const opened = await call(b.user, `/api/v1/brands/${b.id}/payment-method`, { method: "POST" });
  assert.equal(opened.status, 201, JSON.stringify(opened.body));
  const session = [...sessions.values()].find(({ url }) => url === opened.body.url);
  capture(session.id, card);
  const acknowledged = await notify(platform, {
    type: "checkout.session.completed",
    data: { object: { id: session.id, object: "checkout.session" } },
  });
  assert.equal(acknowledged.status, 200, JSON.stringify(acknowledged.body));
  return session;
}

const customerIdOf = async (brandId) =>
  (await sql(`select stripe_customer_id from brands where id = '${brandId}'`))[0].stripe_customer_id;
const intentsOf = (customerId) => [...paymentIntents.values()]
  .filter((intent) => intent.customer === customerId && intent.metadata?.charge_attempt_id);
const periodRows = (contractId) => rows(`select id, period_kind as kind, sequence, status, starts_on, ends_on,
    agreed_pay_cents as pay from periods where contract_id = '${contractId}' order by sequence`);
const movementRows = (periodId) => rows(`select m.id, m.kind, m.status, m.amount_cents, m.currency, m.stripe_object_id
  from money_movements m
  where exists (select 1 from movement_allocations a where a.movement_id = m.id and a.obligation_id = '${periodId}')
  order by m.created_at, m.id`);
const transfersOf = (periodId) => [...transfers.values()].filter((transfer) => transfer.transfer_group === periodId);
const piEvent = (type, intent) => ({
  type, data: { object: { id: intent.id, object: "payment_intent", metadata: intent.metadata } },
});

async function dueCanvas() {
  const [b, ana] = await Promise.all([brand(), readyCreator()]);
  await giveCard(b);
  const contract = await drawUp(b, ana, { campaign: { kind: "canvas" }, cents: 600001 });
  const periods = await periodRows(contract.id);
  await signBoth(b, ana, contract.id);
  await sql(`update contracts set starts_on = business_date(now()) where id = '${contract.id}';
    update periods set starts_on = business_date(now()) where id = '${periods[0].id}'`);
  return { b, ana, contract, periods, period: periods[0] };
}

test("Canvas charges each week on its first day, once if operations overlap", async () => {
  const { b, contract, period, periods } = await dueCanvas();
  const customerId = await customerIdOf(b.id);
  assert.equal(intentsOf(customerId).length, 0);

  const [first, second] = await Promise.all([runScheduledOperations(), runScheduledOperations()]);
  assert.equal(typeof first.failed, "number");
  assert.equal(typeof second.failed, "number");
  const statuses = (await periodRows(contract.id)).map(({ status }) => status);
  assert.equal(statuses[0], "funded");
  for (const status of statuses.slice(1)) assert.equal(status, "scheduled");
  const intents = intentsOf(customerId);
  assert.equal(intents.length, 1);
  assert.equal(intents[0].status, "succeeded");
  assert.deepEqual((await movementRows(period.id)).map(({ kind, status }) => [kind, status]),
    [["charge", "succeeded"], ["transfer", "succeeded"]]);
  assert.equal(transfersOf(period.id).length, 1);

  const before = intentsOf(customerId).length;
  await runScheduledOperations();
  assert.equal(intentsOf(customerId).length, before);
  assert.equal(transfersOf(period.id).length, 1);
  assert.equal(periods.length, 6);
});

test("lost answer when creating recovers with the same PaymentIntent", async (t) => {
  const [b, ana] = await Promise.all([brand(), readyCreator()]);
  await giveCard(b);
  const customerId = await customerIdOf(b.id);
  const contract = await drawUp(b, ana);
  const [period] = await periodRows(contract.id);
  state.failCreateForCustomers.add(customerId);
  t.after(() => state.failCreateForCustomers.delete(customerId));
  const signed = await signBoth(b, ana, contract.id);
  assert.equal(signed.status, "active");
  assert.deepEqual((await periodRows(contract.id)).map(({ status }) => status), ["scheduled"]);
  assert.equal(intentsOf(customerId).length, 1);

  state.failCreateForCustomers.delete(customerId);
  await runScheduledOperations();
  assert.deepEqual((await periodRows(contract.id)).map(({ status }) => status), ["funded"]);
  const intents = intentsOf(customerId);
  assert.equal(intents.length, 1);
  assert.equal(intents[0].status, "succeeded");
  assert.deepEqual((await movementRows(period.id)).map(({ kind }) => kind), ["charge", "transfer"]);
});

test("a failed transfer leaves the Period funded and the next operation transfers it once", async (t) => {
  const [b, ana] = await Promise.all([brand(), readyCreator()]);
  await giveCard(b);
  const contract = await drawUp(b, ana);
  const [period] = await periodRows(contract.id);
  state.failTransfersForGroups.add(period.id);
  t.after(() => state.failTransfersForGroups.delete(period.id));
  await signBoth(b, ana, contract.id);
  assert.deepEqual((await periodRows(contract.id)).map(({ status }) => status), ["funded"]);
  assert.equal(transfersOf(period.id).length, 0);
  assert.deepEqual((await movementRows(period.id)).map(({ kind }) => kind), ["charge"]);

  state.failTransfersForGroups.delete(period.id);
  await runScheduledOperations();
  assert.equal(transfersOf(period.id).length, 1);
  assert.deepEqual((await movementRows(period.id)).map(({ kind, status }) => [kind, status]),
    [["charge", "succeeded"], ["transfer", "succeeded"]]);
  assert.equal(transferCreations.filter((form) => form.transfer_group === period.id).length, 1);
  await runScheduledOperations();
  assert.equal(transfersOf(period.id).length, 1);
  assert.equal(transferCreations.filter((form) => form.transfer_group === period.id).length, 1);
  assert.equal((await movementRows(period.id)).length, 2);
});

test("a transfer already in the group is recorded without creating another", async (t) => {
  const [b, ana] = await Promise.all([brand(), readyCreator()]);
  await giveCard(b);
  const contract = await drawUp(b, ana);
  const [period] = await periodRows(contract.id);
  state.failTransfersForGroups.add(period.id);
  t.after(() => state.failTransfersForGroups.delete(period.id));
  await signBoth(b, ana, contract.id);
  const [charge] = (await movementRows(period.id)).filter(({ kind }) => kind === "charge");
  const [{ amount_cents: dueAmount }] = await sql(
    `select amount_cents from due_period_transfers() where period_id = '${period.id}'`);
  const manual = {
    id: `tr_${randomUUID().replaceAll("-", "")}`, object: "transfer", amount: Number(dueAmount), currency: "mxn",
    destination: ana.payoutAccount, source_transaction: charge.stripe_object_id, transfer_group: period.id,
    created: Math.floor(Date.now() / 1000), metadata: {},
  };
  transfers.set(manual.id, manual);
  state.failTransfersForGroups.delete(period.id);
  await runScheduledOperations();
  assert.deepEqual(transfersOf(period.id).map(({ id }) => id), [manual.id]);
  assert.equal(transferCreations.filter((form) => form.transfer_group === period.id).length, 0);
  const recorded = (await movementRows(period.id)).filter(({ kind }) => kind === "transfer");
  assert.deepEqual(recorded.map(({ stripe_object_id }) => stripe_object_id), [manual.id]);
});

test("one failure does not stop the rest, and failed counts it", async (t) => {
  const [first, second] = await Promise.all([dueCanvas(), dueCanvas()]);
  state.failTransfersForGroups.add(first.period.id);
  t.after(() => state.failTransfersForGroups.delete(first.period.id));
  const counts = await runScheduledOperations();
  assert.ok(counts.failed >= 1, JSON.stringify(counts));
  assert.equal((await periodRows(first.contract.id))[0].status, "funded");
  assert.equal(transfersOf(first.period.id).length, 0);
  assert.equal((await periodRows(second.contract.id))[0].status, "funded");
  assert.equal(transfersOf(second.period.id).length, 1);
  state.failTransfersForGroups.delete(first.period.id);
  await runScheduledOperations();
  assert.equal(transfersOf(first.period.id).length, 1);
});

test("24 hours pause the Contract, 72 retry, and a second automatic failure ends it", async () => {
  const [b, ana] = await Promise.all([brand(), readyCreator()]);
  await giveCard(b, { declined: true });
  const contract = await drawUp(b, ana);
  await signBoth(b, ana, contract.id);
  assert.deepEqual((await periodRows(contract.id)).map(({ status }) => status), ["charge_failed"]);
  const customerId = await customerIdOf(b.id);
  const firstAttempts = intentsOf(customerId);
  assert.equal(firstAttempts.length, 1);

  // A Brand attempt never counts as the second failure.
  const declined = await post(b.user, payPath(contract.id));
  assert.equal(declined.status, 402, JSON.stringify(declined.body));
  let current = await call(b.user, `/api/v1/contracts/${contract.id}`);
  assert.equal(current.body.status, "active");

  await sql(`update contracts set charge_failed_at = now() - interval '25 hours' where id = '${contract.id}'`);
  await runScheduledOperations();
  current = await call(b.user, `/api/v1/contracts/${contract.id}`);
  assert.equal(current.body.status, "paused");
  assert.deepEqual((await periodRows(contract.id)).map(({ status }) => status), ["charge_failed"]);
  assert.equal(intentsOf(customerId).length, 2, "before 72 hours there is no automatic retry");

  await sql(`update contracts set charge_failed_at = now() - interval '73 hours' where id = '${contract.id}'`);
  await runScheduledOperations();
  current = await call(b.user, `/api/v1/contracts/${contract.id}`);
  assert.deepEqual([current.body.status, current.body.termination_reason], ["terminated", "brand_charge_failed"]);
  assert.equal(intentsOf(customerId).length, 3);
  assert.equal((await periodRows(contract.id)).filter(({ status }) => status === "funded").length, 0);
});

test("operations, the route and a webhook at once charge exactly once", async () => {
  const [b, ana] = await Promise.all([brand(), readyCreator()]);
  await giveCard(b, { authentication: "required" });
  const contract = await drawUp(b, ana);
  const [period] = await periodRows(contract.id);
  await signBoth(b, ana, contract.id);
  const customerId = await customerIdOf(b.id);
  assert.deepEqual((await periodRows(contract.id)).map(({ status }) => status), ["charge_failed"]);

  const started = await post(b.user, payPath(contract.id));
  assert.equal(started.status, 200, JSON.stringify(started.body));
  assert.equal(started.body.status, "requires_action");
  const waiting = intentsOf(customerId).find(({ status }) => status === "requires_action");
  completeAuthentication(waiting.id);

  const results = await Promise.all([
    notify(platform, piEvent("payment_intent.succeeded", waiting)),
    post(b.user, payPath(contract.id)),
    chargePeriod(period.id, "automatic"),
    runScheduledOperations(),
  ]);
  assert.equal(results[0].status, 200, JSON.stringify(results[0].body));
  assert.ok([200, 409].includes(results[1].status), JSON.stringify(results[1].body));
  if (results[1].status === 200) assert.equal(results[1].body.status, "paid");
  else assert.equal(results[1].body.error.code, "charge_not_failed");
  assert.equal(results[2].outcome, "paid");
  assert.equal(typeof results[3].failed, "number");

  const intents = intentsOf(customerId);
  assert.equal(intents.filter(({ status }) => status === "succeeded").length, 1);
  assert.deepEqual((await periodRows(contract.id)).map(({ status }) => status), ["funded"]);
  assert.deepEqual((await movementRows(period.id)).map(({ kind }) => kind), ["charge", "transfer"]);
  assert.equal(transfersOf(period.id).length, 1);
});
