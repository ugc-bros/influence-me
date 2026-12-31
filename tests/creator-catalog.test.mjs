import assert from "node:assert/strict";
import { execFileSync } from "node:child_process";
import { randomUUID } from "node:crypto";
import { test } from "node:test";
import rows from "../src/lib/demo-creators.json" with { type: "json" };
import { readCreators, readHandleAvailability } from "../src/lib/creator-catalog.ts";

function database({ tables, fail } = {}) {
  const logs = [];
  let failed = false;
  return {
    logs,
    db: {
      from(table) {
        const selects = [], filters = [], orders = [], limits = [];
        logs.push({ table, selects, filters, orders, limits });
        let limit = null;
        const q = {
          select(fields) { selects.push(fields); return q; },
          eq(column, value) { filters.push(["eq", column, value]); return q; },
          in(column, values) { filters.push(["in", column, values]); return q; },
          order(column) { orders.push(column); return q; },
          limit(value) { limit = value; limits.push(value); return q; },
          then(resolve, reject) {
            const failing = fail && !failed && (fail.table === undefined || fail.table === table) &&
              (fail.once ? (failed = true) : true);
            if (failing) {
              return Promise.resolve({ data: null, error: { code: "500", message: "Unavailable" } })
                .then(resolve, reject);
            }
            let result = [...(tables[table] ?? [])];
            for (const [kind, column, value] of filters) {
              result = result.filter((row) => kind === "eq"
                ? row[column] === value
                : (value ?? []).includes(row[column]));
            }
            if (limit != null) result = result.slice(0, limit);
            return Promise.resolve({ data: result, error: null }).then(resolve, reject);
          },
        };
        return q;
      },
    },
  };
}

function market() {
  const creatorId = randomUUID();
  const format = { id: randomUUID(), name: "Testimonio" };
  const otherFormat = { id: randomUUID(), name: "Reel" };
  const sector = { id: randomUUID(), name: "Skincare" };
  const niche = { id: randomUUID(), key: "beauty", name: "Belleza", is_active: true };
  const inactive = { id: randomUUID(), key: "old", name: "Viejo", is_active: false };
  return {
    tables: {
      creators: [
        {
          id: creatorId, username: "ana_ugc", display_name: "Ana García", level: "silver", status: "active",
          country: "MX", state: "JAL", languages: ["es", "en"], tagline: "Skincare con luz natural",
          bio: "Bio pública.", accent_color: "#123456", referral_code: "SECRET", has_rfc: true,
          creator_niches: [{ niches: niche }, { niches: inactive }],
        },
        {
          id: randomUUID(), username: "privada_ugc", display_name: "Privada", level: "bronze", status: "onboarding",
          country: "MX", state: null, languages: [], tagline: null, bio: null, accent_color: null,
          creator_niches: [],
        },
      ],
      portfolio_videos: [
        {
          id: randomUUID(), creator_id: creatorId, brand_name: "Luma Glow", product_name: "Sérum",
          format_id: format.id, sector_id: sector.id, language: "es", video_asset_id: "onset/secret",
          source_url: "https://videos.example/serum", verification: "declared", is_featured: true,
          position: 2, created_at: "2026-12-02T10:00:00Z",
        },
        {
          id: randomUUID(), creator_id: creatorId, brand_name: "Café Lupita", product_name: "Café",
          format_id: otherFormat.id, sector_id: sector.id, language: "en", video_asset_id: "onset/other",
          source_url: null, verification: "verified", is_featured: false,
          position: 1, created_at: "2026-12-01T10:00:00Z",
        },
      ],
      formats: [format, otherFormat],
      sectors: [sector],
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

test("live catalog reads active creators and their videos server-side without private fields", async () => {
  const { tables } = market();
  const { db, logs } = database({ tables });
  const result = await readCreators({ handle: "ana_ugc", limit: 1 }, { database: db });
  assert.equal(result.source, "amplify");
  assert.equal(result.creators.length, 1);
  const [creator] = result.creators;
  assert.deepEqual(creator, {
    handle: "ana_ugc", displayName: "Ana García", location: "JAL, MX", languages: ["es", "en"],
    tier: "silver", tagline: "Skincare con luz natural", bio: "Bio pública.", accentColor: "#123456",
    niches: ["Belleza"], formats: ["Reel", "Testimonio"], isVerified: true,
    featuredClips: [
      {
        brand: "Café Lupita", product: "Café", format: "Reel", sector: "Skincare", language: "en",
        verification: "verified", isFeatured: false, sourceUrl: null,
      },
      {
        brand: "Luma Glow", product: "Sérum", format: "Testimonio", sector: "Skincare", language: "es",
        verification: "declared", isFeatured: true, sourceUrl: "https://videos.example/serum",
      },
    ],
  });
  assert.equal("completedJobs" in creator, false);
  assert.equal("ugcRateUsd" in creator, false);
  assert.doesNotMatch(JSON.stringify(result), /SECRET|onset\/secret|video_asset_id|referral_code/);
  const creatorQuery = logs.find((log) => log.table === "creators");
  assert.ok(creatorQuery.selects.join(",").includes("display_name"));
  assert.ok(!creatorQuery.selects.join(",").match(/user_id|referral_code|has_rfc/));
  assert.deepEqual(creatorQuery.filters, [
    ["eq", "status", "active"], ["eq", "username", "ana_ugc"],
  ]);
  assert.deepEqual(creatorQuery.orders, ["username"]);
  assert.deepEqual(creatorQuery.limits, [1]);
  const videoQuery = logs.find((log) => log.table === "portfolio_videos");
  assert.ok(!videoQuery.selects.join(",").includes("video_asset_id"));
  assert.deepEqual(videoQuery.filters[0], ["in", "creator_id", [tables.creators[0].id]]);
});

test("a private, malformed or unknown creator never appears at the requested URL", async () => {
  const { tables } = market();
  const { db } = database({ tables });
  assert.deepEqual((await readCreators({ handle: "privada_ugc" }, { database: db })),
    { source: "amplify", creators: [] });
  assert.deepEqual((await readCreators({ handle: "ana/ugc" }, { database: db })),
    { source: "amplify", creators: [] });
  const list = await readCreators({}, { database: db });
  assert.deepEqual(list.creators.map((creator) => creator.handle), ["ana_ugc"]);
});

test("an empty live catalog stays empty", async () => {
  const { db } = database({ tables: { creators: [] } });
  assert.deepEqual(await readCreators({}, { database: db }), { source: "amplify", creators: [] });
});

test("invalid data or a failed query never enables demo mode and is not cached", async () => {
  const bad = database({ tables: { creators: [{ id: randomUUID(), username: "ana_ugc", status: "active" }] } });
  assert.deepEqual(await readCreators({}, { database: bad.db }), { source: "error" });
  assert.deepEqual(await readCreators({}, { url: "http://127.0.0.1:3001" }), { source: "error" });
  assert.deepEqual(await readCreators({}, { key: "hpk_v1.local" }), { source: "error" });
  const { tables } = market();
  const failing = database({ tables, fail: { once: true } });
  assert.deepEqual(await readCreators({}, { database: failing.db }), { source: "error" });
  const retried = await readCreators({}, { database: failing.db });
  assert.equal(retried.source, "amplify");
  assert.equal(retried.creators.length, 1);
});

test("handle availability sees creators of every status, not only public ones", async () => {
  assert.deepEqual(await readHandleAvailability("mariana-fit", {}), { source: "demo", taken: true });
  assert.deepEqual(await readHandleAvailability("unknown-handle", {}), { source: "demo", taken: false });
  const { tables } = market();
  const { db } = database({ tables });
  assert.deepEqual(await readHandleAvailability("privada_ugc", { database: db }), { source: "amplify", taken: true });
  assert.deepEqual(await readHandleAvailability("nadie_ugc", { database: db }), { source: "amplify", taken: false });
  const broken = database({ tables, fail: {} });
  assert.deepEqual(await readHandleAvailability("ana_ugc", { database: broken.db }), { source: "error", taken: false });
});
