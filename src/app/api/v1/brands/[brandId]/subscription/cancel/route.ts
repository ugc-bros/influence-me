import { route } from "@/lib/api";
import { type BrandContext, requireBrandMember } from "@/lib/brand";
import { cancelSubscription, readSubscription } from "@/lib/subscription";

export const POST = route(async (request, context: BrandContext) => {
  const { brandId, db } = await requireBrandMember(request, context, "subscription.manage");
  await cancelSubscription(brandId);
  return Response.json(await readSubscription(db, brandId));
});
