import { roleToSave, typesOf, type AccountType, type Me } from "@/lib/account-type";
import { getAmplifyBrowserClient } from "@/lib/amplify-client";
import { callApi } from "@/lib/api-client";

export type LoadedAccount = { me: Me; types: AccountType[]; hasRole: boolean };

/** Reads what the account is, and makes the role that assignments use agree with it. */
export async function loadAccount(userId: string): Promise<LoadedAccount | null> {
  const { data: me } = await callApi<Me>("/api/v1/me");
  if (!me) return null;

  const types = typesOf(me);
  const profiles = getAmplifyBrowserClient()!.from("profiles");
  const saved = await profiles.select("role").eq("id", userId).maybeSingle();
  if (saved.error) return { me, types, hasRole: true };

  const hasRole = saved.data !== null;
  const role = roleToSave(types, saved.data?.role ?? null);
  // A refused write does not hide the options. The next visit tries again.
  if (role && hasRole) await profiles.update({ role }).eq("id", userId);
  if (role && !hasRole) await createRole(userId, me, role);
  return { me, types, hasRole };
}

export async function createRole(userId: string, me: Me, role: AccountType) {
  await getAmplifyBrowserClient()!
    .from("profiles")
    .insert({ id: userId, role, display_name: me.display_name });
}
