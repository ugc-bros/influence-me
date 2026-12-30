import { ApiError, callServer, queryData, requireSession, route } from "@/lib/api";
import { isUuid } from "@/lib/brand";

type Context = { params: Promise<{ invitationId: string }> };

const refusals: Record<string, [number, string]> = {
  invitation_not_found: [404, "No encontramos esa invitación."],
  invitation_expired: [409, "Esa invitación ya venció."],
  invitation_not_pending: [409, "Esa invitación ya no está pendiente."],
  already_creator: [409, "Tu cuenta es de Creadora. Entra con otra para unirte a una Marca."],
  already_member: [409, "Ya eres Miembro de esta Marca."],
  already_brand_owner: [409, "Ya tienes una Marca en esta cuenta."],
  member_limit_reached: [409, "El Plan de la Marca no permite más Miembros."],
};

export const POST = route(async (request, context: Context) => {
  const { userId, db } = await requireSession(request);
  // Read as the caller, so a session that has ended is refused before writing.
  queryData(await db.from("users").select("id").eq("id", userId).single());

  const { invitationId } = await context.params;
  if (!isUuid(invitationId)) {
    throw new ApiError(404, "invitation_not_found", refusals.invitation_not_found[1]);
  }

  const [{ outcome, saved }] = await callServer<{ outcome: string; saved: unknown }>(
    "accept_brand_member_invitation",
    {
      account_id: userId,
      target_invitation_id: invitationId,
    },
  );
  if (outcome !== "saved") {
    const [status, message] = refusals[outcome];
    throw new ApiError(status, outcome, message);
  }
  return Response.json(saved, { status: 201 });
});
