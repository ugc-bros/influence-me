import assert from "node:assert/strict";
import { test } from "node:test";
import { bonusText, earnings, upcoming } from "../src/lib/creator-home.ts";

const work = (changes) => ({ id: "c", title: "Café", deliverables: [], periods: [], ...changes });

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
