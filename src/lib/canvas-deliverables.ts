// Canvas Deliverables grouped by their week Period, for the contract drawer.
// Calendar days use the business time zone, as in the database.

import type { DeliverableRow } from "./deliverable-client";

export const BUSINESS_TIME_ZONE = "America/Mexico_City";

/** The fields of a Canvas Period that group its Deliverables. */
export type CanvasPeriod = {
  id: string;
  period_kind: string;
  sequence: number;
  starts_on: string;
  ends_on: string;
};

export type CanvasWeek = {
  id: string;
  sequence: number;
  starts_on: string;
  ends_on: string;
  deliverables: DeliverableRow[];
  total: number;
  published: number;
  late: number;
};

export type ContractDates = { starts_on: string; ends_on: string };

/** The calendar day of an instant in the business time zone, as YYYY-MM-DD. */
export function businessDay(now: Date): string {
  const parts = new Intl.DateTimeFormat("en-US", {
    timeZone: BUSINESS_TIME_ZONE,
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
  }).formatToParts(now);
  const part = (type: "year" | "month" | "day") => parts.find((item) => item.type === type)?.value ?? "";
  return `${part("year")}-${part("month")}-${part("day")}`;
}

/** A pending Deliverable is late once its deadline has passed. */
export function isLate(deliverable: Pick<DeliverableRow, "status" | "due_at">, now: Date): boolean {
  return deliverable.status === "pending" && Date.parse(deliverable.due_at) < now.getTime();
}

/**
 * The week Periods in order, each with its Deliverables. The bonus Period has no
 * Deliverables and is left out. A Deliverable whose Period is missing is left out
 * because its week cannot be known.
 */
export function canvasWeeks({
  periods,
  deliverables,
  now,
}: {
  periods: readonly CanvasPeriod[];
  deliverables: readonly DeliverableRow[];
  now: Date;
}): CanvasWeek[] {
  const byPeriod = new Map<string, DeliverableRow[]>();
  for (const deliverable of deliverables) {
    const rows = byPeriod.get(deliverable.period_id);
    if (rows) rows.push(deliverable);
    else byPeriod.set(deliverable.period_id, [deliverable]);
  }
  return periods
    .filter((period) => period.period_kind === "week")
    .toSorted((a, b) =>
      a.sequence - b.sequence || a.starts_on.localeCompare(b.starts_on) || a.id.localeCompare(b.id))
    .map((period) => {
      const rows = (byPeriod.get(period.id) ?? []).toSorted((a, b) => a.sequence - b.sequence);
      return {
        id: period.id,
        sequence: period.sequence,
        starts_on: period.starts_on,
        ends_on: period.ends_on,
        deliverables: rows,
        total: rows.length,
        published: rows.filter((row) => row.status === "submitted").length,
        late: rows.filter((row) => isLate(row, now)).length,
      };
    });
}

/** The week that starts open: today's, or the first before the Contract and the last after it. */
export function currentWeekId(weeks: readonly CanvasWeek[], contract: ContractDates, now: Date): string | null {
  const first = weeks[0];
  const last = weeks.at(-1);
  if (!first || !last) return null;
  const today = businessDay(now);
  if (today < contract.starts_on) return first.id;
  if (today > contract.ends_on) return last.id;
  const containing = weeks.find((week) => week.starts_on <= today && today <= week.ends_on);
  if (containing) return containing.id;
  // A gap between week Periods opens the next week, if there is one.
  return weeks.find((week) => today < week.starts_on)?.id ?? last.id;
}
