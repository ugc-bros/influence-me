import {
  changedColumns,
  parseInput,
  queryData,
  readBody,
  route,
  serverDatabase,
  wholeBody,
} from "@/lib/api";
import { type BrandContext, brandFields, requireBrandMember, savedBrand } from "@/lib/brand";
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

  const brand = await serverDatabase()
    .from("brands")
    .update({ ...changedColumns(input), updated_at: new Date().toISOString() })
    .eq("id", brandId)
    .select(brandFields)
    .single();
  return Response.json(savedBrand(brand));
});
