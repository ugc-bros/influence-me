import { queryData, route } from "@/lib/api";
import { profile, profileFields, requireCreator } from "@/lib/creator";
import { submitForReview } from "@/lib/creator-review";

export const POST = route(async (request) => {
  const { creatorId, db } = await requireCreator(request);
  await submitForReview(creatorId);
  return Response.json(profile(queryData(await db.from("creators").select(profileFields).eq("id", creatorId).single())));
});
