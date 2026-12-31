import { ApiError, queryData, requireSession, serverData, serverDatabase } from "@/lib/api";

export const brandFields =
  "id,name,website_url,category,description,logo_file_key,country,charge_currency,onboarding_step,status";

export type BrandContext = { params: Promise<{ brandId: string }> };
export type Permission =
  | "brand.manage"
  | "tax_profile.manage"
  | "members.manage"
  | "subscription.manage"
  | "campaigns.manage"
  | "contracts.sign";

type Database = Awaited<ReturnType<typeof requireSession>>["db"];
type Member = { brand_roles: { brand_role_permissions: { permission_key: string }[] } };

/**
 * Like requireSession, for members of the brand in the path. With a permission, their role must
 * grant it. Someone else's brand looks the same as a missing one.
 */
export async function requireBrandMember(
  request: Request,
  context: BrandContext,
  permission?: Permission,
) {
  const session = await requireSession(request);
  const { brandId } = await context.params;
  // Read as the caller, so a session that has ended is refused before writing.
  const member = isUuid(brandId) ? await findMember(session.db, brandId, session.userId) : null;
  if (!member) {
    throw new ApiError(404, "brand_not_found", "No encontramos esa Marca.");
  }

  if (permission) requirePermission(member, permission);

  return { ...session, brandId };
}

/** Like requireBrandMember, for the owner alone. No permission says who the owner is, so it checks the Role. */
export async function requireBrandOwner(request: Request, context: BrandContext) {
  const session = await requireBrandMember(request, context);
  const owner = serverData(await serverDatabase().from("brand_members").select("brand_roles!inner(key)")
    .eq("brand_id", session.brandId).eq("user_id", session.userId)
    .eq("brand_roles.key", "owner").is("brand_roles.brand_id", null).maybeSingle());
  if (!owner) throw new ApiError(403, "permission_required", "Solo la persona dueña de la Marca puede hacer esto.");
  return session;
}

/** Refuses whoever is not a member, or whose role does not grant the permission. */
export function requirePermission(member: Member | null, permission: Permission) {
  const granted = member?.brand_roles.brand_role_permissions.map((row) => row.permission_key);
  if (!granted?.includes(permission)) {
    throw new ApiError(403, "permission_required", "Tu Rol en la Marca no permite esta acción.");
  }
}

export async function findMember(db: Database, brandId: string, userId: string) {
  const member = await db
    .from("brand_members")
    .select("brand_roles(brand_role_permissions(permission_key))")
    .eq("brand_id", brandId)
    .eq("user_id", userId)
    .maybeSingle();
  return queryData(member) as unknown as Member | null;
}

/** The onboarding happens once. After it, neither its step nor its answers change. */
export const onboardingFinished = () =>
  new ApiError(409, "onboarding_finished", "La Marca ya terminó su onboarding.");

export const isUuid = (value: string) => /^[0-9a-f]{8}(-[0-9a-f]{4}){3}-[0-9a-f]{12}$/i.test(value);

type Result<T> = { data: T; error: { code?: string; message: string } | null };

/** The data of a write to brands. The database checks that the currency is the country's. */
export function savedBrand<T>(result: Result<T>) {
  const { error } = result;
  if (error?.code === "23514" && error.message.includes("brands_currency_matches_country")) {
    throw new ApiError(
      400,
      "invalid_charge_currency",
      "Una Marca de México cobra en MXN; una de otro país, en USD.",
    );
  }
  return serverData(result);
}
