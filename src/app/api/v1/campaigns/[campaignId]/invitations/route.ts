import { z } from "zod";
import { ApiError, callServer, parseInput, readBody, route, wholeBody } from "@/lib/api";
import { type CampaignContext, requireCampaign } from "@/lib/brand-campaigns";
import { readCandidacy } from "@/lib/candidacies";
import { markOverdue } from "@/lib/subscription";

const body = wholeBody(z.object({ creator_id: z.string() }));
const rules = z.object({ creator_id: z.uuid("Esa Creadora no existe.") });

const refusals: Record<string, [status: number, code: string, message: string]> = {
  not_published: [409, "campaign_not_published", "Solo una Campaña publicada recibe Invitaciones."],
  brand_not_active: [409, "brand_not_active", "La Marca tiene que estar activa para invitar."],
  subscription_not_current: [409, "subscription_not_current", "Tu Suscripción no está al corriente."],
  creator_not_found: [404, "creator_not_found", "No encontramos a esa Creadora."],
  below_min_level: [409, "creator_below_min_level", "Esa Creadora no llega al Nivel mínimo de la Campaña."],
  exists: [409, "candidacy_exists", "Esa Creadora ya tiene una Candidatura en esta Campaña."],
  limit_reached: [409, "daily_invitation_limit_reached", "Llegaste al límite diario de Invitaciones de tu Plan."],
};

export const POST = route(async (request, context: CampaignContext) => {
  const { campaign, db, userId } = await requireCampaign(request, context, "campaigns.manage");
  const { creator_id } = parseInput(rules, await readBody(request, body));
  await markOverdue();
  const [{ outcome, candidacy_id }] = await callServer<{ outcome: string; candidacy_id: string }>(
    "invite_creator",
    { invited_campaign_id: campaign.id, invited_creator_id: creator_id, inviting_user_id: userId },
  );
  if (outcome !== "saved") throw new ApiError(...refusals[outcome]);
  return Response.json(await readCandidacy(db, candidacy_id), { status: 201 });
});
