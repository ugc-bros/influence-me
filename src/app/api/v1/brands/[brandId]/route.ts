import { signDownload } from "@/app/api/storage/storage";
import {
  ApiError,
  changedColumns,
  parseInput,
  queryData,
  readBody,
  route,
  serverData,
  serverDatabase,
  wholeBody,
} from "@/lib/api";
import {
  type BrandContext,
  brandFields,
  onboardingFinished,
  requireBrandMember,
} from "@/lib/brand";
import { brandRules, brandShape } from "@/lib/brand-input";
import { requireBrandLogoFile } from "@/lib/uploads";

const body = wholeBody(brandShape);

type UpdatedBrand = { outcome: string; saved: { logo_file_key: string | null } | null };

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

  const [result] = serverData(
    await serverDatabase().rpc("update_brand", {
      target_brand_id: brandId,
      changes: changedColumns(input),
    }),
  ) as UpdatedBrand[];
  if (result.outcome === "onboarding_finished") throw onboardingFinished();
  if (result.outcome === "invalid_charge_currency") {
    throw new ApiError(
      400,
      "invalid_charge_currency",
      "Una Marca de México cobra en MXN; una de otro país, en USD.",
    );
  }
  if (result.outcome === "brand_not_found" || !result.saved) {
    throw new ApiError(404, "brand_not_found", "No encontramos esa Marca.");
  }
  return Response.json(await withLogoUrl(result.saved));
});
