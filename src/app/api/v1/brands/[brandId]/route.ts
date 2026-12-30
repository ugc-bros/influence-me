import { signDownload } from "@/app/api/storage/storage";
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
import { requireBrandLogoFile } from "@/lib/uploads";

const body = wholeBody(brandShape);

/** The Brand, with a URL to read its logo that lasts 2 minutes. */
async function withLogoUrl(brand: { logo_file_key: string | null } | null) {
  if (!brand) return brand;
  const logo_url = brand.logo_file_key ? await signDownload(brand.logo_file_key) : null;
  return { ...brand, logo_url };
}

export const GET = route(async (request, context: BrandContext) => {
  const { brandId, db } = await requireBrandMember(request, context);
  const brand = await db.from("brands").select(brandFields).eq("id", brandId).single();
  return Response.json(await withLogoUrl(queryData(brand)));
});

export const PATCH = route(async (request, context: BrandContext) => {
  const { brandId } = await requireBrandMember(request, context, "brand.manage");
  const input = parseInput(brandRules, await readBody(request, body));
  if (input.logo_file_key) await requireBrandLogoFile(brandId, input.logo_file_key);

  let update = serverDatabase()
    .from("brands")
    .update({ ...changedColumns(input), updated_at: new Date().toISOString() })
    .eq("id", brandId);
  // Checked by the write itself, so it cannot reopen an onboarding that has just finished.
  if (input.onboarding_step) update = update.not("onboarding_step", "is", null);

  const brand = savedBrand(await update.select(brandFields).maybeSingle());
  if (!brand) throw onboardingFinished();
  return Response.json(await withLogoUrl(brand));
});
