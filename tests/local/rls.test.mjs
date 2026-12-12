import assert from "node:assert/strict";
import { execFileSync } from "node:child_process";
import { randomUUID } from "node:crypto";
import { test } from "node:test";
import { createClient } from "@aws-amplifygen3/backend-client-js";
import { makeCampaign, saveCampaign, readCampaign, listCampaigns } from "../../src/lib/campaigns.ts";
import {
  getProfile, assignCreator, listAssignments, getHistory, submitVersion, saveReview, reviewInput, decide,
} from "../../src/lib/deliverables.ts";
import { brief, input } from "../fixtures/campaign.mjs";
import creators from "../../src/lib/demo-creators.json" with { type: "json" };

function local(...args) {
  return JSON.parse(execFileSync("aws", ["amplifygen3", "local", ...args, "--output", "json"],
    { encoding: "utf8", env: { ...process.env, AWS_PAGER: "" } })).data;
}

// Always resolve the current project's local stack. Never use hosted env vars.
const { endpoint, publishable_key: key } = local("status");
assert.match(endpoint, /^http:\/\/(localhost|127\.0\.0\.1):\d+$/);
assert.equal(key, "hpk_v1.local");
const makeClient = () => createClient(endpoint, key);
const anon = makeClient();

async function ok(request) {
  const { error, data } = await request;
  assert.equal(error, null, error?.message);
  return data;
}

async function register() {
  const client = makeClient();
  const login = { email: `test-${randomUUID()}@example.com`, password: randomUUID() };
  await ok(client.auth.signUp.email({ ...login, name: "Local brand" }));
  await ok(client.auth.signOut());
  await ok(client.auth.signIn.email(login));
  const { session } = await ok(client.auth.getSession());
  assert.equal(session.user.email, login.email);
  return { client, id: session.user.id };
}

async function checkCatalog(client) {
  const handles = creators.map((c) => c.handle).sort();
  const rows = await ok(client.from("creator_profiles").select("handle")
    .eq("is_public", true).in("handle", handles).order("handle"));
  assert.deepEqual(rows.map((r) => r.handle), handles);
}

test("migration is current and both seeds return the four public samples", async () => {
  const { pending, migrations } = local("migration", "list");
  assert.deepEqual(pending, []);
  assert.ok(migrations.some((m) => m.name === "create_ugc_marketplace_schema"));
  assert.ok(migrations.every((m) => m.applied === "yes" && !m.drift));
  for (let pass = 0; pass < 2; pass++) {
    local("backend", "seed");
    await checkCatalog(anon);
  }
});

async function checkPrivateRows(owner, other) {
  const { client, id } = owner;
  const rows = [
    ["profiles", { id, role: "brand", display_name: "Test" }, "display_name"],
    ["creator_profiles", {
      owner_id: id, is_public: false, handle: "test-" + randomUUID().slice(0, 18),
      display_name: "Private", location: "Test", age_range: "25-34",
    }, "display_name"],
    ["brands", { name: "Test", website_url: "https://example.com" }, "name"],
    ["campaigns", { title: "Test", format: "canvas" }, "title"],
  ];
  for (const [table, input, column] of rows) {
    const saved = await ok(client.from(table).insert(input).select("id").single());
    const read = (who) => who.from(table).select(column).eq("id", saved.id);
    const edit = (who, value) => who.from(table).update({ [column]: value })
      .eq("id", saved.id).select(column);
    assert.deepEqual(await ok(edit(client, "Owner")), [{ [column]: "Owner" }]);
    assert.deepEqual(await ok(read(other.client)), [], table);
    assert.deepEqual(await ok(edit(other.client, "Other")), [], table);
    for (const request of [read(anon), edit(anon, "Guest")]) {
      const { error, data } = await request;
      if (error) assert.equal(error.code, "42501", table);
      else assert.deepEqual(data, [], table);
    }
    assert.deepEqual(await ok(read(client)), [{ [column]: "Owner" }], table);
  }
}

test("two Better Auth sessions can see the catalog and only read and update their own private rows", async (t) => {
  const a = await register();
  t.after(() => ok(a.client.auth.signOut()));
  const b = await register();
  t.after(() => ok(b.client.auth.signOut()));
  assert.notEqual(a.id, b.id);
  for (const [owner, other] of [[a, b], [b, a]]) {
    await checkCatalog(owner.client);
    await checkPrivateRows(owner, other);
  }
  await t.test("the exact campaign survives a retry and can only be reopened by its owner", async () => {
    const owner = { kind: "amplify", client: a.client, ownerId: a.id };
    const other = { kind: "amplify", client: b.client, ownerId: b.id };
    const draft = makeCampaign(brief, input);
    await saveCampaign(owner, draft);
    await saveCampaign(owner, draft);
    const rows = await listCampaigns(owner);
    assert.equal(rows.filter((r) => r.id === draft.id).length, 1);
    assert.deepEqual((await readCampaign(owner, draft.id)).brief_json, draft.brief_json);
    assert.equal(await readCampaign(other, draft.id), null);
    const denied = await b.client.from("campaigns")
      .update({ title: "Changed" }).eq("id", draft.id).select("id");
    assert.deepEqual(await ok(denied), []);
    assert.equal((await readCampaign(owner, draft.id)).title, draft.title);
  });
  await t.test("only the assigned creator submits and the owning brand decides", async () => {
    const c = await register();
    t.after(() => ok(c.client.auth.signOut()));
    await ok(c.client.from("profiles").insert({ role: "creator", display_name: "Example creator" }));
    const brand = { kind: "amplify", client: a.client, ownerId: a.id };
    const stranger = { kind: "amplify", client: b.client, ownerId: b.id };
    const creator = { kind: "amplify", client: c.client, ownerId: c.id };
    assert.ok((await c.client.from("deliverables").insert({ title: "Unassigned" })).error);
    const code = (await getProfile(creator)).creator_code;
    assert.ok(code);
    assert.equal((await getProfile(brand)).creator_code, null);
    const campaign = makeCampaign(brief, input);
    await saveCampaign(brand, campaign);
    await assert.rejects(assignCreator(stranger, campaign, code, "Not my campaign"));
    await assert.rejects(assignCreator(brand, { ...campaign, brief_json: brief }, code, "Modified brief"));
    const id = await assignCreator(brand, campaign, code, "Example");
    await assert.rejects(assignCreator(brand, campaign, code, "Duplicate"));
    assert.equal(await readCampaign(creator, campaign.id), null);
    const [job] = await listAssignments(creator, id);
    assert.deepEqual(await listAssignments(brand, id), [job]);
    assert.deepEqual(await listAssignments(stranger, id), []);
    const draft = {
      title: "First cut", duration_sec: 30, transcript: "Missing disclosure",
      disclosure_overlay: false, face_on_camera: true, audio_clear: true,
    };
    assert.ok((await c.client.from("deliverables").insert({
      ...draft, assignment_id: id, campaign_id: campaign.id, status: "approved",
    })).error);
    await assert.rejects(submitVersion(stranger, job, draft));
    await assert.rejects(submitVersion(brand, job, draft));
    await assert.rejects(submitVersion(creator, { ...job, campaign_id: randomUUID() }, draft));
    const v1 = await submitVersion(creator, job, draft);
    await assert.rejects(submitVersion(creator, job, draft));
    assert.equal(v1.status, "pending_review");
    assert.equal(v1.ai_review_json, null);
    const update = (client, patch) => client.from("deliverables")
      .update(patch).eq("id", v1.id).select("id");
    const decision = { status: "approved" };
    assert.ok((await update(a.client, decision)).error);
    assert.deepEqual(await ok(update(c.client, decision)), []);
    assert.deepEqual(await ok(update(b.client, decision)), []);
    assert.ok((await update(anon, decision)).error);
    assert.ok((await anon.from("deliverables").select("id").eq("id", v1.id)).error);
    assert.ok((await update(a.client, { transcript: "Replacement" })).error);
    assert.deepEqual(await getHistory(stranger, job.id), []);
    const result = {
      source: "demo-simulator", verdict: "changes_requested", score: 80,
      summary: "Missing disclosure", transcript: v1.transcript, recommendedAction: "Add #Ad",
      checks: [{ id: "disclosure", label: "#Ad", passed: false, evidence: "Missing" }],
    };
    assert.equal(reviewInput(job, v1).brandName, brief.brandName);
    await assert.rejects(saveReview(creator, v1, result));
    const reviewed = await saveReview(brand, v1, result);
    assert.deepEqual((await getHistory(creator, job.id))[0].ai_review_json, result);
    await assert.rejects(saveReview(brand, v1, result));
    assert.ok((await update(a.client, { status: "changes_requested" })).error);
    await assert.rejects(decide(creator, reviewed, "approved", ""));
    const notes = "Add #Ad at the beginning.";
    await decide(brand, reviewed, "changes_requested", notes);
    await assert.rejects(decide(brand, reviewed, "approved", "Stale tab"));
    const v2 = await submitVersion(creator, job, { ...draft, transcript: "#Ad Orbit Notes. Try it" });
    const pass = { ...result, verdict: "ai_approved", score: 100, transcript: v2.transcript,
      summary: "Ready", recommendedAction: "Review", checks: [{ ...result.checks[0], passed: true, evidence: "#Ad" }] };
    const ready = await saveReview(brand, v2, pass);
    assert.equal(ready.status, "pending_review");
    await decide(brand, ready, "approved", "Looks good");
    await assert.rejects(submitVersion(creator, job, draft));
    const history = await getHistory(creator, job.id);
    assert.deepEqual(history, await getHistory(brand, job.id));
    assert.deepEqual(history.map((d) => [d.status, d.brand_feedback]), [
      ["approved", "Looks good"], ["changes_requested", notes],
    ]);
    assert.deepEqual(await getHistory(stranger, job.id), []);
  });
  assert.equal((await ok(anon.auth.getSession())).session, null);
});
