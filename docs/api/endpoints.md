# API endpoints

A map of the API routes. Every business route hangs from `/api/v1`. The only endpoint outside is `GET /health`: it checks the machine, not the API.

The routes marked with ✅ exist. The rest are **pending**, and their row is the contract they have to meet. When you implement one, mark it and add it to [openapi.yaml](openapi.yaml), which describes in detail the ones that exist. A test compares both files with the routes of the app.

`/api/ai/...`, `/api/handles/...` and `/api/storage/...` are outside this map. They serve the current brief, onboarding, submission and video screens.

## Where it comes from

The routes come from the journeys in [user-flows.md](../db/user-flows.md): each step that someone takes maps to one or more endpoints, and the last column of each table names the document that defines the data. The terms are the ones in [GLOSSARY.md](../../GLOSSARY.md).

The endpoints marked with † do not appear in a step of a journey. A state in the schema or a rule in a document requires them. If one is not needed, remove it from here and do not implement it.

## Conventions

| Topic | Rule |
| --- | --- |
| Version | All business routes hang from `/api/v1`. `GET /health` stays outside. |
| Who calls | No route states the type of user: it comes from the session. `/api/v1/me/...` is what belongs to the calling User. `/api/v1/brands/{brandId}/...` requires being a Member of that Brand; otherwise, `404` with `brand_not_found`. A permission in the row, such as `brand.manage`, comes from their Role; without it, `403` with `permission_required`. `/api/v1/admin/...` requires the staff permission in the row. |
| Names | Plural nouns with the glossary identifier: `creators`, `campaigns`, `candidacies`, `contracts`. Whatever changes a state is a sub-resource with `POST` (`/publish`, `/accept`, `/resolve`), so no client writes `status` by hand. |
| Money | No endpoint writes Periods, Breakdowns, Movements or Allocations: the platform creates them when it charges, validates and releases. The API only reads them. |
| Response | `201` when creating, `200` when reading or changing, `204` when there is no body to return. |
| Errors | `{"error": {"code", "message"}}`. The client decides with `code`, which does not change; `message` is for display. Without a current Session, `401` with `unauthenticated`. If the current terms are not accepted, `403` with `terms_pending`, except in `GET /api/v1/me` and `POST /api/v1/me/terms-acceptances`. In `/api/v1/admin/...`, `403` with `not_admin` if the caller is not an Admin. In sensitive actions, `403` with `identification_required` if the caller did not identify in the last 10 minutes: the client asks them to sign in again and retries. Which ones they are: [identity.md](../db/identity.md#staff_members). |
| Validation | A field that breaks its rules answers `400` with `invalid_` plus its name. A body that is not JSON, has a wrong type or exceeds 64 KiB answers `400` with `invalid_body`. |
| Session | The Amplify Auth access token, in the `Authorization: Bearer <token>` header ([ADR 0001](../adr/0001-api-en-nextjs-y-acceso-con-amplify-auth.md)). |

## System

| Method | Route | Who | Request | Response | Comes from |
| --- | --- | --- | --- | --- | --- |
| `GET` ✅ | `/health` | Everyone | | `200` with `{"status": "ok", "database": "up"}`, or `503` with `unavailable` and `down` if the database does not respond | |

## Access and terms

Covers the "Signs in" step of the three journeys. Signing in, identifying again and signing out are not routes of this API: the client does them with Amplify Auth, with Google, Apple or an email code. The rules are in [identity.md](../db/identity.md#access-and-sessions).

| Method | Route | Who | Request | Response | Comes from |
| --- | --- | --- | --- | --- | --- |
| `GET` ✅ | `/api/v1/me` | User | | `id`, `email`, `display_name`, `is_creator`, `is_admin` and `brands` (`id`, `name`, `role`) | [identity.md](../db/identity.md), `users` |
| `GET` ✅ | `/api/v1/terms` | Everyone | | The current version of the terms: `template_version_id`, `version`, `published_at` and `content`, the text in Markdown. `404` `terms_not_published` if none is published | [compliance.md](../db/compliance.md), `legal_template_versions` |
| `POST` ✅ | `/api/v1/me/terms-acceptances` | User | `template_version_id` | `201`. `template_version_id` and `accepted_at`. Stores the IP and the user agent of the request. `409` `terms_outdated` if it is not the current version; `404` `terms_not_published` if there is none | [compliance.md](../db/compliance.md), `terms_acceptances` |

## Creator: profile

Steps 2, 3 and 4 of their journey. The `/api/v1/me/...` routes that say "Creator" here require the User to have a Creator profile, in any state; otherwise, `403` with `not_creator`.

| Method | Route | Who | Request | Response | Comes from |
| --- | --- | --- | --- | --- | --- |
| `POST` ✅ | `/api/v1/me/creator` | User | `username` and `display_name`; optional, `country`, `state`, `languages`, `tagline` and `bio`. `accent_color` waits until the palette is defined | `201`. The Creator, with `status = onboarding`. `400` `invalid_` plus the field (`invalid_username`, `invalid_state`...) if one breaks its rules; `409` `username_taken` if another Creator has that username; `409` `already_creator` if the User is already a Creator; `409` `already_brand_member` if they are a Member of a Brand | [identity.md](../db/identity.md), `creators` |
| `GET` ✅ | `/api/v1/me/creator` | Creator | | Their profile: `id` and the fields of `POST`, plus `niches` (`id`, `key` and `name` of the ones still active), `social_accounts` (as in `PUT /api/v1/me/social-accounts`), `status`, `level`, `referral_code`, `has_rfc`, `academy_certified_at` | [identity.md](../db/identity.md), `creators` |
| `PATCH` ✅ | `/api/v1/me/creator` | Creator | Any of the fields of `POST /api/v1/me/creator`. One that does not arrive, or arrives null, does not change; `state`, `tagline` and `bio` are erased with `""`, and `languages` with `[]` | The Creator. `400` `invalid_` plus the field and `409` `username_taken`, as when creating | [identity.md](../db/identity.md), `creators` |
| `GET` ✅ | `/api/v1/usernames/{username}` | User | | `username`, `available` and `suggestions`, up to 3 free ones if it is taken. The caller's own counts as available. It reserves nothing: `POST` and `PATCH /api/v1/me/creator` decide. `400` `invalid_username` | [identity.md](../db/identity.md), `creators` |
| `GET` ✅ | `/api/v1/me/creator/onboarding` | Creator | | Their onboarding answers: `goal`, `plan` and `plan_months`, null while they are missing | [identity.md](../db/identity.md#creator_onboarding_answers), `creator_onboarding_answers` |
| `PATCH` ✅ | `/api/v1/me/creator/onboarding` | Creator | Any of `goal`, `plan` and `plan_months`. One that does not arrive, or arrives null, does not change. `plan` is an interest: it creates no Subscription | All the answers. `400` `invalid_` plus the field | [identity.md](../db/identity.md#creator_onboarding_answers), `creator_onboarding_answers` |
| `GET` ✅ | `/api/v1/me/creator/private-details` | Creator | | Their private details: the same fields that `PUT` saves. They never appear in the public profile. `404` `private_details_not_found` if they have not given them yet | [identity.md](../db/identity.md), `creator_private_details` |
| `PUT` ✅ | `/api/v1/me/creator/private-details` | Creator | `legal_first_name`, `legal_last_name` and `birth_date` (`YYYY-MM-DD`); optional, `phone` and `city`. Replaces them all: an optional field that does not arrive is erased | `200`. The private details. On an error nothing changes: `400` `invalid_` plus the field if one breaks its rules; `400` `underage` if they are not 18 yet | [identity.md](../db/identity.md), `creator_private_details` |
| `PUT` ✅ | `/api/v1/me/creator/niches` | Creator | `niche_ids` (the full list; `[]` removes them all) | `204`. `400` `invalid_niche_ids` if the list is missing or a niche does not exist or is inactive; nothing changes | [identity.md](../db/identity.md), `creator_niches` |
| `PUT` ✅ | `/api/v1/me/social-accounts` | Creator | `social_accounts` (the full list; `[]` removes them all), each with `platform`, `handle` and `url` | `200`. `{"social_accounts": [{"id", "platform", "handle", "url", "verification"}]}`, by `platform` and then `handle`. On an error nothing changes: `400` `invalid_social_accounts` if the list is missing or repeats an account; `400` `invalid_platform`, `invalid_handle` or `invalid_url` if an account breaks its rules; `409` `social_account_in_use` if it removes an account with Publications | [identity.md](../db/identity.md), `social_accounts` |
| `GET` ✅ | `/api/v1/me/portfolio-videos` | Creator | | `{"portfolio_videos": [...]}`: their portfolio videos, by `position` and then the oldest first. Each one has `id`, `brand_name`, `product_name`, `format_id`, `sector_id`, `language`, `video_asset_id`, `source_url`, `verification`, `is_featured`, `position`, `contract_id`, `created_at` and `updated_at` | [identity.md](../db/identity.md), `portfolio_videos` |
| `POST` ✅ | `/api/v1/me/portfolio-videos` | Creator | `brand_name`, `product_name`, `format_id`, `sector_id`, `language` and at least one of `video_asset_id` or `source_url`. A `video_asset_id` must be an existing file of the Creator uploaded with purpose `portfolio_video` | `201`. The video, with `verification = declared`, `is_featured = false` and the next `position`. Up to 24 in total, also with two calls at once. On an error nothing changes: `400` `invalid_` plus the field (`invalid_video_asset_id` if the key is not of the Creator, its file does not exist or there is no file or link; `invalid_format_id` or `invalid_sector_id` if it does not exist or is inactive); `409` `portfolio_video_limit_reached` | [identity.md](../db/identity.md), `portfolio_videos` |
| `PATCH` ✅ | `/api/v1/me/portfolio-videos/{id}` | Creator | Any of the fields of `POST`, plus `is_featured` and `position` (1 to 1000). One that does not arrive, or arrives null, does not change; `video_asset_id` and `source_url` are erased with `""`, and one of the two must remain. A `video_asset_id` must be an existing file of the Creator uploaded with purpose `portfolio_video`. `verification` and `contract_id` do not change | The video. `400` `invalid_` plus the field; `404` `portfolio_video_not_found` if it does not exist, is not a UUID or belongs to another Creator | [identity.md](../db/identity.md), `portfolio_videos` |
| `DELETE` ✅ | `/api/v1/me/portfolio-videos/{id}` | Creator | | `204`. `404` `portfolio_video_not_found` if it does not exist, is not a UUID or belongs to another Creator | [identity.md](../db/identity.md), `portfolio_videos` |
| `PUT` | `/api/v1/me/test-videos/{position}` | Creator | `video_asset_id`. `position` is `1` or `2` | The test video | [identity.md](../db/identity.md), `creator_test_videos` |
| `GET` ✅ | `/api/v1/niches`, `/api/v1/sectors`, `/api/v1/formats` | Everyone | | The active catalogs, to build a profile and a Campaign: `{"niches": [{"id", "key", "name"}]}`, or `sectors` or `formats`. They come complete, without pages | [identity.md](../db/identity.md), Portfolio |
| `PUT` ✅ | `/api/v1/me/tax-profile` | Creator | `rfc`, `legal_name`, `tax_regime`, `zip_code` and `consent` set to `true`; optional, `curp`. All of them go every time: if `curp` does not arrive, it is erased | `200`. The Tax data, as in `GET`. Sets `creators.has_rfc`. `400` `invalid_` plus the field (`invalid_rfc`, `invalid_consent`...) if one breaks its rules; `409` `rfc_taken` if another Creator already uses that RFC | [identity.md](../db/identity.md), `creator_tax_profiles` |
| `GET` ✅ | `/api/v1/me/tax-profile` | Creator | | Their Tax data: `rfc`, `curp`, `legal_name`, `tax_regime`, `zip_code` and `consented_at`. `404` `tax_profile_not_found` if they have not given it | [identity.md](../db/identity.md), `creator_tax_profiles` |
| `POST` ✅ | `/api/v1/me/payout-account` | Creator | | `201`. Opens their connected Stripe account, unless they have one, and returns `url`, the link to complete its setup, and `expires_at`. The link works once: call again for another. Stripe sends them back to `/app/creator/earnings` with `payout_account` set to `return`, or to `refresh` if the link no longer works. `409` `country_not_supported` if their `country` is not Mexico | [identity.md](../db/identity.md), `creator_payout_accounts` |
| `GET` ✅ | `/api/v1/me/payout-account` | Creator | | The state of the account: `details_submitted`, `transfers_status`, `payouts_enabled`, what Stripe asks for (`requirements_currently_due`, `requirements_past_due`, `requirements_deadline`) and `synced_at`. `404` `payout_account_not_found` if they have not opened it | [identity.md](../db/identity.md), `creator_payout_accounts` |
| `POST` ✅ | `/api/v1/me/payout-account/sync` | Creator | | `200`. The state of the account, as in `GET`, after asking Stripe. Called on the way back from the setup | [identity.md](../db/identity.md), `creator_payout_accounts` |
| `POST` | `/api/v1/me/creator/submit-for-review` | Creator | | The Creator with `status = in_review`. Requires a complete profile, a validated identity and video `1` or the academy certificate | [user-flows.md](../db/user-flows.md#creator), step 4; [identity.md](../db/identity.md), `creators.status` |

Verification, which belongs to the Admin, is under [Admin](#admin).

## Campaigns and Candidacies

Steps 5 and 6 of the Creator and 5 and 6 of the Brand. What gets charged is each Creator's Price, not the Campaign's Offered rate ([contracts.md](../db/contracts.md#candidacies)).

| Method | Route | Who | Request | Response | Comes from |
| --- | --- | --- | --- | --- | --- |
| `GET` ✅ | `/api/v1/campaigns` | Creator | | `{"campaigns": [...]}`: the open Campaigns whose minimum Level they meet, the last published first. Each one as in `GET /api/v1/campaigns/{campaignId}`. Until Verification exists, every Creator who is not suspended or banned looks for work; those two get an empty list | [user-flows.md](../db/user-flows.md#creator), step 5; [contracts.md](../db/contracts.md), `campaigns` |
| `GET` ✅ | `/api/v1/brands/{brandId}/campaigns` | Brand | | `{"campaigns": [...]}`: its Campaigns, drafts included, the newest first. Each one as in `GET /api/v1/campaigns/{campaignId}` | [contracts.md](../db/contracts.md), `campaigns` |
| `GET` ✅ | `/api/v1/campaigns/{campaignId}` | Creator, Brand | | The Campaign: `id`, `brand_id`, the fields of `POST`, `status`, `rate_card_id`, `created_at` and `updated_at`. A Creator reads it if it is open and they meet its minimum Level, or if they have a Candidacy in it, and never while it is a draft. `404` `campaign_not_found` if it does not exist or the caller cannot read it | [contracts.md](../db/contracts.md), `campaigns`, `campaign_add_ons` |
| `GET` ✅ | `/api/v1/rate-cards/current` | User | | The current Rate card: `id`, `version`, `valid_from`, `canvas_campaign_min_cents`, `level_rates` and `add_ons` (`key`, `rate`). Prefills the Offered rate and its limits in the Campaign form. `404` `rate_card_not_published` if there is none | [catalog.md](../db/catalog.md), `rate_cards` |
| `POST` ✅ | `/api/v1/brands/{brandId}/campaigns` | Brand (`campaigns.manage`) | `kind`, `title`, `brief`, `min_level` and `slots` (1 to 100); optional, `requirements` (`niche_ids`, `languages`, `states`, `devices`), `visibility` (`open`), `half_time`, `offered_amount_cents` (the standard price), `brand_bonus_cents` and `add_on_keys` | `201`. The Campaign, with `status = draft`. `400` `invalid_` plus the field: `invalid_offered_amount_cents` outside its [limits](../db/contracts.md#campaigns), `invalid_half_time` if the Level has none, `invalid_add_on_keys` without a price in the current Rate card. `404` `rate_card_not_published` | [user-flows.md](../db/user-flows.md#brand), step 5; [contracts.md](../db/contracts.md), `campaigns` |
| `PATCH` ✅ | `/api/v1/campaigns/{campaignId}` | Brand (`campaigns.manage`) | Any of the fields of `POST`. One that does not arrive, or arrives null, does not change; `requirements` and `add_on_keys` are replaced whole. A new `kind`, `min_level` or `half_time` without `offered_amount_cents` goes back to the standard price | The Campaign. `400` and `404` as in `POST`; `404` `campaign_not_found`; `409` `campaign_not_draft` if it was already published | [contracts.md](../db/contracts.md), `campaigns` |
| `POST` ✅ | `/api/v1/campaigns/{campaignId}/publish` | Brand (`campaigns.manage`) | | The Campaign, with `status = published` and the current Rate card. `400` `invalid_offered_amount_cents`, `invalid_half_time` or `invalid_add_on_keys` if the draft no longer fits that card; `404` `campaign_not_found` or `rate_card_not_published`; `409` `campaign_not_draft`, `canvas_minimum_not_met`, `brand_not_active`, `subscription_not_current`, `open_campaign_limit_reached`, or `campaign_changed` if it was edited meanwhile | [contracts.md](../db/contracts.md#status-of-a-campaign); [catalog.md](../db/catalog.md), `rate_cards` |
| `POST` ✅ | `/api/v1/campaigns/{campaignId}/close` † | Brand (`campaigns.manage`) | | The Campaign, with `status = closed`. Its Candidacies do not change. `404` `campaign_not_found`; `409` `campaign_not_published` | [contracts.md](../db/contracts.md#status-of-a-campaign) |
| `POST` ✅ | `/api/v1/campaigns/{campaignId}/archive` † | Brand (`campaigns.manage`) | | The Campaign, with `status = archived`. Its `invited` and `pending` Candidacies become `expired`. `404` `campaign_not_found`; `409` `campaign_not_archivable` if it is published or already archived | [contracts.md](../db/contracts.md#status-of-a-campaign) |
| `POST` ✅ | `/api/v1/campaigns/{campaignId}/candidacies` | Creator | `proposed_amount_cents`, inside the band of their Level in the Campaign's Rate card. In a half-time Campaign, exactly the `half_time_cents` of its minimum Level | `201`. The Application: `id`, `campaign_id`, `creator_id`, `origin = application`, `status = pending`, `proposed_amount_cents`, `responded_at`, `created_at`, `updated_at` and `campaign`, as in `GET /api/v1/campaigns/{campaignId}`. `400` `invalid_proposed_amount_cents`, with the band in the message; `404` `campaign_not_found` if the Creator cannot read it; `409` `candidacy_exists` if they already applied or were invited, `campaign_not_open` if it closed meanwhile; `403` `level_not_met` or `creator_suspended` if the Creator changed meanwhile | [user-flows.md](../db/user-flows.md#creator), step 6; [contracts.md](../db/contracts.md), `candidacies` |
| `GET` ✅ | `/api/v1/brands/{brandId}/creators` | Brand (`campaigns.manage`) | Optional, in the query: `search`, in the name and the username, and `campaign_id`, a saved brief of the caller | `{"creators": [{"id", "username", "display_name", "level", "niches", "assigned"}]}`, by username and 50 at most. Only the ones with a complete profile who are not suspended or banned; until Verification exists, they may be unverified. `assigned` says whether they already have that brief. `400` `invalid_search` or `invalid_campaign_id` | [identity.md](../db/identity.md), `creators`, `creator_niches` |
| `POST` ✅ | `/api/v1/brands/{brandId}/assignments` | Brand (`campaigns.manage`) | `campaign_id`, a saved brief of the caller, and `creator_id` | `201`. The `id` of the assignment. Belongs to the workspace, not to Candidacies: the Creator does not answer it, and Invitations will replace it. `404` `campaign_not_found` or `creator_not_found`; `409` `already_assigned` | [README](../db/README.md), `campaign_assignments` |
| `POST` ✅ | `/api/v1/campaigns/{campaignId}/invitations` | Brand (`campaigns.manage`) | `creator_id`, one from `GET /api/v1/brands/{brandId}/creators` | `201`. The Invitation, with `status = invited`: `id`, `campaign_id`, `creator_id`, `origin`, `status`, `proposed_amount_cents`, `responded_at`, `created_at` and `updated_at`. Counts towards the Plan's daily limit. `400` `invalid_creator_id`; `404` `campaign_not_found` or `creator_not_found`; `409` `campaign_not_published`, `brand_not_active`, `subscription_not_current`, `creator_below_min_level`, `candidacy_exists` or `daily_invitation_limit_reached` | [user-flows.md](../db/user-flows.md#brand), step 6; [contracts.md](../db/contracts.md), `candidacies` |
| `GET` ✅ | `/api/v1/campaigns/{campaignId}/candidacies` | Brand | | `{"candidacies": [...]}`: the Candidacies of the Campaign with each Creator's Price, the newest first. Each one as in the Invitation, plus `creator` (`id`, `username`, `display_name`, `level`). `404` `campaign_not_found`, also for a Creator of the Campaign | [contracts.md](../db/contracts.md), `candidacies` |
| `GET` ✅ | `/api/v1/me/candidacies` | Creator | | `{"candidacies": [...]}`: their Candidacies, including the Invitations waiting for them, the newest first. Each one as in `POST /api/v1/campaigns/{campaignId}/candidacies`; an Invitation without an answer has a null `proposed_amount_cents` | [contracts.md](../db/contracts.md), `candidacies` |
| `POST` ✅ | `/api/v1/candidacies/{candidacyId}/respond` | Creator | `proposed_amount_cents`, inside the band of their Level | The Invitation, with `status = pending`. The Creator answers with their Price. `400` `invalid_proposed_amount_cents`; `404` `candidacy_not_found`; `409` `candidacy_not_waiting`, `not_your_turn`, or `candidacy_changed` if it was answered meanwhile | [contracts.md](../db/contracts.md), `candidacies` |
| `POST` ✅ | `/api/v1/candidacies/{candidacyId}/decline` | Creator, Brand (`campaigns.manage`) | | `204`. Whoever has the turn declines: the Creator the Invitation, the Brand the Price. `403` `permission_required`; `404` `candidacy_not_found`; `409` `candidacy_not_waiting`, `not_your_turn` or `candidacy_changed` | [contracts.md](../db/contracts.md), `candidacies` |
| `POST` ✅ | `/api/v1/candidacies/{candidacyId}/withdraw` † | Creator, Brand (`campaigns.manage`) | | `204`. Whoever started it withdraws it while it waits: the Brand its Invitation, the Creator their Application. `403` `not_initiator` or `permission_required`; `404` `candidacy_not_found`; `409` `candidacy_not_waiting` or `candidacy_changed` | [contracts.md](../db/contracts.md), `candidacies` |
| `POST` ✅ | `/api/v1/candidacies/{candidacyId}/accept` | Brand (`contracts.sign`) | | `201`. The Contract drawn up with what was agreed, in `pending_signature`, with its Periods, its Deliverables and its document. The Candidacy becomes `accepted`. `403` `permission_required`; `404` `candidacy_not_found`; `409` `candidacy_not_waiting`, `not_your_turn`, `candidacy_changed`, `brand_not_active` or `creator_suspended` | [user-flows.md](../db/user-flows.md#brand), step 7; [contracts.md](../db/contracts.md), `contracts` |

## Contracts

Steps 7 and 8 of the Creator and 7 and 8 of the Brand. When the Brand accepts the Price, the Contract is created with its Periods and Deliverables. What follows is [signing](../db/contracts.md#drawing-up-and-signing) and fulfilling it.

| Method | Route | Who | Request | Response | Comes from |
| --- | --- | --- | --- | --- | --- |
| `GET` ✅ | `/api/v1/me/contracts` | Creator | | `{"contracts": [...]}`: their Contracts, the newest first. Each one as in `GET /api/v1/contracts/{contractId}`, plus `brand`: `{ name, logo_url }`, with `logo_url` signed and valid for 2 minutes or null if the Brand has no logo | [contracts.md](../db/contracts.md), `contracts` |
| `GET` ✅ | `/api/v1/brands/{brandId}/contracts` | Brand | | `{"contracts": [...]}`: the Brand's Contracts, the newest first. Each one as in `GET /api/v1/contracts/{contractId}` | [contracts.md](../db/contracts.md), `contracts` |
| `GET` ✅ | `/api/v1/contracts/{contractId}` | Creator, Brand | | The Contract with its `status`, its rates and dates, `classic_terms` or `canvas_terms` by `kind` (the other is null), its `add_ons` and `signed_by`, the sides that have signed. `404` `contract_not_found`, also if the caller is not a party to it | [contracts.md](../db/contracts.md), `contracts` |
| `GET` ✅ | `/api/v1/contracts/{contractId}/document` | Creator, Brand | | The document to sign: `status`, `sha256`, `template_version_id`, `completed_at`, `signers` (`party`, `method`, `signed_at`), `text`, checked against `sha256`, and `url`, signed and valid for 2 minutes. `404` `contract_not_found`, or `document_not_found` if the Contract has none | [compliance.md](../db/compliance.md), `signed_documents` |
| `POST` ✅ | `/api/v1/contracts/{contractId}/sign` | Creator, Brand (`contracts.sign`) | `method`: `click`, the only one | The Contract. Stores the IP and the user agent of the request. When both sides have signed it becomes `active`; the charge to the Brand is pending until there are charges. `400` `invalid_method`; `403` `permission_required`; `404` `contract_not_found`; `409` `contract_not_pending`, `already_signed`, `brand_not_active`, `subscription_not_current`, `contract_after_subscription`, `active_contract_limit_reached`, `creator_suspended`, `creator_contract_limit_reached` or, for the Creator, `creator_not_ready` | [user-flows.md](../db/user-flows.md#creator), step 7; [compliance.md](../db/compliance.md), `document_signers` |
| `POST` | `/api/v1/contracts/{contractId}/terminate` † | Brand (`contracts.sign`) | | The Contract, with `status = terminated` and `termination_reason = brand_cancelled` | [contracts.md](../db/contracts.md), `contracts` |
| `POST` | `/api/v1/contracts/{contractId}/replacement` | Brand (`campaigns.manage`) | `creator_id` | `201`. The Invitation to the replacement Creator. The Contract that comes from it has `replaces_contract_id` | [user-flows.md](../db/user-flows.md#brand), Replacement; [contracts.md](../db/contracts.md), `contracts.replaces_contract_id` |
| `POST` | `/api/v1/contracts/{contractId}/justified-days` | Creator | `day`, `reason`, `evidence_file_key` | `201`. The Justified day. It is accepted on its own or waits for an Admin to review it | [contracts.md](../db/contracts.md), `justified_days` |
| `POST` | `/api/v1/contracts/{contractId}/review` | Brand | The rating and its comment | `201`. The review at the end of the Contract | [user-flows.md](../db/user-flows.md#brand), step 9; [README](../db/README.md#without-a-table-yet), `reviews` |

## Deliveries and validation

Step 8 of the Creator and step 8 of the Brand. In Classic UGC the Brand approves each Version; in Canvas the Creator records the Publication and the platform validates the week.

| Method | Route | Who | Request | Response | Comes from |
| --- | --- | --- | --- | --- | --- |
| `GET` ✅ | `/api/v1/contracts/{contractId}/deliverables` | Creator, Brand | | `{"deliverables": [...]}`: the Deliverables of the Contract, by `sequence`: `due_at`, `status`, `validation`, `invalid_reason`, their `versions` (by `round`, with the decision of each one) and their `publication`, or null. The video of a Version is read with `GET /api/v1/deliverable-versions/{versionId}/video`. `404` `contract_not_found`, also if the caller is not a party to it | [contracts.md](../db/contracts.md), `deliverables` |
| `GET` ✅ | `/api/v1/deliverables/{deliverableId}` | Creator, Brand | | The Deliverable with its Versions, its Publication and the View readings of that Publication (oldest first; empty when it has none). `404` `deliverable_not_found`, also if the caller is not a party to its Contract | [contracts.md](../db/contracts.md), `deliverables` |
| `POST` ✅ | `/api/v1/deliverables/{deliverableId}/versions` | Creator | `video_asset_id` | `201`. The Version, in the next round; the Deliverable becomes `submitted`. Classic UGC only. `400` `invalid_video_asset_id` if the key is not of an existing video uploaded to that Deliverable; `404` `deliverable_not_found`, also if the caller is not its Creator; `409` `deliverable_not_open` if the Contract is not active or the Deliverable is not waiting for a video, or `revision_rounds_exhausted` if there are no rounds left | [user-flows.md](../db/user-flows.md#creator), step 8; [contracts.md](../db/contracts.md), `deliverable_versions` |
| `POST` ✅ | `/api/v1/deliverable-versions/{versionId}/decision` | Brand | `decision` (`approved` or `changes_requested`), `decision_comment` | The Version. The decision is written only once; `decision_comment` is required when asking for changes. The Deliverable becomes `approved` (with `validation = valid`) or `changes_requested`. `400` `invalid_decision` or `invalid_decision_comment`; `404` `version_not_found`, also if the caller is not a Member of its Brand; `409` `already_decided`, `version_not_waiting` (also if the Contract is neither `active` nor `paused`) or `revision_rounds_exhausted` | [contracts.md](../db/contracts.md), `deliverable_versions` |
| `POST` ✅ | `/api/v1/deliverables/{deliverableId}/publication` | Creator | `social_account_id`, `platform` (`tiktok`, `instagram` or `youtube`), `url`, `published_at` (ISO 8601 with offset), and optional `external_post_id`, which must match the video id of `url` | `201`. The Publication: `id`, `social_account_id`, `platform`, `url`, `external_post_id` and `published_at`. The Deliverable becomes `submitted`. Canvas only. `400` `invalid_social_account_id`, `invalid_platform`, `invalid_url`, `invalid_external_post_id`, `invalid_published_at` or `invalid_body`; `404` `deliverable_not_found`, also if the caller is not the Creator of its Contract; `409` `deliverable_already_published`, `deliverable_not_open` or `post_already_recorded` | [user-flows.md](../db/user-flows.md#creator), step 8; [contracts.md](../db/contracts.md), `publications` |
| `GET` | `/api/v1/publications/{publicationId}/view-readings` | Creator, Brand | | The View readings of the Publication | [contracts.md](../db/contracts.md), `view_readings` |
| `POST` ✅ | `/api/v1/periods/{periodId}/objections` | Brand | `reason_code`, one that [its kind of Period allows](../db/contracts.md#objections-and-objection_deliverables); `description`, 20 to 2,000 characters; `deliverable_ids`, all of the ones it objects to | `201`. The Objection, as in `GET /api/v1/contracts/{contractId}/periods`. Any Member can object, once per Period, before its `objection_deadline`; the Period becomes `objected`. `400` `invalid_reason_code`, `invalid_description`, `invalid_deliverable_ids` (also one of another Period, repeated or not `valid`) or `invalid_body`; `404` `period_not_found`, also if the caller is not a Member of its Brand; `409` `period_not_validated`, `objection_window_closed` or `period_already_objected`. No Period reaches `validated` until there are charges, so for now a real one always answers `period_not_validated` | [user-flows.md](../db/user-flows.md#brand), step 8; [contracts.md](../db/contracts.md), `objections` |

## Money: what each side can read

Step 9 of the Creator and step 7 of the Brand. Everything is read-only: the platform's charges, validations and releases move the money ([money.md](../db/money.md)).

| Method | Route | Who | Request | Response | Comes from |
| --- | --- | --- | --- | --- | --- |
| `GET` ✅ | `/api/v1/contracts/{contractId}/periods` | Creator, Brand | | `{"periods": [...]}`: the Periods of the Contract, by `sequence`, with their `status`, their dates, `agreed_pay_cents`, `validated_pay_cents` and their `objection`, or null: `id`, `period_id`, `reason_code`, `description`, `status`, `created_at`, `resolved_at`, `resolution_note` and `deliverables` (`deliverable_id`, `upheld`), without who raised or resolved it. `404` `contract_not_found`, also if the caller is not a party to it | [money.md](../db/money.md), `periods` |
| `GET` | `/api/v1/periods/{periodId}/breakdown` | Creator, Brand | | The current Breakdown of the Period with its lines | [money.md](../db/money.md), `breakdowns`, `current_breakdowns` |
| `GET` ✅ | `/api/v1/me/payouts` | Creator | | `{"payouts": [...]}`: their Payouts, the newest first: `amount_cents`, `currency`, `status`, `occurred_at`, the `periods` each one covers (with `amount_cents` and `purpose`, `regular` or `holdback`) and its `referral_bonuses`. Empty until they open their Payout account | [user-flows.md](../db/user-flows.md#creator), step 9; [money.md](../db/money.md), `money_movements` |
| `GET` | `/api/v1/me/tax-documents` | Creator | | Their Withholding certificates | [money.md](../db/money.md), `tax_documents` |
| `GET` | `/api/v1/tax-documents/{taxDocumentId}` | Creator, Brand | | The Tax document with the signed URLs of its XML and its PDF | [money.md](../db/money.md), `tax_documents` |
| `GET` | `/api/v1/brands/{brandId}/tax-documents` | Brand | | Its invoices | [money.md](../db/money.md), `tax_documents` |
| `GET` ✅ | `/api/v1/brands/{brandId}/subscription-charges` | Brand | | `{"subscription_charges": [...]}`: what was paid for every Subscription of the Brand, the newest first: `id`, `amount_cents`, `tax_cents` (the VAT inside the amount), `currency`, `covers_from`, `covers_to` and `created_at` | [catalog.md](../db/catalog.md), `subscription_charges` |

The reports by Brand, by Creator and by month are not defined yet.

## Ambassador and referrals

| Method | Route | Who | Request | Response | Comes from |
| --- | --- | --- | --- | --- | --- |
| `GET` | `/api/v1/me/ambassador-videos` | Creator | | Their Ambassador videos and their `status` | [money.md](../db/money.md), Ambassadors |
| `POST` | `/api/v1/me/ambassador-videos` | Creator | `video_asset_id`, `published_url` | `201`. The video, with `status = submitted` | [user-flows.md](../db/user-flows.md#creator), Ambassador; [money.md](../db/money.md), `ambassador_videos` |
| `GET` | `/api/v1/me/ambassador-months` | Creator | | The months in which they earned the discount | [money.md](../db/money.md), `ambassador_months` |
| `GET` ✅ | `/api/v1/me/referrals` | Creator | | Their `referral_code` and `brands`, the Brands they referred, the newest first: `id`, `name`, `created_at` and `referral_bonus` (`status`, `amount_cents`, `reviewed_at`, `rejection_reason`), null until the Brand pays its first validated Period | [user-flows.md](../db/user-flows.md#creator), Refers a Brand; [money.md](../db/money.md), `referral_bonuses` |

## Brand: setup, team and Subscription

Steps 2, 3 and 4 of its journey.

| Method | Route | Who | Request | Response | Comes from |
| --- | --- | --- | --- | --- | --- |
| `POST` ✅ | `/api/v1/brands` | User | `name`, `country` (ISO 3166-1 alpha-2) and `charge_currency` (`MXN` for `MX`, `USD` for the rest); optional, `referral_code` | `201`. The Brand, with `status = onboarding` and `onboarding_step = goal`. Whoever creates it becomes its owner. On an error nothing is created: `400` `invalid_` plus the field; `400` `invalid_referral_code` if the code does not exist or its Creator is suspended or banned; `409` `already_brand_owner` if the User already owns a Brand; `409` `already_creator` if they are a Creator | [user-flows.md](../db/user-flows.md#brand), steps 1 and 2; [identity.md](../db/identity.md), `brands` |
| `GET` ✅ | `/api/v1/me/brands` | User | | `{"brands": [...]}`: the Brands they are a Member of, by name, each as in `GET /api/v1/brands/{brandId}` except `logo_url` (the app keeps this list longer than a signed URL lives), plus `role` | [identity.md](../db/identity.md), `brand_members` |
| `GET` ✅ | `/api/v1/brands/{brandId}` | Brand | | The Brand: `id`, `name`, `website_url`, `category`, `description`, `logo_file_key`, `country`, `charge_currency`, `onboarding_step` and `status`, plus `logo_url`: a URL to read the logo, signed for 2 minutes, or null without a logo. `404` `brand_not_found` if it does not exist, is not a UUID or the caller is not a Member | [identity.md](../db/identity.md), `brands` |
| `PATCH` ✅ | `/api/v1/brands/{brandId}` | Brand (`brand.manage`) | `name`, `website_url`, `category`, `description`, `logo_file_key`, `country`, `charge_currency` and `onboarding_step`. One that does not arrive, or arrives null, does not change; `website_url`, `category`, `description` and `logo_file_key` are erased with `""`; a replaced or erased logo stays in storage | The Brand, as in `GET`. `400` `invalid_` plus the field; `400` `invalid_logo_file_key` also if the key is not a file of this Brand's logo folder, and nothing in the request is saved; `400` `invalid_charge_currency` also if the currency is not the country's, so changing between Mexico and another country needs both; `403` `permission_required`; `404` `brand_not_found`, as when reading; `409` `onboarding_finished` if `onboarding_step` arrives once the onboarding has finished, and nothing is saved | [identity.md](../db/identity.md), `brands` |
| `PUT` | `/api/v1/brands/{brandId}/tax-profile` | Brand (`tax_profile.manage`) | `rfc`, `legal_name`, `tax_regime`, `zip_code`, `cfdi_use` | The Brand's Tax data | [identity.md](../db/identity.md), `brand_tax_profiles` |
| `GET` ✅ | `/api/v1/brands/{brandId}/payment-method` † | Brand (`subscription.manage`) | | The card that is charged, read from Stripe: `brand`, `last4`, `exp_month` and `exp_year`. `404` `payment_method_not_found` | [identity.md](../db/identity.md), `brands.stripe_customer_id` |
| `POST` ✅ | `/api/v1/brands/{brandId}/payment-method` | Brand (owner) | | `201`. `url`, the Stripe page that captures the card, and `expires_at`. The card lives there, not in the database. Stripe sends the owner back to `/app/brand/settings`, with `card=saved` once it is captured, and the webhook makes it the card that is charged. If a charge was unpaid, it is tried again with it. `403` `permission_required` to anyone but the owner | [user-flows.md](../db/user-flows.md#brand), step 2; [identity.md](../db/identity.md), `brands.stripe_customer_id` |
| `GET` ✅ | `/api/v1/plans` | Everyone | | `{"plans": [{"id", "key", "name", "version", "prices"}]}`, from the lowest monthly price in MXN to the highest. `version` is the current one: `id`, `valid_from`, the limits (null means unlimited) and the tiers. `prices` has one row per currency and term: `currency`, `term_months`, `amount_cents` and `tax_included`. A Plan without a current version is left out | [catalog.md](../db/catalog.md), `plans`, `plan_versions`, `plan_prices` |
| `GET` ✅ | `/api/v1/brands/{brandId}/subscription` | Brand | | The Subscription that has not ended or, without one, the last one: `id`, `plan` (`id`, `key`, `name`), `plan_version_id`, `term_months`, `currency`, `status`, `current_term_starts_on`, `paid_through`, `cancel_at_period_end`, `payment_failed_at`, `created_at` and `updated_at`. `404` `subscription_not_found` if it never had one | [catalog.md](../db/catalog.md), `subscriptions` |
| `POST` ✅ | `/api/v1/brands/{brandId}/subscription` | Brand (`subscription.manage`) | `plan_id`, `term_months` (1, 6 or 12) and `currency`, the Brand's `charge_currency`; optional, `skip_trial` | `201`. The Subscription, as in `GET`. The first one of a Brand starts with a [free trial](../db/catalog.md#subscriptions) unless `skip_trial` is true; the others charge the card now. Calling twice charges once. `400` `invalid_` plus the field; `402` `payment_failed` if the bank refuses, and nothing is created; `409` `payment_method_required`, `brand_not_active` if it is suspended or closed, `subscription_exists` or `subscription_in_progress` | [user-flows.md](../db/user-flows.md#brand), step 3; [catalog.md](../db/catalog.md), `subscriptions` |
| `POST` ✅ | `/api/v1/brands/{brandId}/subscription/pause` † | Brand (`subscription.manage`) | | The Subscription, with `status = paused`. It starts at once and the days left of the month are lost. `404` `subscription_not_found`; `409` `subscription_not_active` (also with an unpaid charge), `subscription_not_monthly` or `active_contracts` (`active` or `paused`) | [catalog.md](../db/catalog.md), `subscriptions` |
| `POST` ✅ | `/api/v1/brands/{brandId}/subscription/resume` † | Brand (`subscription.manage`) | | The Subscription, with `status = active`. Charges a new month at the current price of its Plan. `404` `subscription_not_found`; `409` `subscription_not_paused`; `402` and the other `409` as when subscribing | [catalog.md](../db/catalog.md), `subscriptions` |
| `POST` ✅ | `/api/v1/brands/{brandId}/subscription/cancel` † | Brand (`subscription.manage`) | | The Subscription. It does not renew: it stays current until `paid_through`, with `cancel_at_period_end = true`, and then becomes `ended`. If it is paused or has an unpaid charge, it ends at once. `404` `subscription_not_found` | [catalog.md](../db/catalog.md), `subscriptions` |
| `GET` | `/api/v1/brands/{brandId}/members` | Brand | | The Members of the Brand with their Role | [identity.md](../db/identity.md), `brand_members` |
| `POST` | `/api/v1/brands/{brandId}/members` | Brand (`members.manage`) | `user_id`, `role_key` | `201`. The Member, up to the Plan's limit | [user-flows.md](../db/user-flows.md#brand), step 4; [identity.md](../db/identity.md), `brand_members` |
| `PATCH` | `/api/v1/brands/{brandId}/members/{userId}` | Brand (`members.manage`) | `role_key` | The Member. The Brand always keeps an owner | [identity.md](../db/identity.md), `brand_members` |
| `DELETE` | `/api/v1/brands/{brandId}/members/{userId}` | Brand (`members.manage`) | | `204` | [identity.md](../db/identity.md), `brand_members` |
| `GET` | `/api/v1/brands/{brandId}/roles` | Brand | | The Brand's Roles: owner and member today | [identity.md](../db/identity.md), `brand_roles` |

## Brand: onboarding

The 7 steps inside step 2 of its journey. What each step asks, and the rules, are in [user-flows.md](../db/user-flows.md#the-7-steps-of-the-brand-onboarding).

`PATCH /api/v1/brands/{brandId}` covers two parts: it moves `onboarding_step`, and in `research` it saves the `name`, `website_url`, `category` and `description` that the Brand confirmed.

| Method | Route | Who | Request | Response | Comes from |
| --- | --- | --- | --- | --- | --- |
| `GET` ✅ | `/api/v1/brands/{brandId}/onboarding` | Brand | | The answers: `goal`, `experience`, `target_age_ranges` and `target_description`, null while they are missing, and `campaign_id`, null until `build`. The current step is in `GET /api/v1/brands/{brandId}` | [user-flows.md](../db/user-flows.md#the-7-steps-of-the-brand-onboarding); [identity.md](../db/identity.md#brand_onboarding_answers), `brand_onboarding_answers` |
| `PATCH` ✅ | `/api/v1/brands/{brandId}/onboarding` | Brand (`brand.manage`) | Any of the four answers. One that does not arrive, or arrives null, does not change; none can be erased | The answers, as in `GET`. `400` `invalid_` plus the field (`invalid_goal`, `invalid_target_age_ranges`...) if one breaks its rules or is empty; `409` `onboarding_finished`, whatever arrives | Steps `goal`, `experience` and `target` |
| `POST` | `/api/v1/brands/{brandId}/onboarding/research` | Brand (`brand.manage`) | `website_url` | `200`. `name`, `category` and `description` read from the page, each null if it was not found. Saves none of them. The client waits for the answer, 20 seconds at most. If the page or the AI fails, the three arrive null and the Brand fills them in by hand. `400` `invalid_website_url`, also if the address is not public; `429` `research_limit_reached` after 5 readings in a day; `409` `onboarding_finished` | Step `website` |
| `GET` ✅ | `/api/v1/brands/{brandId}/onboarding/plan` | Brand (`brand.manage`) | Optional, in the query, to change the proposal: `kind`, `slots` (1 to 100), `min_level` and `add_on_keys`, separated by commas; an empty one asks for none | The proposed Campaign: those four fields, `offered_amount_cents` and `budget`, in MXN without VAT: `base_pay_cents`, `add_ons_cents`, `fixed_fee_cents`, `brand_fee_cents`, `processing_fee_cents` and `total_cents`. Also `available_add_ons`, the Add-ons with a percentage in the current Rate card, each with its `key` and `rate`. Saves nothing. `400` `invalid_` plus the field, also if the current Rate card has no price for an Add-on; `409` `onboarding_incomplete` if an answer is missing; `404` `rate_card_not_published` if there is no current Rate card; `409` `onboarding_finished` | Step `plan`; [catalog.md](../db/catalog.md), `rate_cards` |
| `POST` ✅ | `/api/v1/brands/{brandId}/onboarding/build` | Brand (`brand.manage`) | `kind`, `slots`, `min_level` and `add_on_keys`, all four, as accepted in `plan` | `201`. The Campaign, with `status = draft` and `visibility = open`. Finishes the onboarding: `onboarding_step` becomes null and the Brand, `active`. The API calculates the amounts again and does not accept them from the client. On an error nothing is created, with the same codes as `plan`. A second call answers `409` `onboarding_finished`; the Campaign is in `campaign_id` | Step `build`; [contracts.md](../db/contracts.md), `campaigns` |

## Warnings and Appeals

The Creator receives a Warning and has 5 days to appeal; an Admin issues Warnings and resolves Appeals ([compliance.md](../db/compliance.md)).

| Method | Route | Who | Request | Response | Comes from |
| --- | --- | --- | --- | --- | --- |
| `GET` | `/api/v1/me/warnings` | Creator | | Their Warnings and the deadline to appeal each one | [compliance.md](../db/compliance.md), `warnings` |
| `POST` | `/api/v1/warnings/{warningId}/appeal` | Creator | `statement` | `201`. The Appeal. One per Warning, within the 5 days | [user-flows.md](../db/user-flows.md#creator), Warning and Appeal; [compliance.md](../db/compliance.md), `appeals` |
| `GET` | `/api/v1/admin/warnings` | Admin | | The Warnings, with their step and state | [compliance.md](../db/compliance.md), `warnings` |
| `POST` | `/api/v1/admin/warnings` | Admin (`warning.issue`) | `creator_id`, `contract_id`, `reason` | `201`. The Warning, with the next step and its deadline to appeal | [user-flows.md](../db/user-flows.md#admin), Issue Warnings; [compliance.md](../db/compliance.md), `warnings` |
| `GET` | `/api/v1/admin/appeals` | Admin | `status` | The Appeals; `open` is the queue | [compliance.md](../db/compliance.md), `appeals` |
| `POST` | `/api/v1/admin/appeals/{appealId}/resolve` | Admin (`appeal.resolve`) | `accept` or `reject` | The Appeal. When accepted, the Warning becomes `overturned` and its consequence is reversed | [compliance.md](../db/compliance.md), `appeals` |

## Admin

The work queues of the platform's team. Every action is recorded in `admin_audit_log` ([user-flows.md](../db/user-flows.md#admin)).

| Method | Route | Who | Request | Response | Comes from |
| --- | --- | --- | --- | --- | --- |
| `GET` | `/api/v1/admin/creators` | Admin | `status` | The Creators in that state; `in_review` is the Verification queue | [user-flows.md](../db/user-flows.md#admin), Verify Creators |
| `POST` | `/api/v1/admin/creators/{creatorId}/approve` | Admin (`creator.verify`) | `review_note` | The Creator, with `status = active`, at Bronze | [identity.md](../db/identity.md), `creators.status` |
| `POST` | `/api/v1/admin/creators/{creatorId}/reject` | Admin (`creator.verify`) | `review_note` | The Creator, back to `status = onboarding` | [identity.md](../db/identity.md), `creators.status` |
| `GET` ✅ | `/api/v1/admin/objections` | Admin | `status` (`open`, `upheld` or `rejected`), optional | `{"objections": [...]}`: the Objections, the oldest first, each with its Period, Contract, Campaign (with the brief), Brand, Creator and the Deliverables objected to; `open` is the queue. `400` `invalid_status` | [contracts.md](../db/contracts.md), `objections` |
| `POST` ✅ | `/api/v1/admin/objections/{objectionId}/resolve` | Admin (`objection.resolve`) | `deliverables`: one `{ deliverable_id, upheld }` for each Deliverable objected to; `resolution_note`, up to 2,000 characters, which both sides read | The Objection, with `status = upheld` or `rejected`, as in `GET /api/v1/contracts/{contractId}/periods`. Resolved only once; its Period goes back to `validated`. It moves no money. A sensitive action. `400` `invalid_deliverables`, `invalid_resolution_note` or `invalid_body`; `403` `not_admin`, `permission_required` or `identification_required`; `404` `objection_not_found`; `409` `objection_already_resolved` | [user-flows.md](../db/user-flows.md#admin), Resolve Objections; [contracts.md](../db/contracts.md), `objection_deliverables` |
| `GET` | `/api/v1/admin/justified-days` | Admin | `status` | The Justified days; `reported` is the queue of the ones with evidence | [user-flows.md](../db/user-flows.md#admin), Review Justified days |
| `POST` | `/api/v1/admin/justified-days/{justifiedDayId}/review` | Admin (`justified_day.review`) | `accept` or `reject` | The Justified day. When accepted, the Periods and `ends_on` move | [contracts.md](../db/contracts.md), `justified_days` |
| `GET` | `/api/v1/admin/rate-cards` | Admin | | The versions of the Rate card | [catalog.md](../db/catalog.md), `rate_cards` |
| `POST` | `/api/v1/admin/rate-cards` | Admin (`rate_card.publish`) | `valid_from`, `ambassador_discount_cap_cents`, `referral_bonus_cents`, `canvas_campaign_min_cents`, `level_rates`, `add_ons`, `notes` | `201`. The new version. A published one is never edited | [user-flows.md](../db/user-flows.md#admin), Publish a Rate card; [catalog.md](../db/catalog.md), `rate_cards` |
| `POST` | `/api/v1/admin/plans/{planId}/versions` | Admin | `valid_from`, the limits and tiers of the Plan, `prices` | `201`. The new version with its prices | [catalog.md](../db/catalog.md), `plan_versions`, `plan_prices` |
| `GET` | `/api/v1/admin/creators/{creatorId}/tax-profile` | Admin (`tax_data.read`) | | The Creator's Tax data. The read is recorded in the audit log | [user-flows.md](../db/user-flows.md#admin), Read Tax data |
| `GET` | `/api/v1/admin/brands/{brandId}/tax-profile` | Admin (`tax_data.read`) | | The Brand's Tax data. The read is recorded in the audit log | [user-flows.md](../db/user-flows.md#admin), Read Tax data |
| `GET` | `/api/v1/admin/ambassador-videos` | Admin | `status` | The Ambassador videos; `submitted` is the queue | [user-flows.md](../db/user-flows.md#admin), Review Ambassador videos |
| `POST` | `/api/v1/admin/ambassador-videos/{videoId}/review` | Admin | `approve` or `reject` | The video. The discount is created at 2 approved in the month | [money.md](../db/money.md), Ambassadors |
| `GET` | `/api/v1/admin/referral-bonuses` | Admin | `status` | The Referral bonuses; `pending_review` is the queue | [user-flows.md](../db/user-flows.md#admin), Review Referral bonuses |
| `POST` | `/api/v1/admin/referral-bonuses/{bonusId}/review` | Admin | `approve`, or `reject` with `rejection_reason` | The Referral bonus. Once approved, the Creator is paid | [money.md](../db/money.md), `referral_bonuses` |
| `GET` ✅ | `/api/v1/admin/refunds` † | Admin | `status`, optional | `{"refunds": [...]}`: the refunds to Brands, the newest first, with their `status` and the `charge` they return; `failed` is the queue. Read-only: it does not send or retry them | [money.md](../db/money.md), `money_movements` |
| `POST` | `/api/v1/admin/impersonation-sessions` | Admin (`impersonate`) | `target_user_id`, `reason`, `read_only` | `201`. The Impersonation and its session, which lasts at most 60 minutes | [user-flows.md](../db/user-flows.md#admin), Impersonate; [identity.md](../db/identity.md), `impersonation_sessions` |
| `DELETE` | `/api/v1/admin/impersonation-sessions/{sessionId}` | Admin (`impersonate`) | | `204`. Closes the Impersonation | [identity.md](../db/identity.md), `impersonation_sessions` |
| `GET` | `/api/v1/admin/staff` | Admin (`staff.manage`) | | The Admins with their Staff roles | [identity.md](../db/identity.md), `staff_members` |
| `POST` | `/api/v1/admin/staff` | Admin (`staff.manage`) | `user_id` | `201`. The Admin | [user-flows.md](../db/user-flows.md#admin), Manage the staff |
| `PATCH` | `/api/v1/admin/staff/{userId}` | Admin (`staff.manage`) | `disabled_reason` to disable them | The Admin | [identity.md](../db/identity.md), `staff_members` |
| `PUT` | `/api/v1/admin/staff/{userId}/roles` | Admin (`staff.manage`) | `role_keys` | The Admin with their Staff roles | [identity.md](../db/identity.md), `staff_member_roles` |
| `GET` | `/api/v1/admin/audit-log` | Admin | Filters by Admin, action and object | The audit log, in chronological order | [identity.md](../db/identity.md), `admin_audit_log` |

## Stripe webhooks

Stripe calls them, not a client. They store the event and update the state of what already exists. The only things they create are the Subscription charges that Stripe collected, never Periods or Breakdowns. An event that arrives again changes nothing, and one that fails answers `500` so that Stripe sends it again. `400` `invalid_signature` if the signature is not valid or is more than 5 minutes old. Events of the other mode (test or live) answer `200` and are not stored.

| Method | Route | Who | Request | Response | Comes from |
| --- | --- | --- | --- | --- | --- |
| `POST` ✅ | `/api/v1/webhooks/stripe` | Stripe | The raw body of the event, verified with its signature | `200`. Stores the event. A charge or a refund updates the `status` of its Movement while it is `pending`; a refund that `succeeded` can still become `failed`. `checkout.session.completed` saves the captured card. `customer.subscription.*`, `invoice.paid` and `invoice.payment_failed` read the Subscription again from Stripe and copy it, and record each paid invoice once | [money.md](../db/money.md), `money_movements`, `stripe_webhook_events`; [catalog.md](../db/catalog.md), `subscriptions` |
| `POST` ✅ | `/api/v1/webhooks/stripe/connect` | Stripe | The raw body of the event, verified with its signature | `200`. Stores the event and, with `account.updated`, refreshes the Creator's Payout account | [identity.md](../db/identity.md), `creator_payout_accounts` |

## Files †

Files live in private object storage and the database only keeps their key ([README](../db/README.md), Conventions). Uploading takes three calls:

1. `POST /api/v1/uploads` describes the file and answers with a signed URL, valid for 2 minutes and for that file only.
2. The client uploads it to that URL with `PUT`, the same `Content-Type` and `If-None-Match: *`.
3. `POST /api/v1/uploads/{uploadId}/complete`, with the same body as the first call, checks the file and answers with its `file_key`. That is what the other routes receive, such as `video_asset_id` or `evidence_file_key`.

| `purpose` | Its field | Who | Types | Limit | `file_key` |
| --- | --- | --- | --- | --- | --- |
| `logo` | `brand_id` | Brand (`brand.manage`) | PNG, JPEG, WebP | 5 MiB | `onset/brands/{brandId}/logo/{uploadId}` |
| `evidence` | `contract_id` | The Creator of the Contract, while it is `active` | PNG, JPEG, WebP, PDF | 10 MiB | `onset/contracts/{contractId}/evidence/{uploadId}` |
| `deliverable_video` | `deliverable_id` | The Creator of the Contract, while it is `active` and the Deliverable is `pending` or `changes_requested`. Classic UGC only | MP4, MOV, M4V, WebM | 100 MiB | `onset/contracts/{contractId}/deliverables/{deliverableId}/{uploadId}` |
| `portfolio_video` | none; the Creator comes from the session | Creator | MP4, MOV, M4V, WebM | 100 MiB | `onset/creators/{creatorId}/portfolio/{uploadId}` |

The document of a Contract is not uploaded: the server writes it in `onset/contracts/{contractId}/document/`.

A route that receives a key must check, with `isInFolder` from `src/lib/upload-input.ts`, that it belongs to the Brand, Contract, Deliverable or Creator it is saved in. A `portfolio_video` key must also point to a file that exists in storage.

| Method | Route | Who | Request | Response | Comes from |
| --- | --- | --- | --- | --- | --- |
| `POST` ✅ | `/api/v1/uploads` | According to `purpose` | `purpose` and its field, `content_type`, `size` in bytes and `checksum`, the SHA-256 in Base64 | `201`. `upload_id` and `upload_url`. `400` `invalid_` plus the field; `403` `permission_required`, or `not_creator` for a `portfolio_video`; `404` `brand_not_found`, `contract_not_found` or `deliverable_not_found`, also if it belongs to someone else; `409` `contract_not_active` or `deliverable_not_open` | [README](../db/README.md), Conventions |
| `POST` ✅ | `/api/v1/uploads/{uploadId}/complete` | According to `purpose` | The same body | `file_key`. Repeating the call gives the same one. The errors above, plus `400` `invalid_file` if the type, the size, the checksum or the content do not match; `404` `upload_not_found`; `409` `upload_in_progress` if another call is completing it | [README](../db/README.md), Conventions |
| `GET` ✅ | `/api/v1/deliverable-versions/{versionId}/video` | Creator, Brand | Optional, in the query: `part`, from `0` | Up to 4 MiB of the video; `X-Video-Bytes` says how many it has in total. `400` `invalid_part`; `404` `version_not_found`, also if the caller is not a party to the Contract; `404` `video_not_found` if the file is not available | [contracts.md](../db/contracts.md), `deliverable_versions` |

## What is not an endpoint

The platform does it on its own, without anyone calling. None of these steps has a route:

- The monthly review of each Creator's Level (`creator_level_changes`).
- Reading the views of each Publication (`view_readings`).
- The charge, transfer and release of each Period, and the Payout that follows.
- Issuing Tax documents and the monthly Withholding certificate.
- Automatic Warnings and the expiry of Applications and Invitations.

## To be decided

| Topic | What is missing |
| --- | --- |
| Lists | How they are paginated (`limit`, cursor). Settle it with the first list that is implemented and write it here. |
| Inviting Members | `brand_members` needs a `user_id`: today only a User who has already signed in can be added. There is no table of invitations. |
| Undefined permissions | Reviewing Ambassador videos and reviewing Referral bonuses have no staff permission. Publishing a Plan version is assumed to use `rate_card.publish`. |
