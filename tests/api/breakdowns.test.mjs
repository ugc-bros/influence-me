import assert from "node:assert/strict";
import { randomUUID } from "node:crypto";
import { test } from "node:test";
import { marketSql } from "../fixtures/market.mjs";
import { register, sql } from "../local/helpers.mjs";
import { call, refused } from "./call.mjs";
import { memberOf } from "./people.mjs";

/** A brand and a creator with a contract, a period and its two Breakdowns. */
async function market() {
  const [owner, member, ana, admin] = await Promise.all([0, 1, 2, 3].map(() => register()));
  const tag = randomUUID().replaceAll("-", "");
  await sql(marketSql({ tag, owner: owner.id, member: member.id, creator: ana.id, admin: admin.id }));
  const [ids] = await sql(`select c.id as contract, c.brand_id as brand, p.id as period
    from contracts c join creators r on r.id = c.creator_id join periods p on p.contract_id = c.id
    where r.user_id = '${ana.id}'`);
  return { tag, owner, member, ana, admin, ...ids };
}

const path = (period) => `/api/v1/periods/${period}/breakdown`;
const breakdownKeys = ["created_at", "currency", "id", "kind", "lines", "period_id", "total_cents"];
const lineKeys = ["amount_cents", "base_cents", "line_type", "name", "position", "rate"];

async function read(who, period) {
  const { status, headers, body } = await call(who, path(period));
  assert.equal(status, 200, JSON.stringify(body));
  assert.match(headers.get("cache-control"), /no-store/);
  assert.deepEqual(Object.keys(body), ["breakdown"]);
  assert.deepEqual(Object.keys(body.breakdown).sort(), breakdownKeys);
  for (const line of body.breakdown.lines) assert.deepEqual(Object.keys(line).sort(), lineKeys);
  return body.breakdown;
}

/** Adds a Period to the Contract with only one kind of Breakdown. */
async function periodWithBreakdown(contract, sequence, kind) {
  const [{ period }] = await sql(`
    with new as (
      insert into obligations (obligation_kind) values ('period') returning id
    ), p as (
      insert into periods (id, contract_id, period_kind, sequence, starts_on, ends_on, agreed_pay_cents)
      select id, '${contract}', 'video', ${sequence}, '2026-11-10', '2026-11-17', 1000 from new returning id
    ), b as (
      insert into breakdowns (period_id, kind, currency, total_cents)
      select id, '${kind}', 'MXN', 1000 from p returning period_id
    )
    select period_id as period from b`);
  return period;
}

test("the Brand reads the charge and the Creator reads the settlement, with the catalog names", async () => {
  const [mine, other, stranger] = await Promise.all([market(), market(), register()]);
  const member = await memberOf(mine.brand, "");
  const charge = await read(mine.owner, mine.period);
  for (const who of [mine.member, member]) assert.deepEqual(await read(who, mine.period), charge);
  const { created_at, id, ...chargeRest } = charge;
  assert.ok(id && created_at);
  assert.deepEqual(chargeRest, {
    period_id: mine.period, kind: "charge", currency: "MXN", total_cents: 80353,
    lines: [
      { line_type: "base_pay", name: "Pago base", rate: null, base_cents: null, amount_cents: 60000, position: 1 },
      { line_type: "brand_fee", name: "Comisión a la Marca", rate: null, base_cents: null, amount_cents: 6000, position: 2 },
      { line_type: "processing_fee", name: "Procesamiento", rate: null, base_cents: null, amount_cents: 3270, position: 3 },
      { line_type: "vat", name: "IVA", rate: null, base_cents: null, amount_cents: 11083, position: 4 },
    ],
  });

  const settle = await read(mine.ana, mine.period);
  const { created_at: settleAt, id: settleId, ...settleRest } = settle;
  assert.ok(settleId && settleAt);
  assert.notEqual(settleId, id);
  assert.deepEqual(settleRest, {
    period_id: mine.period, kind: "settlement", currency: "MXN", total_cents: 59928,
    lines: [
      { line_type: "validated_pay", name: "Pago validado", rate: null, base_cents: null, amount_cents: 60000, position: 1 },
      { line_type: "vat", name: "IVA", rate: null, base_cents: null, amount_cents: 9600, position: 2 },
      { line_type: "vat_withheld", name: "IVA retenido", rate: null, base_cents: null, amount_cents: -4800, position: 3 },
      { line_type: "creator_fee", name: "Comisión a la Creadora", rate: null, base_cents: null, amount_cents: -4200, position: 4 },
      { line_type: "creator_fee_vat", name: "IVA de la comisión", rate: null, base_cents: null, amount_cents: -672, position: 5 },
    ],
  });

  // RLS also hides the other side's Breakdown: only the kind each side can see is returned.
  const onlyCharge = await periodWithBreakdown(mine.contract, 10, "charge");
  assert.equal((await read(mine.owner, onlyCharge)).kind, "charge");
  refused(await call(mine.ana, path(onlyCharge)), 404, "breakdown_not_found");
  const onlySettlement = await periodWithBreakdown(mine.contract, 11, "settlement");
  assert.equal((await read(mine.ana, onlySettlement)).kind, "settlement");
  refused(await call(mine.owner, path(onlySettlement)), 404, "breakdown_not_found");

  // Only someone who is not a party sees period_not_found.
  refused(await call(null, path(mine.period)), 401, "unauthenticated");
  for (const who of [other.owner, other.member, other.ana, stranger]) {
    refused(await call(who, path(mine.period)), 404, "period_not_found");
  }
  for (const who of [mine.owner, mine.ana]) {
    for (const missing of ["x", randomUUID()]) refused(await call(who, path(missing)), 404, "period_not_found");
  }

  // A Period without a Breakdown answers breakdown_not_found for either party.
  const empty = await periodWithBreakdown(mine.contract, 12, "charge");
  await sql(`delete from breakdowns where period_id = '${empty}'`);
  for (const who of [mine.owner, mine.member, mine.ana]) {
    refused(await call(who, path(empty)), 404, "breakdown_not_found");
  }
});

test("the route returns the current Breakdown after a correction", async () => {
  const mine = await market();
  const before = await read(mine.ana, mine.period);
  const chargeBefore = await read(mine.owner, mine.period);
  const [{ id: replacement }] = await sql(`
    with b as (
      insert into breakdowns (period_id, kind, currency, total_cents, supersedes_id)
      select '${mine.period}', 'settlement', 'MXN', 1234, id from breakdowns
       where period_id = '${mine.period}' and kind = 'settlement'
      returning id
    )
    insert into breakdown_lines (breakdown_id, line_type, amount_cents, position)
    select id, 'validated_pay', 1234, 1 from b returning breakdown_id as id`);
  const after = await read(mine.ana, mine.period);
  assert.notEqual(after.id, before.id);
  assert.equal(after.id, replacement);
  assert.equal(after.total_cents, 1234);
  assert.deepEqual(after.lines.map(({ line_type, amount_cents }) => [line_type, amount_cents]), [["validated_pay", 1234]]);
  // The charge of the Brand is still the current one.
  assert.deepEqual(await read(mine.owner, mine.period), chargeBefore);
});
