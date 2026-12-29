import { route } from "@/lib/api";
import { copyAccount } from "@/lib/payout-account";
import { receiveEvent } from "@/lib/stripe";

export const POST = route((request) => receiveEvent(request, "STRIPE_CONNECT_WEBHOOK_SECRET", async (event) => {
  // Events can arrive out of order, so they only say which account to read again.
  if (event.type === "account.updated") await copyAccount(event.data.object.id);
}));
