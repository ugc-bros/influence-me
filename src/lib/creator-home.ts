// What the creator's Home and Payouts show about their contracts and their money.

import type { Contract } from "./contract-view";
import type { Text } from "./creator-onboarding";

export type Brand = { name: string; logo_url: string | null };
/** A contract of the creator's Home, with the brand that GET /api/v1/me/contracts adds. */
export type HomeContract = Contract & { brand: Brand };
export type Version = { round: number; decision_comment: string | null };
/** What the API answers, only with the fields that the screens use. */
export type Deliverable = {
  id: string; sequence: number; due_at: string; status: string; versions: Version[];
};
export type Period = { status: string; agreed_pay_cents: number; validated_pay_cents: number | null };
export type Payout = {
  id: string;
  amount_cents: number;
  currency: string;
  status: "pending" | "succeeded" | "failed";
  occurred_at: string | null;
  created_at: string;
  periods: { id: string }[];
  referral_bonuses: { id: string }[];
};
export type ReferredBrand = {
  id: string;
  name: string;
  referral_bonus: { status: "pending_review" | "approved" | "rejected"; amount_cents: number; rejection_reason: string | null } | null;
};
/** An active contract with its brand and what it owes on both sides. */
export type Work = {
  id: string; title: string; brand: Brand; deliverables: Deliverable[]; periods: Period[];
};

/** The deliverables that wait for the creator: first the late ones and those with changes, then by date. */
export function upcoming(works: Work[], now: number) {
  return works.flatMap(({ id: contractId, title, brand, deliverables }) => deliverables
    .filter(({ status }) => status === "pending" || status === "changes_requested")
    .map((deliverable) => ({ ...deliverable, contractId, title, brand, late: Date.parse(deliverable.due_at) < now })))
    .map((deliverable) => ({ ...deliverable, urgent: deliverable.late || deliverable.status === "changes_requested" }))
    .sort((a, b) => Number(b.urgent) - Number(a.urgent) || Date.parse(a.due_at) - Date.parse(b.due_at));
}

/** The late deliverables that have no changes requested: those have their own rows. */
export function lateWithoutChanges<T extends { late: boolean; status: string }>(deliverables: T[]) {
  return deliverables.filter(({ late, status }) => late && status !== "changes_requested");
}

/** Each deliverable with changes requested, with the version to upload next and the comment of its last version. */
export function changesRequested(works: Work[]) {
  return works.flatMap(({ id: contractId, title, brand, deliverables }) => deliverables
    .filter(({ status }) => status === "changes_requested")
    .map(({ id, sequence, versions }) => {
      const last = versions.reduce<Version | null>((newest, version) =>
        !newest || version.round > newest.round ? version : newest, null);
      return {
        id, contractId, title, brand, sequence,
        // Rounds start at 0 and the first version is round 0: the next one to upload is the last round + 2.
        version: (last?.round ?? -1) + 2,
        comment: last?.decision_comment ?? null,
      };
    }));
}

/** In cents of MXN: what reached their bank, what is on its way, and what active contracts still have to release, before fees. */
export function earnings(payouts: Payout[], works: Work[]) {
  const sum = (status: string) => payouts.filter((payout) => payout.status === status && payout.currency === "MXN")
    .reduce((total, { amount_cents }) => total + amount_cents, 0);
  const agreed = works.flatMap(({ periods }) => periods)
    .filter(({ status }) => status !== "settled" && status !== "cancelled")
    .reduce((total, period) => total + (period.validated_pay_cents ?? period.agreed_pay_cents), 0);
  return { paid: sum("succeeded"), onTheWay: sum("pending"), agreed };
}

export const payoutStatuses: Record<Payout["status"], Text> = {
  pending: ["On its way", "En camino"],
  succeeded: ["Paid", "Pagado"],
  failed: ["Failed", "Falló"],
};

/** Where the bonus for a referred brand is. */
export function bonusText({ referral_bonus: bonus }: ReferredBrand, amount: string): Text {
  if (!bonus) return ["Signed up. The bonus comes with its first paid work.", "Ya se registró. El bono llega con su primer trabajo pagado."];
  if (bonus.status === "pending_review") return [`Bonus of ${amount} under review`, `Bono de ${amount} en revisión`];
  if (bonus.status === "approved") return [`Bonus of ${amount} approved`, `Bono de ${amount} aprobado`];
  const reason = bonus.rejection_reason ? `: ${bonus.rejection_reason}` : "";
  return [`Bonus not approved${reason}`, `Bono no aprobado${reason}`];
}
