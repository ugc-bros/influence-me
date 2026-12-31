import assert from "node:assert/strict";
import { createHash, randomUUID } from "node:crypto";
import { test } from "node:test";
import { clip } from "../fixtures/video.mjs";
import { register, sql } from "../local/helpers.mjs";
import { call, refused } from "./call.mjs";
import { creator } from "./people.mjs";

const path = "/api/v1/me/portfolio-videos";
const item = (id) => `${path}/${id}`;
const send = (method) => (user, target, body) => call(user, target, { method, body });
const post = send("POST"), patch = send("PATCH"), remove = send("DELETE");
const tag = () => randomUUID().replaceAll("-", "").slice(0, 20);

/** Uploads a real clip to the Creator's portfolio folder and returns its key. */
async function uploadVideo(user) {
  const body = {
    purpose: "portfolio_video", content_type: "video/mp4", size: clip.length,
    checksum: createHash("sha256").update(clip).digest("base64"),
  };
  const started = await post(user, "/api/v1/uploads", body);
  assert.equal(started.status, 201, JSON.stringify(started.body));
  const put = await fetch(started.body.upload_url, {
    method: "PUT", body: clip, redirect: "error",
    headers: { "Content-Type": "video/mp4", "If-None-Match": "*" },
  });
  assert.ok(put.ok);
  const completed = await post(user, `/api/v1/uploads/${started.body.upload_id}/complete`, body);
  assert.equal(completed.status, 200, JSON.stringify(completed.body));
  return completed.body.file_key;
}

async function catalog() {
  const [formats, sectors] = await Promise.all([call(null, "/api/v1/formats"), call(null, "/api/v1/sectors")]);
  assert.equal(formats.status, 200);
  assert.equal(sectors.status, 200);
  const [format, otherFormat] = formats.body.formats;
  const [sector, otherSector] = sectors.body.sectors;
  return {
    fields: {
      brand_name: "Café Lupita", product_name: "Café de olla",
      format_id: format.id, sector_id: sector.id, language: "es",
    },
    other: { format_id: otherFormat.id, sector_id: otherSector.id },
  };
}

test("every portfolio route needs a session, the terms and a creator profile", async () => {
  const [pending, person, who] = await Promise.all([register({ terms: false }), register(), creator()]);
  const routes = [["GET", path], ["POST", path], ["PATCH", item(randomUUID())], ["DELETE", item(randomUUID())]];
  for (const [method, route] of routes) {
    const body = method === "GET" || method === "DELETE" ? undefined : "{";
    refused(await call(null, route, { method, body }), 401, "unauthenticated");
    refused(await call(pending, route, { method, body }), 403, "terms_pending");
    refused(await call(person, route, { method, body }), 403, "not_creator");
  }
  assert.ok(who.creatorId);
});

test("a creator adds, lists, edits and deletes only their portfolio videos", async () => {
  const [ana, luz] = await Promise.all([creator(), creator()]);
  const { fields, other } = await catalog();

  const first = await post(ana, path, { ...fields, source_url: "https://videos.example/reel" });
  assert.equal(first.status, 201, JSON.stringify(first.body));
  const one = first.body;
  const { id, created_at: createdAt, updated_at: updatedAt, ...oneFields } = one;
  assert.match(id, /^[0-9a-f-]{36}$/);
  assert.ok(createdAt && updatedAt);
  assert.deepEqual(oneFields, {
    ...fields, video_asset_id: null, source_url: "https://videos.example/reel",
    verification: "declared", is_featured: false, position: 1, contract_id: null,
  });

  const key = await uploadVideo(ana);
  const second = await post(ana, path, { ...fields, video_asset_id: key });
  assert.equal(second.status, 201, JSON.stringify(second.body));
  const two = second.body;
  assert.deepEqual([two.video_asset_id, two.source_url, two.position], [key, null, 2]);

  const listed = await call(ana, path);
  assert.equal(listed.status, 200);
  assert.match(listed.headers.get("cache-control"), /no-store/);
  assert.deepEqual(listed.body, { portfolio_videos: [one, two] });
  assert.deepEqual((await call(luz, path)).body, { portfolio_videos: [] });

  const replacement = await uploadVideo(ana);
  const replaced = await patch(ana, item(two.id), { video_asset_id: replacement });
  assert.equal(replaced.status, 200, JSON.stringify(replaced.body));
  assert.deepEqual([replaced.body.video_asset_id, replaced.body.source_url], [replacement, null]);

  refused(await patch(luz, item(one.id), { brand_name: "Otra" }), 404, "portfolio_video_not_found");
  for (const missing of ["x", randomUUID()]) {
    refused(await patch(ana, item(missing), { brand_name: "Otra" }), 404, "portfolio_video_not_found");
  }
  const unchanged = await patch(ana, item(one.id), { brand_name: null, is_featured: null, source_url: null });
  assert.equal(unchanged.status, 200);
  const { updated_at: ignoredUpdatedAt, ...unchangedFields } = unchanged.body;
  assert.ok(ignoredUpdatedAt);
  assert.deepEqual(unchangedFields, { ...oneFields, id, created_at: createdAt });

  const edited = await patch(ana, item(one.id), {
    brand_name: "  Luma Glow ", product_name: "Sérum", ...other, language: "en",
    is_featured: true, position: 3,
  });
  assert.equal(edited.status, 200, JSON.stringify(edited.body));
  assert.deepEqual({
    brand_name: edited.body.brand_name, product_name: edited.body.product_name,
    format_id: edited.body.format_id, sector_id: edited.body.sector_id,
    language: edited.body.language, is_featured: edited.body.is_featured,
    position: edited.body.position, source_url: edited.body.source_url,
    verification: edited.body.verification,
  }, {
    brand_name: "Luma Glow", product_name: "Sérum", ...other, language: "en",
    is_featured: true, position: 3, source_url: one.source_url, verification: "declared",
  });

  const swapped = await patch(ana, item(two.id), {
    video_asset_id: "", source_url: "https://videos.example/swapped",
  });
  assert.equal(swapped.status, 200, JSON.stringify(swapped.body));
  assert.deepEqual([swapped.body.video_asset_id, swapped.body.source_url], [null, "https://videos.example/swapped"]);

  const ignored = await patch(ana, item(two.id), {
    verification: "verified", contract_id: randomUUID(), id: randomUUID(), creator_id: randomUUID(),
  });
  assert.equal(ignored.status, 200);
  assert.deepEqual([ignored.body.id, ignored.body.verification, ignored.body.contract_id], [two.id, "declared", null]);
  refused(await patch(ana, item(one.id), { source_url: "" }), 400, "invalid_video_asset_id");
  const afterRefusal = (await call(ana, path)).body.portfolio_videos.find((video) => video.id === one.id);
  assert.equal(afterRefusal.source_url, one.source_url);

  refused(await remove(luz, item(one.id)), 404, "portfolio_video_not_found");
  for (const missing of ["x", randomUUID()]) refused(await remove(ana, item(missing)), 404, "portfolio_video_not_found");
  const deleted = await remove(ana, item(one.id));
  assert.equal(deleted.status, 204);
  assert.equal(deleted.body, null);
  refused(await remove(ana, item(one.id)), 404, "portfolio_video_not_found");
  assert.deepEqual((await call(ana, path)).body.portfolio_videos.map(({ id: videoId }) => videoId), [two.id]);
  assert.deepEqual((await call(luz, path)).body, { portfolio_videos: [] });
});

test("portfolio videos validate their fields and file keys", async (t) => {
  const [ana, luz] = await Promise.all([creator(), creator()]);
  const { fields } = await catalog();
  const url = "https://videos.example/a";
  const withoutBrand = { ...fields };
  delete withoutBrand.brand_name;

  const inactiveFormat = (await sql(`insert into formats (key, name, is_active)
    values ('test_${tag()}', 'Test', false) returning id`))[0].id;
  const inactiveSector = (await sql(`insert into sectors (key, name, is_active)
    values ('test_${tag()}', 'Test', false) returning id`))[0].id;
  t.after(() => sql(`delete from formats where id = '${inactiveFormat}';
    delete from sectors where id = '${inactiveSector}';`));

  for (const [body, code] of [
    ["{", "invalid_body"],
    [{ ...fields, source_url: url, brand_name: 7 }, "invalid_body"],
    [{ ...fields, source_url: url, position: "1" }, "invalid_body"],
    [{ ...withoutBrand, source_url: url }, "invalid_brand_name"],
    [{ ...fields, source_url: url, brand_name: "" }, "invalid_brand_name"],
    [{ ...fields, source_url: url, brand_name: "x".repeat(81) }, "invalid_brand_name"],
    [{ ...fields, source_url: url, product_name: "x".repeat(101) }, "invalid_product_name"],
    [{ ...fields, source_url: url, format_id: "x" }, "invalid_format_id"],
    [{ ...fields, source_url: url, format_id: randomUUID() }, "invalid_format_id"],
    [{ ...fields, source_url: url, format_id: inactiveFormat }, "invalid_format_id"],
    [{ ...fields, source_url: url, sector_id: randomUUID() }, "invalid_sector_id"],
    [{ ...fields, source_url: url, sector_id: inactiveSector }, "invalid_sector_id"],
    [{ ...fields, source_url: url, language: "zz" }, "invalid_language"],
    [{ ...fields, source_url: "http://videos.example/a" }, "invalid_source_url"],
    [{ ...fields, source_url: "javascript:alert(1)" }, "invalid_source_url"],
    [{ ...fields, source_url: `https://videos.example/${"a".repeat(500)}` }, "invalid_source_url"],
    [{ ...fields }, "invalid_video_asset_id"],
    [{ ...fields, video_asset_id: "", source_url: "" }, "invalid_video_asset_id"],
    [{ ...fields, video_asset_id: "video", source_url: url }, "invalid_video_asset_id"],
    [{ ...fields, video_asset_id: `onset/creators/${luz.creatorId}/portfolio/${randomUUID()}`, source_url: url },
      "invalid_video_asset_id"],
    [{ ...fields, video_asset_id: `onset/creators/${ana.creatorId}/portfolio/${randomUUID()}/other`, source_url: url },
      "invalid_video_asset_id"],
    [{ ...fields, video_asset_id: `onset/creators/${ana.creatorId}/portfolio/${randomUUID()}`, source_url: url },
      "invalid_video_asset_id"],
    [{ ...fields, video_asset_id: `onset/brands/${randomUUID()}/logo/${randomUUID()}`, source_url: url },
      "invalid_video_asset_id"],
  ]) refused(await post(ana, path, body), 400, code);
  assert.deepEqual((await call(ana, path)).body, { portfolio_videos: [] });

  const created = await post(ana, path, { ...fields, source_url: url });
  assert.equal(created.status, 201, JSON.stringify(created.body));
  const id = created.body.id;
  for (const [body, code] of [
    ["{", "invalid_body"],
    [{ brand_name: 7 }, "invalid_body"],
    [{ position: "1" }, "invalid_body"],
    [{ brand_name: "" }, "invalid_brand_name"],
    [{ brand_name: "x".repeat(81) }, "invalid_brand_name"],
    [{ product_name: "x".repeat(101) }, "invalid_product_name"],
    [{ format_id: randomUUID() }, "invalid_format_id"],
    [{ sector_id: randomUUID() }, "invalid_sector_id"],
    [{ language: "zz" }, "invalid_language"],
    [{ source_url: "http://videos.example/a" }, "invalid_source_url"],
    [{ position: 0 }, "invalid_position"],
    [{ position: 1.5 }, "invalid_position"],
    [{ position: 1001 }, "invalid_position"],
    [{ position: 3000000000 }, "invalid_position"],
    [{ source_url: "" }, "invalid_video_asset_id"],
    [{ video_asset_id: `onset/creators/${ana.creatorId}/portfolio/${randomUUID()}` }, "invalid_video_asset_id"],
    [{ video_asset_id: `onset/creators/${luz.creatorId}/portfolio/${randomUUID()}` }, "invalid_video_asset_id"],
  ]) refused(await patch(ana, item(id), body), 400, code);
  const unchanged = { ...(await call(ana, path)).body.portfolio_videos[0] };
  const expected = { ...created.body };
  delete unchanged.created_at;
  delete unchanged.updated_at;
  delete expected.created_at;
  delete expected.updated_at;
  assert.deepEqual(unchanged, expected);

  const atLimit = await patch(ana, item(id), { position: 1000 });
  assert.equal(atLimit.status, 200);
  assert.equal(atLimit.body.position, 1000);
  const next = await post(ana, path, { ...fields, source_url: "https://videos.example/next" });
  assert.equal(next.status, 201);
});

test("a creator has at most 24 portfolio videos, even with two calls at once", async () => {
  const [ana, luz] = await Promise.all([creator(), creator()]);
  const { fields } = await catalog();
  const url = (number) => `https://videos.example/${number}`;
  for (let number = 0; number < 23; number++) {
    const created = await post(ana, path, { ...fields, source_url: url(number) });
    assert.equal(created.status, 201, JSON.stringify(created.body));
  }

  const both = await Promise.all([23, 24].map((number) => post(ana, path, { ...fields, source_url: url(number) })));
  assert.deepEqual(both.map(({ status }) => status).sort(), [201, 409]);
  refused(both.find(({ status }) => status === 409), 409, "portfolio_video_limit_reached");
  assert.equal((await call(ana, path)).body.portfolio_videos.length, 24);
  refused(await post(ana, path, { ...fields, source_url: url(25) }), 409, "portfolio_video_limit_reached");
  assert.equal((await post(luz, path, { ...fields, source_url: url(0) })).status, 201);

  const [first] = (await call(ana, path)).body.portfolio_videos;
  assert.equal((await remove(ana, item(first.id))).status, 204);
  assert.equal((await post(ana, path, { ...fields, source_url: url(25) })).status, 201);
  assert.equal((await call(ana, path)).body.portfolio_videos.length, 24);
});
