import { brandRules, countries, newBrandRules } from "./brand-input.ts";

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
export type FormErrors = Partial<Record<keyof BrandForm | "form", string>>;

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

// The API's own rules decide, and its messages are in Spanish, so each field has one here.
export const messages: FormErrors = {
  name: "Write the name of your brand, up to 80 characters.",
  website_url: "Write a valid web address, such as https://yourbrand.com.",
  category: "The category can have up to 80 characters.",
  description: "The description can have up to 500 characters.",
  country: "Choose a country.",
  referral_code: "This referral code is not valid. Check it, or leave it empty.",
};

/** What keeps the form from being sent. */
export function errorsOf(form: BrandForm, isNew: boolean): FormErrors {
  const result = (isNew ? newBrandRules : brandRules).safeParse(bodyOf(form, isNew));
  const fields = result.error?.issues.map(({ path }) => path[0] as keyof BrandForm) ?? [];
  return Object.fromEntries(fields.map((field) => [field, messages[field]]));
}

const refusals: Record<string, string> = {
  already_brand_owner: "This account already has a brand. Reload the page to see it.",
  already_creator: "This account is a creator's. Sign in with another email to create a brand.",
  permission_required: "Your role in this brand does not let you change it.",
  brand_not_found: "You no longer have access to this brand.",
  unauthenticated: "Your session has ended. Sign in again to save.",
  terms_pending: "Accept the current terms to save. Reload the page to read them.",
};

/** The message for an error code of the API, next to its field when it has one. */
export function refusalOf(code: string): FormErrors {
  const field = code.replace("invalid_", "") as keyof BrandForm;
  if (code !== field && messages[field]) return { [field]: messages[field] };
  return { form: refusals[code] ?? "We could not save your brand. Please try again." };
}
