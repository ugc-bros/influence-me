import { route } from "@/lib/api";
import { type BrandContext, requireBrandMember } from "@/lib/brand";
import { listContracts } from "@/lib/contracts";

export const GET = route(async (request, context: BrandContext) => {
  const { db, brandId } = await requireBrandMember(request, context);
  return Response.json({ contracts: await listContracts(db, "brand_id", brandId) });
});
