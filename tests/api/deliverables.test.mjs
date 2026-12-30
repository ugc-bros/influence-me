import assert from "node:assert/strict";
import { createHash, randomUUID } from "node:crypto";
import { test } from "node:test";
import { marketSql } from "../fixtures/market.mjs";
import { clip } from "../fixtures/video.mjs";
import { register, sql } from "../local/helpers.mjs";
import { call, refused } from "./call.mjs";
import { brand, creator, post } from "./people.mjs";

const read = (user, id) => call(user, `/api/v1/deliverables/${id}`);
const submit = (user, id, body) => post(user, `/api/v1/deliverables/${id}/versions`, body);
const decide = (user, id, body) => post(user, `/api/v1/deliverable-versions/${id}/decision`, body);
const videoKey = (contract, deliverable, upload = randomUUID()) =>
  `onset/contracts/${contract}/deliverables/${deliverable}/${upload}`;
const versionKeys = ["decided_at", "decision", "decision_comment", "id", "round", "submitted_at"];

/** Uploads a real video for the deliverable and returns its final key. */
async function storedVideo(user, deliverable) {
  const body = {
    purpose: "deliverable_video", deliverable_id: deliverable, content_type: "video/mp4",
    size: clip.length, checksum: createHash("sha256").update(clip).digest("base64"),
  };
  const started = await post(user, "/api/v1/uploads", body);
  assert.equal(started.status, 201, JSON.stringify(started.body));
  const put = await fetch(started.body.upload_url, {
    method: "PUT", body: clip, redirect: "error",
    headers: { "Content-Type": body.content_type, "If-None-Match": "*" },
  });
  assert.ok(put.ok, "the video could not be uploaded");
  const completed = await post(user, `/api/v1/uploads/${started.body.upload_id}/complete`, body);
  assert.equal(completed.status, 200, JSON.stringify(completed.body));
  return completed.body.file_key;
}

/** A brand and a creator with an active Classic contract, not yet decided by both. */
async function classicContract() {
  const [b, ana] = await Promise.all([brand(), creator()]);
  await sql(`update creators set status = 'active' where id = '${ana.creatorId}';
    insert into creator_payout_accounts (creator_id, stripe_account_id, transfers_status, payouts_enabled, synced_at)
    values ('${ana.creatorId}', 'acct_${randomUUID()}', 'active', true, now())`);
  const candidacy = await b.invited(await b.campaign(), ana);
  assert.equal((await post(ana, `/api/v1/candidacies/${candidacy}/respond`, { proposed_amount_cents: 60000 })).status, 200);
  const accepted = await post(b.user, `/api/v1/candidacies/${candidacy}/accept`);
  assert.equal(accepted.status, 201, JSON.stringify(accepted.body));
  const contract = accepted.body.id;
  for (const who of [ana, b.user]) {
    assert.equal((await post(who, `/api/v1/contracts/${contract}/sign`, { method: "click" })).status, 200);
  }
  const [{ id: deliverable }] = await sql(`select id from deliverables where contract_id = '${contract}'`);
  return { b, ana, contract, deliverable };
}

/** A brand and a creator with a row in every business table. */
async function market() {
  const [owner, member, ana, admin] = await Promise.all([0, 1, 2, 3].map(() => register()));
  const tag = randomUUID().replaceAll("-", "");
  await sql(marketSql({ tag, owner: owner.id, member: member.id, creator: ana.id, admin: admin.id }));
  const [ids] = await sql(`select c.id as contract, c.brand_id as brand, c.campaign_id as campaign, d.id as deliverable,
      v.id as version, pub.id as publication
    from contracts c join creators r on r.id = c.creator_id
    join deliverables d on d.contract_id = c.id
    join deliverable_versions v on v.deliverable_id = d.id
    join publications pub on pub.deliverable_id = d.id
    where r.user_id = '${ana.id}'`);
  return { tag, owner, member, ana, admin, ...ids };
}

test("both parties read a deliverable with its versions, publication and view readings", async () => {
  const [mine, other, stranger] = await Promise.all([market(), market(), register()]);
  await sql(`delete from view_readings where publication_id = '${mine.publication}';
    insert into view_readings (publication_id, read_at, views, likes, comments, shares, source) values
      ('${mine.publication}', '2026-11-03T10:00:00Z', 25, 2, 1, 0, 'connected_api'),
      ('${mine.publication}', '2026-11-02T10:00:00Z', 10, 1, 0, 0, 'public_scrape')`);

  const { status, headers, body } = await read(mine.ana, mine.deliverable);
  assert.equal(status, 200, JSON.stringify(body));
  assert.match(headers.get("cache-control"), /no-store/);
  assert.deepEqual(Object.keys(body).sort(), ["created_at", "due_at", "id", "invalid_reason", "period_id", "publication",
    "sequence", "status", "updated_at", "validation", "versions", "view_readings"]);
  assert.deepEqual([body.id, body.status, body.validation], [mine.deliverable, "pending", null]);
  assert.deepEqual(body.versions.map(({ id, round, decision }) => [id, round, decision]), [[mine.version, 0, null]]);
  assert.deepEqual(Object.keys(body.versions[0]).sort(), versionKeys);
  assert.deepEqual(Object.keys(body.publication).sort(),
    ["external_post_id", "id", "platform", "published_at", "social_account_id", "url"]);
  assert.deepEqual(body.view_readings.map(({ views, likes, comments, shares, source }) =>
    [views, likes, comments, shares, source]), [[10, 1, 0, 0, "public_scrape"], [25, 2, 1, 0, "connected_api"]]);
  assert.deepEqual(Object.keys(body.view_readings[0]).sort(),
    ["comments", "id", "likes", "read_at", "shares", "source", "views"]);

  for (const who of [mine.owner, mine.member]) assert.deepEqual((await read(who, mine.deliverable)).body, body);
  refused(await read(null, mine.deliverable), 401, "unauthenticated");
  for (const who of [other.ana, other.owner, other.member, stranger]) {
    refused(await read(who, mine.deliverable), 404, "deliverable_not_found");
  }
  for (const missing of ["x", randomUUID()]) refused(await read(mine.ana, missing), 404, "deliverable_not_found");
});

test("a creator uploads versions and the brand decides each one once", async () => {
  const [{ b, ana, contract, deliverable }, otherBrand, strangerCreator] = await Promise.all([
    classicContract(), brand(), creator(),
  ]);
  const missingKey = videoKey(contract, deliverable);
  const body = { video_asset_id: missingKey };

  refused(await submit(null, deliverable, body), 401, "unauthenticated");
  refused(await read(null, deliverable), 401, "unauthenticated");
  for (const who of [strangerCreator, otherBrand.user]) refused(await submit(who, deliverable, body), 404, "deliverable_not_found");
  refused(await submit(b.user, deliverable, body), 404, "deliverable_not_found");
  for (const missing of ["x", randomUUID()]) refused(await submit(ana, missing, body), 404, "deliverable_not_found");

  // A key with the right shape but no stored file is not a video.
  refused(await submit(ana, deliverable, body), 400, "invalid_video_asset_id");
  for (const [input, code] of [
    [{}, "invalid_video_asset_id"], [{ video_asset_id: 1 }, "invalid_body"],
    [{ video_asset_id: "x" }, "invalid_video_asset_id"],
    [{ video_asset_id: videoKey(contract, randomUUID()) }, "invalid_video_asset_id"],
    [{ video_asset_id: videoKey(randomUUID(), deliverable) }, "invalid_video_asset_id"],
  ]) refused(await submit(ana, deliverable, input), 400, code);
  const [{ status: stillPending, versions: noVersions }] = await sql(`select d.status,
      (select count(*)::int from deliverable_versions v where v.deliverable_id = d.id) as versions
    from deliverables d where d.id = '${deliverable}'`);
  assert.deepEqual([stillPending, Number(noVersions)], ["pending", 0]);

  const key = await storedVideo(ana, deliverable);
  const saved = { video_asset_id: key };
  // Two uploads at once pick one round; the other sees the deliverable waiting for the Brand.
  const raced = await Promise.all([submit(ana, deliverable, saved), submit(ana, deliverable, saved)]);
  assert.deepEqual(raced.map(({ status }) => status).sort(), [201, 409]);
  const created = raced.find(({ status }) => status === 201).body;
  assert.deepEqual(Object.keys(created).sort(), versionKeys);
  assert.deepEqual([created.round, created.decision, created.decision_comment, created.decided_at], [0, null, null, null]);
  refused(raced.find(({ status }) => status === 409), 409, "deliverable_not_open");
  const version0 = created.id;
  let detail = (await read(ana, deliverable)).body;
  assert.deepEqual([detail.status, detail.validation, detail.versions.length, detail.publication, detail.view_readings],
    ["submitted", null, 1, null, []]);
  refused(await submit(ana, deliverable, saved), 409, "deliverable_not_open");

  for (const who of [null, ana, otherBrand.user]) {
    refused(await decide(who, version0, { decision: "approved" }), who ? 404 : 401, who ? "version_not_found" : "unauthenticated");
  }
  for (const missing of ["x", randomUUID()]) {
    refused(await decide(b.user, missing, { decision: "approved" }), 404, "version_not_found");
  }
  for (const [input, code] of [
    [{}, "invalid_decision"], [{ decision: "auto_approved" }, "invalid_decision"], [{ decision: 1 }, "invalid_body"],
    [{ decision: "changes_requested" }, "invalid_decision_comment"],
    [{ decision: "changes_requested", decision_comment: "   " }, "invalid_decision_comment"],
    [{ decision: "changes_requested", decision_comment: "x".repeat(2001) }, "invalid_decision_comment"],
    [{ decision: "approved", decision_comment: 1 }, "invalid_body"],
  ]) refused(await decide(b.user, version0, input), 400, code);

  const changes = await decide(b.user, version0, { decision: "changes_requested", decision_comment: " Más luz " });
  assert.equal(changes.status, 200, JSON.stringify(changes.body));
  assert.deepEqual(Object.keys(changes.body).sort(), versionKeys);
  assert.deepEqual([changes.body.id, changes.body.round, changes.body.decision, changes.body.decision_comment],
    [version0, 0, "changes_requested", "Más luz"]);
  assert.ok(changes.body.decided_at);
  detail = (await read(ana, deliverable)).body;
  assert.deepEqual([detail.status, detail.validation], ["changes_requested", null]);
  refused(await decide(b.user, version0, { decision: "approved" }), 409, "already_decided");
  assert.deepEqual((await read(ana, deliverable)).body.versions[0].decision, "changes_requested");

  const second = await submit(ana, deliverable, { video_asset_id: await storedVideo(ana, deliverable) });
  assert.equal(second.status, 201, JSON.stringify(second.body));
  const version1 = second.body.id;
  assert.equal(second.body.round, 1);
  // The Contract allows one round of changes, so the Brand can no longer ask for more.
  refused(await decide(b.user, version1, { decision: "changes_requested", decision_comment: "Otra vez" }),
    409, "revision_rounds_exhausted");
  assert.deepEqual((await sql(`select v.decision, d.status from deliverable_versions v
      join deliverables d on d.id = v.deliverable_id where v.id = '${version1}'`))[0],
    { decision: null, status: "submitted" });

  // Two decisions at once write it once, and both sides see the same outcome.
  const decisions = await Promise.all([
    decide(b.user, version1, { decision: "approved" }),
    decide(b.user, version1, { decision: "approved" }),
  ]);
  assert.deepEqual(decisions.map(({ status }) => status).sort(), [200, 409]);
  refused(decisions.find(({ status }) => status === 409), 409, "already_decided");
  const approved = decisions.find(({ status }) => status === 200).body;
  assert.deepEqual([approved.id, approved.round, approved.decision, approved.decision_comment], [version1, 1, "approved", null]);
  detail = (await read(b.user, deliverable)).body;
  assert.deepEqual([detail.status, detail.validation, detail.versions.map(({ round, decision }) => [round, decision])],
    ["approved", "valid", [[0, "changes_requested"], [1, "approved"]]]);
  const [stored] = await sql(`select d.validated_by, v.decided_by from deliverables d
      join deliverable_versions v on v.deliverable_id = d.id where v.id = '${version1}'`);
  assert.deepEqual(stored, { validated_by: b.user.id, decided_by: b.user.id });
  refused(await decide(b.user, version0, { decision: "approved" }), 409, "already_decided");
  refused(await submit(ana, deliverable, saved), 409, "deliverable_not_open");
});

test("versions are only for classic open deliverables, and a creator outside the contract is not found", async () => {
  const [mine, other] = await Promise.all([market(), market()]);
  await sql(`delete from deliverable_versions where deliverable_id = '${mine.deliverable}';
    update deliverables set status = 'pending', validation = null, validated_by = null where id = '${mine.deliverable}';`);
  const key = await storedVideo(mine.ana, mine.deliverable);
  const body = { video_asset_id: key };
  const set = (table, id, changes, column = "id") => sql(`update ${table} set ${changes} where ${column} = '${id}'`);

  // Another deliverable's key is not this deliverable's video.
  refused(await submit(mine.ana, mine.deliverable, { video_asset_id: videoKey(other.contract, other.deliverable) }),
    400, "invalid_video_asset_id");
  refused(await submit(mine.ana, mine.deliverable, { video_asset_id: videoKey(mine.contract, other.deliverable) }),
    400, "invalid_video_asset_id");
  refused(await submit(other.ana, mine.deliverable, body), 404, "deliverable_not_found");
  refused(await submit(mine.owner, mine.deliverable, body), 404, "deliverable_not_found");

  for (const [table, id, change, undo] of [
    ["contracts", mine.contract, "kind = 'canvas'", "kind = 'classic'"],
    ["contracts", mine.contract, "status = 'pending_signature'", "status = 'active'"],
    ["deliverables", mine.deliverable, "status = 'submitted'", "status = 'pending'"],
  ]) {
    await set(table, id, change);
    refused(await submit(mine.ana, mine.deliverable, body), 409, "deliverable_not_open");
    await set(table, id, undo);
  }

  // With no changes allowed, the first Version is still allowed but changes are not.
  await set("contract_classic_terms", mine.contract, "max_revision_rounds = 0", "contract_id");
  assert.equal((await submit(mine.ana, mine.deliverable, body)).status, 201);
  // A Version that waits for the Brand cannot be decided in Canvas or before submitting.
  await set("contracts", mine.contract, "kind = 'canvas'");
  const [{ id: version }] = await sql(`select id from deliverable_versions where deliverable_id = '${mine.deliverable}'`);
  refused(await decide(mine.owner, version, { decision: "approved" }), 409, "version_not_waiting");
  await set("contracts", mine.contract, "kind = 'classic'");
  // Nor in a Contract that is over.
  for (const status of ["completed", "terminated", "cancelled"]) {
    await set("contracts", mine.contract, `status = '${status}'${status === "terminated" ? ", termination_reason = 'brand_cancelled'" : ""}`);
    refused(await decide(mine.owner, version, { decision: "approved" }), 409, "version_not_waiting");
    await set("contracts", mine.contract, "status = 'active', termination_reason = null");
  }
  refused(await decide(mine.owner, version, { decision: "changes_requested", decision_comment: "Más luz" }),
    409, "revision_rounds_exhausted");
  // With the only round used, the Creator cannot submit another Version either.
  await set("deliverables", mine.deliverable, "status = 'changes_requested'");
  refused(await submit(mine.ana, mine.deliverable, body), 409, "revision_rounds_exhausted");

  // A paused Contract still waits for the decision, and any Member of the Brand can take it.
  await set("deliverables", mine.deliverable, "status = 'submitted'");
  await set("contracts", mine.contract, "status = 'paused'");
  const approved = await decide(mine.member, version, { decision: "approved" });
  assert.equal(approved.status, 200, JSON.stringify(approved.body));
  assert.equal(approved.body.decision, "approved");
});
