import { appOrigin, route } from "@/lib/api";
import { type BrandContext, requireBrandMember, requireBrandOwner } from "@/lib/brand";
import { noCard, openCardSetup, readCard } from "@/lib/payment-method";

export const GET = route(async (request, context: BrandContext) => {
  const { brandId } = await requireBrandMember(request, context, "subscription.manage");
  const card = await readCard(brandId);
  if (!card) throw noCard(404);
  return Response.json(card);
});

export const POST = route(async (request, context: BrandContext) => {
  const { brandId } = await requireBrandOwner(request, context);
  return Response.json(await openCardSetup(brandId, appOrigin(request)), { status: 201 });
});
