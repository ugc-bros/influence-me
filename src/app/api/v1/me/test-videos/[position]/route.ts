import { z } from "zod";
import { parseInput, readBody, route, wholeBody } from "@/lib/api";
import { requireCreator } from "@/lib/creator";
import { saveTestVideo, testVideoPosition } from "@/lib/creator-review";

const body = wholeBody(z.object({ video_asset_id: z.string().nullish() }));
const rules = z.object({ video_asset_id: z.string("Sube el video primero.").min(1, "Sube el video primero.") });

export const PUT = route(async (request, { params }: { params: Promise<{ position: string }> }) => {
  const { creatorId } = await requireCreator(request);
  const position = testVideoPosition((await params).position);
  const { video_asset_id } = parseInput(rules, await readBody(request, body));
  return Response.json(await saveTestVideo(creatorId, position, video_asset_id));
});
