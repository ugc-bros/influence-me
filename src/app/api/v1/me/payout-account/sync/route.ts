import { route } from "@/lib/api";
import { requireCreator } from "@/lib/creator";
import { readPayoutAccount, syncPayoutAccount } from "@/lib/payout-account";

export const POST = route(async (request) => {
  const { creatorId, db } = await requireCreator(request);
  await syncPayoutAccount(creatorId);
  return Response.json(await readPayoutAccount(db, creatorId));
});
