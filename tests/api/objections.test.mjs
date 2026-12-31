import assert from "node:assert/strict";
import { randomUUID } from "node:crypto";
import { test } from "node:test";
import { marketSql } from "../fixtures/market.mjs";
import { register, sql } from "../local/helpers.mjs";
import { call, refused } from "./call.mjs";
import { memberOf, post } from "./people.mjs";

const object = (user, period, body) => post(user, `/api/v1/periods/${period}/objections`, body);
const objectionKeys = ["created_at", "deliverables", "description", "id", "period_id", "reason_code", "resolution_note",
  "resolved_at", "status"];
const periods = async (user, contract) => {
  const { status, body } = await call(user, `/api/v1/contracts/${contract}/periods`);
  assert.equal(status, 200, JSON.stringify(body));
  return body.periods;
};

/** A brand and a creator with a contract, a period and a deliverable. The fixture leaves an open Objection. */
async function market() {
  const [owner, member, ana, admin] = await Promise.all([0, 1, 2, 3].map(() => register()));
  const tag = randomUUID().replaceAll("-", "");
  await sql(marketSql({ tag, owner: owner.id, member: member.id, creator: ana.id, admin: admin.id }));
  const [ids] = await sql(`select c.id as contract, c.brand_id as brand, p.id as period, d.id as deliverable,
      pub.id as publication, a.id as account
    from contracts c join creators r on r.id = c.creator_id join periods p on p.contract_id = c.id
    join deliverables d on d.period_id = p.id join publications pub on pub.deliverable_id = d.id
    join social_accounts a on a.creator_id = r.id where r.user_id = '${ana.id}'`);
  return { tag, owner, member, ana, admin, ...ids };
}

/** Removes the open Objection that the fixture leaves, so that its Period can be objected to. */
const withoutObjection = (period) => sql(`delete from objection_deliverables
    where objection_id in (select id from objections where period_id = '${period}');
  delete from objections where period_id = '${period}'`);

/** Leaves the Period validated with its deadline an hour away and its Deliverable valid. */
async function validated(period) {
  await withoutObjection(period);
  await sql(`update periods set status = 'validated', validated_at = now(), validated_pay_cents = agreed_pay_cents,
      objection_deadline = now() + interval '1 hour' where id = '${period}';
    update deliverables set status = 'approved', validation = 'valid' where period_id = '${period}'`);
}

/** Adds a Deliverable of a Period. */
const deliverable = (contract, period, sequence, validation = "valid") => sql(`insert into deliverables
    (contract_id, period_id, sequence, due_at, status, validation)
    values ('${contract}', '${period}', ${sequence}, now(), 'approved', ${validation && `'${validation}'`})
    returning id`).then(([row]) => row.id);

test("any Member of the Brand objects to a validated Period, and both sides read the same Objection", async () => {
  const [mine, other, stranger] = await Promise.all([market(), market(), register()]);
  await Promise.all([validated(mine.period), validated(other.period)]);
  const description = "La publicación no cumple lo acordado en el brief.";
  const input = { reason_code: "late", description: `  ${description}  `, deliverable_ids: [mine.deliverable] };

  refused(await object(null, mine.period, input), 401, "unauthenticated");
  for (const who of [mine.ana, other.owner, other.member, other.ana, stranger]) {
    refused(await object(who, mine.period, input), 404, "period_not_found");
  }
  for (const missing of ["x", randomUUID()]) refused(await object(mine.owner, missing, input), 404, "period_not_found");

  // A Member whose role grants no permission at all can object.
  const member = await memberOf(mine.brand, "");
  const created = await object(member, mine.period, input);
  assert.equal(created.status, 201, JSON.stringify(created.body));
  assert.deepEqual(Object.keys(created.body).sort(), objectionKeys);
  const { created_at, id, ...rest } = created.body;
  assert.ok(id && created_at);
  assert.deepEqual(rest, {
    period_id: mine.period, reason_code: "late", description, status: "open", resolved_at: null, resolution_note: null,
    deliverables: [{ deliverable_id: mine.deliverable, upheld: null }],
  });
  const [saved] = await sql(`select p.status as period, o.status as objection, o.raised_by from periods p
    join objections o on o.period_id = p.id where p.id = '${mine.period}'`);
  assert.deepEqual(saved, { period: "objected", objection: "open", raised_by: member.id });

  // One per Period, also for the owner.
  refused(await object(mine.owner, mine.period, input), 409, "period_already_objected");

  // Both sides read the same, without who raised it.
  for (const who of [mine.owner, mine.member, member, mine.ana]) {
    const [period] = await periods(who, mine.contract);
    assert.deepEqual(period.objection, created.body);
    assert.ok(!JSON.stringify(period.objection).includes(member.id));
  }
});

test("a Period is objected to only when validated, within its deadline and with a reason of its kind", async () => {
  const [mine, other] = await Promise.all([market(), market()]);
  await withoutObjection(mine.period);
  await validated(other.period);
  const description = "La publicación no cumple lo acordado en el brief.";
  const input = { reason_code: "late", description, deliverable_ids: [mine.deliverable] };
  const setPeriod = (changes) => sql(`update periods set ${changes} where id = '${mine.period}'`);
  const setDeliverable = (changes) => sql(`update deliverables set ${changes} where id = '${mine.deliverable}'`);

  refused(await object(mine.owner, mine.period, input), 409, "period_not_validated");

  await validated(mine.period);
  await setPeriod("objection_deadline = now() - interval '1 second'");
  refused(await object(mine.owner, mine.period, input), 409, "objection_window_closed");
  await setPeriod("objection_deadline = null");
  refused(await object(mine.owner, mine.period, input), 409, "objection_window_closed");
  await setPeriod("objection_deadline = now() + interval '1 hour'");

  // A video Period has no post_removed nor invalid_views, and "no me gustó" is not a reason anywhere.
  for (const reason_code of ["post_removed", "invalid_views", "no_me_gusto", null]) {
    refused(await object(mine.owner, mine.period, { ...input, reason_code }), 400, "invalid_reason_code");
  }
  for (const [changes, code] of [
    [{ description: "Corta." }, "invalid_description"],
    [{ description: `   ${"x".repeat(19)}   ` }, "invalid_description"],
    [{ description: "x".repeat(2001) }, "invalid_description"],
    [{ description: "   " }, "invalid_description"],
    [{ description: 1 }, "invalid_body"],
    [{ deliverable_ids: [] }, "invalid_deliverable_ids"],
    [{ deliverable_ids: ["x"] }, "invalid_deliverable_ids"],
    [{ deliverable_ids: [mine.deliverable, mine.deliverable] }, "invalid_deliverable_ids"],
    [{ deliverable_ids: Array.from({ length: 101 }, () => randomUUID()) }, "invalid_deliverable_ids"],
    [{ deliverable_ids: [1] }, "invalid_body"],
    [{ deliverable_ids: mine.deliverable }, "invalid_body"],
    [{ reason_code: 1 }, "invalid_body"],
  ]) refused(await object(mine.owner, mine.period, { ...input, ...changes }), 400, code);

  // A Deliverable of another Period of the same Contract, or of another Contract.
  const [{ id: second }] = await sql(`with o as (
      insert into obligations (obligation_kind) values ('period') returning id)
    insert into periods (id, contract_id, period_kind, sequence, starts_on, ends_on, status, agreed_pay_cents,
      validated_at, objection_deadline)
      select id, '${mine.contract}', 'video', 2, '2026-11-10', '2026-11-17', 'validated', 60000, now(),
        now() + interval '1 hour' from o returning id`);
  const later = await deliverable(mine.contract, second, 2);
  for (const deliverable_ids of [[later], [mine.deliverable, later], [other.deliverable]]) {
    refused(await object(mine.owner, mine.period, { ...input, deliverable_ids }), 400, "invalid_deliverable_ids");
  }

  // Nor one that is not valid.
  for (const validation of [null, "invalid"]) {
    await setDeliverable(`validation = ${validation && `'${validation}'`}`);
    refused(await object(mine.owner, mine.period, input), 400, "invalid_deliverable_ids");
  }

  // None of them saved anything.
  const [stored] = await sql(`select p.status, (select count(*)::int from objections o where o.period_id = p.id) as objections
    from periods p where p.id = '${mine.period}'`);
  assert.deepEqual([stored.status, Number(stored.objections)], ["validated", 0]);
});

test("a bonus Period objects to the Publications of the weeks of its Contract", async () => {
  const [mine, other] = await Promise.all([market(), market()]);
  await Promise.all([validated(mine.period), validated(other.period)]);
  const [{ id: bonus }] = await sql(`with o as (insert into obligations (obligation_kind) values ('period') returning id)
    insert into periods (id, contract_id, period_kind, sequence, starts_on, ends_on, status, agreed_pay_cents,
      validated_at, objection_deadline)
      select id, '${mine.contract}', 'bonus', 2, '2026-11-09', '2026-11-16', 'validated', 0, now(),
        now() + interval '1 hour' from o returning id`);
  // The deliverables of the weeks: one published and one without a Publication.
  const published = await deliverable(mine.contract, mine.period, 2);
  const unpublished = await deliverable(mine.contract, mine.period, 3);
  await sql(`insert into publications (deliverable_id, social_account_id, platform, url, external_post_id, published_at)
    values ('${published}', '${mine.account}', 'tiktok', 'https://tiktok.example/${mine.tag}b', '${mine.tag}b', now())`);
  const description = "Las vistas de esa Publicación no son auténticas.";
  const input = { reason_code: "invalid_views", description, deliverable_ids: [mine.deliverable] };

  // A bonus Period has only post_removed and invalid_views.
  for (const reason_code of ["late", "brief_not_met", "add_on_missing"]) {
    refused(await object(mine.owner, bonus, { ...input, reason_code }), 400, "invalid_reason_code");
  }
  for (const deliverable_ids of [[unpublished], [mine.deliverable, unpublished], [other.deliverable]]) {
    refused(await object(mine.owner, bonus, { ...input, deliverable_ids }), 400, "invalid_deliverable_ids");
  }

  // By sequence, whichever way they are sent.
  const created = await object(mine.owner, bonus, { ...input, deliverable_ids: [published, mine.deliverable] });
  assert.equal(created.status, 201, JSON.stringify(created.body));
  assert.deepEqual(created.body.deliverables, [
    { deliverable_id: mine.deliverable, upheld: null }, { deliverable_id: published, upheld: null },
  ]);
  const [saved] = await sql(`select p.status, o.period_id from periods p
    join objections o on o.period_id = p.id where p.id = '${bonus}'`);
  assert.deepEqual(saved, { status: "objected", period_id: bonus });
});

test("two objections at once create one, and after it is resolved the Period keeps its Objection", async () => {
  const mine = await market();
  await validated(mine.period);
  const description = "La publicación no cumple lo acordado en el brief.";
  const input = { reason_code: "late", description, deliverable_ids: [mine.deliverable] };
  const third = await memberOf(mine.brand, "");

  const attempts = await Promise.all([mine.owner, mine.member, third].map((who) => object(who, mine.period, input)));
  assert.deepEqual(attempts.map(({ status }) => status).sort(), [201, 409, 409]);
  const created = attempts.find(({ status }) => status === 201).body;
  for (const refusal of attempts.filter(({ status }) => status === 409)) {
    refused(refusal, 409, "period_already_objected");
  }

  // Resolving it belongs to the Admin's route. Here it is written by hand.
  await sql(`update objection_deliverables set upheld = true, updated_at = now() where objection_id = '${created.id}';
    update objections set status = 'upheld', resolved_by = '${mine.admin.id}', resolved_at = now(),
      resolution_note = 'La Creadora no compró vistas.', updated_at = now() where id = '${created.id}';
    update periods set status = 'validated', updated_at = now() where id = '${mine.period}'`);
  refused(await object(mine.owner, mine.period, input), 409, "period_already_objected");

  const read = await Promise.all([mine.owner, mine.ana].map(async (who) => (await periods(who, mine.contract))[0]));
  assert.deepEqual(read[0], read[1]);
  const { objection } = read[0];
  assert.deepEqual(Object.keys(objection).sort(), objectionKeys);
  assert.deepEqual([objection.id, objection.status, objection.resolution_note],
    [created.id, "upheld", "La Creadora no compró vistas."]);
  assert.ok(objection.resolved_at);
  assert.deepEqual(objection.deliverables, [{ deliverable_id: mine.deliverable, upheld: true }]);
  // Neither who raised it nor the Admin who resolved it.
  assert.ok(!JSON.stringify(read).includes(mine.admin.id));
  assert.ok(!JSON.stringify(read).includes('"raised_by"'));
});
