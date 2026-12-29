import { ApiError, requireSession, route } from "@/lib/api";
import {
  type CandidacyContext,
  endCandidacy,
  readCandidacy,
  requireSide,
  requireWaiting,
} from "@/lib/candidacies";

const notInitiator = () =>
  new ApiError(403, "not_initiator", "Solo quien inició la Candidatura puede retirarla.");

export const POST = route(async (request, context: CandidacyContext) => {
  const session = await requireSession(request);
  const candidacy = await readCandidacy(session.db, (await context.params).candidacyId);
  await requireSide(session, candidacy, candidacy.origin === "application" ? "creator" : "brand", notInitiator);
  requireWaiting(candidacy);
  return endCandidacy(candidacy, "withdrawn");
});
