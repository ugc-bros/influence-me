import { z } from "zod";
import { parseInput, requireAdmin, route } from "@/lib/api";
import { listCreatorsForReview } from "@/lib/creator-review";
import { creatorStatuses } from "@/lib/creator-review-view";

const query = z.object({ status: z.enum(creatorStatuses).optional() });

export const GET = route(async (request) => {
  await requireAdmin(request);
  const { status } = parseInput(query, Object.fromEntries(new URL(request.url).searchParams));
  return Response.json({ creators: await listCreatorsForReview(status) });
});
