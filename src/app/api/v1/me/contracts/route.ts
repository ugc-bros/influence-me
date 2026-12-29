import { route } from "@/lib/api";
import { listContracts } from "@/lib/contracts";
import { requireCreator } from "@/lib/creator";

export const GET = route(async (request) => {
  const { db, creatorId } = await requireCreator(request);
  return Response.json({ contracts: await listContracts(db, "creator_id", creatorId) });
});
