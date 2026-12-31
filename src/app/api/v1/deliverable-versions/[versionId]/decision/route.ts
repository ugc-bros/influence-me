import { z } from "zod";
import { ApiError, parseInput, readBody, requireSession, route, wholeBody } from "@/lib/api";
import { decideDeliverableVersion, type VersionContext } from "@/lib/contracts";

const body = wholeBody(z.object({ decision: z.string().nullish(), decision_comment: z.string().nullish() }));
const rules = z.object({
  decision: z.enum(["approved", "changes_requested"], "Elige una decisión válida."),
  decision_comment: z.string().trim().max(2000, "Describe los cambios en 2,000 caracteres o menos.").nullish(),
});

export const POST = route(async (request, context: VersionContext) => {
  const session = await requireSession(request);
  const input = parseInput(rules, await readBody(request, body));
  const decision_comment = input.decision_comment || null;
  if (input.decision === "changes_requested" && !decision_comment) {
    throw new ApiError(400, "invalid_decision_comment", "Explica qué cambios necesita el video.");
  }
  const version = await decideDeliverableVersion(session, (await context.params).versionId, {
    decision: input.decision, decision_comment,
  });
  return Response.json(version);
});
