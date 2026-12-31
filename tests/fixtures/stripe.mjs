import { randomUUID } from "node:crypto";
import { createServer } from "node:http";
import { setTimeout as delay } from "node:timers/promises";
import Stripe from "stripe";
import { origin } from "../api/call.mjs";

// Stands in for Stripe, at the address that scripts/local-video.sh gives the app. Shared by the
// files that need it, because tests/api/parallel.mjs runs them all in one process.

export const platform = "/api/v1/webhooks/stripe";
export const connect = "/api/v1/webhooks/stripe/connect";
export const secrets = { [platform]: "whsec_onset_local", [connect]: "whsec_onset_local_connect" };

export const state = {
  accountsDown: false,
  mxnPerUsd: 17.5,
  failCreateForCustomers: new Set(),
  failConfirmForCustomers: new Set(),
  failTransfersForGroups: new Set(),
};
export const accounts = new Map();
export const links = [];
export const customers = new Map();
export const sessions = new Map();
export const subscriptions = new Map();
export const invoices = new Map();
/** Requests to create a subscription that reached Stripe, replays included. */
export const creations = [];
export const paymentIntents = new Map();
export const fxQuotes = new Map();
export const transfers = new Map();
export const transferCreations = [];
const intents = paymentIntents;
const products = new Set();
const byKey = new Map();

const id = (prefix) => `${prefix}_${randomUUID().replaceAll("-", "")}`;
export const now = () => Math.floor(Date.now() / 1000);
/** Months are added as Stripe does: the same day, or the last one of a shorter month. */
export function addMonths(seconds, months) {
  const date = new Date(seconds * 1000), day = date.getUTCDate();
  date.setUTCDate(1);
  date.setUTCMonth(date.getUTCMonth() + months);
  date.setUTCDate(Math.min(day, new Date(Date.UTC(date.getUTCFullYear(), date.getUTCMonth() + 1, 0)).getUTCDate()));
  return date.getTime() / 1000;
}
class Refusal extends Error {
  constructor(status, error) {
    super(error.message);
    Object.assign(this, { status, body: { error } });
  }
}
const missing = () => new Refusal(404, { type: "invalid_request_error", code: "resource_missing", message: "missing" });
const cardOf = (customer) => customers.get(customer).invoice_settings.default_payment_method;

/** Pays a PaymentIntent as Stripe would, with its charge, balance transaction and MXN conversion. */
function succeedIntent(pi) {
  const rate = pi.currency === "usd" ? state.mxnPerUsd : null;
  const settlement = rate ? Math.round(pi.amount * rate) : pi.amount;
  const fee = Math.round(settlement * 0.04);
  const charge = {
    id: id("ch"), object: "charge", amount: pi.amount, currency: pi.currency, created: now(), status: "succeeded",
    payment_intent: pi.id,
    balance_transaction: {
      id: id("txn"), object: "balance_transaction", amount: settlement,
      currency: rate ? "mxn" : pi.currency, fee, exchange_rate: rate,
    },
  };
  Object.assign(pi, { status: "succeeded", latest_charge: charge, next_action: null, last_payment_error: null });
  return pi;
}

/** What Stripe does after the customer finishes 3D Secure. */
export function completeAuthentication(piId) {
  const pi = paymentIntents.get(piId);
  if (!pi || pi.status !== "requires_action") throw new Error(`PaymentIntent ${piId} is not waiting for authentication.`);
  return succeedIntent(pi);
}

function invoice(subscription, start, end, amount) {
  const made = {
    id: id("in"), object: "invoice", status: "open", amount_paid: 0, amount_due: amount, currency: subscription.currency,
    lines: { object: "list", data: [{ period: { start, end } }] },
    parent: { type: "subscription_details", subscription_details: { subscription: subscription.id, metadata: subscription.metadata } },
  };
  invoices.set(made.id, made);
  subscription.latest_invoice = made.id;
  return made;
}

/** Pays an open invoice with the card of the customer, or refuses. */
function pay(made, customer) {
  if (made.status === "paid") throw new Refusal(400, { type: "invalid_request_error", code: "invoice_already_paid", message: "paid" });
  if (made.amount_due && cardOf(customer).declined) {
    throw new Refusal(402, { type: "card_error", code: "card_declined", message: "declined" });
  }
  if (made.amount_due) {
    const intent = { id: id("pi"), object: "payment_intent", latest_charge: {
      id: id("ch"), object: "charge", created: now(), balance_transaction: { id: id("txn"), fee: 1500, amount: made.amount_due, exchange_rate: null },
    } };
    intents.set(intent.id, intent);
    made.intent = intent.id;
  }
  Object.assign(made, { status: "paid", amount_paid: made.amount_due });
}

async function createSubscription(form) {
  // As long as a bank takes, so that two calls overlap.
  await delay(150);
  const start = now(), trial = Number(form.trial_end) || null;
  const months = Number(form["items[0][price_data][recurring][interval_count]"]);
  if (!products.has(form["items[0][price_data][product]"])) throw missing();
  const made = {
    id: id("sub"), object: "subscription", customer: form.customer, status: trial ? "trialing" : "active", created: start,
    cancel_at_period_end: false, currency: form["items[0][price_data][currency]"], latest_invoice: null,
    metadata: Object.fromEntries(["brand_id", "subscription_id", "attempt_id"].map((key) => [key, form[`metadata[${key}]`]])),
    amount: Number(form["items[0][price_data][unit_amount]"]), months, ends: trial ?? addMonths(start, months), form,
  };
  pay(invoice(made, start, made.ends, trial ? 0 : made.amount), made.customer);
  subscriptions.set(made.id, made);
  return made;
}

/** What Stripe does when a term ends: opens the next invoice and tries the card. */
export function renew(stripeId) {
  const found = subscriptions.get(stripeId), start = found.ends;
  found.ends = addMonths(start, found.months);
  const made = invoice(found, start, found.ends, found.amount);
  try {
    pay(made, found.customer);
    found.status = "active";
  } catch {
    found.status = "past_due";
  }
  return made;
}

/** Fills the card form of a session. */
export function capture(sessionId, card = {}) {
  sessions.get(sessionId).setup_intent = {
    id: id("seti"), object: "setup_intent",
    payment_method: { id: id("pm"), object: "payment_method", declined: false, card: { brand: "visa", last4: "4242", exp_month: 12, exp_year: 2030 }, ...card },
  };
}

const expanded = (found) => found && { ...found, latest_invoice: invoices.get(found.latest_invoice) };
const plain = (session) => ({ ...session, setup_intent: session.setup_intent && { ...session.setup_intent, payment_method: session.setup_intent.payment_method.id } });
const methods = new Map();

async function answerTo(method, path, form, query) {
  const [, resource, key, action] = path.split("/").slice(1);
  switch (`${method} ${resource}`) {
    case "POST accounts": {
      const made = {
        id: `acct_${randomUUID()}`, object: "account", details_submitted: false, payouts_enabled: false, capabilities: { transfers: "inactive" },
        requirements: { currently_due: ["external_account"], past_due: [], disabled_reason: "requirements.past_due", current_deadline: null },
        form,
      };
      accounts.set(made.id, made);
      return made;
    }
    case "GET accounts": return accounts.get(key);
    case "POST account_links":
      links.push(form);
      return { object: "account_link", url: `https://connect.stripe.test/${links.length}`, expires_at: 1800000000 };
    case "POST customers": {
      if (!key) {
        const made = { id: id("cus"), object: "customer", name: form.name, metadata: { brand_id: form["metadata[brand_id]"] }, invoice_settings: { default_payment_method: null } };
        customers.set(made.id, made);
        return made;
      }
      const found = customers.get(key);
      found.invoice_settings.default_payment_method = methods.get(form["invoice_settings[default_payment_method]"]);
      found.metadata.card_captured_at = form["metadata[card_captured_at]"];
      return found;
    }
    case "GET customers": return customers.get(key);
    case "POST checkout": {
      const made = { id: id("cs"), object: "checkout.session", mode: form.mode, customer: form.customer, created: now(), setup_intent: null,
        metadata: { brand_id: form["metadata[brand_id]"] }, url: `https://checkout.stripe.test/${sessions.size + 1}`, expires_at: now() + 86400, form };
      sessions.set(made.id, made);
      return made;
    }
    case "GET checkout": {
      const found = sessions.get(action);
      if (found?.setup_intent) methods.set(found.setup_intent.payment_method.id, found.setup_intent.payment_method);
      return found && plain(found);
    }
    case "POST products":
      if (products.has(form.id)) throw new Refusal(400, { type: "invalid_request_error", code: "resource_already_exists", message: "exists" });
      products.add(form.id);
      return { id: form.id, object: "product" };
    case "POST subscriptions": {
      if (!key) return createSubscription(form);
      const found = subscriptions.get(key);
      found.cancel_at_period_end = form.cancel_at_period_end === "true";
      return found;
    }
    case "GET subscriptions":
      return key ? (query.has("expand[0]") ? expanded(subscriptions.get(key)) : subscriptions.get(key))
        : { object: "list", has_more: false, data: [...subscriptions.values()].filter(({ customer }) => customer === query.get("customer")) };
    case "DELETE subscriptions": return Object.assign(subscriptions.get(key), { status: "canceled" });
    case "GET invoices": return invoices.get(key);
    case "POST invoices": {
      const found = invoices.get(key), owner = subscriptions.get(found.parent.subscription_details.subscription);
      pay(found, owner.customer);
      owner.status = "active";
      return found;
    }
    case "GET invoice_payments":
      return { object: "list", has_more: false, data: [{ payment: { type: "payment_intent", payment_intent: invoices.get(query.get("invoice")).intent } }] };
    case "GET payment_intents": return intents.get(key);
    case "POST payment_intents": {
      if (key === undefined) {
        const type = form["allowed_payment_method_types[0]"] ?? form["payment_method_types[0]"] ?? "card";
        const made = {
          id: id("pi"), object: "payment_intent", amount: Number(form.amount), currency: form.currency,
          customer: form.customer, status: "requires_payment_method", capture_method: form.capture_method ?? "automatic",
          payment_method_types: [type], allowed_payment_method_types: [type], payment_method: null,
          metadata: { charge_attempt_id: form["metadata[charge_attempt_id]"] ?? null },
          fx_quote: form.fx_quote ?? null, next_action: null, last_payment_error: null, latest_charge: null, created: now(),
        };
        intents.set(made.id, made);
        return made;
      }
      const found = intents.get(key);
      if (!found) throw missing();
      if (action === "confirm") {
        if (found.status === "succeeded" || found.status === "canceled" || found.status === "processing") {
          throw new Refusal(400, { type: "invalid_request_error", code: "payment_intent_unexpected_state", message: "unexpected state" });
        }
        const customer = customers.get(found.customer);
        const chosen = (customer?.invoice_settings.default_payment_method?.id === form.payment_method
          ? customer.invoice_settings.default_payment_method : methods.get(form.payment_method))
          ?? customer?.invoice_settings.default_payment_method;
        if (!chosen) throw new Refusal(400, { type: "invalid_request_error", code: "resource_missing", message: "payment method" });
        found.payment_method = chosen.id;
        if (chosen.declined) {
          found.status = "requires_payment_method";
          found.last_payment_error = { code: chosen.decline_code ?? "card_declined", message: "Your card was declined." };
          throw new Refusal(402, { type: "card_error", code: found.last_payment_error.code, message: found.last_payment_error.message });
        }
        if (chosen.authentication === "required") {
          if (form.off_session === "true") {
            found.status = "requires_payment_method";
            found.last_payment_error = { code: "authentication_required", message: "The card needs authentication." };
            throw new Refusal(402, { type: "card_error", code: "authentication_required", message: found.last_payment_error.message });
          }
          found.status = "requires_action";
          found.last_payment_error = null;
          found.next_action = {
            type: "redirect_to_url",
            redirect_to_url: { url: `https://hooks.stripe.test/3ds/${found.id}`, return_url: form.return_url ?? null },
          };
          return found;
        }
        return succeedIntent(found);
      }
      if (action === "cancel") {
        if (found.status === "succeeded" || found.status === "canceled" || found.status === "processing") {
          throw new Refusal(400, { type: "invalid_request_error", code: "payment_intent_unexpected_state", message: "unexpected state" });
        }
        Object.assign(found, { status: "canceled", next_action: null, canceled_at: now(), cancellation_reason: form.cancellation_reason ?? null });
        return found;
      }
      throw new Refusal(400, { type: "invalid_request_error", code: "invalid_request", message: "unknown action" });
    }
    case "POST fx_quotes": {
      const from = form["from_currencies[0]"] ?? form["from_currencies[]"]
        ?? Object.entries(form).find(([name]) => name.startsWith("from_currencies"))?.[1];
      if (form.to_currency !== "mxn" || from !== "usd" || form.lock_duration !== "five_minutes"
        || form["usage[type]"] !== "payment") {
        throw new Refusal(400, { type: "invalid_request_error", code: "invalid_request", message: "fx quote parameters" });
      }
      const made = {
        id: id("fxq"), object: "fx_quote", created: now(), livemode: false, lock_duration: "five_minutes",
        lock_expires_at: now() + 300, lock_status: "active", to_currency: "mxn",
        rates: { usd: { exchange_rate: state.mxnPerUsd, rate_details: { base_rate: state.mxnPerUsd } } }, form,
      };
      fxQuotes.set(made.id, made);
      return made;
    }
    case "GET transfers": {
      const data = [...transfers.values()].filter((transfer) =>
        !query.get("transfer_group") || transfer.transfer_group === query.get("transfer_group"));
      return { object: "list", has_more: false, data };
    }
    case "POST transfers": {
      if (form.currency !== "mxn") throw new Refusal(400, { type: "invalid_request_error", code: "invalid_request", message: "transfers are in MXN" });
      const made = {
        id: id("tr"), object: "transfer", amount: Number(form.amount), currency: form.currency,
        destination: form.destination, source_transaction: form.source_transaction ?? null,
        transfer_group: form.transfer_group ?? null, created: now(), metadata: {},
      };
      transfers.set(made.id, made);
      transferCreations.push(form);
      return made;
    }
  }
}

const fake = createServer(async (request, response) => {
  let body = "";
  for await (const part of request) body += part;
  const { pathname, searchParams } = new URL(request.url, "http://stripe.test");
  const form = Object.fromEntries(new URLSearchParams(body));
  const key = request.headers["idempotency-key"];
  if (request.method === "POST" && pathname === "/v1/subscriptions") creations.push(form);
  const [, resource, objectId, action] = pathname.split("/").slice(1);
  let result;
  // Not a 500, which the client would try again.
  if (state.accountsDown && pathname.startsWith("/v1/accounts")) {
    result = { status: 400, value: { error: { type: "invalid_request_error", message: "down" } } };
  } else if (request.method === "POST" && pathname === "/v1/transfers"
    && state.failTransfersForGroups.has(form.transfer_group)) {
    result = { status: 500, value: { error: { type: "api_error", message: "down" } } };
  } else {
    // As Stripe does, a key answers what it answered the first time, even a refusal.
    const run = () => answerTo(request.method, pathname, form, searchParams)
      .then((value) => (value ? { status: 200, value } : { status: 404, value: missing().body }),
        (error) => ({ status: error.status ?? 500, value: error.body ?? { error: { type: "api_error", message: error.stack } } }));
    const saved = request.method === "POST" && key ? byKey.get(key) ?? byKey.set(key, run()).get(key) : run();
    result = await saved;
    // The request reached Stripe and did what it says, but the answer never came back.
    const lostCreate = request.method === "POST" && resource === "payment_intents" && !objectId
      && state.failCreateForCustomers.has(form.customer);
    const lostConfirm = request.method === "POST" && resource === "payment_intents" && action === "confirm"
      && state.failConfirmForCustomers.has(paymentIntents.get(objectId)?.customer);
    if (lostCreate || lostConfirm) result = { status: 500, value: { error: { type: "api_error", message: "down" } } };
  }
  response.writeHead(result.status, { "Content-Type": "application/json" });
  response.end(JSON.stringify(result.value));
});
fake.listen(12112, "127.0.0.1");
// It does not keep the process alive once the tests end.
fake.unref();

/** Sends an event as Stripe does: signed, over the exact text. */
export async function notify(to, event, { secret = secrets[to], timestamp } = {}) {
  const payload = JSON.stringify({ id: `evt_${randomUUID()}`, object: "event", livemode: false, ...event });
  const signature = Stripe.webhooks.generateTestHeaderString({ payload, secret, timestamp });
  const response = await fetch(origin + to, { method: "POST", body: payload, headers: { "Stripe-Signature": signature } });
  return { status: response.status, body: await response.json() };
}
