import { callApi } from "@/lib/api-client";
import type { CatalogItem } from "@/lib/catalog";
import { accountUrl, emptyDraft, pick, refusalOf, type Account, type Draft, type Errors, type Key } from "@/lib/creator-onboarding";

type Profile = {
  username: string; display_name: string; country: string | null; state: string | null; languages: string[]; tagline: string | null; bio: string | null;
  niches: CatalogItem[]; social_accounts: Account[];
};
type Nullable<T> = { [Name in keyof T]: T[Name] | null };
type SavedDetails = Nullable<Draft["details"]>;
type SavedTaxes = Nullable<Omit<Draft["taxes"], "consent">>;

const accountsOf = (accounts: Account[]) => accounts.map(({ platform, handle, url }) => ({ platform, handle, url }));

const fromProfile = ({ username, display_name, country, state, languages, tagline, bio, niches, social_accounts }: Profile) => ({
  username, display_name, country: country ?? "", state: state ?? "", languages, tagline: tagline ?? "", bio: bio ?? "",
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

type Answers = Nullable<Pick<Draft, "goal" | "plan" | "plan_months">>;
const fromAnswers = ({ goal, plan, plan_months }: Answers): Partial<Draft> =>
  ({ goal: goal ?? "", plan: plan ?? "", plan_months: plan_months ?? 1 });

export type Loaded = { saved: Draft; niches: CatalogItem[]; code?: undefined } | { code: string };

export async function loadProfile(): Promise<Loaded> {
  const [profile, catalog, details, taxes, answers] = await Promise.all([
    callApi<Profile>("/api/v1/me/creator"), callApi<{ niches: CatalogItem[] }>("/api/v1/niches"),
    callApi<SavedDetails>("/api/v1/me/creator/private-details"), callApi<SavedTaxes>("/api/v1/me/tax-profile"),
    callApi<Answers>("/api/v1/me/creator/onboarding"),
  ]);
  if (!catalog.data) return { code: catalog.code };
  const niches = catalog.data.niches;
  if (profile.code === "not_creator") return { saved: emptyDraft, niches };
  if (!profile.data) return { code: profile.code };
  if (!details.data && details.code !== "private_details_not_found") return { code: details.code };
  if (!taxes.data && taxes.code !== "tax_profile_not_found") return { code: taxes.code };
  if (!answers.data) return { code: answers.code };
  return {
    saved: {
      ...emptyDraft, ...fromProfile(profile.data), ...fromAnswers(answers.data),
      ...(details.data && fromDetails(details.data)), ...(taxes.data && fromTaxes(taxes.data)),
    },
    niches,
  };
}

/** Only the profile, for the settings. */
export async function loadPublicProfile(): Promise<Sent> {
  const { data, code } = await callApi<Profile>("/api/v1/me/creator");
  return code === undefined ? { data: fromProfile(data as Profile) } : { code };
}

type Sent = { data: Partial<Draft>; code?: undefined } | { data?: undefined; code: string };

async function call<T>(path: string, body: object, method: string, read: (data: T) => Partial<Draft>): Promise<Sent> {
  const { data, code } = await callApi<T>(path, body, method).catch(() => ({ data: undefined, code: "internal" }));
  return code === undefined ? { data: read(data as T) } : { code };
}

const identityOf = ({ username, display_name, country, state }: Draft) =>
  ({ username, display_name, country, state: country === "MX" ? state : "" });

/** Saves what the settings show of a profile that already exists. */
export const savePublicProfile = (draft: Draft) =>
  call("/api/v1/me/creator", { ...identityOf(draft), ...pick("about", draft) }, "PATCH", fromProfile);

/** What a step sends, in order. Each request answers its fields as they were stored. */
function requestsOf(key: Key, draft: Draft, before: Draft): (() => Promise<Sent>)[] {
  const isNew = before.username === "";
  const profile = (body: object) => () => call("/api/v1/me/creator", body, isNew ? "POST" : "PATCH", fromProfile);
  const answers = (body: object) => () => call("/api/v1/me/creator/onboarding", body, "PATCH", fromAnswers);
  if (key === "focus") return [answers({ goal: draft.goal })];
  if (key === "package") return [answers({ plan: draft.plan, plan_months: draft.plan_months })];
  if (key === "about") return [profile(pick(key, draft))];
  if (key === "profile") {
    const { niches } = draft;
    const requests = [
      profile(identityOf(draft)),
      () => call("/api/v1/me/creator/niches", { niche_ids: niches }, "PUT", () => ({ niches })),
    ];
    // The goal is asked before there is a profile to keep it. A retry sends it if it is still missing.
    return draft.goal !== before.goal ? [...requests, answers({ goal: draft.goal })] : requests;
  }
  if (key === "accounts") {
    const social_accounts = draft.accounts.map((account) => ({ ...account, url: accountUrl(account) }));
    return [() => call<{ social_accounts: Account[] }>("/api/v1/me/social-accounts", { social_accounts }, "PUT",
      (data) => ({ accounts: accountsOf(data.social_accounts) }))];
  }
  return key === "details"
    ? [() => call("/api/v1/me/creator/private-details", draft.details, "PUT", fromDetails)]
    : [() => call("/api/v1/me/tax-profile", draft.taxes, "PUT", fromTaxes)];
}

/** Saves a step. `saved` has everything the API stored, also when a later request of the step failed. */
export async function saveStep(key: Key, draft: Draft, before: Draft): Promise<{ saved: Partial<Draft>; errors?: Errors }> {
  let saved: Partial<Draft> = {};
  for (const send of requestsOf(key, draft, before)) {
    const { data, code } = await send();
    if (!data) return { saved, errors: refusalOf(key, code) };
    saved = { ...saved, ...data };
  }
  return { saved };
}
