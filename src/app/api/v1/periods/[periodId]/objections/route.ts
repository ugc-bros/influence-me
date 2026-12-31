import { z } from "zod";
import { parseInput, readBody, requireSession, route, wholeBody } from "@/lib/api";
import { type PeriodContext, raiseObjection } from "@/lib/contracts";
import { descriptionLength, objectionReasons } from "@/lib/objections";
import { textField } from "@/lib/text-field";

const descriptionMessage = "Describe qué no se cumplió, en 20 a 2,000 caracteres.";
// The deliverables objected to are those of one Period, or of the weeks of a month in a bonus.
const maxDeliverables = 100;

const body = wholeBody(z.object({
  reason_code: z.string().nullish(),
  description: z.string().nullish(),
  deliverable_ids: z.array(z.string()).nullish(),
}));
const rules = z.object({
  reason_code: z.enum(objectionReasons, "Elige un motivo de la lista."),
  description: textField(descriptionLength.max, descriptionMessage)
    .refine((text) => [...text].length >= descriptionLength.min, descriptionMessage),
  deliverable_ids: z.array(z.guid("Elige Entregas de la lista."), "Elige una o más Entregas.")
    .min(1, "Elige una o más Entregas.")
    .max(maxDeliverables, `Elige hasta ${maxDeliverables} Entregas.`)
    .refine((ids) => new Set(ids).size === ids.length, "Quita las Entregas repetidas."),
});

export const POST = route(async (request, context: PeriodContext) => {
  const session = await requireSession(request);
  const input = parseInput(rules, await readBody(request, body));
  const objection = await raiseObjection(session, (await context.params).periodId, input);
  return Response.json(objection, { status: 201 });
});
