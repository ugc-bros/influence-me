import { messages as brandMessages, refusalOf as brandRefusal, webAddress } from "./brand-form.ts";
import { brandRules, onboardingRules, onboardingSteps } from "./brand-input.ts";

// The questions of the brand's onboarding: what they ask, what they send and where they resume.

/** What the brand answers. `plan` and `build` do not ask anything yet. */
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
export type Errors = Partial<Record<keyof Draft | "form", string>>;
type Nullable<T> = { [Name in keyof T]?: T[Name] | null };

export const options = {
  goal: [
    ["paid_ads", "In paid ads"],
    ["own_channels", "On our own social accounts or website"],
    ["creator_posts", "Creators will post them"],
    ["not_sure", "Not sure yet"],
  ],
  experience: [
    ["none", "Never"],
    ["some", "A few times"],
    ["regular", "Often"],
  ],
  target_age_ranges: [
    ["18_24", "18–24"],
    ["25_34", "25–34"],
    ["35_44", "35–44"],
    ["45_54", "45–54"],
    ["55_plus", "55+"],
  ],
} satisfies Record<string, [string, string][]>;

export type Key = "goal" | "experience" | "target" | "website" | "research";
type Step = { key: Key; name: string; title: string; text: string; fields: (keyof Draft)[] };

export const steps: (Step & { optional?: boolean })[] = [
  {
    key: "goal",
    name: "Goal",
    title: "Where will you use the videos?",
    text: "It helps us suggest the right kind of campaign.",
    fields: ["goal"],
  },
  {
    key: "experience",
    name: "Experience",
    title: "Have you worked with creators before?",
    text: "It helps us suggest how many creators to start with.",
    fields: ["experience"],
  },
  {
    key: "target",
    name: "Target",
    title: "Who do you want to sell to?",
    text: "Creators will use it to speak to the right people.",
    fields: ["target_age_ranges", "target_description"],
  },
  {
    key: "website",
    name: "Website",
    title: "Do you have a website?",
    text: "Creators can visit it to get to know your products.",
    fields: ["website_url"],
    optional: true,
  },
  {
    key: "research",
    name: "Brand details",
    title: "Tell creators about your brand",
    text: "You can change these details later in your brand profile.",
    fields: ["name", "website_url", "category", "description"],
    optional: true,
  },
];

/** The seven, for the progress bar. */
export const stepNames = [...steps.map(({ name }) => name), "Campaign plan", "Build"];
/** Where the questions end and the summary shows. */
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

// The API's own rules decide, and its messages are in Spanish, so each field has one here.
const messages: Errors = {
  goal: "Choose where you will use the videos.",
  experience: "Choose one option.",
  target_age_ranges: "Choose at least one age range.",
  target_description: "Describe your customers, in up to 300 characters.",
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
const fallback = "We could not save this step. Please try again.";
