import { ApiError, queryData, requireSession, serverDatabase } from "@/lib/api";
import { byName, type CatalogItem } from "@/lib/catalog";

export type SocialAccount = { id: string; platform: string; handle: string; url: string; verification: string };

type Row = {
  creator_niches: { niches: CatalogItem & { is_active: boolean } }[];
  social_accounts: SocialAccount[];
};

/** What profile() needs from a creators row. */
export const profileFields = "id,username,display_name,country,state,languages,tagline,bio,"
  + "creator_niches(niches(id,key,name,is_active)),social_accounts(id,platform,handle,url,verification),"
  + "status,level,referral_code,has_rfc,academy_certified_at";

/** The profile as its creator sees it. */
export function profile(row: unknown) {
  const { creator_niches, social_accounts, ...creator } = row as Row;
  return {
    ...creator,
    // Inactive niches can no longer be chosen, so sending them back would fail.
    niches: creator_niches.map(({ niches }) => niches).filter((niche) => niche.is_active)
      .map(({ id, key, name }) => ({ id, key, name })).sort(byName),
    social_accounts: sortAccounts(social_accounts),
  };
}

/** By platform and then handle, character by character. */
export function sortAccounts(accounts: SocialAccount[]) {
  const compare = (a: string, b: string) => (a < b ? -1 : a > b ? 1 : 0);
  return accounts.sort((a, b) => compare(a.platform, b.platform) || compare(a.handle, b.handle));
}

/** Like requireSession, for people with a creator profile in any status. */
export async function requireCreator(request: Request) {
  const session = await requireSession(request);
  // Read as the caller, so a session that has ended is refused before writing.
  const creator = queryData(await session.db.from("creators").select("id,level,status").eq("user_id", session.userId).maybeSingle());
  if (!creator) throw new ApiError(403, "not_creator", "Crea tu perfil de Creadora para continuar.");
  return { ...session, creatorId: creator.id as string, creator: creator as { id: string; level: string; status: string } };
}

/** The row of a saved profile, or the reason it could not be saved. */
export function savedProfile(result: { data: unknown; error: { code?: string; message: string } | null }) {
  const { data, error } = result;
  if (error?.code === "23505" && error.message.includes("creators_user_id_key")) {
    throw new ApiError(409, "already_creator", "Ya tienes un perfil de Creadora.");
  }
  if (error?.code === "23505" && error.message.includes("creators_username_key")) {
    throw new ApiError(409, "username_taken", "Ese nombre de usuario ya está tomado. Elige otro.");
  }
  if (error) throw new Error(`Could not save the profile: ${error.code} ${error.message}`);
  return profile(data);
}

/**
 * Runs a server function that receives private or tax data and returns its only row. A failure
 * keeps just the code, because the database's message can repeat the data.
 */
export async function savePrivate<Row>(name: string, args: Record<string, unknown>) {
  const { data, error } = await serverDatabase().rpc(name, args);
  if (error) throw new Error(`${name} failed: ${error.code}`);
  return (data as Row[])[0];
}
