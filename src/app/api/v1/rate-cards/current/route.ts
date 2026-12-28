import { requireSession, route } from "@/lib/api";
import { currentRateCard } from "@/lib/rate-card";

export const GET = route(async (request) => {
  await requireSession(request);
  return Response.json(await currentRateCard());
});
