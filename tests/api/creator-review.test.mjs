import assert from "node:assert/strict";
import { createHash, randomUUID } from "node:crypto";
import { test } from "node:test";
import { clip } from "../fixtures/video.mjs";
import { register, sql } from "../local/helpers.mjs";
import { call, origin, refused, tokenOf } from "./call.mjs";
import { brand, post } from "./people.mjs";

const put = (user, path, body) => call(user, path, { method: "PUT", body });
const mePath = "/api/v1/me/creator", queue = "/api/v1/admin/creators";
const details = { legal_first_name: "Ana", legal_last_name: "García", birth_date: "1998-05-01" };
const submit = (user) => post(user, `${mePath}/submit-for-review`);
const decide = (admin, id, action, review_note) => post(admin, `${queue}/${id}/${action}`, { review_note });
const statusOf = async (id) => (await sql(`select status from creators where id = '${id}'`))[0].status;

async function upload(user, purpose = "test_video") {
  const body = { purpose, content_type: "video/mp4", size: clip.length, checksum: createHash("sha256").update(clip).digest("base64") };
  const started = await post(user, "/api/v1/uploads", body);
  assert.equal(started.status, 201, JSON.stringify(started.body));
  const sent = await fetch(started.body.upload_url, {
    method: "PUT", body: clip, headers: { "Content-Type": "video/mp4", "If-None-Match": "*" },
  });
  assert.ok(sent.ok);
  const done = await post(user, `/api/v1/uploads/${started.body.upload_id}/complete`, body);
  assert.equal(done.status, 200, JSON.stringify(done.body));
  return done.body.file_key;
}

/** A creator with every requirement except the test video. */
async function creator(user) {
  user ??= await register();
  const { status, body } = await post(user, mePath, {
    username: "t" + randomUUID().replaceAll("-", "").slice(0, 19), display_name: "Ana", country: "MX", state: "JAL",
    languages: ["es"], tagline: "Recetas", bio: "Cocino en casa.",
  });
  assert.equal(status, 201, JSON.stringify(body));
  const { body: { niches } } = await call(null, "/api/v1/niches");
  for (const answer of await Promise.all([
    put(user, `${mePath}/niches`, { niche_ids: [niches[0].id] }),
    put(user, "/api/v1/me/social-accounts", { social_accounts: [{ platform: "tiktok", handle: body.username, url: `https://www.tiktok.com/@${body.username}` }] }),
    put(user, `${mePath}/private-details`, details),
    call(user, `${mePath}/onboarding`, { method: "PATCH", body: { goal: "ugc_deals", plan: "starter" } }),
  ])) assert.ok(answer.status < 300, JSON.stringify(answer.body));
  await sql(`insert into creator_payout_accounts (creator_id, stripe_account_id, details_submitted, transfers_status, payouts_enabled, synced_at)
    values ('${body.id}', 'acct_${randomUUID()}', true, 'active', true, now())`);
  return { ...user, creatorId: body.id, username: body.username };
}

/** A creator whose profile waits for review. The certificate stands in for the video. */
async function waiting(user) {
  const ana = await creator(user);
  await sql(`update creators set academy_certified_at = now() where id = '${ana.creatorId}'`);
  const sent = await submit(ana);
  assert.equal(sent.status, 200, JSON.stringify(sent.body));
  return ana;
}

async function makeAdmin(roleKey, user) {
  user ??= await register();
  await sql(`insert into staff_members (user_id, created_by) values ('${user.id}', '${user.id}');
    insert into staff_member_roles (staff_user_id, role_id, granted_by)
      select '${user.id}', id, '${user.id}' from staff_roles where key = '${roleKey}'`);
  return user;
}

test("a new creator sends their profile, corrects it after a rejection and is approved", async () => {
  const [ana, eva, admin] = await Promise.all([creator(), creator(), makeAdmin("support")]);
  const path = "/api/v1/me/test-videos/1";
  refused(await submit(ana), 409, "test_video_missing");
  const [key, foreign, portfolio] = await Promise.all([upload(ana), upload(eva), upload(ana, "portfolio_video")]);
  assert.match(key, new RegExp(`^onset/creators/${ana.creatorId}/test-videos/`));
  for (const wrong of [foreign, portfolio, key.replace(/[^/]+$/, randomUUID()), "x", "", null]) {
    refused(await put(ana, path, { video_asset_id: wrong }), 400, "invalid_video_asset_id");
  }
  for (const position of ["0", "3", "x"]) refused(await put(ana, `/api/v1/me/test-videos/${position}`, { video_asset_id: key }), 400, "invalid_position");
  refused(await put(ana, path, "{"), 400, "invalid_body");
  // The second video is optional and does not replace the first.
  assert.equal((await put(ana, "/api/v1/me/test-videos/2", { video_asset_id: key })).status, 200);
  refused(await submit(ana), 409, "test_video_missing");
  const saved = await put(ana, path, { video_asset_id: key });
  assert.equal(saved.status, 200, JSON.stringify(saved.body));
  assert.deepEqual({ ...saved.body, updated_at: null }, { position: 1, video_asset_id: key, updated_at: null });

  const sent = await submit(ana);
  assert.equal(sent.status, 200, JSON.stringify(sent.body));
  assert.equal(sent.body.status, "in_review");
  refused(await submit(ana), 409, "creator_not_onboarding");
  refused(await put(ana, path, { video_asset_id: key }), 409, "creator_not_onboarding");

  const inQueue = async () => (await call(admin, `${queue}?status=in_review`)).body.creators.find(({ id }) => id === ana.creatorId);
  const shown = await inQueue();
  assert.deepEqual(Object.keys(shown).sort(), ["academy_certified_at", "bio", "country", "display_name", "id", "languages", "level", "niches",
    "review_note", "social_accounts", "state", "status", "submitted_at", "tagline", "test_videos", "username"]);
  assert.doesNotMatch(JSON.stringify(shown), /García|1998|onset\/creators/, "nothing private nor any key");
  assert.deepEqual(shown.test_videos.map(({ position, reviewed_at }) => [position, reviewed_at]), [[1, null], [2, null]]);
  const video = await fetch(`${origin}${queue}/${ana.creatorId}/test-videos/1/video?part=0`, { headers: { Authorization: "Bearer " + await tokenOf(admin) } });
  assert.equal(video.status, 200);
  assert.ok(Buffer.from(await video.arrayBuffer()).equals(clip));

  for (const note of [undefined, null, "", "   ", "x".repeat(2001)]) refused(await decide(admin, ana.creatorId, "reject", note), 400, "invalid_review_note");
  refused(await decide(admin, ana.creatorId, "reject", 7), 400, "invalid_body");
  const rejected = await decide(admin, ana.creatorId, "reject", "  Graba con más luz ");
  assert.equal(rejected.status, 200, JSON.stringify(rejected.body));
  assert.deepEqual([rejected.body.status, rejected.body.review_note], ["onboarding", "Graba con más luz"]);
  refused(await decide(admin, ana.creatorId, "reject", "Otra vez"), 409, "creator_not_in_review");
  refused(await decide(admin, ana.creatorId, "approve"), 409, "creator_not_in_review");
  assert.equal(await inQueue(), undefined);
  const review = async () => (await call(ana, `${mePath}/review`)).body;
  assert.deepEqual([(await review()).status, (await review()).review_note], ["onboarding", "Graba con más luz"]);
  assert.deepEqual(await sql(`select id from creator_level_changes where creator_id = '${ana.creatorId}'`), []);

  // A new video has not been evaluated.
  const reviewed = () => sql(`select reviewed_by, review_note from creator_test_videos where creator_id = '${ana.creatorId}' order by position`);
  const evaluated = { reviewed_by: admin.id, review_note: "Graba con más luz" };
  assert.deepEqual(await reviewed(), [evaluated, evaluated]);
  assert.equal((await put(ana, path, { video_asset_id: await upload(ana) })).status, 200);
  assert.deepEqual(await reviewed(), [{ reviewed_by: null, review_note: null }, evaluated]);
  assert.equal((await submit(ana)).status, 200);
  assert.equal((await inQueue()).review_note, "Graba con más luz", "the Admin sees what was asked for");

  const approved = await decide(admin, ana.creatorId, "approve", "Buen gancho");
  assert.equal(approved.status, 200, JSON.stringify(approved.body));
  assert.deepEqual([approved.body.status, approved.body.level, approved.body.review_note], ["active", "bronze", null]);
  assert.deepEqual([(await review()).status, (await review()).review_note], ["active", null]);
  assert.deepEqual(await sql(`select from_level, to_level, reason, decided_by from creator_level_changes where creator_id = '${ana.creatorId}'`),
    [{ from_level: null, to_level: "bronze", reason: "initial", decided_by: admin.id }]);
  assert.deepEqual(await sql(`select action, actor_user_id, reason from admin_audit_log where target_id = '${ana.creatorId}' order by occurred_at`), [
    { action: "creator.rejected", actor_user_id: admin.id, reason: "Graba con más luz" },
    { action: "creator.approved", actor_user_id: admin.id, reason: "Buen gancho" },
  ]);
  refused(await submit(ana), 409, "creator_not_onboarding");
});

test("an incomplete profile or an unverified identity is not sent", async () => {
  const ana = await creator();
  const id = ana.creatorId;
  await sql(`update creators set academy_certified_at = now() where id = '${id}'`);
  for (const [change, undo] of [
    ["update creators set tagline = null", "update creators set tagline = 'Recetas'"],
    ["update creators set bio = null", "update creators set bio = 'Cocino.'"],
    ["update creators set country = null", "update creators set country = 'MX'"],
    ["update creators set state = null", "update creators set state = 'JAL'"],
    ["update creators set languages = '{}'", "update creators set languages = '{es}'"],
  ]) {
    await sql(`${change} where id = '${id}'`);
    refused(await submit(ana), 409, "profile_incomplete");
    await sql(`${undo} where id = '${id}'`);
  }
  for (const column of ["goal", "plan"]) {
    const [{ value }] = await sql(`select ${column} as value from creator_onboarding_answers where creator_id = '${id}'`);
    await sql(`update creator_onboarding_answers set ${column} = null where creator_id = '${id}'`);
    refused(await submit(ana), 409, "profile_incomplete");
    await sql(`update creator_onboarding_answers set ${column} = '${value}' where creator_id = '${id}'`);
  }
  for (const [path, empty] of [[`${mePath}/niches`, { niche_ids: [] }], ["/api/v1/me/social-accounts", { social_accounts: [] }]]) {
    const other = await creator();
    assert.ok((await put(other, path, empty)).status < 300);
    refused(await submit(other), 409, "profile_incomplete");
  }
  await sql(`update creator_private_details set identity_verified_at = null where creator_id = '${id}'`);
  refused(await submit(ana), 409, "identity_not_verified");
  assert.equal(await statusOf(id), "onboarding");
  await sql(`update creator_private_details set identity_verified_at = now() where creator_id = '${id}'`);
  assert.equal((await submit(ana)).status, 200, "the certificate replaces the video, and Tax data are optional");

  // The identity is also verified when the payout account was ready first.
  const eva = await creator();
  await sql(`delete from creator_private_details where creator_id = '${eva.creatorId}'`);
  refused(await submit(eva), 409, "profile_incomplete");
  assert.equal((await put(eva, `${mePath}/private-details`, details)).status, 200);
  refused(await submit(eva), 409, "test_video_missing");
});

test("only an Admin with creator.verify decides, and never on their own profile", async () => {
  const [ana, eva, b, finance, support, superadmin] = await Promise.all([
    waiting(), waiting(), brand(), makeAdmin("finance"), makeAdmin("support"), makeAdmin("superadmin")]);
  const id = ana.creatorId;
  const video = (who) => call(who, `${queue}/${id}/test-videos/1/video`);
  for (const [who, status, code] of [[null, 401, "unauthenticated"], [ana, 403, "not_admin"], [eva, 403, "not_admin"],
    [b.user, 403, "not_admin"], [finance, 403, "permission_required"]]) {
    for (const action of ["approve", "reject"]) refused(await decide(who, id, action, "Nota"), status, code);
    refused(await video(who), status, code);
    if (who !== finance) refused(await call(who, queue), status, code);
  }
  assert.equal((await call(finance, `${queue}?status=in_review`)).status, 200, "any Admin lists");
  refused(await call(support, `${queue}?status=lost`), 400, "invalid_status");
  refused(await video(support), 404, "test_video_not_found");
  for (const missing of ["x", randomUUID()]) refused(await decide(support, missing, "approve"), 404, "creator_not_found");
  assert.equal(await statusOf(id), "in_review");

  // The routes of the creator are only for a creator.
  for (const [who, status, code] of [[null, 401, "unauthenticated"], [b.user, 403, "not_creator"]]) {
    refused(await submit(who), status, code);
    refused(await call(who, `${mePath}/review`), status, code);
    refused(await put(who, "/api/v1/me/test-videos/1", { video_asset_id: "x" }), status, code);
  }

  // An Admin who is also a creator.
  await makeAdmin("superadmin", ana);
  for (const action of ["approve", "reject"]) refused(await decide(ana, id, action, "Nota"), 403, "own_profile");
  assert.equal(await statusOf(id), "in_review");
  assert.equal((await decide(superadmin, id, "approve")).status, 200);
  assert.equal((await decide(ana, eva.creatorId, "approve")).status, 200, "but decides on the others");
});

test("simultaneous decisions and submissions leave one", async () => {
  const [ana, one, two] = await Promise.all([creator(), makeAdmin("support"), makeAdmin("superadmin")]);
  await sql(`update creators set academy_certified_at = now() where id = '${ana.creatorId}'`);
  const codes = (answers) => answers.map(({ status, body }) => (status === 200 ? "ok" : body.error.code)).sort();
  assert.deepEqual(codes(await Promise.all([submit(ana), submit(ana), submit(ana)])),
    ["creator_not_onboarding", "creator_not_onboarding", "ok"]);
  const answers = await Promise.all([
    decide(one, ana.creatorId, "approve"), decide(two, ana.creatorId, "approve"), decide(two, ana.creatorId, "reject", "No")]);
  assert.deepEqual(codes(answers), ["creator_not_in_review", "creator_not_in_review", "ok"]);
  const approved = answers[2].status !== 200;
  assert.equal(await statusOf(ana.creatorId), approved ? "active" : "onboarding");
  const count = async (table, column) => Number((await sql(`select count(*) as n from ${table} where ${column} = '${ana.creatorId}'`))[0].n);
  assert.equal(await count("creator_level_changes", "creator_id"), approved ? 1 : 0);
  assert.equal(await count("admin_audit_log", "target_id"), 1);
});
