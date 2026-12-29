import { brandRules, countries, newBrandRules } from "./brand-input.ts";
import type { Text } from "./creator-onboarding.ts";

// The form of a brand: what it shows, what it sends and what it says when something fails.

export type Brand = {
  id: string;
  name: string;
  website_url: string | null;
  category: string | null;
  description: string | null;
  country: string;
  charge_currency: string;
  /** Null once the onboarding is finished. */
  onboarding_step: string | null;
  role: string;
};
export type BrandForm = {
  name: string;
  website_url: string;
  category: string;
  description: string;
  country: string;
  referral_code: string;
};
export type FormErrors = Partial<Record<keyof BrandForm | "form", Text>>;

export const emptyForm = (referral_code: string): BrandForm => ({
  name: "",
  website_url: "",
  category: "",
  description: "",
  country: "",
  referral_code,
});

export const formOf = ({ name, website_url, category, description, country }: Brand): BrandForm => ({
  name,
  website_url: website_url ?? "",
  category: category ?? "",
  description: description ?? "",
  country,
  referral_code: "",
});

export const currencyOf = (country: string) => (country === "MX" ? "MXN" : "USD");

/** Changing between Mexico and another country deletes the brand's saved tax details. */
export const clearsTaxProfile = (fromCountry: string, toCountry: string) =>
  Boolean(fromCountry && toCountry && (fromCountry === "MX") !== (toCountry === "MX"));

const names = new Intl.DisplayNames(["en"], { type: "region" });
export const countryName = (code: string) => names.of(code) ?? code;
/** Code and English name, by name. */
export const countryOptions = countries
  .map((code): [string, string] => [code, countryName(code)])
  .sort((a, b) => a[1].localeCompare(b[1], "en"));

/** People write their site without https://. */
export function webAddress(value: string) {
  const address = value.trim();
  return address === "" || address.includes(":") ? address : `https://${address}`;
}

/** What the API receives. */
export function bodyOf(form: BrandForm, isNew: boolean) {
  const { name, category, description, country, referral_code } = form;
  const charge_currency = currencyOf(country);
  return isNew
    ? { name, country, charge_currency, referral_code }
    : {
        name,
        website_url: webAddress(form.website_url),
        category,
        description,
        country,
        charge_currency,
      };
}

/** What the settings show of a brand. The API keeps the fields that are not sent. */
export const settingsBodyOf = ({ name, website_url, description }: BrandForm) =>
  ({ name, website_url: webAddress(website_url), description });

// The API's own rules decide, and its messages are only in Spanish, so each field has one here.
export const messages: FormErrors = {
  name: ["Write the name of your brand, up to 80 characters.", "Escribe el nombre de tu marca, de hasta 80 caracteres."],
  website_url: ["Write a valid web address, such as https://yourbrand.com.", "Escribe una dirección web válida, como https://tumarca.com."],
  category: ["The category can have up to 80 characters.", "La categoría lleva hasta 80 caracteres."],
  description: ["The description can have up to 500 characters.", "La descripción lleva hasta 500 caracteres."],
  country: ["Choose a country.", "Elige un país."],
  referral_code: ["This referral code is not valid. Check it, or leave it empty.", "Este código de referido no es válido. Revísalo o déjalo vacío."],
};

/** What keeps the form from being sent. */
export const errorsOf = (form: BrandForm, isNew: boolean) => errorsIn(bodyOf(form, isNew), isNew);
export const settingsErrorsOf = (form: BrandForm) => errorsIn(settingsBodyOf(form), false);

function errorsIn(body: object, isNew: boolean): FormErrors {
  const result = (isNew ? newBrandRules : brandRules).safeParse(body);
  const fields = result.error?.issues.map(({ path }) => path[0] as keyof BrandForm) ?? [];
  return Object.fromEntries(fields.map((field) => [field, messages[field]]));
}

export const refusals: Record<string, Text> = {
  already_brand_owner: ["This account already has a brand. Reload the page to see it.", "Esta cuenta ya tiene una marca. Recarga la página para verla."],
  already_creator: ["This account is a creator's. Sign in with another email to create a brand.", "Esta cuenta es de creador. Entra con otro correo para crear una marca."],
  permission_required: ["Your role in this brand does not let you change it.", "Tu rol en esta marca no te permite cambiarla."],
  brand_not_found: ["You no longer have access to this brand.", "Ya no tienes acceso a esta marca."],
  unauthenticated: ["Your session has ended. Sign in again to save.", "Tu sesión terminó. Entra de nuevo para guardar."],
  terms_pending: ["Accept the current terms to save. Reload the page to read them.", "Acepta los términos vigentes para guardar. Recarga la página para leerlos."],
};

/** The message for an error code of the API, next to its field when it has one. */
export function refusalOf(code: string): FormErrors {
  const field = code.replace("invalid_", "") as keyof BrandForm;
  if (code !== field && messages[field]) return { [field]: messages[field] };
  return { form: refusals[code] ?? ["We could not save your brand. Please try again.", "No pudimos guardar tu marca. Inténtalo de nuevo."] };
}
