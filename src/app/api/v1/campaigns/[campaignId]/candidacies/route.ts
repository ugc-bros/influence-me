import { callServer, route } from "@/lib/api";
import { findMember } from "@/lib/brand";
import { type CampaignContext, campaignNotFound, requireCampaign } from "@/lib/brand-campaigns";

export const GET = route(async (request, context: CampaignContext) => {
  const { campaign, db, userId } = await requireCampaign(request, context);
  // A Creator with a Candidacy reads the Campaign, but not who else is in it.
  if (!(await findMember(db, campaign.brand_id, userId))) throw campaignNotFound();
  return Response.json({
    candidacies: await callServer("campaign_candidacies", { listed_campaign_id: campaign.id }),
  });
});
