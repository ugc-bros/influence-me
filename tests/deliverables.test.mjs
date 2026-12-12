import assert from "node:assert/strict";
import { test } from "node:test";
import { brief } from "./fixtures/campaign.mjs";
import { decide, listAssignments, reviewInput, saveReview, submitVersion } from "../src/lib/deliverables.ts";
import { evaluateDeterministic } from "../src/lib/review-simulator.ts";

const job = { id: crypto.randomUUID(), campaign_id: crypto.randomUUID(), brief_json: brief };
const cut = {
  assignment_id: job.id, status: "pending_review", title: "First cut",
  duration_sec: 30, transcript: "Orbit Notes. Try it. #Ad", ai_review_json: null,
  disclosure_overlay: false, face_on_camera: true, audio_clear: true,
};
const store = { get client() { assert.fail("Invalid input should never reach the API"); } };

test("the checks use this assignment's brief and declared clip information", () => {
  const input = reviewInput(job, cut);
  assert.equal(input.brandName, brief.brandName);
  assert.deepEqual(input.requiredMentions, brief.requiredMentions);
  assert.equal(input.durationSec, cut.duration_sec);
  const result = evaluateDeterministic(input);
  assert.equal(result.score, 100);
  assert.equal(result.source, "demo-simulator");
  assert.equal(cut.status, "pending_review");
  assert.throws(() => reviewInput({ ...job, id: crypto.randomUUID() }, cut));
});

test("unrelated phrases and partial hashtag matches do not pass the brief", () => {
  const result = evaluateDeterministic({
    ...reviewInput(job, cut), transcript: "Orbit Notes #Adventure download free",
    requiredMentions: ["Orbit Notes", "link in bio or free trial"],
  });
  assert.deepEqual(result.checks.filter((c) => !c.passed).map((c) => c.id),
    ["brand_mention", "disclosure", "cta"]);
  assert.equal(result.verdict, "changes_requested");
});

test("invalid IDs, empty transcripts and mismatched reports are rejected before writes", async () => {
  assert.deepEqual(await listAssignments(store, "bad-id"), []);
  await assert.rejects(submitVersion(store, job, { ...cut, transcript: "   " }), {name: "ZodError"});
  const report = evaluateDeterministic(reviewInput(job, cut));
  await assert.rejects(saveReview(store, cut, { ...report, transcript: "Other" }), /Unexpected transcript/);
  await assert.rejects(saveReview(store, cut, { ...report, score: 110 }), {name: "ZodError"});
});

test("decisions require a saved report, feedback for changes and an open version", async () => {
  const reviewed = { ...cut, ai_review_json: evaluateDeterministic(reviewInput(job, cut)) };
  await assert.rejects(decide(store, cut, "approved", "OK"), /first/);
  await assert.rejects(decide(store, reviewed, "changes_requested", "  "), /Describe/);
  await assert.rejects(decide(store, { ...reviewed, status: "approved" }, "changes_requested", "More"), /already/);
});
