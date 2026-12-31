import assert from "node:assert/strict";
import { randomUUID } from "node:crypto";
import { test } from "node:test";
import { marketSql } from "../fixtures/market.mjs";
import { anon, authAdmin, local, makeClient, ok, register, sql } from "./helpers.mjs";

// Rows each person of one market reads: [brand owner, brand member, creator].
const both = [1, 1, 1], brand = [1, 1, 0], creator = [0, 0, 1];
const visible = {
  users: both, brands: brand, brand_members: [2, 2, 0], brand_member_invitations: [1, 0, 0], brand_tax_profiles: [1, 0, 0], brand_onboarding_answers: brand,
  // Two system roles and their eight permissions, plus the brand's own role.
  brand_roles: [3, 3, 2], brand_role_permissions: [9, 9, 8],
  creators: creator, creator_private_details: creator, creator_tax_profiles: creator, creator_payout_accounts: creator,
  creator_onboarding_answers: creator,
  creator_test_videos: creator, creator_niches: creator, social_accounts: creator, portfolio_videos: creator,
  subscriptions: brand, subscription_charges: brand, referral_bonuses: creator,
  // A creator also reads the open campaign of the other market.
  campaigns: [1, 1, 2], campaign_add_ons: [1, 1, 2], candidacies: both, contracts: both, contract_classic_terms: both,
  contract_canvas_terms: both, contract_add_ons: both, justified_days: creator, periods: both,
  deliverables: both, deliverable_versions: both, publications: both, view_readings: both,
  objections: both, objection_deliverables: both,
  breakdowns: both, current_breakdowns: both, breakdown_lines: [4, 4, 5], tax_documents: both, tax_document_lines: creator,
  ambassador_videos: creator, ambassador_months: creator, ambassador_discount_uses: creator,
  warnings: creator, appeals: creator,
  // Everyone accepts the platform terms, and the creator one more document.
  terms_acceptances: [1, 1, 2],
  signed_documents: both, document_signers: both, document_evidences: both,
};
const catalogs = [
  "brand_permissions", "niches", "sectors", "formats", "plans", "plan_versions", "plan_prices", "rate_cards",
  "rate_card_level_rates", "add_on_types", "rate_card_add_ons", "breakdown_line_types", "legal_templates", "legal_template_versions",
];
const internal = [
  "creator_level_changes", "staff_members", "staff_roles", "staff_permissions", "staff_role_permissions", "staff_member_roles",
  "impersonation_sessions", "admin_audit_log", "admin_sessions", "obligations", "money_movements", "movement_allocations", "stripe_webhook_events",
  "subscription_attempts", "period_charge_attempts",
];
// Covered by rls.test.mjs.
const workspace = ["profiles", "creator_profiles", "campaign_assignments", "workspace_campaigns", "workspace_deliverables"];

const denied = async (request) => assert.equal((await request).error?.code, "42501");

async function market(t) {
  const people = await Promise.all([0, 1, 2, 3].map(() => register()));
  t.after(() => Promise.all(people.map((p) => ok(p.client.auth.signOut()))));
  const [owner, member, creator, admin] = people;
  await sql(marketSql({
    tag: randomUUID().replaceAll("-", ""), owner: owner.id, member: member.id, creator: creator.id, admin: admin.id,
  }));
  return people;
}

test("each table shows a person only the rows of their own brand or creator profile", async (t) => {
  // Two complete markets: whatever leaks from the other one changes the counts.
  const [first, second] = await Promise.all([market(t), market(t)]);
  const relations = await sql(`select relname from pg_class
    where relnamespace = 'public'::regnamespace and relkind in ('r', 'v', 'm', 'p') order by 1`);
  assert.deepEqual([...Object.keys(visible), ...catalogs, ...internal, ...workspace].sort(),
    relations.map((r) => r.relname).sort(), "every table needs an expected reader");

  // Open campaigns are for every creator, so only the ones of these two markets are counted.
  const campaignIds = (await Promise.all([first, second].map(([owner]) => ok(owner.client.from("campaigns").select("id")))))
    .flat().map((row) => row.id);
  const campaignColumn = { campaigns: "id", campaign_add_ons: "campaign_id" };
  const read = (who, table) => {
    const rows = who.from(table).select(table === "creator_payout_accounts" ? "synced_at" : "created_at");
    return campaignColumn[table] ? rows.in(campaignColumn[table], campaignIds) : rows;
  };
  for (const [table, counts] of Object.entries(visible)) {
    await Promise.all([first, second].flatMap((people) => counts.map(async (count, i) => {
      assert.equal((await ok(read(people[i].client, table))).length, count, `${table} for person ${i}`);
    })));
    await denied(read(anon, table));
  }
  await Promise.all(catalogs.map(async (table) => {
    assert.ok((await ok(read(first[2].client, table).limit(1))).length, table);
    await denied(read(anon, table));
  }));
  await Promise.all(internal.flatMap((table) => [...first.map((p) => p.client), anon].map((who) => denied(read(who, table)))));

  const [owner, member, creator] = first.map((p) => p.client);
  await t.test("the brand reads the charge and the creator reads the settlement", async () => {
    for (const [who, kind] of [[owner, "charge"], [member, "charge"], [creator, "settlement"]]) {
      assert.deepEqual(await ok(who.from("current_breakdowns").select("kind")), [{ kind }]);
    }
    for (const who of [owner, member]) {
      assert.deepEqual(await ok(who.from("contracts").select("charge_failed_at")), [{ charge_failed_at: null }]);
    }
    assert.deepEqual(await ok(owner.from("tax_documents").select("kind")), [{ kind: "brand_fee_invoice" }]);
    assert.deepEqual(await ok(creator.from("tax_documents").select("kind")), [{ kind: "withholding_certificate" }]);
  });

  await t.test("internal columns stay on the server", async () => {
    for (const [who, table, column] of [
      [owner, "brands", "stripe_customer_id"], [owner, "rate_cards", "notes"], [owner, "document_signers", "ip"], [owner, "document_signers", "user_agent"],
      [owner, "objections", "resolved_by"], [owner, "brand_member_invitations", "responded_by"], [creator, "creator_payout_accounts", "disabled_reason"],
      [creator, "creator_test_videos", "review_note"], [creator, "warnings", "issued_by"],
    ]) await denied(who.from(table).select(column));
  });

  await t.test("the browser writes nothing", async () => {
    const grants = await sql(`select distinct table_name, privilege_type, column_name from information_schema.column_privileges
      where table_schema = 'public' and grantee in ('anon', 'authenticated', 'PUBLIC') and privilege_type <> 'SELECT'
        and table_name not in (${workspace.map((name) => `'${name}'`)}) order by column_name`);
    assert.deepEqual(grants, []);
    const deletes = await sql(`select table_name from information_schema.table_privileges
      where table_schema = 'public' and grantee in ('anon', 'authenticated', 'PUBLIC') and privilege_type in ('DELETE', 'TRUNCATE')
        and table_name not in (${workspace.map((name) => `'${name}'`)})`);
    assert.deepEqual(deletes, []);

    const [{ id }] = await ok(owner.from("brands").select("id"));
    const rename = (who, name) => who.from("brands").update({ name }).eq("id", id).select("name");
    for (const who of [owner, member, creator, second[0].client, anon]) await denied(rename(who, "Taken"));
    await denied(owner.from("brands").update({ status: "active" }).eq("id", id));
    await denied(owner.from("brands").insert({ name: "New", country: "MX", charge_currency: "MXN" }));
    const answers = { brand_id: id, goal: "not_sure" };
    await denied(owner.from("brand_onboarding_answers").insert(answers));
    await denied(owner.from("brand_onboarding_answers").update(answers).eq("brand_id", id));
    await denied(member.from("brand_members").update({ user_id: first[1].id }).eq("brand_id", id));
    await denied(owner.from("brand_member_invitations").insert({
      brand_id: id, email: "guest@example.com", role_id: randomUUID(), invited_by: first[0].id,
      expires_at: new Date(Date.now() + 86400000).toISOString(),
    }));
    await denied(creator.from("creators").update({ level: "gold" }).eq("user_id", first[2].id));
    await denied(creator.from("creators").update({ status: "active" }).eq("user_id", first[2].id));
    await denied(creator.from("creator_private_details").update({ identity_verified_at: "2026-01-01" }).neq("legal_first_name", ""));
    await denied(creator.from("creator_test_videos").update({ video_asset_id: "other" }).eq("position", 1));
  });
});

test("deleting an account keeps its user row and frees its email", async () => {
  const { id, email } = await register({ terms: false });
  const add = (user) => sql(`insert into users (id, email, display_name) values ('${user}', '${email}', 'Ana')`);
  await add(id);
  local("backend", "user", "delete", "--email", email, "--yes");
  assert.deepEqual(await sql(`select id from auth."user" where id = '${id}'`), []);
  assert.deepEqual(await sql(`select status from users where id = '${id}'`), [{ status: "active" }]);
  await assert.rejects(add(randomUUID()), /users_email_key/);
  await sql(`update users set status = 'deleted' where id = '${id}'`);
  await add(randomUUID());
});

test("there is no way in with a password", async () => {
  const { auth } = makeClient();
  const login = { email: `test-${randomUUID()}@example.com`, password: randomUUID() };
  assert.equal((await auth.signUp.email({ ...login, name: "Test" })).error?.code, "EMAIL_PASSWORD_SIGN_UP_DISABLED");
  assert.equal((await auth.signIn.email(login)).error?.code, "EMAIL_PASSWORD_DISABLED");
  const { data } = await auth.getMethods();
  assert.equal(data.emailAndPassword.enabled, false);
  assert.equal(data.emailOtp, true);
});

test("a session lasts 30 days", async () => {
  const { client, id } = await register();
  const { session } = await ok(client.auth.getSession());
  assert.equal(session.user.id, id);
  const { sessions } = await ok(authAdmin.listUserSessions({ userId: id }));
  assert.equal(new Date(sessions[0].expiresAt) - new Date(sessions[0].createdAt) > 29.9 * 86400000, true);
});

test("every table a person reads also holds back blocked accounts", async () => {
  // What a blocked account still needs to read and accept the terms.
  const open = ["legal_template_versions", "legal_templates", "terms_acceptances", "users"];
  const missing = await sql(`select distinct tablename from pg_policies p where schemaname = 'public'
    and not exists (select 1 from pg_policies b where b.schemaname = 'public' and b.tablename = p.tablename
      and b.permissive = 'RESTRICTIVE' and b.policyname like 'can_use_app%') order by 1`);
  assert.deepEqual(missing.map((r) => r.tablename), open);
});

test("only the server runs its functions", async () => {
  const { client, id } = await register();
  for (const [name, args] of [
    ["open_session", { account_id: id }], ["use_admin_session", { account_id: id, auth_session_id: "x" }],
    ["accept_terms", { account_id: id, version_id: "x", client_ip: "203.0.113.7", client_agent: "" }], ["current_terms", {}], ["current_plans", {}], ["current_rate_card", {}],
    ["build_first_campaign", {
      built_brand_id: randomUUID(), account_id: id, new_kind: "classic", new_slots: 1, new_min_level: "bronze", new_add_on_keys: [],
      used_rate_card_id: randomUUID(), new_offered_amount_cents: 1, new_title: "A", new_brief: "B",
    }],
    ["create_campaign", { new_campaign: {}, new_add_on_keys: [] }],
    ["update_draft_campaign", { edited_id: randomUUID(), changes: {}, new_add_on_keys: null }],
    ["publish_campaign", { published_id: randomUUID(), seen_updated_at: "2026-01-01", used_rate_card_id: randomUUID() }],
    ["close_campaign", { closed_id: randomUUID() }],
    ["archive_campaign", { archived_id: randomUUID() }],
    ["apply_to_campaign", { applicant_id: randomUUID(), applied_id: randomUUID(), amount: 1 }],
    ["contract_draft", { drafted_id: randomUUID() }],
    ["accept_candidacy", {
      accepted_id: randomUUID(), seen_draft: {}, new_contract_id: randomUUID(), document_id: randomUUID(), document_key: "", document_sha256: "",
    }],
    ["sign_contract", {
      signed_id: randomUUID(), signer_id: id, signer_party: "creator", signer_method: "click", client_ip: "203.0.113.7", client_agent: "",
    }],
    ["submit_deliverable_version", { submitted_id: randomUUID(), video_key: "onset/video" }],
    ["record_deliverable_publication", {
      recorded_id: randomUUID(), owner_id: randomUUID(), account_id: randomUUID(), post_platform: "tiktok",
      post_url: "https://www.tiktok.com/@a/video/1", post_external_id: "1", posted_at: "2026-01-01T00:00:00Z",
    }],
    ["decide_deliverable_version", {
      decided_id: randomUUID(), decider_id: id, version_decision: "approved", version_comment: null,
    }],
    ["raise_objection", {
      objected_id: randomUUID(), raiser_id: id, objection_reason: "late", objection_description: "", delivery_ids: [],
    }],
    ["resolve_objection", {
      resolved_id: randomUUID(), admin_id: id, decisions: [], note: "", client_ip: "203.0.113.7", client_agent: "", call_id: "x",
    }],
    ["charge_breakdown_lines", { billed_id: randomUUID(), mxn_per_usd: null }],
    ["settlement_breakdown_lines", { settled_id: randomUUID(), pay_cents: 0 }],
    ["issue_settlement", { settled_id: randomUUID() }],
    ["validate_period", { validated_id: randomUUID() }],
    ["validate_ended_weeks", {}],
    ["validated_pay_for", { checked_period_id: randomUUID() }],
    ["create_brand", { account_id: id, brand_name: "A", brand_country: "MX", brand_currency: "MXN", used_referral_code: null }],
    ["create_creator", {
      account_id: id, new_username: "ana_test", new_display_name: "Ana", new_country: null, new_state: null,
      new_languages: [], new_tagline: null, new_bio: null, new_referral_code: "AAAAAAAAAA",
    }],
    ["list_brand_members", { target_brand_id: randomUUID() }],
    ["list_brand_member_invitations", { target_brand_id: randomUUID() }],
    ["create_brand_member_invitation", {
      target_brand_id: randomUUID(), actor_user_id: id, target_email: "ana@example.com", target_role_key: "member",
    }],
    ["cancel_brand_member_invitation", {
      target_brand_id: randomUUID(), actor_user_id: id, target_invitation_id: randomUUID(),
    }],
    ["list_my_member_invitations", { account_id: id }],
    ["accept_brand_member_invitation", { account_id: id, target_invitation_id: randomUUID() }],
    ["decline_brand_member_invitation", { account_id: id, target_invitation_id: randomUUID() }],
    ["set_brand_onboarding_answers", {
      changed_brand_id: randomUUID(), new_goal: null, new_experience: null, new_target_age_ranges: null, new_target_description: null,
    }],
    ["listed_creators", { searched: "" }],
    ["set_creator_niches", { profile_id: randomUUID(), chosen: [] }],
    ["set_creator_social_accounts", { profile_id: randomUUID(), accounts: [] }],
    ["set_creator_private_details", { profile_id: randomUUID(), first_name: "", last_name: "", born_on: "2000-01-01", new_phone: null, new_city: null }],
    ["set_creator_tax_profile", {
      profile_id: randomUUID(), new_rfc: "", new_curp: null, new_legal_name: "", new_tax_regime: "", new_zip_code: "",
    }],
    ["save_creator_test_video", { profile_id: randomUUID(), video_position: 1, video_key: "onset/video" }],
    ["submit_creator_for_review", { profile_id: randomUUID() }],
    ["review_creator", {
      reviewed_id: randomUUID(), admin_id: id, approved: true, note: null, client_ip: "203.0.113.7", client_agent: "", call_id: "x",
    }],
    ["create_portfolio_video", { profile_id: randomUUID(), new_video: {} }],
    ["open_subscription_attempt", { subscribing_id: randomUUID(), chosen_plan_id: randomUUID(), chosen_months: 1, skip_trial: true }],
    ["save_subscription", {
      stripe_id: "", seen_attempt_id: randomUUID(), read_at: "2026-01-01", stripe_status: "active", ending: false, paid_from: null, paid_to: null,
    }],
    ["record_subscription_charge", {
      charged_id: randomUUID(), invoice_id: "", total: 1, paid_currency: "MXN", covers_start: "2026-01-01", covers_end: "2026-01-02", movement: null,
    }],
    ["pause_subscription", { paused_brand_id: randomUUID() }], ["mark_overdue_subscriptions", {}],
    ["due_period_charges", {}],
    ["open_period_charge", { charged_id: randomUUID(), attempt_origin: "automatic", quoted_rate: null, quote_id: null }],
    ["confirm_period_charge", { confirmed_id: randomUUID(), movement: null }],
    ["fail_period_charge", { failed_id: randomUUID(), seen_failure_code: "card_declined" }],
    ["pause_unpaid_contracts", {}],
    ["due_period_transfers", {}],
    ["record_period_transfer", { transferred_id: randomUUID(), movement: null }],
    ["update_portfolio_video", { profile_id: randomUUID(), video_id: randomUUID(), changes: {} }],
  ]) for (const who of [client, anon]) assert.equal((await who.rpc(name, args)).error?.code, "42501", name);
});
