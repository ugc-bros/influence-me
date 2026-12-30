import {
  ApiError,
  callServer,
  parseInput,
  readBody,
  route,
  wholeBody,
} from "@/lib/api";
import { type BrandContext, requireBrandMember } from "@/lib/brand";
import { memberInvitationRules, memberInvitationShape } from "@/lib/brand-input";

const body = wholeBody(memberInvitationShape);

const refusals: Record<string, [number, string]> = {
  brand_not_found: [404, "No encontramos esa Marca."],
  permission_required: [403, "Tu Rol en la Marca no permite esta acción."],
  invalid_role_key: [400, "Ese Rol no existe en esta Marca."],
  role_not_allowed: [403, "No puedes invitar con un Rol que tiene permisos que no tienes."],
  already_member: [409, "Ese correo ya es Miembro de esta Marca."],
  invitation_exists: [409, "Ya hay una invitación pendiente para ese correo."],
  member_limit_reached: [409, "Tu Plan no permite más Miembros ni invitaciones pendientes."],
};

export const GET = route(async (request, context: BrandContext) => {
  const { brandId } = await requireBrandMember(request, context, "members.manage");
  const invitations = await callServer("list_brand_member_invitations", {
    target_brand_id: brandId,
  });
  return Response.json({ invitations });
});

export const POST = route(async (request, context: BrandContext) => {
  const { userId, brandId } = await requireBrandMember(request, context, "members.manage");
  const input = parseInput(memberInvitationRules, await readBody(request, body));

  const [{ outcome, saved }] = await callServer<{ outcome: string; saved: unknown }>(
    "create_brand_member_invitation",
    {
      target_brand_id: brandId,
      actor_user_id: userId,
      target_email: input.email,
      target_role_key: input.role_key,
    },
  );
  if (outcome !== "saved") {
    const [status, message] = refusals[outcome];
    throw new ApiError(status, outcome, message);
  }
  return Response.json(saved, { status: 201 });
});
