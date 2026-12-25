import { callApi } from "@/lib/api-client";
import type { CatalogItem } from "@/lib/catalog";
import { privateDetailsRules, profileRules, socialAccountRules, taxProfileRules } from "@/lib/creator-input";

export type Platform = "tiktok" | "instagram" | "youtube";
/** The url is the saved one. An account whose handle was just written has none yet. */
export type Account = { platform: Platform; handle: string; url?: string };
export type Draft = {
  username: string; display_name: string; state: string; languages: string[]; tagline: string; bio: string;
  niches: string[]; accounts: Account[];
  details: { legal_first_name: string; legal_last_name: string; birth_date: string; phone: string; city: string };
  taxes: { rfc: string; curp: string; legal_name: string; tax_regime: string; zip_code: string; consent: boolean };
};
export type Errors = Record<string, string>;
export type FieldsProps = { draft: Draft; update: (changes: Partial<Draft>) => void; errors: Errors };
export type Key = keyof typeof stepFields;

/** What each step writes. */
const stepFields = {
  profile: ["username", "display_name"], about: ["tagline", "bio", "state", "languages"],
  niches: ["niches"], accounts: ["accounts"], details: ["details"], taxes: ["taxes"],
} satisfies Record<string, (keyof Draft)[]>;

const emptyDraft: Draft = {
  username: "", display_name: "", state: "", languages: ["es"], tagline: "", bio: "", niches: [], accounts: [],
  details: { legal_first_name: "", legal_last_name: "", birth_date: "", phone: "", city: "" },
  taxes: { rfc: "", curp: "", legal_name: "", tax_regime: "", zip_code: "", consent: false },
};

export const platforms: Record<Platform, { name: string; base: string }> = {
  tiktok: { name: "TikTok", base: "tiktok.com/@" },
  instagram: { name: "Instagram", base: "instagram.com/" },
  youtube: { name: "YouTube", base: "youtube.com/@" },
};

// Checks. The API's own rules decide, and its messages are in Spanish, so each field has one here.

const messages: Errors = {
  username: "Use 3 to 30 characters: letters without accents, numbers and underscores.",
  display_name: "Write your name, up to 80 characters.",
  state: "Choose a state from the list.",
  languages: "Choose languages from the list.",
  tagline: "Your tagline can have up to 90 characters.",
  bio: "Your bio can have up to 300 characters.",
  legal_first_name: "Write your legal first name, up to 100 characters.",
  legal_last_name: "Write your last names, up to 100 characters.",
  birth_date: "Write your date of birth: day, month and year.",
  phone: "Write 10 digits, or a + and the country code if it is not from Mexico.",
  city: "The city can have up to 100 characters.",
  rfc: "Write your personal RFC: 13 characters, no hyphens.",
  curp: "Write your CURP: 18 characters.",
  legal_name: "Write your name as it appears on your tax certificate, up to 300 characters.",
  tax_regime: "Choose a tax regime.",
  zip_code: "Write the 5-digit postal code of your tax address.",
  consent: "Accept this so we can save your tax details.",
};
const underage = "You need to be at least 18 to be a creator.";

type Rules = { safeParse: (value: unknown) => { error?: { issues: { path: PropertyKey[] }[] } } };

function check(rules: Rules, value: unknown): Errors {
  const names = rules.safeParse(value).error?.issues.map(({ path }) => String(path[0])) ?? [];
  return Object.fromEntries(names.map((name) => [name, messages[name]]));
}

const accountUrl = ({ platform, handle, url }: Account) => url ?? `https://${platforms[platform].base}${handle.trim().replace(/^@/, "")}`;

/** One message per account, by its place in the list. */
function checkAccounts({ accounts }: Draft) {
  const errors: Errors = {};
  const seen = new Set<string>();
  accounts.forEach((account, index) => {
    const { data } = socialAccountRules.safeParse({ ...account, url: accountUrl(account) });
    const key = data && `${data.platform} ${data.handle}`;
    if (!key) errors[index] = "Write your handle: up to 30 characters, no spaces.";
    else if (seen.has(key)) errors[index] = "This account is already on the list.";
    else seen.add(key);
  });
  return errors;
}

function checkDetails({ details }: Draft) {
  const errors = check(privateDetailsRules, details);
  const now = new Date();
  const today = now.getFullYear() * 10000 + (now.getMonth() + 1) * 100 + now.getDate();
  if (!errors.birth_date && today - Number(details.birth_date.replaceAll("-", "")) < 180000) errors.birth_date = underage;
  return errors;
}

/** What keeps a step from being saved. */
export function errorsOf(key: Key, draft: Draft): Errors {
  if (key === "profile") return check(profileRules, { username: draft.username, display_name: draft.display_name });
  if (key === "about") {
    const { tagline, bio, state, languages } = draft;
    return check(profileRules, { tagline, bio, state, languages });
  }
  if (key === "niches") return draft.niches.length ? {} : { list: "Choose at least one niche." };
  if (key === "accounts") return draft.accounts.length ? checkAccounts(draft) : { list: "Add at least one account." };
  return key === "details" ? checkDetails(draft) : check(taxProfileRules, draft.taxes);
}

/** Which steps are complete, from what is already saved. */
export const progress = (saved: Draft): Record<Key, boolean> => ({
  profile: saved.username !== "",
  about: saved.tagline !== "" && saved.bio !== "" && saved.state !== "" && saved.languages.length > 0,
  niches: saved.niches.length > 0,
  accounts: saved.accounts.length > 0,
  details: saved.details.legal_first_name !== "",
  taxes: saved.taxes.rfc !== "",
});

const pick = (key: Key, draft: Partial<Draft>): Partial<Draft> =>
  Object.fromEntries(stepFields[key].map((name) => [name, draft[name]]));

/** Whether a step has something to save. Consent is asked for every time, so it is not a change. */
export function isChanged(key: Key, draft: Draft, saved: Draft) {
  const text = (value: Draft) => JSON.stringify(pick(key, value), (name, item) => {
    if (name === "consent" || name === "url") return undefined;
    return name === "niches" || name === "languages" ? [...item].sort() : item;
  });
  return text(draft) !== text(saved);
}

// The API

type Profile = {
  username: string; display_name: string; state: string | null; languages: string[]; tagline: string | null; bio: string | null;
  niches: CatalogItem[]; social_accounts: Account[];
};
type Nullable<T> = { [Name in keyof T]: T[Name] | null };
type SavedDetails = Nullable<Draft["details"]>;
type SavedTaxes = Nullable<Omit<Draft["taxes"], "consent">>;

const accountsOf = (accounts: Account[]) => accounts.map(({ platform, handle, url }) => ({ platform, handle, url }));

const fromProfile = ({ username, display_name, state, languages, tagline, bio, niches, social_accounts }: Profile) => ({
  username, display_name, state: state ?? "", languages, tagline: tagline ?? "", bio: bio ?? "",
  niches: niches.map(({ id }) => id), accounts: accountsOf(social_accounts),
});

const fromDetails = ({ legal_first_name, legal_last_name, birth_date, phone, city }: SavedDetails) => ({
  details: {
    legal_first_name: legal_first_name ?? "", legal_last_name: legal_last_name ?? "", birth_date: birth_date ?? "",
    phone: phone ?? "", city: city ?? "",
  },
});

const fromTaxes = ({ rfc, curp, legal_name, tax_regime, zip_code }: SavedTaxes) => ({
  taxes: {
    rfc: rfc ?? "", curp: curp ?? "", legal_name: legal_name ?? "", tax_regime: tax_regime ?? "", zip_code: zip_code ?? "",
    consent: false,
  },
});

export type Loaded = { saved: Draft; niches: CatalogItem[]; code?: undefined } | { code: string };

export async function loadProfile(): Promise<Loaded> {
  const [profile, catalog, details, taxes] = await Promise.all([
    callApi<Profile>("/api/v1/me/creator"), callApi<{ niches: CatalogItem[] }>("/api/v1/niches"),
    callApi<SavedDetails>("/api/v1/me/creator/private-details"), callApi<SavedTaxes>("/api/v1/me/tax-profile"),
  ]);
  if (!catalog.data) return { code: catalog.code };
  const niches = catalog.data.niches;
  if (profile.code === "not_creator") return { saved: emptyDraft, niches };
  if (!profile.data) return { code: profile.code };
  if (!details.data && details.code !== "private_details_not_found") return { code: details.code };
  if (!taxes.data && taxes.code !== "tax_profile_not_found") return { code: taxes.code };
  return {
    saved: {
      ...emptyDraft, ...fromProfile(profile.data), ...(details.data && fromDetails(details.data)), ...(taxes.data && fromTaxes(taxes.data)),
    },
    niches,
  };
}

/** Sends one step and answers its fields as they were stored. */
async function send(key: Key, draft: Draft, isNew: boolean): Promise<{ data: Partial<Draft>; code?: undefined } | { code: string }> {
  if (key === "profile" || key === "about") {
    const body = { ...pick(key, draft), ...(isNew && { languages: draft.languages }) };
    const { data, code } = await callApi<Profile>("/api/v1/me/creator", body, isNew ? "POST" : "PATCH");
    return data ? { data: fromProfile(data) } : { code };
  }
  if (key === "niches") {
    const { code } = await callApi("/api/v1/me/creator/niches", { niche_ids: draft.niches }, "PUT");
    return code ? { code } : { data: { niches: draft.niches } };
  }
  if (key === "accounts") {
    const accounts = draft.accounts.map((account) => ({ ...account, url: accountUrl(account) }));
    const { data, code } = await callApi<{ social_accounts: Account[] }>("/api/v1/me/social-accounts", { social_accounts: accounts }, "PUT");
    return data ? { data: { accounts: accountsOf(data.social_accounts) } } : { code };
  }
  if (key === "details") {
    const { data, code } = await callApi<SavedDetails>("/api/v1/me/creator/private-details", draft.details, "PUT");
    return data ? { data: fromDetails(data) } : { code };
  }
  const { data, code } = await callApi<SavedTaxes>("/api/v1/me/tax-profile", draft.taxes, "PUT");
  return data ? { data: fromTaxes(data) } : { code };
}

/** The message goes to its field. The ones about the whole step go under "form". */
function refusal(key: Key, code: string): Errors {
  if (code === "username_taken") return { username: "That username is taken. Choose another one." };
  if (code === "rfc_taken") return { rfc: "Another creator already uses this RFC. Check that it is yours." };
  if (code === "underage") return { birth_date: underage };
  if (code === "already_creator") return { form: "You already have a creator profile. Reload the page to see it." };
  if (code === "already_brand_member") return { form: "This account belongs to a brand. Sign in with another email to create a creator profile." };
  if (code === "social_account_in_use") return { form: "You cannot remove an account where you already published videos for a contract." };
  if (code === "unauthenticated") return { form: "Your session has ended. Sign in again to save." };
  if (code === "terms_pending") return { form: "Accept the current terms to save. Reload the page to read them." };
  const field = code.replace("invalid_", "");
  if (code !== field && messages[field] && key !== "accounts") return { [field]: messages[field] };
  return { form: "We could not save this step. Please try again." };
}

/** `fields` are the ones of this step, and `saved` everything the API answered. */
export async function saveStep(key: Key, draft: Draft, isNew: boolean) {
  const result = await send(key, draft, isNew).catch(() => ({ code: "internal" }));
  return "data" in result
    ? { saved: result.data, fields: pick(key, result.data) }
    : { errors: refusal(key, result.code) };
}
