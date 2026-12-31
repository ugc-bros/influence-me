import assert from "node:assert/strict";
import { createHash, randomUUID } from "node:crypto";
import { test } from "node:test";
import { register, sql } from "../local/helpers.mjs";
import { call, refused } from "./call.mjs";
import { brand, creator, memberOf, post } from "./people.mjs";

const accept = (user, id) => post(user, `/api/v1/candidacies/${id}/accept`);
const sign = (user, id, body = { method: "click" }, headers) =>
  call(user, `/api/v1/contracts/${id}/sign`, { method: "POST", body, headers });
const read = (user, id, rest = "") => call(user, `/api/v1/contracts/${id}${rest}`);
/** The rows of a query with their types: sql() gives every value as text. */
const rows = async (query) => JSON.parse((await sql(`select coalesce(jsonb_agg(q), '[]') as found from (${query}) q`))[0].found);
const count = async (table, where) => (await rows(`select count(*) as n from ${table} where ${where}`))[0].n;

/** What a creator needs to sign: verified and with a payout account, which no route gives yet. */
const makeReady = (who) => sql(`update creators set status = 'active' where id = '${who.creatorId}';
  insert into creator_payout_accounts (creator_id, stripe_account_id, transfers_status, payouts_enabled, synced_at)
  values ('${who.creatorId}', 'acct_${randomUUID()}', 'active', true, now())`);

async function readyCreator() {
  const who = await creator();
  await makeReady(who);
  return who;
}

/** A candidacy with a price, which waits for the brand. */
async function priced(b, who, { campaign, cents = 50000 } = {}) {
  const id = await b.invited(await b.campaign(campaign), who);
  const { status, body } = await post(who, `/api/v1/candidacies/${id}/respond`, { proposed_amount_cents: cents });
  assert.equal(status, 200, JSON.stringify(body));
  return id;
}

async function drawnUp(b, who, options) {
  const { status, body } = await accept(b.user, await priced(b, who, options));
  assert.equal(status, 201, JSON.stringify(body));
  return body;
}

/** The periods and deliverables, with their days counted from the start of the contract. */
const periodsOf = (id) => rows(`select p.period_kind as kind, p.sequence as n, (p.starts_on - c.starts_on) as first,
    (p.ends_on - c.starts_on) as last, p.status, p.agreed_pay_cents as pay,
    (select count(*)::int from deliverables d where d.period_id = p.id) as videos
  from periods p join contracts c on c.id = p.contract_id where c.id = '${id}' order by p.sequence`);

test("accepting draws up a Classic contract, and both signatures make it active", async () => {
  const [b, ana, other] = await Promise.all([brand(), readyCreator(), register()]);
  const candidacy = await priced(b, ana, {
    cents: 60000, campaign: { brand_bonus_cents: 10000, add_on_keys: ["raw_footage", "rush_72h"] },
  });
  const { status, body: contract } = await accept(b.user, candidacy);
  assert.equal(status, 201, JSON.stringify(contract));
  const { id } = contract;
  assert.equal(contract.status, "pending_signature");
  assert.deepEqual([contract.candidacy_id, contract.brand_id, contract.creator_id, contract.signed_at, contract.signed_by],
    [candidacy, b.id, ana.creatorId, null, []]);
  // The Price plus the Brand bonus, three days for the urgent delivery and the fixed fee of a small Bronze contract.
  assert.deepEqual(contract.classic_terms, {
    video_count: 1, price_per_video_cents: 70000, delivery_days: 3, max_revision_rounds: 1, usage_license_months: 12, fixed_fee_cents: 4900,
  });
  assert.equal(contract.canvas_terms, null);
  assert.deepEqual(contract.add_ons, [
    { add_on_key: "raw_footage", rate: 0.2, amount_cents: 14000, expires_on: null },
    { add_on_key: "rush_72h", rate: 0.25, amount_cents: 17500, expires_on: null },
  ]);
  assert.deepEqual([contract.brand_fee_rate, contract.creator_fee_rate, contract.creator_fee_rate_without_rfc, contract.holdback_rate],
    [0.1, 0.07, 0.09, 0.1]);
  const period = { kind: "video", n: 1, first: 0, last: 3, status: "scheduled", pay: 101500, videos: 1 };
  assert.deepEqual(await periodsOf(id), [period]);
  assert.equal((await sql(`select status from candidacies where id = '${candidacy}'`))[0].status, "accepted");

  // Only the parties read it. The Brand's routes never include the Brand.
  for (const who of [b.user, ana]) assert.deepEqual((await read(who, id)).body, contract);
  assert.deepEqual((await call(b.user, `/api/v1/brands/${b.id}/contracts`)).body, { contracts: [contract] });
  const mine = (await call(ana, "/api/v1/me/contracts")).body;
  assert.deepEqual(mine, { contracts: [{ ...contract, brand: { name: "Café Lupita", logo_url: null } }] });
  assert.deepEqual(Object.keys(mine.contracts[0].brand).sort(), ["logo_url", "name"]);
  assert.equal(Object.hasOwn((await read(ana, id)).body, "brand"), false);
  refused(await call(other, "/api/v1/me/contracts"), 403, "not_creator");
  refused(await call(ana, `/api/v1/brands/${b.id}/contracts`), 404, "brand_not_found");
  for (const path of ["/api/v1/me/contracts", `/api/v1/brands/${b.id}/contracts`]) refused(await call(null, path), 401, "unauthenticated");
  for (const rest of ["", "/document"]) {
    refused(await read(null, id, rest), 401, "unauthenticated");
    refused(await read(other, id, rest), 404, "contract_not_found");
    for (const missing of ["x", randomUUID()]) refused(await read(ana, missing, rest), 404, "contract_not_found");
  }

  // The document is the one that was hashed, and says what was agreed.
  const { body: document } = await read(ana, id, "/document");
  assert.deepEqual([document.status, document.completed_at, document.signers], ["pending", null, []]);
  assert.equal(document.file_key, undefined);
  const text = await (await fetch(document.url)).text();
  assert.equal(document.text, text);
  assert.equal(createHash("sha256").update(text).digest("hex"), document.sha256);
  for (const part of [id, "Café Lupita", "Café de olla", `@${ana.username}`, "$700.00 MXN", "$1,015.00 MXN", "ficticio"]) assert.ok(text.includes(part), part);
  assert.ok(!text.includes("{{"));

  // The Creator's list signs the Brand's logo when it has one, with only its name and logo.
  const logoKey = `onset/brands/${b.id}/logo/test`;
  await sql(`update brands set logo_file_key = '${logoKey}' where id = '${b.id}'`);
  const [{ brand: shownBrand }] = (await call(ana, "/api/v1/me/contracts")).body.contracts;
  assert.deepEqual(Object.keys(shownBrand).sort(), ["logo_url", "name"]);
  assert.equal(shownBrand.name, "Café Lupita");
  assert.equal(typeof shownBrand.logo_url, "string");
  const logoUrl = new URL(shownBrand.logo_url);
  assert.ok(decodeURIComponent(logoUrl.pathname).endsWith(logoKey));
  assert.ok(logoUrl.searchParams.has("X-Amz-Signature"));
  assert.equal(Object.hasOwn((await read(ana, id)).body, "brand"), false);
  assert.equal(Object.hasOwn((await call(b.user, `/api/v1/brands/${b.id}/contracts`)).body.contracts[0], "brand"), false);

  // As if it had waited for five days: the dates count from the last signature.
  await sql(`update contracts set created_at = created_at - interval '5 days', starts_on = starts_on - 5, ends_on = ends_on - 5 where id = '${id}';
    update periods set starts_on = starts_on - 5, ends_on = ends_on - 5 where contract_id = '${id}';
    update deliverables set due_at = due_at - interval '5 days' where contract_id = '${id}'`);
  const video = { purpose: "deliverable_video", content_type: "video/mp4", size: 10, checksum: Buffer.alloc(32).toString("base64") };
  [{ id: video.deliverable_id }] = await sql(`select id from deliverables where contract_id = '${id}'`);
  refused(await post(ana, "/api/v1/uploads", video), 409, "deliverable_not_open");

  const first = await sign(ana, id, undefined, { "User-Agent": "test-browser" });
  assert.equal(first.status, 200, JSON.stringify(first.body));
  assert.deepEqual([first.body.status, first.body.signed_at, first.body.signed_by], ["pending_signature", null, ["creator"]]);
  refused(await sign(ana, id), 409, "already_signed");
  refused(await post(ana, "/api/v1/uploads", video), 409, "deliverable_not_open");
  assert.equal(await count("signed_documents", `contract_id = '${id}' and status = 'pending'`), 1);

  const second = await sign(b.user, id);
  assert.equal(second.status, 200, JSON.stringify(second.body));
  assert.deepEqual([second.body.status, second.body.signed_by], ["active", ["brand", "creator"]]);
  const [dates] = await rows(`select c.starts_on = business_date(c.signed_at) as starts, d.due_at = c.signed_at + interval '3 days' as due,
      k.status as candidacy, s.status as document, s.completed_at = c.signed_at as completed
    from contracts c join deliverables d on d.contract_id = c.id join candidacies k on k.id = c.candidacy_id
    join signed_documents s on s.contract_id = c.id where c.id = '${id}'`);
  assert.deepEqual(dates, { starts: true, due: true, candidacy: "contracted", document: "completed", completed: true });
  // A Card is needed to charge: without one the Period failed and no money moved.
  assert.ok(second.body.charge_failed_at);
  assert.deepEqual(await periodsOf(id), [{ ...period, status: "charge_failed" }]);
  assert.equal(await count("breakdowns b join periods p on p.id = b.period_id", `p.contract_id = '${id}'`), 0);
  for (const who of [ana, b.user]) refused(await sign(who, id), 409, "contract_not_pending");

  // The evidence of each signature. The other party does not read the address or the browser.
  const evidence = await rows(`select s.party, s.user_id, s.method, s.ip is not null as ip, s.user_agent from document_signers s
    join signed_documents d on d.id = s.signed_document_id where d.contract_id = '${id}' order by s.party`);
  assert.deepEqual(evidence, [
    { party: "brand", user_id: b.user.id, method: "click", ip: true, user_agent: "node" },
    { party: "creator", user_id: ana.id, method: "click", ip: true, user_agent: "test-browser" },
  ]);
  for (const column of ["ip", "user_agent"]) {
    assert.equal((await b.user.client.from("document_signers").select(column)).error?.code, "42501", column);
  }
  const signed = (await read(b.user, id, "/document")).body;
  assert.deepEqual([signed.status, signed.sha256, signed.signers.map(({ party }) => party)], ["completed", document.sha256, ["creator", "brand"]]);

  // The creator can now upload the video of the deliverable.
  assert.equal((await post(ana, "/api/v1/uploads", video)).status, 201);
  refused(await post(b.user, "/api/v1/uploads", video), 404, "deliverable_not_found");
});

test("a Canvas contract has its weeks, its bonus and a video a day", async () => {
  const [b, ana, luz] = await Promise.all([brand(), readyCreator(), readyCreator()]);
  const full = await drawnUp(b, ana, { cents: 600001, campaign: { kind: "canvas", add_on_keys: ["exclusivity_30d"] } });
  assert.equal(full.classic_terms, null);
  assert.deepEqual(full.canvas_terms, {
    months: 1, monthly_base_cents: 600001, videos_per_month: 30, cpm_cents: 1000, bonus_cap_cents: 600001, bonus_validation_days: 7,
  });
  const periods = await periodsOf(full.id);
  assert.deepEqual(periods.map(({ kind, first, last, videos }) => [kind, first, last, videos]), [
    ["week", 0, 6, 7], ["week", 7, 13, 7], ["week", 14, 20, 7], ["week", 21, 27, 7], ["week", 28, 29, 2], ["bonus", 30, 36, 0],
  ]);
  assert.equal(periods.reduce((sum, { pay }) => sum + pay, 0), 600001 + 120000, "the weeks add up to the agreed pay");
  assert.equal(periods[5].pay, 0);

  for (const who of [b.user, ana]) assert.equal((await sign(who, full.id)).status, 200);
  // Each video is due inside its week, one a day from the day after signing.
  assert.equal(await count("deliverables d join periods p on p.id = d.period_id join contracts c on c.id = d.contract_id",
    `c.id = '${full.id}' and c.starts_on = business_date(c.signed_at) + 1 and d.due_at = c.signed_at + d.sequence * interval '1 day'
     and business_date(d.due_at) between p.starts_on and p.ends_on`), 30);

  // Half time: one every two days, with the brand's bonus on top of the fixed rate.
  const half = await drawnUp(b, luz, { cents: 300000, campaign: { kind: "canvas", half_time: true, slots: 1, brand_bonus_cents: 5000 } });
  assert.deepEqual([half.canvas_terms.videos_per_month, half.canvas_terms.monthly_base_cents], [15, 305000]);
  assert.deepEqual((await periodsOf(half.id)).map(({ videos }) => videos), [3, 4, 3, 4, 1, 0]);
});

test("only who can sign for the brand accepts, and only a price that waits", async () => {
  const [b, ana, luz, other] = await Promise.all([brand(), creator(), creator(), brand()]);
  const [manager, signer] = await Promise.all([memberOf(b.id, "campaigns.manage"), memberOf(b.id, "contracts.sign")]);
  const candidacy = await priced(b, ana);
  refused(await accept(null, candidacy), 401, "unauthenticated");
  refused(await accept(other.user, candidacy), 404, "candidacy_not_found");
  for (const missing of ["x", randomUUID()]) refused(await accept(b.user, missing), 404, "candidacy_not_found");
  refused(await accept(manager, candidacy), 403, "permission_required");
  refused(await accept(ana, candidacy), 409, "not_your_turn");
  const invitation = await b.invited(await b.campaign(), luz);
  refused(await accept(b.user, invitation), 409, "not_your_turn");

  await sql(`update brands set status = 'suspended' where id = '${b.id}'`);
  refused(await accept(b.user, candidacy), 409, "brand_not_active");
  await sql(`update brands set status = 'active' where id = '${b.id}'; update creators set status = 'suspended' where id = '${ana.creatorId}'`);
  refused(await accept(b.user, candidacy), 409, "creator_suspended");
  await sql(`update creators set status = 'onboarding' where id = '${ana.creatorId}'`);
  assert.equal(await count("contracts", `brand_id = '${b.id}'`), 0, "refused calls create nothing");

  // What the document says must be what is saved.
  const [{ draft }] = await rows(`select draft from contract_draft('${candidacy}')`);
  const stale = JSON.stringify({ ...draft, agreed_pay_cents: 1 }).replaceAll("'", "''");
  assert.deepEqual(await sql(`select outcome from accept_candidacy('${candidacy}', '${stale}', gen_random_uuid(), gen_random_uuid(), 'k', 'h')`),
    [{ outcome: "changed" }]);
  // If the last row fails, none is left.
  const exact = JSON.stringify(draft).replaceAll("'", "''");
  await assert.rejects(sql(`select outcome from accept_candidacy('${candidacy}', '${exact}', gen_random_uuid(), gen_random_uuid(), null, 'h')`));
  assert.equal(await count("contracts", `brand_id = '${b.id}'`), 0);
  assert.equal(await count("candidacies", `id = '${candidacy}' and status = 'pending'`), 1);

  assert.equal((await accept(signer, candidacy)).status, 201);
  for (const who of [signer, ana]) refused(await accept(who, candidacy), 409, "candidacy_not_waiting");
  refused(await post(b.user, `/api/v1/candidacies/${candidacy}/withdraw`), 409, "candidacy_not_waiting");
});

test("each party signs only for itself, and only if the contract can start", async () => {
  const [b, ana, other] = await Promise.all([brand(), creator(), creator()]);
  const [manager, signer] = await Promise.all([memberOf(b.id, "campaigns.manage"), memberOf(b.id, "contracts.sign")]);
  const { id } = await drawnUp(b, ana);
  refused(await sign(null, id), 401, "unauthenticated");
  refused(await sign(other, id), 404, "contract_not_found");
  for (const missing of ["x", randomUUID()]) refused(await sign(ana, missing), 404, "contract_not_found");
  refused(await sign(manager, id), 403, "permission_required");
  for (const body of [{}, { method: "fax" }]) refused(await sign(b.user, id, body), 400, "invalid_method");
  for (const body of ["{", { method: 1 }]) refused(await sign(b.user, id, body), 400, "invalid_body");

  // The creator needs to be verified and able to get paid.
  refused(await sign(ana, id), 409, "creator_not_ready");
  await makeReady(ana);
  const set = (table, changes, column = "id", value = b.id) => sql(`update ${table} set ${changes} where ${column} = '${value}'`);
  await set("creator_payout_accounts", "payouts_enabled = false", "creator_id", ana.creatorId);
  refused(await sign(ana, id), 409, "creator_not_ready");
  await set("creator_payout_accounts", "payouts_enabled = true", "creator_id", ana.creatorId);

  // Whatever stops the contract from starting refuses both sides.
  const bothRefused = async (code) => { for (const who of [ana, b.user]) refused(await sign(who, id), 409, code); };
  await set("creators", "status = 'suspended'", "id", ana.creatorId);
  await bothRefused("creator_suspended");
  await set("creators", "status = 'active'", "id", ana.creatorId);
  await sql(`insert into warnings (creator_id, step, reason, appeal_deadline) values ('${ana.creatorId}', 2, 'Late', now())`);
  await bothRefused("creator_suspended");
  await set("warnings", "created_at = now() - interval '15 days'", "creator_id", ana.creatorId);
  await set("brands", "status = 'suspended'");
  await bothRefused("brand_not_active");
  await set("brands", "status = 'active'");
  await sql(`with version as (insert into plan_versions (plan_id, valid_from, max_active_contracts, max_daily_invitations, report_tier, support_tier)
      select id, '2020-01-01', 1, 10, 'basic', 'email' from plans where key = 'basic' returning id)
    insert into subscriptions (brand_id, plan_version_id, term_months, currency, status, current_term_starts_on, paid_through)
    select '${b.id}', id, 1, 'MXN', 'past_due', current_date, current_date + 3 from version`);
  await bothRefused("subscription_not_current");
  await set("subscriptions", "status = 'active'", "brand_id");
  await bothRefused("contract_after_subscription");
  await set("subscriptions", "paid_through = current_date + 60", "brand_id");
  assert.equal(await count("document_signers s join signed_documents d on d.id = s.signed_document_id", `d.contract_id = '${id}'`), 0);

  assert.equal((await sign(signer, id)).status, 200);
  refused(await sign(b.user, id), 409, "already_signed");
  assert.equal((await sign(ana, id)).body.status, "active");

  // The plan allows one active contract, and a paused one counts.
  const luz = await readyCreator();
  const next = await drawnUp(b, luz);
  await set("contracts", "status = 'paused'", "id", id);
  refused(await sign(b.user, next.id), 409, "active_contract_limit_reached");
  await set("contracts", "status = 'completed'", "id", id);
  assert.equal((await sign(b.user, next.id)).status, 200);
});

test("a creator has a cap of active contracts, and the holdback is for the first three", async () => {
  const [ana, ...brands] = await Promise.all([readyCreator(), brand(), brand()]);
  const contracts = [];
  // One at a time: the order decides the holdback.
  for (const b of [brands[0], brands[0], brands[1], brands[1]]) contracts.push(await drawnUp(b, ana));
  assert.deepEqual(contracts.map(({ holdback_rate }) => holdback_rate), [0.1, 0.1, 0.1, 0]);
  // Three others already active, so Bronze is full. A paused one leaves a place.
  const [first, second, third, last] = contracts.map(({ id }) => id);
  await sql(`update contracts set status = 'active' where id in ('${first}', '${second}', '${third}')`);
  refused(await sign(ana, last), 409, "creator_contract_limit_reached");
  await sql(`update contracts set status = 'paused' where id = '${first}'`);
  assert.equal((await sign(ana, last)).status, 200);
});

test("of two calls at once, only one accepts and each signature counts once", async () => {
  const [b, ana, luz] = await Promise.all([brand(), readyCreator(), readyCreator()]);
  const statuses = async (...calls) => (await Promise.all(calls)).map(({ status }) => status).sort();

  const candidacy = await priced(b, ana);
  assert.deepEqual(await statuses(accept(b.user, candidacy), accept(b.user, candidacy)), [201, 409]);
  const [{ id }] = await sql(`select id from contracts where candidacy_id = '${candidacy}'`);
  assert.deepEqual([await count("periods", `contract_id = '${id}'`), await count("deliverables", `contract_id = '${id}'`),
    await count("signed_documents", `contract_id = '${id}'`)], [1, 1, 1]);

  // The brand accepts while it declines.
  const raced = await priced(b, luz);
  const [accepted, declined] = await Promise.all([accept(b.user, raced), post(b.user, `/api/v1/candidacies/${raced}/decline`)]);
  assert.ok([[201, 409], [409, 204]].some(([x, y]) => accepted.status === x && declined.status === y), `${accepted.status} ${declined.status}`);
  assert.equal(await count("contracts", `candidacy_id = '${raced}'`), accepted.status === 201 ? 1 : 0);

  assert.deepEqual(await statuses(sign(ana, id), sign(ana, id)), [200, 409]);
  assert.equal((await read(ana, id)).body.status, "pending_signature");
  assert.equal((await sign(b.user, id)).body.status, "active");

  // Both parties at once: whoever is second completes it.
  const both = await drawnUp(b, luz);
  assert.deepEqual(await statuses(sign(luz, both.id), sign(b.user, both.id)), [200, 200]);
  assert.equal((await read(luz, both.id)).body.status, "active");
});
