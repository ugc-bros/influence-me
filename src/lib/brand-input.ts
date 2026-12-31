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
export const onboardingSteps = [
  "goal",
  "experience",
  "target",
  "website",
  "research",
  "plan",
  "build",
] as const;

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
const step = z.enum(onboardingSteps, "Ese paso no existe.");

const website = "Escribe una dirección web válida, con http:// o https://.";
const websiteAddress = textField(2048, website).pipe(z.url({ protocol: /^https?$/ }));
const category = "Escribe una categoría de hasta 80 caracteres.";
const description = "La descripción lleva hasta 500 caracteres.";
// Its folder and its file are checked by the route, once it knows the Brand.
const logo = "Ese logo no está entre los archivos de tu Marca.";

export const brandShape = z.object({
  name: string,
  website_url: string,
  category: string,
  description: string,
  logo_file_key: string,
  country: string,
  charge_currency: string,
  onboarding_step: string,
});

export const brandRules = z.object({
  name: name.nullish(),
  website_url: erasable(websiteAddress, website),
  category: erasable(textField(80, category), category),
  description: erasable(textField(500, description), description),
  logo_file_key: erasable(textField(200, logo), logo),
  country: country.nullish(),
  charge_currency: currency.nullish(),
  onboarding_step: step.nullish(),
});

// The answers of the onboarding. They can change, but not go back to empty.

const ageRanges = ["18_24", "25_34", "35_44", "45_54", "55_plus"];
const chooseAges = "Elige uno o más rangos de edad de la lista.";

export const onboardingShape = z.object({
  goal: string,
  experience: string,
  target_age_ranges: z.array(z.string().nullable()).nullish(),
  target_description: string,
});

export const onboardingRules = z.object({
  goal: z
    .enum(["paid_ads", "own_channels", "creator_posts", "not_sure"], "Elige un uso de la lista.")
    .nullish(),
  experience: z.enum(["none", "some", "regular"], "Elige una opción de la lista.").nullish(),
  // Stored once each and in order, however they arrive.
  target_age_ranges: z
    .array(z.enum(ageRanges, chooseAges))
    .min(1, chooseAges)
    .transform((chosen) => ageRanges.filter((range) => chosen.includes(range)))
    .nullish(),
  target_description: textField(
    300,
    "Describe a quién le quieres vender, en hasta 300 caracteres.",
  ).nullish(),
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

// The first campaign. In plan every field is optional: one that arrives changes the proposal.

const choices = z.object({
  kind: z.enum(["classic", "canvas"], "Elige UGC clásico o Canvas."),
  slots: z
    .int("Escribe cuántas Creadoras buscas, de 1 a 100.")
    .min(1, "Busca al menos 1 Creadora.")
    .max(100, "Busca hasta 100 Creadoras."),
  min_level: z.enum(["bronze", "silver", "gold"], "Elige un Nivel de la lista."),
  add_on_keys: z.array(z.string(), "Elige Servicios adicionales de la lista."),
});

export const planRules = choices.partial();
export const buildRules = choices;

export const buildShape = z.object({
  kind: string,
  slots: z.number().nullish(),
  min_level: string,
  add_on_keys: z.array(z.string()).nullish(),
});

// Member invitations.

const invitationEmail = "Escribe un correo electrónico válido.";
const invitationRoleKey = "Elige un Rol de la Marca.";

export const memberInvitationShape = z.object({
  email: string,
  role_key: string,
});

export const memberInvitationRules = z.object({
  email: textField(254, invitationEmail)
    .transform((value) => value.toLowerCase())
    .pipe(z.email(invitationEmail)),
  role_key: textField(80, invitationRoleKey),
});

// Brand tax profile. Error messages never repeat what was written.

const companyRfc = /^[A-ZÑ&]{3}([0-9]{6})[A-Z0-9]{2}[0-9A]$/;
const individualRfc = /^[A-ZÑ&]{4}([0-9]{6})[A-Z0-9]{2}[0-9A]$/;
const genericRfcs = ["XAXX010101000", "XEXX010101000"];
export const foreignBrandTaxDefaults = {
  rfc: "XEXX010101000",
  tax_regime: "616",
  cfdi_use: "S01",
} as const;

export const companyTaxRegimes = ["601", "603", "610", "620", "622", "623", "624", "626"];
export const individualTaxRegimes = [
  "605", "606", "607", "608", "610", "611", "612", "614", "615", "616", "621", "625", "626",
];
export const companyCfdiUses = [
  "G01", "G02", "G03", "I01", "I02", "I03", "I04", "I05", "I06", "I07", "I08", "CP01", "S01",
];
export const individualCfdiUses = [
  ...companyCfdiUses,
  "D01", "D02", "D03", "D04", "D05", "D06", "D07", "D08", "D09", "D10", "CN01",
];

const cleanText = (value: string) => value.trim().toWellFormed().normalize("NFC");
const fitsText = (value: string, max: number) => [...value].length <= max && !value.includes("\0");

function isShortDate(value: string) {
  const [year, month, day] = value.match(/../g)!.map(Number);
  return month >= 1 && month <= 12 && day >= 1 && day <= new Date(Date.UTC(2000 + year % 4, month, 0)).getUTCDate();
}

export const brandTaxProfileShape = z.object({
  rfc: string,
  legal_name: string,
  tax_regime: string,
  zip_code: string,
  cfdi_use: string,
});

/** Validation rules for a brand's tax profile, depending on whether the brand is in Mexico. */
export function brandTaxProfileRules(country: string) {
  const inMexico = country === "MX";
  const legalName = string
    .transform((value) => cleanText(value ?? ""))
    .refine(
      (value) => value !== "" && fitsText(value, 300),
      "Escribe la razón social como aparece en tu constancia, de hasta 300 caracteres.",
    );

  if (!inMexico) {
    return z.object({
      rfc: string
        .transform((value) => cleanText(value ?? "").toUpperCase())
        .refine(
          (value) => value === foreignBrandTaxDefaults.rfc,
          "Una Marca extranjera usa el RFC genérico para extranjeros.",
        ),
      legal_name: legalName,
      tax_regime: string
        .transform((value) => cleanText(value ?? ""))
        .refine(
          (value) => value === foreignBrandTaxDefaults.tax_regime,
          "Una Marca extranjera usa el régimen sin obligaciones fiscales (616).",
        ),
      zip_code: string
        .transform((value) => cleanText(value ?? ""))
        .refine(
          (value) => value !== "" && fitsText(value, 20),
          "Escribe el código postal de tu domicilio fiscal, de hasta 20 caracteres.",
        ),
      cfdi_use: string
        .transform((value) => cleanText(value ?? "").toUpperCase())
        .refine(
          (value) => value === foreignBrandTaxDefaults.cfdi_use,
          "Una Marca extranjera usa el uso de CFDI sin efectos fiscales (S01).",
        ),
    });
  }

  return z
    .object({
      rfc: string
        .transform((value) => cleanText(value ?? "").toUpperCase())
        .refine((value) => {
          const date = (value.match(companyRfc) ?? value.match(individualRfc))?.[1];
          return Boolean(date && isShortDate(date) && !genericRfcs.includes(value));
        }, "Escribe el RFC de la Marca, de 12 o 13 caracteres y sin guiones."),
      legal_name: legalName,
      tax_regime: string.transform((value) => cleanText(value ?? "")),
      zip_code: string
        .transform((value) => cleanText(value ?? ""))
        .refine(
          (value) => /^[0-9]{5}$/.test(value),
          "Escribe el código postal del domicilio fiscal, de 5 números.",
        ),
      cfdi_use: string.transform((value) => cleanText(value ?? "").toUpperCase()),
    })
    .superRefine((data, ctx) => {
      const isCompany = data.rfc.length === 12;
      const regimes = isCompany ? companyTaxRegimes : individualTaxRegimes;
      if (!regimes.includes(data.tax_regime)) {
        ctx.addIssue({
          code: "custom",
          path: ["tax_regime"],
          message: isCompany
            ? "Elige un régimen fiscal de persona moral."
            : "Elige un régimen fiscal de persona física.",
        });
      }
      const uses = isCompany ? companyCfdiUses : individualCfdiUses;
      if (!uses.includes(data.cfdi_use)) {
        ctx.addIssue({
          code: "custom",
          path: ["cfdi_use"],
          message: isCompany
            ? "Elige un uso de CFDI válido para persona moral."
            : "Elige un uso de CFDI válido para persona física.",
        });
      }
    });
}
