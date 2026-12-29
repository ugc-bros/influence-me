import { parseInput, route } from "@/lib/api";
import { type BrandContext, requireBrandMember } from "@/lib/brand";
import { planRules } from "@/lib/brand-input";
import { onboardingProposal } from "@/lib/onboarding-proposal";

export const GET = route(async (request, context: BrandContext) => {
  const { brandId, db } = await requireBrandMember(request, context, "brand.manage");
  const query = new URL(request.url).searchParams;
  const changes = parseInput(planRules, {
    kind: query.get("kind") ?? undefined,
    slots: query.has("slots") ? Number(query.get("slots")) : undefined,
    min_level: query.get("min_level") ?? undefined,
    // Separated by commas. An empty one asks for none.
    add_on_keys: query.get("add_on_keys")?.split(",").filter(Boolean),
  });
  const { card, proposal } = await onboardingProposal(db, brandId, changes);
  return Response.json({ ...proposal, available_add_ons: card.add_ons });
});
