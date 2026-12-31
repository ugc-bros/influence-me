// What a contract says on screen to each of its two sides.

import { pesos } from "./brand-onboarding.ts";
import type { Text } from "./creator-onboarding";

export type Party = "brand" | "creator";
/** What the API answers, only with the fields that the screens use. */
export type Contract = {
  id: string;
  candidacy_id: string;
  campaign_id: string;
  kind: "classic" | "canvas";
  status: "pending_signature" | "active" | "paused" | "completed" | "terminated" | "cancelled";
  starts_on: string;
  ends_on: string;
  classic_terms: { video_count: number; price_per_video_cents: number; max_revision_rounds?: number } | null;
  canvas_terms: { months: number; monthly_base_cents: number } | null;
  signed_by: Party[];
};

export const waitsFor = ({ status, signed_by }: Pick<Contract, "status" | "signed_by">, party: Party) =>
  status === "pending_signature" && !signed_by.includes(party);

const statuses: Record<Exclude<Contract["status"], "pending_signature">, Text> = {
  active: ["Active", "Activo"],
  paused: ["Paused", "En pausa"],
  completed: ["Completed", "Terminado"],
  terminated: ["Ended early", "Terminado antes de tiempo"],
  cancelled: ["Cancelled", "Cancelado"],
};

/** The status for one side: who still has to sign, while the contract waits for signatures. */
export function statusText(contract: Contract, party: Party): Text {
  if (contract.status !== "pending_signature") return statuses[contract.status];
  if (waitsFor(contract, party)) return ["Waiting for your signature", "Falta tu firma"];
  return party === "brand"
    ? ["Waiting for the creator's signature", "Falta la firma del creador"]
    : ["Waiting for the brand's signature", "Falta la firma de la marca"];
}

/** The work and its pay in one line. */
export function termsText({ classic_terms: classic, canvas_terms: canvas }: Contract, lang: 0 | 1) {
  if (classic) {
    const { video_count: n, price_per_video_cents } = classic;
    return `${n} ${n === 1 ? "video" : "videos"} · ${pesos(price_per_video_cents, lang)} ${["per video", "por video"][lang]}`;
  }
  if (!canvas) return "";
  const { months: n, monthly_base_cents } = canvas;
  return `${n} ${[n === 1 ? "month" : "months", n === 1 ? "mes" : "meses"][lang]} · ${pesos(monthly_base_cents, lang)} ${["per month", "al mes"][lang]}`;
}

/** What waits for this side goes first. The rest keeps its order. */
export const mineFirst = <Row extends Contract>(contracts: Row[], party: Party) =>
  contracts.toSorted((a, b) => Number(waitsFor(b, party)) - Number(waitsFor(a, party)));
