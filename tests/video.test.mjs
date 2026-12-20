import { test } from "node:test";
import assert from "node:assert/strict";
import { randomUUID } from "node:crypto";
import { isVideo } from "../src/lib/inspect-video.ts";
import { matchesVideoKey, maxVideoBytes, uploadRequest, videoKey } from "../src/lib/video.ts";

test("rejects missing, fractional, oversized or unrecognized upload metadata", () => {
  const valid = {
    assignmentId: randomUUID(), contentType: "video/mp4", size: maxVideoBytes,
    checksum: Buffer.alloc(32).toString("base64"),
  };
  assert.ok(uploadRequest.safeParse(valid).success);
  for (const patch of [
    { size: 0 }, { size: 2.3 }, { size: maxVideoBytes + 1 }, { size: undefined },
    { contentType: "image/png" }, { checksum: "bad" }, { assignmentId: "bad" },
    { key: "client-chosen" }, { campaignId: randomUUID() },
  ]) assert.equal(uploadRequest.safeParse({ ...valid, ...patch }).success, false);
});

test("a video key must match both campaign and assignment and exclude staging", () => {
  const campaign = randomUUID();
  const assignment = randomUUID();
  const key = videoKey(campaign, assignment, randomUUID());
  assert.ok(matchesVideoKey(key, campaign, assignment));
  assert.equal(matchesVideoKey(key, randomUUID(), assignment), false);
  assert.equal(matchesVideoKey(key, campaign, randomUUID()), false);
  assert.equal(matchesVideoKey(key.replace("/videos/", "/staging/"), campaign, assignment), false);
  assert.equal(matchesVideoKey(key + "/other", campaign, assignment), false);
});

test("a short container header or a renamed text file is insufficient", async () => {
  assert.equal(await isVideo(Buffer.from("just text"), "video/mp4"), false);
  assert.equal(await isVideo(Buffer.from("000000186674797069736f6d", "hex"), "video/mp4"), false);
});
