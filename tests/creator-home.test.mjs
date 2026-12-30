import assert from "node:assert/strict";
import { test } from "node:test";
import { bonusText, changesRequested, earnings, lateWithoutChanges, upcoming } from "../src/lib/creator-home.ts";

const work = (changes) => ({
  id: "c", title: "Café", brand: { name: "Café Norte", logo_url: null }, deliverables: [], periods: [], ...changes,
});

test("the deliverables that wait for the creator come by date, after the urgent ones", () => {
  const deliverables = [
    ["later", "2027-01-09T12:00:00Z", "pending"], ["sent", "2027-01-01T12:00:00Z", "submitted"],
    ["done", "2027-01-01T12:00:00Z", "approved"], ["missed", "2027-01-01T12:00:00Z", "missed"],
  ].map(([id, due_at, status]) => ({ id, sequence: 1, due_at, status }));
  // The same instant written in another way must not change the order.
  const changes = { id: "changes", sequence: 1, due_at: "2027-01-03T06:00:00+00:00", status: "changes_requested" };
  const found = upcoming([work({ deliverables }), work({ title: "Té", deliverables: [changes] })], Date.parse("2027-01-05T00:00:00Z"));
  assert.deepEqual(found.map(({ id, title, late, urgent }) => [id, title, late, urgent]),
    [["changes", "Té", true, true], ["later", "Café", false, false]]);
  // Changes go first even if they are due after the rest.
  const last = { ...changes, due_at: "2027-02-01T12:00:00Z" };
  assert.deepEqual(upcoming([work({ deliverables: [...deliverables, last] })], 0).map(({ id }) => id), ["changes", "later"]);
  // Each row knows its contract and its brand.
  assert.deepEqual(found.map(({ contractId, brand }) => [contractId, brand.name]), [["c", "Café Norte"], ["c", "Café Norte"]]);
});

test("each deliverable with changes asked says the next version and the comment of its last one", () => {
  const deliverable = (id, sequence, versions, status = "changes_requested") => ({
    id, sequence, due_at: "2027-01-05T12:00:00Z", status, versions,
  });
  const found = changesRequested([work({
    id: "c1",
    title: "Café",
    brand: { name: "Café Norte", logo_url: "https://example.test/logo.png" },
    deliverables: [
      // Rounds do not come in order: the last one is the highest.
      deliverable("d1", 2, [{ round: 1, decision_comment: "Falta el logo" }, { round: 0, decision_comment: null }]),
      deliverable("d2", 1, [{ round: 0, decision_comment: "Cambia el inicio" }]),
      deliverable("d3", 3, [{ round: 0, decision_comment: "Otro cambio" }], "pending"),
    ],
  })]);
  assert.deepEqual(found.map(({ id, contractId, title, brand, sequence, version, comment }) =>
    [id, contractId, title, brand.name, sequence, version, comment]), [
    ["d1", "c1", "Café", "Café Norte", 2, 3, "Falta el logo"],
    ["d2", "c1", "Café", "Café Norte", 1, 2, "Cambia el inicio"],
  ]);
});

test("late deliveries with changes requested are not counted twice", () => {
  const deliverable = (id, due_at, status) => ({ id, sequence: 1, due_at, status, versions: [] });
  const due = upcoming([work({ deliverables: [
    deliverable("late", "2027-01-01T12:00:00Z", "pending"),
    deliverable("late-changes", "2027-01-01T12:00:00Z", "changes_requested"),
    deliverable("later", "2027-02-01T12:00:00Z", "pending"),
  ] })], Date.parse("2027-01-05T00:00:00Z"));
  assert.deepEqual(lateWithoutChanges(due).map(({ id }) => id), ["late"]);
  assert.deepEqual(lateWithoutChanges(due.filter(({ status }) => status === "changes_requested")), []);
});

test("earnings tell apart what was paid, what is on its way and what is still agreed", () => {
  const payout = (status, amount_cents, currency = "MXN") => ({ status, amount_cents, currency });
  const period = (status, agreed_pay_cents, validated_pay_cents = null) => ({ status, agreed_pay_cents, validated_pay_cents });
  assert.deepEqual(earnings([], []), { paid: 0, onTheWay: 0, agreed: 0 });
  assert.deepEqual(earnings(
    [payout("succeeded", 100), payout("succeeded", 50), payout("succeeded", 7, "USD"), payout("pending", 30), payout("failed", 900)],
    [work({ periods: [period("scheduled", 1000), period("validated", 1000, 0), period("settled", 1000, 1000)] }),
      work({ periods: [period("funded", 500), period("cancelled", 1000)] })],
  ), { paid: 150, onTheWay: 30, agreed: 1500 });
});

test("each referred brand says where its bonus is", () => {
  const text = (referral_bonus) => bonusText({ id: "b", name: "Té", referral_bonus }, "MXN 500.00")[0];
  const bonus = (status, rejection_reason = null) => ({ status, amount_cents: 50000, rejection_reason });
  assert.match(text(null), /^Signed up/);
  assert.equal(text(bonus("pending_review")), "Bonus of MXN 500.00 under review");
  assert.equal(text(bonus("approved")), "Bonus of MXN 500.00 approved");
  assert.equal(text(bonus("rejected")), "Bonus not approved");
  assert.equal(text(bonus("rejected", "Same card")), "Bonus not approved: Same card");
});
