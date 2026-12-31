import assert from "node:assert/strict";
import { randomUUID } from "node:crypto";
import { test } from "node:test";
import { sql } from "./helpers.mjs";

const q = (value) => (value === null || value === undefined ? "NULL" : `'${String(value).replaceAll("'", "''")}'`);
const raw = (pairs) => `jsonb_build_object(${Object.entries(pairs).map(([key, value]) => `${q(key)}, ${value}`).join(", ")})`;
const idOf = () => randomUUID().replaceAll("-", "").slice(0, 16);

async function makeContract({
  kind = "classic", currency = "MXN", units = 1, unitCents = 100000, addOns = [],
  fixedFeeCents = 0, brandFeeRate = 0.10, creatorFeeRate = 0.07, creatorFeeRateWithoutRfc = 0.09,
  processingFeeRate = 0.045, processingFixedCents = 300, vatRate = 0.16, holdbackRate = 0,
  hasRfc = true,
} = {}) {
  const tag = idOf();
  const owner = randomUUID();
  const creatorUser = randomUUID();
  const country = currency === "USD" ? "US" : "MX";
  const payout = `acct_${tag}`;
  const totalPay = unitCents * units + addOns.reduce((total, addOn) => total + addOn.amount_cents, 0);

  await sql(`insert into users (id, email, display_name) values ('${owner}', '${owner}@example.com', 'Owner')`);
  await sql(`insert into users (id, email, display_name) values ('${creatorUser}', '${creatorUser}@example.com', 'Creator')`);
  const [{ brand }] = await sql(`insert into brands (name, country, charge_currency, stripe_customer_id)
    values ('Brand ${tag}', '${country}', '${currency}', 'cus_${tag}') returning id as brand`);
  const [{ creator }] = await sql(`insert into creators (user_id, username, display_name, referral_code, has_rfc)
    values ('${creatorUser}', 'u${tag}', 'Creator', 'r${tag}', ${hasRfc}) returning id as creator`);
  await sql(`insert into creator_payout_accounts (creator_id, stripe_account_id, transfers_status, synced_at)
    values ('${creator}', '${payout}', 'active', now())`);
  const [{ campaign }] = await sql(`insert into campaigns
      (brand_id, created_by, kind, title, brief, min_level, visibility, status, slots, rate_card_id, offered_amount_cents)
    values ('${brand}', '${owner}', '${kind}', 'Title', 'Brief', 'bronze', 'open', 'published', 1,
            (select id from rate_cards where version = 1), ${unitCents}) returning id as campaign`);
  const [{ candidacy }] = await sql(`insert into candidacies
      (campaign_id, creator_id, origin, status, initiated_by, proposed_amount_cents)
    values ('${campaign}', '${creator}', 'application', 'contracted', '${owner}', ${unitCents}) returning id as candidacy`);
  const [{ contract }] = await sql(`insert into contracts
      (candidacy_id, campaign_id, brand_id, creator_id, kind, status, charge_currency, rate_card_id,
       creator_level_at_signing, brand_fee_rate, creator_fee_rate, creator_fee_rate_without_rfc,
       processing_fee_rate, processing_fee_fixed_cents, vat_rate, holdback_rate, starts_on, ends_on)
    values ('${candidacy}', '${campaign}', '${brand}', '${creator}', '${kind}', 'active', '${currency}',
            (select id from rate_cards where version = 1), 'bronze', ${brandFeeRate}, ${creatorFeeRate},
            ${creatorFeeRateWithoutRfc}, ${processingFeeRate}, ${processingFixedCents}, ${vatRate}, ${holdbackRate},
            public.business_date(now()), public.business_date(now()) + ${kind === "canvas" ? units * 30 - 1 : 7})
    returning id as contract`);

  if (kind === "classic") {
    await sql(`insert into contract_classic_terms
        (contract_id, video_count, price_per_video_cents, delivery_days, max_revision_rounds, usage_license_months, fixed_fee_cents)
      values ('${contract}', ${units}, ${unitCents}, 7, 1, 12, ${fixedFeeCents})`);
    await sql(`
      with new as materialized (
        select gen_random_uuid() as id, n from generate_series(1, ${units}) as n
      ), o as (
        insert into obligations (id, obligation_kind) select id, 'period' from new
      )
      insert into periods (id, contract_id, period_kind, sequence, starts_on, ends_on, agreed_pay_cents)
      select id, '${contract}', 'video', n, public.business_date(now()), public.business_date(now()) + 7,
        (round(${totalPay}::numeric * n / ${units}) - round(${totalPay}::numeric * (n - 1) / ${units}))::bigint
        from new`);
    await sql(`insert into deliverables (contract_id, period_id, sequence, due_at)
      select '${contract}', p.id, p.sequence, now() + interval '7 days'
        from periods p where p.contract_id = '${contract}'`);
  } else {
    await sql(`insert into contract_canvas_terms
        (contract_id, months, monthly_base_cents, videos_per_month, cpm_cents, bonus_cap_cents, bonus_validation_days)
      values ('${contract}', ${units}, ${unitCents}, 30, 1000, ${unitCents * units}, 7)`);
    await sql(`
      with new as materialized (
        select gen_random_uuid() as id, i + 1 as sequence, 'week' as period_kind,
               i / 5 * 30 + i % 5 * 7 as first_day,
               i / 5 * 30 + least(i % 5 * 7 + 6, 29) as last_day
          from generate_series(0, ${units * 5 - 1}) as i
        union all
        select gen_random_uuid(), ${units * 5 + 1}, 'bonus', ${units * 30}, ${units * 30 + 6}
      ), o as (
        insert into obligations (id, obligation_kind) select id, 'period' from new
      )
      insert into periods (id, contract_id, period_kind, sequence, starts_on, ends_on, agreed_pay_cents)
      select id, '${contract}', period_kind, sequence,
             public.business_date(now()) + first_day, public.business_date(now()) + last_day,
             case when period_kind = 'bonus' then 0
                  else (round(${totalPay}::numeric * (last_day + 1) / ${units * 30})
                        - round(${totalPay}::numeric * first_day / ${units * 30}))::bigint
             end
        from new`);
    await sql(`insert into deliverables (contract_id, period_id, sequence, due_at)
      select '${contract}', p.id, p.sequence, now() + (p.sequence * 7) * interval '1 day'
        from periods p where p.contract_id = '${contract}' and p.period_kind = 'week'`);
  }

  for (const addOn of addOns) {
    await sql(`insert into contract_add_ons (contract_id, add_on_key, rate, amount_cents)
      values ('${contract}', '${addOn.key}', ${addOn.rate}, ${addOn.amount_cents})`);
  }
  return { contract, brand, creator, owner, tag, payout };
}

const periodsOf = async (contract) => (await sql(`
  select id, period_kind, sequence, starts_on::text as starts_on, ends_on::text as ends_on,
         agreed_pay_cents::bigint as agreed_pay_cents
    from periods where contract_id = '${contract}' order by sequence`)).map((row) => ({
  id: row.id, kind: row.period_kind, sequence: Number(row.sequence),
  startsOn: row.starts_on, endsOn: row.ends_on, agreed: Number(row.agreed_pay_cents),
}));

const deliverablesOf = async (contract) => (await sql(`
  select d.id, d.period_id, d.sequence, d.status, d.validation,
         extract(epoch from d.due_at)::bigint as due_epoch
    from deliverables d where d.contract_id = '${contract}' order by d.sequence`)).map((row) => ({
  id: row.id, periodId: row.period_id, sequence: Number(row.sequence),
  status: row.status, validation: row.validation, dueEpoch: Number(row.due_epoch),
}));

const openCharge = async (periodId, { origin = "automatic", rate = "NULL", quote = "NULL" } = {}) => {
  const [row] = await sql(`select outcome, attempt
    from public.open_period_charge('${periodId}', '${origin}', ${rate}, ${quote})`);
  return { outcome: row.outcome, attempt: row.attempt ? JSON.parse(row.attempt) : null };
};

const confirmMovement = (attempt, overrides = {}) => raw({
  amount_cents: String(attempt.amount_cents),
  currency: q(attempt.currency),
  stripe_object_id: q(`ch_${idOf()}`),
  stripe_payment_intent_id: q(`pi_${idOf()}`),
  stripe_balance_transaction_id: q(`txn_${idOf()}`),
  stripe_fee_cents: "NULL",
  exchange_rate: "NULL",
  settlement_amount_cents: "NULL",
  occurred_at: "now()",
  ...overrides,
});

const confirmCharge = async (attemptId, movement) =>
  (await sql(`select outcome from public.confirm_period_charge('${attemptId}', ${movement})`))[0].outcome;

const failCharge = async (attemptId, code = "card_declined") =>
  (await sql(`select outcome from public.fail_period_charge('${attemptId}', ${q(code)})`))[0].outcome;

const attemptById = async (attemptId) => {
  const [row] = await sql(`select id, contract_id, period_id, origin, status, currency, amount_cents,
      mxn_per_usd, stripe_fx_quote_id, stripe_payment_intent_id, failure_code
    from period_charge_attempts where id = '${attemptId}'`);
  return row;
};

const attemptChargeAndConfirm = async (periodId, options = {}) => {
  const opened = await openCharge(periodId, options);
  assert.equal(opened.outcome, "open");
  const movement = confirmMovement(opened.attempt, options.movementOverrides ?? {});
  return { attempt: opened.attempt, movement, outcome: await confirmCharge(opened.attempt.id, movement) };
};

const movementOfAttempt = async (attemptId) =>
  (await sql(`select id, kind, amount_cents, currency, status, stripe_object_id, stripe_payment_intent_id,
      stripe_balance_transaction_id, exchange_rate, stripe_account_id
    from money_movements where idempotency_key = 'period-charge-${attemptId}'`))[0];

const allocationsOf = async (movementId) => {
  const rows = await sql(`select category, sum(amount_cents)::bigint as total, count(*)::int as lines
    from movement_allocations where movement_id = '${movementId}' group by category order by category`);
  return Object.fromEntries(rows.map((row) => [row.category, { total: Number(row.total), lines: Number(row.lines) }]));
};

const chargeBreakdownsOf = async (periodId) => (await sql(`
  select b.id, b.kind, b.currency, b.total_cents::bigint as total_cents, b.stripe_exchange_rate,
         b.stripe_balance_transaction_id,
         (select coalesce(sum(l.amount_cents), 0)::bigint from breakdown_lines l where l.breakdown_id = b.id) as lines_total
    from breakdowns b where b.period_id = '${periodId}' and b.kind = 'charge'`)).map((row) => ({
  id: row.id, kind: row.kind, currency: row.currency, total: Number(row.total_cents),
  linesTotal: Number(row.lines_total), exchangeRate: row.stripe_exchange_rate === null ? null : Number(row.stripe_exchange_rate),
  balanceTransaction: row.stripe_balance_transaction_id,
}));

const periodState = async (periodId) => {
  const [row] = await sql(`select status, creator_had_rfc, frozen_until_limit::text as frozen_until_limit,
      starts_on::text as starts_on, ends_on::text as ends_on, agreed_pay_cents::bigint as agreed_pay_cents,
      validated_pay_cents::bigint as validated_pay_cents, validated_at,
      extract(epoch from (objection_deadline - validated_at))::int as deadline_seconds
    from periods where id = '${periodId}'`);
  return row;
};

const contractState = async (contractId) => {
  const [row] = await sql(`select status, charge_failed_at, failed_charge_count, termination_reason,
      starts_on::text as starts_on, ends_on::text as ends_on
    from contracts where id = '${contractId}'`);
  return row;
};

test("a single video, three videos and an Add-on charge the amounts of money.md with allocations that add up", async () => {
  // One MXN 1,000.00 video with an RFC: money.md example.
  const one = await makeContract();
  const onePeriods = await periodsOf(one.contract);
  const opened = await openCharge(onePeriods[0].id);
  assert.equal(opened.outcome, "open");
  assert.equal(Number(opened.attempt.amount_cents), 133690);
  assert.deepEqual(opened.attempt.period_ids, [onePeriods[0].id]);
  assert.equal(opened.attempt.brand_id, one.brand);
  assert.equal(opened.attempt.stale, false);
  assert.equal(opened.attempt.currency, "MXN");
  const movement = confirmMovement(opened.attempt);
  assert.equal(await confirmCharge(opened.attempt.id, movement), "saved");

  const [savedBreakdown] = await chargeBreakdownsOf(onePeriods[0].id);
  assert.deepEqual(savedBreakdown && {
    currency: savedBreakdown.currency, total: savedBreakdown.total, linesTotal: savedBreakdown.linesTotal,
  }, { currency: "MXN", total: 133690, linesTotal: 133690 });
  const savedMovement = await movementOfAttempt(opened.attempt.id);
  assert.deepEqual([savedMovement.kind, Number(savedMovement.amount_cents), savedMovement.currency, savedMovement.status],
    ["charge", 133690, "MXN", "succeeded"]);
  assert.deepEqual(await allocationsOf(savedMovement.id), {
    processing: { total: 5250, lines: 1 }, platform_revenue: { total: 17000, lines: 1 },
    tax: { total: 11560, lines: 1 }, third_party: { total: 99880, lines: 1 },
  });
  const [{ total }] = await sql(`select sum(amount_cents)::bigint as total from movement_allocations where movement_id = '${savedMovement.id}'`);
  assert.equal(Number(total), 133690);
  const state = await periodState(onePeriods[0].id);
  assert.equal(state.status, "funded");
  assert.equal(state.creator_had_rfc, "t");
  const [{ expected }] = await sql(`select (public.business_date(now()) + 80)::text as expected`);
  assert.equal(state.frozen_until_limit, expected);

  // Three videos: one charge at signing covers all three, MXN 4,010.70.
  const three = await makeContract({ units: 3 });
  const threePeriods = await periodsOf(three.contract);
  const threeOpened = await openCharge(threePeriods[0].id);
  assert.equal(threeOpened.outcome, "open");
  assert.equal(Number(threeOpened.attempt.amount_cents), 401070);
  assert.deepEqual(threeOpened.attempt.period_ids, threePeriods.map((p) => p.id));
  assert.equal(await confirmCharge(threeOpened.attempt.id, confirmMovement(threeOpened.attempt)), "saved");
  for (const period of threePeriods) {
    const [breakdown] = await chargeBreakdownsOf(period.id);
    assert.equal(breakdown.total, 133690);
    assert.equal(breakdown.linesTotal, 133690);
  }
  const threeMovement = await movementOfAttempt(threeOpened.attempt.id);
  assert.deepEqual(await allocationsOf(threeMovement.id), {
    processing: { total: 15750, lines: 3 }, platform_revenue: { total: 51000, lines: 3 },
    tax: { total: 34680, lines: 3 }, third_party: { total: 299640, lines: 3 },
  });
  const [{ total: threeTotal }] = await sql(`select sum(amount_cents)::bigint as total from movement_allocations where movement_id = '${threeMovement.id}'`);
  assert.equal(Number(threeTotal), 401070);

  // With a 20% Add-on.
  const added = await makeContract({ addOns: [{ key: "raw_footage", rate: 0.20, amount_cents: 20000 }] });
  const addedPeriods = await periodsOf(added.contract);
  assert.equal(addedPeriods[0].agreed, 120000);
  const addedOpened = await openCharge(addedPeriods[0].id);
  assert.equal(Number(addedOpened.attempt.amount_cents), 160358);
  assert.equal(await confirmCharge(addedOpened.attempt.id, confirmMovement(addedOpened.attempt)), "saved");
  const addedMovement = await movementOfAttempt(addedOpened.attempt.id);
  assert.deepEqual(await allocationsOf(addedMovement.id), {
    processing: { total: 6240, lines: 1 }, platform_revenue: { total: 20400, lines: 1 },
    tax: { total: 13862, lines: 1 }, third_party: { total: 119856, lines: 1 },
  });
  const [{ total: addedTotal }] = await sql(`select sum(amount_cents)::bigint as total from movement_allocations where movement_id = '${addedMovement.id}'`);
  assert.equal(Number(addedTotal), 160358);
});

test("no RFC, Holdback and USD follow the same settlement rules and add up to the charge", async () => {
  const noRfc = await makeContract({ hasRfc: false });
  const [noRfcPeriod] = await periodsOf(noRfc.contract);
  const noRfcCharge = await attemptChargeAndConfirm(noRfcPeriod.id);
  assert.equal(noRfcCharge.outcome, "saved");
  const noRfcMovement = await movementOfAttempt(noRfcCharge.attempt.id);
  assert.deepEqual(await allocationsOf(noRfcMovement.id), {
    processing: { total: 5250, lines: 1 }, platform_revenue: { total: 19000, lines: 1 },
    tax: { total: 19880, lines: 1 }, third_party: { total: 89560, lines: 1 },
  });
  assert.equal((await periodState(noRfcPeriod.id)).creator_had_rfc, "f");

  const holdback = await makeContract({ holdbackRate: 0.10 });
  const [holdbackPeriod] = await periodsOf(holdback.contract);
  const holdbackCharge = await attemptChargeAndConfirm(holdbackPeriod.id);
  assert.equal(holdbackCharge.outcome, "saved");
  const holdbackMovement = await movementOfAttempt(holdbackCharge.attempt.id);
  // The Holdback stays frozen in the account: third_party is the full settlement without it.
  assert.deepEqual(await allocationsOf(holdbackMovement.id), {
    processing: { total: 5250, lines: 1 }, platform_revenue: { total: 17000, lines: 1 },
    tax: { total: 11560, lines: 1 }, third_party: { total: 99880, lines: 1 },
  });

  const usd = await makeContract({
    currency: "USD", addOns: [{ key: "raw_footage", rate: 0.20, amount_cents: 20000 }], fixedFeeCents: 4900,
  });
  const [usdPeriod] = await periodsOf(usd.contract);
  const needsRate = await openCharge(usdPeriod.id, { rate: "NULL" });
  assert.equal(needsRate.outcome, "needs_rate");
  assert.equal(needsRate.attempt, null);
  assert.equal((await openCharge(usdPeriod.id, { rate: "0" })).outcome, "needs_rate");

  const usdOpened = await openCharge(usdPeriod.id, { rate: "20", quote: "'fxq_usd'" });
  assert.equal(usdOpened.outcome, "open");
  assert.equal(Number(usdOpened.attempt.amount_cents), 8315);
  assert.equal(Number(usdOpened.attempt.mxn_per_usd), 20);
  assert.equal(usdOpened.attempt.stripe_fx_quote_id, "fxq_usd");
  const usdMovement = confirmMovement(usdOpened.attempt, {
    exchange_rate: "19.5", settlement_amount_cents: "162142", stripe_balance_transaction_id: q("txn_usd"),
  });
  assert.equal(await confirmCharge(usdOpened.attempt.id, usdMovement), "saved");
  const [usdBreakdown] = await chargeBreakdownsOf(usdPeriod.id);
  assert.deepEqual([usdBreakdown.currency, usdBreakdown.total, usdBreakdown.linesTotal,
    usdBreakdown.exchangeRate, usdBreakdown.balanceTransaction], ["USD", 8315, 8315, 19.5, "txn_usd"]);
  const usdSaved = await movementOfAttempt(usdOpened.attempt.id);
  assert.deepEqual(await allocationsOf(usdSaved.id), {
    processing: { total: 323, lines: 1 }, platform_revenue: { total: 1265, lines: 1 },
    tax: { total: 734, lines: 1 }, third_party: { total: 5993, lines: 1 },
  });
  const [{ total: usdTotal }] = await sql(`select sum(amount_cents)::bigint as total from movement_allocations where movement_id = '${usdSaved.id}'`);
  assert.equal(Number(usdTotal), 8315);
  assert.equal((await periodState(usdPeriod.id)).status, "funded");
});

test("open_period_charge reports not_found, not_due, paid, unfinished and needs_rate", async () => {
  assert.equal((await openCharge(randomUUID())).outcome, "not_found");

  const classic = await makeContract({ units: 2 });
  const classicPeriods = await periodsOf(classic.contract);
  assert.equal((await openCharge(classicPeriods[0].id, { origin: "brand" })).outcome, "not_due");
  const opened = await openCharge(classicPeriods[0].id);
  assert.equal(opened.outcome, "open");
  const again = await openCharge(classicPeriods[0].id);
  assert.equal(again.outcome, "unfinished");
  assert.equal(again.attempt.id, opened.attempt.id);
  assert.equal(again.attempt.stale, false);
  await sql(`update period_charge_attempts set created_at = now() - interval '2 minutes' where id = '${opened.attempt.id}'`);
  const stale = await openCharge(classicPeriods[0].id);
  assert.equal(stale.outcome, "unfinished");
  assert.equal(stale.attempt.id, opened.attempt.id);
  assert.equal(stale.attempt.stale, true);
  assert.deepEqual(stale.attempt.period_ids, classicPeriods.map((p) => p.id));
  assert.equal(await confirmCharge(opened.attempt.id, confirmMovement(opened.attempt)), "saved");
  assert.equal((await openCharge(classicPeriods[0].id)).outcome, "paid");

  const canvas = await makeContract({ kind: "canvas", units: 1, unitCents: 600000 });
  const canvasPeriods = await periodsOf(canvas.contract);
  assert.equal(canvasPeriods[0].kind, "week");
  assert.equal(canvasPeriods.at(-1).kind, "bonus");
  assert.equal((await openCharge(canvasPeriods[0].id)).outcome, "open");
  assert.equal((await openCharge(canvasPeriods[1].id)).outcome, "not_due");
  assert.equal((await openCharge(canvasPeriods.at(-1).id)).outcome, "not_due");

  const paused = await makeContract();
  const [pausedPeriod] = await periodsOf(paused.contract);
  await sql(`update contracts set status = 'paused' where id = '${paused.contract}'`);
  assert.equal((await openCharge(pausedPeriod.id)).outcome, "not_due");
});

test("two simultaneous opens create one attempt and two simultaneous confirms save once", async () => {
  const contract = await makeContract();
  const [period] = await periodsOf(contract.contract);
  const openOnce = () => sql(`begin;
    create temp table r on commit drop as select * from public.open_period_charge('${period.id}', 'automatic', NULL, NULL);
    select pg_sleep(0.8);
    select outcome, attempt->>'id' as attempt_id from r;
    commit;`);
  const [firstOpen, secondOpen] = await Promise.all([openOnce(), openOnce()]);
  assert.deepEqual([firstOpen[0].outcome, secondOpen[0].outcome].sort(), ["open", "unfinished"]);
  assert.equal(firstOpen[0].attempt_id, secondOpen[0].attempt_id);
  const attempts = await sql(`select id from period_charge_attempts where period_id = '${period.id}'`);
  assert.equal(attempts.length, 1);
  const attempt = JSON.parse((await sql(`select attempt from public.open_period_charge('${period.id}', 'brand', NULL, NULL)`))[0].attempt);
  const movement = confirmMovement({ amount_cents: 133690, currency: "MXN" });
  const confirmOnce = () => sql(`begin;
    create temp table r on commit drop as select * from public.confirm_period_charge('${attempt.id}', ${movement});
    select pg_sleep(0.8);
    select outcome from r;
    commit;`);
  const [firstConfirm, secondConfirm] = await Promise.all([confirmOnce(), confirmOnce()]);
  assert.deepEqual([firstConfirm[0].outcome, secondConfirm[0].outcome].sort(), ["already_saved", "saved"]);
  const movements = await sql(`select id from money_movements where idempotency_key = 'period-charge-${attempt.id}'`);
  assert.equal(movements.length, 1);
  assert.equal((await chargeBreakdownsOf(period.id)).length, 1);
  const allocations = await sql(`select id from movement_allocations where movement_id = '${movements[0].id}'`);
  assert.equal(allocations.length, 4);
});

test("repeated confirm and fail do not count twice, and the unique index guards one open or succeeded attempt", async () => {
  const contract = await makeContract();
  const [period] = await periodsOf(contract.contract);
  const opened = await openCharge(period.id);
  assert.equal(opened.outcome, "open");

  // Database guard: another open or succeeded attempt for the same Period is refused.
  await assert.rejects(sql(`insert into period_charge_attempts
      (contract_id, period_id, origin, status, currency, amount_cents)
    values ('${contract.contract}', '${period.id}', 'brand', 'open', 'MXN', 1)`), /period_charge_attempts_one_open_or_succeeded/);

  const movement = confirmMovement(opened.attempt);
  assert.equal(await confirmCharge(opened.attempt.id, movement), "saved");
  assert.equal(await confirmCharge(opened.attempt.id, movement), "already_saved");
  assert.equal((await sql(`select id from money_movements where idempotency_key = 'period-charge-${opened.attempt.id}'`)).length, 1);
  assert.equal((await chargeBreakdownsOf(period.id)).length, 1);
  await assert.rejects(sql(`insert into period_charge_attempts
      (contract_id, period_id, origin, status, currency, amount_cents)
    values ('${contract.contract}', '${period.id}', 'brand', 'succeeded', 'MXN', 1)`), /period_charge_attempts_one_open_or_succeeded/);

  const failedContract = await makeContract();
  const [failedPeriod] = await periodsOf(failedContract.contract);
  const first = await openCharge(failedPeriod.id);
  assert.equal(await failCharge(first.attempt.id, "card_declined"), "saved");
  assert.equal(await failCharge(first.attempt.id, "card_declined"), "already_closed");
  assert.equal(await failCharge(randomUUID(), "card_declined"), "unknown");
  const failed = await attemptById(first.attempt.id);
  assert.deepEqual([failed.status, failed.failure_code], ["failed", "card_declined"]);
  const state = await contractState(failedContract.contract);
  assert.equal(Number(state.failed_charge_count), 1);
});

test("the first automatic failure pauses at 24 h, a Brand attempt never counts, and the second automatic failure terminates", async () => {
  const mk = await makeContract();
  const [period] = await periodsOf(mk.contract);
  const first = await openCharge(period.id);
  assert.equal(first.outcome, "open");
  assert.equal(await failCharge(first.attempt.id, "insufficient_funds"), "saved");
  let contract = await contractState(mk.contract);
  assert.equal(contract.status, "active");
  assert.equal(Number(contract.failed_charge_count), 1);
  assert.ok(contract.charge_failed_at);
  assert.equal((await periodState(period.id)).status, "charge_failed");

  // Before 24 h nothing pauses; after 24 h the Contract is paused.
  await sql(`update contracts set charge_failed_at = now() - interval '25 hours' where id = '${mk.contract}'`);
  const [{ paused }] = await sql(`select public.pause_unpaid_contracts() as paused`);
  assert.ok(Number(paused) >= 1);
  contract = await contractState(mk.contract);
  assert.equal(contract.status, "paused");
  const failedAt = contract.charge_failed_at;

  // A Brand attempt that fails does not count and changes nothing.
  const brandAttempt = await openCharge(period.id, { origin: "brand" });
  assert.equal(brandAttempt.outcome, "open");
  assert.equal(await failCharge(brandAttempt.attempt.id, "card_declined"), "saved");
  contract = await contractState(mk.contract);
  assert.equal(contract.status, "paused");
  assert.equal(Number(contract.failed_charge_count), 1);
  assert.equal(contract.charge_failed_at, failedAt);
  assert.equal((await periodState(period.id)).status, "charge_failed");

  // Before 72 h the automatic retry is not due; after 72 h it is.
  await sql(`update contracts set charge_failed_at = now() - interval '71 hours' where id = '${mk.contract}'`);
  assert.equal((await openCharge(period.id)).outcome, "not_due");
  await sql(`update contracts set charge_failed_at = now() - interval '73 hours' where id = '${mk.contract}'`);
  const retry = await openCharge(period.id);
  assert.equal(retry.outcome, "open");
  assert.equal(retry.attempt.origin, "automatic");
  assert.equal(await failCharge(retry.attempt.id, "insufficient_funds"), "terminated");
  contract = await contractState(mk.contract);
  assert.deepEqual([contract.status, contract.termination_reason, Number(contract.failed_charge_count),
    contract.charge_failed_at], ["terminated", "brand_charge_failed", 2, null]);
  assert.equal((await periodState(period.id)).status, "cancelled");
});

test("termination cancels the View bonus only when no week was ever charged", async () => {
  // No week was ever charged: weeks and the bonus are cancelled.
  const never = await makeContract({ kind: "canvas", units: 1, unitCents: 600000 });
  const neverPeriods = await periodsOf(never.contract);
  const weekOne = neverPeriods[0];
  assert.equal((await openCharge(weekOne.id)).outcome, "open");
  const firstAttempt = (await sql(`select id from period_charge_attempts where period_id = '${weekOne.id}'`))[0].id;
  assert.equal(await failCharge(firstAttempt, "card_declined"), "saved");
  const brandAttempt = await openCharge(weekOne.id, { origin: "brand" });
  assert.equal(await failCharge(brandAttempt.attempt.id, "card_declined"), "saved");
  await sql(`update contracts set charge_failed_at = now() - interval '73 hours' where id = '${never.contract}'`);
  const retry = await openCharge(weekOne.id);
  assert.equal(retry.outcome, "open");
  assert.equal(await failCharge(retry.attempt.id, "card_declined"), "terminated");
  for (const period of neverPeriods) {
    assert.equal((await periodState(period.id)).status, "cancelled", `period ${period.sequence}`);
  }

  // One week was charged before: the bonus is left undefined, not cancelled.
  const charged = await makeContract({ kind: "canvas", units: 1, unitCents: 600000 });
  const chargedPeriods = await periodsOf(charged.contract);
  const paid = await attemptChargeAndConfirm(chargedPeriods[0].id);
  assert.equal(paid.outcome, "saved");
  await sql(`update periods set starts_on = public.business_date(now()) where id = '${chargedPeriods[1].id}'`);
  const weekTwoFirst = await openCharge(chargedPeriods[1].id);
  assert.equal(weekTwoFirst.outcome, "open");
  assert.equal(await failCharge(weekTwoFirst.attempt.id, "card_declined"), "saved");
  let state = await contractState(charged.contract);
  assert.equal(state.status, "active");
  assert.equal(Number(state.failed_charge_count), 1);
  await sql(`update contracts set charge_failed_at = now() - interval '73 hours' where id = '${charged.contract}'`);
  const weekTwoRetry = await openCharge(chargedPeriods[1].id);
  assert.equal(weekTwoRetry.outcome, "open");
  assert.equal(await failCharge(weekTwoRetry.attempt.id, "card_declined"), "terminated");
  state = await contractState(charged.contract);
  assert.deepEqual([state.status, state.termination_reason, Number(state.failed_charge_count)],
    ["terminated", "brand_charge_failed", 2]);
  assert.equal((await periodState(chargedPeriods[0].id)).status, "funded");
  assert.equal((await periodState(chargedPeriods[1].id)).status, "cancelled");
  for (const period of chargedPeriods.slice(2, -1)) {
    assert.equal((await periodState(period.id)).status, "cancelled", `period ${period.sequence}`);
  }
  assert.equal((await periodState(chargedPeriods.at(-1).id)).status, "scheduled");
});

test("paying late moves the dates by the days between the failure and the payment", async () => {
  const mk = await makeContract({ units: 2 });
  const periods = await periodsOf(mk.contract);
  const deliverables = await deliverablesOf(mk.contract);
  await sql(`update contracts set starts_on = public.business_date(now()) - 10, ends_on = public.business_date(now()) + 10
    where id = '${mk.contract}';`);
  await sql(`update periods set starts_on = public.business_date(now()) - 10, ends_on = public.business_date(now()) + 10
    where contract_id = '${mk.contract}';`);
  // The first video is approved before it is charged; the second Deliverable waits its turn.
  await sql(`update deliverables set status = 'approved', validation = 'valid' where id = '${deliverables[0].id}';`);
  await sql(`update deliverables set status = 'changes_requested' where id = '${deliverables[1].id}';`);
  await sql(`update deliverables set due_at = now() + interval '1 day' where id = '${deliverables[0].id}';`);
  await sql(`update deliverables set due_at = now() + interval '2 days' where id = '${deliverables[1].id}';`);

  const first = await openCharge(periods[0].id);
  assert.equal(first.outcome, "open");
  assert.equal(await failCharge(first.attempt.id, "card_declined"), "saved");
  await sql(`update contracts set charge_failed_at = now() - interval '3 days' where id = '${mk.contract}'`);
  const [{ paused }] = await sql(`select public.pause_unpaid_contracts() as paused`);
  assert.ok(Number(paused) >= 1);
  const beforeContract = await contractState(mk.contract);
  const beforePeriods = await periodsOf(mk.contract);
  const beforeDeliverables = await deliverablesOf(mk.contract);

  const brandAttempt = await openCharge(periods[0].id, { origin: "brand" });
  assert.equal(brandAttempt.outcome, "open");
  assert.equal(await confirmCharge(brandAttempt.attempt.id, confirmMovement(brandAttempt.attempt)), "saved");

  const afterContract = await contractState(mk.contract);
  assert.equal(afterContract.status, "active");
  assert.equal(afterContract.charge_failed_at, null);
  assert.equal(afterContract.starts_on, beforeContract.starts_on);
  const dayDiff = (a, b) => Math.round((Date.parse(b) - Date.parse(a)) / 86400000);
  assert.equal(dayDiff(beforeContract.ends_on, afterContract.ends_on), 3);
  const afterPeriods = await periodsOf(mk.contract);
  for (const [index, after] of afterPeriods.entries()) {
    assert.equal(dayDiff(beforePeriods[index].startsOn, after.startsOn), 3, `period ${index + 1} start`);
    assert.equal(dayDiff(beforePeriods[index].endsOn, after.endsOn), 3, `period ${index + 1} end`);
  }
  const afterDeliverables = await deliverablesOf(mk.contract);
  // The approved Deliverable does not move; the pending/changes_requested one does.
  assert.equal(afterDeliverables[0].dueEpoch, beforeDeliverables[0].dueEpoch);
  assert.equal(afterDeliverables[1].dueEpoch - beforeDeliverables[1].dueEpoch, 3 * 86400);
  assert.equal((await periodState(periods[0].id)).status, "validated");
  assert.equal((await periodState(periods[1].id)).status, "funded");

  // Canvas: an already charged week does not move when a later week is paid late.
  const canvas = await makeContract({ kind: "canvas", units: 1, unitCents: 600000 });
  const weeks = await periodsOf(canvas.contract);
  const weekOne = await attemptChargeAndConfirm(weeks[0].id);
  assert.equal(weekOne.outcome, "saved");
  await sql(`update periods set starts_on = public.business_date(now()) where id = '${weeks[1].id}';`);
  const weekTwoFailed = await openCharge(weeks[1].id);
  assert.equal(weekTwoFailed.outcome, "open");
  assert.equal(await failCharge(weekTwoFailed.attempt.id, "card_declined"), "saved");
  await sql(`update contracts set charge_failed_at = now() - interval '2 days' where id = '${canvas.contract}'`);
  const beforeWeeks = await periodsOf(canvas.contract);
  const beforeCanvasDeliverables = await deliverablesOf(canvas.contract);
  const beforeCanvasContract = await contractState(canvas.contract);
  const weekTwoPaid = await openCharge(weeks[1].id, { origin: "brand" });
  assert.equal(weekTwoPaid.outcome, "open");
  assert.equal(await confirmCharge(weekTwoPaid.attempt.id, confirmMovement(weekTwoPaid.attempt)), "saved");
  const afterWeeks = await periodsOf(canvas.contract);
  assert.deepEqual([afterWeeks[0].startsOn, afterWeeks[0].endsOn], [beforeWeeks[0].startsOn, beforeWeeks[0].endsOn]);
  for (const index of [1, 2, 3, 4, 5]) {
    assert.equal(dayDiff(beforeWeeks[index].startsOn, afterWeeks[index].startsOn), 2, `week ${index + 1} start`);
    assert.equal(dayDiff(beforeWeeks[index].endsOn, afterWeeks[index].endsOn), 2, `week ${index + 1} end`);
  }
  const afterCanvasContract = await contractState(canvas.contract);
  assert.equal(afterCanvasContract.starts_on, beforeCanvasContract.starts_on);
  assert.equal(dayDiff(beforeCanvasContract.ends_on, afterCanvasContract.ends_on), 2);
  const afterCanvasDeliverables = await deliverablesOf(canvas.contract);
  assert.equal(afterCanvasDeliverables[0].dueEpoch, beforeCanvasDeliverables[0].dueEpoch);
  for (const index of [1, 2, 3, 4]) {
    assert.equal(afterCanvasDeliverables[index].dueEpoch - beforeCanvasDeliverables[index].dueEpoch,
      2 * 86400, `deliverable ${index + 1}`);
  }
});

test("an approved video is validated when its Period is charged", async () => {
  const mk = await makeContract();
  const [period] = await periodsOf(mk.contract);
  const [deliverable] = await deliverablesOf(mk.contract);
  await sql(`update deliverables set status = 'approved', validation = 'valid' where id = '${deliverable.id}'`);
  const paid = await attemptChargeAndConfirm(period.id);
  assert.equal(paid.outcome, "saved");
  const state = await periodState(period.id);
  assert.equal(state.status, "validated");
  assert.equal(state.creator_had_rfc, "t");
  assert.equal(Number(state.validated_pay_cents), Number(state.agreed_pay_cents));
  assert.ok(state.validated_at);
  assert.equal(Number(state.deadline_seconds), 48 * 3600);
  const settlement = await sql(`select total_cents::bigint as total_cents from breakdowns
    where period_id = '${period.id}' and kind = 'settlement'`);
  assert.ok(settlement.length === 1);
  assert.equal(Number(settlement[0].total_cents), 99880);
  assert.equal((await chargeBreakdownsOf(period.id)).length, 1);
});

test("a success is recorded after the attempt failed or was canceled, and even after termination", async () => {
  // A late success of a failed attempt closes the open attempt and funds the Period.
  const late = await makeContract();
  const [latePeriod] = await periodsOf(late.contract);
  const first = await openCharge(latePeriod.id);
  assert.equal(first.outcome, "open");
  assert.equal(await failCharge(first.attempt.id, "card_declined"), "saved");
  const second = await openCharge(latePeriod.id, { origin: "brand" });
  assert.equal(second.outcome, "open");
  assert.equal(await confirmCharge(first.attempt.id, confirmMovement(first.attempt)), "saved");
  assert.equal((await attemptById(first.attempt.id)).status, "succeeded");
  assert.equal((await attemptById(second.attempt.id)).status, "canceled");
  assert.equal((await periodState(latePeriod.id)).status, "funded");
  assert.equal(await failCharge(second.attempt.id, "card_declined"), "already_closed");
  // A second late success when another attempt already succeeded keeps the money tracked.
  assert.equal(await confirmCharge(second.attempt.id, confirmMovement(second.attempt)), "not_fundable");
  const secondMovement = await movementOfAttempt(second.attempt.id);
  assert.ok(secondMovement);
  assert.equal(Number(secondMovement.amount_cents), Number(second.attempt.amount_cents));
  assert.equal(Object.keys(await allocationsOf(secondMovement.id)).length, 4);
  assert.equal((await chargeBreakdownsOf(latePeriod.id)).length, 1);
  assert.equal((await attemptById(second.attempt.id)).status, "canceled");

  // After termination, the money still gets its Movement and Allocations but nothing is funded.
  const ended = await makeContract();
  const [endedPeriod] = await periodsOf(ended.contract);
  const a = await openCharge(endedPeriod.id);
  assert.equal(await failCharge(a.attempt.id, "card_declined"), "saved");
  await sql(`update contracts set charge_failed_at = now() - interval '73 hours' where id = '${ended.contract}'`);
  const b = await openCharge(endedPeriod.id);
  assert.equal(b.outcome, "open");
  assert.equal(await failCharge(b.attempt.id, "card_declined"), "terminated");
  assert.equal(await confirmCharge(a.attempt.id, confirmMovement(a.attempt)), "not_fundable");
  const endedMovement = await movementOfAttempt(a.attempt.id);
  assert.ok(endedMovement);
  assert.equal(Object.keys(await allocationsOf(endedMovement.id)).length, 4);
  assert.equal((await periodState(endedPeriod.id)).status, "cancelled");
  assert.equal((await chargeBreakdownsOf(endedPeriod.id)).length, 0);
  assert.equal((await contractState(ended.contract)).status, "terminated");
  assert.equal((await attemptById(a.attempt.id)).status, "succeeded");
});

test("due_period_charges reports due, retry and unfinished once per Period", async () => {
  const classic = await makeContract({ units: 3 });
  const classicPeriods = await periodsOf(classic.contract);
  const classicIds = classicPeriods.map((p) => `'${p.id}'`).join(", ");
  const classicDue = await sql(`select period_id, reason from public.due_period_charges() where period_id in (${classicIds})`);
  assert.deepEqual(classicDue.map((row) => [row.period_id, row.reason]), [[classicPeriods[0].id, "due"]]);

  const canvas = await makeContract({ kind: "canvas", units: 1, unitCents: 600000 });
  const canvasPeriods = await periodsOf(canvas.contract);
  const canvasIds = canvasPeriods.map((p) => `'${p.id}'`).join(", ");
  const canvasDue = await sql(`select period_id, reason from public.due_period_charges()
    where period_id in (${canvasIds}) order by period_id`);
  assert.deepEqual(canvasDue.map((row) => [row.period_id, row.reason]), [[canvasPeriods[0].id, "due"]]);

  // A failed charge becomes a retry after 72 h, in active or paused.
  const failed = await makeContract();
  const [failedPeriod] = await periodsOf(failed.contract);
  const attempt = await openCharge(failedPeriod.id);
  assert.equal(await failCharge(attempt.attempt.id, "card_declined"), "saved");
  await sql(`update contracts set charge_failed_at = now() - interval '71 hours' where id = '${failed.contract}'`);
  assert.deepEqual(await sql(`select period_id, reason from public.due_period_charges()
    where period_id = '${failedPeriod.id}'`), []);
  await sql(`update contracts set charge_failed_at = now() - interval '73 hours' where id = '${failed.contract}'`);
  assert.deepEqual((await sql(`select period_id, reason from public.due_period_charges()
    where period_id = '${failedPeriod.id}'`)).map((row) => row.reason), ["retry"]);
  await sql(`update contracts set status = 'paused' where id = '${failed.contract}'`);
  assert.deepEqual((await sql(`select period_id, reason from public.due_period_charges()
    where period_id = '${failedPeriod.id}'`)).map((row) => row.reason), ["retry"]);

  // An open attempt older than one minute is unfinished, and due is not repeated.
  const stale = await makeContract();
  const [stalePeriod] = await periodsOf(stale.contract);
  const open = await openCharge(stalePeriod.id);
  assert.equal(open.outcome, "open");
  await sql(`update period_charge_attempts set created_at = now() - interval '2 minutes' where id = '${open.attempt.id}'`);
  const staleRows = await sql(`select period_id, reason from public.due_period_charges()
    where period_id = '${stalePeriod.id}'`);
  assert.deepEqual(staleRows.map((row) => [row.period_id, row.reason]), [[stalePeriod.id, "unfinished"]]);
});

test("the transfer of a charged Period is recorded once with the settlement without the Holdback", async () => {
  const mk = await makeContract({ holdbackRate: 0.10 });
  const [period] = await periodsOf(mk.contract);
  const paid = await attemptChargeAndConfirm(period.id);
  assert.equal(paid.outcome, "saved");
  const chargeMovement = await movementOfAttempt(paid.attempt.id);

  const due = await sql(`select period_id, amount_cents::bigint as amount_cents, stripe_account_id, charge_id
    from public.due_period_transfers() where period_id = '${period.id}'`);
  assert.deepEqual(due.map((row) => [row.period_id, Number(row.amount_cents), row.stripe_account_id, row.charge_id]),
    [[period.id, 99880, mk.payout, chargeMovement.stripe_object_id]]);

  const transferObject = `tr_${idOf()}`;
  const transfer = raw({
    amount_cents: "99880", currency: q("MXN"), stripe_object_id: q(transferObject),
    stripe_balance_transaction_id: q(`txn_tr_${idOf()}`), stripe_fee_cents: "NULL", exchange_rate: "NULL",
    settlement_amount_cents: "NULL", occurred_at: "now()",
  });
  assert.equal((await sql(`select outcome from public.record_period_transfer('${period.id}', ${transfer})`))[0].outcome, "saved");
  assert.equal((await sql(`select outcome from public.record_period_transfer('${period.id}', ${transfer})`))[0].outcome, "already_saved");

  const movements = await sql(`select id, kind, amount_cents::bigint as amount_cents, currency, status, stripe_account_id,
      stripe_object_id, stripe_payment_intent_id
    from money_movements where idempotency_key = 'period-transfer-${period.id}'`);
  assert.equal(movements.length, 1);
  assert.deepEqual([movements[0].kind, Number(movements[0].amount_cents), movements[0].currency,
    movements[0].status, movements[0].stripe_account_id, movements[0].stripe_object_id,
    movements[0].stripe_payment_intent_id], ["transfer", 99880, "MXN", "succeeded", mk.payout, transferObject, null]);
  const allocations = await sql(`select obligation_id, amount_cents::bigint as amount_cents, category, purpose
    from movement_allocations where movement_id = '${movements[0].id}'`);
  assert.deepEqual(allocations.map((row) => [row.obligation_id, Number(row.amount_cents), row.category, row.purpose]),
    [[period.id, 99880, "third_party", "regular"]]);
  assert.deepEqual(await sql(`select period_id from public.due_period_transfers() where period_id = '${period.id}'`), []);

  // Two simultaneous transfers still record only one Movement.
  const second = await makeContract();
  const [secondPeriod] = await periodsOf(second.contract);
  const secondPaid = await attemptChargeAndConfirm(secondPeriod.id);
  assert.equal(secondPaid.outcome, "saved");
  // A deactivated account is no longer due, but a transfer that already moved is still recorded.
  await sql(`update creator_payout_accounts set transfers_status = 'inactive' where creator_id = '${second.creator}'`);
  assert.deepEqual(await sql(`select period_id from public.due_period_transfers() where period_id = '${secondPeriod.id}'`), []);
  const secondTransfer = raw({
    amount_cents: "99880", currency: q("MXN"), stripe_object_id: q(`tr_${idOf()}`),
    stripe_balance_transaction_id: q(`txn_tr_${idOf()}`), stripe_fee_cents: "NULL", exchange_rate: "NULL",
    settlement_amount_cents: "NULL", occurred_at: "now()",
  });
  const transferOnce = () => sql(`begin;
    create temp table r on commit drop as select * from public.record_period_transfer('${secondPeriod.id}', ${secondTransfer});
    select pg_sleep(0.8);
    select outcome from r;
    commit;`);
  const [one, other] = await Promise.all([transferOnce(), transferOnce()]);
  assert.deepEqual([one[0].outcome, other[0].outcome].sort(), ["already_saved", "saved"]);
  const secondMovements = await sql(`select id, stripe_account_id from money_movements
    where idempotency_key = 'period-transfer-${secondPeriod.id}'`);
  assert.equal(secondMovements.length, 1);
  assert.equal(secondMovements[0].stripe_account_id, second.payout);
});

test("a success notice for a failed attempt with the same PaymentIntent funds the Period once", async () => {
  const mk = await makeContract();
  const [period] = await periodsOf(mk.contract);
  const opened = await openCharge(period.id);
  assert.equal(opened.outcome, "open");
  const paymentIntent = `pi_${idOf()}`;
  await sql(`update period_charge_attempts set stripe_payment_intent_id = '${paymentIntent}' where id = '${opened.attempt.id}'`);
  assert.equal(await failCharge(opened.attempt.id, "card_declined"), "saved");
  const movement = confirmMovement(opened.attempt, { stripe_payment_intent_id: q(paymentIntent) });
  assert.equal(await confirmCharge(opened.attempt.id, movement), "saved");
  const attempt = await attemptById(opened.attempt.id);
  assert.deepEqual([attempt.status, attempt.stripe_payment_intent_id], ["succeeded", paymentIntent]);
  const succeeded = await sql(`select id from period_charge_attempts
    where period_id = '${period.id}' and status = 'succeeded'`);
  assert.equal(succeeded.length, 1);
  assert.equal((await periodState(period.id)).status, "funded");
  assert.equal((await chargeBreakdownsOf(period.id)).length, 1);
});
