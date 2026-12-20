import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { inspectClip } from "../src/lib/inspect-video.ts";
import { analyzeClip } from "../src/lib/bedrock-review.ts";

const visualBrief = {
  brandName: "Orbit Notes", requiredDisclosure: "#Ad", targetDurationSec: 9,
  cta: "Try Orbit Notes free. Link in bio.", shotList: ["Show notes becoming tasks"],
};

for (const version of [1, 2]) {
  test(`demo v${version} has a real video and audio track and handles a mocked review`, async () => {
    const clip = await inspectClip(readFileSync(`public/demo/orbit-v${version}.mp4`), "video/mp4");
    assert.equal(clip.audioTrack, true);
    assert.equal(clip.format, "mp4");
    assert.ok(Math.abs(clip.duration - 9) < 0.05);
    const checks = ["brand", "product", "disclosure", "cta"].map((id, index) => {
      const passed = version === 2 || index < 2;
      return { id, passed, atSec: passed ? [1, 4, 0, 7][index] : null, evidence: passed ? "Visible" : "Missing" };
    });
    const result = await analyzeClip(
      { inputRate: 1, outputRate: 1, modelId: "fixture" }, "s3://test-only/sample",
      clip, visualBrief, "Instrumental music", async () => ({
        stopReason: "end_turn", output: { message: { content: [{ text: JSON.stringify({ checks }) }] } },
        usage: { inputTokens: 10, outputTokens: 10 },
      }),
    );
    assert.equal(result.score, version === 1 ? 60 : 100);
    assert.equal(result.verdict, version === 1 ? "changes_requested" : "ai_approved");
  });
}
