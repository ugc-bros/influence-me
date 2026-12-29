import Stripe from "stripe";
import { ApiError, readText, serverData, serverDatabase } from "@/lib/api";

function secret(name: "STRIPE_SECRET_KEY" | "STRIPE_WEBHOOK_SECRET" | "STRIPE_CONNECT_WEBHOOK_SECRET") {
  const value = process.env[name];
  if (!value) throw new Error(`${name} is not configured.`);
  return value;
}

export function stripe() {
  const options = { timeout: 10_000, maxNetworkRetries: 2 };
  const local = process.env.ONSET_LOCAL_STRIPE_URL;
  if (!local) return new Stripe(secret("STRIPE_SECRET_KEY"), options);
  // The tests stand in for Stripe. A hosted app never sends its key there.
  if (!/^http:\/\/(localhost|127\.0\.0\.1):\d+$/.test(process.env.AMPLIFY_BACKEND_URL ?? "")) {
    throw new Error("ONSET_LOCAL_STRIPE_URL is only for the local stack.");
  }
  const { hostname, port } = new URL(local);
  return new Stripe("sk_test_local", { ...options, protocol: "http", host: hostname, port });
}

/**
 * Answers a webhook. Verifies who sent the event, stores it and handles it once. If handling
 * fails, the event stays without processed_at and Stripe's next attempt handles it.
 */
export async function receiveEvent(
  request: Request,
  secretName: "STRIPE_WEBHOOK_SECRET" | "STRIPE_CONNECT_WEBHOOK_SECRET",
  handle: (event: Stripe.Event) => Promise<void>,
) {
  const signingSecret = secret(secretName);
  const body = await readText(request, 1024 * 1024);
  let event: Stripe.Event;
  try {
    event = Stripe.webhooks.constructEvent(body, request.headers.get("stripe-signature") ?? "", signingSecret);
  } catch {
    throw new ApiError(400, "invalid_signature", "La firma del aviso no es válida.");
  }
  const received = Response.json({ received: true });
  // A live Connect endpoint also receives the events of test accounts.
  if (event.livemode !== /^[sr]k_live_/.test(process.env.STRIPE_SECRET_KEY ?? "")) return received;

  const events = () => serverDatabase().from("stripe_webhook_events");
  serverData(await events().upsert({ stripe_event_id: event.id, type: event.type, payload: event },
    { onConflict: "stripe_event_id", ignoreDuplicates: true }));
  const stored = serverData(await events().select("processed_at").eq("stripe_event_id", event.id).single());
  if (stored!.processed_at) return received;
  await handle(event);
  serverData(await events().update({ processed_at: new Date().toISOString() }).eq("stripe_event_id", event.id));
  return received;
}

/**
 * Moves the Movement of a charge or a refund to its final state. A late event never moves it back.
 * A refund can still fail after it succeeded, if the bank returns the money.
 */
export async function settleMovement({ data: { object } }: Stripe.Event) {
  if (!("object" in object) || (object.object !== "charge" && object.object !== "refund")) return;
  if (object.status !== "succeeded" && object.status !== "failed") return;
  const from = object.object === "refund" && object.status === "failed" ? ["pending", "succeeded"] : ["pending"];
  serverData(await serverDatabase().from("money_movements").update({ status: object.status })
    .eq("stripe_object_id", object.id).in("status", from));
}
