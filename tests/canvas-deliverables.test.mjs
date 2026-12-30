import assert from "node:assert/strict";
import { test } from "node:test";
import { businessDay, canvasWeeks, currentWeekId, isLate } from "../src/lib/canvas-deliverables.ts";

const period = (fields) => ({
  id: fields.id,
  period_kind: "week",
  sequence: 1,
  starts_on: "2026-01-05",
  ends_on: "2026-01-11",
  ...fields,
});

const deliverable = (fields) => ({
  id: fields.id,
  period_id: fields.period_id,
  sequence: fields.sequence ?? 1,
  due_at: fields.due_at ?? "2026-01-06T18:00:00Z",
  status: fields.status ?? "pending",
});

const week = (fields) => ({
  ...period(fields),
  deliverables: [],
  total: 0,
  published: 0,
  late: 0,
});

test("Canvas Deliverables group by week Period, in order and without the bonus", () => {
  const periods = [
    period({ id: "bonus", period_kind: "bonus", sequence: 3, starts_on: "2026-01-19", ends_on: "2026-01-26" }),
    period({ id: "w2", sequence: 2, starts_on: "2026-01-12", ends_on: "2026-01-18" }),
    period({ id: "w1", sequence: 1, starts_on: "2026-01-05", ends_on: "2026-01-11" }),
  ];
  const deliverables = [
    deliverable({ id: "d3", period_id: "w1", sequence: 2, status: "submitted" }),
    deliverable({ id: "d1", period_id: "w1", sequence: 1, due_at: "2026-01-06T18:00:00Z" }),
    deliverable({ id: "d4", period_id: "w2", sequence: 3, due_at: "2026-01-13T18:00:00Z", status: "submitted" }),
  ];
  const now = new Date("2026-01-10T18:00:00Z");
  const weeks = canvasWeeks({ periods, deliverables, now });

  assert.deepEqual(weeks.map((row) => row.id), ["w1", "w2"]);
  assert.deepEqual(weeks[0].deliverables.map((row) => row.id), ["d1", "d3"]);
  assert.equal(weeks[0].total, 2);
  assert.equal(weeks[0].published, 1);
  assert.equal(weeks[0].late, 1);
  assert.equal(weeks[1].total, 1);
  assert.equal(weeks[1].published, 1);
  assert.equal(weeks[1].late, 0);
});

test("a Deliverable whose Period is missing does not invent a week", () => {
  const periods = [period({ id: "w1" })];
  const deliverables = [
    deliverable({ id: "orphan", period_id: "missing" }),
    deliverable({ id: "d1", period_id: "w1" }),
  ];
  const weeks = canvasWeeks({ periods, deliverables, now: new Date("2026-01-10T18:00:00Z") });

  assert.deepEqual(weeks.map((row) => row.id), ["w1"]);
  assert.deepEqual(weeks[0].deliverables.map((row) => row.id), ["d1"]);
});

test("only a pending Deliverable past its due date is late", () => {
  const now = new Date("2026-01-10T18:00:00Z");
  assert.equal(isLate(deliverable({ id: "d", period_id: "w1", due_at: "2026-01-10T17:59:59Z" }), now), true);
  assert.equal(isLate(deliverable({ id: "d", period_id: "w1", due_at: "2026-01-10T18:00:00Z" }), now), false);
  assert.equal(isLate(deliverable({ id: "d", period_id: "w1", due_at: "2026-01-10T18:00:01Z" }), now), false);
  for (const status of ["submitted", "missed", "excused"]) {
    assert.equal(isLate(deliverable({ id: "d", period_id: "w1", due_at: "2026-01-01T00:00:00Z", status }), now), false);
  }
});

test("the business day follows America/Mexico_City at midnight", () => {
  // In January Mexico City is UTC-6: 05:59 UTC is still the previous day there.
  assert.equal(businessDay(new Date("2026-01-12T05:59:59Z")), "2026-01-11");
  assert.equal(businessDay(new Date("2026-01-12T06:00:00Z")), "2026-01-12");
});

test("the current week is the one holding today in the business time zone", () => {
  const weeks = [
    week({ id: "w1", sequence: 1, starts_on: "2026-01-05", ends_on: "2026-01-11" }),
    week({ id: "w2", sequence: 2, starts_on: "2026-01-12", ends_on: "2026-01-18" }),
  ];
  const contract = { starts_on: "2026-01-05", ends_on: "2026-01-18" };

  // 05:59 UTC on January 12 is still January 11 in Mexico City.
  assert.equal(currentWeekId(weeks, contract, new Date("2026-01-12T05:59:00Z")), "w1");
  assert.equal(currentWeekId(weeks, contract, new Date("2026-01-12T06:00:00Z")), "w2");
});

test("before the Contract the first week opens; after it the last", () => {
  const weeks = [
    week({ id: "w1", sequence: 1, starts_on: "2026-01-05", ends_on: "2026-01-11" }),
    week({ id: "w2", sequence: 2, starts_on: "2026-01-12", ends_on: "2026-01-18" }),
  ];
  const contract = { starts_on: "2026-01-05", ends_on: "2026-01-18" };

  assert.equal(currentWeekId(weeks, contract, new Date("2026-01-04T18:00:00Z")), "w1");
  assert.equal(currentWeekId(weeks, contract, new Date("2026-01-19T18:00:00Z")), "w2");
  assert.equal(currentWeekId([], contract, new Date("2026-01-10T18:00:00Z")), null);
});
