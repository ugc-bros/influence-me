import { callServer, route } from "@/lib/api";
import { type BrandContext, requireBrandMember } from "@/lib/brand";

type BrandMember = {
  user_id: string;
  display_name: string;
  email: string;
  role: { key: string; name: string };
};

const spanish = new Intl.Collator("es");
const byDisplayName = (a: BrandMember, b: BrandMember) =>
  spanish.compare(a.display_name, b.display_name) || (a.user_id < b.user_id ? -1 : 1);

export const GET = route(async (request, context: BrandContext) => {
  const { brandId } = await requireBrandMember(request, context);
  const members = await callServer<BrandMember>("list_brand_members", { target_brand_id: brandId });
  return Response.json({ members: members.sort(byDisplayName) });
});
