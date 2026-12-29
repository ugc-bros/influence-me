import { route } from "@/lib/api";
import { requireCreator } from "@/lib/creator";
import { listPayouts } from "@/lib/payout-account";

export const GET = route(async (request) => {
  const { creatorId } = await requireCreator(request);
  return Response.json({ payouts: await listPayouts(creatorId) });
});
