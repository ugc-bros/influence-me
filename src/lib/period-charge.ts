import Stripe from "stripe";
import { callServer, serverData, serverDatabase } from "@/lib/api";
import { defaultCardId } from "@/lib/payment-method";
import { stripe } from "@/lib/stripe";

type Origin = "automatic" | "brand";

// The FX Quotes API and the PaymentIntent that uses a quote are in public preview. A charge in MXN never needs it.
const PREVIEW_API_VERSION = "2026-12-16.preview";
const versionFor = (attempt: PeriodChargeAttempt) => attempt.stripe_fx_quote_id ? { apiVersion: PREVIEW_API_VERSION } : {};

export type PeriodChargeAttempt = {
  id: string;
  contract_id: string;
  period_id: string;
  origin: Origin;
  status: string;
  currency: string;
  amount_cents: number;
  mxn_per_usd: number | null;
  stripe_fx_quote_id: string | null;
  stripe_payment_intent_id: string | null;
  brand_id: string;
  stripe_customer_id: string | null;
  period_ids: string[];
  stale: boolean;
  created_at: string;
};

export type ChargeResult =
  | { outcome: "paid" }
  | { outcome: "failed"; code: string }
  | { outcome: "requires_action"; url: string | null }
  | { outcome: "processing" }
  | { outcome: "no_card" }
  | { outcome: "not_due" }
  | { outcome: "not_found" }
  | { outcome: "not_fundable" }
  | { outcome: "unknown" };

type OpenOutcome = "open" | "unfinished" | "needs_rate" | "not_due" | "paid" | "not_found";
type Opened = { outcome: OpenOutcome; attempt: PeriodChargeAttempt | null };
type FailedOutcome = "saved" | "terminated" | "already_closed" | "unknown";
type ConfirmedOutcome = "saved" | "already_saved" | "not_fundable" | "unknown";

type SyncResult =
  | { state: "paid" }
  | { state: "failed"; code: string; outcome: FailedOutcome }
  | { state: "canceled" }
  | { state: "requires_action"; url: string | null; cardId: string | null }
  | { state: "processing" }
  | { state: "unconfirmed" }
  | { state: "not_fundable" }
  | { state: "unknown" }
  | { state: "ignored" };

type StepResult = { result: ChargeResult } | { reopen: true };

type DueTransfer = {
  period_id: string;
  amount_cents: number;
  stripe_account_id: string;
  charge_id: string;
};

const paymentMethodId = (method: Stripe.PaymentIntent["payment_method"]) =>
  typeof method === "string" ? method : method?.id ?? null;

const redirectUrl = (intent: Stripe.PaymentIntent) =>
  intent.next_action?.redirect_to_url?.url ?? null;

/** A Stripe FX quote in the direction MXN per USD, locked for five minutes. */
async function usdQuote() {
  const quote = await stripe().rawRequest("POST", "/v1/fx_quotes", {
    to_currency: "mxn",
    from_currencies: ["usd"],
    lock_duration: "five_minutes",
    usage: { type: "payment" },
  }, { apiVersion: PREVIEW_API_VERSION });
  const rate = Number(quote?.rates?.usd?.exchange_rate);
  if (!quote?.id || !Number.isFinite(rate) || rate <= 0) {
    throw new Error("Stripe returned an FX quote without rates.usd.exchange_rate.");
  }
  return { id: String(quote.id), rate };
}

async function openCharge(periodId: string, origin: Origin) {
  const open = async (quoted_rate: number | null, quote_id: string | null) =>
    (await callServer<Opened>("open_period_charge", {
      charged_id: periodId, attempt_origin: origin, quoted_rate, quote_id,
    }))[0];
  let opened = await open(null, null);
  if (opened.outcome === "needs_rate") {
    const quote = await usdQuote();
    opened = await open(quote.rate, quote.id);
  }
  return opened;
}

function createParams(attempt: PeriodChargeAttempt) {
  const params: Stripe.PaymentIntentCreateParams & { fx_quote?: string } = {
    amount: Number(attempt.amount_cents),
    currency: attempt.currency.toLowerCase(),
    customer: attempt.stripe_customer_id!,
    allowed_payment_method_types: ["card"],
    capture_method: "automatic",
    metadata: { charge_attempt_id: attempt.id },
  };
  if (attempt.stripe_fx_quote_id) params.fx_quote = attempt.stripe_fx_quote_id;
  return params;
}

async function createIntent(attempt: PeriodChargeAttempt) {
  return stripe().paymentIntents.create(createParams(attempt), {
    idempotencyKey: `period-charge-${attempt.id}`, ...versionFor(attempt),
  });
}

/** Saves the PaymentIntent id once and returns whichever id the row holds. */
async function ensureIntent(attempt: PeriodChargeAttempt) {
  if (attempt.stripe_payment_intent_id) return attempt.stripe_payment_intent_id;
  const made = await createIntent(attempt);
  await serverData(await serverDatabase().from("period_charge_attempts")
    .update({ stripe_payment_intent_id: made.id }).eq("id", attempt.id).is("stripe_payment_intent_id", null));
  const saved = serverData(await serverDatabase().from("period_charge_attempts")
    .select("stripe_payment_intent_id").eq("id", attempt.id).single()) as { stripe_payment_intent_id: string | null };
  if (!saved?.stripe_payment_intent_id) throw new Error(`Period charge attempt ${attempt.id} has no PaymentIntent id.`);
  return saved.stripe_payment_intent_id;
}

async function retrieveIntent(id: string) {
  return stripe().paymentIntents.retrieve(id, { expand: ["latest_charge.balance_transaction"] });
}

async function failAttempt(attempt: PeriodChargeAttempt, code: string) {
  const [{ outcome }] = await callServer<{ outcome: FailedOutcome }>("fail_period_charge", {
    failed_id: attempt.id, seen_failure_code: code,
  });
  return outcome;
}

async function markAttemptCanceled(attemptId: string) {
  await serverData(await serverDatabase().from("period_charge_attempts")
    .update({ status: "canceled", updated_at: new Date().toISOString() }).eq("id", attemptId).eq("status", "open"));
}

/** Copies what Stripe says about the attempt's PaymentIntent into the database. */
async function syncIntent(intent: Stripe.PaymentIntent): Promise<SyncResult> {
  const attemptId = intent.metadata?.charge_attempt_id;
  if (!attemptId) return { state: "ignored" };

  if (intent.status === "succeeded") {
    const charge = typeof intent.latest_charge === "object" ? intent.latest_charge : null;
    const balance = charge && typeof charge.balance_transaction === "object" ? charge.balance_transaction : null;
    if (!charge || !balance) {
      throw new Error(`PaymentIntent ${intent.id} succeeded without a charge balance transaction.`);
    }
    const movement = {
      amount_cents: charge.amount,
      currency: charge.currency.toUpperCase(),
      stripe_object_id: charge.id,
      stripe_payment_intent_id: intent.id,
      stripe_balance_transaction_id: balance.id,
      stripe_fee_cents: balance.fee,
      exchange_rate: balance.exchange_rate ?? null,
      settlement_amount_cents: balance.exchange_rate ? balance.amount : null,
      occurred_at: new Date(charge.created * 1000).toISOString(),
    };
    const [{ outcome }] = await callServer<{ outcome: ConfirmedOutcome }>("confirm_period_charge", {
      confirmed_id: attemptId, movement,
    });
    if (outcome === "saved" || outcome === "already_saved") {
      // The charge is done. What cannot be transferred now, the scheduled operation tries again.
      await transferAttemptPeriods(attemptId).catch((error) => console.error("Transfer after a charge failed", attemptId, error));
      return { state: "paid" };
    }
    if (outcome === "not_fundable") {
      console.error("A confirmed Period charge could not be funded", attemptId, intent.id);
      return { state: "not_fundable" };
    }
    return { state: "unknown" };
  }

  if (intent.status === "requires_payment_method" && intent.last_payment_error) {
    const code = intent.last_payment_error.code ?? intent.last_payment_error.type ?? "payment_failed";
    const [{ outcome }] = await callServer<{ outcome: FailedOutcome }>("fail_period_charge", {
      failed_id: attemptId, seen_failure_code: code,
    });
    return { state: "failed", code, outcome };
  }
  if (intent.status === "requires_payment_method" || intent.status === "requires_confirmation") {
    return { state: "unconfirmed" };
  }
  if (intent.status === "requires_action") {
    return { state: "requires_action", url: redirectUrl(intent), cardId: paymentMethodId(intent.payment_method) };
  }
  if (intent.status === "processing" || intent.status === "requires_capture") {
    return { state: "processing" };
  }
  if (intent.status === "canceled") {
    await markAttemptCanceled(attemptId);
    return { state: "canceled" };
  }
  return { state: "unknown" };
}

/** Reads a PaymentIntent again and copies what it says. Used by webhooks. */
export async function syncPeriodCharge(paymentIntentId: string) {
  const intent = await retrieveIntent(paymentIntentId);
  return syncIntent(intent);
}

/** Handles payment_intent events: only ours, and only attempts this database knows. */
export async function handlePaymentIntentEvent(paymentIntentId: string, attemptId: string | undefined) {
  if (!attemptId) return;
  const known = serverData(await serverDatabase().from("period_charge_attempts")
    .select("id").eq("id", attemptId).maybeSingle());
  if (!known) return;
  await syncPeriodCharge(paymentIntentId);
}

/** What a synced state means for the caller, or nothing if the PaymentIntent was never confirmed. */
function stepOf(sync: SyncResult): StepResult | undefined {
  switch (sync.state) {
    case "failed": return { result: { outcome: "failed", code: sync.code } };
    case "requires_action": return { result: { outcome: "requires_action", url: sync.url } };
    case "canceled": return { reopen: true };
    case "unconfirmed": return undefined;
    case "ignored": return { result: { outcome: "unknown" } };
    default: return { result: { outcome: sync.state } };
  }
}

async function confirmAttempt(
  attempt: PeriodChargeAttempt, intentId: string, cardId: string, returnUrl?: string,
): Promise<StepResult> {
  // Only a Brand that is waiting for the answer can go through 3D Secure.
  const present = attempt.origin === "brand" && returnUrl;
  let failure: unknown;
  try {
    await stripe().paymentIntents.confirm(intentId, {
      payment_method: cardId, ...(present ? { return_url: returnUrl } : { off_session: true }),
    }, { idempotencyKey: `period-charge-confirm-${attempt.id}`, ...versionFor(attempt) });
  } catch (error) {
    failure = error;
  }
  // Whatever happened, copy what Stripe says now.
  const step = stepOf(await syncPeriodCharge(intentId));
  if (step) return step;
  throw failure ?? new Error(`PaymentIntent ${intentId} is still unconfirmed after confirming it.`);
}

async function cancelOrRead(attempt: PeriodChargeAttempt, intentId: string): Promise<StepResult> {
  try {
    await stripe().paymentIntents.cancel(intentId, {}, versionFor(attempt));
  } catch (error) {
    // Cancelling was refused: the PaymentIntent moved on. Read it again and copy what it says.
    const step = stepOf(await syncPeriodCharge(intentId));
    if (step) return step;
    throw error;
  }
  await markAttemptCanceled(attempt.id);
  return { reopen: true };
}

async function cardOrFail(attempt: PeriodChargeAttempt): Promise<{ cardId: string } | { result: ChargeResult }> {
  const cardId = attempt.stripe_customer_id ? await defaultCardId(attempt.stripe_customer_id) : null;
  if (!cardId) {
    await failAttempt(attempt, "payment_method_required");
    return { result: { outcome: "no_card" } };
  }
  return { cardId };
}

/** A Brand waiting for 3D Secure is left alone for an hour. */
const abandoned = (attempt: PeriodChargeAttempt) => attempt.origin === "brand"
  ? Date.now() - Date.parse(attempt.created_at) >= 60 * 60 * 1000 : attempt.stale;

/** Finishes an attempt that another call left open, or that is still running. */
async function resumeAttempt(attempt: PeriodChargeAttempt, origin: Origin, returnUrl?: string): Promise<StepResult | undefined> {
  if (!attempt.stripe_payment_intent_id) {
    if (!attempt.stale) return;
    // The answer of creating it was lost. The attempt's key returns the same PaymentIntent.
    try {
      return await cancelOrRead(attempt, await ensureIntent(attempt));
    } catch (error) {
      // Stripe refused to create it (for example, an expired FX quote), so there is nothing to cancel.
      if (!(error instanceof Stripe.errors.StripeInvalidRequestError)) throw error;
      await markAttemptCanceled(attempt.id);
      return { reopen: true };
    }
  }
  const sync = await syncPeriodCharge(attempt.stripe_payment_intent_id);
  // That attempt is closed now. The database decides whether another one is due.
  if (sync.state === "failed") return { reopen: true };
  if (sync.state === "requires_action") {
    const otherCard = origin === "brand" && attempt.stripe_customer_id
      && sync.cardId !== await defaultCardId(attempt.stripe_customer_id);
    if (abandoned(attempt) || otherCard || (returnUrl && !sync.url)) {
      return cancelOrRead(attempt, attempt.stripe_payment_intent_id);
    }
  }
  if (sync.state === "unconfirmed" && attempt.stale) return cancelOrRead(attempt, attempt.stripe_payment_intent_id);
  return stepOf(sync);
}

/** Charges a Period, or finishes the unfinished attempt of its group. */
export async function chargePeriod(periodId: string, origin: Origin, returnUrl?: string): Promise<ChargeResult> {
  for (let round = 0; round < 4; round++) {
    const opened = await openCharge(periodId, origin);
    if (opened.outcome === "not_due") return { outcome: "not_due" };
    if (opened.outcome === "not_found") return { outcome: "not_found" };
    if (opened.outcome === "paid") return { outcome: "paid" };
    if (!opened.attempt) throw new Error(`Opening the charge of Period ${periodId} returned ${opened.outcome} without an attempt.`);
    const { outcome, attempt } = opened;
    let step = outcome === "unfinished" ? await resumeAttempt(attempt, origin, returnUrl) : undefined;
    if (!step) {
      const card = await cardOrFail(attempt);
      step = "result" in card ? card : await confirmAttempt(attempt, await ensureIntent(attempt), card.cardId, returnUrl);
    }
    if ("result" in step) return step.result;
  }
  throw new Error(`Could not settle the charge of Period ${periodId}.`);
}

async function transferAttemptPeriods(attemptId: string) {
  const attempt = serverData(await serverDatabase().from("period_charge_attempts")
    .select("contract_id,period_id").eq("id", attemptId).maybeSingle()) as
    { contract_id: string; period_id: string } | null;
  if (!attempt) return;
  const contract = serverData(await serverDatabase().from("contracts").select("kind")
    .eq("id", attempt.contract_id).maybeSingle()) as { kind: string } | null;
  let covered = [attempt.period_id];
  if (contract?.kind === "classic") {
    const periods = serverData(await serverDatabase().from("periods").select("id")
      .eq("contract_id", attempt.contract_id).eq("period_kind", "video")
      .order("sequence")) as { id: string }[];
    covered = periods.map(({ id }) => id);
  }
  await transferDuePeriods(new Set(covered));
}

async function recordTransfer(row: DueTransfer) {
  const existing = await stripe().transfers.list({ transfer_group: row.period_id, limit: 1 });
  let transfer = existing.data[0];
  if (!transfer) {
    transfer = await stripe().transfers.create({
      amount: Number(row.amount_cents),
      currency: "mxn",
      destination: row.stripe_account_id,
      source_transaction: row.charge_id,
      transfer_group: row.period_id,
    }, { idempotencyKey: `period-transfer-${row.period_id}` });
  }
  await callServer("record_period_transfer", {
    transferred_id: row.period_id,
    movement: {
      amount_cents: transfer.amount,
      currency: transfer.currency.toUpperCase(),
      stripe_object_id: transfer.id,
      occurred_at: new Date(transfer.created * 1000).toISOString(),
    },
  });
}

/** Transfers the money of funded Periods not transferred yet, optionally only some of them. */
export async function transferDuePeriods(only?: Set<string>) {
  const due = await callServer<DueTransfer>("due_period_transfers");
  let processed = 0;
  let failed = 0;
  for (const row of due) {
    if (only && !only.has(row.period_id)) continue;
    try {
      await recordTransfer(row);
      processed++;
    } catch (error) {
      failed++;
      console.error("Transfer of Period failed", row.period_id, error);
    }
  }
  return { processed, failed };
}

/** Charges every Period due now. One failure never stops the rest. */
export async function chargeDuePeriods() {
  const due = await callServer<{ period_id: string; reason: string }>("due_period_charges");
  let paid = 0;
  let refused = 0;
  let failed = 0;
  for (const row of due) {
    try {
      const { outcome } = await chargePeriod(row.period_id, "automatic");
      if (outcome === "paid") paid++;
      else if (outcome === "failed" || outcome === "no_card") refused++;
      // Money that moved without a Period to fund: a person has to look at it.
      else if (outcome === "not_fundable" || outcome === "unknown") failed++;
    } catch (error) {
      failed++;
      console.error("Charge of Period failed", row.period_id, error);
    }
  }
  return { paid, refused, failed };
}

/** Retries the failed charge of each Contract of a Brand as a Brand attempt. */
export async function retryFailedCharges(brandId: string) {
  const rows = serverData(await serverDatabase().from("periods")
    .select("id,contract_id,contracts!inner()")
    .eq("contracts.brand_id", brandId).eq("status", "charge_failed").order("contract_id").order("sequence")) as
    { id: string; contract_id: string }[];
  const seen = new Set<string>();
  for (const row of rows) {
    if (seen.has(row.contract_id)) continue;
    seen.add(row.contract_id);
    try {
      await chargePeriod(row.id, "brand");
    } catch (error) {
      console.error("Retrying the charge of Contract failed", row.contract_id, error);
    }
  }
}
