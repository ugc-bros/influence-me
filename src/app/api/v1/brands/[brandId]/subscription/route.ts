import { z } from "zod";
import { ApiError, parseInput, queryData, readBody, route, wholeBody } from "@/lib/api";
import { type BrandContext, requireBrandMember } from "@/lib/brand";
import { readSubscription, subscribe } from "@/lib/subscription";

const body = wholeBody(z.object({
  plan_id: z.string(), term_months: z.number(), currency: z.string(), skip_trial: z.boolean().nullish(),
}));
const rules = z.object({
  plan_id: z.uuid("Ese Plan no existe."),
  term_months: z.literal([1, 6, 12], "Elige un plazo de 1, 6 o 12 meses."),
  currency: z.string(),
  skip_trial: z.boolean().nullish(),
});

export const GET = route(async (request, context: BrandContext) => {
  const { brandId, db } = await requireBrandMember(request, context);
  return Response.json(await readSubscription(db, brandId));
});

export const POST = route(async (request, context: BrandContext) => {
  const { brandId, db } = await requireBrandMember(request, context, "subscription.manage");
  const { currency, skip_trial, ...choice } = parseInput(rules, await readBody(request, body));
  const brand = queryData(await db.from("brands").select("charge_currency").eq("id", brandId).single())!;
  if (currency !== brand.charge_currency) {
    throw new ApiError(400, "invalid_currency", `Esta Marca paga en ${brand.charge_currency}.`);
  }
  await subscribe(brandId, { ...choice, skip_trial: skip_trial ?? false });
  return Response.json(await readSubscription(db, brandId), { status: 201 });
});
