import { callServer, changedColumns, parseInput, readBody, route, wholeBody } from "@/lib/api";
import {
  type CampaignContext,
  campaignNotDraft,
  checkNiches,
  priceCampaign,
  readCampaign,
  requireCampaign,
} from "@/lib/brand-campaigns";
import { campaignRules, campaignShape } from "@/lib/campaign-input";

const body = wholeBody(campaignShape);

export const GET = route(async (request, context: CampaignContext) =>
  Response.json((await requireCampaign(request, context)).campaign),
);

export const PATCH = route(async (request, context: CampaignContext) => {
  const { campaign, db } = await requireCampaign(request, context, "campaigns.manage");
  const { add_on_keys, ...input } = parseInput(campaignRules, await readBody(request, body));
  if (campaign.status !== "draft") throw campaignNotDraft();
  await checkNiches(input.requirements?.niche_ids);

  const terms = {
    kind: input.kind ?? campaign.kind,
    min_level: input.min_level ?? campaign.min_level,
    half_time: input.half_time ?? campaign.half_time,
  };
  const newTerms =
    terms.kind !== campaign.kind ||
    terms.min_level !== campaign.min_level ||
    terms.half_time !== campaign.half_time;
  // Together, so that two edits at once cannot leave a rate that belongs to other terms. A change
  // that does not touch the price keeps the Rate card that the campaign was built with.
  const repriced = newTerms || input.offered_amount_cents != null || add_on_keys != null;
  const addOns = add_on_keys ?? campaign.add_on_keys;
  const priced = repriced && (await priceCampaign({
    ...terms,
    // Other terms start from their own standard price.
    offered_amount_cents: input.offered_amount_cents ?? (newTerms ? null : campaign.offered_amount_cents),
    add_on_keys: addOns,
  }));

  const [{ outcome }] = await callServer<{ outcome: string }>("update_draft_campaign", {
    edited_id: campaign.id,
    changes: { ...changedColumns(input), ...priced },
    new_add_on_keys: repriced ? addOns : null,
  });
  if (outcome === "not_draft") throw campaignNotDraft();
  return Response.json(await readCampaign(db, campaign.id));
});
