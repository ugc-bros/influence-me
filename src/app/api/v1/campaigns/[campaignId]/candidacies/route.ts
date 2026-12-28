import { z } from "zod";
import { callServer, parseInput, readBody, route, wholeBody } from "@/lib/api";
import { applyToCampaign, listCandidacies } from "@/lib/applications";
import { findMember } from "@/lib/brand";
import { type CampaignContext, campaignNotFound, readCampaign, requireCampaign } from "@/lib/brand-campaigns";
import { requireCreator } from "@/lib/creator";

const body = wholeBody(z.object({ proposed_amount_cents: z.number().nullish() }));
// Its limits depend on the creator's Level and the campaign's Rate card: see apply_to_campaign.
const rules = z.object({ proposed_amount_cents: z.int("Escribe tu Precio en centavos.") });

export const GET = route(async (request, context: CampaignContext) => {
  const { campaign, db, userId } = await requireCampaign(request, context);
  // A Creator with a Candidacy reads the Campaign, but not who else is in it.
  if (!(await findMember(db, campaign.brand_id, userId))) throw campaignNotFound();
  return Response.json({
    candidacies: await callServer("campaign_candidacies", { listed_campaign_id: campaign.id }),
  });
});

export const POST = route(async (request, context: CampaignContext) => {
  const { db, creatorId } = await requireCreator(request);
  const campaign = await readCampaign(db, (await context.params).campaignId);
  const { proposed_amount_cents } = parseInput(rules, await readBody(request, body));
  const id = await applyToCampaign(creatorId, campaign.id, proposed_amount_cents);
  const [candidacy] = await listCandidacies(db, creatorId, id);
  return Response.json(candidacy, { status: 201 });
});
