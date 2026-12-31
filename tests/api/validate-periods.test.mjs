import assert from "node:assert/strict";
import { randomUUID } from "node:crypto";
import { test } from "node:test";
import { marketSql } from "../fixtures/market.mjs";
import { register, sql } from "../local/helpers.mjs";
import { call, refused } from "./call.mjs";

const rows = async (query) => JSON.parse((await sql(`select coalesce(jsonb_agg(q), '[]') as found from (${query}) q`))[0].found);
const decide = (user, version, body = { decision: "approved" }) =>
  call(user, `/api/v1/deliverable-versions/${version}/decision`, { method: "POST", body });
const breakdowns = (period) => rows(`select b.id, b.kind, b.total_cents, b.supersedes_id,
    (select coalesce(sum(amount_cents), 0) from breakdown_lines l where l.breakdown_id = b.id) as lines
  from breakdowns b where b.period_id = '${period}' order by b.kind, b.created_at, b.id`);
const current = (list, kind) => list.filter((b) => b.kind === kind
  && !list.some((other) => other.supersedes_id === b.id));

async function market() {
  const [owner, member, ana, admin] = await Promise.all([0, 1, 2, 3].map(() => register()));
  const tag = randomUUID().replaceAll("-", "");
  await sql(marketSql({ tag, owner: owner.id, member: member.id, creator: ana.id, admin: admin.id }));
  const [ids] = await sql(`select c.id as contract, c.brand_id as brand, cr.id as creator,
      p.id as period, d.id as deliverable, v.id as version
    from contracts c join creators cr on cr.id = c.creator_id
    join periods p on p.contract_id = c.id
    join deliverables d on d.period_id = p.id
    join deliverable_versions v on v.deliverable_id = d.id
    where cr.user_id = '${ana.id}'`);
  return { tag, owner, member, ana, admin, ...ids };
}

async function prepare(m, { funded = true, rfc = true } = {}) {
  await sql(`delete from objection_deliverables where objection_id in (select id from objections where period_id = '${m.period}');
    delete from objections where period_id = '${m.period}';
    update periods set status = '${funded ? "funded" : "scheduled"}', period_kind = 'video',
      agreed_pay_cents = 60000, validated_pay_cents = null, validated_at = null,
      objection_deadline = null, settled_at = null, creator_had_rfc = ${funded ? rfc : "null"}
      where id = '${m.period}';
    update contracts set kind = 'classic', status = 'active' where id = '${m.contract}';
    update deliverables set status = 'submitted', validation = null, validated_by = null, invalid_reason = null
      where id = '${m.deliverable}';
    update deliverable_versions set decision = null, decision_comment = null, decided_by = null, decided_at = null
      where id = '${m.version}';
    delete from ambassador_discount_uses where breakdown_id in
      (select id from breakdowns where period_id = '${m.period}' and kind = 'settlement');
    delete from breakdown_lines where breakdown_id in
      (select id from breakdowns where period_id = '${m.period}' and kind = 'settlement');
    delete from breakdowns where period_id = '${m.period}' and kind = 'settlement';`);
}

async function readPeriod(m, who = m.owner) {
  const { status, body } = await call(who, `/api/v1/contracts/${m.contract}/periods`);
  assert.equal(status, 200, JSON.stringify(body));
  return body.periods.find((period) => period.id === m.period);
}


test("approving a funded video validates its Period, issues its settlement and keeps permissions", async () => {
  const [m, other, stranger] = await Promise.all([market(), market(), register()]);
  await prepare(m);
  const before = await breakdowns(m.period);

  refused(await decide(null, m.version), 401, "unauthenticated");
  for (const who of [m.ana, other.owner, other.member, other.ana, stranger]) {
    refused(await decide(who, m.version), 404, "version_not_found");
  }
  const still = await readPeriod(m);
  assert.equal(still.status, "funded");
  assert.equal(still.validated_pay_cents, null);

  const approved = await decide(m.owner, m.version);
  assert.equal(approved.status, 200, JSON.stringify(approved.body));
  assert.equal(approved.body.decision, "approved");
  const period = await readPeriod(m);
  assert.equal(period.status, "validated");
  assert.equal(period.validated_pay_cents, 60000);
  assert.ok(period.validated_at);
  assert.equal(Date.parse(period.objection_deadline) - Date.parse(period.validated_at), 48 * 3600 * 1000);
  const after = await breakdowns(m.period);
  assert.deepEqual(after.filter((b) => b.kind === "charge"), before.filter((b) => b.kind === "charge"));
  assert.equal(current(before, "settlement").length, 0);
  const settlement = current(after, "settlement");
  assert.equal(settlement.length, 1);
  assert.equal(settlement[0].total_cents, settlement[0].lines);

  refused(await decide(m.owner, m.version), 409, "already_decided");
  const retried = await readPeriod(m);
  assert.deepEqual([retried.validated_pay_cents, retried.objection_deadline],
    [period.validated_pay_cents, period.objection_deadline]);
  assert.deepEqual(await breakdowns(m.period), after);
});

test("approving before funding saves it, and funding by SQL then validating issues the settlement without an RFC", async () => {
  const m = await market();
  await prepare(m, { funded: false });
  const before = await breakdowns(m.period);

  const approved = await decide(m.member, m.version);
  assert.equal(approved.status, 200, JSON.stringify(approved.body));
  assert.equal(approved.body.decision, "approved");
  const scheduled = await readPeriod(m);
  assert.equal(scheduled.status, "scheduled");
  assert.equal(scheduled.validated_at, null);
  assert.equal(scheduled.validated_pay_cents, null);
  assert.deepEqual(await breakdowns(m.period), before);

  await sql(`update periods set status = 'funded', creator_had_rfc = false where id = '${m.period}'`);
  const [row] = await sql(`select outcome from public.validate_period('${m.period}')`);
  assert.equal(row.outcome, "saved");
  const validated = await readPeriod(m);
  assert.equal(validated.status, "validated");
  assert.equal(validated.validated_pay_cents, 60000);
  assert.equal(Date.parse(validated.objection_deadline) - Date.parse(validated.validated_at), 48 * 3600 * 1000);
  const after = await breakdowns(m.period);
  assert.deepEqual(after.filter((b) => b.kind === "charge"), before.filter((b) => b.kind === "charge"));
  const settlement = current(after, "settlement");
  assert.equal(settlement.length, 1);
  assert.equal(settlement[0].total_cents, settlement[0].lines);
});
