import assert from "node:assert/strict";
import { randomUUID } from "node:crypto";
import { test } from "node:test";
import {
  capture, completeAuthentication, customers, fxQuotes, notify, paymentIntents, platform,
  sessions, state, transfers, transferCreations,
} from "../fixtures/stripe.mjs";
import { register, sql } from "../local/helpers.mjs";
import { call, refused } from "./call.mjs";
import { brand, creator, memberOf, post } from "./people.mjs";

const rows = async (query) => JSON.parse((await sql(`select coalesce(jsonb_agg(q), '[]') as found from (${query}) q`))[0].found);
const sign = (user, id) => post(user, `/api/v1/contracts/${id}/sign`, { method: "click" });
const withCard = (b) => post(b.user, `/api/v1/brands/${b.id}/payment-method`);
const path = (id) => `/api/v1/contracts/${id}/pay`;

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

/** Saves a card through Checkout and sends the event Stripe would send. */
async function giveCard(b, card = {}, { notifyEvent = true } = {}) {
  const opened = await withCard(b);
  assert.equal(opened.status, 201, JSON.stringify(opened.body));
  const session = [...sessions.values()].find(({ url }) => url === opened.body.url);
  capture(session.id, card);
  if (notifyEvent) {
    const acknowledged = await notify(platform, {
      type: "checkout.session.completed",
      data: { object: { id: session.id, object: "checkout.session" } },
    });
    assert.equal(acknowledged.status, 200, JSON.stringify(acknowledged.body));
  }
  return session;
}

const customerIdOf = async (brandId) =>
  (await sql(`select stripe_customer_id from brands where id = '${brandId}'`))[0].stripe_customer_id;

function intentsOfCustomer(customerId) {
  return [...paymentIntents.values()].filter((intent) => intent.customer === customerId && intent.metadata?.charge_attempt_id);
}

const periodRows = (contractId) => rows(`select id, period_kind as kind, sequence, status, starts_on, ends_on,
    agreed_pay_cents as pay from periods where contract_id = '${contractId}' order by sequence`);

const movementRows = (periodId) => rows(`select m.id, m.kind, m.status, m.amount_cents, m.currency, m.stripe_object_id,
    m.stripe_payment_intent_id, m.stripe_fee_cents, m.stripe_account_id, m.exchange_rate, m.settlement_amount_cents
  from money_movements m
  where exists (select 1 from movement_allocations a where a.movement_id = m.id and a.obligation_id = '${periodId}')
  order by m.created_at, m.id`);

const transfersOf = (periodId) => [...transfers.values()].filter((transfer) => transfer.transfer_group === periodId);

const piEvent = (type, intent) => ({
  type,
  data: { object: { id: intent.id, object: "payment_intent", metadata: intent.metadata } },
});

const refreshIntent = (id) => paymentIntents.get(id);

async function chargedClassic() {
  const [b, ana] = await Promise.all([brand(), readyCreator()]);
  await giveCard(b);
  const contract = await drawUp(b, ana);
  const [period] = await periodRows(contract.id);
  await signBoth(b, ana, contract.id);
  return { b, ana, contract, period };
}

test("signing a Classic Contract charges once and transfers the money to the Creator", async () => {
  const b = await brand();
  const ana = await readyCreator();
  await giveCard(b);
  const contract = await drawUp(b, ana);
  assert.equal(contract.charge_failed_at, null);
  const [period] = await periodRows(contract.id);

  const signed = await signBoth(b, ana, contract.id);
  assert.deepEqual([signed.status, signed.charge_failed_at], ["active", null]);
  assert.deepEqual((await periodRows(contract.id)).map(({ status }) => status), ["funded"]);

  const customerId = await customerIdOf(b.id);
  const intents = intentsOfCustomer(customerId);
  assert.equal(intents.length, 1);
  const [intent] = intents;
  assert.deepEqual([intent.status, intent.currency, intent.capture_method, intent.payment_method_types],
    ["succeeded", "mxn", "automatic", ["card"]]);
  assert.equal(intent.fx_quote, null);
  assert.equal(intent.metadata.charge_attempt_id.length, 36);

  const breakdown = await call(b.user, `/api/v1/periods/${period.id}/breakdown`);
  assert.equal(breakdown.status, 200, JSON.stringify(breakdown.body));
  assert.deepEqual([breakdown.body.breakdown.kind, breakdown.body.breakdown.total_cents], ["charge", intent.amount]);

  const movements = await movementRows(period.id);
  const charges = movements.filter(({ kind }) => kind === "charge");
  assert.equal(charges.length, 1);
  assert.deepEqual([charges[0].status, Number(charges[0].amount_cents), charges[0].currency, charges[0].stripe_object_id,
    charges[0].stripe_payment_intent_id],
    ["succeeded", intent.amount, "MXN", intent.latest_charge.id, intent.id]);
  const foundTransfers = transfersOf(period.id);
  assert.equal(foundTransfers.length, 1);
  assert.deepEqual([foundTransfers[0].currency, foundTransfers[0].destination,
    foundTransfers[0].source_transaction], ["mxn", ana.payoutAccount, intent.latest_charge.id]);
  const transferMovements = movements.filter(({ kind }) => kind === "transfer");
  assert.equal(transferMovements.length, 1);
  assert.deepEqual([transferMovements[0].stripe_object_id, transferMovements[0].stripe_account_id,
    Number(transferMovements[0].amount_cents)], [foundTransfers[0].id, ana.payoutAccount, foundTransfers[0].amount]);

  // Signing again, or paying a charged Contract, does nothing new.
  refused(await sign(b.user, contract.id), 409, "contract_not_pending");
  refused(await post(b.user, path(contract.id)), 409, "charge_not_failed");
  assert.equal(intentsOfCustomer(customerId).length, 1);
  assert.equal(transferCreations.filter((form) => form.transfer_group === period.id).length, 1);
  assert.equal((await movementRows(period.id)).length, 2);
});

test("a declined charge fails the Period; the Brand pays it from the route", async () => {
  const [b, ana] = await Promise.all([brand(), readyCreator()]);
  await giveCard(b, { declined: true });
  const contract = await drawUp(b, ana);
  const [period] = await periodRows(contract.id);
  const signed = await signBoth(b, ana, contract.id);
  assert.equal(signed.status, "active");
  assert.ok(signed.charge_failed_at);
  assert.deepEqual((await periodRows(contract.id)).map(({ status }) => status), ["charge_failed"]);
  const customerId = await customerIdOf(b.id);
  const [declined] = intentsOfCustomer(customerId);
  assert.deepEqual([declined.status, declined.last_payment_error.code], ["requires_payment_method", "card_declined"]);
  assert.equal((await movementRows(period.id)).length, 0);
  assert.equal(transfersOf(period.id).length, 0);

  refused(await post(b.user, path(contract.id)), 402, "payment_failed");
  assert.ok((await call(b.user, `/api/v1/contracts/${contract.id}`)).body.charge_failed_at,
    "a Brand attempt does not clear the failure");
  assert.deepEqual((await periodRows(contract.id)).map(({ status }) => status), ["charge_failed"]);

  // The same card works once the bank stops declining it.
  customers.get(customerId).invoice_settings.default_payment_method.declined = false;
  const paid = await post(b.user, path(contract.id));
  assert.deepEqual([paid.status, paid.body], [200, { status: "paid" }]);
  assert.deepEqual((await periodRows(contract.id)).map(({ status }) => status), ["funded"]);
  assert.equal((await call(b.user, `/api/v1/contracts/${contract.id}`)).body.charge_failed_at, null);
  const paidIntents = intentsOfCustomer(customerId);
  assert.equal(paidIntents.filter(({ status }) => status === "succeeded").length, 1);
  const movements = await movementRows(period.id);
  assert.deepEqual(movements.map(({ kind, status }) => [kind, status]), [["charge", "succeeded"], ["transfer", "succeeded"]]);
  refused(await post(b.user, path(contract.id)), 409, "charge_not_failed");
});

test("without a card the Period is marked failed without calling Stripe, and the route says so", async () => {
  const [b, ana] = await Promise.all([brand(), readyCreator()]);
  const contract = await drawUp(b, ana);
  const [period] = await periodRows(contract.id);
  const signed = await signBoth(b, ana, contract.id);
  assert.ok(signed.charge_failed_at);
  assert.deepEqual((await periodRows(contract.id)).map(({ status }) => status), ["charge_failed"]);
  assert.equal(await customerIdOf(b.id), null);
  assert.equal([...paymentIntents.values()].filter(({ customer }) => customer === null).length, 0);
  refused(await post(b.user, path(contract.id)), 409, "payment_method_required");
  assert.equal((await movementRows(period.id)).length, 0);
});

test("saving a new card retries the failed Contracts of the Brand", async () => {
  const [b, ana] = await Promise.all([brand(), readyCreator()]);
  await giveCard(b, { declined: true });
  const contract = await drawUp(b, ana);
  const [period] = await periodRows(contract.id);
  await signBoth(b, ana, contract.id);
  assert.deepEqual((await periodRows(contract.id)).map(({ status }) => status), ["charge_failed"]);

  const customerId = await customerIdOf(b.id);
  await giveCard(b);
  const intents = intentsOfCustomer(customerId);
  assert.equal(intents.filter(({ status }) => status === "succeeded").length, 1);
  assert.deepEqual((await periodRows(contract.id)).map(({ status }) => status), ["funded"]);
  assert.equal((await call(b.user, `/api/v1/contracts/${contract.id}`)).body.charge_failed_at, null);
  assert.equal((await movementRows(period.id)).length, 2);
});

test("authentication_required is failed, then 3D Secure goes through the route and completes", async () => {
  const [b, ana] = await Promise.all([brand(), readyCreator()]);
  await giveCard(b, { authentication: "required" });
  const contract = await drawUp(b, ana);
  const [period] = await periodRows(contract.id);
  await signBoth(b, ana, contract.id);
  assert.deepEqual((await periodRows(contract.id)).map(({ status }) => status), ["charge_failed"]);
  const customerId = await customerIdOf(b.id);
  const [failed] = intentsOfCustomer(customerId);
  assert.deepEqual([failed.status, failed.last_payment_error.code], ["requires_payment_method", "authentication_required"]);

  const started = await post(b.user, path(contract.id));
  assert.equal(started.status, 200, JSON.stringify(started.body));
  assert.equal(started.body.status, "requires_action");
  const waiting = intentsOfCustomer(customerId).find(({ id }) => id !== failed.id);
  assert.equal(waiting.status, "requires_action");
  assert.equal(started.body.url, waiting.next_action.redirect_to_url.url);
  assert.match(waiting.next_action.redirect_to_url.return_url, /\/app\/brand\/contracts$/);

  const again = await post(b.user, path(contract.id));
  assert.deepEqual([again.status, again.body], [200, started.body]);
  assert.equal(intentsOfCustomer(customerId).length, 2);

  completeAuthentication(waiting.id);
  const event = piEvent("payment_intent.succeeded", waiting);
  assert.equal((await notify(platform, event)).status, 200);
  assert.deepEqual((await periodRows(contract.id)).map(({ status }) => status), ["funded"]);
  assert.equal((await call(b.user, `/api/v1/contracts/${contract.id}`)).body.charge_failed_at, null);
  const movements = await movementRows(period.id);
  assert.deepEqual(movements.map(({ kind }) => kind), ["charge", "transfer"]);
  refused(await post(b.user, path(contract.id)), 409, "charge_not_failed");
});

test("another card cancels a waiting 3D Secure charge", async () => {
  const [b, ana] = await Promise.all([brand(), readyCreator()]);
  await giveCard(b, { authentication: "required" });
  const contract = await drawUp(b, ana);
  const [period] = await periodRows(contract.id);
  await signBoth(b, ana, contract.id);
  const started = await post(b.user, path(contract.id));
  assert.equal(started.status, 200, JSON.stringify(started.body));
  const customerId = await customerIdOf(b.id);
  const old = intentsOfCustomer(customerId).find(({ status }) => status === "requires_action");

  // Replacing the default card makes the route cancel the waiting PaymentIntent.
  const replacement = await giveCard(b, {}, { notifyEvent: false });
  const method = replacement.setup_intent.payment_method;
  customers.get(customerId).invoice_settings.default_payment_method = { ...method, authentication: undefined };
  const paid = await post(b.user, path(contract.id));
  assert.deepEqual([paid.status, paid.body], [200, { status: "paid" }]);
  assert.equal(refreshIntent(old.id).status, "canceled");
  assert.deepEqual((await periodRows(contract.id)).map(({ status }) => status), ["funded"]);
  assert.equal(intentsOfCustomer(customerId).filter(({ status }) => status === "succeeded").length, 1);
  assert.equal((await movementRows(period.id)).length, 2);
});

test("a waiting 3D Secure charge is cancelled after an hour and tried again", async () => {
  const [b, ana] = await Promise.all([brand(), readyCreator()]);
  await giveCard(b, { authentication: "required" });
  const contract = await drawUp(b, ana);
  await signBoth(b, ana, contract.id);
  const started = await post(b.user, path(contract.id));
  assert.equal(started.status, 200, JSON.stringify(started.body));
  const customerId = await customerIdOf(b.id);
  const old = intentsOfCustomer(customerId).find(({ status }) => status === "requires_action");
  // A Brand waiting for 3D Secure is left alone for an hour, even though the generic stale mark is a minute.
  await sql(`update period_charge_attempts set created_at = now() - interval '10 minutes'
    where id = '${old.metadata.charge_attempt_id}'`);
  const still = await post(b.user, path(contract.id));
  assert.deepEqual([still.status, still.body], [200, started.body]);
  assert.equal(refreshIntent(old.id).status, "requires_action");

  await sql(`update period_charge_attempts set created_at = now() - interval '2 hours'
    where id = '${old.metadata.charge_attempt_id}'`);
  const restarted = await post(b.user, path(contract.id));
  assert.equal(restarted.status, 200, JSON.stringify(restarted.body));
  assert.equal(restarted.body.status, "requires_action");
  assert.notEqual(restarted.body.url, started.body.url);
  assert.equal(refreshIntent(old.id).status, "canceled");
  const waiting = intentsOfCustomer(customerId).filter(({ status }) => status === "requires_action");
  assert.equal(waiting.length, 1);
  assert.notEqual(waiting[0].id, old.id);
  // Leave no open attempt for the tests that run later with another fake Stripe.
  await sql(`update period_charge_attempts set status = 'canceled'
    where id = '${waiting[0].metadata.charge_attempt_id}'`);
});

test("lost answer when confirming still funds the Period once", async (t) => {
  const [b, ana] = await Promise.all([brand(), readyCreator()]);
  await giveCard(b);
  const customerId = await customerIdOf(b.id);
  const contract = await drawUp(b, ana);
  const [period] = await periodRows(contract.id);
  state.failConfirmForCustomers.add(customerId);
  t.after(() => state.failConfirmForCustomers.delete(customerId));
  const signed = await signBoth(b, ana, contract.id);
  assert.equal(signed.status, "active");
  assert.deepEqual((await periodRows(contract.id)).map(({ status }) => status), ["funded"]);
  const intents = intentsOfCustomer(customerId);
  assert.equal(intents.length, 1);
  assert.equal(intents[0].status, "succeeded");
  assert.deepEqual((await movementRows(period.id)).map(({ kind }) => kind), ["charge", "transfer"]);
});

test("repeated and out-of-order webhooks keep the Period funded once", async () => {
  const { b, contract, period } = await chargedClassic();
  const customerId = await customerIdOf(b.id);
  const [intent] = intentsOfCustomer(customerId);
  const event = piEvent("payment_intent.succeeded", intent);
  const first = await notify(platform, event);
  assert.equal(first.status, 200, JSON.stringify(first.body));
  assert.equal((await notify(platform, event)).status, 200);
  assert.equal((await notify(platform, { ...event, id: `evt_${randomUUID()}` })).status, 200);
  assert.equal((await notify(platform, piEvent("payment_intent.payment_failed", intent))).status, 200);
  assert.equal((await notify(platform, piEvent("payment_intent.canceled", intent))).status, 200);

  // PaymentIntents of other products, and attempts of another database, are ignored.
  assert.equal((await notify(platform, { type: "payment_intent.succeeded",
    data: { object: { id: "pi_other", object: "payment_intent", metadata: {} } } })).status, 200);
  assert.equal((await notify(platform, { type: "payment_intent.succeeded",
    data: { object: { id: "pi_unknown", object: "payment_intent", metadata: { charge_attempt_id: randomUUID() } } } })).status, 200);

  assert.deepEqual((await periodRows(contract.id)).map(({ status }) => status), ["funded"]);
  const movements = await movementRows(period.id);
  assert.deepEqual(movements.map(({ kind, status }) => [kind, status]), [["charge", "succeeded"], ["transfer", "succeeded"]]);
  assert.equal(transfersOf(period.id).length, 1);
});

test("a new card that needs 3D Secure fails while nobody is there to answer it, and does not count", async () => {
  const [b, ana] = await Promise.all([brand(), readyCreator()]);
  await giveCard(b, { declined: true });
  const contract = await drawUp(b, ana);
  await signBoth(b, ana, contract.id);
  await giveCard(b, { authentication: "required" });
  const retried = intentsOfCustomer(await customerIdOf(b.id)).at(-1);
  assert.deepEqual([retried.status, retried.last_payment_error.code], ["requires_payment_method", "authentication_required"]);
  assert.deepEqual(await rows(`select status, failed_charge_count from contracts where id = '${contract.id}'`),
    [{ status: "active", failed_charge_count: 1 }]);
  assert.equal((await post(b.user, path(contract.id))).body.status, "requires_action");
  await sql(`update period_charge_attempts set status = 'canceled' where contract_id = '${contract.id}' and status = 'open'`);
});

test("a new card is charged even if the answer about the old one had not arrived", async () => {
  const [b, ana] = await Promise.all([brand(), readyCreator()]);
  await giveCard(b, { authentication: "required" });
  const contract = await drawUp(b, ana);
  await signBoth(b, ana, contract.id);
  assert.equal((await post(b.user, path(contract.id))).body.status, "requires_action");
  const customerId = await customerIdOf(b.id);
  // The Brand fails 3D Secure and its event is late.
  const waiting = intentsOfCustomer(customerId).find(({ status }) => status === "requires_action");
  Object.assign(waiting, { status: "requires_payment_method", next_action: null,
    last_payment_error: { code: "payment_intent_authentication_failure", message: "failed" } });
  const { setup_intent } = await giveCard(b, {}, { notifyEvent: false });
  customers.get(customerId).invoice_settings.default_payment_method = setup_intent.payment_method;
  assert.deepEqual((await post(b.user, path(contract.id))).body, { status: "paid" });
  assert.equal(intentsOfCustomer(customerId).filter(({ status }) => status === "succeeded").length, 1);
});

test("the pay route checks permissions, the Contract and whether a charge failed", async () => {
  const [b, ana] = await Promise.all([brand(), readyCreator()]);
  await giveCard(b, { declined: true });
  const contract = await drawUp(b, ana);
  await signBoth(b, ana, contract.id);
  const [stranger, manager, signer] = await Promise.all([
    register(), memberOf(b.id, "campaigns.manage"), memberOf(b.id, "contracts.sign"),
  ]);
  refused(await post(null, path(contract.id)), 401, "unauthenticated");
  refused(await post(stranger, path(contract.id)), 404, "contract_not_found");
  refused(await post(ana, path(contract.id)), 404, "contract_not_found");
  refused(await post(manager, path(contract.id)), 403, "permission_required");
  for (const missing of ["x", randomUUID()]) refused(await post(b.user, path(missing)), 404, "contract_not_found");
  const pending = await drawUp(b, ana);
  refused(await post(b.user, path(pending.id)), 409, "charge_not_failed");

  const customerId = await customerIdOf(b.id);
  customers.get(customerId).invoice_settings.default_payment_method.declined = false;
  const paid = await post(signer, path(contract.id));
  assert.deepEqual([paid.status, paid.body], [200, { status: "paid" }]);
  refused(await post(signer, path(contract.id)), 409, "charge_not_failed");
});

test("a USD Contract converts the charge with a five-minute FX quote", async () => {
  const [b, ana] = await Promise.all([brand(), readyCreator()]);
  await sql(`update brands set country = 'US', charge_currency = 'USD' where id = '${b.id}'`);
  await giveCard(b);
  const contract = await drawUp(b, ana);
  assert.equal(contract.charge_currency, "USD");
  const [period] = await periodRows(contract.id);
  const before = fxQuotes.size;
  await signBoth(b, ana, contract.id);
  assert.deepEqual((await periodRows(contract.id)).map(({ status }) => status), ["funded"]);
  assert.equal(fxQuotes.size, before + 1);
  const customerId = await customerIdOf(b.id);
  const [intent] = intentsOfCustomer(customerId);
  assert.equal(intent.currency, "usd");
  assert.ok(intent.fx_quote);
  const quote = fxQuotes.get(intent.fx_quote);
  const from = quote.form["from_currencies[0]"] ?? quote.form["from_currencies[]"];
  assert.deepEqual([quote.to_currency, from, quote.form.lock_duration, quote.form["usage[type]"]],
    ["mxn", "usd", "five_minutes", "payment"]);
  const [charge] = (await movementRows(period.id)).filter(({ kind }) => kind === "charge");
  assert.deepEqual([charge.currency, Number(charge.amount_cents), Number(charge.exchange_rate),
    Number(charge.settlement_amount_cents)], ["USD", intent.amount, state.mxnPerUsd, Math.round(intent.amount * state.mxnPerUsd)]);
  assert.equal(transfersOf(period.id).length, 1);
});
