// Pure reading of Objections for the contract and admin screens. No React here.

import {
  descriptionLength,
  noteLength,
  type Objection,
  type ObjectionReason,
  type ObjectionState,
  type PeriodKind,
} from "./objections.ts";
import type { Text } from "./creator-onboarding";

export type PeriodStatus =
  | "scheduled"
  | "charge_failed"
  | "funded"
  | "validated"
  | "objected"
  | "settled"
  | "cancelled";

export type ContractPeriod = {
  id: string;
  period_kind: PeriodKind;
  sequence: number;
  starts_on: string;
  ends_on: string;
  status: PeriodStatus;
  agreed_pay_cents: number;
  validated_pay_cents: number | null;
  validated_at: string | null;
  objection_deadline: string | null;
  settled_at: string | null;
  holdback_release_due_on: string | null;
  created_at: string;
  updated_at: string;
  objection: Objection | null;
};

export type DeliverableForObjection = {
  id: string;
  period_id: string;
  sequence: number;
  validation: "valid" | "invalid" | null;
  publication: unknown;
};

/** Only the Periods that can carry an Objection or already have one. */
export const visiblePeriods = (periods: readonly ContractPeriod[]) =>
  periods.filter((period) =>
    period.status === "validated" || period.status === "objected" || period.objection !== null,
  );

export function objectionWindowOpen(
  period: Pick<ContractPeriod, "status" | "objection" | "objection_deadline">,
  now: Date,
) {
  if (period.status !== "validated" || period.objection) return false;
  if (!period.objection_deadline) return false;
  const deadline = Date.parse(period.objection_deadline);
  return !Number.isNaN(deadline) && now.getTime() < deadline;
}

export const canObject = (
  period: Pick<ContractPeriod, "status" | "objection" | "objection_deadline">,
  party: "brand" | "creator",
  now: Date,
) => party === "brand" && objectionWindowOpen(period, now);

/**
 * Valid Deliverables of the Period; in a bonus, every valid Deliverable of the
 * Contract with a Publication.
 */
export function objectableDeliverables<T extends DeliverableForObjection>(
  period: Pick<ContractPeriod, "id" | "period_kind">,
  deliverables: readonly T[],
): T[] {
  return deliverables
    .filter((deliverable) =>
      deliverable.validation === "valid" &&
      (period.period_kind === "bonus"
        ? deliverable.publication !== null
        : deliverable.period_id === period.id),
    )
    .toSorted((a, b) => a.sequence - b.sequence);
}

export const characters = (value: string) => [...value.trim()].length;

export const validDescription = (value: string) => {
  const length = characters(value);
  return length >= descriptionLength.min && length <= descriptionLength.max;
};

export const validNote = (value: string) => {
  const length = characters(value);
  return length >= noteLength.min && length <= noteLength.max;
};

export const reasonLabels: Record<ObjectionReason | "not_published" | "published_late", Text> = {
  brief_not_met: ["Does not meet the brief", "No cumple el brief"],
  late: ["It arrived late", "Llegó tarde"],
  add_on_missing: ["An agreed add-on is missing", "Falta un servicio adicional pactado"],
  post_removed: ["Publication deleted or no longer public", "La Publicación se borró o ya no está pública"],
  invalid_views: ["Views are not authentic", "Las vistas no son auténticas"],
  not_published: ["It was not published", "No se publicó"],
  published_late: ["It was published after the week", "Se publicó después de la semana"],
};

export const reasonLabel = (code: string, es: boolean) =>
  reasonLabels[code as ObjectionReason]?.[es ? 1 : 0] ?? code;

export const stateLabels: Record<ObjectionState, Text> = {
  open: ["Open", "Abierta"],
  upheld: ["In the Brand's favor", "A favor de la Marca"],
  rejected: ["Rejected", "Rechazada"],
};

export const stateLabel = (state: ObjectionState, es: boolean) => stateLabels[state][es ? 1 : 0];

export const resultLabels: Record<"upheld" | "rejected" | "pending", Text> = {
  upheld: ["The Brand is right", "La Marca tiene razón"],
  rejected: ["The Brand is not right", "La Marca no tiene razón"],
  pending: ["Pending", "Pendiente"],
};

export const periodStatusLabels: Record<PeriodStatus, Text> = {
  scheduled: ["Scheduled", "Programado"],
  charge_failed: ["Charge failed", "Cobro fallido"],
  funded: ["Funded", "Financiado"],
  validated: ["Validated", "Validado"],
  objected: ["Objected", "Objetado"],
  settled: ["Settled", "Liquidado"],
  cancelled: ["Cancelled", "Cancelado"],
};

const periodKindLabels: Record<PeriodKind, Text> = {
  video: ["Video", "Video"],
  week: ["Week", "Semana"],
  bonus: ["View bonus", "Bono de vistas"],
};

export const periodLabel = (kind: PeriodKind, sequence: number, es: boolean) =>
  kind === "bonus"
    ? periodKindLabels.bonus[es ? 1 : 0]
    : `${periodKindLabels[kind][es ? 1 : 0]} ${sequence}`;
