import { z } from "zod";
import { parseInput, readBody, route, wholeBody } from "@/lib/api";
import { type CampaignContext, readCampaign } from "@/lib/brand-campaigns";
import { applyToCampaign, listCandidacies } from "@/lib/applications";
import { requireCreator } from "@/lib/creator";

const body = wholeBody(z.object({ proposed_amount_cents: z.number().nullish() }));
// Its limits depend on the creator's Level and the campaign's Rate card: see apply_to_campaign.
const rules = z.object({ proposed_amount_cents: z.int("Escribe tu Precio en centavos.") });

export const POST = route(async (request, context: CampaignContext) => {
  const { db, creatorId } = await requireCreator(request);
  const campaign = await readCampaign(db, (await context.params).campaignId);
  const { proposed_amount_cents } = parseInput(rules, await readBody(request, body));
  const id = await applyToCampaign(creatorId, campaign.id, proposed_amount_cents);
  const [candidacy] = await listCandidacies(db, creatorId, id);
  return Response.json(candidacy, { status: 201 });
});
