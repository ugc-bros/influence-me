import { test } from "node:test";
import assert from "node:assert/strict";
import { execFileSync } from "node:child_process";
import { createHash, randomUUID } from "node:crypto";
import { mkdtempSync, readFileSync, rmSync, rmdirSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { ok, register } from "../local/helpers.mjs";
import { makeCampaign, saveCampaign } from "../../src/lib/campaigns.ts";
import { assignCreator, getProfile, getHistory, listAssignments, submitVersion } from "../../src/lib/deliverables.ts";
import { maxVideoBytes, videoPartBytes } from "../../src/lib/video.ts";
import { brief, input } from "../fixtures/campaign.mjs";

const origin = process.env.ONSET_TEST_ORIGIN ?? "http://localhost:3000";
assert.match(origin, /^http:\/\/(localhost|127\.0\.0\.1):\d+$/);

function testPattern() {
  const dir = mkdtempSync(join(tmpdir(), "onset-video-"));
  const path = join(dir, "pattern.mp4");
  try {
    execFileSync("ffmpeg", ["-v", "error", "-f", "lavfi", "-i", "testsrc2=size=720x1280:rate=24",
      "-t", "4", "-c:v", "libx264", "-preset", "ultrafast", "-crf", "12", "-pix_fmt", "yuv420p",
      "-movflags", "+faststart", path]);
    return readFileSync(path);
  } finally {
    rmSync(path, { force: true });
    rmdirSync(dir);
  }
}

async function call(user, route, body) {
  const headers = { "Content-Type": "application/json" };
  if (user) headers.Authorization = "Bearer " + (await ok(user.client.auth.getSession())).session.access_token;
  const path = route === "video-review" ? "/api/ai/review/video" : "/api/storage/" + route;
  return fetch(origin + path, {
    method: body ? "POST" : "GET", redirect: "error", headers, body: JSON.stringify(body),
  });
}

async function issue(user, request, file) {
  const auth = await call(user, "presign", request);
  assert.equal(auth.status, 200, "creator must be able to obtain a private upload");
  const { uploadId, uploadUrl } = await auth.json();
  const signed = new URL(uploadUrl);
  assert.ok(signed.protocol === "http:" && signed.hostname === "127.0.0.1", "local storage only");
  assert.equal(signed.searchParams.get("X-Amz-SignedHeaders"), "content-length;content-type;host;if-none-match");
  const put = () => fetch(uploadUrl, {
    method: "PUT", body: file, redirect: "error",
    headers: { "Content-Type": request.contentType, "If-None-Match": "*" },
  });
  const uploaded = await put();
  assert.ok(uploaded.ok, "signed PUT returned " + uploaded.status);
  const repeat = await put();
  assert.ok([409, 412].includes(repeat.status), "replayed PUT returned " + repeat.status);
  return { ...request, uploadId };
}

test("a private video is immutable and readable only by the assigned creator and brand", async (t) => {
  const clip = testPattern();
  assert.ok(clip.length > videoPartBytes, "exercise more than one chunk");
  async function account(role) {
    const { client, id } = await register();
    t.after(() => ok(client.auth.signOut()));
    await ok(client.from("profiles").insert({ role, display_name: "Storage test" }));
    return { kind: "amplify", ownerId: id, client };
  }
  const brand = await account("brand");
  const creator = await account("creator");
  const unrelated = await account("creator");
  const campaign = makeCampaign(brief, input);
  await saveCampaign(brand, campaign);
  const assignmentId = await assignCreator(brand, campaign, (await getProfile(creator)).creator_code, "Video");
  const [job] = await listAssignments(creator, assignmentId);
  const describe = (file) => ({
    assignmentId, contentType: "video/mp4", size: file.byteLength,
    checksum: createHash("sha256").update(file).digest("base64"),
  });
  const details = describe(clip);
  for (const user of [null, unrelated, brand]) {
    assert.equal((await call(user, "presign", details)).status, user ? 404 : 401);
  }
  for (const patch of [{ size: maxVideoBytes + 1 }, { size: 0 }, { contentType: "text/plain" }]) {
    assert.equal((await call(creator, "presign", { ...details, ...patch })).status, 400);
  }
  const fake = Buffer.from("not a video");
  const invalid = await issue(creator, describe(fake), fake);
  assert.equal((await call(creator, "complete", invalid)).status, 422);
  const staged = await issue(creator, details, clip);
  assert.equal((await call(unrelated, "complete", staged)).status, 404);
  const finalized = await call(creator, "complete", staged);
  assert.equal(finalized.status, 200);
  const { key } = await finalized.json();
  assert.equal((await call(creator, "complete", staged)).status, 409);
  const draft = {
    title: "Synthetic pattern", transcript: "Test pattern", duration_sec: 4,
    disclosure_overlay: false, face_on_camera: false, audio_clear: false,
  };
  await assert.rejects(submitVersion(creator, job, draft, key.replace(assignmentId, randomUUID())));
  const saved = await submitVersion(creator, job, draft, key);
  assert.equal((await getHistory(brand, assignmentId))[0].s3_key, key);
  for (const [actor, expected] of [[null, 401], [unrelated, 404], [creator, 404], [brand, 403]]) {
    assert.equal((await call(actor, "video-review", { id: saved.id })).status, expected);
  }
  assert.equal((await call(brand, "video-review", { id: saved.id, key })).status, 400);
  assert.equal((await getHistory(brand, assignmentId))[0].ai_review_json, null);
  assert.equal((await call(creator, "presign", details)).status, 409);
  for (const user of [creator, brand, unrelated]) {
    const result = await user.client.from("workspace_deliverables").update({ s3_key: null }).eq("id", saved.id);
    assert.ok(result.error);
  }
  const route = "videos/" + saved.id;
  assert.equal((await call(null, route)).status, 401);
  assert.equal((await call(unrelated, route)).status, 404);
  for (const user of [brand, creator]) {
    const chunks = [];
    for (let i = 0; i < Math.ceil(clip.length / videoPartBytes); i++) {
      const response = await call(user, route + "?part=" + i);
      assert.equal(response.status, 200);
      assert.match(response.headers.get("cache-control"), /no-store/);
      assert.equal(response.headers.get("content-type"), "video/mp4");
      chunks.push(Buffer.from(await response.arrayBuffer()));
    }
    assert.ok(Buffer.concat(chunks).equals(clip), "video bytes must match the synthetic source");
  }
});
