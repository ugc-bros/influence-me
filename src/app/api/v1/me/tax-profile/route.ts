import { ApiError, parseInput, queryData, readBody, route, wholeBody } from "@/lib/api";
import { requireCreator, savePrivate } from "@/lib/creator";
import { taxProfileRules, taxProfileShape } from "@/lib/creator-input";

const body = wholeBody(taxProfileShape);

export const GET = route(async (request) => {
  const { creatorId, db } = await requireCreator(request);
  const taxes = queryData(await db.from("creator_tax_profiles")
    .select("rfc,curp,legal_name,tax_regime,zip_code,consented_at").eq("creator_id", creatorId).maybeSingle());
  if (!taxes) throw new ApiError(404, "tax_profile_not_found", "Todavía no nos das tus Datos fiscales.");
  return Response.json(taxes);
});

export const PUT = route(async (request) => {
  const { creatorId } = await requireCreator(request);
  const taxes = parseInput(taxProfileRules, await readBody(request, body));
  const { outcome, ...saved } = await savePrivate<{ outcome: string }>("set_creator_tax_profile", {
    profile_id: creatorId, new_rfc: taxes.rfc, new_curp: taxes.curp, new_legal_name: taxes.legal_name,
    new_tax_regime: taxes.tax_regime, new_zip_code: taxes.zip_code,
  });
  if (outcome === "rfc_taken") {
    throw new ApiError(409, "rfc_taken", "Ese RFC ya lo usa otra Creadora. Revisa que sea el tuyo.");
  }
  return Response.json(saved);
});
