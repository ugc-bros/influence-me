import { route } from "@/lib/api";
import { archiveCampaign, type CampaignContext, readCampaign, requireCampaign } from "@/lib/brand-campaigns";

export const POST = route(async (request, context: CampaignContext) => {
  const { campaign, db } = await requireCampaign(request, context, "campaigns.manage");
  await archiveCampaign(campaign);
  return Response.json(await readCampaign(db, campaign.id));
});
