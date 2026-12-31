import { z } from "zod";
import { parseInput, readBody, requireAdmin, route, wholeBody } from "@/lib/api";
import { type ObjectionContext, resolveObjection } from "@/lib/admin-objections";
import { clientIp } from "@/lib/client-ip";
import { noteLength } from "@/lib/objections";

const decision = { deliverable_id: z.string().nullish(), upheld: z.boolean().nullish() };
const body = wholeBody(z.object({
  deliverables: z.array(z.object(decision)).nullish(),
  resolution_note: z.string().nullish(),
}));
const rules = z.object({
  deliverables: z.array(z.object({
    deliverable_id: z.uuid(),
    upheld: z.boolean(),
  }), "Revisa las Entregas decididas.").min(1, "Decide cada Entrega objetada."),
  resolution_note: z.string().trim()
    .min(noteLength.min, "Escribe la nota de resolución.")
    .max(noteLength.max, "Escribe la nota en 2,000 caracteres o menos."),
});

export const POST = route(async (request, context: ObjectionContext) => {
  const session = await requireAdmin(request, { sensitive: true, permission: "objection.resolve" });
  const input = parseInput(rules, await readBody(request, body));
  return Response.json(await resolveObjection(session.userId, (await context.params).objectionId, input, {
    client_ip: clientIp(request.headers),
    client_agent: request.headers.get("user-agent") ?? "",
  }));
});
