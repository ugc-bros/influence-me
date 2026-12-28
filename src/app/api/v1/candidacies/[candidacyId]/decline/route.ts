import { requireSession, route } from "@/lib/api";
import {
  type CandidacyContext,
  endCandidacy,
  notYourTurn,
  readCandidacy,
  requireSide,
  requireWaiting,
} from "@/lib/candidacies";

export const POST = route(async (request, context: CandidacyContext) => {
  const session = await requireSession(request);
  const candidacy = await readCandidacy(session.db, (await context.params).candidacyId);
  requireWaiting(candidacy);
  // The Creator answers the Invitation, and the Brand the Price.
  await requireSide(session, candidacy, candidacy.status === "invited" ? "creator" : "brand", notYourTurn);
  return endCandidacy(candidacy, "declined");
});
