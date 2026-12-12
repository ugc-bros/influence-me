import assert from "node:assert/strict";
import { execFileSync } from "node:child_process";
import { randomUUID } from "node:crypto";
import { test } from "node:test";
import { createClient } from "@aws-amplifygen3/backend-client-js";
import { makeCampaign, saveCampaign, readCampaign, listCampaigns } from "../../src/lib/campaigns.ts";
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
    ["deliverables", { title: "Test" }, "title"],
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
  assert.equal((await ok(anon.auth.getSession())).session, null);
});
