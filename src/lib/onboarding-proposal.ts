import type { z } from "zod";
import { ApiError, callServer, queryData, type requireSession } from "@/lib/api";
import { onboardingFinished } from "@/lib/brand";
import type { planRules } from "@/lib/brand-input";
import { type Answers, proposeCampaign, type RateCard } from "@/lib/first-campaign";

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

  const [card] = await callServer<RateCard | undefined>("current_rate_card");
  if (!card) {
    throw new ApiError(404, "rate_card_not_published", "Todavía no hay una Tabla de tarifas vigente.");
  }
  if (changes.add_on_keys?.some((key) => !card.add_ons.some((addOn) => addOn.key === key))) {
    throw new ApiError(400, "invalid_add_on_keys", "Elige Servicios adicionales de la lista.");
  }

  const known = answers as Answers;
  return { brand, answers: known, card, proposal: proposeCampaign(known, card, changes) };
}
