# Identity, profiles and team

Part of the [database design](README.md). Conventions and notation are in the README.

```mermaid
erDiagram
    users ||--o| creators : is
    users ||--o{ brand_members : belongs
    users ||--o| staff_members : is
    brands ||--o{ brand_members : has
    brands ||--o{ brand_member_invitations : invites
    brand_roles ||--o{ brand_members : assigns
    brand_roles ||--o{ brand_member_invitations : offers
    brand_roles ||--o{ brand_role_permissions : groups
    brand_permissions ||--o{ brand_role_permissions : grants
    brands ||--o| brand_tax_profiles : declares
    brands ||--o| brand_onboarding_answers : answers
    creators ||--o| creator_onboarding_answers : answers
    creators ||--o| creator_private_details : protects
    creators ||--o| creator_tax_profiles : declares
    creators ||--o| creator_payout_accounts : "is paid in"
    creators ||--o{ creator_level_changes : records
    creators ||--o{ social_accounts : connects
    creators ||--o{ portfolio_videos : shows
    creators ||--o{ creator_test_videos : films
    staff_members ||--o{ staff_member_roles : receives
    staff_roles ||--o{ staff_member_roles : assigns
    staff_roles ||--o{ staff_role_permissions : groups
    staff_permissions ||--o{ staff_role_permissions : grants
    staff_members ||--o{ admin_sessions : uses
    staff_members ||--o{ impersonation_sessions : opens
    staff_members ||--o{ admin_audit_log : records
```

## Users and access

### `users`

A person who signs in. It has no role column and no admin flag:

- they are a Creator if they have a row in `creators`;
- they operate a Brand if they have a row in `brand_members`;
- they are an Admin if they have an active row in `staff_members`.

| Column | Type | Note |
| --- | --- | --- |
| `id` | `text` | Their account ID in Amplify Auth, the same one that `auth.uid()` returns. No foreign key to `auth."user"`: deleting the account does not delete this row. |
| `email` | `text` | Unique ignoring case, not counting `deleted` rows. |
| `display_name` | `text` | With accents. |
| `status` | `text` | `active`, `suspended`, `deleted`. `suspended` is a security block: the API rejects them and the policies hide everything. It is different from the suspension of a Creator or a Brand, which goes in its own table. `deleted` is a User who left; the row is kept because legal documents are stored for 10 years. |
| `time_zone` | `text?` | IANA name of their time zone (for example, `America/Tijuana`). Only for showing dates on screen; it never decides money, deadlines or documents. Null means the business time zone. |

The row is created on the account's first call to the API (`open_session`), not when signing up. If someone deletes their account and signs in again with the same email, their previous row becomes `deleted` and another one is created. A `suspended` row keeps the email: deleting the account does not lift the block.

### Access and sessions

Amplify Auth is the only session system ([ADR 0001](../adr/0001-api-en-nextjs-y-acceso-con-amplify-auth.md)). Accounts, linked providers, codes and sessions live in its `auth` schema; there are no tables for them here.

- **Signing in.** With Google, Apple or a 6-digit email code that expires after 10 minutes. No passwords. All three open the same account if the verified email is the same.
- **Session.** It lasts 30 days. A User can have several at once. The API receives the token in `Authorization: Bearer <token>` and checks its signature on every request.
- **Admin.** Their session ends after 30 minutes without use or 8 hours after it was opened. Identifying again means signing in again: it opens another session.
- **Terms.** Until the User accepts the current version, the API only lets them see their User, read the terms and accept them, and the policies hide the rest. Everyone is asked again for a new version. Where the text comes from: [compliance.md](compliance.md#platform-terms).

The setup of each provider is in the [README](../../README.md#sign-in).

### `admin_sessions`

The use of each Admin session, to apply its limits. It does not store tokens, and a row does not grant access.

| Column | Type | Note |
| --- | --- | --- |
| `session_id` | `text` | Primary key. The session ID in Amplify Auth, which travels in the token as `sid`. |
| `staff_user_id` | `text` | → `staff_members` |
| `started_at` | `timestamptz` | When it was opened. It is also the last time the Admin identified; sensitive actions read it. |
| `last_used_at` | `timestamptz` | Last use. Refreshed at most once a minute. |

## Brands

### `brands`

| Column | Type | Note |
| --- | --- | --- |
| `name` | `text` | |
| `website_url` | `text?` | |
| `category` | `text?` | Filled in from its link during onboarding. |
| `description` | `text?` | What the Brand is and what it sells, up to 500 characters (`CHECK`). |
| `logo_file_key` | `text?` | Key of the logo in file storage, for example `onset/brands/<id>/logo/<upload>`. |
| `country` | `text` | ISO 3166-1 alpha-2 code, such as `MX`. |
| `charge_currency` | `text` | `MXN` if the country is `MX`, `USD` otherwise (`CHECK`). Copied to each Contract when signing. |
| `stripe_customer_id` | `text?` | Unique. Created the first time the owner saves a card, which lives in Stripe. |
| `referred_by_creator_id` | `uuid?` | → `creators`. The Creator whose referral link the Brand signed up with. Filled in when the Brand is created and never changed; the Creator cannot be suspended or banned at that moment. The Referral bonus comes from here ([money.md](money.md#referral_bonuses)). |
| `onboarding_step` | `text?` | The current one of the 7 steps: `goal`, `experience`, `target`, `website`, `research`, `plan` or `build`. Starts at `goal` and is null once finished. Only this column says that the onboarding finished, not `status`: a Brand suspended halfway has not finished it. |
| `status` | `text` | `onboarding`, `active`, `suspended`, `closed`. |

### `brand_onboarding_answers`

What the Brand answered in [its onboarding](user-flows.md#the-7-steps-of-the-brand-onboarding), at most one row per Brand. Primary key: `brand_id`. An answer is null while it is missing. Once the onboarding finishes they are kept, but no longer edited.

| Column | Type | Note |
| --- | --- | --- |
| `goal` | `text?` | Where it will use the videos: `paid_ads`, `own_channels`, `creator_posts` or `not_sure`. |
| `experience` | `text?` | Whether it has worked with creators: `none`, `some` or `regular`. |
| `target_age_ranges` | `text[]?` | One or more of `18_24`, `25_34`, `35_44`, `45_54` and `55_plus` (`CHECK`). The API stores each once, in order. |
| `target_description` | `text?` | Who it wants to sell to, up to 300 characters (`CHECK`). |
| `campaign_id` | `uuid?` | → `campaigns`, of the same Brand (composite foreign key). The draft that the onboarding created; null until it finishes. |

### `brand_members`

| Column | Type | Note |
| --- | --- | --- |
| `brand_id` | `uuid` | → `brands`. Unique together with `user_id`. |
| `user_id` | `text` | → `users` |
| `role_id` | `uuid` | → `brand_roles` |

Users whose account was deleted (`users.status = 'deleted'`, or an `active` row whose account in `auth."user"` no longer exists) do not appear in the Brand's member list and do not count towards its member limit. A `suspended` User still appears and still occupies a slot.

### `brand_member_invitations`

Pending and historical invitations to join a Brand. Nobody enters a Brand without accepting an invitation. The browser never writes to this table; only Members with `members.manage` can read their Brand's invitations through row policies.

| Column | Type | Note |
| --- | --- | --- |
| `brand_id` | `uuid` | → `brands` |
| `email` | `text` | Stored in lowercase. Matched case-insensitively against the authenticated account's live email (`auth."user".email`), not `users.email`. |
| `role_id` | `uuid` | → `brand_roles` |
| `invited_by` | `text` | → `users` |
| `status` | `text` | `pending`, `accepted`, `declined`, `cancelled`, `expired`. |
| `expires_at` | `timestamptz` | 7 days after creation. |
| `responded_at` | `timestamptz?` | Set when `accepted`, `declined` or `cancelled`; null while `pending` or `expired`. |
| `responded_by` | `text?` | → `users`. Who accepted, declined or cancelled it. The browser cannot read it: it would tell the Brand the account behind an email. |

Rules:

- At most one `pending` invitation per `(brand_id, lower(email))` (partial unique index). When an invitation expires, is cancelled or is declined, it frees its slot and that email can be invited again.
- Inviting requires `members.manage`, and the offered Role cannot contain permissions that the caller's Role does not grant (`403` `role_not_allowed`).
- Creating an invitation gives the same `201` response whether or not an account exists for that email, and never reveals whether it belongs to a Creator or to the owner of another Brand.
- Member limit: non-deleted Members plus pending unexpired invitations count towards the limit. Without an open Subscription (or when the only Subscription is `ended`), the limit is `1` (only the owner). With an open Subscription, the limit is its `plan_versions.max_members` (`null` means unlimited). The limit is checked under a `brands` row lock both when inviting and when accepting (without double-counting the invitation being accepted).
- Accepting and declining lock `users` before `brands` (matching `create_brand` and `create_creator`), so simultaneous acceptance and Creator/Brand creation cannot bypass single-account or single-owner rules.

### `brand_roles`, `brand_permissions`, `brand_role_permissions`

Roles and permissions of the Members inside a Brand. They start with two system roles, owner and member. The schema lets a Brand have its own.

| Table | Columns | Note |
| --- | --- | --- |
| `brand_roles` | `brand_id?`, `key`, `name` | A null `brand_id` means a system role. |
| `brand_permissions` | `key` (primary key), `description` | `brand.manage`, `tax_profile.manage`, `subscription.manage`, `members.manage`, `campaigns.manage` and `contracts.sign`. |
| `brand_role_permissions` | `role_id`, `permission_key` | Composite primary key. |

Starting roles:

| Role | `key` | Permissions |
| --- | --- | --- |
| Owner | `owner` | All. |
| Member | `member` | `campaigns.manage` and `contracts.sign`: manages Campaigns and signs Contracts. Does not edit the Brand, and does not manage its Tax data, the Subscription or the other Members. |

Every Brand has at least one Member with the owner role. The database cannot guarantee it alone; the application checks it.

The API also applies two rules about the accounts:

- A User owns at most one Brand, whatever its `status`. They can be a Member of others.
- A Creator does not create Brands, and a Member of a Brand does not create a Creator profile. Someone who does both uses two accounts.

### `brand_tax_profiles`

The Brand's Tax data, separate from its profile. Primary key: `brand_id`. Error messages and logs never repeat this data.

| Column | Type | Note |
| --- | --- | --- |
| `rfc` | `text` | Stored in uppercase. For Mexico: a 12-character company RFC or 13-character individual RFC, excluding generic SAT RFCs. For foreign brands: `XEXX010101000`. |
| `legal_name` | `text` | Registered company or individual name, up to 300 characters. |
| `tax_regime` | `text` | Code from the SAT catalog matching the RFC entity type, or `616` for foreign brands. |
| `zip_code` | `text` | Tax address: 5 digits for Mexico, or up to 20 characters for foreign brands. |
| `cfdi_use` | `text` | Code from the SAT catalog matching the RFC entity type, or `S01` for foreign brands. |

When a Brand switches its `country` between `MX` and another country, its `brand_tax_profiles` row is deleted in the same transaction (`update_brand`). Switching between two foreign countries keeps the row. Saving tax data (`set_brand_tax_profile`) locks the Brand row so concurrent edits cannot leave tax data from the wrong country.

## Creators

### Verification

How a Creator goes from `onboarding` to `active`. The functions `submit_creator_for_review` and `review_creator` apply these rules, and lock the Creator so that two calls at once leave one result.

**Submitting** (`onboarding` → `in_review`) needs all of this:

- a complete profile: country (and state, in Mexico), tagline, bio, languages, at least one active niche and one social account, the private details, and the `goal` and `plan` answers. The Tax data are optional;
- a validated identity (`creator_private_details.identity_verified_at`);
- test video `1`, or the academy certificate.

**The identity** is validated when Stripe leaves the Payout account with its setup finished, transfers `active` and nothing due. The trigger `creator_payout_accounts_verify_identity` fills the date, and so does saving the private details if the account was ready first. From then on the legal name and the birth date cannot change. It is not undone if Stripe asks for more data later. Two limits: Stripe does not return the name it checked, so nobody compares it with the legal name; and only a Creator in Mexico can open a Payout account, so the others cannot submit yet.

**Deciding** needs the `creator.verify` permission, and nobody decides on their own profile. Each submission is decided once:

- approved: `active`, at Bronze, with the first row of `creator_level_changes` (`reason = initial`). The note is optional and only the staff reads it;
- rejected: back to `onboarding`, with a required note that the Creator reads (`creator_private_details.review_note`). They can correct and submit again, without a limit.

Both evaluate the test videos and write `admin_audit_log` (`creator.approved` or `creator.rejected`). Only an `active` Creator sees open Campaigns, applies and appears in the list of the Brands. A Candidacy that already existed continues.

### `creators`

The Creator's public profile. Nothing in this table is private.

| Column | Type | Note |
| --- | --- | --- |
| `user_id` | `text` | → `users`. Unique. |
| `username` | `text` | Username of their public page (`/@username`). Unique ignoring case. `CHECK`: only `a-z`, `0-9` and `_`. The API requires 3 to 30 characters. |
| `display_name` | `text` | Name with the initial of the surname, with accents. |
| `level` | `text` | `bronze`, `silver`, `gold`. Current Level. |
| `status` | `text` | `onboarding`, `in_review`, `active`, `suspended`, `banned`. It becomes `in_review` when they submit their profile for review: they need a complete profile, an identity validated by Stripe, and their test video or the academy certificate. An Admin approves them (`active`, starting at Bronze) or rejects them (back to `onboarding`). `banned` is the permanent ban: for a step 5 Warning, or for fraud. |
| `submitted_at` | `timestamptz?` | When they last submitted their profile for review. It orders the Verification queue. |
| `suspended_until` | `timestamptz?` | End of the 90-day suspension of a step 4 Warning. Null if they are not suspended. |
| `country` | `text?` | ISO 3166-1 alpha-2 code of the country they live in. Null if they have not said it. |
| `state` | `text?` | Mexican state, as its ISO 3166-2:MX code (`JAL`, `CMX`); never the city. Only needed if `country` is `MX`. |
| `languages` | `text[]` | ISO 639-1 codes. The API accepts `es`, `en`, `fr`, `pt`, `de`, `it`, `ja`, `ko` and `zh`. |
| `tagline` | `text?` | A short line shown under their name in the profile, for example "Skincare and makeup UGC". Up to 90 characters. The `bio` is the long text. |
| `bio` | `text?` | Up to 300 characters. |
| `accent_color` | `text?` | One from the allowed palette. |
| `has_rfc` | `boolean` | A convenience copy; the truth is in `creator_tax_profiles`. |
| `referral_code` | `text` | Code of their referral link. Unique; the platform generates it. It tells which Brands they brought. |
| `academy_certified_at` | `timestamptz?` | When they obtained the academy certificate. It replaces the test video (`creator_test_videos`) when submitting for review. |

### `creator_onboarding_answers`

What the Creator answered when signing up that is not part of their public profile. Primary key: `creator_id`. An answer is null while it is missing. They can change it later, but not go back to empty.

| Column | Type | Note |
| --- | --- | --- |
| `goal` | `text?` | What they want the platform for: `grow_personal`, `ugc_deals`, `multi_brand`. |
| `plan` | `text?` | The plan they are interested in: `starter`, `pro`, `studio`. It is not a Subscription: it charges nothing and gives access to nothing. |
| `plan_months` | `int?` | How often they would rather pay for it: every `1`, `6` or `12` months. |

### `creator_test_videos`

Test videos that the Creator records when signing up, with a sample brief. They show whether the Creator knows how to record.

| Column | Type | Note |
| --- | --- | --- |
| `creator_id` | `uuid` | → `creators`. Unique together with `position`. |
| `position` | `int` | `1` or `2`. The first is required; the second is optional, for anyone who wants to start with a better evaluation. |
| `video_asset_id` | `text` | Key of the video in file storage. |
| `reviewed_by` | `text?` | → `users`. The Admin who evaluated it. Null until someone does. |
| `reviewed_at` | `timestamptz?` | |
| `review_note` | `text?` | The note of the decision. The Creator cannot read this column: a rejection reaches them in `creator_private_details.review_note`. |

Rules:

- Submitting a profile for review needs video `1`, or the academy certificate (`creators.academy_certified_at`).
- It can only be uploaded or replaced in `onboarding`. A new video erases the evaluation of the previous one.
- The `video_asset_id` is a key under `onset/creators/{creatorId}/test-videos/`, uploaded with purpose `test_video`.
- Uploading the video does not grant verification. The Admin who reviews the profile grants it: in that same review they evaluate the video and fill in `reviewed_by`, `reviewed_at` and `review_note` (`creator.verify` permission).

### `creator_private_details`

Data that never appears in public. Primary key: `creator_id`.

| Column | Type | Note |
| --- | --- | --- |
| `legal_first_name` | `text` | Up to 100 characters. |
| `legal_last_name` | `text` | Up to 100 characters. |
| `birth_date` | `date` | To check that they are 18: the API compares it with `business_date(now())`. |
| `phone` | `text?` | 10 digits if it is from Mexico, or `+` and its country code. The API stores it without spaces or hyphens. |
| `city` | `text?` | Up to 100 characters. |
| `identity_verified_at` | `timestamptz?` | When their identity was [validated](#verification) through the Payout account. Required to submit the profile for review. |
| `review_note` | `text?` | Why their last submission was rejected; the Creator reads it. Null if none was, or once approved. |

### `creator_tax_profiles`

The Creator's Tax data. Primary key: `creator_id`. The row exists only if they gave their RFC. Error messages and logs never repeat this data.

| Column | Type | Note |
| --- | --- | --- |
| `rfc` | `text` | Unique. In uppercase. The API requires an individual's, of 13 characters, and does not accept the SAT's generic ones. |
| `curp` | `text?` | National population ID. In uppercase. |
| `legal_name` | `text` | As it appears on their tax certificate. Up to 300 characters. |
| `tax_regime` | `text` | Code from the SAT catalog. The API accepts the ones for individuals. |
| `zip_code` | `text` | Tax address. Five digits. |
| `consented_at` | `timestamptz` | Separate consent to process this data. It is requested on every save, but the date of the first one is kept. |

### `creator_payout_accounts`

The Creator's Payout account: the Stripe account where they receive their money, with a copy of its state. Primary key: `creator_id`. The row is created with the Stripe account, in step 3 of their [journey](user-flows.md#creator).

It is separate from `creators` for three reasons:

- `creators` is the public profile, and some of this data is not public. `disabled_reason` can say that Stripe rejected the account for fraud.
- The Creator never writes to this table. Only the process that handles Stripe's webhooks does.
- If there is another payment provider some day, the change stays here.

| Column | Type | Note |
| --- | --- | --- |
| `creator_id` | `uuid` | Primary key. → `creators`. |
| `stripe_account_id` | `text` | Unique. Connected account (`acct_…`); the CLABE lives there. It always settles in MXN. |
| `details_submitted` | `boolean` | Whether they finished their Stripe setup. False: send them back to complete it. |
| `transfers_status` | `text` | `active`, `inactive` or `pending`. Money can only be transferred to them when it is `active`. |
| `payouts_enabled` | `boolean` | Whether they can be paid to their bank. |
| `disabled_reason` | `text?` | Why Stripe disabled the account, if it did. No `CHECK`: the list belongs to Stripe and can grow. |
| `requirements_currently_due` | `text[]` | Names of the data that Stripe still asks for. Empty if nothing is missing. |
| `requirements_past_due` | `text[]` | The ones that are overdue and keep the account disabled. |
| `requirements_deadline` | `timestamptz?` | Stripe's deadline to provide what is missing. It lets us warn the Creator in advance. |
| `synced_at` | `timestamptz` | When the account was last read from Stripe. |

Each state column copies a field of Stripe's Account object: `details_submitted`, `capabilities.transfers`, `payouts_enabled` and the `requirements` ones.

How it stays up to date. When the Creator comes back from the Stripe setup, and every time Stripe sends the `account.updated` event, the account is read from the API and the whole row is overwritten, unless a read that started later already did (`synced_at` is when the read started). Coming back from the setup does not mean that they finished it; Stripe's documentation warns about this. The history of events is in `stripe_webhook_events`.

A rule that the application applies, not the database: a Creator can sign a Contract if `creators.status = 'active'`, `transfers_status = 'active'` and `payouts_enabled` is true.

The account is Express, in Mexico, with manual payouts and only the `transfers` capability. `card_payments` is not used, and Stripe asks for much more to give it. The Stripe key that creates it is idempotent per Creator, so two simultaneous calls open only one.

- **Why `transfers_status` and not `charges_enabled`.** Stripe calculates `charges_enabled` from `card_payments` or `transfers`. With [separate charges and transfers](money.md#how-it-fits-stripe-connect), what matters is `transfers`.
- **Why the account is read instead of applying the event.** Stripe does not guarantee the order of its events. If each one triggers a read and the row is overwritten with the answer, the order of arrival stops mattering.

### `creator_level_changes` 🔒

History of Level changes: one row each time a Creator goes up or down a Level, with the reason and who decided it. `creators.level` only stores the current Level; this table explains how it got there.

What it is for:

- **Explaining money.** The Level sets the rate and the fee, so it explains why what they are charged changed.
- **Reversing a sanction.** If an Appeal overturns a Warning, `warning_id` tells which drop in Level that Warning caused, to undo it with a new row with `reason = appeal`.
- **Auditing the staff.** A manual change records the Admin who made it (`decided_by`). Automatic ones, such as the monthly review, are null.

The change and the update of `creators.level` happen in the same transaction. Each Creator's last row always matches their current Level.

| Column | Type | Note |
| --- | --- | --- |
| `creator_id` | `uuid` | → `creators` |
| `from_level` | `text?` | Null in the initial assignment. |
| `to_level` | `text` | |
| `reason` | `text` | `initial`, `monthly_review`, `fast_track`, `founder_gold`, `warning`, `fraud`, `appeal`. |
| `warning_id` | `uuid?` | → `warnings`, if the change comes from a Warning. |
| `decided_by` | `text?` | → `users`. Null if it was automatic. |

## Portfolio

| Table | What it stores | Main columns |
| --- | --- | --- |
| `niches`, `sectors`, `formats` | Catalogs that the Admin maintains. | `key`, `name`, `is_active` |
| `creator_niches` | Niches of each Creator. | `creator_id`, `niche_id` |
| `social_accounts` | TikTok, Instagram, YouTube or Facebook accounts. | `creator_id`, `platform`, `handle` (the @ on that network), `url`, `external_account_id?`, `verification` (`connected` or `declared`) |
| `portfolio_videos` | Gallery videos, up to 24. | `creator_id`, `video_asset_id?`, `source_url?`, `brand_name`, `product_name`, `format_id`, `sector_id`, `language`, `verification` (`verified` or `declared`), `is_featured`, `position`, `contract_id?` |

The starting rows of the three catalogs and how to choose among them are in [ugc-tags.md](../research/ugc-tags.md). The niche says what the Creator talks about; the sector, what the video's brand does; and the format, what happens in the video.

A social account is identified by its network and its `handle`, stored in lowercase and without the @: while those stay the same it keeps its `id`, even if its `url` changes. Changing the `handle` means removing one account and adding another. The Creator can have several on the same network, but cannot remove one that already has Publications. The ones they add are `declared`; in a `connected` one, the `url` they send is ignored, so that the label does not vouch for another address.

A portfolio video needs a file, an external link or both. The API creates them as `declared`; `verified` means the platform checked it, such as work done here. The `video_asset_id` is a key under `onset/creators/{creatorId}/portfolio/`, uploaded with purpose `portfolio_video`, and the file must exist in storage. A Creator that changes `position` sends `1` to `1000`. The videos are ordered by `position`, then oldest first; a new one goes at the end. At most 24 per Creator: `create_portfolio_video` locks the `creators` row before counting, so two calls at once cannot go over the limit, and `update_portfolio_video` checks that the row belongs to the Creator.

The public catalog and public profile (`/creators` and `/creator/[handle]`) read active Creators (`status = active`) and their public fields server-side. They show all of their portfolio videos in order, with the `verified` or `declared` label of each one, and never expose `video_asset_id`, `user_id`, `referral_code`, private data or calculated metrics that do not exist yet. A non-active Creator answers `404` and does not appear in the catalog. The demo without a configured backend keeps its sample JSON.

Figures that can be calculated (rating, median views, % on time, "New") are not stored: they are calculated from contracts and deliverables. If that turns out slow, a summary table is added.

## The platform's team (staff)

Why there is no `is_admin` flag:

- If an endpoint accepts the field, anyone can give themselves admin permissions. That is how GitHub's mass assignment incident happened in 2012.
- A flag is all or nothing: someone who only resolves Objections could also edit the Rate card or read RFCs.

### `staff_members`

Primary key: `user_id` (→ `users`). An Admin is the same User, with the same sign-in.

| Column | Type | Note |
| --- | --- | --- |
| `status` | `text` | `active` or `disabled`. |
| `created_by` | `text` | → `users`. Who added them. |
| `disabled_at` | `timestamptz?` | |
| `disabled_reason` | `text?` | |

Access rules that the application applies, not the database:

- An Admin is anyone with an active row in `staff_members`. The first one is inserted by hand in the database; the others are added with the `staff.manage` permission.
- The staff signs in with the same methods as any User: Google, Apple or an email code.
- Sensitive actions require having signed in within the last 10 minutes: resolving an Objection, publishing a Rate card, opening an Impersonation, reading Tax data and managing the staff. After that, the API rejects the action with an answer that the client recognizes, and the client asks the Admin to sign in again. `requireAdmin`, in `src/lib/api.ts`, already checks it, and also the permission of the action. Resolving an Objection uses both; the other sensitive routes are pending.
- An Admin session is shorter than a normal User's (see [Access and sessions](#access-and-sessions)).

**The first Admin.** They first sign in to the platform once, so that their User exists. Then, in the database:

```sql
INSERT INTO staff_members (user_id, created_by)
SELECT id, id FROM users
WHERE lower(email) = lower('ana@example.com') AND status = 'active'
RETURNING user_id;
```

It must return one row; if it returns none, that email has no active User. They are recorded as added by themselves, because there is no other Admin yet. It takes effect immediately; if their Session was already past an Admin's limits, they have to sign in again. Staff roles are assigned separately, in `staff_member_roles`. Without one, an Admin has no permissions. Until there is a route for it, also by hand:

```sql
INSERT INTO staff_member_roles (staff_user_id, role_id, granted_by)
SELECT s.user_id, r.id, s.user_id
  FROM staff_members s JOIN users u ON u.id = s.user_id, staff_roles r
 WHERE lower(u.email) = lower('ana@example.com') AND r.key = 'support'
RETURNING staff_user_id;
```

### `staff_roles`, `staff_permissions`, `staff_role_permissions`, `staff_member_roles`

Separate from the Brand roles. If they shared tables, a mistake when assigning a Brand role could grant platform permissions.

| Table | Columns | Note |
| --- | --- | --- |
| `staff_roles` | `key`, `name` | Starts with `support`, `finance`, `superadmin`. |
| `staff_permissions` | `key` (primary key), `description` | `creator.verify`, `objection.resolve`, `warning.issue`, `appeal.resolve`, `justified_day.review`, `rate_card.publish`, `tax_data.read`, `impersonate`, `staff.manage`. |
| `staff_role_permissions` | `role_id`, `permission_key` | Composite primary key. `support` and `superadmin` have `objection.resolve` and `creator.verify`; which role gets each of the others is still undefined. |
| `staff_member_roles` | `staff_user_id`, `role_id`, `granted_by`, `granted_at` | Granting or removing a role also goes to the audit log. |

### `impersonation_sessions` 🔒

| Column | Type | Note |
| --- | --- | --- |
| `staff_user_id` | `text` | → `staff_members` |
| `target_user_id` | `text` | → `users`. The application prevents impersonating another Admin. |
| `reason` | `text` | Required. |
| `read_only` | `boolean` | |
| `started_at` | `timestamptz` | |
| `expires_at` | `timestamptz` | `CHECK`: at most 60 minutes after `started_at`. |
| `ended_at` | `timestamptz?` | The only column that is updated. |

Tax data is never shown during an impersonation.

### `admin_audit_log` 🔒

One row per action of an Admin, including reads of Tax data.

| Column | Type | Note |
| --- | --- | --- |
| `occurred_at` | `timestamptz` | |
| `actor_user_id` | `text` | → `users` |
| `impersonation_session_id` | `uuid?` | → `impersonation_sessions` |
| `action` | `text` | `warning.issued`, `tax_data.read`, `objection.resolved`, etc. |
| `target_type` | `text` | Type of the affected object. |
| `target_id` | `text` | A reference without a foreign key: it is a log, not a relationship. It is text because it also stores User IDs. |
| `before`, `after` | `jsonb?` | Without personal data in the clear. For a read of an RFC, the fact is recorded, not the value. |
| `reason` | `text?` | |
| `ip` | `inet` | |
| `user_agent` | `text` | |
| `request_id` | `text` | |

Immutable at the database level: a trigger rejects changes.

### Trigger: the audit log is never edited or deleted

This rule is not in the application's code: Postgres applies it.

**What it protects.** The audit log is the evidence of what the staff did. If a row could be edited or deleted, it would stop being evidence.

**Why in the database.** Grants are not enough: the owner of the table keeps them, and a correction script or someone in `psql` usually connects as the owner. The trigger stops them too.

**How the application sees it.** An `UPDATE`, a `DELETE` or a `TRUNCATE` fails with SQLSTATE `23514` and the constraint name `admin_audit_log_immutable`. The SQL is in the [identity migration](../../migrations/20261223183958_identity_and_brand_members.sql), in `reject_admin_audit_log_change()`.

**What it does not cover:** anyone who disables the triggers with `ALTER TABLE ... DISABLE TRIGGER` or with `session_replication_role`, or `DROP TABLE`, which the owner of the table can run.
