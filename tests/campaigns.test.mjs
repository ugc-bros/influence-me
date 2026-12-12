import assert from "node:assert/strict";
import { test } from "node:test";
import { createClient } from "@aws-amplifygen3/backend-client-js";
import {
  makeCampaign, listCampaigns, readCampaign, saveCampaign,
} from "../src/lib/campaigns.ts";

import { brief, input } from "./fixtures/campaign.mjs";

const campaign = makeCampaign(brief, input);
function demo() {
  const cache = new Map();
  return { kind: "demo", storage: {
    getItem: (key) => cache.get(key) ?? null,
    setItem: (key, value) => cache.set(key, value),
  }};
}

test("demo campaigns survive a new reader with their exact brief, goal and payout", async () => {
  const store = demo();
  assert.deepEqual(await listCampaigns(store), []);
  await saveCampaign(store, campaign);
  await saveCampaign(store, campaign);
  assert.equal((await listCampaigns(store)).length, 1);
  const copy = await readCampaign({ ...store }, campaign.id);
  assert.deepEqual(copy, campaign);
  assert.deepEqual(copy.brief_json, { ...brief, goal: input.goal, videoCount: 6 });
  assert.equal(copy.weekly_payout_cents, 4620);
  assert.equal(await readCampaign(store, crypto.randomUUID()), null);
});

test("unavailable storage and invalid saved data report errors without a false save", async () => {
  const store = demo();
  store.storage.setItem = () => { throw new Error("Quota"); };
  await assert.rejects(saveCampaign(store, campaign), /Quota/);
  store.storage.getItem = () => "broken";
  await assert.rejects(listCampaigns(store));
  await assert.rejects(saveCampaign(store, campaign));
});

test("rejects malformed generation and inconsistent payment data before saving", () => {
  assert.throws(() => makeCampaign({ ...brief, hooks: null }, input));
  assert.throws(() => makeCampaign(brief, { ...input, weeklyPayoutCents: 0 }));
  assert.throws(() => makeCampaign(brief, { ...input, videoCount: -2 }));
});

function backend(respond) {
  const client = createClient("http://127.0.0.1:3001", "hpk_v1.local", {
    db: { retry: false },
    global: { fetch: async (url, init) => {
      const parsed = new URL(String(url));
      if (parsed.pathname === "/auth/get-session") return Response.json(null);
      return respond(parsed.searchParams, init);
    }},
  });
  return { kind: "amplify", client, ownerId: "test-owner" };
}

test("private reads filter by owner, reject invalid IDs and leave hidden rows unavailable", async () => {
  let calls = 0;
  const store = backend((params) => {
    calls++;
    assert.equal(params.get("owner_id"), "eq.test-owner");
    if (calls === 1) assert.equal(params.get("id"), "eq." + campaign.id);
    else assert.ok(!params.get("select").includes("brief_json"));
    return Response.json([]);
  });
  assert.equal(await readCampaign(store, "invalid"), null);
  assert.equal(await readCampaign(store, campaign.id), null);
  assert.deepEqual(await listCampaigns(store), []);
  assert.equal(calls, 2);
});

test("failed private reads and writes never fall back to the demo", async () => {
  const denied = backend(() => Response.json({ code: "42501" }, { status: 403 }));
  await assert.rejects(listCampaigns(denied));
  await assert.rejects(readCampaign(denied, campaign.id));
  await assert.rejects(saveCampaign(denied, campaign));
});

test("a save requires confirmation of the same campaign ID", async () => {
  const store = backend((_params, init) => {
    assert.equal(JSON.parse(init.body).owner_id, "test-owner");
    return Response.json({ id: crypto.randomUUID() }, { status: 201 });
  });
  await assert.rejects(saveCampaign(store, campaign), /confirm/);
});

test("a write conflict only confirms an identical retry owned by this account", async () => {
  const response = (rows) => backend((_params, init) => init.method === "POST"
    ? Response.json({ code: "WRITE_CONFLICT" }, { status: 409 })
    : Response.json(rows));
  await saveCampaign(response([{ ...campaign, created_at: "2026-01-01T00:00:00Z" }]), campaign);
  await assert.rejects(saveCampaign(response([]), campaign));
  await assert.rejects(saveCampaign(response([{ ...campaign, title: "Different" }]), campaign));
});
