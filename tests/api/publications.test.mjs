import assert from "node:assert/strict";
import { randomBytes, randomUUID } from "node:crypto";
import { test } from "node:test";
import { register, sql } from "../local/helpers.mjs";
import { call, refused } from "./call.mjs";
import { brand, creator, post } from "./people.mjs";

const socialPath = "/api/v1/me/social-accounts";
const read = (user, id) => call(user, `/api/v1/deliverables/${id}`);
const record = (user, deliverable, body) => post(user, `/api/v1/deliverables/${deliverable}/publication`, body);
const publicationKeys = ["external_post_id", "id", "platform", "published_at", "social_account_id", "url"];
const postId = () => randomBytes(6).readUIntBE(0, 6).toString();
const youtubeId = () => randomBytes(9).toString("base64url").slice(0, 11);
const tiktokUrl = (id) => `https://www.tiktok.com/@ana/video/${id}`;
const youtubeUrl = (id) => `https://www.youtube.com/watch?v=${id}`;

async function setAccounts(user, accounts) {
  const { status, body } = await call(user, socialPath, { method: "PUT", body: { social_accounts: accounts } });
  assert.equal(status, 200, JSON.stringify(body));
  return body.social_accounts;
}

/** A brand and a creator with an active Canvas contract, two social accounts and its deliverables. */
async function canvas() {
  const [b, ana] = await Promise.all([brand(), creator()]);
  await sql(`update creators set status = 'active' where id = '${ana.creatorId}';
    insert into creator_payout_accounts (creator_id, stripe_account_id, transfers_status, payouts_enabled, synced_at)
    values ('${ana.creatorId}', 'acct_${randomUUID()}', 'active', true, now())`);
  const accounts = await setAccounts(ana, [
    { platform: "tiktok", handle: "ana", url: "https://tiktok.com/@ana" },
    { platform: "youtube", handle: "ana", url: "https://youtube.com/@ana" },
  ]);
  const account = (platform) => accounts.find((saved) => saved.platform === platform);
  const candidacy = await b.invited(await b.campaign({ kind: "canvas" }), ana);
  assert.equal((await post(ana, `/api/v1/candidacies/${candidacy}/respond`, { proposed_amount_cents: 600001 })).status, 200);
  const accepted = await post(b.user, `/api/v1/candidacies/${candidacy}/accept`);
  assert.equal(accepted.status, 201, JSON.stringify(accepted.body));
  const contract = accepted.body.id;
  for (const who of [ana, b.user]) {
    assert.equal((await post(who, `/api/v1/contracts/${contract}/sign`, { method: "click" })).status, 200);
  }
  // The Canvas Contract starts the day after signing; move it to today and set one late and one future week.
  await sql(`update contracts set starts_on = business_date(now()) where id = '${contract}';
    update deliverables set due_at = now() - interval '1 day' where contract_id = '${contract}' and sequence = 1;
    update deliverables set due_at = now() + interval '1 day' where contract_id = '${contract}' and sequence = 2;
    update deliverables set due_at = now() + interval '20 days' where contract_id = '${contract}' and sequence = 21`);
  const [{ id: late }, { id: early }, { id: future }] = await sql(`select id from deliverables
    where contract_id = '${contract}' and sequence in (1, 2, 21) order by sequence`);
  return { b, ana, account, contract, late, early, future };
}

const body = (account, platform, url, extra = {}) => ({
  social_account_id: account.id, platform, url, published_at: new Date().toISOString(), ...extra,
});

test("a creator records the publication of late and future Canvas deliverables, and both parties read it", async () => {
  const { b, ana, account, late, future } = await canvas();
  const tiktokId = postId();
  const url = tiktokUrl(tiktokId);
  const first = await record(ana, late, body(account("tiktok"), "tiktok", url));
  assert.equal(first.status, 201, JSON.stringify(first.body));
  assert.deepEqual(Object.keys(first.body).sort(), publicationKeys);
  assert.deepEqual([first.body.social_account_id, first.body.platform, first.body.url, first.body.external_post_id],
    [account("tiktok").id, "tiktok", url, tiktokId]);
  assert.ok(!Number.isNaN(Date.parse(first.body.published_at)));
  for (const who of [ana, b.user]) {
    const { status, body: detail } = await read(who, late);
    assert.equal(status, 200, JSON.stringify(detail));
    assert.equal(detail.status, "submitted");
    assert.deepEqual(detail.publication, first.body);
  }

  // A future week is accepted, and an external_post_id equal to the link's id is returned.
  const video = youtubeId();
  const videoUrl = youtubeUrl(video);
  const second = await record(ana, future,
    body(account("youtube"), "youtube", videoUrl, { external_post_id: video }));
  assert.equal(second.status, 201, JSON.stringify(second.body));
  assert.equal(second.body.external_post_id, video);
  const later = (await read(b.user, future)).body;
  assert.deepEqual([later.status, later.publication.url], ["submitted", videoUrl]);

  refused(await record(ana, late, body(account("tiktok"), "tiktok", tiktokUrl(postId()))), 409, "deliverable_already_published");
  const [{ count }] = await sql(`select count(*)::int as count from publications where deliverable_id = '${late}'`);
  assert.equal(Number(count), 1);
});

test("only the creator of the contract records its publication", async () => {
  const { b, ana, account, late } = await canvas();
  const [otherBrand, otherCreator, stranger] = await Promise.all([brand(), creator(), register()]);
  const input = body(account("tiktok"), "tiktok", tiktokUrl(postId()));
  refused(await record(null, late, input), 401, "unauthenticated");
  for (const who of [b.user, otherBrand.user, otherCreator, stranger]) {
    refused(await record(who, late, input), 404, "deliverable_not_found");
  }
  for (const missing of ["x", randomUUID()]) refused(await record(ana, missing, input), 404, "deliverable_not_found");
  const [{ count, status }] = await sql(`select
      (select count(*)::int from publications where deliverable_id = '${late}') as count,
      (select status from deliverables where id = '${late}') as status`);
  assert.deepEqual([Number(count), status], [0, "pending"]);
});

test("a publication with invalid data writes nothing", async () => {
  const { ana, account, late } = await canvas();
  const other = await creator();
  const [otherAccount] = await setAccounts(other, [{ platform: "tiktok", handle: "otra", url: "https://tiktok.com/@otra" }]);
  const id = postId();
  const valid = body(account("tiktok"), "tiktok", tiktokUrl(id));
  const without = (key) => Object.fromEntries(Object.entries(valid).filter(([name]) => name !== key));
  const cases = [
    [{ ...valid, social_account_id: 1 }, "invalid_body"],
    [{ ...valid, platform: 1 }, "invalid_body"],
    [{ ...valid, url: 1 }, "invalid_body"],
    [{ ...valid, published_at: 1 }, "invalid_body"],
    [{ ...valid, external_post_id: 1 }, "invalid_body"],
    [without("social_account_id"), "invalid_social_account_id"],
    [{ ...valid, social_account_id: null }, "invalid_social_account_id"],
    [{ ...valid, social_account_id: "x" }, "invalid_social_account_id"],
    [{ ...valid, social_account_id: randomUUID() }, "invalid_social_account_id"],
    [{ ...valid, social_account_id: otherAccount.id }, "invalid_social_account_id"],
    [without("platform"), "invalid_platform"],
    [{ ...valid, platform: "facebook" }, "invalid_platform"],
    [body(account("tiktok"), "youtube", youtubeUrl(youtubeId())), "invalid_platform"],
    [without("url"), "invalid_url"],
    [{ ...valid, url: `http://www.tiktok.com/@ana/video/${id}` }, "invalid_url"],
    [{ ...valid, url: `https://www.tiktok.com/@ana/video/${"1".repeat(500)}` }, "invalid_url"],
    [{ ...valid, url: "https://example.com/video/123456789" }, "invalid_url"],
    [{ ...valid, url: "https://vm.tiktok.com/ZM1234567/" }, "invalid_url"],
    [{ ...valid, url: "https://www.tiktok.com/@ana" }, "invalid_url"],
    [body(account("youtube"), "youtube", tiktokUrl(id)), "invalid_url"],
    [{ ...valid, external_post_id: "otro" }, "invalid_external_post_id"],
    [without("published_at"), "invalid_published_at"],
    [{ ...valid, published_at: null }, "invalid_published_at"],
    [{ ...valid, published_at: "not-a-date" }, "invalid_published_at"],
    [{ ...valid, published_at: "2026-12-01T10:00:00" }, "invalid_published_at"],
    [{ ...valid, published_at: new Date(Date.now() + 86400000).toISOString() }, "invalid_published_at"],
    [{ ...valid, published_at: new Date(Date.now() - 3 * 86400000).toISOString() }, "invalid_published_at"],
  ];
  for (const [input, code] of cases) refused(await record(ana, late, input), 400, code);
  const [{ count, status }] = await sql(`select
      (select count(*)::int from publications where deliverable_id = '${late}') as count,
      (select status from deliverables where id = '${late}') as status`);
  assert.deepEqual([Number(count), status], [0, "pending"]);
});

test("a publication is refused while the contract or deliverable cannot take it", async () => {
  const { ana, account, contract, late } = await canvas();
  const input = () => body(account("tiktok"), "tiktok", tiktokUrl(postId()));
  const set = (table, id, changes, column = "id") => sql(`update ${table} set ${changes} where ${column} = '${id}'`);

  await set("contracts", contract, "kind = 'classic'");
  refused(await record(ana, late, input()), 409, "deliverable_not_open");
  await set("contracts", contract, "kind = 'canvas'");
  for (const status of ["pending_signature", "paused", "completed", "terminated", "cancelled"]) {
    await set("contracts", contract, `status = '${status}'${status === "terminated" ? ", termination_reason = 'brand_cancelled'" : ""}`);
    refused(await record(ana, late, input()), 409, "deliverable_not_open");
    await set("contracts", contract, "status = 'active', termination_reason = null");
  }
  for (const status of ["submitted", "changes_requested", "approved", "missed", "excused"]) {
    await set("deliverables", late, `status = '${status}'`);
    refused(await record(ana, late, input()), 409, "deliverable_not_open");
  }
  await set("deliverables", late, "status = 'pending'");

  const [{ count, status }] = await sql(`select
      (select count(*)::int from publications where deliverable_id = '${late}') as count,
      (select status from deliverables where id = '${late}') as status`);
  assert.deepEqual([Number(count), status], [0, "pending"]);
});

test("two calls at once record one publication and one post", async () => {
  const { ana, account, late, early, future } = await canvas();
  const tiktok = account("tiktok");
  const raced = await Promise.all([
    record(ana, late, body(tiktok, "tiktok", tiktokUrl(postId()))),
    record(ana, late, body(tiktok, "tiktok", tiktokUrl(postId()))),
  ]);
  assert.deepEqual(raced.map(({ status }) => status).sort(), [201, 409]);
  refused(raced.find(({ status }) => status === 409), 409, "deliverable_already_published");
  const winner = raced.find(({ status }) => status === 201).body;
  const [stored] = await sql(`select p.id, d.status from publications p
    join deliverables d on d.id = p.deliverable_id where p.deliverable_id = '${late}'`);
  assert.deepEqual([stored.id, stored.status], [winner.id, "submitted"]);
  assert.equal(Number((await sql(`select count(*)::int as n from publications where deliverable_id = '${late}'`))[0].n), 1);

  const sharedId = postId();
  const shared = body(tiktok, "tiktok", tiktokUrl(sharedId));
  const posts = await Promise.all([record(ana, early, shared), record(ana, future, shared)]);
  assert.deepEqual(posts.map(({ status }) => status).sort(), [201, 409]);
  refused(posts.find(({ status }) => status === 409), 409, "post_already_recorded");
  const [saved] = await sql(`select deliverable_id, id from publications where external_post_id = '${sharedId}'`);
  const other = saved.deliverable_id === early ? future : early;
  const [state] = await sql(`select d.status, (select count(*)::int from publications p where p.deliverable_id = d.id) as n
    from deliverables d where d.id = '${other}'`);
  assert.deepEqual([state.status, Number(state.n)], ["pending", 0]);
  refused(await record(ana, other, shared), 409, "post_already_recorded");
});

test("a social account with a publication cannot be removed", async () => {
  const { ana, account, late } = await canvas();
  const tiktok = account("tiktok");
  const saved = await record(ana, late, body(tiktok, "tiktok", tiktokUrl(postId())));
  assert.equal(saved.status, 201, JSON.stringify(saved.body));
  const before = (await call(ana, "/api/v1/me/creator")).body.social_accounts;
  assert.ok(before.some(({ id }) => id === tiktok.id));
  const listed = (accounts) => accounts.map(({ platform, handle, url }) => ({ platform, handle, url }));
  const withoutUsed = before.filter(({ id }) => id !== tiktok.id);
  const added = { platform: "instagram", handle: "ana", url: "https://instagram.com/ana" };
  refused(await call(ana, socialPath, { method: "PUT", body: { social_accounts: [...listed(withoutUsed), added] } }),
    409, "social_account_in_use");
  assert.deepEqual((await call(ana, "/api/v1/me/creator")).body.social_accounts, before);
  const withoutUnused = before.filter(({ id }) => id === tiktok.id);
  const kept = await call(ana, socialPath, { method: "PUT", body: { social_accounts: listed(withoutUnused) } });
  assert.equal(kept.status, 200, JSON.stringify(kept.body));
  assert.deepEqual(kept.body.social_accounts.map(({ id }) => id), [tiktok.id]);
});
