import { z } from "zod";
import { ApiError, parseInput, readBody, requireSession, route, wholeBody } from "@/lib/api";
import {
  type CandidacyContext,
  changeCandidacy,
  notYourTurn,
  readCandidacy,
  requireSide,
  requireWaiting,
} from "@/lib/candidacies";

const body = wholeBody(z.object({ proposed_amount_cents: z.number() }));
const rules = z.object({ proposed_amount_cents: z.int("Escribe tu Precio en centavos.").positive() });

export const POST = route(async (request, context: CandidacyContext) => {
  const session = await requireSession(request);
  const candidacy = await readCandidacy(session.db, (await context.params).candidacyId);
  const { proposed_amount_cents } = parseInput(rules, await readBody(request, body));
  requireWaiting(candidacy);
  if (candidacy.status !== "invited") throw notYourTurn();
  await requireSide(session, candidacy, "creator", notYourTurn);

  const outcome = await changeCandidacy("answer_invitation", {
    answered_id: candidacy.id,
    amount: proposed_amount_cents,
  });
  if (outcome === "out_of_band") {
    throw new ApiError(400, "invalid_proposed_amount_cents", "Tu Precio tiene que estar dentro de la banda de tu Nivel.");
  }
  return Response.json(await readCandidacy(session.db, candidacy.id));
});
