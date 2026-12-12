import assert from "node:assert/strict";
import { test } from "node:test";
import { analyzeClip, videoSettings } from "../src/lib/bedrock-review.ts";
import { brief } from "./fixtures/campaign.mjs";

const id = "efede7c8-579a-4035-9b3b-a61ffa3f5a27";
const env = {
  AMPLIFY_BACKEND_URL: "https://backend.example", ONSET_VIDEO_REVIEW_IDS: id,
  ONSET_VIDEO_MODEL_ID: "test-only", BEDROCK_REGION: "fake-region",
  ONSET_INPUT_USD_PER_MILLION: "2", ONSET_OUTPUT_USD_PER_MILLION: "5",
};
const clip = { format: "mp4", duration: 30.12, audioTrack: true };
const uri = "s3://test-only/onset/videos/demo";
const settings = videoSettings(env, id);
const observed = ["brand", "product", "disclosure", "cta"].map((name, i) =>
  ({ id: name, passed: true, evidence: "Visible " + name, atSec: 1.5 + i * 6 }));
function answer(checks) {
  return {
    stopReason: "end_turn",
    output: { message: { content: [{ text: JSON.stringify({ checks }) }] } },
    usage: { inputTokens: 2000, outputTokens: 300 },
  };
}
function review(invoke) {
  return analyzeClip(settings, uri, clip, brief, "Creator-provided text", invoke);
}

test("review is disabled locally, without pricing and outside the authorized versions", () => {
  assert.ok(settings);
  assert.equal(videoSettings(env, "unlisted"), null);
  for (const change of [
    { AMPLIFY_BACKEND_URL: "http://localhost:3001" }, { ONSET_LOCAL_S3_ENDPOINT: "local" },
    { ONSET_VIDEO_MODEL_ID: "" }, { ONSET_INPUT_USD_PER_MILLION: "0" },
    { ONSET_OUTPUT_USD_PER_MILLION: "NaN" }, { ONSET_VIDEO_REVIEW_IDS: "*" },
  ]) assert.equal(videoSettings({ ...env, ...change }, id), null);
});

test("a mocked Converse response produces bounded evidence and usage-based estimates", async () => {
  const result = await review(async ({ input }) => {
    const [file, instructions] = input.messages[0].content;
    assert.deepEqual(file.video, { format: "mp4", source: { s3Location: { uri } } });
    assert.ok(instructions.text.includes(brief.cta));
    assert.ok(!instructions.text.includes("Creator-provided"));
    return answer(observed);
  });
  assert.equal(result.verdict, "ai_approved");
  assert.equal(result.score, 100);
  assert.equal(result.video.estimatedUsd, 0.0055);
  assert.equal(result.checks[0].atSec, 1.5);
  assert.equal(result.checks[4].id, "duration");
  assert.equal(result.transcript, "Creator-provided text");
});

test("missing disclosure stays missing and has no invented timestamp", async () => {
  const checks = observed.map((item) => item.id === "disclosure"
    ? { ...item, passed: false, evidence: "Absent", atSec: null } : item);
  const result = await review(async () => answer(checks));
  assert.equal(result.verdict, "changes_requested");
  assert.equal(result.score, 80);
  assert.equal(result.checks[2].atSec, null);
});

test("failed calls, incomplete answers and out-of-range evidence cannot become a report", async () => {
  await assert.rejects(review(async () => { throw new Error("provider failed"); }), /provider failed/);
  for (const response of [
    { ...answer(observed), stopReason: "max_tokens" },
    { ...answer(observed), usage: undefined },
    answer(observed.slice(1)), answer(observed.map(() => observed[0])),
    answer(observed.map((c) => ({ ...c, atSec: clip.duration }))),
    answer(observed.map((c) => ({ ...c, atSec: null }))),
    { ...answer(observed), output: { message: { content: [{ text: "garbage" }] } } },
  ]) await assert.rejects(review(async () => response));
});
