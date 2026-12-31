import assert from "node:assert/strict";
import { test } from "node:test";
import {
  canObject,
  characters,
  objectableDeliverables,
  objectionWindowOpen,
  periodLabel,
  reasonLabel,
  validDescription,
  validNote,
  visiblePeriods,
} from "../src/lib/objection-view.ts";

const deadline = "2026-02-03T12:00:00Z";
const objection = {
  id: "o1",
  period_id: "p1",
  reason_code: "late",
  description: "The Publication was later than the brief said.",
  status: "open",
  created_at: "2026-02-01T12:00:00Z",
  resolved_at: null,
  resolution_note: null,
  deliverables: [],
};
const period = (fields = {}) => ({
  id: "p1",
  period_kind: "video",
  sequence: 1,
  starts_on: "2026-01-01",
  ends_on: "2026-01-07",
  status: "validated",
  agreed_pay_cents: 60000,
  validated_pay_cents: 60000,
  validated_at: "2026-02-01T12:00:00Z",
  objection_deadline: deadline,
  settled_at: null,
  holdback_release_due_on: null,
  created_at: "2026-01-01T00:00:00Z",
  updated_at: "2026-02-01T12:00:00Z",
  objection: null,
  ...fields,
});
const deliverable = (fields) => ({
  id: fields.id,
  period_id: fields.period_id ?? "p1",
  sequence: fields.sequence ?? 1,
  validation: "validation" in fields ? fields.validation : "valid",
  publication: fields.publication ?? null,
});

test("only Periods validated, objected or with an Objection are shown", () => {
  const rows = [
    period({ id: "scheduled", status: "scheduled" }),
    period({ id: "funded", status: "funded" }),
    period({ id: "validated" }),
    period({ id: "objected", status: "objected", objection }),
    period({ id: "settled-with-objection", status: "settled", objection: { ...objection, status: "upheld" } }),
    period({ id: "settled", status: "settled" }),
    period({ id: "cancelled", status: "cancelled" }),
  ];
  assert.deepEqual(visiblePeriods(rows).map((row) => row.id), [
    "validated",
    "objected",
    "settled-with-objection",
  ]);
});

test("the Brand can object once, while validated and before the deadline", () => {
  const now = new Date("2026-02-03T11:59:59Z");
  assert.equal(canObject(period(), "brand", now), true);
  assert.equal(canObject(period(), "creator", now), false);
  assert.equal(canObject(period(), "brand", new Date("2026-02-03T12:00:00Z")), false);
  assert.equal(canObject(period({ status: "objected" }), "brand", now), false);
  assert.equal(canObject(period({ objection }), "brand", now), false);
  assert.equal(canObject(period({ objection_deadline: null }), "brand", now), false);
  assert.equal(canObject(period({ objection_deadline: "not a date" }), "brand", now), false);
  assert.equal(canObject(period({ status: "settled" }), "brand", now), false);
  assert.equal(objectionWindowOpen(period({ objection }), now), false);
});

test("objectable Deliverables are valid and of the Period; a bonus uses the Contract's Publications", () => {
  const rows = [
    deliverable({ id: "d3", period_id: "p1", sequence: 3, validation: "invalid" }),
    deliverable({ id: "d2", period_id: "p2", sequence: 2 }),
    deliverable({ id: "d1", period_id: "p1", sequence: 1 }),
    deliverable({ id: "d4", period_id: "p1", sequence: 4, validation: null }),
    deliverable({ id: "d5", period_id: "p2", sequence: 5, publication: { platform: "tiktok" } }),
    deliverable({ id: "d6", period_id: "p2", sequence: 2, publication: { platform: "youtube" } }),
    deliverable({
      id: "d7",
      period_id: "p2",
      sequence: 6,
      publication: { platform: "tiktok" },
      validation: "invalid",
    }),
  ];
  assert.deepEqual(
    objectableDeliverables({ id: "p1", period_kind: "video" }, rows).map((row) => row.id),
    ["d1"],
  );
  assert.deepEqual(
    objectableDeliverables({ id: "p3", period_kind: "bonus" }, rows).map((row) => row.id),
    ["d6", "d5"],
  );
});

test("descriptions, notes and reason names follow the shared rules", () => {
  assert.equal(characters("  hola  "), 4);
  assert.equal(validDescription("a".repeat(19)), false);
  assert.equal(validDescription(`  ${"a".repeat(20)}  `), true);
  assert.equal(validDescription("a".repeat(2000)), true);
  assert.equal(validDescription("a".repeat(2001)), false);
  assert.equal(validNote("   "), false);
  assert.equal(validNote("a"), true);
  assert.equal(validNote("a".repeat(2001)), false);
  assert.equal(reasonLabel("brief_not_met", false), "Does not meet the brief");
  assert.equal(reasonLabel("invalid_views", true), "Las vistas no son auténticas");
  assert.equal(reasonLabel("not_published", false), "It was not published");
  assert.equal(reasonLabel("published_late", true), "Se publicó después de la semana");
  assert.equal(reasonLabel("future_code", true), "future_code");
  assert.equal(periodLabel("week", 2, true), "Semana 2");
  assert.equal(periodLabel("bonus", 1, false), "View bonus");
});
