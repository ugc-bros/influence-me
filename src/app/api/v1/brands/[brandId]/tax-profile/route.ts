import { ApiError, parseInput, readBody, route, serverData, serverDatabase, wholeBody } from "@/lib/api";
import { type BrandContext, requireBrandMember } from "@/lib/brand";
import { brandTaxProfileRules, brandTaxProfileShape } from "@/lib/brand-input";
import { savePrivate } from "@/lib/creator";

const body = wholeBody(brandTaxProfileShape);
const taxFields = "rfc,legal_name,tax_regime,zip_code,cfdi_use";

type SavedBrandTaxProfile = {
  outcome: string;
  country: string | null;
  rfc: string;
  legal_name: string;
  tax_regime: string;
  zip_code: string;
  cfdi_use: string;
};

export const GET = route(async (request, context: BrandContext) => {
  const { brandId } = await requireBrandMember(request, context, "tax_profile.manage");
  const taxes = serverData(
    await serverDatabase().from("brand_tax_profiles").select(taxFields).eq("brand_id", brandId).maybeSingle(),
  );
  if (!taxes) {
    throw new ApiError(404, "tax_profile_not_found", "La Marca todavía no tiene Datos fiscales.");
  }
  return Response.json(taxes);
});

export const PUT = route(async (request, context: BrandContext) => {
  const { brandId } = await requireBrandMember(request, context, "tax_profile.manage");
  const raw = await readBody(request, body);

  const brand = serverData(
    await serverDatabase().from("brands").select("country").eq("id", brandId).maybeSingle(),
  ) as { country: string } | null;
  if (!brand) throw new ApiError(404, "brand_not_found", "No encontramos esa Marca.");

  // Re-validate once if a concurrent PATCH changed the brand between Mexico and another country.
  let country = brand.country;
  for (let attempt = 0; attempt < 2; attempt++) {
    const taxes = parseInput(brandTaxProfileRules(country), raw);
    const { outcome, country: latestCountry, ...saved } = await savePrivate<SavedBrandTaxProfile>(
      "set_brand_tax_profile",
      {
        target_brand_id: brandId,
        expect_mx: country === "MX",
        new_rfc: taxes.rfc,
        new_legal_name: taxes.legal_name,
        new_tax_regime: taxes.tax_regime,
        new_zip_code: taxes.zip_code,
        new_cfdi_use: taxes.cfdi_use,
      },
    );
    if (outcome === "saved") return Response.json(saved);
    if (outcome === "brand_not_found") {
      throw new ApiError(404, "brand_not_found", "No encontramos esa Marca.");
    }
    if (outcome === "country_changed" && latestCountry) {
      country = latestCountry;
      continue;
    }
    throw new Error(`set_brand_tax_profile returned ${outcome}`);
  }

  throw new ApiError(409, "brand_changed", "La Marca cambió de país mientras guardabas. Intenta de nuevo.");
});
