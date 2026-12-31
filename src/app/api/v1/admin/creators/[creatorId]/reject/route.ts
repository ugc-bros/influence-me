import { z } from "zod";
import { parseInput, readBody, requireAdmin, route, wholeBody } from "@/lib/api";
import { type CreatorContext, reviewCreator } from "@/lib/creator-review";
import { reviewNoteMax } from "@/lib/creator-review-view";

const body = wholeBody(z.object({ review_note: z.string().nullish() }));
const writeNote = "Explica a la Creadora qué tiene que corregir.";
const rules = z.object({
  review_note: z.string(writeNote).trim().min(1, writeNote)
    .max(reviewNoteMax, "Escribe la nota en 2,000 caracteres o menos."),
});

export const POST = route(async (request, context: CreatorContext) => {
  const { userId } = await requireAdmin(request, { permission: "creator.verify" });
  const { review_note } = parseInput(rules, await readBody(request, body));
  return Response.json(await reviewCreator(request, userId, (await context.params).creatorId, false, review_note));
});
