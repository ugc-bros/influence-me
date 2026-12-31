import assert from "node:assert/strict";
import { randomUUID } from "node:crypto";
import { test } from "node:test";
import { marketSql } from "../fixtures/market.mjs";
import { register, sql } from "../local/helpers.mjs";
import { call, refused } from "./call.mjs";
import { creator } from "./people.mjs";

/** A brand and a creator with a contract, a period, a deliverable and a referral bonus. */
async function market() {
  const [owner, member, ana, admin] = await Promise.all([0, 1, 2, 3].map(() => register()));
  const tag = randomUUID().replaceAll("-", "");
  await sql(marketSql({ tag, owner: owner.id, member: member.id, creator: ana.id, admin: admin.id }));
  const [ids] = await sql(`select c.id as contract, c.brand_id as brand, c.creator_id as creator, p.id as period, d.id as deliverable,
      b.id as bonus, a.id as account
    from contracts c join creators r on r.id = c.creator_id join periods p on p.contract_id = c.id
    join deliverables d on d.contract_id = c.id join referral_bonuses b on b.creator_id = r.id
    join social_accounts a on a.creator_id = r.id where r.user_id = '${ana.id}'`);
  return { tag, owner, member, ana, ...ids };
}
const read = async (who, path) => {
  const { status, headers, body } = await call(who, path);
  assert.equal(status, 200, JSON.stringify(body));
  assert.match(headers.get("cache-control"), /no-store/);
  return body;
};

test("both parties of a contract read its deliverables and its periods, and nobody else", async () => {
  const [mine, other, stranger] = await Promise.all([market(), market(), register()]);
  const { contract, period, deliverable } = mine;
  // Saved out of order, to check that they come in order.
  await sql(`update deliverables set sequence = 2 where id = '${deliverable}';
    insert into deliverables (contract_id, period_id, sequence, due_at) values ('${contract}', '${period}', 1, now());
    insert into deliverable_versions (deliverable_id, round, video_asset_id) values ('${deliverable}', 2, 'video');
    insert into deliverable_versions (deliverable_id, round, video_asset_id, decision, decision_comment, decided_by, decided_at)
      values ('${deliverable}', 1, 'video', 'changes_requested', 'Más luz', '${mine.owner.id}', now());
    update periods set sequence = 2, frozen_until_limit = '2027-01-20' where id = '${period}';
    with o as (insert into obligations (obligation_kind) values ('period') returning id)
    insert into periods (id, contract_id, period_kind, sequence, starts_on, ends_on, agreed_pay_cents)
      select id, '${contract}', 'video', 1, '2026-11-02', '2026-11-05', 50000 from o`);

  const path = (id, what) => `/api/v1/contracts/${id}/${what}`;
  const { deliverables } = await read(mine.ana, path(contract, "deliverables"));
  assert.deepEqual(deliverables.map(({ sequence }) => sequence), [1, 2]);
  assert.deepEqual([deliverables[0].versions, deliverables[0].publication], [[], null]);
  const [, delivered] = deliverables;
  assert.deepEqual(Object.keys(delivered).sort(), ["created_at", "due_at", "id", "invalid_reason", "period_id", "publication",
    "sequence", "status", "updated_at", "validation", "versions"]);
  assert.deepEqual([delivered.id, delivered.period_id, delivered.status], [deliverable, period, "pending"]);
  assert.deepEqual(delivered.versions.map(({ round, decision, decision_comment }) => [round, decision, decision_comment]),
    [[0, null, null], [1, "changes_requested", "Más luz"], [2, null, null]]);
  // Neither the key of the file nor who decided.
  assert.deepEqual(Object.keys(delivered.versions[0]).sort(),
    ["decided_at", "decision", "decision_comment", "id", "round", "submitted_at"]);
  const { id, published_at, ...publication } = delivered.publication;
  assert.ok(id && published_at);
  assert.deepEqual(publication, {
    social_account_id: mine.account, platform: "tiktok", url: "https://tiktok.example/post", external_post_id: mine.tag,
  });

  const { periods } = await read(mine.ana, path(contract, "periods"));
  assert.deepEqual(periods.map(({ sequence }) => sequence), [1, 2]);
  assert.equal(periods[0].objection, null);
  const { created_at, updated_at, objection, ...second } = periods[1];
  assert.ok(created_at && updated_at);
  assert.deepEqual(second, {
    id: period, period_kind: "video", sequence: 2, starts_on: "2026-11-02", ends_on: "2026-11-09", status: "scheduled",
    agreed_pay_cents: 60000, validated_pay_cents: null, validated_at: null, objection_deadline: null, settled_at: null,
    holdback_release_due_on: null,
  });
  // The fixture left its Objection on the Period, without who raised it.
  const { id: objectionId, created_at: objected_at, ...objected } = objection;
  assert.ok(objectionId && objected_at);
  assert.deepEqual(objected, {
    period_id: period, reason_code: "late", description: "Late", status: "open", resolved_at: null, resolution_note: null,
    deliverables: [{ deliverable_id: deliverable, upheld: null }],
  });

  for (const [what, expected] of Object.entries({ deliverables: { deliverables }, periods: { periods } })) {
    for (const who of [mine.owner, mine.member]) assert.deepEqual(await read(who, path(contract, what)), expected);
    refused(await call(null, path(contract, what)), 401, "unauthenticated");
    for (const who of [other.ana, other.owner, stranger]) refused(await call(who, path(contract, what)), 404, "contract_not_found");
    for (const missing of ["x", randomUUID()]) refused(await call(mine.ana, path(missing, what)), 404, "contract_not_found");
  }
});

test("a creator reads only their own payouts, with what each one covers", async () => {
  const [mine, other, luz] = await Promise.all([market(), market(), creator()]);
  /** A movement in the account of a creator, allocated to [obligation, cents, purpose]. */
  const movement = async ({ tag }, name, allocations, { kind = "payout", status = "succeeded", at = "2026-11-20" } = {}) => {
    const amount = allocations.reduce((sum, [, cents]) => sum + cents, 0);
    await sql(`with m as (insert into money_movements (kind, amount_cents, currency, stripe_account_id, status, stripe_object_id,
          idempotency_key, occurred_at, created_at)
        values ('${kind}', ${amount}, 'MXN', 'acct_${tag}', '${status}', '${name}_${tag}', '${name}_${tag}',
          ${status === "pending" ? "null" : `'${at}'`}, '${at}') returning id)
      insert into movement_allocations (movement_id, obligation_id, amount_cents, category, purpose)
      select m.id, a.obligation::uuid, a.cents, 'third_party', a.purpose from m,
        (values ${allocations.map(([id, cents, purpose = "regular"]) => `('${id}', ${cents}, '${purpose}')`).join(",")}) a (obligation, cents, purpose)`);
  };
  await movement(mine, "first", [[mine.period, 50000], [mine.bonus, 100000]]);
  await movement(mine, "last", [[mine.period, 6000, "holdback"]], { status: "pending", at: "2026-12-20" });
  // A transfer to the account is not a payout to the bank.
  await movement(mine, "transfer", [[mine.period, 56000]], { kind: "transfer" });
  await movement(other, "first", [[other.period, 1000]]);

  const path = "/api/v1/me/payouts";
  const { payouts } = await read(mine.ana, path);
  const period = {
    id: mine.period, contract_id: mine.contract, period_kind: "video", sequence: 1, starts_on: "2026-11-02", ends_on: "2026-11-09",
  };
  assert.deepEqual(payouts.map(({ id, created_at, occurred_at, ...payout }) => {
    assert.ok(id && created_at);
    return { ...payout, occurred: occurred_at !== null };
  }), [
    { amount_cents: 6000, currency: "MXN", status: "pending", occurred: false,
      periods: [{ ...period, amount_cents: 6000, purpose: "holdback" }], referral_bonuses: [] },
    { amount_cents: 150000, currency: "MXN", status: "succeeded", occurred: true,
      periods: [{ ...period, amount_cents: 50000, purpose: "regular" }],
      referral_bonuses: [{ id: mine.bonus, brand_id: mine.brand, amount_cents: 100000 }] },
  ]);

  assert.deepEqual((await read(other.ana, path)).payouts.map(({ amount_cents }) => amount_cents), [1000]);
  assert.deepEqual(await read(luz, path), { payouts: [] }, "without a payout account");
  refused(await call(null, path), 401, "unauthenticated");
  refused(await call(mine.owner, path), 403, "not_creator");
});

test("a creator reads their code and only the brands they referred", async () => {
  const [mine, other, luz] = await Promise.all([market(), market(), creator()]);
  // A second brand that has not paid yet, so it has no bonus.
  await sql(`insert into brands (name, country, charge_currency, referred_by_creator_id, created_at)
    values ('Té Verde', 'MX', 'MXN', '${mine.creator}', now() + interval '1 minute')`);

  const path = "/api/v1/me/referrals";
  const { referral_code, brands } = await read(mine.ana, path);
  assert.equal(referral_code, `ref-${mine.tag}`);
  const pending = { status: "pending_review", amount_cents: 100000, reviewed_at: null, rejection_reason: null };
  assert.deepEqual(brands.map(({ name, referral_bonus }) => [name, referral_bonus]), [["Té Verde", null], ["Café Lupita", pending]]);
  assert.equal(brands[1].id, mine.brand);
  assert.deepEqual(Object.keys(brands[1]).sort(), ["created_at", "id", "name", "referral_bonus"]);

  await sql(`update referral_bonuses set status = 'rejected', rejection_reason = 'Misma tarjeta', reviewed_at = now(),
    reviewed_by = '${mine.owner.id}' where id = '${mine.bonus}'`);
  const { reviewed_at, ...rejected } = (await read(mine.ana, path)).brands[1].referral_bonus;
  assert.ok(reviewed_at);
  assert.deepEqual(rejected, { status: "rejected", amount_cents: 100000, rejection_reason: "Misma tarjeta" });

  assert.deepEqual((await read(other.ana, path)).brands.map(({ id }) => id), [other.brand]);
  const [{ code }] = await sql(`select referral_code as code from creators where id = '${luz.creatorId}'`);
  assert.deepEqual(await read(luz, path), { referral_code: code, brands: [] });
  refused(await call(null, path), 401, "unauthenticated");
  refused(await call(mine.owner, path), 403, "not_creator");
});
