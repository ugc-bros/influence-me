import { z } from "zod";
import { parseInput, readBody, requireSession, route, wholeBody } from "@/lib/api";
import { type DeliverableContext, submitDeliverableVersion } from "@/lib/contracts";

const body = wholeBody(z.object({ video_asset_id: z.string().nullish() }));
const rules = z.object({ video_asset_id: z.string().min(1, "Falta el video.") });

export const POST = route(async (request, context: DeliverableContext) => {
  const session = await requireSession(request);
  const { video_asset_id } = parseInput(rules, await readBody(request, body));
  const version = await submitDeliverableVersion(session, (await context.params).deliverableId, video_asset_id);
  return Response.json(version, { status: 201 });
});
