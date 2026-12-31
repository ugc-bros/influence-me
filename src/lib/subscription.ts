import Stripe from "stripe";
import { ApiError, callServer, queryData, type requireSession, serverData, serverDatabase } from "@/lib/api";
import { noCard, readCard, saveCard } from "@/lib/payment-method";
import { handlePaymentIntentEvent, retryFailedCharges } from "@/lib/period-charge";
import { settleMovement, stripe } from "@/lib/stripe";

type Database = Awaited<ReturnType<typeof requireSession>>["db"];

const fields = "id,plan_version_id,term_months,currency,status,current_term_starts_on,paid_through,"
  + "cancel_at_period_end,payment_failed_at,created_at,updated_at,plan_versions(plans(id,key,name))";
const chargeFields = "id,amount_cents,tax_cents,currency,covers_from,covers_to,created_at";

/** Nothing runs on a schedule, so call this before using the status of a subscription. */
export const markOverdue = () => callServer("mark_overdue_subscriptions");

/** The subscription that has not ended or, without one, the last one. */
export async function readSubscription(db: Database, brandId: string) {
  await markOverdue();
  const rows = queryData(await db.from("subscriptions").select(fields).eq("brand_id", brandId)
    .order("created_at", { ascending: false })) as unknown as
    ({ status: string; plan_versions: { plans: { id: string; key: string; name: string } } } & Record<string, unknown>)[];
  const found = rows.find(({ status }) => status !== "ended") ?? rows[0];
  if (!found) throw notFound();
  const { plan_versions, ...subscription } = found;
  return { ...subscription, plan: plan_versions.plans };
}

/** The charges of every subscription of the brand, the newest first. */
export async function listCharges(db: Database, brandId: string) {
  return queryData(await db.from("subscription_charges").select(`${chargeFields},subscriptions!inner()`)
    .eq("subscriptions.brand_id", brandId).order("created_at", { ascending: false }).order("id"));
}

const notFound = () => new ApiError(404, "subscription_not_found", "La Marca no tiene una Suscripción.");
const inProgress = () =>
  new ApiError(409, "subscription_in_progress", "Ya se está contratando otro Plan. Intenta de nuevo en un minuto.");

const refusals: Record<string, [status: number, code: string, message: string]> = {
  brand_not_active: [409, "brand_not_active", "La Marca está suspendida o cerrada."],
  exists: [409, "subscription_exists", "La Marca ya tiene una Suscripción."],
  no_price: [400, "invalid_plan_id", "Ese Plan no se puede contratar."],
  not_paused: [409, "subscription_not_paused", "Solo se reanuda una Suscripción en pausa."],
  not_active: [409, "subscription_not_active", "Solo se pausa una Suscripción activa y al corriente."],
  not_monthly: [409, "subscription_not_monthly", "Solo se pausa una Suscripción mensual."],
  active_contracts: [409, "active_contracts", "No se puede pausar con Contratos activos."],
};

function refuse(outcome: string): never {
  throw outcome === "not_found" ? notFound() : new ApiError(...refusals[outcome]);
}

type Attempt = {
  id: string; brand_id: string; subscription_id: string; term_months: number; currency: string; amount_cents: number;
  trial_ends_at: string | null; stale: boolean; plan_key: string; plan_name: string;
};
type Choice = { plan_id: string; term_months: number; skip_trial: boolean };

const closeAttempt = async (id: string) =>
  serverData(await serverDatabase().from("subscription_attempts").delete().eq("id", id));

/**
 * Subscribes the brand to a plan, or resumes its paused subscription when nothing is chosen. Each
 * attempt has its own idempotency key, so calling twice at once, or again after a failure, charges once.
 */
export async function subscribe(brandId: string, choice?: Choice) {
  const open = async () => (await callServer<{ outcome: string; attempt: Attempt }>("open_subscription_attempt", {
    subscribing_id: brandId, chosen_plan_id: choice?.plan_id ?? null, chosen_months: choice?.term_months ?? null,
    skip_trial: choice?.skip_trial ?? true,
  }))[0];
  const { stripe_customer_id: customer } = serverData(await serverDatabase().from("brands")
    .select("stripe_customer_id").eq("id", brandId).single())!;
  // Checked before there is an attempt, so that closing one never affects another call.
  if (!customer || !await readCard(brandId)) throw noCard(409);

  let { outcome, attempt } = await open();
  if (attempt?.stale) {
    // Left by a call that never heard back. Its key may have expired, so ask Stripe what it did.
    const made = (await stripe().subscriptions.list({ customer, status: "all", limit: 100 })).data
      .find(({ metadata }) => metadata.attempt_id === attempt.id);
    if (made) await syncSubscription(made.id);
    else await closeAttempt(attempt.id);
    if (made && outcome === "open") return;
    ({ outcome, attempt } = await open());
  }
  if (outcome === "in_progress") throw inProgress();
  if (outcome !== "open") refuse(outcome);

  const product = `onset_${attempt.plan_key}`;
  await stripe().products.create({ id: product, name: `Onset ${attempt.plan_name}` }).catch((error) => {
    if (error.code !== "resource_already_exists") throw error;
  });
  let created: Stripe.Subscription;
  try {
    // shortcut: a bank that asks for 3D Secure here refuses the charge; use Checkout for it if that happens often.
    created = await stripe().subscriptions.create({
      customer, off_session: true, payment_behavior: "error_if_incomplete",
      items: [{
        price_data: {
          currency: attempt.currency.toLowerCase(), product, unit_amount: attempt.amount_cents,
          recurring: { interval: "month", interval_count: attempt.term_months },
        },
      }],
      ...(attempt.trial_ends_at && { trial_end: Math.floor(Date.parse(attempt.trial_ends_at) / 1000) }),
      metadata: { brand_id: brandId, subscription_id: attempt.subscription_id, attempt_id: attempt.id },
    }, { idempotencyKey: `subscription-${attempt.id}` });
  } catch (error) {
    // The other call with this key is still waiting for the bank.
    if (error instanceof Stripe.errors.StripeError && error.statusCode === 409) throw inProgress();
    // Stripe answered that it created nothing. After any other failure the attempt stays, for the next call.
    if (error instanceof Stripe.errors.StripeCardError || error instanceof Stripe.errors.StripeInvalidRequestError) {
      await closeAttempt(attempt.id);
    }
    if (!(error instanceof Stripe.errors.StripeCardError)) throw error;
    throw new ApiError(402, "payment_failed", "El banco rechazó el cobro. Prueba con otra tarjeta.");
  }
  await syncSubscription(created.id);
}

/** Copies a subscription as Stripe has it now, with its last paid invoice. The order of the events does not matter. */
export async function syncSubscription(stripeId: string) {
  const readAt = new Date();
  const found = await stripe().subscriptions.retrieve(stripeId, { expand: ["latest_invoice"] });
  // Another product of the same Stripe account.
  if (!found.metadata.subscription_id) return;
  const invoice = found.latest_invoice as Stripe.Invoice | null;
  const period = invoice?.status === "paid" ? invoice.lines.data[0]?.period : undefined;
  const [{ outcome }] = await callServer<{ outcome: string }>("save_subscription", {
    stripe_id: found.id, seen_attempt_id: found.metadata.attempt_id, read_at: readAt.toISOString(),
    stripe_status: found.status, ending: found.cancel_at_period_end,
    paid_from: period ? instant(period.start) : null, paid_to: period ? instant(period.end) : null,
  });
  const live = found.status !== "canceled" && found.status !== "incomplete_expired";
  // A pause that could not reach Stripe ends here, before the renewal is charged.
  if (outcome === "paused" && live) await stripe().subscriptions.cancel(found.id);
  // Not cancelled: a test account can be shared by several databases.
  if (outcome === "unknown" && live) console.error("A Stripe subscription has no row here", found.id);
  if (invoice) await recordCharge(invoice, found.metadata.subscription_id);
}

const instant = (seconds: number) => new Date(seconds * 1000).toISOString();

/** Records a paid invoice once, with the money that moved. */
async function recordCharge(invoice: Stripe.Invoice, subscriptionId: string) {
  if (invoice.status !== "paid" || !invoice.amount_paid) return;
  const saved = serverData(await serverDatabase().from("subscription_charges").select("id")
    .eq("stripe_invoice_id", invoice.id).maybeSingle());
  const known = serverData(await serverDatabase().from("subscriptions").select("id").eq("id", subscriptionId).maybeSingle());
  if (saved || !known) return;
  const [payment] = (await stripe().invoicePayments.list({ invoice: invoice.id, status: "paid" })).data;
  const intentId = payment?.payment.payment_intent as string | undefined;
  const intent = intentId && await stripe().paymentIntents.retrieve(intentId, { expand: ["latest_charge.balance_transaction"] });
  const charge = intent ? intent.latest_charge as Stripe.Charge | null : null;
  const balance = charge?.balance_transaction as Stripe.BalanceTransaction | null | undefined;
  const { start, end } = invoice.lines.data[0].period;
  await callServer("record_subscription_charge", {
    charged_id: subscriptionId, invoice_id: invoice.id, total: invoice.amount_paid,
    paid_currency: invoice.currency.toUpperCase(), covers_start: instant(start), covers_end: instant(end),
    movement: charge && {
      stripe_object_id: charge.id, stripe_payment_intent_id: intentId, occurred_at: instant(charge.created),
      stripe_balance_transaction_id: balance?.id, stripe_fee_cents: balance?.fee, exchange_rate: balance?.exchange_rate,
      settlement_amount_cents: balance?.exchange_rate ? balance.amount : null,
    },
  });
}

async function currentOf(brandId: string) {
  await markOverdue();
  const current = serverData(await serverDatabase().from("subscriptions").select("id,status,payment_failed_at,stripe_subscription_id")
    .eq("brand_id", brandId).neq("status", "ended").maybeSingle());
  if (!current) throw notFound();
  return current as { id: string; status: string; payment_failed_at: string | null; stripe_subscription_id: string | null };
}

/** Stops the subscription in Stripe now, unless it already stopped. */
async function stopInStripe(stripeId: string | null) {
  if (!stripeId) return;
  const { status } = await stripe().subscriptions.retrieve(stripeId);
  if (status !== "canceled" && status !== "incomplete_expired") await stripe().subscriptions.cancel(stripeId);
}

/** Pauses at once. In Stripe it ends, and resuming starts another: what was left of the month is lost. */
export async function pauseSubscription(brandId: string) {
  const [{ outcome }] = await callServer<{ outcome: string }>("pause_subscription", { paused_brand_id: brandId });
  if (outcome !== "saved") refuse(outcome);
  // If this fails, the brand can pause again, and the event of the renewal also stops it.
  await stopInStripe((await currentOf(brandId)).stripe_subscription_id);
}

/** Does not renew: what is paid stays current until it ends. With nothing current, it ends now. */
export async function cancelSubscription(brandId: string) {
  const { id, status, payment_failed_at, stripe_subscription_id } = await currentOf(brandId);
  if (status === "paused") {
    await stopInStripe(stripe_subscription_id);
    serverData(await serverDatabase().from("subscriptions").update({ status: "ended", updated_at: new Date().toISOString() })
      .eq("id", id).eq("status", "paused"));
    return;
  }
  if (payment_failed_at) await stopInStripe(stripe_subscription_id);
  else await stripe().subscriptions.update(stripe_subscription_id!, { cancel_at_period_end: true });
  await syncSubscription(stripe_subscription_id!);
}

/** Tries the unpaid invoice again with the new card, instead of waiting for Stripe's next attempt. */
async function payOverdue(brandId: string) {
  const overdue = serverData(await serverDatabase().from("subscriptions").select("stripe_subscription_id")
    .eq("brand_id", brandId).in("status", ["trialing", "active", "past_due"]).not("payment_failed_at", "is", null).maybeSingle());
  if (!overdue) return;
  const { latest_invoice } = await stripe().subscriptions.retrieve(overdue.stripe_subscription_id);
  try {
    await stripe().invoices.pay(latest_invoice as string);
  } catch (error) {
    // Refused again, or paid meanwhile: the copy says which.
    if (!(error instanceof Stripe.errors.StripeCardError || error instanceof Stripe.errors.StripeInvalidRequestError)) throw error;
  }
  await syncSubscription(overdue.stripe_subscription_id);
}

/** Handles an event of the platform's account. Events only say what to read again from Stripe. */
export async function handlePlatformEvent(event: Stripe.Event) {
  switch (event.type) {
    case "checkout.session.completed": {
      const brandId = await saveCard(event.data.object.id);
      if (brandId) {
        await payOverdue(brandId);
        await retryFailedCharges(brandId);
      }
      return;
    }
    case "payment_intent.succeeded":
    case "payment_intent.payment_failed":
    case "payment_intent.canceled": {
      const intent = event.data.object as Stripe.PaymentIntent;
      return handlePaymentIntentEvent(intent.id, intent.metadata?.charge_attempt_id);
    }
    case "customer.subscription.created":
    case "customer.subscription.updated":
    case "customer.subscription.deleted":
      return syncSubscription(event.data.object.id);
    case "invoice.paid":
    case "invoice.payment_failed": {
      const details = event.data.object.parent?.subscription_details;
      if (!details) return;
      await syncSubscription(details.subscription as string);
      // It may no longer be the last invoice of the subscription.
      const owner = details.metadata?.subscription_id;
      if (event.type === "invoice.paid" && owner) await recordCharge(await stripe().invoices.retrieve(event.data.object.id), owner);
      return;
    }
    default:
      return settleMovement(event);
  }
}
