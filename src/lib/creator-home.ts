// What the creator's Home and Payouts show about their contracts and their money.

import type { Text } from "./creator-onboarding";

/** What the API answers, only with the fields that the screens use. */
export type Contract = { id: string; candidacy_id: string; status: string };
export type Deliverable = { id: string; sequence: number; due_at: string; status: string };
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
/** An active contract with what it owes on both sides. */
export type Work = { id: string; title: string; deliverables: Deliverable[]; periods: Period[] };

/** The deliverables that wait for the creator: first the late ones and those with changes, then by date. */
export function upcoming(works: Work[], now: number) {
  return works.flatMap(({ title, deliverables }) => deliverables
    .filter(({ status }) => status === "pending" || status === "changes_requested")
    .map((deliverable) => ({ ...deliverable, title, late: Date.parse(deliverable.due_at) < now })))
    .map((deliverable) => ({ ...deliverable, urgent: deliverable.late || deliverable.status === "changes_requested" }))
    .sort((a, b) => Number(b.urgent) - Number(a.urgent) || Date.parse(a.due_at) - Date.parse(b.due_at));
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
