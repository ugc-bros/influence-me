import { route } from "@/lib/api";
import { receiveEvent } from "@/lib/stripe";
import { handlePlatformEvent } from "@/lib/subscription";

export const POST = route((request) => receiveEvent(request, "STRIPE_WEBHOOK_SECRET", handlePlatformEvent));
