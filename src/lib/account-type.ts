export type AccountType = "creator" | "brand";

/** What GET /api/v1/me says about the person. */
export type Me = {
  display_name: string;
  is_creator: boolean;
  is_admin: boolean;
  brands: { id: string; name: string; role: string }[];
};

/** None until the person creates a profile. Both only if they were created at the same instant. */
export function typesOf({ is_creator, brands }: Me): AccountType[] {
  const types: AccountType[] = [];
  if (is_creator) types.push("creator");
  if (brands.length) types.push("brand");
  return types;
}

/** Where the account works. Without a type yet, /login asks for it. */
export function workspacePath([type]: AccountType[]) {
  return type ? `/app/${type}` : "/login";
}

/** The role to store in `profiles`, or undefined when the stored one is already right. */
export function roleToSave(types: AccountType[], saved: AccountType | null) {
  return saved && types.includes(saved) ? undefined : types[0];
}
