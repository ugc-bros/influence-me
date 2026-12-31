import { queryData, route } from "@/lib/api";
import { type BrandContext, requireBrandMember } from "@/lib/brand";

type RoleRow = {
  key: string;
  name: string;
  brand_role_permissions: { permission_key: string }[];
};

const spanish = new Intl.Collator("es");
const byRoleName = (a: { key: string; name: string }, b: { key: string; name: string }) =>
  spanish.compare(a.name, b.name) || (a.key < b.key ? -1 : 1);

export const GET = route(async (request, context: BrandContext) => {
  const { brandId, db } = await requireBrandMember(request, context);
  const rows = queryData(
    await db
      .from("brand_roles")
      .select("key,name,brand_role_permissions(permission_key)")
      .or(`brand_id.is.null,brand_id.eq.${brandId}`),
  ) as unknown as RoleRow[];

  const roles = rows
    .map(({ key, name, brand_role_permissions }) => ({
      key,
      name,
      permissions: brand_role_permissions.map((row) => row.permission_key).sort(),
    }))
    .sort(byRoleName);

  return Response.json({ roles });
});
