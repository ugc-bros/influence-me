import { ApiError, callServer, queryData, type requireSession } from "@/lib/api";
import { findMember, isUuid, type Permission, requirePermission } from "@/lib/brand";

const fields =
  "id,campaign_id,creator_id,origin,status,proposed_amount_cents,responded_at,created_at,updated_at";

type Session = Awaited<ReturnType<typeof requireSession>>;
type Candidacy = {
  id: string;
  campaign_id: string;
  creator_id: string;
  origin: "application" | "invitation";
  status: string;
};
/** Who started an Invitation is the Brand, and an Application, the Creator. */
type Side = "creator" | "brand";

export type CandidacyContext = { params: Promise<{ candidacyId: string }> };

export const notYourTurn = () =>
  new ApiError(409, "not_your_turn", "Esta Candidatura espera la respuesta de la otra parte.");

export const candidacyChanged = () =>
  new ApiError(409, "candidacy_changed", "La Candidatura cambió mientras respondías. Revísala e intenta de nuevo.");

/** One candidacy as the caller sees it. The row policies hide the ones they cannot read. */
export async function readCandidacy(db: Session["db"], id: string) {
  const row = isUuid(id)
    ? queryData(await db.from("candidacies").select(fields).eq("id", id).maybeSingle())
    : null;
  if (!row) throw new ApiError(404, "candidacy_not_found", "No encontramos esa Candidatura.");
  return row as unknown as Candidacy;
}

/** Refuses a candidacy that no longer waits for an answer. */
export function requireWaiting({ status }: Candidacy) {
  if (status !== "invited" && status !== "pending") {
    throw new ApiError(409, "candidacy_not_waiting", "Esta Candidatura ya no espera respuesta.");
  }
}

/**
 * Refuses whoever is not on that side of the candidacy. On the Brand's side, the role must also
 * grant the permission.
 */
export async function requireSide(
  { db, userId }: Session,
  candidacy: Candidacy,
  side: Side,
  refusal: () => ApiError,
  permission: Permission = "campaigns.manage",
) {
  if (side === "creator") {
    const creator = queryData(await db.from("creators").select("id").eq("user_id", userId).maybeSingle());
    if (creator?.id !== candidacy.creator_id) throw refusal();
    return;
  }
  const campaign = queryData(
    await db.from("campaigns").select("brand_id").eq("id", candidacy.campaign_id).maybeSingle(),
  );
  const member = campaign && (await findMember(db, campaign.brand_id as string, userId));
  if (!member) throw refusal();
  requirePermission(member, permission);
}

/** Runs a database function that writes only if the candidacy is still as the caller saw it. */
export async function changeCandidacy(name: string, args: Record<string, unknown>) {
  const [{ outcome }] = await callServer<{ outcome: string }>(name, args);
  if (outcome === "changed") throw candidacyChanged();
  return outcome;
}

/** Declines or withdraws a candidacy that waits, and answers with nothing. */
export async function endCandidacy({ id, status }: Candidacy, new_status: "declined" | "withdrawn") {
  await changeCandidacy("end_candidacy", { ended_id: id, seen_status: status, new_status });
  return new Response(null, { status: 204 });
}
