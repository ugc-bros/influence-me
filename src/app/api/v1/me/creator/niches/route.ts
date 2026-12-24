import { ApiError, callServer, parseInput, readBody, route, wholeBody } from "@/lib/api";
import { requireCreator } from "@/lib/creator";
import { chooseNiches, nichesRules, nichesShape } from "@/lib/creator-input";

const body = wholeBody(nichesShape);

export const PUT = route(async (request) => {
  const { creatorId } = await requireCreator(request);
  const { niche_ids } = parseInput(nichesRules, await readBody(request, body));
  const [{ outcome }] = await callServer<{ outcome: string }>("set_creator_niches", { profile_id: creatorId, chosen: niche_ids });
  if (outcome === "invalid") throw new ApiError(400, "invalid_niche_ids", chooseNiches);
  return new Response(null, { status: 204 });
});
