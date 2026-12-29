import type Stripe from "stripe";
import { ApiError, queryData, type requireSession, serverData, serverDatabase } from "@/lib/api";
import { stripe } from "@/lib/stripe";

type Database = Awaited<ReturnType<typeof requireSession>>["db"];

const table = "creator_payout_accounts";
// What the creator may read: neither the Stripe ID nor disabled_reason.
const fields = "details_submitted,transfers_status,payouts_enabled,requirements_currently_due,"
  + "requirements_past_due,requirements_deadline,synced_at";

/** The columns that copy a Stripe account, as it was at some point after readAt. */
function copyOf(account: Stripe.Account, readAt: Date) {
  const { requirements } = account;
  return {
    details_submitted: account.details_submitted,
    transfers_status: account.capabilities?.transfers ?? "inactive",
    payouts_enabled: account.payouts_enabled,
    disabled_reason: requirements?.disabled_reason ?? null,
    requirements_currently_due: requirements?.currently_due ?? [],
    requirements_past_due: requirements?.past_due ?? [],
    requirements_deadline: requirements?.current_deadline
      ? new Date(requirements.current_deadline * 1000).toISOString() : null,
    synced_at: readAt.toISOString(),
  };
}

async function accountId(creatorId: string) {
  const row = serverData(await serverDatabase().from(table).select("stripe_account_id")
    .eq("creator_id", creatorId).maybeSingle());
  return row?.stripe_account_id as string | undefined;
}

const notFound = () => new ApiError(404, "payout_account_not_found", "Todavía no abres tu cuenta de pago.");

export async function readPayoutAccount(db: Database, creatorId: string) {
  const row = queryData(await db.from(table).select(fields).eq("creator_id", creatorId).maybeSingle());
  if (!row) throw notFound();
  return row;
}

/** Opens the creator's Stripe account, unless they have one, and returns the link to its setup. */
export async function openPayoutAccount(creatorId: string, origin: string) {
  let account = await accountId(creatorId);
  if (!account) {
    const { country } = serverData(await serverDatabase().from("creators").select("country").eq("id", creatorId).single())!;
    if (country && country !== "MX") {
      throw new ApiError(409, "country_not_supported", "Por ahora solo pagamos a cuentas de banco de México.");
    }
    const readAt = new Date();
    // The key makes two simultaneous calls get the same account.
    const created = await stripe().accounts.create({
      country: "MX",
      controller: {
        stripe_dashboard: { type: "express" }, fees: { payer: "application" },
        losses: { payments: "application" }, requirement_collection: "stripe",
      },
      // Asking for card_payments too would make Stripe ask the creator for much more.
      capabilities: { transfers: { requested: true } },
      settings: { payouts: { schedule: { interval: "manual" } } },
      metadata: { creator_id: creatorId },
    }, { idempotencyKey: `payout-account-${creatorId}` });
    const saved = await serverDatabase().from(table)
      .insert({ creator_id: creatorId, stripe_account_id: created.id, ...copyOf(created, readAt) });
    // A duplicate, of either unique column, means that a simultaneous call saved this same account.
    if (saved.error?.code !== "23505") serverData(saved);
    account = created.id;
  }
  const page = `${origin}/app/creator/earnings?payout_account=`;
  const { url, expires_at } = await stripe().accountLinks.create({
    account, type: "account_onboarding", return_url: `${page}return`, refresh_url: `${page}refresh`,
  });
  return { url, expires_at: new Date(expires_at * 1000).toISOString() };
}

/** Asks Stripe for the account and overwrites its copy, unless a later read already did. */
export async function copyAccount(stripeAccountId: string) {
  const readAt = new Date();
  const account = await stripe().accounts.retrieve(stripeAccountId);
  serverData(await serverDatabase().from(table).update(copyOf(account, readAt))
    .eq("stripe_account_id", stripeAccountId).lte("synced_at", readAt.toISOString()));
}

export async function syncPayoutAccount(creatorId: string) {
  const account = await accountId(creatorId);
  if (!account) throw notFound();
  await copyAccount(account);
}

type Allocation = {
  amount_cents: number;
  purpose: string;
  // Lists, because the composite foreign key does not look like one to one. One of them has the only row.
  obligations: { periods: { id: string }[]; referral_bonuses: { id: string }[] };
};

/** The payouts to the creator's bank, the newest first, with what each one covers. */
export async function listPayouts(creatorId: string) {
  const account = await accountId(creatorId);
  if (!account) return [];
  // Movements are internal, so no row policy applies: the account is what makes them the creator's.
  const rows = serverData(await serverDatabase().from("money_movements")
    .select("id,amount_cents,currency,status,occurred_at,created_at,movement_allocations(amount_cents,purpose,"
      + "obligations(periods(id,contract_id,period_kind,sequence,starts_on,ends_on),referral_bonuses(id,brand_id)))")
    .eq("kind", "payout").eq("stripe_account_id", account).order("created_at", { ascending: false }).order("id"));
  return (rows as unknown as { movement_allocations: Allocation[] }[]).map(({ movement_allocations, ...payout }) => ({
    ...payout,
    periods: movement_allocations.flatMap(({ obligations, amount_cents, purpose }) =>
      obligations.periods.map((period) => ({ ...period, amount_cents, purpose }))),
    referral_bonuses: movement_allocations.flatMap(({ obligations, amount_cents }) =>
      obligations.referral_bonuses.map((bonus) => ({ ...bonus, amount_cents }))),
  }));
}
