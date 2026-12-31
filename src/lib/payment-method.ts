import Stripe from "stripe";
import { ApiError, serverData, serverDatabase } from "@/lib/api";
import { stripe } from "@/lib/stripe";

const customerOf = async (brandId: string) =>
  serverData(await serverDatabase().from("brands").select("name,charge_currency,stripe_customer_id").eq("id", brandId).single())!;

/** The link where Stripe captures a card. The card never passes through the platform. */
export async function openCardSetup(brandId: string, origin: string) {
  const { name, charge_currency, stripe_customer_id } = await customerOf(brandId);
  let customer = stripe_customer_id as string | null;
  if (!customer) {
    // The key makes two simultaneous calls get the same customer.
    customer = (await stripe().customers.create({ name, metadata: { brand_id: brandId } },
      { idempotencyKey: `brand-customer-${brandId}` })).id;
    serverData(await serverDatabase().from("brands").update({ stripe_customer_id: customer })
      .eq("id", brandId).is("stripe_customer_id", null));
  }
  const page = `${origin}/app/brand/settings`;
  const { url, expires_at } = await stripe().checkout.sessions.create({
    mode: "setup", customer, currency: charge_currency.toLowerCase(), allowed_payment_method_types: ["card"],
    metadata: { brand_id: brandId },
    success_url: `${page}?card=saved#plan`, cancel_url: `${page}#plan`,
  });
  return { url, expires_at: new Date(expires_at * 1000).toISOString() };
}

/** The id of the card that Stripe charges for a customer, or null. A customer Stripe does not know is an error, not a missing card. */
export async function defaultCardId(customerId: string) {
  const customer = await stripe().customers.retrieve(customerId, { expand: ["invoice_settings.default_payment_method"] });
  return customer.deleted ? null : (customer.invoice_settings.default_payment_method as Stripe.PaymentMethod | null)?.id ?? null;
}

/** The card that Stripe charges for the brand, or null. */
export async function readCard(brandId: string) {
  const { stripe_customer_id } = await customerOf(brandId);
  if (!stripe_customer_id) return null;
  const customer = await stripe().customers.retrieve(stripe_customer_id,
    { expand: ["invoice_settings.default_payment_method"] });
  if (customer.deleted) return null;
  const card = (customer.invoice_settings.default_payment_method as Stripe.PaymentMethod | null)?.card;
  return card ? { brand: card.brand, last4: card.last4, exp_month: card.exp_month, exp_year: card.exp_year } : null;
}

export const noCard = (status: number) =>
  new ApiError(status, status === 404 ? "payment_method_not_found" : "payment_method_required",
    "La Marca todavía no tiene una tarjeta guardada.");

/** Makes the captured card the one that is charged. Returns its brand, or nothing if the event changes no card. */
export async function saveCard(sessionId: string) {
  const session = await stripe().checkout.sessions.retrieve(sessionId, { expand: ["setup_intent"] });
  const brandId = session.metadata?.brand_id;
  const card = (session.setup_intent as Stripe.SetupIntent | null)?.payment_method;
  if (session.mode !== "setup" || !brandId || !card) return;
  const customerId = session.customer as string;
  const customer = await stripe().customers.retrieve(customerId);
  // A late event of an older capture does not bring the old card back.
  if (customer.deleted || Number(customer.metadata.card_captured_at ?? 0) > session.created) return;
  await stripe().customers.update(customerId, {
    invoice_settings: { default_payment_method: card as string },
    metadata: { card_captured_at: String(session.created) },
  });
  return brandId;
}
