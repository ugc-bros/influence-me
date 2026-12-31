import assert from "node:assert/strict";
import { randomUUID } from "node:crypto";
import { test } from "node:test";
import { sql } from "./helpers.mjs";

const parseLines = (rows) => rows.map((row) => ({
  position: Number(row.position),
  line_type: row.line_type,
  rate: row.rate === null ? null : Number(row.rate),
  base_cents: row.base_cents === null ? null : Number(row.base_cents),
  amount_cents: Number(row.amount_cents),
})).toSorted((a, b) => a.position - b.position);

const line = (position, line_type, rate, base_cents, amount_cents) =>
  ({ position, line_type, rate, base_cents, amount_cents });

const sum = (lines) => lines.reduce((total, row) => total + row.amount_cents, 0);

const chargeLines = async (periodId, mxnPerUsd) => parseLines(await sql(mxnPerUsd === undefined
  ? `select * from charge_breakdown_lines('${periodId}')`
  : `select * from charge_breakdown_lines('${periodId}', ${mxnPerUsd})`));

const settlementLines = async (periodId, payCents) =>
  parseLines(await sql(`select * from settlement_breakdown_lines('${periodId}', ${payCents})`));

/**
 * A brand, a creator, a signed Contract with its terms, Add-ons and Periods.
 * Rates are passed separately so each test can isolate one rule.
 */
async function makeContract({
  kind = "classic", currency = "MXN", units = 1, unitCents = 100000, addOns = [],
  fixedFeeCents = 0, brandFeeRate = 0.10, creatorFeeRate = 0.07, creatorFeeRateWithoutRfc = 0.09,
  processingFeeRate = 0.045, processingFixedCents = 300, vatRate = 0.16, holdbackRate = 0,
  creatorHadRfc = true,
} = {}) {
  const tag = randomUUID().replaceAll("-", "").slice(0, 12);
  const owner = randomUUID();
  const creatorUser = randomUUID();
  const country = currency === "USD" ? "US" : "MX";
  const rfc = creatorHadRfc === null ? "null" : String(creatorHadRfc);
  const totalPay = unitCents * units + addOns.reduce((total, addOn) => total + addOn.amount_cents, 0);
  const [{ contract }] = await sql(`
    with owner as (
      insert into users (id, email, display_name) values ('${owner}', '${owner}@example.com', 'Owner') returning id
    ), cuser as (
      insert into users (id, email, display_name) values ('${creatorUser}', '${creatorUser}@example.com', 'Creator') returning id
    ), brand as (
      insert into brands (name, country, charge_currency) values ('Brand ${tag}', '${country}', '${currency}') returning id
    ), creator as (
      insert into creators (user_id, username, display_name, referral_code)
      select id, 'u${tag}', 'Creator', 'r${tag}' from cuser returning id
    ), campaign as (
      insert into campaigns (brand_id, created_by, kind, title, brief, min_level, visibility, slots,
          rate_card_id, offered_amount_cents)
      select brand.id, owner.id, '${kind}', 'Title', 'Brief', 'bronze', 'open', 1,
             (select id from rate_cards where version = 1), ${unitCents}
        from brand, owner returning id
    ), candidacy as (
      insert into candidacies (campaign_id, creator_id, origin, status, initiated_by, proposed_amount_cents)
      select campaign.id, creator.id, 'application', 'contracted', owner.id, ${unitCents}
        from campaign, creator, owner returning id
    ), contract as (
      insert into contracts (candidacy_id, campaign_id, brand_id, creator_id, kind, status, charge_currency,
          rate_card_id, creator_level_at_signing, brand_fee_rate, creator_fee_rate, creator_fee_rate_without_rfc,
          processing_fee_rate, processing_fee_fixed_cents, vat_rate, holdback_rate, starts_on, ends_on)
      select candidacy.id, campaign.id, brand.id, creator.id, '${kind}', 'active', '${currency}',
          (select id from rate_cards where version = 1), 'bronze', ${brandFeeRate}, ${creatorFeeRate},
          ${creatorFeeRateWithoutRfc}, ${processingFeeRate}, ${processingFixedCents}, ${vatRate}, ${holdbackRate},
          '2026-11-02', '2026-12-01'
        from candidacy, campaign, brand, creator returning id
    )
    select id as contract from contract;
  `);

  if (kind === "classic") {
    await sql(`insert into contract_classic_terms (contract_id, video_count, price_per_video_cents, delivery_days,
      max_revision_rounds, usage_license_months, fixed_fee_cents)
      values ('${contract}', ${units}, ${unitCents}, 7, 1, 12, ${fixedFeeCents})`);
    await sql(`
      with new as materialized (
        select gen_random_uuid() as id, n from generate_series(1, ${units}) as n
      ), o as (
        insert into obligations (id, obligation_kind) select id, 'period' from new
      )
      insert into periods (id, contract_id, period_kind, sequence, starts_on, ends_on, agreed_pay_cents, creator_had_rfc)
      select id, '${contract}', 'video', n, '2026-11-02', '2026-11-09',
        (round(${totalPay}::numeric * n / ${units}) - round(${totalPay}::numeric * (n - 1) / ${units}))::bigint,
        ${rfc}
        from new`);
  } else {
    await sql(`insert into contract_canvas_terms (contract_id, months, monthly_base_cents, videos_per_month,
      cpm_cents, bonus_cap_cents, bonus_validation_days)
      values ('${contract}', ${units}, ${unitCents}, 30, 1000, ${unitCents * units}, 7)`);
    await sql(`
      with new as materialized (
        select gen_random_uuid() as id, i + 1 as sequence, i / 5 * 30 + i % 5 * 7 as first_day,
               i / 5 * 30 + least(i % 5 * 7 + 6, 29) as last_day
          from generate_series(0, ${units * 5 - 1}) as i
      ), o as (
        insert into obligations (id, obligation_kind) select id, 'period' from new
      )
      insert into periods (id, contract_id, period_kind, sequence, starts_on, ends_on, agreed_pay_cents, creator_had_rfc)
      select id, '${contract}', 'week', sequence, '2026-11-02', '2026-11-09',
        (round(${totalPay}::numeric * (last_day + 1) / (${units} * 30))
         - round(${totalPay}::numeric * first_day / (${units} * 30)))::bigint,
        ${rfc}
        from new`);
  }

  for (const addOn of addOns) {
    await sql(`insert into contract_add_ons (contract_id, add_on_key, rate, amount_cents)
      values ('${contract}', '${addOn.key}', ${addOn.rate}, ${addOn.amount_cents})`);
  }
  return contract;
}

const periodOf = async (contract, sequence = 1) => {
  const [period] = await sql(`select id, agreed_pay_cents, validated_pay_cents from periods
    where contract_id = '${contract}' and sequence = ${sequence}`);
  return { id: period.id, agreed: Number(period.agreed_pay_cents), validated: period.validated_pay_cents };
};

test("the examples of money.md", async () => {
  // A 1,000.00 MXN video with an RFC. Rates: Brand fee 10%, Creator fee 7%,
  // processing 4.5% plus MXN 3, VAT 16%.
  const contract = await makeContract();
  const period = await periodOf(contract);
  const charge = await chargeLines(period.id);
  assert.deepEqual(charge, [
    line(1, "base_pay", null, null, 100000),
    line(2, "brand_fee", 0.10, 100000, 10000),
    line(3, "processing_fee", 0.045, 110000, 5250),
    line(4, "vat", 0.16, 115250, 18440),
  ]);
  assert.equal(sum(charge), 133690);

  const settle = await settlementLines(period.id, 100000);
  assert.deepEqual(settle, [
    line(1, "validated_pay", null, null, 100000),
    line(2, "vat", 0.16, 100000, 16000),
    line(3, "vat_withheld", 0.5, 16000, -8000),
    line(4, "creator_fee", 0.07, 100000, -7000),
    line(5, "creator_fee_vat", 0.16, 7000, -1120),
  ]);
  assert.equal(sum(settle), 99880);

  // With a 20% Add-on.
  const withAddOn = await makeContract({ addOns: [{ key: "raw_footage", rate: 0.20, amount_cents: 20000 }] });
  const addedPeriod = await periodOf(withAddOn);
  assert.equal(addedPeriod.agreed, 120000);
  const addedCharge = await chargeLines(addedPeriod.id);
  assert.deepEqual(addedCharge, [
    line(1, "base_pay", null, null, 100000),
    line(2, "add_on", 0.20, 100000, 20000),
    line(3, "brand_fee", 0.10, 120000, 12000),
    line(4, "processing_fee", 0.045, 132000, 6240),
    line(5, "vat", 0.16, 138240, 22118),
  ]);
  assert.equal(sum(addedCharge), 160358);
  const addedSettle = await settlementLines(addedPeriod.id, 120000);
  assert.equal(sum(addedSettle), 119856);

  // Three videos of the first example add up to 4,010.70.
  const three = await makeContract({ units: 3 });
  let total = 0;
  for (const sequence of [1, 2, 3]) {
    const video = await periodOf(three, sequence);
    const lines = await chargeLines(video.id);
    assert.equal(sum(lines), 133690);
    total += sum(lines);
  }
  assert.equal(total, 401070);
});

test("no RFC, Holdback, Fixed fee and a Creator fee of 0", async () => {
  const noRfc = await makeContract({ creatorHadRfc: false });
  const noRfcPeriod = await periodOf(noRfc);
  assert.deepEqual(await settlementLines(noRfcPeriod.id, 100000), [
    line(1, "validated_pay", null, null, 100000),
    line(2, "vat", 0.16, 100000, 16000),
    line(3, "vat_withheld", 1, 16000, -16000),
    line(4, "creator_fee", 0.09, 100000, -9000),
    line(5, "creator_fee_vat", 0.16, 9000, -1440),
  ]);
  assert.equal(sum(await settlementLines(noRfcPeriod.id, 100000)), 89560);

  const holdback = await makeContract({ holdbackRate: 0.10 });
  const holdbackPeriod = await periodOf(holdback);
  const withHoldback = await settlementLines(holdbackPeriod.id, 100000);
  assert.deepEqual(withHoldback.at(-1), line(6, "holdback", 0.10, 100000, -10000));
  assert.equal(sum(withHoldback), 89880);

  // A Fixed fee is split over the 3 videos; the Brand fee is not calculated on it.
  const fixed = await makeContract({ units: 3, fixedFeeCents: 4900 });
  const fixedAmounts = [];
  for (const sequence of [1, 2, 3]) {
    const video = await periodOf(fixed, sequence);
    const lines = await chargeLines(video.id);
    const fixedLine = lines.find((row) => row.line_type === "fixed_fee");
    assert.ok(fixedLine, `fixed fee in video ${sequence}`);
    assert.equal(fixedLine.rate, null);
    assert.equal(fixedLine.base_cents, null);
    fixedAmounts.push(fixedLine.amount_cents);
    assert.equal(lines.find((row) => row.line_type === "base_pay").amount_cents, 100000);
    assert.deepEqual(lines.find((row) => row.line_type === "brand_fee"),
      line(3, "brand_fee", 0.10, 100000, 10000));
  }
  assert.deepEqual(fixedAmounts, [1633, 1634, 1633]);
  assert.equal(fixedAmounts.reduce((a, b) => a + b, 0), 4900);

  const noFee = await makeContract({ creatorFeeRate: 0, creatorFeeRateWithoutRfc: 0 });
  const noFeePeriod = await periodOf(noFee);
  const noFeeLines = await settlementLines(noFeePeriod.id, 100000);
  assert.deepEqual(noFeeLines.map((row) => row.line_type), ["validated_pay", "vat", "vat_withheld"]);
  assert.equal(sum(noFeeLines), 108000);
});

test("several Add-ons and odd cents over 3 videos add up to what was agreed", async () => {
  const addOns = [
    { key: "paid_ads_3m", rate: 0.30, amount_cents: 30001 },
    { key: "raw_footage", rate: 0.20, amount_cents: 20000 },
    { key: "rush_72h", rate: 0.25, amount_cents: 25000 },
  ];
  const contract = await makeContract({ units: 3, unitCents: 33333, fixedFeeCents: 4900, addOns });
  const totals = { base_pay: 0, fixed_fee: 0 };
  const byKey = { paid_ads_3m: 0, raw_footage: 0, rush_72h: 0 };
  for (const sequence of [1, 2, 3]) {
    const video = await periodOf(contract, sequence);
    const lines = await chargeLines(video.id);
    const base = lines.find((row) => row.line_type === "base_pay").amount_cents;
    const adds = lines.filter((row) => row.line_type === "add_on");
    assert.deepEqual(adds.map((row) => row.line_type), ["add_on", "add_on", "add_on"]);
    assert.deepEqual(lines.map((row) => row.line_type),
      ["base_pay", "add_on", "add_on", "add_on", "fixed_fee", "brand_fee", "processing_fee", "vat"]);
    assert.equal(base + adds.reduce((total, row) => total + row.amount_cents, 0), video.agreed);
    totals.base_pay += base;
    totals.fixed_fee += lines.find((row) => row.line_type === "fixed_fee").amount_cents;
    for (const [index, key] of ["paid_ads_3m", "raw_footage", "rush_72h"].entries()) byKey[key] += adds[index].amount_cents;
  }
  assert.equal(totals.base_pay, 99999);
  assert.equal(totals.fixed_fee, 4900);
  for (const addOn of addOns) assert.equal(byKey[addOn.key], addOn.amount_cents, addOn.key);
});

test("several Add-ons and odd cents over the 5 weeks of a Canvas month add up", async () => {
  const addOns = [
    { key: "paid_ads_3m", rate: 0.30, amount_cents: 30001 },
    { key: "raw_footage", rate: 0.20, amount_cents: 20000 },
    { key: "rush_72h", rate: 0.25, amount_cents: 25001 },
  ];
  const contract = await makeContract({ kind: "canvas", units: 1, unitCents: 600001, addOns });
  const totals = { base_pay: 0 };
  const byKey = { paid_ads_3m: 0, raw_footage: 0, rush_72h: 0 };
  for (const sequence of [1, 2, 3, 4, 5]) {
    const week = await periodOf(contract, sequence);
    const lines = await chargeLines(week.id);
    assert.ok(!lines.some((row) => row.line_type === "fixed_fee"));
    const base = lines.find((row) => row.line_type === "base_pay").amount_cents;
    const adds = lines.filter((row) => row.line_type === "add_on");
    assert.equal(base + adds.reduce((total, row) => total + row.amount_cents, 0), week.agreed);
    totals.base_pay += base;
    for (const [index, key] of ["paid_ads_3m", "raw_footage", "rush_72h"].entries()) byKey[key] += adds[index].amount_cents;
  }
  assert.equal(totals.base_pay, 600001);
  for (const addOn of addOns) assert.equal(byKey[addOn.key], addOn.amount_cents, addOn.key);
});

test("a USD Contract converts its peso amounts and needs a rate only when it is USD", async () => {
  const usd = await makeContract({
    currency: "USD", addOns: [{ key: "raw_footage", rate: 0.20, amount_cents: 20000 }], fixedFeeCents: 4900,
  });
  const usdPeriod = await periodOf(usd);
  const lines = await chargeLines(usdPeriod.id, 20);
  assert.deepEqual(lines, [
    line(1, "base_pay", null, null, 5000),
    line(2, "add_on", 0.20, 5000, 1000),
    line(3, "fixed_fee", null, null, 245),
    line(4, "brand_fee", 0.10, 6000, 600),
    line(5, "processing_fee", 0.045, 6845, 323),
    line(6, "vat", 0.16, 7168, 1147),
  ]);
  assert.equal(sum(lines), 8315);
  await assert.rejects(chargeLines(usdPeriod.id), /MXN per USD|exchange rate/);
  await assert.rejects(chargeLines(usdPeriod.id, 0), /MXN per USD|exchange rate/);
  await assert.rejects(chargeLines(usdPeriod.id, -20), /MXN per USD|exchange rate/);

  const mxn = await makeContract();
  const mxnPeriod = await periodOf(mxn);
  await assert.rejects(chargeLines(mxnPeriod.id, 20), /exchange rate/);
  assert.ok((await chargeLines(mxnPeriod.id)).length > 0);

  // The settlement is always in MXN, even for a USD Contract.
  await sql(`update periods set validated_pay_cents = 120000, creator_had_rfc = true where id = '${usdPeriod.id}'`);
  const [{ id }] = await sql(`select issue_settlement('${usdPeriod.id}') as id`);
  const [breakdown] = await sql(`select kind, currency, total_cents from breakdowns where id = '${id}'`);
  assert.deepEqual(breakdown, { kind: "settlement", currency: "MXN", total_cents: "119856" });
});

test("a pay of 0 keeps validated_pay and base_pay, and a bonus Period cannot be charged yet", async () => {
  const free = await makeContract({ unitCents: 0 });
  const period = await periodOf(free);
  const charge = await chargeLines(period.id);
  assert.deepEqual(charge, [
    line(1, "base_pay", null, null, 0),
    line(2, "processing_fee", 0.045, 0, 300),
    line(3, "vat", 0.16, 300, 48),
  ]);
  assert.equal(sum(charge), 348);
  assert.deepEqual(await settlementLines(period.id, 0), [line(1, "validated_pay", null, null, 0)]);

  const [{ count: beforeCharge }] = await sql(`select count(*)::int as count from breakdowns where period_id = '${period.id}'`);
  await chargeLines(period.id);
  const [{ count: afterCharge }] = await sql(`select count(*)::int as count from breakdowns where period_id = '${period.id}'`);
  assert.equal(afterCharge, beforeCharge, "charge lines save nothing");
  await sql(`update periods set validated_pay_cents = 0 where id = '${period.id}'`);
  const [{ id }] = await sql(`select issue_settlement('${period.id}') as id`);
  const [saved] = await sql(`select total_cents, (select count(*)::int from breakdown_lines where breakdown_id = '${id}') as lines
    from breakdowns where id = '${id}'`);
  assert.deepEqual(saved, { total_cents: "0", lines: "1" });

  const [{ bonus }] = await sql(`
    with new as (
      insert into obligations (obligation_kind) values ('period') returning id
    )
    insert into periods (id, contract_id, period_kind, sequence, starts_on, ends_on, agreed_pay_cents, creator_had_rfc)
    select id, '${free}', 'bonus', 2, '2026-12-02', '2026-12-09', 0, true from new
    returning id as bonus`);
  await assert.rejects(chargeLines(bonus), /bonus/);

  const withoutRfc = await makeContract({ creatorHadRfc: null });
  const withoutRfcPeriod = await periodOf(withoutRfc);
  await assert.rejects(settlementLines(withoutRfcPeriod.id, 100000), /RFC/);
});

test("issuing a settlement twice issues once, two at a time issue once, and a changed pay replaces it", async () => {
  const contract = await makeContract();
  const period = await periodOf(contract);
  await assert.rejects(sql(`select issue_settlement('${period.id}')`), /validated pay/);

  await sql(`update periods set validated_pay_cents = 100000 where id = '${period.id}'`);
  const [{ id: first }] = await sql(`select issue_settlement('${period.id}') as id`);
  assert.match(first, /^[0-9a-f-]{36}$/);
  const [saved] = await sql(`select b.kind, b.currency, b.total_cents, b.supersedes_id,
      (select count(*)::int from breakdown_lines l where l.breakdown_id = b.id) as lines,
      (select sum(l.amount_cents)::bigint from breakdown_lines l where l.breakdown_id = b.id) as line_total
    from breakdowns b where b.id = '${first}'`);
  assert.deepEqual(saved, {
    kind: "settlement", currency: "MXN", total_cents: "99880", supersedes_id: null, lines: "5", line_total: "99880",
  });
  const [{ id: again }] = await sql(`select issue_settlement('${period.id}') as id`);
  assert.equal(again, first);
  const [{ count: once }] = await sql(`select count(*)::int as count from breakdowns
    where period_id = '${period.id}' and kind = 'settlement'`);
  assert.equal(once, "1");

  // Two connections at once: the Period lock makes the second see the first one.
  const simultaneousContract = await makeContract();
  const simultaneousPeriod = await periodOf(simultaneousContract);
  await sql(`update periods set validated_pay_cents = 100000 where id = '${simultaneousPeriod.id}'`);
  const attempt = () => sql(`begin;
    select issue_settlement('${simultaneousPeriod.id}');
    select pg_sleep(1);
    select issue_settlement('${simultaneousPeriod.id}') as id;
    commit;`);
  const results = await Promise.all([attempt(), attempt()]);
  assert.equal(results[0][0].id, results[1][0].id);
  const [{ count: atOnce }] = await sql(`select count(*)::int as count from breakdowns
    where period_id = '${simultaneousPeriod.id}' and kind = 'settlement'`);
  assert.equal(atOnce, "1");

  // A charge Breakdown is not touched when the settlement is replaced.
  await sql(`insert into breakdowns (period_id, kind, currency, total_cents)
    values ('${period.id}', 'charge', 'MXN', 133690)`);
  await sql(`update periods set validated_pay_cents = 120000 where id = '${period.id}'`);
  const [{ id: second }] = await sql(`select issue_settlement('${period.id}') as id`);
  assert.notEqual(second, first);
  const [replacement] = await sql(`select total_cents, supersedes_id from breakdowns where id = '${second}'`);
  assert.deepEqual(replacement, { total_cents: "119856", supersedes_id: first });
  assert.equal((await sql(`select id from current_breakdowns where period_id = '${period.id}' and kind = 'settlement'`))[0].id, second);
  const charges = await sql(`select total_cents from breakdowns where period_id = '${period.id}' and kind = 'charge'`);
  assert.deepEqual(charges, [{ total_cents: "133690" }]);
  const [{ id: repeated }] = await sql(`select issue_settlement('${period.id}') as id`);
  assert.equal(repeated, second);
  const [{ count: two }] = await sql(`select count(*)::int as count from breakdowns
    where period_id = '${period.id}' and kind = 'settlement'`);
  assert.equal(two, "2");
});
