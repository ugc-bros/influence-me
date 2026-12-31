import { ApiError, parseInput, queryData, readBody, route, wholeBody } from "@/lib/api";
import { requireCreator, savePrivate } from "@/lib/creator";
import { birthDate, privateDetailsRules, privateDetailsShape } from "@/lib/creator-input";

const body = wholeBody(privateDetailsShape);

export const GET = route(async (request) => {
  const { creatorId, db } = await requireCreator(request);
  const details = queryData(await db.from("creator_private_details")
    .select("legal_first_name,legal_last_name,birth_date,phone,city").eq("creator_id", creatorId).maybeSingle());
  if (!details) throw new ApiError(404, "private_details_not_found", "Todavía no das tus datos privados.");
  return Response.json(details);
});

export const PUT = route(async (request) => {
  const { creatorId } = await requireCreator(request);
  const details = parseInput(privateDetailsRules, await readBody(request, body));
  const { outcome } = await savePrivate<{ outcome: string }>("set_creator_private_details", {
    profile_id: creatorId, first_name: details.legal_first_name, last_name: details.legal_last_name,
    born_on: details.birth_date, new_phone: details.phone, new_city: details.city,
  });
  if (outcome === "invalid_birth_date") throw new ApiError(400, "invalid_birth_date", birthDate);
  if (outcome === "identity_verified") {
    throw new ApiError(409, "identity_verified", "Tu identidad ya está validada: tu nombre legal y tu fecha de nacimiento no cambian.");
  }
  if (outcome === "underage") {
    throw new ApiError(400, "underage", "Para ser Creadora necesitas tener 18 años cumplidos.");
  }
  return Response.json(details);
});
