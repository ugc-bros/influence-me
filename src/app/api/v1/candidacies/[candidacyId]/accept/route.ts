import { requireSession, route } from "@/lib/api";
import {
  type CandidacyContext,
  notYourTurn,
  readCandidacy,
  requireSide,
  requireWaiting,
} from "@/lib/candidacies";
import { acceptCandidacy, readContract } from "@/lib/contracts";

export const POST = route(async (request, context: CandidacyContext) => {
  const session = await requireSession(request);
  const candidacy = await readCandidacy(session.db, (await context.params).candidacyId);
  requireWaiting(candidacy);
  if (candidacy.status !== "pending") throw notYourTurn();
  await requireSide(session, candidacy, "brand", notYourTurn, "contracts.sign");
  const contractId = await acceptCandidacy(candidacy.id);
  return Response.json(await readContract(session.db, contractId), { status: 201 });
});
