import { messages as brandMessages, refusalOf as brandRefusal, refusals, webAddress } from "./brand-form.ts";
import { brandRules, onboardingRules, onboardingSteps, planRules } from "./brand-input.ts";
import type { Text } from "./creator-onboarding.ts";
import type { Choices, proposeCampaign, RateCard } from "./first-campaign.ts";

// The questions of the brand's onboarding: what they ask, what they send and where they resume.

/** What the brand answers before the proposal. */
export type Draft = {
  goal: string;
  experience: string;
  target_age_ranges: string[];
  target_description: string;
  name: string;
  website_url: string;
  category: string;
  description: string;
};
export type Errors = Partial<Record<keyof Draft | "form", Text>>;
type Nullable<T> = { [Name in keyof T]?: T[Name] | null };

export const options = {
  goal: [
    ["paid_ads", ["In paid ads", "En anuncios pagados"]],
    ["own_channels", ["On our own social accounts or website", "En nuestras redes o sitio web"]],
    ["creator_posts", ["Creators will post them", "Los publicarán los creadores"]],
    ["not_sure", ["Not sure yet", "Aún no lo sé"]],
  ],
  experience: [
    ["none", ["Never", "Nunca"]],
    ["some", ["A few times", "Algunas veces"]],
    ["regular", ["Often", "Seguido"]],
  ],
  target_age_ranges: [
    ["18_24", ["18–24", "18–24"]],
    ["25_34", ["25–34", "25–34"]],
    ["35_44", ["35–44", "35–44"]],
    ["45_54", ["45–54", "45–54"]],
    ["55_plus", ["55+", "55+"]],
  ],
} satisfies Record<string, [string, Text][]>;

export type Key = "goal" | "experience" | "target" | "website" | "research";
type Step = { key: Key; name: Text; title: Text; text: Text; fields: (keyof Draft)[] };

export const steps: (Step & { optional?: boolean })[] = [
  {
    key: "goal",
    name: ["Goal", "Objetivo"],
    title: ["Where will you use the videos?", "¿Dónde usarás los videos?"],
    text: ["It helps us suggest the right kind of campaign.", "Nos ayuda a sugerirte el tipo de campaña adecuado."],
    fields: ["goal"],
  },
  {
    key: "experience",
    name: ["Experience", "Experiencia"],
    title: ["Have you worked with creators before?", "¿Ya has trabajado con creadores?"],
    text: ["It helps us suggest how many creators to start with.", "Nos ayuda a sugerirte con cuántos creadores empezar."],
    fields: ["experience"],
  },
  {
    key: "target",
    name: ["Target", "Público"],
    title: ["Who do you want to sell to?", "¿A quién le quieres vender?"],
    text: ["Creators will use it to speak to the right people.", "Los creadores lo usarán para hablarles a las personas correctas."],
    fields: ["target_age_ranges", "target_description"],
  },
  {
    key: "website",
    name: ["Website", "Sitio web"],
    title: ["Do you have a website?", "¿Tienes un sitio web?"],
    text: ["Creators can visit it to get to know your products.", "Los creadores pueden visitarlo para conocer tus productos."],
    fields: ["website_url"],
    optional: true,
  },
  {
    key: "research",
    name: ["Brand details", "Datos de tu marca"],
    title: ["Tell creators about your brand", "Cuéntales a los creadores sobre tu marca"],
    text: ["You can change these details later in your brand profile.", "Puedes cambiar estos datos después en el perfil de tu marca."],
    fields: ["name", "website_url", "category", "description"],
    optional: true,
  },
];

/** Where the questions end and the proposal shows. */
export const planIndex = steps.length;

export const draftOf = (saved: Nullable<Draft>): Draft => ({
  goal: saved.goal ?? "",
  experience: saved.experience ?? "",
  target_age_ranges: saved.target_age_ranges ?? [],
  target_description: saved.target_description ?? "",
  name: saved.name ?? "",
  website_url: saved.website_url ?? "",
  category: saved.category ?? "",
  description: saved.description ?? "",
});

/** The furthest step the brand has reached. `build` shows in the same place as `plan`. */
export const reachedIndex = (step: string) =>
  Math.min(
    onboardingSteps.findIndex((key) => key === step),
    planIndex,
  );

/** The step to open: the one it reached, unless an earlier required answer is missing. */
export function resumeIndex(step: string, saved: Draft) {
  const missing = steps.findIndex(({ key, optional }) => !optional && hasErrors(key, saved));
  return missing < 0 ? reachedIndex(step) : Math.min(missing, reachedIndex(step));
}

const stepOf = (key: Key) => steps.find((step) => step.key === key)!;

/** What a step sends to the API. */
export function bodyOf(key: Key, draft: Draft): Partial<Draft> {
  const values = { ...draft, website_url: webAddress(draft.website_url) };
  return Object.fromEntries(stepOf(key).fields.map((field) => [field, values[field]]));
}

/** Whether a step has something to save. The order in which ages were chosen does not count. */
export function isChanged(key: Key, draft: Draft, saved: Draft) {
  const text = (value: Draft) =>
    JSON.stringify(
      bodyOf(key, { ...value, target_age_ranges: value.target_age_ranges.toSorted() }),
    );
  return text(draft) !== text(saved);
}

// The API's own rules decide, and its messages are only in Spanish, so each field has one here.
const messages: Errors = {
  goal: ["Choose where you will use the videos.", "Elige dónde usarás los videos."],
  experience: ["Choose one option.", "Elige una opción."],
  target_age_ranges: ["Choose at least one age range.", "Elige al menos un rango de edad."],
  target_description: ["Describe your customers, in up to 300 characters.", "Describe a tus clientes, en hasta 300 caracteres."],
  name: brandMessages.name,
  website_url: brandMessages.website_url,
  category: brandMessages.category,
  description: brandMessages.description,
};

/** The answers and the data of the brand are saved in different places. */
export const isAnswer = (key: Key) => !stepOf(key).optional;

/** What keeps a step from being saved. */
export function errorsOf(key: Key, draft: Draft): Errors {
  const rules = isAnswer(key) ? onboardingRules : brandRules;
  const issues = rules.safeParse(bodyOf(key, draft)).error?.issues ?? [];
  const fields = issues.map(({ path }) => path[0] as keyof Draft);
  return Object.fromEntries(fields.map((field) => [field, messages[field]]));
}

const hasErrors = (key: Key, draft: Draft) => Object.keys(errorsOf(key, draft)).length > 0;

/** The message for an error code of the API, next to its field when this step has it. */
export function refusalOf(key: Key, code: string): Errors {
  const field = stepOf(key).fields.find((name) => code === `invalid_${name}`);
  return field ? { [field]: messages[field] } : { form: brandRefusal(code).form ?? fallback };
}
const fallback: Text = ["We could not save this step. Please try again.", "No pudimos guardar este paso. Inténtalo de nuevo."];

// The proposal of the first campaign, which `plan` calculates and `build` creates.

export type Proposal = ReturnType<typeof proposeCampaign> & { available_add_ons: RateCard["add_ons"] };
export type FirstCampaign = Choices & { id: string; title: string; brief: string; offered_amount_cents: number };
/** Only what the brand changed: the API keeps proposing the rest. */
export type Changes = Partial<Choices>;

export const kinds: Record<Choices["kind"], { name: Text; text: Text }> = {
  classic: {
    name: ["Classic UGC", "UGC clásico"],
    text: ["Each creator records videos for your brand to use.", "Cada creador graba videos para que los use tu marca."],
  },
  canvas: {
    name: ["Canvas", "Canvas"],
    text: ["Each creator publishes videos on their own accounts for a month.", "Cada creador publica videos en sus propias cuentas durante un mes."],
  },
};
export const levels: Record<Choices["min_level"], string> = { bronze: "Bronze", silver: "Silver", gold: "Gold" };

const addOnNames: Record<string, Text> = {
  paid_ads_3m: ["Paid ads for 3 months", "Anuncios pagados por 3 meses"],
  paid_ads_perpetual: ["Paid ads with no end date", "Anuncios pagados sin fecha de fin"],
  raw_footage: ["Raw footage", "Material en bruto"],
  rush_72h: ["Delivery in 72 hours", "Entrega en 72 horas"],
  exclusivity_30d: ["30-day exclusivity", "Exclusividad de 30 días"],
  scarce_niche: ["Scarce niche", "Nicho escaso"],
};
export const addOnName = (key: string, lang: 0 | 1) => addOnNames[key]?.[lang] ?? key;

/** The query of `plan`. An empty list of add-ons asks for none. */
export const planQuery = (changes: Changes) =>
  new URLSearchParams(Object.entries(changes).map(([field, value]) => [field, String(value)])).toString();

/** How many creators the person wrote, or undefined if the API would refuse it. */
export const slotsOf = (text: string) => planRules.shape.slots.safeParse(Number(text)).data;

export const pesos = (cents: number, lang: 0 | 1) =>
  new Intl.NumberFormat(["en-US", "es-MX"][lang], { style: "currency", currency: "MXN", currencyDisplay: "code" }).format(cents / 100);

const planRefusals: Record<string, Text> = {
  ...refusals,
  rate_card_not_published: [
    "We cannot propose a campaign yet, because our prices are not published. Your answers are saved: come back later.",
    "Todavía no podemos proponerte una campaña, porque nuestros precios no están publicados. Tus respuestas están guardadas: vuelve más tarde.",
  ],
  onboarding_incomplete: [
    "An answer is missing. Check your goal, your experience and your target.",
    "Falta una respuesta. Revisa tu objetivo, tu experiencia y tu público.",
  ],
  invalid_add_on_keys: [
    "One of the add-ons is no longer available, so we made the proposal again. Check it before you create the campaign.",
    "Uno de los servicios adicionales ya no está disponible, así que hicimos la propuesta de nuevo. Revísala antes de crear la campaña.",
  ],
};
// `build` can finish even if its answer never arrives, and it never creates two.
export const planRefusalOf = (code: string): Text =>
  planRefusals[code] ?? [
    "We could not confirm that your campaign was created. Please try again: it will not be created twice.",
    "No pudimos confirmar que se creó tu campaña. Inténtalo de nuevo: no se creará dos veces.",
  ];
