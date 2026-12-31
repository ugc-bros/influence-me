import { randomUUID } from "node:crypto";
import { evaluateDeterministic } from "../src/lib/review-simulator.ts";
import { local } from "./local-stack.mjs";

// A fictional brand and a fictional creator who can sign in with an email code, with the work of
// the Brand Hub and Creator Studio samples. Days count from the moment it runs. It only writes to
// the local stack of this folder, and once either account has data it changes nothing.
const brandEmail = "orbit-notes@example.com";
const creatorEmail = "daniela-ugc@example.com";

const common = {
  brandName: "Orbit Notes", category: "Productivity app", source: "demo-simulator",
  cta: "Try Orbit Notes free, link in bio", requiredMentions: ["Orbit Notes", "Free to try"],
  requiredDisclosure: "#Ad on screen in the first second",
};

// `weekly` is the sample budget of the saved brief, in US cents. `offered` and `price` are in
// Mexican cents and made up, like every rate in this file.
const campaigns = [
  {
    kind: "classic", days_ago: 9, weekly: 24000, videos: 4, offered: 100000, price: 100000, origin: "application", status: "contracted",
    brief: {
      ...common, campaignTitle: "App Walkthrough", format: "classic_ugc", recommendedTier: "silver", targetDurationSec: 20,
      targetAudience: "University students and young professionals who keep notes in five places.",
      valueProp: "Orbit Notes turns messy notes into a clear task list in seconds.",
      hooks: [
        { angle: "Problem first", script: "My notes were everywhere, so I never knew what to do next." },
        { angle: "Before and after", script: "This is a page full of chaos. Watch it become three tasks." },
        { angle: "Side-by-side", script: "Paper planner versus Orbit Notes: same week, different results." },
        { angle: "30-second demo", script: "Give me 30 seconds and I'll plan your whole week." },
      ],
      shotList: [
        "Close-up of a messy notebook page", "Screen recording: paste notes into Orbit Notes",
        "The task list appears, tap to check one off", "Face to camera with the call to action",
      ],
      dosAndDonts: {
        dos: ["Show the app on screen for at least 5 seconds", "Film vertical 9:16 in natural light", "Say the brand name out loud"],
        donts: ["Mention other note apps by name", "Use copyrighted music", "Promise grades or results"],
      },
    },
    versions: [
      {
        title: "Hook 2 · Before and after", hours_ago: 48, duration_sec: 20, disclosure_overlay: false, status: "changes_requested",
        transcript: "This is a page full of chaos. Watch Orbit Notes turn it into three tasks. It is free to try.",
        feedback: "Add #Ad in the first second and end with “Try Orbit Notes free, link in bio”.",
      },
      {
        title: "Hook 2 · Before and after V2", hours_ago: 3, duration_sec: 20, disclosure_overlay: true, status: "pending_review",
        transcript: "This is a page full of chaos. Watch Orbit Notes turn it into three tasks. It is free to try. Try Orbit Notes free, link in bio.",
      },
    ],
  },
  {
    kind: "canvas", days_ago: 76, weekly: 20000, videos: 30, offered: 900000, price: 900000, origin: "application", status: "contracted",
    brief: {
      ...common, campaignTitle: "Daily Study Canvas", format: "canvas", recommendedTier: "silver", targetDurationSec: 30,
      targetAudience: "Students who follow study-with-me and planning creators.",
      valueProp: "A daily study routine is easier when your plan lives in one place.",
      requiredMentions: ["Orbit Notes"], requiredDisclosure: "#Ad in the caption and on screen",
      cta: "Plan your study week with Orbit Notes",
      hooks: [
        { angle: "Routine", script: "Day 47 of studying with me. Here's today's plan." },
        { angle: "Reset", script: "Sunday reset: everything I need to do this week, in one list." },
        { angle: "Exam week", script: "Three exams, one plan. This is how I'm doing it." },
      ],
      shotList: [
        "Desk setup at the start of the session", "Orbit Notes plan for the day on screen",
        "Timelapse of the study block", "Checking off the day's tasks",
      ],
      dosAndDonts: {
        dos: ["Post once a day on the agreed network", "Keep Orbit Notes visible during the plan", "Reply to comments that ask about the app"],
        donts: ["Repost the same video on two days", "Hide the #Ad in the hashtags", "Show other study apps"],
      },
    },
    versions: [{
      title: "Study with me · #1", hours_ago: 74 * 24, duration_sec: 30, disclosure_overlay: true, status: "approved",
      transcript: "Here's today's plan: two chapters and one essay. Plan your study week with Orbit Notes.",
    }],
  },
  {
    // The creator accepted the invitation with a price, so it is the brand's turn.
    kind: "classic", days_ago: 7, weekly: 14000, videos: 4, offered: 50000, price: 100000, origin: "invitation", status: "pending",
    brief: {
      ...common, campaignTitle: "Back-to-Campus Hooks", format: "classic_ugc", recommendedTier: "bronze", targetDurationSec: 15,
      targetAudience: "First-year students starting a new semester.",
      valueProp: "Start the semester organized: classes, deadlines and tasks in one plan.",
      hooks: [
        { angle: "First week", script: "First week of classes and I already have 12 deadlines." },
        { angle: "Exam week", script: "How I survived exam week without an all-nighter." },
        { angle: "Group project", script: "The group project board that saved my grade." },
        { angle: "Library hack", script: "My library hack: one list, zero sticky notes." },
      ],
      shotList: [
        "Walking into campus or class", "Syllabus or schedule on the desk",
        "Orbit Notes turning it into a plan", "Call to action to camera",
      ],
      dosAndDonts: {
        dos: ["Film on a real campus or study space", "Keep it under 15 seconds", "Show the plan on screen"],
        donts: ["Show other students without their consent", "Mention a university by name", "Use copyrighted music"],
      },
    },
    versions: [{
      title: "Hook 1 · First week of class", hours_ago: 24, duration_sec: 12, disclosure_overlay: false, status: "changes_requested",
      transcript: "First week of classes and I already have 12 deadlines. I paste my schedule into Orbit Notes and get a study plan. It is free to try.",
      feedback: "Add #Ad in the first second and end with “Try Orbit Notes free, link in bio”.",
    }],
  },
];

for (const { brief, versions } of campaigns) {
  for (const version of versions) {
    version.review = evaluateDeterministic({
      ...brief, deliverableTitle: version.title, durationSec: version.duration_sec, transcript: version.transcript,
      hasDisclosureOverlay: version.disclosure_overlay, hasFaceOnCamera: true, audioClear: true,
    });
  }
}

const accounts = () => local(["db", "query", `select a.id, a.email,
    exists (select 1 from public.profiles where id = a.id) or exists (select 1 from public.brand_members where user_id = a.id)
      or exists (select 1 from public.creators where user_id = a.id) as has_data
  from auth."user" a where a.email in ('${brandEmail}', '${creatorEmail}')`]);

const existing = accounts();
if (existing.some(({ has_data }) => has_data)) {
  console.log("The sample brand or creator already has data. Nothing changed.");
  process.exit();
}
for (const [email, name] of [[brandEmail, "Orbit Notes"], [creatorEmail, "Daniela Rivera"]]) {
  // Nobody signs in with this password: the app sends a code to the email.
  if (!existing.some((account) => account.email === email)) {
    local(["backend", "user", "create", "--email", email, "--name", name, "--email-verified"], randomUUID());
  }
}
const idOf = Object.fromEntries(accounts().map(({ id, email }) => [email, id]));

const rows = JSON.stringify(campaigns).replaceAll("'", "''");
const sql = `do $seed$
declare
  owner text := '${idOf[brandEmail]}';
  creator_user text := '${idOf[creatorEmail]}';
  today date := business_date(now());
  item jsonb; version jsonb; bill record;
  brand uuid; creator uuid; card uuid; code uuid; saved uuid; assignment uuid;
  campaign uuid; candidacy uuid; contract uuid; period uuid; delivery uuid; post uuid; breakdown uuid; movement uuid;
  first_day date; from_day int; to_day int; day int; views int;
  fee bigint; processing bigint; vat bigint; creator_fee bigint; fee_vat bigint;
begin
  -- Rows stay hidden from an account that has not accepted the terms.
  perform open_session(id), accept_terms(id, (select t.id::text from current_terms() t), '127.0.0.1', 'seed-demo')
    from unnest(array[owner, creator_user]) id;
  insert into profiles (id, role, display_name) values (owner, 'brand', 'Orbit Notes'), (creator_user, 'creator', 'Daniela Rivera');
  select creator_code into code from profiles where id = creator_user;

  insert into brands (name, website_url, category, description, country, charge_currency, onboarding_step, status)
    values ('Orbit Notes', 'https://orbit-notes.example', 'App',
      'We build a study and voice-notes app that turns scattered ideas into structured daily tasks in seconds.', 'MX', 'MXN', null, 'active')
    returning id into brand;
  insert into brand_members (brand_id, user_id, role_id)
    select brand, owner, id from brand_roles where brand_id is null and key = 'owner';

  insert into creators (user_id, username, display_name, level, status, state, languages, tagline, bio, referral_code)
    values (creator_user, 'daniela_ugc', 'Daniela Rivera', 'silver', 'active', 'CMX', '{es,en}',
      'App demos and skincare hooks that feel 100% organic', 'Bilingual creator of app, beauty and fitness videos. Sample profile for local development.',
      'SEED-DANIELA_UGC') returning id into creator;
  insert into creator_niches (creator_id, niche_id)
    select creator, id from niches where key in ('tech', 'beauty', 'skincare', 'fitness');
  insert into social_accounts (creator_id, platform, handle, url, verification) values
    (creator, 'tiktok', 'daniela-ugc', 'https://tiktok.example/daniela-ugc', 'declared'),
    (creator, 'instagram', 'daniela-ugc', 'https://instagram.example/daniela-ugc', 'declared'),
    (creator, 'youtube', 'daniela-ugc', 'https://youtube.example/daniela-ugc', 'declared');
  -- The account of the payouts below. It does not exist in Stripe.
  insert into creator_payout_accounts (creator_id, stripe_account_id, details_submitted, transfers_status, payouts_enabled, synced_at)
    values (creator, 'acct_seed_daniela', true, 'active', true, now());

  -- FICTIONAL rates. Version 0 and a date this old let any published Rate card win over it.
  insert into rate_cards (version, valid_from, ambassador_discount_cap_cents, referral_bonus_cents, canvas_campaign_min_cents, published_by, notes)
    values (0, '2000-01-01', 10000, 10000, 100000, owner, 'FICTIONAL: seed-demo, local development only') returning id into card;
  insert into rate_card_level_rates (rate_card_id, level, contract_kind, standard_cents, band_min_cents, band_max_cents,
      cpm_cents, bonus_cap_multiplier, brand_fee_rate, creator_fee_rate, creator_fee_rate_without_rfc) values
    (card, 'bronze', 'classic', 50000, 40000, 60000, null, null, 0.12, 0.06, 0.06),
    (card, 'silver', 'classic', 100000, 90000, 120000, null, null, 0.12, 0.06, 0.06),
    (card, 'silver', 'canvas', 900000, 800000, 1000000, 1000, 1, 0.12, 0.06, 0.06);

  for item in select * from jsonb_array_elements('${rows}'::jsonb) loop
    -- What the current screens read.
    insert into workspace_campaigns (owner_id, title, product_url, format, tier, target_duration_sec, required_mentions,
        required_disclosure, cta, brief_json, weekly_payout_cents, created_at)
      select owner, b->>'campaignTitle', 'https://orbit-notes.example', b->>'format', b->>'recommendedTier', (b->>'targetDurationSec')::int,
        array(select jsonb_array_elements_text(b->'requiredMentions')), b->>'requiredDisclosure', b->>'cta',
        b || jsonb_build_object('videoCount', item->'videos'), (item->>'weekly')::int, now() - (item->>'days_ago')::int * interval '1 day'
        from (select item->'brief' as b) x returning id into saved;
    insert into campaign_assignments (owner_id, campaign_id, creator_code, creator_label, brief_json, created_at)
      select owner, id, code, 'Daniela Rivera', brief_json, created_at + interval '1 hour' from workspace_campaigns where id = saved
      returning id into assignment;
    for version in select * from jsonb_array_elements(item->'versions') loop
      insert into workspace_deliverables (owner_id, campaign_id, assignment_id, title, transcript, duration_sec, disclosure_overlay,
          face_on_camera, audio_clear, ai_review_json, status, brand_feedback, created_at, updated_at)
        select creator_user, saved, assignment, version->>'title', version->>'transcript', (version->>'duration_sec')::int,
          (version->>'disclosure_overlay')::boolean, true, true, version->'review', version->>'status',
          coalesce(version->>'feedback', ''), sent, sent
          from (select now() - (version->>'hours_ago')::int * interval '1 hour' as sent) x;
    end loop;

    -- The same campaign in the marketplace tables.
    insert into campaigns (brand_id, created_by, kind, title, brief, min_level, visibility, status, slots, rate_card_id, offered_amount_cents, created_at)
      values (brand, owner, item->>'kind', item->'brief'->>'campaignTitle', item->'brief'->>'valueProp', item->'brief'->>'recommendedTier',
        case item->>'origin' when 'invitation' then 'invite_only' else 'open' end, 'published', 1, card, (item->>'offered')::int,
        now() - (item->>'days_ago')::int * interval '1 day')
      returning id into campaign;
    insert into candidacies (campaign_id, creator_id, origin, status, initiated_by, proposed_amount_cents, responded_at)
      values (campaign, creator, item->>'origin', item->>'status', case item->>'origin' when 'invitation' then owner else creator_user end,
        (item->>'price')::int, now()) returning id into candidacy;
    continue when item->>'status' <> 'contracted';

    -- Classic: 4 videos charged a week ago. Canvas: 3 months of 30 days, so that a week ended yesterday.
    first_day := today - case item->>'kind' when 'canvas' then 74 else 7 end;
    insert into contracts (candidacy_id, campaign_id, brand_id, creator_id, kind, status, charge_currency, rate_card_id,
        creator_level_at_signing, brand_fee_rate, creator_fee_rate, creator_fee_rate_without_rfc, processing_fee_rate,
        processing_fee_fixed_cents, vat_rate, holdback_rate, starts_on, ends_on, signed_at)
      values (candidacy, campaign, brand, creator, item->>'kind', 'active', 'MXN', card, 'silver', 0.12, 0.06, 0.06, 0.05, 0, 0.16, 0,
        first_day, first_day + case item->>'kind' when 'canvas' then 89 else 10 end, now() - (today - first_day) * interval '1 day')
      returning id into contract;

    if item->>'kind' = 'classic' then
      insert into contract_classic_terms (contract_id, video_count, price_per_video_cents, delivery_days, max_revision_rounds, usage_license_months)
        values (contract, 4, (item->>'price')::int, 10, 2, 12);
      for i in 1..4 loop
        day := (array[-5, 0, 1, 2])[i];
        insert into obligations (obligation_kind) values ('period') returning id into period;
        insert into periods (id, contract_id, period_kind, sequence, starts_on, ends_on, status, agreed_pay_cents,
            validated_pay_cents, validated_at, objection_deadline, settled_at, creator_had_rfc)
          select period, contract, 'video', i, first_day, today + day, case when done then 'settled' else 'funded' end, (item->>'price')::int,
            case when done then (item->>'price')::int end, case when done then now() - interval '5 days' end,
            case when done then now() - interval '3 days' end, case when done then now() - interval '3 days' end, false
            from (select i = 1 as done) x;
        insert into deliverables (contract_id, period_id, sequence, due_at, status, validation)
          values (contract, period, i, now() + day * interval '1 day', (array['approved', 'submitted', 'pending', 'pending'])[i],
            case when i = 1 then 'valid' end) returning id into delivery;
        if i <= 2 then
          insert into deliverable_versions (deliverable_id, round, video_asset_id, submitted_at, decision, decision_comment, decided_by, decided_at)
            values (delivery, 0, 'seed-hook-' || i, now() - (case i when 1 then 6 else 2 end) * interval '1 day',
              case i when 1 then 'approved' else 'changes_requested' end, case i when 2 then item->'versions'->0->>'feedback' end,
              owner, now() - (case i when 1 then 5 else 1 end) * interval '1 day');
        end if;
        if i = 2 then
          insert into deliverable_versions (deliverable_id, round, video_asset_id, submitted_at)
            values (delivery, 1, 'seed-hook-2-v2', now() - interval '3 hours');
        end if;
      end loop;
    else
      insert into contract_canvas_terms (contract_id, months, monthly_base_cents, videos_per_month, cpm_cents, bonus_cap_cents, bonus_validation_days)
        values (contract, 3, (item->>'price')::int, 30, 1000, (item->>'price')::int, 7);
      for i in 0..14 loop
        -- Each month has 4 full weeks and one of 2 days. Days count from the start of the contract.
        from_day := i / 5 * 30 + i % 5 * 7;
        to_day := from_day + case i % 5 when 4 then 1 else 6 end;
        insert into obligations (obligation_kind) values ('period') returning id into period;
        insert into periods (id, contract_id, period_kind, sequence, starts_on, ends_on, status, agreed_pay_cents,
            validated_pay_cents, validated_at, objection_deadline, settled_at, creator_had_rfc)
          select period, contract, 'week', i + 1, first_day + from_day, first_day + to_day, state, pay,
            case when state in ('settled', 'validated') then pay end,
            case when state in ('settled', 'validated') then ended end,
            case when state in ('settled', 'validated') then ended + interval '2 days' end,
            case when state = 'settled' then ended + interval '2 days' end,
            case when state = 'scheduled' then null else false end
            from (select case when to_day < 73 then 'settled' when to_day = 73 then 'validated' when from_day <= 74 then 'funded' else 'scheduled' end as state,
              (item->>'price')::int / 30 * (to_day - from_day + 1) as pay, now() + (to_day - 74) * interval '1 day' as ended) x;
        for k in from_day..to_day loop
          insert into deliverables (contract_id, period_id, sequence, due_at, status, validation)
            values (contract, period, k + 1, now() + (k - 74) * interval '1 day', case when k <= 74 then 'submitted' else 'pending' end,
              case when to_day <= 73 then 'valid' end) returning id into delivery;
          continue when k > 74;
          insert into publications (deliverable_id, social_account_id, platform, url, external_post_id, published_at)
            select delivery, id, platform, url || '/' || (k + 1), 'seed-' || contract || '-' || (k + 1), now() + (k - 74) * interval '1 day'
              from social_accounts where creator_id = creator and platform = (array['tiktok', 'instagram', 'youtube'])[k % 3 + 1]
            returning id into post;
          -- The curve of the Brand Hub sample: it grows, and the last three days are still low.
          views := round((4100 + k * 62 + k * 7919 % 11 * 420) * case when k > 71 then 0.55 else 1 end);
          insert into view_readings (publication_id, read_at, views, likes, comments, shares, source)
            values (post, now(), views, views / 20, views / 200, views / 100, 'public_scrape');
        end loop;
      end loop;
    end if;

    -- What the brand pays for each period that is not scheduled.
    for bill in select p.* from periods p where p.contract_id = contract and p.status <> 'scheduled' loop
      fee := round(bill.agreed_pay_cents * 0.12);
      processing := round((bill.agreed_pay_cents + fee) * 0.05);
      vat := round((bill.agreed_pay_cents + fee + processing) * 0.16);
      insert into breakdowns (period_id, kind, currency, total_cents)
        values (bill.id, 'charge', 'MXN', bill.agreed_pay_cents + fee + processing + vat) returning id into breakdown;
      insert into breakdown_lines (breakdown_id, line_type, rate, base_cents, amount_cents, position) values
        (breakdown, 'base_pay', null, null, bill.agreed_pay_cents, 1), (breakdown, 'brand_fee', 0.12, bill.agreed_pay_cents, fee, 2),
        (breakdown, 'processing_fee', 0.05, bill.agreed_pay_cents + fee, processing, 3),
        (breakdown, 'vat', 0.16, bill.agreed_pay_cents + fee + processing, vat, 4);
    end loop;

    -- One charge for each start date: every video of a classic contract, or one Canvas week.
    for bill in select p.starts_on, sum(b.total_cents) as total from periods p join breakdowns b on b.period_id = p.id
        where p.contract_id = contract group by p.starts_on loop
      insert into money_movements (kind, amount_cents, currency, status, stripe_object_id, idempotency_key, occurred_at)
        values ('charge', bill.total, 'MXN', 'succeeded', 'ch_seed_' || contract || bill.starts_on, 'seed-charge-' || contract || bill.starts_on,
          now() + (bill.starts_on - today) * interval '1 day') returning id into movement;
      insert into movement_allocations (movement_id, obligation_id, amount_cents, category, purpose)
        select movement, p.id, l.amount_cents, case l.line_type when 'base_pay' then 'third_party' when 'brand_fee' then 'platform_revenue'
            when 'processing_fee' then 'processing' else 'tax' end, 'regular'
          from periods p join breakdowns b on b.period_id = p.id join breakdown_lines l on l.breakdown_id = b.id
         where p.contract_id = contract and p.starts_on = bill.starts_on;
    end loop;

    -- What the creator receives. Without an RFC, all the VAT is withheld.
    -- shortcut: no Stripe transfers, only charges and payouts. Add them when a route reads them.
    for bill in select p.* from periods p where p.contract_id = contract and p.validated_pay_cents is not null loop
      vat := round(bill.validated_pay_cents * 0.16); creator_fee := round(bill.validated_pay_cents * 0.06); fee_vat := round(creator_fee * 0.16);
      insert into breakdowns (period_id, kind, currency, total_cents)
        values (bill.id, 'settlement', 'MXN', bill.validated_pay_cents - creator_fee - fee_vat) returning id into breakdown;
      insert into breakdown_lines (breakdown_id, line_type, rate, base_cents, amount_cents, position) values
        (breakdown, 'validated_pay', null, null, bill.validated_pay_cents, 1), (breakdown, 'vat', 0.16, bill.validated_pay_cents, vat, 2),
        (breakdown, 'vat_withheld', 1, vat, -vat, 3), (breakdown, 'creator_fee', 0.06, bill.validated_pay_cents, -creator_fee, 4),
        (breakdown, 'creator_fee_vat', 0.16, creator_fee, -fee_vat, 5);
      continue when bill.status <> 'settled';
      insert into money_movements (kind, amount_cents, currency, status, stripe_account_id, stripe_object_id, idempotency_key, occurred_at)
        values ('payout', bill.validated_pay_cents - creator_fee - fee_vat, 'MXN', 'succeeded', 'acct_seed_daniela', 'po_seed_' || bill.id,
          'seed-payout-' || bill.id, bill.settled_at) returning id into movement;
      insert into movement_allocations (movement_id, obligation_id, amount_cents, category, purpose)
        values (movement, bill.id, bill.validated_pay_cents - creator_fee - fee_vat, 'third_party', 'regular');
    end loop;
  end loop;

  insert into brand_onboarding_answers (brand_id, goal, experience, target_age_ranges, campaign_id)
    select brand, 'creator_posts', 'none', '{18_24,25_34}', id from campaigns where brand_id = brand and title = 'App Walkthrough';
end
$seed$`;

local(["db", "query", sql]);
console.log(`Sample brand and creator are ready. Sign in with ${brandEmail} or ${creatorEmail}; the code arrives in the local Mailpit.`);
