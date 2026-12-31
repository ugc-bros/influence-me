// What the API and the screens share about Objections. No server code here.

export const objectionReasons = ["brief_not_met", "late", "add_on_missing", "post_removed", "invalid_views"] as const;
export type ObjectionReason = (typeof objectionReasons)[number];
export type PeriodKind = "week" | "bonus" | "video";

/** The reasons for each kind of Period. raise_objection, in the database, applies the same list. */
export const reasonsFor: Record<PeriodKind, readonly ObjectionReason[]> = {
  video: ["brief_not_met", "late", "add_on_missing"],
  week: ["brief_not_met", "late", "add_on_missing", "post_removed"],
  bonus: ["post_removed", "invalid_views"],
};

export const objectionStates = ["open", "upheld", "rejected"] as const;
export type ObjectionState = (typeof objectionStates)[number];

/** Characters, without the spaces around them. */
export const descriptionLength = { min: 20, max: 2000 };
export const noteLength = { min: 1, max: 2000 };

/** What both sides of the Contract read. Never who raised or resolved it. */
export type Objection = {
  id: string;
  period_id: string;
  reason_code: ObjectionReason;
  description: string;
  status: ObjectionState;
  created_at: string;
  resolved_at: string | null;
  resolution_note: string | null;
  /** upheld is null while the Objection is open. */
  deliverables: { deliverable_id: string; upheld: boolean | null }[];
};

/** What an Admin reads to resolve it. */
export type AdminObjection = Omit<Objection, "period_id" | "deliverables"> & {
  period: {
    id: string;
    period_kind: PeriodKind;
    sequence: number;
    starts_on: string;
    ends_on: string;
    validated_at: string | null;
    objection_deadline: string | null;
  };
  contract: { id: string; kind: "classic" | "canvas" };
  campaign: { id: string; title: string; brief: string };
  brand: { id: string; name: string };
  creator: { id: string; username: string; display_name: string };
  /** By sequence. */
  deliverables: {
    deliverable_id: string;
    upheld: boolean | null;
    sequence: number;
    due_at: string;
    /** When the last Version arrived. Null in Canvas. */
    submitted_at: string | null;
    publication: { platform: string; url: string; published_at: string } | null;
  }[];
};
