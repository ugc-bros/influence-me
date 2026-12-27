import { callServer, parseInput, readBody, route, wholeBody } from "@/lib/api";
import { getBedrockModel } from "@/lib/aws-bedrock";
import { type BrandContext, onboardingFinished, requireBrandMember } from "@/lib/brand";
import { buildRules, buildShape } from "@/lib/brand-input";
import { writeCampaign } from "@/lib/first-campaign";
import { onboardingProposal } from "@/lib/onboarding-proposal";

const body = wholeBody(buildShape);

export const POST = route(async (request, context: BrandContext) => {
  const { brandId, userId, db } = await requireBrandMember(request, context, "brand.manage");
  const input = parseInput(buildRules, await readBody(request, body));
  const { brand, answers, card, proposal } = await onboardingProposal(db, brandId, input);

  // The local stack never calls the AI.
  const hosted = process.env.AMPLIFY_BACKEND_URL?.startsWith("https://");
  const { title, brief } = await writeCampaign(
    { brand, answers, kind: proposal.kind },
    hosted ? getBedrockModel() : null,
  );

  const [{ outcome, saved }] = await callServer<{ outcome: string; saved: unknown }>(
    "build_first_campaign",
    {
      built_brand_id: brandId,
      account_id: userId,
      new_kind: proposal.kind,
      new_slots: proposal.slots,
      new_min_level: proposal.min_level,
      new_add_on_keys: proposal.add_on_keys,
      used_rate_card_id: card.id,
      new_offered_amount_cents: proposal.offered_amount_cents,
      new_title: title,
      new_brief: brief,
    },
  );
  if (outcome === "onboarding_finished") throw onboardingFinished();
  return Response.json(saved, { status: 201 });
});
