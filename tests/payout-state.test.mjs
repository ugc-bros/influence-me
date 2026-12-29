import assert from "node:assert/strict";
import { test } from "node:test";
import { payoutStateOf, payoutTexts } from "../src/lib/payout-state.ts";

const ready = {
  details_submitted: true, transfers_status: "active", payouts_enabled: true,
  requirements_currently_due: [], requirements_past_due: [], requirements_deadline: null, synced_at: "2026-12-28T12:00:00Z",
};

test("each payout account has one state, and only the ones that wait for the creator have a button", () => {
  assert.equal(payoutStateOf(null), "missing");
  assert.equal(payoutStateOf({ ...ready, details_submitted: false, requirements_currently_due: ["external_account"] }), "incomplete");
  assert.equal(payoutStateOf({ ...ready, requirements_currently_due: ["individual.id_number"] }), "action");
  assert.equal(payoutStateOf({ ...ready, payouts_enabled: false, requirements_past_due: ["external_account"] }), "action");
  assert.equal(payoutStateOf({ ...ready, transfers_status: "pending" }), "review");
  assert.equal(payoutStateOf({ ...ready, payouts_enabled: false }), "review");
  assert.equal(payoutStateOf(ready), "ready");
  assert.deepEqual(Object.keys(payoutTexts).filter((state) => payoutTexts[state].action), ["missing", "incomplete", "action"]);
});
