import { callServer, parseInput, queryData, readBody, route, wholeBody } from "@/lib/api";
import { type BrandContext, onboardingFinished, requireBrandMember } from "@/lib/brand";
import { onboardingRules, onboardingShape } from "@/lib/brand-input";

const body = wholeBody(onboardingShape);
const unanswered = {
  goal: null,
  experience: null,
  target_age_ranges: null,
  target_description: null,
  campaign_id: null,
};

export const GET = route(async (request, context: BrandContext) => {
  const { brandId, db } = await requireBrandMember(request, context);
  const answers = await db
    .from("brand_onboarding_answers")
    .select("goal,experience,target_age_ranges,target_description,campaign_id")
    .eq("brand_id", brandId)
    .maybeSingle();
  return Response.json(queryData(answers) ?? unanswered);
});

export const PATCH = route(async (request, context: BrandContext) => {
  const { brandId } = await requireBrandMember(request, context, "brand.manage");
  const input = parseInput(onboardingRules, await readBody(request, body));

  const [{ outcome, saved }] = await callServer<{ outcome: string; saved: unknown }>(
    "set_brand_onboarding_answers",
    {
      changed_brand_id: brandId,
      new_goal: input.goal ?? null,
      new_experience: input.experience ?? null,
      new_target_age_ranges: input.target_age_ranges ?? null,
      new_target_description: input.target_description ?? null,
    },
  );
  if (outcome === "onboarding_finished") throw onboardingFinished();
  return Response.json(saved);
});
