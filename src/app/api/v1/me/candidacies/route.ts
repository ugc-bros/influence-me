import { route } from "@/lib/api";
import { listCandidacies } from "@/lib/applications";
import { requireCreator } from "@/lib/creator";

export const GET = route(async (request) => {
  const { db, creatorId } = await requireCreator(request);
  return Response.json({ candidacies: await listCandidacies(db, creatorId) });
});
