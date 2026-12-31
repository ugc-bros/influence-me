import assert from "node:assert/strict";
import { execFileSync } from "node:child_process";
import { createHash, randomUUID } from "node:crypto";
import { test } from "node:test";
import { marketSql } from "../fixtures/market.mjs";
import { register, sql } from "../local/helpers.mjs";
import { call, origin, refused, tokenOf } from "../api/call.mjs";
import { creator } from "../api/people.mjs";

const clip = execFileSync("ffmpeg", ["-v", "error", "-f", "lavfi", "-i", "testsrc2=size=64x64:rate=10", "-t", "1",
  "-c:v", "libx264", "-pix_fmt", "yuv420p", "-movflags", "frag_keyframe+empty_moov", "-f", "mp4", "pipe:1"]);
const png = Buffer.from("iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mNk+M9QDwADhgGAWjR9awAAAABJRU5ErkJggg==", "base64");
const otherPng = execFileSync("ffmpeg", ["-v", "error", "-f", "lavfi", "-i", "color=c=red:size=2x2", "-frames:v", "1",
  "-c:v", "png", "-f", "image2pipe", "pipe:1"]);
const pdf = Buffer.from("%PDF-1.4\n%%EOF\n");

const describe = (file, content_type, target) => ({
  ...target, content_type, size: file.length, checksum: createHash("sha256").update(file).digest("base64"),
});
const start = (user, body) => call(user, "/api/v1/uploads", { method: "POST", body });
const complete = (user, id, body) => call(user, `/api/v1/uploads/${id}/complete`, { method: "POST", body });

/** Starts an upload and sends the file to the signed URL. */
async function send(user, body, file) {
  const { status, body: upload } = await start(user, body);
  assert.equal(status, 201, JSON.stringify(upload));
  assert.deepEqual(Object.keys(upload).sort(), ["upload_id", "upload_url"]);
  const put = (data) => fetch(upload.upload_url, {
    method: "PUT", body: data, redirect: "error", headers: { "Content-Type": body.content_type, "If-None-Match": "*" },
  });
  assert.equal((await put(Buffer.concat([file, file]))).ok, false, "the URL only takes the announced size");
  assert.ok((await put(file)).ok);
  assert.equal((await put(file)).ok, false, "the URL works once");
  return upload.upload_id;
}

async function upload(user, body, file) {
  const id = await send(user, body, file);
  const { status, body: saved } = await complete(user, id, body);
  assert.equal(status, 200, JSON.stringify(saved));
  assert.deepEqual(Object.keys(saved), ["file_key"]);
  return { id, key: saved.file_key };
}

const versionVideo = (version) => `/api/v1/deliverable-versions/${version}/video`;
async function readVideo(user, path) {
  const response = await fetch(`${origin}${path}?part=0`, {
    headers: { Authorization: "Bearer " + await tokenOf(user) },
  });
  assert.equal(response.status, 200);
  assert.match(response.headers.get("cache-control"), /no-store/);
  assert.equal(response.headers.get("content-type"), "video/mp4");
  assert.equal(response.headers.get("x-video-bytes"), String(clip.length));
  return Buffer.from(await response.arrayBuffer());
}
const readRefused = async (user, version, status, code, query = "") =>
  refused(await call(user, versionVideo(version) + query), status, code);

/** A brand and a creator with an active Classic contract. No route creates contracts yet. */
async function market() {
  const [owner, member, creator, admin] = await Promise.all([0, 1, 2, 3].map(() => register()));
  await sql(marketSql({
    tag: randomUUID().replaceAll("-", ""), owner: owner.id, member: member.id, creator: creator.id, admin: admin.id,
  }));
  const [ids] = await sql(`select c.id as contract, c.brand_id as brand, c.campaign_id as campaign, d.id as deliverable, v.id as version
    from contracts c join creators p on p.id = c.creator_id join deliverables d on d.contract_id = c.id
    join deliverable_versions v on v.deliverable_id = d.id where p.user_id = '${creator.id}'`);
  return { owner, member, creator, ...ids };
}
const set = (table, id, changes) => sql(`update ${table} set ${changes} where id = '${id}'`);

test("the video of a deliverable belongs to the parties of its contract", async () => {
  const [mine, other] = await Promise.all([market(), market()]);
  const { creator, contract, deliverable, version } = mine;
  const body = describe(clip, "video/mp4", { purpose: "deliverable_video", deliverable_id: deliverable });

  // A creator in the campaign, but without a contract.
  const candidate = await register();
  const { body: profile } = await call(candidate, "/api/v1/me/creator", {
    method: "POST", body: { username: "t" + randomUUID().replaceAll("-", "").slice(0, 19), display_name: "Ana" },
  });
  await sql(`insert into candidacies (campaign_id, creator_id, origin, status, initiated_by, proposed_amount_cents)
    values ('${mine.campaign}', '${profile.id}', 'application', 'accepted', '${candidate.id}', 60000)`);

  const outsiders = [candidate, other.creator, other.owner];
  const id = await send(creator, body, clip);
  refused(await start(null, body), 401, "unauthenticated");
  refused(await complete(null, id, body), 401, "unauthenticated");
  for (const who of [...outsiders, mine.owner, mine.member]) {
    refused(await start(who, body), 404, "deliverable_not_found");
    refused(await complete(who, id, body), 404, "deliverable_not_found");
  }
  // Someone else's upload is not found from another deliverable either.
  refused(await complete(other.creator, id, { ...body, deliverable_id: other.deliverable }), 404, "upload_not_found");

  const { status, body: { file_key } } = await complete(creator, id, body);
  assert.equal(status, 200);
  assert.equal(file_key, `onset/contracts/${contract}/deliverables/${deliverable}/${id}`);
  assert.deepEqual((await complete(creator, id, body)).body, { file_key }, "a retry gets the same key");

  await readRefused(creator, version, 404, "video_not_found");
  await set("deliverable_versions", version, `video_asset_id = '${file_key}'`);
  for (const who of [creator, mine.owner, mine.member]) assert.ok((await readVideo(who, versionVideo(version))).equals(clip));
  await readRefused(null, version, 401, "unauthenticated");
  for (const who of outsiders) await readRefused(who, version, 404, "version_not_found");
  for (const missing of ["x", randomUUID()]) await readRefused(creator, missing, 404, "version_not_found");
  for (const part of ["-1", "x", "1", "999"]) await readRefused(creator, version, 400, "invalid_part", `?part=${part}`);

  // Not even a version that points to another contract's file opens it.
  await set("deliverable_versions", other.version, `video_asset_id = '${file_key}'`);
  await readRefused(other.creator, other.version, 404, "video_not_found");
});

test("only an open deliverable of an active Classic contract takes a video", async () => {
  const { creator, contract, deliverable } = await market();
  const body = describe(clip, "video/mp4", { purpose: "deliverable_video", deliverable_id: deliverable });
  const id = await send(creator, body, clip);
  for (const [table, row, change, undo] of [
    ["deliverables", deliverable, "status = 'submitted'", "status = 'changes_requested'"],
    ["deliverables", deliverable, "status = 'approved'", "status = 'pending'"],
    ["contracts", contract, "status = 'pending_signature'", "status = 'active'"],
    ["contracts", contract, "kind = 'canvas'", "kind = 'classic'"],
  ]) {
    await set(table, row, change);
    refused(await start(creator, body), 409, "deliverable_not_open");
    refused(await complete(creator, id, body), 409, "deliverable_not_open");
    await set(table, row, undo);
    assert.equal((await start(creator, body)).status, 201, undo);
  }
});

test("a logo needs brand.manage and evidence belongs to the creator", async () => {
  const { owner, member, creator, brand, contract } = await market();
  const logo = describe(png, "image/png", { purpose: "logo", brand_id: brand });
  const saved = await upload(owner, logo, png);
  assert.equal(saved.key, `onset/brands/${brand}/logo/${saved.id}`);
  refused(await start(member, logo), 403, "permission_required");
  refused(await complete(member, saved.id, logo), 403, "permission_required");
  refused(await start(creator, logo), 404, "brand_not_found");
  refused(await start(owner, { ...logo, brand_id: randomUUID() }), 404, "brand_not_found");

  const evidence = describe(pdf, "application/pdf", { purpose: "evidence", contract_id: contract });
  const proof = await upload(creator, evidence, pdf);
  assert.equal(proof.key, `onset/contracts/${contract}/evidence/${proof.id}`);
  for (const who of [owner, member, await register()]) {
    refused(await start(who, evidence), 404, "contract_not_found");
    refused(await complete(who, proof.id, evidence), 404, "contract_not_found");
  }
  await set("contracts", contract, "status = 'completed'");
  refused(await start(creator, evidence), 409, "contract_not_active");
});

test("a brand saves, replaces and removes its logo", async () => {
  const { owner, member, brand } = await market();
  const stranger = await market();
  const path = `/api/v1/brands/${brand}`;
  const patch = (who, body, to = path) => call(who, to, { method: "PATCH", body });
  const logo = (file) => describe(file, "image/png", { purpose: "logo", brand_id: brand });
  const bytesOf = async (url) => {
    const response = await fetch(url);
    assert.equal(response.status, 200);
    return Buffer.from(await response.arrayBuffer());
  };

  const first = await upload(owner, logo(png), png);
  const saved = await patch(owner, { logo_file_key: first.key });
  assert.equal(saved.status, 200, JSON.stringify(saved.body));
  assert.equal(saved.body.logo_file_key, first.key);
  assert.ok((await bytesOf(saved.body.logo_url)).equals(png));

  // A member without brand.manage reads the logo but cannot change it.
  refused(await patch(member, { logo_file_key: "" }), 403, "permission_required");
  const seen = await call(member, path);
  assert.equal(seen.status, 200);
  assert.equal(seen.body.logo_file_key, first.key);
  assert.ok((await bytesOf(seen.body.logo_url)).equals(png));

  // The identifier in the path is read in any case; the logo folder is the lowercase one.
  const second = await upload(owner, logo(otherPng), otherPng);
  const replaced = await patch(owner, { logo_file_key: second.key }, `/api/v1/brands/${brand.toUpperCase()}`);
  assert.equal(replaced.status, 200, JSON.stringify(replaced.body));
  assert.equal(replaced.body.logo_file_key, second.key);
  assert.ok((await bytesOf(replaced.body.logo_url)).equals(otherPng));

  // Another Brand's logo, a staged file and a key without a file are refused, and nothing else changes.
  const theirs = await upload(stranger.owner, describe(png, "image/png", { purpose: "logo", brand_id: stranger.brand }), png);
  const staged = `onset/staging/brands/${brand}/logo/${await send(owner, logo(png), png)}`;
  for (const logo_file_key of [theirs.key, staged, `onset/brands/${brand}/logo/${randomUUID()}`, "x"]) {
    refused(await patch(owner, { description: "Nuevo", logo_file_key }), 400, "invalid_logo_file_key");
  }
  const kept = await call(owner, path);
  assert.deepEqual([kept.body.logo_file_key, kept.body.description], [second.key, null]);

  // Editing other fields, even the country, keeps the logo.
  const [{ country }] = await sql(`select country from brands where id = '${brand}'`);
  const moved = country === "MX" ? { country: "US", charge_currency: "USD" } : { country: "MX", charge_currency: "MXN" };
  for (const changes of [{ description: "Nuevo" }, moved]) {
    const edited = await patch(owner, changes);
    assert.equal(edited.status, 200, JSON.stringify(edited.body));
    assert.equal(edited.body.logo_file_key, second.key);
    assert.ok((await bytesOf(edited.body.logo_url)).equals(otherPng));
  }

  const removed = await patch(owner, { logo_file_key: "" });
  assert.equal(removed.status, 200, JSON.stringify(removed.body));
  assert.deepEqual([removed.body.logo_file_key, removed.body.logo_url], [null, null]);
  const afterwards = await call(owner, path);
  assert.equal(afterwards.body.logo_url, null);
  assert.ok((await bytesOf(replaced.body.logo_url)).equals(otherPng), "the previous file stays in storage");
});

test("a portfolio video belongs to the creator", async () => {
  const ana = await creator();
  const outsider = await register();
  const body = describe(clip, "video/mp4", { purpose: "portfolio_video" });
  const saved = await upload(ana, body, clip);
  assert.equal(saved.key, `onset/creators/${ana.creatorId}/portfolio/${saved.id}`);
  refused(await start(null, body), 401, "unauthenticated");
  refused(await start(outsider, body), 403, "not_creator");
  refused(await complete(outsider, saved.id, body), 403, "not_creator");
  refused(await start(ana, { ...body, content_type: "image/png" }), 400, "invalid_content_type");

  const [ids] = await sql(`select (select id from formats where is_active limit 1) as format_id,
    (select id from sectors where is_active limit 1) as sector_id`);
  const add = async (media) => {
    const { status, body: video } = await call(ana, "/api/v1/me/portfolio-videos", {
      method: "POST", body: { brand_name: "Orbit", product_name: "Notes", language: "es", ...ids, ...media },
    });
    assert.equal(status, 201, JSON.stringify(video));
    return `/api/v1/me/portfolio-videos/${video.id}/video`;
  };
  const path = await add({ video_asset_id: saved.key });
  assert.ok((await readVideo(ana, path)).equals(clip));
  refused(await call(null, path), 401, "unauthenticated");
  refused(await call(outsider, path), 403, "not_creator");
  refused(await call(await creator(), path), 404, "portfolio_video_not_found");
  refused(await call(ana, "/api/v1/me/portfolio-videos/x/video"), 404, "portfolio_video_not_found");
  for (const part of ["-1", "x", "1"]) refused(await call(ana, `${path}?part=${part}`), 400, "invalid_part");
  refused(await call(ana, await add({ source_url: "https://example.com/video" })), 404, "video_not_found");
});

test("the file must be what was announced", async () => {
  const { owner, creator, brand, contract, deliverable } = await market();
  const logo = describe(png, "image/png", { purpose: "logo", brand_id: brand });
  const evidence = describe(pdf, "application/pdf", { purpose: "evidence", contract_id: contract });
  const video = describe(clip, "video/mp4", { purpose: "deliverable_video", deliverable_id: deliverable });
  const mebibyte = 1024 * 1024;
  for (const [who, body, field] of [
    [owner, { ...logo, purpose: "other" }, "purpose"], [owner, { ...logo, purpose: undefined }, "purpose"],
    [owner, { ...logo, content_type: "image/svg+xml" }, "content_type"], [owner, { ...logo, content_type: "application/pdf" }, "content_type"],
    [owner, { ...logo, size: 5 * mebibyte + 1 }, "size"], [owner, { ...logo, size: 0 }, "size"], [owner, { ...logo, size: 1.5 }, "size"],
    [owner, { ...logo, checksum: "bad" }, "checksum"], [owner, { ...logo, brand_id: "x" }, "brand_id"],
    [owner, { ...logo, size: "10" }, "body"], [owner, "{", "body"],
    [creator, { ...evidence, size: 10 * mebibyte + 1 }, "size"], [creator, { ...evidence, contract_id: undefined }, "contract_id"],
    [creator, { ...video, content_type: "image/png" }, "content_type"], [creator, { ...video, size: 100 * mebibyte + 1 }, "size"],
    [creator, { ...video, deliverable_id: "x" }, "deliverable_id"],
  ]) refused(await start(who, body), 400, `invalid_${field}`);

  for (const missing of ["x", randomUUID()]) refused(await complete(owner, missing, logo), 404, "upload_not_found");

  // Another kind of file under an allowed type.
  const text = Buffer.from("not a video or an image");
  for (const [who, body] of [
    [owner, describe(text, "image/png", { purpose: "logo", brand_id: brand })],
    [creator, describe(text, "application/pdf", { purpose: "evidence", contract_id: contract })],
    [creator, describe(text, "video/mp4", { purpose: "deliverable_video", deliverable_id: deliverable })],
  ]) refused(await complete(who, await send(who, body, text), body), 400, "invalid_file");

  // What is completed must match what was uploaded.
  const id = await send(owner, logo, png);
  for (const change of [{ size: png.length + 1 }, { content_type: "image/jpeg" }, { checksum: Buffer.alloc(32).toString("base64") }]) {
    refused(await complete(owner, id, { ...logo, ...change }), 400, "invalid_file");
  }
  assert.equal((await complete(owner, id, logo)).status, 200);
});
