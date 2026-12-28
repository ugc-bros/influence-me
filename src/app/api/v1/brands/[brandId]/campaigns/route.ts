import { callServer, changedColumns, parseInput, readBody, route, wholeBody } from "@/lib/api";
import { type BrandContext, requireBrandMember } from "@/lib/brand";
import { checkNiches, listCampaigns, priceCampaign, readCampaign } from "@/lib/brand-campaigns";
import { campaignShape, newCampaignRules } from "@/lib/campaign-input";

const body = wholeBody(campaignShape);

export const GET = route(async (request, context: BrandContext) => {
  const { brandId, db } = await requireBrandMember(request, context);
  return Response.json({ campaigns: await listCampaigns(db, brandId) });
});

export const POST = route(async (request, context: BrandContext) => {
  const { brandId, userId, db } = await requireBrandMember(request, context, "campaigns.manage");
  const { add_on_keys, ...input } = parseInput(newCampaignRules, await readBody(request, body));
  const addOns = add_on_keys ?? [];
  await checkNiches(input.requirements?.niche_ids);
  const priced = await priceCampaign({
    ...input,
    half_time: input.half_time ?? false,
    add_on_keys: addOns,
  });

  const [{ saved_id }] = await callServer<{ saved_id: string }>("create_campaign", {
    new_campaign: {
      requirements: {},
      visibility: "open",
      brand_bonus_cents: 0,
      ...changedColumns(input),
      ...priced,
      brand_id: brandId,
      created_by: userId,
    },
    new_add_on_keys: addOns,
  });
  return Response.json(await readCampaign(db, saved_id), { status: 201 });
});
