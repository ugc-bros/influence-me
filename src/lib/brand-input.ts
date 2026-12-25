import { z } from "zod";
import { textField } from "./text-field.ts";

// What a member writes about their brand. The shape says the type of every field, and the
// rules, what a field accepts and how it is stored. A field that is missing or null did not arrive.

// ISO 3166-1 alpha-2.
export const countries = `
  AD AE AF AG AI AL AM AO AQ AR AS AT AU AW AX AZ BA BB BD BE BF BG BH BI BJ BL BM BN BO BQ
  BR BS BT BV BW BY BZ CA CC CD CF CG CH CI CK CL CM CN CO CR CU CV CW CX CY CZ DE DJ DK DM
  DO DZ EC EE EG EH ER ES ET FI FJ FK FM FO FR GA GB GD GE GF GG GH GI GL GM GN GP GQ GR GS
  GT GU GW GY HK HM HN HR HT HU ID IE IL IM IN IO IQ IR IS IT JE JM JO JP KE KG KH KI KM KN
  KP KR KW KY KZ LA LB LC LI LK LR LS LT LU LV LY MA MC MD ME MF MG MH MK ML MM MN MO MP MQ
  MR MS MT MU MV MW MX MY MZ NA NC NE NF NG NI NL NO NP NR NU NZ OM PA PE PF PG PH PK PL PM
  PN PR PS PT PW PY QA RE RO RS RU RW SA SB SC SD SE SG SH SI SJ SK SL SM SN SO SR SS ST SV
  SX SY SZ TC TD TF TG TH TJ TK TL TM TN TO TR TT TV TW TZ UA UG UM US UY UZ VA VC VE VG VI
  VN VU WF WS YE YT ZA ZM ZW
`
  .trim()
  .split(/\s+/);
const steps = ["goal", "experience", "target", "website", "research", "plan", "build"];

const string = z.string().nullish();
/** Accepts what the rule accepts, or an empty text, which erases the field. */
const erasable = (rule: z.ZodType<string>, message: string) =>
  z
    .string()
    .refine((value) => !value.trim() || rule.safeParse(value).success, message)
    .transform((value) => value.trim() && rule.parse(value))
    .nullish();

const name = textField(80, "Escribe el nombre de la Marca, de hasta 80 caracteres.");
const country = z
  .string()
  .refine((value) => countries.includes(value), "Elige un país de la lista.");
const currency = z.enum(["MXN", "USD"], "Elige MXN o USD.");
const step = z.string().refine((value) => steps.includes(value), "Ese paso no existe.");

const website = "Escribe una dirección web válida, con http:// o https://.";
const websiteAddress = textField(2048, website).pipe(z.url({ protocol: /^https?$/ }));
const category = "Escribe una categoría de hasta 80 caracteres.";

export const brandShape = z.object({
  name: string,
  website_url: string,
  category: string,
  country: string,
  charge_currency: string,
  onboarding_step: string,
});

export const brandRules = z.object({
  name: name.nullish(),
  website_url: erasable(websiteAddress, website),
  category: erasable(textField(80, category), category),
  country: country.nullish(),
  charge_currency: currency.nullish(),
  onboarding_step: step.nullish(),
});

const referral = "Ese código de referido no es válido.";

export const newBrandShape = z.object({
  name: string,
  country: string,
  charge_currency: string,
  referral_code: string,
});

export const newBrandRules = z.object({
  name,
  country,
  charge_currency: currency,
  // An empty code counts as none.
  referral_code: erasable(textField(80, referral), referral).transform(
    (value) => value?.toUpperCase() || null,
  ),
});
