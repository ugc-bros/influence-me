import { ApiError, callServer } from "@/lib/api";
import type { RateCard } from "@/lib/first-campaign";

/** The current Rate card. Without one, no campaign has a price. */
export async function currentRateCard() {
  const [card] = await callServer<RateCard | undefined>("current_rate_card");
  if (!card) {
    throw new ApiError(404, "rate_card_not_published", "Todavía no hay una Tabla de tarifas vigente.");
  }
  return card;
}

/** Refuses add-ons without a percentage in the card. */
export function checkAddOns(card: RateCard, keys: string[]) {
  if (keys.some((key) => !card.add_ons.some((addOn) => addOn.key === key))) {
    throw new ApiError(400, "invalid_add_on_keys", "Elige Servicios adicionales de la lista.");
  }
}
