// SQL for one brand and one creator with a row in every business table.
// Each call to the returned block needs its own tag and user IDs.
export function marketSql({ tag, owner, member, creator, admin }) {
  return `do $market$
declare
  tag text := '${tag}'; owner_id text := '${owner}'; member_id text := '${member}';
  creator_user text := '${creator}'; admin_id text := '${admin}';
  creator uuid; brand uuid; role uuid; card uuid; campaign uuid; candidacy uuid; contract uuid;
  subscription uuid; period uuid; charge uuid; bonus uuid; delivery uuid; account uuid; post uuid; objection uuid;
  movement uuid; bill uuid; pay uuid; certificate uuid; month uuid; notice uuid; terms uuid; signed uuid; visit uuid;
begin
  insert into public.users (id, email, display_name)
    select id, id || '@users.example', 'Test' from unnest(array[owner_id, member_id, creator_user, admin_id]) id
    on conflict (id) do nothing;

  insert into public.creators (user_id, username, display_name, status, referral_code)
    values (creator_user, 'ana_' || tag, 'Ana G.', 'active', 'ref-' || tag) returning id into creator;
  insert into public.creator_test_videos (creator_id, position, video_asset_id, reviewed_by, review_note)
    values (creator, 1, 'video', admin_id, 'Internal note');
  insert into public.creator_private_details (creator_id, legal_first_name, legal_last_name, birth_date)
    values (creator, 'Ana', 'García', '1998-05-01');
  insert into public.creator_tax_profiles (creator_id, rfc, legal_name, tax_regime, zip_code, consented_at)
    values (creator, 'rfc-' || tag, 'Ana García', '626', '44100', now());
  insert into public.creator_payout_accounts (creator_id, stripe_account_id, transfers_status, synced_at)
    values (creator, 'acct_' || tag, 'active', now());
  insert into public.creator_onboarding_answers (creator_id, goal) values (creator, 'ugc_deals');
  insert into public.creator_niches (creator_id, niche_id) select creator, id from public.niches where key = 'food';
  insert into public.social_accounts (creator_id, platform, handle, url, verification)
    values (creator, 'tiktok', tag, 'https://tiktok.example/' || tag, 'declared') returning id into account;

  insert into public.brands (name, country, charge_currency, stripe_customer_id, referred_by_creator_id)
    values ('Café Lupita', 'MX', 'MXN', 'cus_' || tag, creator) returning id into brand;
  insert into public.brand_members (brand_id, user_id, role_id)
    select brand, case key when 'owner' then owner_id else member_id end, id
      from public.brand_roles where brand_id is null;
  insert into public.brand_member_invitations (brand_id, email, role_id, invited_by, expires_at)
    select brand, 'invited_' || tag || '@users.example', id, owner_id, now() + interval '7 days'
      from public.brand_roles where brand_id is null and key = 'member';
  insert into public.brand_roles (brand_id, key, name) values (brand, 'reader', 'Lectura') returning id into role;
  insert into public.brand_role_permissions values (role, 'campaigns.manage');
  insert into public.brand_tax_profiles (brand_id, rfc, legal_name, tax_regime, zip_code, cfdi_use)
    values (brand, 'CLU010101AAA', 'Café Lupita', '601', '44100', 'G03');

  insert into public.staff_members (user_id, created_by) values (admin_id, admin_id);
  insert into public.staff_member_roles (staff_user_id, role_id, granted_by)
    select admin_id, id, admin_id from public.staff_roles where key = 'support';
  insert into public.impersonation_sessions (staff_user_id, target_user_id, reason, read_only, expires_at)
    values (admin_id, creator_user, 'Support', true, now() + interval '30 minutes') returning id into visit;
  insert into public.admin_audit_log (actor_user_id, impersonation_session_id, action, target_type, target_id, ip, user_agent, request_id)
    values (admin_id, visit, 'user.viewed', 'user', creator_user, '203.0.113.7', 'test', tag);

  insert into public.rate_cards (version, valid_from, ambassador_discount_cap_cents, referral_bonus_cents,
      canvas_campaign_min_cents, published_by, notes)
    values ((random() * 2000000000)::int, '2026-11-01', 57000, 100000, 570000, admin_id, 'Internal note') returning id into card;
  insert into public.rate_card_level_rates (rate_card_id, level, contract_kind, standard_cents, band_min_cents,
      band_max_cents, brand_fee_rate, creator_fee_rate, creator_fee_rate_without_rfc)
    values (card, 'bronze', 'classic', 60000, 50000, 80000, 0.10, 0.07, 0.07);
  insert into public.rate_card_add_ons (rate_card_id, add_on_key, rate) values (card, 'raw_footage', 0.2);
  with version as (
    insert into public.plan_versions (plan_id, valid_from, max_daily_invitations, report_tier, support_tier)
      select id, '2026-11-01', 10, 'basic', 'email' from public.plans where key = 'growth' returning id
  ), price as (
    insert into public.plan_prices (plan_version_id, currency, term_months, amount_cents, tax_included)
      select id, 'MXN', 1, 149900, true from version
  )
  insert into public.subscriptions (brand_id, plan_version_id, term_months, currency, status, current_term_starts_on, paid_through)
    select brand, id, 1, 'MXN', 'active', '2026-11-01', '2026-12-01' from version returning id into subscription;

  insert into public.campaigns (brand_id, created_by, kind, title, brief, min_level, visibility, status, slots, rate_card_id, offered_amount_cents)
    values (brand, owner_id, 'classic', 'Test', 'Brief', 'bronze', 'open', 'published', 1, card, 60000) returning id into campaign;
  insert into public.brand_onboarding_answers (brand_id, goal, campaign_id) values (brand, 'paid_ads', campaign);
  insert into public.campaign_add_ons values (campaign, 'raw_footage');
  insert into public.candidacies (campaign_id, creator_id, origin, status, initiated_by, proposed_amount_cents)
    values (campaign, creator, 'application', 'contracted', creator_user, 60000) returning id into candidacy;
  insert into public.contracts (candidacy_id, campaign_id, brand_id, creator_id, kind, status, charge_currency, rate_card_id,
      creator_level_at_signing, brand_fee_rate, creator_fee_rate, creator_fee_rate_without_rfc, processing_fee_rate,
      processing_fee_fixed_cents, vat_rate, holdback_rate, starts_on, ends_on)
    values (candidacy, campaign, brand, creator, 'classic', 'active', 'MXN', card, 'bronze', 0.10, 0.07, 0.07, 0.045,
      300, 0.16, 0.10, '2026-11-02', '2026-11-30') returning id into contract;
  insert into public.contract_classic_terms (contract_id, video_count, price_per_video_cents, delivery_days, max_revision_rounds, usage_license_months)
    values (contract, 1, 60000, 7, 2, 3);
  insert into public.contract_canvas_terms (contract_id, months, monthly_base_cents, videos_per_month, cpm_cents, bonus_cap_cents, bonus_validation_days)
    values (contract, 1, 570000, 30, 1000, 570000, 7);
  insert into public.contract_add_ons (contract_id, add_on_key, rate, amount_cents) values (contract, 'raw_footage', 0.2, 12000);
  insert into public.justified_days (contract_id, day, reason) values (contract, '2026-11-05', 'Health');
  insert into public.portfolio_videos (creator_id, brand_name, product_name, format_id, sector_id, language, verification, position, contract_id)
    select creator, 'Café Lupita', 'Café', f.id, s.id, 'es', 'verified', 1, contract
      from public.formats f, public.sectors s where f.key = 'demo' and s.key = 'other';

  insert into public.obligations (obligation_kind) values ('period') returning id into period;
  insert into public.periods (id, contract_id, period_kind, sequence, starts_on, ends_on, agreed_pay_cents)
    values (period, contract, 'video', 1, '2026-11-02', '2026-11-09', 60000);
  insert into public.obligations (obligation_kind) values ('subscription_charge') returning id into charge;
  insert into public.subscription_charges (id, subscription_id, amount_cents, tax_cents, currency, covers_from, covers_to, stripe_invoice_id)
    values (charge, subscription, 149900, 20676, 'MXN', '2026-11-01', '2026-12-01', 'in_' || tag);
  insert into public.obligations (obligation_kind) values ('referral_bonus') returning id into bonus;
  insert into public.referral_bonuses (id, creator_id, brand_id, qualifying_period_id, amount_cents)
    values (bonus, creator, brand, period, 100000);

  insert into public.deliverables (contract_id, period_id, sequence, due_at) values (contract, period, 1, now()) returning id into delivery;
  insert into public.deliverable_versions (deliverable_id, round, video_asset_id) values (delivery, 0, 'video');
  insert into public.publications (deliverable_id, social_account_id, platform, url, external_post_id, published_at)
    values (delivery, account, 'tiktok', 'https://tiktok.example/post', tag, now()) returning id into post;
  insert into public.view_readings (publication_id, read_at, views, likes, comments, shares, source)
    values (post, now(), 10, 1, 0, 0, 'public_scrape');
  insert into public.objections (period_id, raised_by, reason_code, description)
    values (period, owner_id, 'late', 'Late') returning id into objection;
  insert into public.objection_deliverables (objection_id, deliverable_id) values (objection, delivery);

  insert into public.breakdowns (period_id, kind, currency, total_cents) values (period, 'charge', 'MXN', 80353) returning id into bill;
  insert into public.breakdowns (period_id, kind, currency, total_cents) values (period, 'settlement', 'MXN', 59928) returning id into pay;
  insert into public.breakdown_lines (breakdown_id, line_type, amount_cents, position) values
    (bill, 'base_pay', 60000, 1), (bill, 'brand_fee', 6000, 2), (bill, 'processing_fee', 3270, 3), (bill, 'vat', 11083, 4),
    (pay, 'validated_pay', 60000, 1), (pay, 'vat', 9600, 2), (pay, 'vat_withheld', -4800, 3),
    (pay, 'creator_fee', -4200, 4), (pay, 'creator_fee_vat', -672, 5);
  insert into public.money_movements (kind, amount_cents, currency, stripe_object_id, idempotency_key)
    values ('charge', 1000, 'MXN', 'ch_' || tag, 'key_' || tag) returning id into movement;
  insert into public.movement_allocations (movement_id, obligation_id, amount_cents, category, purpose)
    values (movement, period, 100, 'third_party', 'regular');
  insert into public.stripe_webhook_events (stripe_event_id, type, payload) values ('evt_' || tag, 'charge.succeeded', '{}');
  insert into public.tax_documents (kind, obligation_id, brand_id, fiscal_folio, provider, provider_document_id, xml_file_key,
      pdf_file_key, total_cents, currency, issued_at)
    values ('brand_fee_invoice', period, brand, 'invoice-' || tag, 'test', '1', 'xml', 'pdf', 6960, 'MXN', now());
  insert into public.tax_documents (kind, creator_id, fiscal_year, fiscal_month, fiscal_folio, provider, provider_document_id,
      xml_file_key, pdf_file_key, total_cents, currency, issued_at)
    values ('withholding_certificate', creator, 2026, 11, 'certificate-' || tag, 'test', '2', 'xml', 'pdf', 4800, 'MXN', now())
    returning id into certificate;
  insert into public.tax_document_lines (tax_document_id, period_id, service_paid_on, service_type, payment_method, price_ex_vat_cents,
      vat_rate, vat_cents, commission_rate, commission_cents, vat_withheld_rate, vat_withheld_cents, creator_had_rfc, foreign_account)
    values (certificate, period, '2026-11-02', '1', '1', 60000, 0.16, 9600, 0.07, 4200, 0.5, 4800, true, false);
  insert into public.ambassador_videos (creator_id, month, video_asset_id) values (creator, '2026-11-01', 'video');
  insert into public.ambassador_months (creator_id, month, rate_card_id, cap_cents, earned_at)
    values (creator, '2026-11-01', card, 57000, now()) returning id into month;
  insert into public.ambassador_discount_uses (ambassador_month_id, breakdown_id, amount_cents) values (month, pay, 100);

  insert into public.warnings (creator_id, contract_id, step, reason, issued_by, appeal_deadline)
    values (creator, contract, 1, 'Late', admin_id, now()) returning id into notice;
  insert into public.appeals (warning_id, statement) values (notice, 'It was on time');
  insert into public.creator_level_changes (creator_id, to_level, reason, warning_id) values (creator, 'bronze', 'warning', notice);
  with template as (insert into public.legal_templates (key, name) values ('test_' || tag, 'Test') returning id)
  insert into public.legal_template_versions (template_id, version, file_key, sha256, published_at)
    select id, 1, 'terms', 'hash', now() from template returning id into terms;
  insert into public.terms_acceptances (user_id, template_version_id, ip, user_agent) values (creator_user, terms, '203.0.113.7', 'test');
  insert into public.signed_documents (contract_id, template_version_id, provider, provider_document_id, file_key, sha256)
    values (contract, terms, 'internal', tag, 'contract', 'hash') returning id into signed;
  insert into public.document_signers (signed_document_id, user_id, party, method, ip, signed_at)
    values (signed, creator_user, 'creator', 'click', '203.0.113.7', now());
  insert into public.document_evidences (signed_document_id, type, file_key, sha256, issued_at)
    values (signed, 'certificate', 'evidence', 'hash', now());
end $market$;`;
}
