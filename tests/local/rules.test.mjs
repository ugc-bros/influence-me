import assert from "node:assert/strict";
import { randomUUID } from "node:crypto";
import { test } from "node:test";
import { marketSql } from "../fixtures/market.mjs";
import { sql } from "./helpers.mjs";

const people = () => ({
  tag: randomUUID().replaceAll("-", ""), owner: randomUUID(), member: randomUUID(), creator: randomUUID(), admin: randomUUID(),
});

/**
 * Runs each case in one transaction that is rolled back, over a market of its own.
 * Checks left for the commit run at the end of each case. Returns the SQLSTATE and
 * constraint that refused each case, or "ok".
 */
async function outcomes(cases) {
  const blocks = Object.entries(cases).map(([name, statements]) => `
    begin
      ${statements}
      set constraints all immediate;
      set constraints all deferred;
      insert into outcome values ('${name}', 'ok');
    exception when others then
      get stacked diagnostics failed = constraint_name;
      insert into outcome values ('${name}', sqlstate || ' ' || failed);
    end;`);
  const rows = await sql(`begin;
    create temp table outcome (name text, result text) on commit drop;
    ${marketSql(people())}
    set constraints all immediate;
    set constraints all deferred;
    do $cases$
    declare
      failed text; other uuid;
      -- now() is the start of this transaction: other files add their own rows at the same time.
      period uuid := (select id from periods where created_at = now());
      contract uuid := (select contract_id from periods where id = period);
      subscription uuid := (select subscription_id from subscription_charges where created_at = now());
      bonus uuid := (select id from referral_bonuses where qualifying_period_id = period);
      movement uuid := (select movement_id from movement_allocations where obligation_id = period);
      bill uuid := (select id from breakdowns where period_id = period and kind = 'charge');
      pay uuid := (select id from breakdowns where period_id = period and kind = 'settlement');
    begin ${blocks.join("\n")}
    end $cases$;
    select name, result from outcome;
    rollback;`);
  return Object.fromEntries(rows.map((r) => [r.name, r.result]));
}

const newPeriod = (id, sequence) => `insert into periods (id, contract_id, period_kind, sequence, starts_on, ends_on, agreed_pay_cents)
  values (${id}, contract, 'video', ${sequence}, '2026-11-02', '2026-11-09', 60000);`;
const allocate = (amount, category) => `insert into movement_allocations (movement_id, obligation_id, amount_cents, category, purpose)
  values (movement, period, ${amount}, '${category}', 'regular');`;
const answer = (change) => `update brand_onboarding_answers set ${change};`;
const obligation = (kind) => `insert into obligations (obligation_kind) values ('${kind}') returning id into other;`;

test("business_date uses the calendar of Mexico City", async () => {
  const days = [
    ["2026-12-01 03:00+00", "2026-11-30"],
    ["2026-11-30 22:30 America/Tijuana", "2026-12-01"],
    ["2026-12-01 00:30 America/Cancun", "2026-11-30"],
    ["2022-07-01 05:30+00", "2022-07-01"], // Daylight saving time, UTC-5.
    ["2023-07-01 05:30+00", "2023-06-30"], // Without it, UTC-6.
  ];
  const [row] = await sql(`begin; set local timezone = 'Asia/Tokyo';
    select ${days.map(([instant], i) => `business_date('${instant}'::timestamptz)::text as d${i}`)}; commit;`);
  assert.deepEqual(Object.values(row), days.map(([, day]) => day));
});

test("the starting catalogs are in place", async () => {
  const tables = {
    breakdown_line_types: 15, add_on_types: 6, plans: 3, staff_roles: 3, staff_permissions: 9,
    brand_permissions: 6, niches: 16, sectors: 18, formats: 18,
  };
  const [row] = await sql(`select ${Object.keys(tables).map((name) => `(select count(*)::int from ${name}) as ${name}`)},
    (select count(*)::int from legal_templates where key = 'platform_terms') as terms,
    (select string_agg(r.key || ':' || p.permission_key, ' ' order by r.key, p.permission_key) from brand_roles r
      join brand_role_permissions p on p.role_id = r.id where r.brand_id is null) as roles`);
  const { terms, roles, ...counts } = row;
  assert.deepEqual(Object.fromEntries(Object.entries(counts).map(([k, v]) => [k, Number(v)])), tables);
  assert.equal(Number(terms), 1);
  assert.equal(roles, "member:campaigns.manage member:contracts.sign owner:brand.manage owner:campaigns.manage " +
    "owner:contracts.sign owner:members.manage owner:subscription.manage owner:tax_profile.manage");
});

test("the first rate card has the published values", async () => {
  const rates = await sql(`select concat_ws(' ', level, contract_kind, standard_cents, band_min_cents, band_max_cents,
      coalesce(floor_cents::text, '-'), coalesce(half_time_cents::text, '-'), coalesce(cpm_cents::text, '-'),
      coalesce(bonus_cap_multiplier::float::text, '-'), brand_fee_rate::float, creator_fee_rate::float,
      creator_fee_rate_without_rfc::float, coalesce(fixed_fee_cents::text, '-'), coalesce(fixed_fee_below_videos::text, '-'),
      coalesce(max_concurrent_contracts::text, '-'), coalesce(max_concurrent_total::text, '-')) as rate
    from rate_card_level_rates where rate_card_id = (select id from rate_cards where version = 1)
    order by contract_kind desc, standard_cents`);
  assert.deepEqual(rates.map((r) => r.rate), [
    "bronze classic 60000 45000 75000 45000 - - - 0.1 0.07 0.09 4900 3 - 3",
    "silver classic 110000 90000 140000 90000 - - - 0.1 0.05 0.07 - - - 5",
    "gold classic 200000 160000 260000 160000 - - - 0.1 0 0.02 - - - -",
    "bronze canvas 570000 480000 680000 - 300000 1000 1 0.1 0.07 0.09 - - 3 3",
    "silver canvas 950000 800000 1150000 - - 1900 1 0.1 0.05 0.07 - - 4 5",
    "gold canvas 1520000 1140000 1900000 - - 2850 1.5 0.1 0 0.02 - - 5 -",
  ]);
  const [{ card }] = await sql(`select concat_ws(' ', valid_from, ambassador_discount_cap_cents, referral_bonus_cents,
      canvas_campaign_min_cents, coalesce(published_by, '-'), (select string_agg(add_on_key || ':' || rate::float, ' '
        order by add_on_key collate "C") from rate_card_add_ons where rate_card_id = rate_cards.id)) as card
    from rate_cards where version = 1`);
  assert.equal(card, "2026-12-25 57000 100000 570000 - exclusivity_30d:0.2 paid_ads_3m:0.3 paid_ads_perpetual:1 " +
    "raw_footage:0.2 rush_72h:0.25");
});

test("the database refuses what would break money, contracts and records", async () => {
  const subtype = "23514 obligations_has_subtype";
  const audit = "23514 admin_audit_log_immutable";
  const overdrawn = "23514 movement_allocations_within_movement";
  const cases = {
    // Every obligation has exactly one subtype row.
    lonely_obligation: [obligation("period"), subtype],
    lonely_bonus: [obligation("referral_bonus"), subtype],
    period_with_obligation: [obligation("period") + newPeriod("other", 10), "ok"],
    period_without_id: [`insert into periods (contract_id, period_kind, sequence, starts_on, ends_on, agreed_pay_cents)
      values (contract, 'video', 11, '2026-11-02', '2026-11-09', 60000);`, "23502 "],
    period_without_obligation: [newPeriod("gen_random_uuid()", 12), "23503 periods_id_obligation_kind_fkey"],
    two_subtypes: [`insert into subscription_charges (id, subscription_id, amount_cents, tax_cents, currency, covers_from, covers_to, stripe_invoice_id)
      values (period, subscription, 1, 0, 'MXN', '2026-11-01', '2026-12-01', 'in_two');`, "23503 subscription_charges_id_obligation_kind_fkey"],
    second_bonus: [obligation("referral_bonus") + `insert into referral_bonuses (id, creator_id, brand_id, qualifying_period_id, amount_cents)
      select other, creator_id, brand_id, qualifying_period_id, 1 from referral_bonuses where id = bonus;`, "23505 referral_bonuses_brand_id_key"],
    delete_only_bonus: ["delete from referral_bonuses where id = bonus;", subtype],
    delete_bonus_and_obligation: ["delete from referral_bonuses where id = bonus; delete from obligations where id = bonus;", "ok"],
    move_period: [obligation("period") + newPeriod("other", 13) + obligation("period") +
      "update periods set id = other where contract_id = contract and sequence = 13;", subtype],
    change_kind: ["update obligations set obligation_kind = 'referral_bonus' where id = period;", "23503 periods_id_obligation_kind_fkey"],
    // The market already allocates 100 of the 1000 cents in the movement.
    allocate_all: [allocate(900, "tax"), "ok"],
    allocate_more: [allocate(1, "processing"), overdrawn],
    movement_without_date: [`insert into money_movements (kind, amount_cents, currency, status, stripe_object_id, idempotency_key)
      values ('charge', 1, 'MXN', 'succeeded', 'ch_none', 'key_none');`, "23514 money_movements_succeeded_has_date"],
    // One first breakdown per Period and kind, and a breakdown is replaced once, with known line types.
    first_charge_again: [`insert into breakdowns (period_id, kind, currency, total_cents) values (period, 'charge', 'MXN', 0);`,
      "23505 breakdowns_first_per_period_kind_key"],
    first_settlement_again: [`insert into breakdowns (period_id, kind, currency, total_cents) values (period, 'settlement', 'MXN', 0);`,
      "23505 breakdowns_first_per_period_kind_key"],
    replace_breakdown: [`insert into breakdowns (period_id, kind, currency, total_cents, supersedes_id) values (period, 'settlement', 'MXN', 0, pay);`, "ok"],
    replace_again: [`insert into breakdowns (period_id, kind, currency, total_cents, supersedes_id) values (period, 'settlement', 'MXN', 0, pay);`,
      "23505 breakdowns_supersedes_id_key"],
    unknown_line: ["insert into breakdown_lines (breakdown_id, line_type, amount_cents, position) values (bill, 'tip', 1, 9);",
      "23503 breakdown_lines_line_type_fkey"],
    edit_audit: ["update admin_audit_log set reason = 'edited';", audit],
    delete_audit: ["delete from admin_audit_log;", audit],
    truncate_audit: ["truncate admin_audit_log;", audit],
    rate_card_without_publisher: [`insert into rate_cards (version, valid_from, ambassador_discount_cap_cents,
      referral_bonus_cents, canvas_campaign_min_cents) values (2, '2026-12-25', 0, 0, 0);`, "23514 rate_cards_published_by_after_first"],
    // The latest date that is not in the future and, with the same date, the highest version.
    current_rate_card: [`insert into rate_cards (version, valid_from, ambassador_discount_cap_cents, referral_bonus_cents,
        canvas_campaign_min_cents, published_by)
      select v, business_date(now()) + days, 0, 0, 0, (select id from users limit 1)
        from (values (-1, 0), (-3, 0), (-2, 1)) as card (v, days);
      if (select r.version from current_rate_card() c join rate_cards r on r.id = c.id) <> -1 then
        raise exception 'wrong rate card'; end if;`, "ok"],
    mexico_in_dollars: ["insert into brands (name, country, charge_currency) values ('A', 'MX', 'USD');", "23514 brands_currency_matches_country"],
    abroad_in_pesos: ["insert into brands (name, country, charge_currency) values ('A', 'US', 'MXN');", "23514 brands_currency_matches_country"],
    abroad_in_dollars: ["insert into brands (name, country, charge_currency) values ('A', 'US', 'USD');", "ok"],
    long_brand_description: ["update brands set description = repeat('a', 501);", "23514 brands_description_max_500"],
    new_brand_starts: [`insert into brands (name, country, charge_currency) values ('Starts', 'MX', 'MXN');
      if (select onboarding_step from brands where name = 'Starts') <> 'goal' then raise exception 'wrong step'; end if;`, "ok"],
    unknown_goal: [answer("goal = 'sell'"), "23514 brand_onboarding_answers_goal_check"],
    unknown_experience: [answer("experience = 'never'"), "23514 brand_onboarding_answers_experience_check"],
    known_ages: [answer("target_age_ranges = '{18_24,55_plus}'"), "ok"],
    unknown_age: [answer("target_age_ranges = '{18_24,13_17}'"), "23514 brand_onboarding_answers_known_age_ranges"],
    no_ages: [answer("target_age_ranges = '{}'"), "23514 brand_onboarding_answers_known_age_ranges"],
    long_target: [answer("target_description = repeat('a', 301)"), "23514 brand_onboarding_answers_target_description_max_300"],
    answers_twice: ["insert into brand_onboarding_answers (brand_id) select brand_id from brand_onboarding_answers;",
      "23505 brand_onboarding_answers_pkey"],
    campaign_of_another_brand: [`insert into brands (name, country, charge_currency) values ('Other', 'MX', 'MXN') returning id into other;
      insert into brand_onboarding_answers (brand_id, campaign_id) select other, id from campaigns limit 1;`,
      "23503 brand_onboarding_answers_own_campaign"],
    second_system_owner: ["insert into brand_roles (key, name) values ('owner', 'Other');", "23505 brand_roles_brand_id_key_key"],
    duplicate_pending_member_invitation: [`insert into brand_member_invitations (brand_id, email, role_id, invited_by, expires_at)
      select brand_id, upper(email), role_id, invited_by, now() + interval '7 days' from brand_member_invitations where created_at = now() limit 1;`,
      "23505 brand_member_invitations_one_pending"],
    reinvite_after_declined: [`update brand_member_invitations set status = 'declined', responded_at = now(), responded_by = invited_by where created_at = now();
      insert into brand_member_invitations (brand_id, email, role_id, invited_by, expires_at)
      select brand_id, email, role_id, invited_by, now() + interval '7 days' from brand_member_invitations where created_at = now() limit 1;`, "ok"],
    invitation_expires_in_past: [`insert into brand_member_invitations (brand_id, email, role_id, invited_by, expires_at)
      select brand_id, 'past@example.com', role_id, invited_by, now() from brand_member_invitations where created_at = now() limit 1;`,
      "23514 brand_member_invitations_expires_after_created"],
    accepted_invitation_without_responded_at: [`update brand_member_invitations set status = 'accepted' where created_at = now();`,
      "23514 brand_member_invitations_responded_at_matches_status"],
    accept_terms_twice: [`insert into terms_acceptances (user_id, template_version_id, ip, user_agent)
      select user_id, template_version_id, ip, user_agent from terms_acceptances;`, "23505 terms_acceptances_user_version_brand_key"],
    long_impersonation: [`insert into impersonation_sessions (staff_user_id, target_user_id, reason, read_only, expires_at)
      select staff_user_id, target_user_id, reason, true, now() + interval '61 minutes' from impersonation_sessions limit 1;`,
      "23514 impersonation_sessions_max_60_minutes"],
    // A replaced breakdown no longer counts, so only the brand fee is revenue.
    revenue: [`if (select sum(l.amount_cents * t.platform_revenue_sign) from breakdown_lines l
        join breakdown_line_types t on t.key = l.line_type join current_breakdowns b on b.id = l.breakdown_id
        where b.period_id = period) <> 6000 then raise exception 'wrong revenue'; end if;`, "ok"],
    occurred_on: [`insert into money_movements (kind, amount_cents, currency, status, stripe_object_id, idempotency_key, occurred_at)
        values ('charge', 1, 'MXN', 'succeeded', 'ch_day', 'key_day', '2026-12-01 03:00+00');
      if (select occurred_on from money_movements where stripe_object_id = 'ch_day') <> '2026-11-30' then
        raise exception 'wrong day'; end if;`, "ok"],
  };
  const results = await outcomes(Object.fromEntries(Object.entries(cases).map(([name, [statements]]) => [name, statements])));
  assert.deepEqual(results, Object.fromEntries(Object.entries(cases).map(([name, [, expected]]) => [name, expected])));
});

test("a real commit refuses an obligation without its subtype", async () => {
  await assert.rejects(sql("insert into obligations (obligation_kind) values ('period')"), { code: "23514" });
});

test("every kind of obligation has its table, composite key and trigger", async () => {
  const [{ definition }] = await sql(`select pg_get_constraintdef(oid) as definition from pg_constraint
    where conrelid = 'obligations'::regclass and conname = 'obligations_obligation_kind_check'`);
  const kinds = [...definition.matchAll(/'([a-z_]+)'/g)].map((m) => m[1]).sort();
  const tables = await sql(`select distinct pg_get_constraintdef(k.oid) as key, t.tgname as trigger, s.relname as table,
      substring(pg_get_constraintdef(c.oid) from '''([a-z_]+)''') as kind
    from pg_constraint k join pg_class s on s.oid = k.conrelid
    join pg_constraint c on c.conrelid = s.oid and c.conname = s.relname || '_obligation_kind_check'
    join pg_trigger t on t.tgrelid = s.oid and t.tgname = s.relname || '_keep_obligation_subtype'
    where k.contype = 'f' and k.confrelid = 'obligations'::regclass
      and pg_get_constraintdef(k.oid) like 'FOREIGN KEY (id, obligation_kind)%'`);
  assert.deepEqual(tables.map((row) => row.kind).sort(), kinds);
});

test("two simultaneous allocations cannot exceed the movement", async () => {
  const { tag, ...ids } = people();
  await sql(marketSql({ tag, ...ids }));
  const allocation = (category) => sql(`begin;
    insert into movement_allocations (movement_id, obligation_id, amount_cents, category, purpose)
      select m.id, a.obligation_id, 600, '${category}', 'regular' from money_movements m
        join movement_allocations a on a.movement_id = m.id and a.category = 'third_party'
        where m.stripe_object_id = 'ch_${tag}';
    select pg_sleep(2); commit;`);
  const results = await Promise.allSettled([allocation("tax"), allocation("processing")]);
  assert.deepEqual(results.map((r) => r.status).sort(), ["fulfilled", "rejected"]);
  assert.equal(results.find((r) => r.status === "rejected").reason.code, "23514");
  const [{ total }] = await sql(`select sum(a.amount_cents)::int as total from movement_allocations a
    join money_movements m on m.id = a.movement_id where m.stripe_object_id = 'ch_${tag}'`);
  assert.equal(Number(total), 700);
});
