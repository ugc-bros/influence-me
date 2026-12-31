import assert from "node:assert/strict";
import { randomUUID } from "node:crypto";
import { test } from "node:test";
import { marketSql } from "../fixtures/market.mjs";
import { capture, creations, customers, invoices, notify, platform, renew, sessions, subscriptions } from "../fixtures/stripe.mjs";
import { register, sql } from "../local/helpers.mjs";
import { call, refused } from "./call.mjs";
import { brand, memberOf, post } from "./people.mjs";

// Not read while the file loads: parallel.mjs needs its tests registered at once.
const growth = async () => (await call(null, "/api/v1/plans")).body.plans.find(({ key }) => key === "growth");
const event = (type, id, rest) => ({ type, data: { object: { id, ...rest } } });
const aboutInvoice = (type, { id, parent }) => event(type, id, { object: "invoice", parent });
const arrive = async (sent) => assert.equal((await notify(platform, sent)).status, 200);

/** A brand with what the tests ask about its subscription. */
async function subscriber() {
  const { user, id, ...rest } = await brand();
  const path = `/api/v1/brands/${id}`;
  const self = {
    ...rest, user, id, path,
    /** Saves a card as the owner does, with the event that Stripe sends at the end. */
    card: async (card) => {
      const opened = await post(user, `${path}/payment-method`);
      assert.equal(opened.status, 201, JSON.stringify(opened.body));
      const session = [...sessions.values()].find(({ url }) => url === opened.body.url);
      capture(session.id, card);
      await arrive(event("checkout.session.completed", session.id, { object: "checkout.session" }));
      return session;
    },
    subscribe: async (changes, who = user) => post(who, `${path}/subscription`,
      { plan_id: (await growth()).id, term_months: 1, currency: "MXN", skip_trial: true, ...changes }),
    act: (action, who = user) => post(who, `${path}/subscription/${action}`),
    read: async () => (await call(user, `${path}/subscription`)).body,
    charges: async () => (await call(user, `${path}/subscription-charges`)).body.subscription_charges,
    inStripe: () => [...subscriptions.values()].filter(({ metadata }) => metadata.brand_id === id),
    set: (changes) => sql(`update subscriptions set ${changes} where brand_id = '${id}' and status <> 'ended'`),
  };
  return self;
}
async function subscribed(changes) {
  const self = await subscriber();
  await self.card();
  const { status, body } = await self.subscribe(changes);
  assert.equal(status, 201, JSON.stringify(body));
  return { ...self, body };
}

test("only the owner opens the capture of a card, which stays in Stripe", async () => {
  const cafe = await subscriber();
  const path = `${cafe.path}/payment-method`;
  const [stranger, manager, reader] = await Promise.all([register(), memberOf(cafe.id, "subscription.manage"), memberOf(cafe.id, "campaigns.manage")]);
  refused(await post(null, path), 401, "unauthenticated");
  refused(await post(stranger, path), 404, "brand_not_found");
  refused(await post(manager, path), 403, "permission_required");
  refused(await call(reader, path), 403, "permission_required");
  refused(await call(manager, path), 404, "payment_method_not_found");

  const opened = await Promise.all([1, 2].map(() => post(cafe.user, path)));
  assert.deepEqual(opened.map(({ status }) => status), [201, 201]);
  assert.deepEqual(Object.keys(opened[0].body).sort(), ["expires_at", "url"]);
  assert.equal([...customers.values()].filter(({ metadata }) => metadata.brand_id === cafe.id).length, 1);
  const { form } = [...sessions.values()].find(({ url }) => url === opened[0].body.url);
  assert.deepEqual([form.mode, form["allowed_payment_method_types[0]"], form.currency], ["setup", "card", "mxn"]);
  refused(await call(cafe.user, path), 404, "payment_method_not_found");

  const first = await cafe.card();
  assert.deepEqual((await call(manager, path)).body, { brand: "visa", last4: "4242", exp_month: 12, exp_year: 2030 });
  const second = await cafe.card({ card: { brand: "mastercard", last4: "4444", exp_month: 1, exp_year: 2031 } });
  // The first capture arrives again, late.
  second.created += 1;
  await notify(platform, event("checkout.session.completed", second.id, { object: "checkout.session" }));
  await notify(platform, event("checkout.session.completed", first.id, { object: "checkout.session" }));
  assert.equal((await call(cafe.user, path)).body.last4, "4444");
});

test("the first subscription starts with a free month, once per brand", async () => {
  const cafe = await subscriber();
  refused(await cafe.subscribe({ skip_trial: false }), 409, "payment_method_required");
  refused(await call(cafe.user, `${cafe.path}/subscription`), 404, "subscription_not_found");
  await cafe.card();
  const { status, body } = await cafe.subscribe({ skip_trial: undefined, term_months: 12 });
  assert.equal(status, 201, JSON.stringify(body));
  assert.deepEqual([body.status, body.term_months, body.plan.key, body.cancel_at_period_end, body.payment_failed_at],
    ["trialing", 12, "growth", false, null]);
  const [{ a_month }] = await sql(`select '${body.paid_through}' = business_date(now() + interval '1 month') as a_month`);
  assert.equal(a_month, "t");
  assert.deepEqual(await cafe.charges(), []);

  // It ends without renewing, and the next one has no trial.
  const [first] = cafe.inStripe();
  assert.equal((await cafe.act("cancel")).body.cancel_at_period_end, true);
  first.status = "canceled";
  await arrive(event("customer.subscription.deleted", first.id));
  assert.equal((await cafe.read()).status, "ended");
  const again = await cafe.subscribe({ skip_trial: false });
  assert.equal(again.body.status, "active");
  assert.equal((await cafe.charges()).length, 1);
});

test("subscribing charges the published price and records the money", async () => {
  const cafe = await subscribed({ term_months: 6 });
  assert.equal(cafe.body.status, "active");
  const [charge, ...others] = await cafe.charges();
  assert.deepEqual(others, []);
  assert.deepEqual([charge.amount_cents, charge.tax_cents, charge.currency, charge.covers_to], [429900, 59297, "MXN", cafe.body.paid_through]);
  const rows = await sql(`select m.kind, m.status, m.amount_cents, m.stripe_fee_cents, a.category, a.amount_cents as part
    from movement_allocations a join money_movements m on m.id = a.movement_id where a.obligation_id = '${charge.id}' order by a.category`);
  assert.deepEqual(rows, [
    { kind: "charge", status: "succeeded", amount_cents: "429900", stripe_fee_cents: "1500", category: "platform_revenue", part: "370603" },
    { kind: "charge", status: "succeeded", amount_cents: "429900", stripe_fee_cents: "1500", category: "tax", part: "59297" },
  ]);

  // Outside Mexico it is the price in dollars, without VAT.
  const abroad = await subscriber();
  await sql(`update brands set country = 'US', charge_currency = 'USD' where id = '${abroad.id}'`);
  await abroad.card();
  refused(await abroad.subscribe(), 400, "invalid_currency");
  assert.equal((await abroad.subscribe({ currency: "USD" })).status, 201);
  const [dollars] = await abroad.charges();
  assert.deepEqual([dollars.amount_cents, dollars.tax_cents, dollars.currency], [4900, 0, "USD"]);
});

test("simultaneous calls charge once", async () => {
  const cafe = await subscriber();
  await cafe.card();
  const answers = await Promise.all([1, 2, 3].map(() => cafe.subscribe()));
  assert.ok(answers.some(({ status }) => status === 201), JSON.stringify(answers.map(({ body }) => body)));
  for (const { status, body } of answers) if (status !== 201) assert.match(body.error.code, /^subscription_(exists|in_progress)$/);
  assert.equal(cafe.inStripe().length, 1);
  assert.equal((await cafe.charges()).length, 1);
  refused(await cafe.subscribe(), 409, "subscription_exists");

  assert.equal((await cafe.act("pause")).status, 200);
  await Promise.all([1, 2, 3].map(() => cafe.act("resume")));
  assert.deepEqual(cafe.inStripe().map(({ status }) => status), ["canceled", "active"]);
  assert.equal((await cafe.charges()).length, 2);
});

test("a call that never heard back from Stripe is finished by the next one", async () => {
  const cafe = await subscribed();
  const [made] = cafe.inStripe();
  const other = await subscriber();
  await other.card();
  // What Stripe created for a call that stopped before saving it.
  const lost = { ...made, id: `sub_${randomUUID()}`, customer: (await sql(`select stripe_customer_id as id from brands where id = '${other.id}'`))[0].id };
  const attempt = randomUUID(), row = randomUUID();
  lost.metadata = { brand_id: other.id, subscription_id: row, attempt_id: attempt };
  lost.latest_invoice = `in_${randomUUID()}`;
  invoices.set(lost.latest_invoice, { ...invoices.get(made.latest_invoice), id: lost.latest_invoice, intent: undefined, amount_paid: 0 });
  subscriptions.set(lost.id, lost);
  await sql(`insert into subscription_attempts (brand_id, id, subscription_id, plan_version_id, term_months, currency, amount_cents, created_at)
    values ('${other.id}', '${attempt}', '${row}', '${(await growth()).version.id}', 1, 'MXN', 79900, now() - interval '2 days')`);
  const before = creations.length;
  const { status, body } = await other.subscribe();
  assert.deepEqual([status, body.id], [201, row], JSON.stringify(body));
  assert.equal(creations.slice(before).filter((form) => form["metadata[brand_id]"] === other.id).length, 0);
});

test("a refused card subscribes nobody, and another card works at once", async () => {
  const cafe = await subscriber();
  await cafe.card({ declined: true });
  refused(await cafe.subscribe(), 402, "payment_failed");
  refused(await call(cafe.user, `${cafe.path}/subscription`), 404, "subscription_not_found");
  await cafe.card();
  assert.equal((await cafe.subscribe()).status, 201);
  assert.equal((await cafe.charges()).length, 1);
});

test("who can subscribe, and with what", async () => {
  const cafe = await subscriber();
  await cafe.card();
  const [stranger, reader, manager] = await Promise.all([register(), memberOf(cafe.id, "campaigns.manage"), memberOf(cafe.id, "subscription.manage")]);
  refused(await cafe.subscribe({}, null), 401, "unauthenticated");
  refused(await cafe.subscribe({}, stranger), 404, "brand_not_found");
  refused(await cafe.subscribe({}, reader), 403, "permission_required");
  for (const action of ["pause", "resume", "cancel"]) {
    refused(await cafe.act(action, reader), 403, "permission_required");
    refused(await cafe.act(action), 404, "subscription_not_found");
  }
  for (const [changes, code] of [
    [{ plan_id: "growth" }, "invalid_plan_id"], [{ plan_id: randomUUID() }, "invalid_plan_id"], [{ term_months: 3 }, "invalid_term_months"],
    [{ currency: "USD" }, "invalid_currency"], [{ term_months: "1" }, "invalid_body"],
  ]) refused(await cafe.subscribe(changes), 400, code);
  await sql(`update brands set status = 'suspended' where id = '${cafe.id}'`);
  refused(await cafe.subscribe(), 409, "brand_not_active");
  await sql(`update brands set status = 'active' where id = '${cafe.id}'`);
  assert.equal(cafe.inStripe().length, 0);

  assert.equal((await cafe.subscribe({}, manager)).status, 201);
  // Any member reads it; nobody else does.
  assert.equal((await call(reader, `${cafe.path}/subscription`)).status, 200);
  assert.equal((await call(reader, `${cafe.path}/subscription-charges`)).body.subscription_charges.length, 1);
  refused(await call(stranger, `${cafe.path}/subscription`), 404, "brand_not_found");
  refused(await call(stranger, `${cafe.path}/subscription-charges`), 404, "brand_not_found");
});

test("only a monthly subscription without active contracts is paused, and resuming charges a new month", async () => {
  const yearly = await subscribed({ term_months: 12 });
  refused(await yearly.act("pause"), 409, "subscription_not_monthly");

  const cafe = await subscribed();
  refused(await cafe.act("resume"), 409, "subscription_not_paused");
  await cafe.set("status = 'trialing'");
  refused(await cafe.act("pause"), 409, "subscription_not_active");
  await cafe.set("status = 'active'");
  // The brand of a market has a monthly subscription and an active contract.
  const [owner, member, creator, admin] = await Promise.all([1, 2, 3, 4].map(() => register()));
  await sql(marketSql({ tag: randomUUID().replaceAll("-", ""), owner: owner.id, member: member.id, creator: creator.id, admin: admin.id }));
  const { body: { brands: [busy] } } = await call(owner, "/api/v1/me/brands");
  refused(await post(owner, `/api/v1/brands/${busy.id}/subscription/pause`), 409, "active_contracts");

  const paused = await cafe.act("pause");
  assert.deepEqual([paused.status, paused.body.status], [200, "paused"]);
  const [old] = cafe.inStripe();
  assert.equal(old.status, "canceled");
  await arrive(event("customer.subscription.deleted", old.id));
  assert.equal((await cafe.read()).status, "paused", "the end in Stripe does not end a pause");
  refused(await post(cafe.user, `/api/v1/campaigns/${await cafe.draft()}/publish`), 409, "subscription_not_current");

  const resumed = await cafe.act("resume");
  assert.deepEqual([resumed.status, resumed.body.status, resumed.body.id], [200, "active", cafe.body.id]);
  assert.equal((await cafe.charges()).length, 2);
  await arrive(event("customer.subscription.deleted", old.id));
  assert.equal((await cafe.read()).status, "active", "the old one no longer counts");

  await cafe.act("pause");
  assert.equal((await cafe.act("cancel")).body.status, "ended");
});

test("a pause that did not reach Stripe is finished before the renewal", async () => {
  const cafe = await subscribed();
  await cafe.set("status = 'paused'");
  const [live] = cafe.inStripe();
  await arrive(event("customer.subscription.updated", live.id));
  assert.equal(live.status, "canceled");
  assert.equal((await cafe.read()).status, "paused");
});

test("a renewal moves the term once, whatever the order of its events", async () => {
  const cafe = await subscribed();
  const [live] = cafe.inStripe();
  const first = live.latest_invoice, second = renew(live.id), third = renew(live.id);
  const paid = aboutInvoice("invoice.paid", second);
  await arrive({ ...aboutInvoice("invoice.paid", third), id: `evt_${randomUUID()}` });
  const { paid_through } = await cafe.read();
  assert.ok(paid_through > cafe.body.paid_through);
  // The older one, twice as two events, and both at the same time.
  await Promise.all([arrive(paid), arrive(paid)]);
  await arrive(aboutInvoice("invoice.paid", invoices.get(first)));
  await arrive(event("customer.subscription.updated", live.id));
  assert.equal((await cafe.read()).paid_through, paid_through);
  const charges = await cafe.charges();
  assert.equal(charges.length, 3);
  assert.equal(new Set(charges.map(({ covers_from }) => covers_from)).size, 3);
});

test("a failed renewal is past due after 24 hours, and a new card fixes it", async () => {
  const cafe = await subscribed();
  const [live] = cafe.inStripe();
  const { paid_through } = await cafe.read();
  customers.get(live.customer).invoice_settings.default_payment_method.declined = true;
  const failed = renew(live.id);
  await arrive(aboutInvoice("invoice.payment_failed", failed));
  const failing = await cafe.read();
  assert.deepEqual([failing.status, failing.paid_through], ["active", paid_through]);
  assert.ok(failing.payment_failed_at);
  refused(await cafe.act("pause"), 409, "subscription_not_active");

  await cafe.set("payment_failed_at = now() - interval '25 hours'");
  // Nothing read it first: publishing notices by itself.
  refused(await post(cafe.user, `/api/v1/campaigns/${await cafe.draft()}/publish`), 409, "subscription_not_current");
  await arrive(aboutInvoice("invoice.payment_failed", failed));
  assert.equal((await cafe.read()).status, "past_due", "another failure does not start the 24 hours again");

  await cafe.card();
  const fixed = await cafe.read();
  assert.deepEqual([fixed.status, fixed.payment_failed_at], ["active", null]);
  assert.ok(fixed.paid_through > paid_through);
  assert.equal((await cafe.charges()).length, 2);
  await arrive(aboutInvoice("invoice.payment_failed", failed));
  assert.equal((await cafe.read()).status, "active", "a late failure does not undo the payment");
});

test("cancelling keeps what is paid, or ends an unpaid subscription at once", async () => {
  const cafe = await subscribed();
  const cancelled = await cafe.act("cancel");
  assert.deepEqual([cancelled.status, cancelled.body.status, cancelled.body.cancel_at_period_end], [200, "active", true]);
  assert.equal(cafe.inStripe()[0].status, "active");

  const unpaid = await subscribed();
  const [live] = unpaid.inStripe();
  customers.get(live.customer).invoice_settings.default_payment_method.declined = true;
  await arrive(aboutInvoice("invoice.payment_failed", renew(live.id)));
  assert.equal((await unpaid.act("cancel")).body.status, "ended");
  assert.equal(live.status, "canceled");
  live.status = "active";
  await arrive(event("customer.subscription.updated", live.id));
  assert.equal((await unpaid.read()).status, "ended", "what ended does not come back");
});

test("the subscriptions of other products are ignored", async () => {
  const id = `sub_${randomUUID()}`;
  subscriptions.set(id, { id, object: "subscription", status: "active", metadata: {}, latest_invoice: null });
  await arrive(event("customer.subscription.updated", id));
  await arrive({ type: "invoice.paid", data: { object: { id: "in_x", object: "invoice", parent: null } } });
});
