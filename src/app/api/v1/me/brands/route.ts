import { queryData, requireSession, route } from "@/lib/api";
import { brandFields } from "@/lib/brand";
import { byName } from "@/lib/catalog";

type Membership = { brand_roles: { key: string }; brands: { id: string; name: string } };

export const GET = route(async (request) => {
  const { userId, db } = await requireSession(request);
  const result = await db
    .from("brand_members")
    .select(`brand_roles(key),brands(${brandFields})`)
    .eq("user_id", userId);
  const memberships = queryData(result) as unknown as Membership[];

  const brands = memberships.map((member) => ({ ...member.brands, role: member.brand_roles.key }));
  return Response.json({ brands: brands.sort(byName) });
});
