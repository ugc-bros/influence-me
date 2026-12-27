import {
  ApiError,
  parseInput,
  queryData,
  readBody,
  requireSession,
  route,
  serverDatabase,
  wholeBody,
} from "@/lib/api";
import { savedBrand } from "@/lib/brand";
import { newBrandRules, newBrandShape } from "@/lib/brand-input";

const body = wholeBody(newBrandShape);
const refusals: Record<string, [number, string]> = {
  already_creator: [409, "Tu cuenta es de Creadora. Entra con otra para crear una Marca."],
  already_brand_owner: [409, "Ya tienes una Marca en esta cuenta."],
  invalid_referral_code: [400, "Ese código de referido no es válido."],
};

export const POST = route(async (request) => {
  const { userId, db } = await requireSession(request);
  // Read as the caller, so a session that has ended is refused before writing.
  queryData(await db.from("users").select("id").eq("id", userId).single());

  const input = parseInput(newBrandRules, await readBody(request, body));

  const result = await serverDatabase().rpc("create_brand", {
    account_id: userId,
    brand_name: input.name,
    brand_country: input.country,
    brand_currency: input.charge_currency,
    used_referral_code: input.referral_code,
  });
  const [{ outcome, saved }] = savedBrand(result) as { outcome: string; saved: unknown }[];
  if (outcome !== "saved") {
    const [status, message] = refusals[outcome];
    throw new ApiError(status, outcome, message);
  }
  return Response.json(saved, { status: 201 });
});
