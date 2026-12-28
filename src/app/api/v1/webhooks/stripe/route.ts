import { route } from "@/lib/api";
import { receiveEvent, settleMovement } from "@/lib/stripe";

export const POST = route((request) => receiveEvent(request, "STRIPE_WEBHOOK_SECRET", settleMovement));
