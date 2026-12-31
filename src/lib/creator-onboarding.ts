import { privateDetailsRules, profileRules, socialAccountRules, taxProfileRules } from "./creator-input.ts";

export type Platform = "tiktok" | "instagram" | "youtube" | "facebook";
/** The url is the saved one. An account whose handle was just written has none yet. */
export type Account = { platform: Platform; handle: string; url?: string };
export type Draft = {
  goal: "" | "grow_personal" | "ugc_deals" | "multi_brand"; plan: "" | "starter" | "pro" | "studio"; plan_months: 1 | 6 | 12;
  username: string; display_name: string; country: string; state: string; languages: string[]; tagline: string; bio: string;
  niches: string[]; accounts: Account[];
  details: { legal_first_name: string; legal_last_name: string; birth_date: string; phone: string; city: string };
  taxes: { rfc: string; curp: string; legal_name: string; tax_regime: string; zip_code: string; consent: boolean };
};
/** In English and in Spanish. */
export type Text = [string, string];
export type Errors = Record<string, Text>;
export type Key = keyof typeof stepFields;

/** What each step writes, in the order of the steps. */
const stepFields = {
  focus: ["goal"], profile: ["username", "display_name", "country", "state", "niches"], about: ["tagline", "bio", "languages"],
  accounts: ["accounts"], details: ["details"], taxes: ["taxes"], package: ["plan", "plan_months"],
} satisfies Record<string, (keyof Draft)[]>;

export const stepKeys = Object.keys(stepFields) as Key[];

export const emptyDraft: Draft = {
  goal: "", plan: "", plan_months: 1, username: "", display_name: "", country: "", state: "", languages: ["es"], tagline: "", bio: "", niches: [], accounts: [],
  details: { legal_first_name: "", legal_last_name: "", birth_date: "", phone: "", city: "" },
  taxes: { rfc: "", curp: "", legal_name: "", tax_regime: "", zip_code: "", consent: false },
};

export const platforms: Record<Platform, { name: string; base: string }> = {
  tiktok: { name: "TikTok", base: "tiktok.com/@" },
  instagram: { name: "Instagram", base: "instagram.com/" },
  youtube: { name: "YouTube", base: "youtube.com/@" },
  facebook: { name: "Facebook", base: "facebook.com/" },
};

// Checks. The API's own rules decide. Its messages are in Spanish, so the English ones are here.

const english: Record<string, string> = {
  username: "Use 3 to 30 characters: letters without accents, numbers and underscores.",
  display_name: "Write your name, up to 80 characters.",
  country: "Choose a country from the list.",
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
const underage: Text = ["You need to be at least 18 to be a creator.", "Necesitas tener al menos 18 años para ser Creadora."];

type Rules = { safeParse: (value: unknown) => { error?: { issues: { path: PropertyKey[]; message: string }[] } } };

function check(rules: Rules, value: unknown): Errors {
  const issues = rules.safeParse(value).error?.issues ?? [];
  return Object.fromEntries(issues.map(({ path: [name], message }): [string, Text] => [String(name), [english[String(name)], message]]));
}

export const accountUrl = ({ platform, handle, url }: Account) => url ?? `https://${platforms[platform].base}${handle.trim().replace(/^@/, "")}`;

/** One message per account, by its place in the list. */
function checkAccounts({ accounts }: Draft) {
  const errors: Errors = {};
  const seen = new Set<string>();
  accounts.forEach((account, index) => {
    const { data } = socialAccountRules.safeParse({ ...account, url: accountUrl(account) });
    const key = data && `${data.platform} ${data.handle}`;
    if (!key) errors[index] = ["Write your handle, with no spaces.", "Escribe tu usuario, sin espacios."];
    else if (seen.has(key)) errors[index] = ["This account is already on the list.", "Esta cuenta ya está en la lista."];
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
  if (key === "focus") return draft.goal ? {} : { form: ["Choose one option.", "Elige una opción."] };
  if (key === "package") return draft.plan ? {} : { form: ["Choose a plan, or do it later.", "Elige un plan, o hazlo después."] };
  if (key === "profile") {
    const { username, display_name, country, state } = draft;
    return {
      ...check(profileRules, { username, display_name, country, state }),
      ...(country === "MX" && !state && { state: ["Choose your state.", "Elige tu estado."] as Text }),
      ...(!draft.niches.length && { niches: ["Choose at least one niche.", "Elige al menos un nicho."] as Text }),
    };
  }
  if (key === "about") {
    const { tagline, bio, languages } = draft;
    return check(profileRules, { tagline, bio, languages });
  }
  if (key === "accounts") {
    return draft.accounts.length ? checkAccounts(draft) : { form: ["Add at least one account.", "Agrega al menos una cuenta."] };
  }
  return key === "details" ? checkDetails(draft) : check(taxProfileRules, draft.taxes);
}

/** What keeps the profile of the settings from being saved. It does not have the niches. */
export function profileErrorsOf(draft: Draft): Errors {
  const errors = { ...errorsOf("profile", draft), ...errorsOf("about", draft) };
  delete errors.niches;
  return errors;
}

/** Which steps are complete, from what is already saved. */
export const progress = (saved: Draft): Record<Key, boolean> => ({
  focus: saved.goal !== "",
  profile: saved.username !== "" && saved.country !== "" && (saved.country !== "MX" || saved.state !== "") && saved.niches.length > 0,
  about: saved.tagline !== "" && saved.bio !== "" && saved.languages.length > 0,
  accounts: saved.accounts.length > 0,
  details: saved.details.legal_first_name !== "",
  taxes: saved.taxes.rfc !== "",
  package: saved.plan !== "",
});

/** The steps still to do. Tax details are optional. */
export const missingSteps = (saved: Draft) => stepKeys.filter((key) => key !== "taxes" && !progress(saved)[key]);

/** Where to go after a step: the next one without an answer, or the card, which goes after them all. */
export function nextStep(saved: Draft, index: number) {
  if (!missingSteps(saved).length) return stepKeys.length;
  const next = stepKeys.findIndex((key, i) => i > index && !progress(saved)[key]);
  return next < 0 ? stepKeys.length : next;
}

export const pick = (key: Key, draft: Partial<Draft>): Partial<Draft> =>
  Object.fromEntries(stepFields[key].map((name) => [name, draft[name]]));

export const isField = (key: Key, name: string) => (stepFields[key] as string[]).includes(name);

/** Whether a step has something to save. Consent is asked for every time, so it is not a change. */
export function isChanged(key: Key, draft: Draft, saved: Draft) {
  const text = (value: Draft) => JSON.stringify(pick(key, value), (name, item) => {
    if (name === "consent" || name === "url") return undefined;
    return name === "niches" || name === "languages" ? [...item].sort() : item;
  });
  return text(draft) !== text(saved);
}

/** Why the API refused a step. The message goes to its field; the ones about the whole step, under "form". */
export function refusalOf(key: Key, code: string): Errors {
  if (code === "username_taken") return { username: ["That username is taken. Choose another one.", "Ese usuario ya está ocupado. Elige otro."] };
  if (code === "rfc_taken") {
    return { rfc: ["Another creator already uses this RFC. Check that it is yours.", "Otra Creadora ya usa este RFC. Revisa que sea el tuyo."] };
  }
  if (code === "underage") return { birth_date: underage };
  const form = refusals[code];
  if (form) return { form };
  const field = code.replace("invalid_", "");
  if (code !== field && english[field] && key !== "accounts") return { [field]: [english[field], "Revisa este dato."] };
  return { form: ["We could not save your changes. Please try again.", "No pudimos guardar tus cambios. Inténtalo de nuevo."] };
}

const refusals: Errors = {
  identity_verified: [
    "Your identity is already verified, so your legal name and date of birth cannot change.",
    "Tu identidad ya está validada, así que tu nombre legal y tu fecha de nacimiento no pueden cambiar.",
  ],
  already_creator: ["You already have a creator profile. Reload the page to see it.", "Ya tienes un perfil de Creadora. Recarga la página para verlo."],
  already_brand_member: [
    "This account belongs to a brand. Sign in with another email to create a creator profile.",
    "Esta cuenta es de una marca. Entra con otro correo para crear un perfil de Creadora.",
  ],
  social_account_in_use: [
    "You cannot remove an account where you already published videos for a contract.",
    "No puedes quitar una cuenta en la que ya publicaste videos de un contrato.",
  ],
  unauthenticated: ["Your session has ended. Sign in again to save.", "Tu sesión terminó. Vuelve a entrar para guardar."],
  terms_pending: [
    "Accept the current terms to save. Reload the page to read them.",
    "Acepta los términos vigentes para guardar. Recarga la página para leerlos.",
  ],
};
