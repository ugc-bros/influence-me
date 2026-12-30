import { ApiError, callServer, route } from "@/lib/api";
import { isUuid, requireBrandMember } from "@/lib/brand";

type Context = { params: Promise<{ brandId: string; invitationId: string }> };

const refusals: Record<string, [number, string]> = {
  brand_not_found: [404, "No encontramos esa Marca."],
  permission_required: [403, "Tu Rol en la Marca no permite esta acción."],
  invitation_not_found: [404, "No encontramos esa invitación."],
  invitation_expired: [409, "Esa invitación ya venció."],
  invitation_not_pending: [409, "Esa invitación ya no está pendiente."],
};

export const DELETE = route(async (request, context: Context) => {
  const { userId, brandId } = await requireBrandMember(request, context, "members.manage");
  const { invitationId } = await context.params;
  if (!isUuid(invitationId)) {
    throw new ApiError(404, "invitation_not_found", refusals.invitation_not_found[1]);
  }

  const [{ outcome }] = await callServer<{ outcome: string }>("cancel_brand_member_invitation", {
    target_brand_id: brandId,
    actor_user_id: userId,
    target_invitation_id: invitationId,
  });
  if (outcome !== "saved") {
    const [status, message] = refusals[outcome];
    throw new ApiError(status, outcome, message);
  }
  return new Response(null, { status: 204 });
});
