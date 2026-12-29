import type { z } from "zod";
import { ApiError, queryData, type requireSession } from "@/lib/api";
import { onboardingFinished } from "@/lib/brand";
import type { planRules } from "@/lib/brand-input";
import { type Answers, proposeCampaign } from "@/lib/first-campaign";
import { checkAddOns, currentRateCard } from "@/lib/rate-card";

type Database = Awaited<ReturnType<typeof requireSession>>["db"];

/** The proposed first campaign of a brand, and what it comes from. Saves nothing. */
export async function onboardingProposal(
  db: Database,
  brandId: string,
  changes: z.output<typeof planRules>,
) {
  const [brandRow, answersRow] = await Promise.all([
    db.from("brands").select("name,category,description,onboarding_step").eq("id", brandId).single(),
    db
      .from("brand_onboarding_answers")
      .select("goal,experience,target_age_ranges,target_description")
      .eq("brand_id", brandId)
      .maybeSingle(),
  ]);
  const { onboarding_step, ...brand } = queryData(brandRow)!;
  if (!onboarding_step) throw onboardingFinished();

  const answers = queryData(answersRow);
  if (!answers || Object.values(answers).includes(null)) {
    throw new ApiError(409, "onboarding_incomplete", "Faltan respuestas del onboarding.");
  }

  const card = await currentRateCard();
  checkAddOns(card, changes.add_on_keys ?? []);

  const known = answers as Answers;
  return { brand, answers: known, card, proposal: proposeCampaign(known, card, changes) };
}
