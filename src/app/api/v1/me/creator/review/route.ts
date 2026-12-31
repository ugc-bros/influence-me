import { route } from "@/lib/api";
import { requireCreator } from "@/lib/creator";
import { readReview } from "@/lib/creator-review";

export const GET = route(async (request) => {
  const { creatorId, db } = await requireCreator(request);
  return Response.json(await readReview(db, creatorId));
});
