import {
  changedColumns,
  parseInput,
  queryData,
  readBody,
  route,
  serverDatabase,
  wholeBody,
} from "@/lib/api";
import {
  type BrandContext,
  brandFields,
  onboardingFinished,
  requireBrandMember,
  savedBrand,
} from "@/lib/brand";
import { brandRules, brandShape } from "@/lib/brand-input";

const body = wholeBody(brandShape);

export const GET = route(async (request, context: BrandContext) => {
  const { brandId, db } = await requireBrandMember(request, context);
  const brand = await db.from("brands").select(brandFields).eq("id", brandId).single();
  return Response.json(queryData(brand));
});

export const PATCH = route(async (request, context: BrandContext) => {
  const { brandId } = await requireBrandMember(request, context, "brand.manage");
  const input = parseInput(brandRules, await readBody(request, body));

  let update = serverDatabase()
    .from("brands")
    .update({ ...changedColumns(input), updated_at: new Date().toISOString() })
    .eq("id", brandId);
  // Checked by the write itself, so it cannot reopen an onboarding that has just finished.
  if (input.onboarding_step) update = update.not("onboarding_step", "is", null);

  const brand = savedBrand(await update.select(brandFields).maybeSingle());
  if (!brand) throw onboardingFinished();
  return Response.json(brand);
});
