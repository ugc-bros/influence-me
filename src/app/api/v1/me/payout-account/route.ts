import { route } from "@/lib/api";
import { requireCreator } from "@/lib/creator";
import { openPayoutAccount, readPayoutAccount } from "@/lib/payout-account";

export const GET = route(async (request) => {
  const { creatorId, db } = await requireCreator(request);
  return Response.json(await readPayoutAccount(db, creatorId));
});

export const POST = route(async (request) => {
  const { creatorId } = await requireCreator(request);
  const origin = process.env.ONSET_APP_ORIGIN ?? new URL(request.url).origin;
  return Response.json(await openPayoutAccount(creatorId, origin), { status: 201 });
});
