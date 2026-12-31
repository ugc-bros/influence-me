import assert from "node:assert/strict";
import { randomUUID } from "node:crypto";
import { test } from "node:test";
import { marketSql } from "../fixtures/market.mjs";
import { sql } from "./helpers.mjs";

const rows = async (query) => JSON.parse((await sql(`select coalesce(jsonb_agg(q), '[]') as found from (${query}) q`))[0].found);
const lit = (value) => (value === null ? "NULL" : `'${value}'`);
const outcome = async (period) => (await sql(`select outcome from public.validate_period('${period}')`))[0].outcome;

/** A brand, a creator, a contract and its fixture Period and Deliverable. */
async function market() {
  const tag = randomUUID().replaceAll("-", "");
  const ids = { tag, owner: randomUUID(), member: randomUUID(), creator: randomUUID(), admin: randomUUID() };
  await sql(marketSql(ids));
  const [row] = await rows(`select c.id as contract, cr.id as creator, p.id as period,
      d.id as deliverable, v.id as version, a.id as account
    from contracts c
    join creators cr on cr.id = c.creator_id
    join periods p on p.contract_id = c.id
    join deliverables d on d.period_id = p.id
    join deliverable_versions v on v.deliverable_id = d.id
    join social_accounts a on a.creator_id = cr.id
    where cr.user_id = '${ids.creator}'`);
  return { ...ids, ...row };
}

async function clearDeliverables(m) {
  await sql(`delete from objection_deliverables where objection_id in (select id from objections where period_id = '${m.period}');
    delete from objections where period_id = '${m.period}';
    delete from view_readings where publication_id in (select id from publications where deliverable_id in
      (select id from deliverables where period_id = '${m.period}'));
    delete from publications where deliverable_id in (select id from deliverables where period_id = '${m.period}');
    delete from deliverable_versions where deliverable_id in (select id from deliverables where period_id = '${m.period}');
    delete from deliverables where period_id = '${m.period}';
    delete from ambassador_discount_uses where breakdown_id in
      (select id from breakdowns where period_id = '${m.period}' and kind = 'settlement');
    delete from breakdown_lines where breakdown_id in
      (select id from breakdowns where period_id = '${m.period}' and kind = 'settlement');
    delete from breakdowns where period_id = '${m.period}' and kind = 'settlement';`);
}

const periodState = async (period) => (await rows(`select status, period_kind, agreed_pay_cents, validated_pay_cents,
    validated_at, objection_deadline,
    extract(epoch from (objection_deadline - validated_at))::int as deadline_seconds
  from periods where id = '${period}'`))[0];

const breakdowns = (period) => rows(`select b.id, b.kind, b.total_cents, b.supersedes_id,
    (select coalesce(sum(amount_cents), 0) from breakdown_lines l where l.breakdown_id = b.id) as lines
  from breakdowns b where b.period_id = '${period}' order by b.kind, b.created_at, b.id`);

const current = (list, kind) => list.filter((b) => b.kind === kind
  && !list.some((other) => other.supersedes_id === b.id));

async function addDeliverable(m, sequence, { status = "pending", validation = null, publishedAt = null } = {}) {
  const id = (await sql(`insert into deliverables (contract_id, period_id, sequence, due_at, status, validation)
    values ('${m.contract}', '${m.period}', ${sequence}, now(), '${status}', ${lit(validation)}) returning id`))[0].id;
  if (publishedAt !== null) {
    await sql(`insert into publications (deliverable_id, social_account_id, platform, url, external_post_id, published_at)
      values ('${id}', '${m.account}', 'tiktok', 'https://tiktok.example/${m.tag}/${sequence}',
        '${m.tag}-${sequence}', ${publishedAt})`);
  }
  return id;
}

async function fundVideo(m, { rfc = true, agreed = 60000 } = {}) {
  await sql(`update periods set period_kind = 'video', status = 'funded', agreed_pay_cents = ${agreed},
      validated_pay_cents = null, validated_at = null, objection_deadline = null, settled_at = null,
      creator_had_rfc = ${rfc} where id = '${m.period}'`);
}

async function fundWeek(m, { rfc = true, agreed = 140000, lastDay = "business_date(now()) - 1" } = {}) {
  await sql(`update periods set period_kind = 'week', status = 'funded', agreed_pay_cents = ${agreed},
      starts_on = business_date(now()) - 20, ends_on = ${lastDay},
      validated_pay_cents = null, validated_at = null, objection_deadline = null, settled_at = null,
      creator_had_rfc = ${rfc} where id = '${m.period}';
    update contracts set kind = 'canvas', status = 'active', starts_on = business_date(now()) - 30
     where id = '${m.contract}'`);
}

test("validate_period reports not_found, not_supported, not_funded, not_ready and already_validated", async () => {
  const m = await market();
  await clearDeliverables(m);
  assert.equal(await outcome(randomUUID()), "not_found");

  await sql(`update periods set period_kind = 'bonus', status = 'funded', agreed_pay_cents = 0, creator_had_rfc = true
    where id = '${m.period}'`);
  assert.equal(await outcome(m.period), "not_supported");

  await sql(`update periods set period_kind = 'video', status = 'scheduled', agreed_pay_cents = 60000
    where id = '${m.period}'`);
  for (const status of ["scheduled", "charge_failed", "cancelled"]) {
    await sql(`update periods set status = '${status}' where id = '${m.period}'`);
    assert.equal(await outcome(m.period), "not_funded");
  }

  await sql(`update periods set status = 'funded', creator_had_rfc = true where id = '${m.period}'`);
  const deliverable = await addDeliverable(m, 1, { status: "submitted" });
  assert.equal(await outcome(m.period), "not_ready");
  await sql(`update deliverables set status = 'approved' where id = '${deliverable}'`);
  assert.equal(await outcome(m.period), "not_ready");
  await sql(`update deliverables set validation = 'valid' where id = '${deliverable}'`);
  assert.equal(await outcome(m.period), "saved");

  for (const status of ["validated", "objected", "settled"]) {
    await sql(`update periods set status = '${status}' where id = '${m.period}'`);
    assert.equal(await outcome(m.period), "already_validated");
  }
});

test("a funded video validates with and without an RFC, pays its agreed pay and retries once", async () => {
  const [withRfc, withoutRfc] = await Promise.all([market(), market()]);
  for (const [m, rfc] of [[withRfc, true], [withoutRfc, false]]) {
    await clearDeliverables(m);
    await fundVideo(m, { rfc });
    await addDeliverable(m, 1, { status: "approved", validation: "valid" });
    const before = await breakdowns(m.period);
    assert.equal(await outcome(m.period), "saved", `rfc ${rfc}`);
    const first = await periodState(m.period);
    assert.deepEqual([first.status, first.validated_pay_cents, first.deadline_seconds],
      ["validated", 60000, 48 * 3600]);
    assert.ok(first.validated_at);
    const after = await breakdowns(m.period);
    assert.deepEqual(after.filter((b) => b.kind === "charge"), before.filter((b) => b.kind === "charge"));
    const settlement = current(after, "settlement");
    assert.equal(settlement.length, 1);
    assert.equal(settlement[0].total_cents, settlement[0].lines);
    const [withheld] = await rows(`select amount_cents from breakdown_lines
      where breakdown_id = '${settlement[0].id}' and line_type = 'vat_withheld'`);
    assert.equal(withheld.amount_cents, rfc ? -4800 : -9600);

    assert.equal(await outcome(m.period), "already_validated");
    const retry = await periodState(m.period);
    assert.deepEqual([retry.objection_deadline, retry.validated_pay_cents],
      [first.objection_deadline, first.validated_pay_cents]);
    assert.deepEqual(await breakdowns(m.period), after);
  }
});

test("validating a funded video with no RFC recorded raises and leaves it funded", async () => {
  const m = await market();
  await clearDeliverables(m);
  await fundVideo(m, { rfc: true });
  await addDeliverable(m, 1, { status: "approved", validation: "valid" });
  const before = await breakdowns(m.period);
  await sql(`update periods set creator_had_rfc = null where id = '${m.period}'`);
  await assert.rejects(sql(`select * from public.validate_period('${m.period}')`));
  assert.equal((await periodState(m.period)).status, "funded");
  assert.deepEqual(await breakdowns(m.period), before);
});

test("two simultaneous validations validate once and issue one settlement", async () => {
  const m = await market();
  await clearDeliverables(m);
  await fundVideo(m);
  await addDeliverable(m, 1, { status: "approved", validation: "valid" });
  const before = await breakdowns(m.period);
  const outcomes = await Promise.all([outcome(m.period), outcome(m.period)]);
  assert.deepEqual(outcomes.sort(), ["already_validated", "saved"]);
  const state = await periodState(m.period);
  assert.deepEqual([state.status, state.validated_pay_cents, state.deadline_seconds],
    ["validated", 60000, 48 * 3600]);
  const after = await breakdowns(m.period);
  assert.deepEqual(after.filter((b) => b.kind === "charge"), before.filter((b) => b.kind === "charge"));
  const settlement = current(after, "settlement");
  assert.equal(settlement.length, 1);
  assert.equal(settlement[0].total_cents, settlement[0].lines);
});

test("approving before it is funded saves the approval, and funding then validates it", async () => {
  const m = await market();
  await clearDeliverables(m);
  const deliverable = await addDeliverable(m, 1, { status: "submitted" });
  const version = (await sql(`insert into deliverable_versions (deliverable_id, round, video_asset_id)
    values ('${deliverable}', 0, 'video') returning id`))[0].id;
  const before = await breakdowns(m.period);
  const approved = await sql(`select outcome from public.decide_deliverable_version('${version}', '${m.owner}', 'approved', null)`);
  assert.equal(approved[0].outcome, "saved");
  const scheduled = await periodState(m.period);
  assert.deepEqual([scheduled.status, scheduled.validated_at, scheduled.validated_pay_cents], ["scheduled", null, null]);
  assert.deepEqual(await breakdowns(m.period), before);

  await fundVideo(m, { rfc: false });
  assert.equal(await outcome(m.period), "saved");
  const validated = await periodState(m.period);
  assert.deepEqual([validated.status, validated.validated_pay_cents, validated.deadline_seconds],
    ["validated", 60000, 48 * 3600]);
});

test("an approval and another call at the same time do not deadlock and validate once", async () => {
  const m = await market();
  await clearDeliverables(m);
  await fundVideo(m);
  const deliverable = await addDeliverable(m, 1, { status: "submitted" });
  const version = (await sql(`insert into deliverable_versions (deliverable_id, round, video_asset_id)
    values ('${deliverable}', 0, 'video') returning id`))[0].id;
  const [decision, validation] = await Promise.all([
    sql(`select outcome from public.decide_deliverable_version('${version}', '${m.owner}', 'approved', null)`),
    sql(`select outcome from public.validate_period('${m.period}')`),
  ]);
  assert.equal(decision[0].outcome, "saved");
  assert.ok(["not_ready", "already_validated"].includes(validation[0].outcome), validation[0].outcome);
  const state = await periodState(m.period);
  assert.deepEqual([state.status, state.validated_pay_cents], ["validated", 60000]);
  assert.equal(current(await breakdowns(m.period), "settlement").length, 1);
});

test("a full ended week validates every Publication inside it, including one late for its due_at", async () => {
  const m = await market();
  await clearDeliverables(m);
  await fundWeek(m);
  for (let sequence = 1; sequence <= 7; sequence++) {
    const deliverable = await addDeliverable(m, sequence, {
      status: "submitted", publishedAt: "now() - interval '1 day'",
    });
    if (sequence === 1) {
      // Late for its own due_at but published inside the week: it still counts in full.
      await sql(`update deliverables set due_at = now() - interval '5 days' where id = '${deliverable}'`);
    }
  }
  assert.equal(await outcome(m.period), "saved");
  const state = await periodState(m.period);
  assert.equal(state.validated_pay_cents, 140000);
  assert.equal(state.deadline_seconds, 48 * 3600);
  const stored = await rows(`select sequence, status, validation, validated_by, invalid_reason
    from deliverables where period_id = '${m.period}' order by sequence`);
  assert.equal(stored.length, 7);
  for (const row of stored) {
    assert.deepEqual([row.status, row.validation, row.validated_by, row.invalid_reason],
      ["submitted", "valid", null, null], `sequence ${row.sequence}`);
  }
});

test("an incomplete week pays valid over all Deliverables and marks missed and excused ones correctly", async () => {
  const m = await market();
  await clearDeliverables(m);
  // Ends two business days ago: published three days ago is inside, yesterday is after.
  await fundWeek(m, { agreed: 140000, lastDay: "business_date(now()) - 2" });
  for (const sequence of [1, 2, 3, 4]) {
    await addDeliverable(m, sequence, { status: "submitted", publishedAt: "now() - interval '3 days'" });
  }
  await addDeliverable(m, 5, { status: "pending" });
  const late = await addDeliverable(m, 6, { status: "submitted", publishedAt: "now() - interval '1 day'" });
  const excused = await addDeliverable(m, 7, { status: "excused" });
  await sql(`update deliverables set due_at = now() - interval '6 days' where sequence = 1 and period_id = '${m.period}'`);

  assert.equal(await outcome(m.period), "saved");
  const state = await periodState(m.period);
  assert.equal(state.validated_pay_cents, 80000); // round(140000 * 4 / 7)
  const stored = await rows(`select id, sequence, status, validation, validated_by, invalid_reason
    from deliverables where period_id = '${m.period}' order by sequence`);
  assert.deepEqual(stored.map((row) => [row.sequence, row.status, row.validation, row.validated_by, row.invalid_reason]), [
    [1, "submitted", "valid", null, null],
    [2, "submitted", "valid", null, null],
    [3, "submitted", "valid", null, null],
    [4, "submitted", "valid", null, null],
    [5, "missed", "invalid", null, "not_published"],
    [6, "missed", "invalid", null, "published_late"],
    [7, "excused", null, null, null],
  ]);
  assert.equal(stored.find((row) => row.id === late).invalid_reason, "published_late");
  assert.equal(stored.find((row) => row.id === excused).status, "excused");
});

test("a week with no valid Deliverables validates with zero", async () => {
  const m = await market();
  await clearDeliverables(m);
  await fundWeek(m, { agreed: 140000 });
  await addDeliverable(m, 1, { status: "pending" });
  await addDeliverable(m, 2, { status: "pending" });
  assert.equal(await outcome(m.period), "saved");
  const state = await periodState(m.period);
  assert.deepEqual([state.status, state.validated_pay_cents], ["validated", 0]);
  const settlement = current(await breakdowns(m.period), "settlement");
  assert.equal(settlement.length, 1);
  assert.deepEqual([settlement[0].total_cents, settlement[0].lines], [0, 0]);
  const stored = await rows(`select status, validation, invalid_reason from deliverables where period_id = '${m.period}'`);
  assert.ok(stored.every((row) => row.status === "missed" && row.validation === "invalid"
    && row.invalid_reason === "not_published"));
});

test("a week whose last day has not passed is not ready and does not touch its Deliverables", async () => {
  const m = await market();
  await clearDeliverables(m);
  await fundWeek(m, { lastDay: "business_date(now())" });
  const deliverable = await addDeliverable(m, 1, { status: "submitted", publishedAt: "now()" });
  assert.equal(await outcome(m.period), "not_ready");
  const state = await periodState(m.period);
  assert.deepEqual([state.status, state.validated_at, state.validated_pay_cents], ["funded", null, null]);
  const [stored] = await rows(`select status, validation, invalid_reason from deliverables where id = '${deliverable}'`);
  assert.deepEqual([stored.status, stored.validation, stored.invalid_reason], ["submitted", null, null]);
});

test("a half-time week uses the same proportion with its own Deliverables", async () => {
  const m = await market();
  await clearDeliverables(m);
  await fundWeek(m, { agreed: 150000 });
  await addDeliverable(m, 1, { status: "submitted", publishedAt: "now() - interval '1 day'" });
  await addDeliverable(m, 2, { status: "submitted", publishedAt: "now() - interval '1 day'" });
  await addDeliverable(m, 3, { status: "pending" });
  assert.equal(await outcome(m.period), "saved");
  assert.equal((await periodState(m.period)).validated_pay_cents, 100000); // round(150000 * 2 / 3)
});

async function weekPayload(m) {
  await clearDeliverables(m);
  await fundWeek(m);
  const deliverable = await addDeliverable(m, 1, { status: "pending" });
  return {
    deliverable,
    params: `'${deliverable}', '${m.creator}', '${m.account}', 'tiktok',
      'https://tiktok.example/${m.tag}/race', '${m.tag}-race', now() - interval '1 day'`,
  };
}

test("a Publication recorded as the week validates is counted, never lost", async () => {
  const m = await market();
  const { deliverable, params } = await weekPayload(m);
  const record = sql(`begin;
    create temp table rec on commit drop as select * from public.record_deliverable_publication(${params});
    select pg_sleep(0.8);
    select outcome from rec;
    commit;`);
  const validate = sql(`begin;
    select pg_sleep(0.25);
    select outcome from public.validate_period('${m.period}');
    commit;`);
  const [recorded, validated] = await Promise.all([record, validate]);
  assert.equal(recorded[0].outcome, "saved");
  assert.equal(validated[0].outcome, "saved");
  const state = await periodState(m.period);
  assert.equal(state.validated_pay_cents, 140000);
  const [stored] = await rows(`select status, validation, invalid_reason from deliverables where id = '${deliverable}'`);
  assert.deepEqual([stored.status, stored.validation, stored.invalid_reason], ["submitted", "valid", null]);
  assert.equal(Number((await sql(`select count(*)::int as n from publications where deliverable_id = '${deliverable}'`))[0].n), 1);
});

test("a Publication recorded while a pending Deliverable is being marked missed is refused", async () => {
  const m = await market();
  const { deliverable, params } = await weekPayload(m);
  const validate = sql(`begin;
    create temp table val on commit drop as select * from public.validate_period('${m.period}');
    select pg_sleep(0.8);
    select outcome from val;
    commit;`);
  const record = sql(`begin;
    select pg_sleep(0.25);
    select outcome from public.record_deliverable_publication(${params});
    commit;`);
  const [validated, recorded] = await Promise.all([validate, record]);
  assert.equal(validated[0].outcome, "saved");
  assert.equal(recorded[0].outcome, "not_open");
  const state = await periodState(m.period);
  assert.equal(state.validated_pay_cents, 0);
  const [stored] = await rows(`select status, validation, invalid_reason from deliverables where id = '${deliverable}'`);
  assert.deepEqual([stored.status, stored.validation, stored.invalid_reason],
    ["missed", "invalid", "not_published"]);
  assert.equal(Number((await sql(`select count(*)::int as n from publications where deliverable_id = '${deliverable}'`))[0].n), 0);
});

test("validate_ended_weeks validates ended funded weeks, skips locked ones and counts a broken one", async () => {
  const [good, locked, broken, notEnded, notFunded] = await Promise.all([market(), market(), market(), market(), market()]);
  for (const m of [good, locked, broken, notEnded, notFunded]) await clearDeliverables(m);
  await Promise.all([
    fundWeek(good, { rfc: true }),
    fundWeek(locked, { rfc: true }),
    fundWeek(broken, { rfc: false }),
    fundWeek(notEnded, { lastDay: "business_date(now())" }),
    fundWeek(notFunded, { rfc: true }),
  ]);
  await Promise.all([
    addDeliverable(good, 1, { status: "submitted", publishedAt: "now() - interval '1 day'" }),
    addDeliverable(locked, 1, { status: "pending" }),
    addDeliverable(broken, 1, { status: "submitted", publishedAt: "now() - interval '1 day'" }),
    addDeliverable(notEnded, 1, { status: "submitted", publishedAt: "now() - interval '1 day'" }),
  ]);
  await sql(`update periods set creator_had_rfc = null where id = '${broken.period}';
    update periods set status = 'scheduled' where id = '${notFunded.period}'`);

  const lock = sql(`begin;
    select id from periods where id = '${locked.period}' for update;
    select pg_sleep(1.2);
    commit;`);
  const validation = sql(`begin;
    select pg_sleep(0.3);
    create temp table run on commit drop as select * from public.validate_ended_weeks();
    select (select validated from run) as counted, (select failed from run) as failed,
      (select status from periods where id = '${good.period}') as good_status,
      (select validated_pay_cents from periods where id = '${good.period}') as good_pay,
      (select status from periods where id = '${locked.period}') as locked_status,
      (select status from periods where id = '${broken.period}') as broken_status,
      (select status from periods where id = '${notEnded.period}') as not_ended_status,
      (select status from periods where id = '${notFunded.period}') as not_funded_status;
    rollback;`);
  const [validatedRows] = await Promise.all([validation, lock]);
  const validated = validatedRows[0];
  assert.ok(Number(validated.counted) >= 1, `counted ${validated.counted}`);
  assert.ok(Number(validated.failed) >= 1, `failed ${validated.failed}`);
  assert.deepEqual({
    good_status: validated.good_status, good_pay: validated.good_pay,
    locked_status: validated.locked_status, broken_status: validated.broken_status,
    not_ended_status: validated.not_ended_status, not_funded_status: validated.not_funded_status,
  }, {
    good_status: "validated", good_pay: "140000",
    locked_status: "funded", broken_status: "funded",
    not_ended_status: "funded", not_funded_status: "scheduled",
  });
  await sql(`update periods set status = 'scheduled', validated_pay_cents = null, validated_at = null,
      objection_deadline = null where id in ('${good.period}', '${locked.period}', '${broken.period}',
      '${notEnded.period}', '${notFunded.period}')`);
});
