import { route } from "@/lib/api";
import { type BrandContext, requireBrandMember } from "@/lib/brand";
import { listCharges } from "@/lib/subscription";

export const GET = route(async (request, context: BrandContext) => {
  const { brandId, db } = await requireBrandMember(request, context);
  return Response.json({ subscription_charges: await listCharges(db, brandId) });
});
