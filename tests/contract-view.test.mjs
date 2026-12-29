import assert from "node:assert/strict";
import { test } from "node:test";
import { mineFirst, statusText, termsText, waitsFor } from "../src/lib/contract-view.ts";

const contract = (changes) => ({
  id: "c", status: "pending_signature", signed_by: [], canvas_terms: null,
  classic_terms: { video_count: 1, price_per_video_cents: 50000 }, ...changes,
});

test("each side sees whose signature is missing", () => {
  const seen = (changes) => ["brand", "creator"].map((party) => statusText(contract(changes), party)[1]);
  assert.deepEqual(seen({}), ["Falta tu firma", "Falta tu firma"]);
  assert.deepEqual(seen({ signed_by: ["creator"] }), ["Falta tu firma", "Falta la firma de la marca"]);
  assert.deepEqual(seen({ signed_by: ["brand"] }), ["Falta la firma del creador", "Falta tu firma"]);
  assert.deepEqual(seen({ status: "active", signed_by: ["brand", "creator"] }), ["Activo", "Activo"]);
  // A contract cancelled before the signatures no longer waits for them.
  assert.equal(waitsFor(contract({ status: "cancelled" }), "brand"), false);
});

test("the contracts that wait for this side go first", () => {
  const rows = [contract({ id: "signed", signed_by: ["creator"] }), contract({ id: "new" }), contract({ id: "old" })];
  assert.deepEqual(mineFirst(rows, "creator").map(({ id }) => id), ["new", "old", "signed"]);
  assert.deepEqual(mineFirst(rows, "brand").map(({ id }) => id), ["signed", "new", "old"]);
});

test("the terms fit in a line for both kinds", () => {
  assert.match(termsText(contract(), 1), /^1 video · MXN\s500\.00 por video$/);
  const canvas_terms = { months: 2, monthly_base_cents: 300000 };
  assert.match(termsText(contract({ classic_terms: null, canvas_terms }), 0), /^2 months · MXN\s3,000\.00 per month$/);
});
