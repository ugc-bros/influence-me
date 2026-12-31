import { route } from "@/lib/api";
import { type BrandContext, requireBrandMember } from "@/lib/brand";
import { pauseSubscription, readSubscription } from "@/lib/subscription";

export const POST = route(async (request, context: BrandContext) => {
  const { brandId, db } = await requireBrandMember(request, context, "subscription.manage");
  await pauseSubscription(brandId);
  return Response.json(await readSubscription(db, brandId));
});
