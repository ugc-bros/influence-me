import assert from "node:assert/strict";
import { execFileSync } from "node:child_process";
import { test } from "node:test";
import rows from "../src/lib/demo-creators.json" with { type: "json" };
import { readCreators } from "../src/lib/creator-catalog.ts";

function backend(respond) {
  return {
    url: "http://127.0.0.1:3001",
    key: "hpk_v1.local",
    fetch: async (input) => {
      const url = new URL(String(input));
      if (url.pathname === "/auth/get-session") return Response.json(null);
      return respond(url);
    },
  };
}

test("seed.sql is generated from the same four profiles as the offline demo", () => {
  execFileSync(process.execPath, ["scripts/creator-seed.mjs", "--check"]);
  assert.equal(new Set(rows.map((row) => row.handle)).size, 4);
  assert.equal(rows.flatMap((row) => row.featured_clips).length, 12);
});

test("limited catalog, full catalog and direct demo links agree on every public field", async () => {
  const all = await readCreators({}, {});
  assert.equal(all.source, "demo");
  assert.equal(all.creators.length, 4);
  const featured = await readCreators({ limit: 2 }, {});
  assert.deepEqual(featured.creators, all.creators.slice(0, 2));
  for (const creator of all.creators) {
    const direct = await readCreators({ handle: creator.handle }, {});
    assert.deepEqual(direct.creators, [creator]);
  }
  assert.ok(all.creators.find((c) => c.handle === "mariana-fit").niches.includes("Fintech"));
});

test("unknown and malformed handles never select the first demo creator", async () => {
  for (const handle of ["unknown", "a", "", "ana/ugc", "ana,xyz"]) {
    assert.deepEqual((await readCreators({ handle }, {})).creators, []);
  }
});

test("the SDK queries a public handle with a projection and preserves fractional prices", async () => {
  let request;
  const live = backend((url) => {
    request = url;
    return Response.json([{ ...rows[0], ugc_rate_cents: 4299, owner_id: "ignored" }]);
  });
  const result = await readCreators({ handle: rows[0].handle, limit: 1 }, live);
  assert.equal(result.source, "amplify");
  assert.equal(request.pathname, "/rest/creator_profiles");
  assert.equal(request.searchParams.get("handle"), "eq." + rows[0].handle);
  assert.equal(request.searchParams.get("is_public"), "eq.true");
  assert.equal(request.searchParams.get("limit"), "1");
  assert.equal(request.searchParams.get("order"), "handle.asc");
  assert.doesNotMatch(request.searchParams.get("select"), /owner_id|\*/);
  assert.equal(result.creators[0].ugcRateUsd, 42.99);
  assert.equal("owner_id" in result.creators[0], false);
});

test("a private or unrelated profile cannot appear at the requested URL", async () => {
  const live = backend(() => Response.json([{ ...rows[0], is_public: false }, rows[1]]));
  const result = await readCreators({ handle: rows[0].handle }, live);
  assert.deepEqual(result, { source: "amplify", creators: [] });
  const list = await readCreators({}, live);
  assert.deepEqual(list.creators.map((c) => c.handle), [rows[1].handle]);
});

test("an empty live catalog stays empty", async () => {
  const live = backend(() => Response.json([]));
  assert.deepEqual(await readCreators({}, live), { source: "amplify", creators: [] });
});

test("an incomplete configuration, invalid data or a failed request never enables demo mode", async () => {
  for (const config of [
    { url: "http://127.0.0.1:3001" },
    { key: "hpk_v1.local" },
    backend(() => Response.json([{ ...rows[0], tier: "missing" }])),
    backend(() => Response.json({ message: "Unavailable" }, { status: 503 })),
    backend(() => { throw new Error("Offline"); }),
  ]) {
    assert.deepEqual(await readCreators({}, config), { source: "error" });
  }
});

test("a retry can load live data after a temporary failure", async () => {
  let attempts = 0;
  const live = backend(() => ++attempts === 1
    ? Response.json({}, { status: 503 })
    : Response.json(rows));
  assert.equal((await readCreators({}, live)).source, "error");
  const retried = await readCreators({}, live);
  assert.equal(retried.source, "amplify");
  assert.deepEqual(retried.creators, (await readCreators({}, {})).creators);
});
