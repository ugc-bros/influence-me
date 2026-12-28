import { z } from "zod";
import { buildRules, buildShape } from "./brand-input.ts";
import { languages, states } from "./creator-input.ts";
import type { Choices, RateCard } from "./first-campaign.ts";
import { textField } from "./text-field.ts";

// What a brand writes about a campaign. A field that is missing or null did not arrive.

const string = z.string().nullish();
const number = z.number().nullish();
const list = z.array(z.string()).nullish();

export const campaignShape = buildShape.extend({
  title: string,
  brief: string,
  requirements: z.object({ niche_ids: list, languages: list, states: list, devices: list }).nullish(),
  visibility: string,
  half_time: z.boolean().nullish(),
  offered_amount_cents: number,
  brand_bonus_cents: number,
});

export const chooseRequirements = "Elige los requisitos de la lista.";
const some = <T extends z.ZodType>(option: T) =>
  z.array(option, chooseRequirements).transform((chosen) => [...new Set(chosen)]).nullish();

const { kind, slots, min_level, add_on_keys } = buildRules.shape;
const required = {
  kind,
  title: textField(120, "Escribe un título de hasta 120 caracteres."),
  brief: textField(3000, "Escribe el brief, en hasta 3000 caracteres."),
  min_level,
  slots,
};
const optional = {
  // Casting filters. One that does not arrive asks for nothing.
  requirements: z
    .strictObject(
      {
        niche_ids: some(z.guid(chooseRequirements)),
        languages: some(z.enum(languages, chooseRequirements)),
        states: some(z.enum(states, chooseRequirements)),
        devices: some(z.enum(["ios", "android"], chooseRequirements)),
      },
      chooseRequirements,
    )
    .nullish(),
  visibility: z.enum(["open", "invite_only"], "Elige abierta o solo por invitación.").nullish(),
  half_time: z.boolean().nullish(),
  // Its limits depend on the Rate card: see offeredRange.
  offered_amount_cents: z.int("Escribe la tarifa en centavos.").nullish(),
  brand_bonus_cents: z
    .int("Escribe el bono en centavos.")
    .min(0, "El bono no puede ser negativo.")
    .nullish(),
  add_on_keys: add_on_keys.transform((keys) => [...new Set(keys)]).nullish(),
};

export const newCampaignRules = z.object({ ...required, ...optional });
export const campaignRules = z.object({
  kind: kind.nullish(),
  title: required.title.nullish(),
  brief: required.brief.nullish(),
  min_level: min_level.nullish(),
  slots: slots.nullish(),
  ...optional,
});

export type Terms = Pick<Choices, "kind" | "min_level"> & { half_time: boolean };

/** Whether the Offered rate, for all the creators it looks for, reaches the Canvas minimum. */
export function reachesMinimum(
  card: RateCard,
  { kind, half_time, offered_amount_cents, slots }: Terms & { offered_amount_cents: number; slots: number },
) {
  const total = offered_amount_cents * slots * (half_time ? 2 : 1);
  return kind !== "canvas" || total >= card.canvas_campaign_min_cents;
}

/**
 * What a brand can offer for these terms, or null if they have no price. It never goes above
 * the standard price, which is also the default: to pay more there is the Brand bonus.
 */
export function offeredRange(card: RateCard, { kind, min_level, half_time }: Terms) {
  const rates = card.level_rates.find((r) => r.level === min_level && r.contract_kind === kind);
  if (!rates) return null;
  if (half_time) {
    const cents = rates.half_time_cents;
    return cents === null ? null : { min: cents, standard: cents };
  }
  return { min: rates.floor_cents ?? rates.band_min_cents, standard: rates.standard_cents };
}
