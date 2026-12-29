import { pesos } from "./brand-onboarding.ts";
import { refusals } from "./brand-form.ts";
import { newCampaignRules, offeredRange } from "./campaign-input.ts";
import type { Text } from "./creator-onboarding.ts";
import type { Choices, RateCard } from "./first-campaign.ts";

// The form of a campaign of the marketplace. The saved briefs are in campaigns.ts.

const groups = ["niche_ids", "languages", "states", "devices"] as const;
type Requirements = Record<(typeof groups)[number], string[]>;
type Common = Choices & { title: string; brief: string; visibility: "open" | "invite_only"; half_time: boolean };

export type Status = "draft" | "published" | "closed" | "archived";
export type Campaign = Common & {
  id: string;
  brand_id: string;
  status: Status;
  requirements: Partial<Requirements>;
  offered_amount_cents: number;
  brand_bonus_cents: number;
  updated_at: string;
};
/** Numbers stay as text while someone writes them. Amounts are in pesos. */
export type CampaignForm = Omit<Common, "slots"> & {
  slots: string;
  rate: string;
  bonus: string;
  requirements: Requirements;
};
export type CampaignErrors = Partial<Record<string, Text>>;

const textOf = (cents: number) => String(cents / 100);
const centsOf = (text: string) => (text.trim() ? Math.round(Number(text.replaceAll(",", "")) * 100) : NaN);

/** The terms that set the price, with the standard rate of the card. */
export function withTerms(form: CampaignForm, card: RateCard, terms: Partial<CampaignForm>): CampaignForm {
  const next = { ...form, ...terms };
  next.half_time &&= offeredRange(card, next) !== null;
  const range = offeredRange(card, next);
  return { ...next, rate: range ? textOf(range.standard) : "" };
}

export const emptyForm = (card: RateCard) =>
  withTerms({
    kind: "classic", title: "", brief: "", min_level: "bronze", slots: "1", visibility: "open", half_time: false,
    rate: "", bonus: "0", add_on_keys: [], requirements: { niche_ids: [], languages: [], states: [], devices: [] },
  }, card, {});

/** A niche that can no longer be chosen is left out: the API would refuse it. */
export function formOf(campaign: Campaign, niches: { id: string }[]): CampaignForm {
  const { kind, title, brief, min_level, visibility, half_time, add_on_keys, requirements } = campaign;
  const { niche_ids = [], languages = [], states = [], devices = [] } = requirements;
  return {
    kind, title, brief, min_level, visibility, half_time, add_on_keys,
    slots: String(campaign.slots),
    rate: textOf(campaign.offered_amount_cents),
    bonus: textOf(campaign.brand_bonus_cents),
    requirements: { niche_ids: niche_ids.filter((id) => niches.some((niche) => niche.id === id)), languages, states, devices },
  };
}

export function bodyOf({ rate, bonus, slots, requirements, ...form }: CampaignForm, card: RateCard) {
  // Half time has a single rate, which may have changed since the draft was saved.
  const fixed = form.half_time && offeredRange(card, form);
  return {
    ...form,
    slots: slots.trim() ? Number(slots) : NaN,
    requirements: Object.fromEntries(groups.filter((key) => requirements[key].length).map((key) => [key, requirements[key]])),
    offered_amount_cents: fixed ? fixed.standard : centsOf(rate),
    brand_bonus_cents: bonus.trim() ? centsOf(bonus) : 0,
  };
}

const messages: Record<string, Text> = {
  title: ["Write a title of up to 120 characters.", "Escribe un título de hasta 120 caracteres."],
  brief: ["Write the brief, in up to 3000 characters.", "Escribe el brief, en hasta 3000 caracteres."],
  slots: ["Write a whole number from 1 to 100.", "Escribe un número entero del 1 al 100."],
  brand_bonus_cents: ["Write an amount of 0 or more.", "Escribe un monto de 0 o más."],
  offered_amount_cents: ["This rate is out of the current limits. Change it and save.", "Esta tarifa está fuera de los límites vigentes. Cámbiala y guarda."],
  half_time: ["This level no longer has half time.", "Este nivel ya no tiene medio tiempo."],
  add_on_keys: ["One of the add-ons is no longer available. Remove it and save.", "Uno de los servicios adicionales ya no está disponible. Quítalo y guarda."],
  requirements: ["Choose the requirements from the list.", "Elige los requisitos de la lista."],
};

/** What keeps the form from being saved. */
export function errorsOf(form: CampaignForm, card: RateCard): CampaignErrors {
  const body = bodyOf(form, card);
  const issues = newCampaignRules.safeParse(body).error?.issues ?? [];
  const errors: CampaignErrors = Object.fromEntries(issues.map(({ path }) => [path[0], messages[String(path[0])]]));
  const range = offeredRange(card, form);
  const cents = body.offered_amount_cents;
  if (!range) errors.half_time = messages.half_time;
  else if (!(cents >= range.min && cents <= range.standard)) {
    errors.offered_amount_cents = [
      `Write an amount from ${pesos(range.min, 0)} to ${pesos(range.standard, 0)}. To pay more, use the bonus.`,
      `Escribe un monto de ${pesos(range.min, 1)} a ${pesos(range.standard, 1)}. Para pagar más, usa el bono.`,
    ];
  }
  if (form.add_on_keys.some((key) => !card.add_ons.some((addOn) => addOn.key === key))) errors.add_on_keys = messages.add_on_keys;
  return errors;
}

const other: Record<string, Text> = {
  ...refusals,
  permission_required: ["Your role in the brand does not allow this.", "Tu rol en la marca no permite esta acción."],
  campaign_not_found: ["We could not find this campaign.", "No encontramos esta campaña."],
  rate_card_not_published: ["Our prices are not published yet. Come back later.", "Nuestros precios todavía no están publicados. Vuelve más tarde."],
  campaign_not_draft: ["This campaign is no longer a draft.", "Esta campaña ya no es un borrador."],
  campaign_changed: ["Someone changed this campaign. Check it and publish it again.", "Alguien cambió esta campaña. Revísala y publícala de nuevo."],
  campaign_not_published: ["This campaign is no longer published.", "Esta campaña ya no está publicada."],
  campaign_not_archivable: ["Close this campaign before you archive it.", "Cierra esta campaña antes de archivarla."],
  canvas_minimum_not_met: ["This campaign does not reach the Canvas minimum. Raise the rate or look for more creators.", "Esta campaña no llega al mínimo de Canvas. Sube la tarifa o busca más creadores."],
  brand_not_active: ["Your brand has to be active to publish. If you have not finished setting it up, finish it first.", "Tu marca tiene que estar activa para publicar. Si no has terminado de configurarla, termina primero."],
  subscription_not_current: ["Your subscription is not up to date, so you cannot publish.", "Tu suscripción no está al corriente, así que no puedes publicar."],
  open_campaign_limit_reached: ["You reached your plan's limit of open campaigns. Close one to publish this one.", "Llegaste al límite de campañas abiertas de tu plan. Cierra una para publicar esta."],
};

/** The message for an error code of the API, next to its field if it has one. */
export function refusalOf(code: string): CampaignErrors {
  const field = code.replace("invalid_", "");
  if (code !== field && messages[field]) return { [field]: messages[field] };
  return { form: other[code] ?? ["We could not save the change. Please try again.", "No pudimos guardar el cambio. Inténtalo de nuevo."] };
}

export const statuses: Record<Status, Text> = {
  draft: ["Draft", "Borrador"],
  published: ["Published", "Publicada"],
  closed: ["Closed", "Cerrada"],
  archived: ["Archived", "Archivada"],
};
export const visibilities: Record<Campaign["visibility"], Text> = {
  open: ["Open to everyone", "Abierta a todos"],
  invite_only: ["By invitation", "Por invitación"],
};
