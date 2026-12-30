import { z } from "zod";
import { countries } from "./brand-input.ts";

// What a creator writes about themselves. Each group has a shape, which says the type of
// every field, and rules, which say what a field accepts and how it is stored.
// Rules run in the order they are written, and the first that fails is the one reported.

export const states = [
  "AGU", "BCN", "BCS", "CAM", "CHH", "CHP", "CMX", "COA", "COL", "DUR", "GRO", "GUA", "HID", "JAL", "MEX", "MIC",
  "MOR", "NAY", "NLE", "OAX", "PUE", "QUE", "ROO", "SIN", "SLP", "SON", "TAB", "TAM", "TLA", "VER", "YUC", "ZAC",
];
export const languages = ["es", "en", "fr", "pt", "de", "it", "ja", "ko", "zh"];
const platforms = ["tiktok", "instagram", "youtube", "facebook"];

// Rules for a field that must arrive need a transform before the refine: Zod ignores the
// errors of an optional field whose key is missing.
const string = z.string().nullish();

/** Trimmed, with composed accents, so an accented letter counts as one character. */
const clean = (value: string) => value.trim().toWellFormed().normalize("NFC");
// Postgres cannot store the null character.
const fits = (value: string, max: number) => [...value].length <= max && !value.includes("\0");

/** Text that may come empty. Missing or null stays that way. */
const optional = (max: number, message: string) =>
  z.string().transform(clean).refine((value) => fits(value, max), message).nullish();
/** Text that must say something. Missing counts as empty. */
const required = (max: number, message: string) =>
  string.transform((value) => clean(value ?? "")).refine((value) => value !== "" && fits(value, max), message);
/** Text that is stored as null when it is missing or empty. */
const emptyAsNull = string.transform((value) => clean(value ?? "") || null);

// Profile. A field that is missing or null did not arrive.

export const profileShape = z.object({
  username: string, display_name: string, country: string, state: string,
  languages: z.array(z.string().nullable()).nullish(), tagline: string, bio: string,
});

const username = z.string().transform((value) => clean(value).toLowerCase()).refine((value) => /^[a-z0-9_]{3,30}$/.test(value),
  "El nombre de usuario lleva de 3 a 30 caracteres: letras sin acento, números y guion bajo.");
export const usernameRules = z.object({ username });

/** Others to try when a username is taken. */
export const usernameIdeas = (taken: string) => ["_ugc", "_mx", "_studio"].map((end) => taken.slice(0, 30 - end.length) + end)
  .filter((idea) => idea !== taken);

export const profileRules = z.object({
  username: username.nullish(),
  display_name: optional(80, "Escribe tu nombre, de hasta 80 caracteres.")
    .refine((value) => value !== "", "Escribe tu nombre, de hasta 80 caracteres."),
  country: z.string().refine((value) => countries.includes(value), "Elige un país de la lista.").nullish(),
  state: z.string().transform(clean)
    .refine((value) => value === "" || states.includes(value), "Elige un estado de la república.").nullish(),
  languages: z.array(z.string().nullable())
    .refine((values) => values.every((value) => value && languages.includes(value)), "Elige idiomas de la lista.")
    .transform((values) => [...new Set(values)]).nullish(),
  tagline: optional(90, "La frase lleva hasta 90 caracteres."),
  bio: optional(300, "La bio lleva hasta 300 caracteres."),
});

// The answers of the onboarding that are not part of the public profile. They can change,
// but not go back to empty. The plan is an interest, not a subscription.

export const onboardingShape = z.object({ goal: string, plan: string, plan_months: z.number().nullish() });

export const onboardingRules = z.object({
  goal: z.enum(["grow_personal", "ugc_deals", "multi_brand"], "Elige un objetivo de la lista.").nullish(),
  plan: z.enum(["starter", "pro", "studio"], "Elige un plan de la lista.").nullish(),
  plan_months: z.literal([1, 6, 12], "Elige 1, 6 o 12 meses.").nullish(),
});

// Niches

export const chooseNiches = "Elige nichos de la lista.";
export const nichesShape = z.object({ niche_ids: z.array(z.string().nullable()).nullish() });
export const nichesRules = z.object({ niche_ids: z.array(z.guid(chooseNiches), chooseNiches) });

// Social accounts

export const socialAccountsShape = z.object({
  social_accounts: z.array(z.object({ platform: string, handle: string, url: string }).nullable()).nullish(),
});

const socialUrl = "Escribe el enlace de tu cuenta: empieza con https:// y lleva hasta 300 caracteres.";

/** The address as it was written, with the characters a URL cannot carry encoded, or null. */
export function httpsAddress(value: string, max = 300) {
  const address = value.trim().toWellFormed()
    .replace(/[^\x21-\x7e]|["<>\\^`{|}]/gu, encodeURIComponent).replace(/^https:/i, "https:");
  const host = address.match(/^https:\/\/([^/?#]+)/)?.[1];
  const valid = host && !host.includes("@") && !/\p{Cc}/u.test(value.trim())
    && !/%(?![0-9a-f]{2})/i.test(address.split("?")[0]) && address.length <= max && URL.canParse(address);
  return valid ? address : null;
}

const handleMessage = "Escribe el @ de tu cuenta, de hasta 30 caracteres (50 en Facebook) y sin espacios.";

export const socialAccountRules = z.object({
  platform: string.transform((value) => value ?? "").refine((value) => platforms.includes(value), "Elige TikTok, Instagram, YouTube o Facebook."),
  // The networks ignore case. Only Facebook allows more than 30 characters. YouTube accepts letters of any alphabet, hyphens and middle dots.
  handle: string.transform((value) => (value ?? "").trim().replace(/^@/, "").toLowerCase().normalize("NFC"))
    .refine((value) => /^[\p{L}\p{M}\p{N}._·-]{1,50}$/u.test(value), handleMessage),
  url: string.transform((value) => httpsAddress(value ?? "")).refine((value) => value !== null, socialUrl),
}).refine(({ platform, handle }) => platform === "facebook" || [...handle].length <= 30, { path: ["handle"], message: handleMessage });

// Private details. The database checks the age, because it knows the business day.

export const birthDate = "Escribe tu fecha de nacimiento: año, mes y día.";

export const privateDetailsShape = z.object({
  legal_first_name: string, legal_last_name: string, birth_date: string, phone: string, city: string,
});

export const privateDetailsRules = z.object({
  legal_first_name: required(100, "Escribe tu nombre legal, de hasta 100 caracteres."),
  legal_last_name: required(100, "Escribe tus apellidos, de hasta 100 caracteres."),
  birth_date: z.iso.date(birthDate).refine((value) => !value.startsWith("0000"), birthDate),
  phone: emptyAsNull.transform((value) => value && value.replace(/[ ().-]/g, ""))
    .refine((value) => value === null || /^([0-9]{10}|\+[1-9][0-9]{7,14})$/.test(value),
      "Escribe tu teléfono a 10 dígitos, o con + y su lada si no es de México."),
  city: emptyAsNull.refine((value) => value === null || fits(value, 100), "La ciudad lleva hasta 100 caracteres."),
});

// Tax profile. The messages never repeat what was written.

const rfc = /^[A-ZÑ&]{4}([0-9]{6})[A-Z0-9]{2}[0-9A]$/; // a person's; a company's has 12 characters
const curp = /^[A-Z][AEIOUX][A-Z]{2}([0-9]{6})[HMX]([A-Z]{2})[B-DF-HJ-NP-TV-Z]{3}[A-Z0-9][0-9]$/;
// The tax authority's own, for people without one or from abroad. They belong to nobody.
const genericRfcs = ["XAXX010101000", "XEXX010101000"];
// Where the person was born. NE is abroad.
const curpStates = [
  "AS", "BC", "BS", "CC", "CH", "CL", "CM", "CS", "DF", "DG", "GR", "GT", "HG", "JC", "MC", "MN", "MS",
  "NE", "NL", "NT", "OC", "PL", "QR", "QT", "SL", "SP", "SR", "TC", "TL", "TS", "VZ", "YN", "ZS",
];
// The ones a person can have, with their official key.
const taxRegimes = ["605", "606", "607", "608", "610", "611", "612", "614", "615", "616", "621", "625", "626"];

/** Whether YYMMDD is a day that exists. */
function isShortDate(value: string) {
  const [year, month, day] = value.match(/../g)!.map(Number);
  // Every fourth year is a leap year in both centuries a two-digit year can mean.
  return month >= 1 && month <= 12 && day >= 1 && day <= new Date(Date.UTC(2000 + year % 4, month, 0)).getUTCDate();
}

export const taxProfileShape = z.object({
  consent: z.boolean().nullish(), rfc: string, curp: string, legal_name: string, tax_regime: string, zip_code: string,
});

export const taxProfileRules = z.object({
  consent: z.literal(true, "Acepta que tratemos tus Datos fiscales para guardarlos."),
  rfc: string.transform((value) => clean(value ?? "").toUpperCase()).refine((value) => {
    const date = value.match(rfc)?.[1];
    return date && isShortDate(date) && !genericRfcs.includes(value);
  }, "Escribe tu RFC de persona física, de 13 caracteres y sin guiones."),
  curp: emptyAsNull.transform((value) => value && value.toUpperCase()).refine((value) => {
    if (value === null) return true;
    const [, date, state] = value.match(curp) ?? [];
    return date && isShortDate(date) && curpStates.includes(state);
  }, "Escribe tu CURP, de 18 caracteres."),
  legal_name: required(300, "Escribe tu nombre como aparece en tu constancia, de hasta 300 caracteres."),
  tax_regime: string.transform((value) => clean(value ?? ""))
    .refine((value) => taxRegimes.includes(value), "Elige un régimen fiscal de persona física."),
  zip_code: string.transform((value) => clean(value ?? ""))
    .refine((value) => /^[0-9]{5}$/.test(value), "Escribe el código postal de tu domicilio fiscal, de 5 números."),
});
