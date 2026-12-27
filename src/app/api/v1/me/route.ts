import { queryData, requireSession, route, serverData, serverDatabase } from "@/lib/api";
import { byName } from "@/lib/catalog";

type Membership = { id: string; name: string; brand_members: { brand_roles: { key: string } }[] };

export const GET = route(async (request) => {
  const { userId, isAdmin, db } = await requireSession(request, { pendingTerms: true });
  // Read as the caller, so a session that has ended is refused.
  const user = queryData(await db.from("users").select("id,email,display_name").eq("id", userId).single());
  // Row policies hide these until the terms are accepted, so the server reads them.
  const server = serverDatabase();
  const [creators, brands] = await Promise.all([
    server.from("creators").select("id").eq("user_id", userId),
    server.from("brands").select("id,name,brand_members!inner(brand_roles!inner(key))")
      .eq("brand_members.user_id", userId),
  ]);
  return Response.json({
    ...user,
    is_creator: serverData(creators)!.length > 0,
    is_admin: isAdmin,
    brands: (serverData(brands) as unknown as Membership[])
      .map(({ id, name, brand_members: [member] }) => ({ id, name, role: member.brand_roles.key })).sort(byName),
  });
});
