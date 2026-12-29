import { serverData, serverDatabase } from "@/lib/api";

export const refundStates = ["pending", "succeeded", "failed"] as const;

/** The refunds to Brands, the newest first, each with the charge it returns. Only for Admins. */
export async function listRefunds(status?: (typeof refundStates)[number]) {
  const refunds = serverDatabase().from("money_movements")
    .select("id,amount_cents,currency,status,stripe_object_id,occurred_at,created_at,"
      + "charge:reverses_movement_id(id,amount_cents,stripe_object_id,occurred_at)")
    .eq("kind", "refund");
  return serverData(await (status ? refunds.eq("status", status) : refunds)
    .order("created_at", { ascending: false }).order("id"));
}
