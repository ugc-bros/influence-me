# Database design

These documents explain the schema that the migrations in [`migrations/`](../../migrations) create: what each table stores and which rules it follows. If a document and a migration disagree, the migration wins. The terms are defined in [GLOSSARY.md](../../GLOSSARY.md).

The tables exist, but most of them have no routes or screens yet. The rules that these documents assign to the application or the platform hold only where a route exists; for the rest, they are what has to be built. What is done: [journeys](user-flows.md#what-is-implemented) and [endpoints](../api/endpoints.md).

## Files

| File | Content |
| --- | --- |
| [identity.md](identity.md) | Users, access, Brands, Brand roles, Creators, Tax data, portfolio and the platform's team (staff, impersonation, audit log). |
| [catalog.md](catalog.md) | Plans, Subscription, Subscription charges and Rate card. |
| [contracts.md](contracts.md) | Campaigns, Candidacies, Contracts, Add-ons, Justified days, Deliverables and Objections. |
| [money.md](money.md) | Obligations, Periods, Referral bonuses, Breakdown, Movements, Allocations, Tax documents and Ambassadors. |
| [compliance.md](compliance.md) | Warnings, Appeals and legal documents. |
| [user-flows.md](user-flows.md) | The journeys of the Creator, the Brand and the Admin, with the tables that each step changes. |

The amounts in the examples are fictional.

## Conventions

| Topic | Rule |
| --- | --- |
| Language | Tables, columns and documentation in English. Column comments (`COMMENT ON`) in Spanish. |
| Text | UTF-8. Accents are stored and shown as they are; only `username` forbids them. |
| Primary key | `id uuid` with `DEFAULT gen_random_uuid()`, unless stated otherwise. `users.id` is `text`: it is the account ID in Amplify Auth. |
| Dates | `timestamptz` for instants; `date` for calendar days; never `timestamp` without a zone. The business time zone is `America/Mexico_City`: every `date` is a day in that zone, wherever the Creator lives. Only [`business_date()`](#business-time-zone) turns an instant into a day; "today" is `business_date(now())`, never `CURRENT_DATE`. Each User's zone (`users.time_zone`) is for display only. |
| States | `text` with a `CHECK`, not `ENUM`. |
| Files | Files (logos, PDFs, XMLs, evidence, videos) live in S3-style object storage, not in the database. Only their key inside the bucket is stored, in `*_file_key` columns and, for videos, `video_asset_id`. The URL is generated when serving the file, signed if it is private. The exceptions are the [platform terms](compliance.md#platform-terms) and the template of the Contract, which live in the repository. |
| Money | `bigint` in cents (`*_cents`) plus `currency` (`MXN` or `USD`). Only the charge to the Brand can be in USD; everything on the Creator's side is in MXN. In a USD Contract, what is fixed is the Creator's pay in MXN: the charge to the Brand is converted at that day's exchange rate. |
| Rates | `numeric(9,6)`: 7% is stored as `0.070000`. |
| Exchange rate | `numeric(18,10)`, always next to its source (Stripe or the FIX rate published in Mexico's official gazette, the DOF). |
| Audit | Every table has `created_at`; editable ones also have `updated_at`, which the application writes. They are not repeated in the tables below. |
| Deletion | No soft delete by default. |
| Immutable | Marked with 🔒: they only accept `INSERT`. A correction is a new row that points to the previous one. Only `admin_audit_log` guarantees it with a trigger; the others do it by convention. |
| References | Always a real foreign key. Polymorphic references (`*_type` + `*_id`) are not used, except in the admin audit log. `users.id` has no foreign key to `auth."user"` either, so that the row survives when the account is deleted. |
| Migrations | A single sequence. An applied migration is never edited: add another one. |

In the column tables, `→ table` means a foreign key and `?` means that the column accepts null.

## Who reads and writes

The database applies row-level security (RLS) to every table:

- **The browser only reads**, and each person reads their own: the Creator, what belongs to their profile and their Contracts; the Member, what belongs to their Brands. The exception is an [open Campaign](contracts.md#campaigns), which every Creator who meets its minimum Level reads.
- **Writing belongs to the server**, which skips the policies. That is why each route checks who is calling and filters by that person.
- **A table without grants is internal**: only the server uses it. They are `creator_level_changes`, the staff tables, `admin_sessions`, `impersonation_sessions`, `admin_audit_log`, `obligations`, `money_movements`, `movement_allocations`, `stripe_webhook_events`, `subscription_attempts` and `period_charge_attempts`.
- **Some readable tables have internal columns**, such as `brands.stripe_customer_id` or `warnings.issued_by`. Grants are given column by column.
- **`can_use_app`** is a restrictive policy added to the others. It hides everything from anyone who is suspended or has not accepted the current terms, except what they need to read and accept them, and the public profiles.

The policies use functions in the `private` schema (`my_brand_ids()`, `my_owned_brand_ids()`, `my_creator_id()`, `my_candidacy_campaign_ids()`, `my_reachable_levels()` and `can_use_app()`), which the data API does not publish. A new table needs its policy, the `can_use_app` one and its row in `tests/local/access.test.mjs`, which fails until you say who reads it.

## Logic that lives in the database

Almost every business rule goes in the application's code. Postgres applies the ones in this table with a trigger, so you will not see them when reading the routes:

| Rule | Table | Trigger | Documented in |
| --- | --- | --- | --- |
| The Allocations of a Movement never add up to more than the Movement. | `movement_allocations` | `movement_allocations_within_movement` | [money.md](money.md#trigger-allocations-never-exceed-the-movement) |
| Every Obligation has its subtype row. Checked at `COMMIT`, not at `INSERT`. | `obligations`, `periods`, `subscription_charges`, `referral_bonuses` | `obligations_has_subtype`, `periods_keep_obligation_subtype`, `subscription_charges_keep_obligation_subtype`, `referral_bonuses_keep_obligation_subtype` | [money.md](money.md#trigger-every-obligation-has-its-subtype) |
| An active Payout account validates the Creator's identity. It fills a column and refuses nothing. | `creator_payout_accounts` | `creator_payout_accounts_verify_identity` | [identity.md](identity.md#verification) |
| The admin audit log is never edited or deleted. | `admin_audit_log` | `admin_audit_log_immutable`, `admin_audit_log_no_truncate` | [identity.md](identity.md#trigger-the-audit-log-is-never-edited-or-deleted) |

Each trigger has a `COMMENT ON` in the database and, if it refuses something, fails with a constraint name of its own and has a test that tries to break its rule, in `tests/local/rules.test.mjs`. Add a new one to this table first.

Only the server runs these functions. The ones that save do it all or nothing and answer with an `outcome` that the route turns into an error code:

| Function | What it does |
| --- | --- |
| `open_session` | Creates the `users` row on an account's first call and returns its status, whether it still has to accept the terms and whether it is an Admin. |
| `use_admin_session` | Records the use of an Admin's session and says whether it has expired. |
| `current_terms`, `accept_terms` | The current version of the terms and its acceptance. |
| `current_plans` | The Plans with their [current version](catalog.md#plan_versions-) and its prices. |
| `open_subscription_attempt` | Opens an [attempt](catalog.md#subscription_attempts) to subscribe or resume, or returns the open one, if the Brand can and the Plan has a price. |
| `save_subscription`, `record_subscription_charge` | Copy a [Subscription](catalog.md#subscriptions) from Stripe unless a later read already did, and record a paid invoice once, with its Obligation, Movement and Allocations. |
| `pause_subscription` | Pauses a monthly Subscription that is paid, if the Brand has no active Contracts. |
| `mark_overdue_subscriptions` | Moves the Subscriptions whose charge failed 24 hours ago to `past_due`. |
| `current_rate_card` | The [current Rate card](catalog.md#rate_cards-), with its Level rates and its Add-ons. |
| `create_campaign`, `update_draft_campaign` | Create a Campaign as a draft, or change one that is still a draft, together with its Add-ons. |
| `publish_campaign`, `close_campaign`, `archive_campaign` | [Change the status of a Campaign](contracts.md#status-of-a-campaign), if it is in the right one. Publishing also checks the Brand, its Subscription and the limit of open Campaigns; archiving expires the Candidacies that wait. |
| `apply_to_campaign` | Creates the [Application](contracts.md#candidacies) of a Creator to an open Campaign, if they are `active`, their Level reaches it, their Price is inside their band and they have no Candidacy in it. |
| `contract_draft` | What a Candidacy that waits for the Brand would agree, with the current template. Saves nothing: the route writes the document with it. |
| `accept_candidacy` | Accepts the Price and [draws up the Contract](contracts.md#drawing-up-and-signing) with its terms, Periods, Deliverables and document, if what the document says is still what would be agreed. |
| `sign_contract` | Signs a Contract for one side, if it could start. The second signature makes it `active`. |
| `submit_deliverable_version` | Adds the next Version of a Classic UGC Deliverable and leaves it `submitted`, if its Contract is active, it waits for a video and rounds remain. |
| `decide_deliverable_version` | Writes the Brand's decision on a Version once and moves its Deliverable to `approved` (valid) or `changes_requested`, if the Contract is `active` or `paused`, the Version is the latest and the rounds allow it. After an approval it calls `validate_period` on the video Period in the same transaction. |
| `record_deliverable_publication` | Records the [Publication](contracts.md#publications) of a pending Canvas Deliverable and leaves it `submitted`, if the social account is the Creator's and of the same network, the link and date are valid and the post is not in another Deliverable. |
| `raise_objection` | Creates the [Objection](contracts.md#objections-and-objection_deliverables) to a validated Period and leaves it `objected`, if its deadline has not passed, it has none yet, and the reason and the Deliverables are of that Period. |
| `resolve_objection` | Decides each Deliverable of an Objection once, returns its Period to `validated` and writes the audit log. If the Brand wins in a `video` or `week`, it recalculates `validated_pay_cents` and issues a new settlement Breakdown; the charge is not touched. It moves no money. |
| `charge_breakdown_lines`, `settlement_breakdown_lines` | Return the lines of a charge or settlement Breakdown, in whole cents, without saving them. |
| `issue_settlement` | Issues the current settlement Breakdown of a Period from its validated pay, once; a changed amount replaces it. |
| `validate_period` | Validates a `funded` `video` or `week`: fills `validated_at`, `validated_pay_cents` and `objection_deadline` (48 hours), moves it to `validated` and issues its settlement. A `video` needs its Deliverable approved and valid; a `week` must be over and counts Publications published inside it. A `bonus` is `not_supported`. |
| `validate_ended_weeks` | Validates every `funded` week whose last day passed and returns how many it validated and how many failed. It skips rows locked by another run and leaves a `WARNING` for each failure. Nothing calls it yet: there is no schedule or route. |
| `validated_pay_for` | The shared formula for a validated pay: agreed pay times valid Deliverables over all Deliverables of the Period. Used by `validate_period` and `resolve_objection`. |
| `due_period_charges` | Lists the Periods to charge now, one row per Period, with reason `due`, `retry` (72 h after a failed charge) or `unfinished` (an open attempt older than one minute). |
| `open_period_charge` | Opens a charge [attempt](money.md#charging-a-period) for a Period or returns the open one, with outcome `open`, `unfinished`, `needs_rate`, `not_due`, `paid` or `not_found`. |
| `confirm_period_charge` | Records a charge that moved in Stripe: the attempt as `succeeded`, the charge Movement, the charge Breakdown and Allocations of each covered Period, funding them and calling `validate_period`. It answers `saved`, `already_saved`, `not_fundable` or `unknown`. |
| `fail_period_charge` | Closes an open attempt as `failed`, marks its Periods `charge_failed`, sums `failed_charge_count` and terminates the Contract at the second automatic failure with `brand_charge_failed`. It answers `saved`, `terminated`, `already_closed` or `unknown`. |
| `pause_unpaid_contracts` | Moves the `active` Contracts whose `charge_failed_at` is 24 hours old to `paused` and returns how many. |
| `due_period_transfers` | Lists the charged Periods whose money has not been transferred to the Creator's Payout account yet, with the amount in MXN (the Holdback included), the account and the charge id. |
| `record_period_transfer` | Records the transfer of a charged Period once: one `transfer` Movement and one `third_party`/`regular` Allocation. |
| `build_first_campaign` | Creates the first Campaign as a draft and finishes the onboarding, unless the Brand already finished it. |
| `set_brand_onboarding_answers` | Saves the onboarding answers that arrive, unless the Brand already finished it. |
| `listed_creators` | The Creators that a Brand can choose from: `active`, with a complete profile (the state only counts in Mexico). Also returns their code, which the routes never send. |
| `set_creator_niches`, `set_creator_social_accounts` | Replace the whole list. |
| `create_portfolio_video`, `update_portfolio_video` | Add or change a [portfolio video](identity.md#portfolio): at most 24 per Creator, ordered by `position`, with at least one file or link. |
| `set_creator_private_details`, `set_creator_tax_profile` | Save the private details, with the minimum age and without changing a [validated identity](identity.md#verification), and the Tax data. |
| `save_creator_test_video` | Saves or replaces a [test video](identity.md#creator_test_videos), if the Creator is in `onboarding`. |
| `submit_creator_for_review` | Moves a Creator to `in_review`, if they meet [every requirement](identity.md#verification). |
| `review_creator` | [Approves or rejects](identity.md#verification) once a profile in review, evaluates its test videos, records the initial Level and writes the audit log. Nobody decides on their own. |

There is one view, [`current_breakdowns`](money.md#the-current_breakdowns-view): the current Breakdowns, without the ones that a correction replaced. Reports read from it, never from `breakdowns`.

### Business time zone

`business_date(timestamptz)` returns the calendar day of an instant in `America/Mexico_City`. It is the only place in the database where the zone is written. The generated column `money_movements.occurred_on` uses it, and so does any query that turns an instant into a day.

| Instant | `business_date()` | What it shows |
| --- | --- | --- |
| 30 Nov 2026, 21:00 in Mexico City (`2026-12-01 03:00+00`) | `2026-11-30` | With the session in UTC, `occurred_at::date` gives December. |
| 30 Nov 2026, 22:30 in Tijuana | `2026-12-01` | The business zone counts, not the Creator's. |
| 1 Dec 2026, 00:30 in Cancún | `2026-11-30` | The same, the other way round. |
| One instant in July 2022 and one in July 2023 | With UTC−5 and with UTC−6 | Mexico dropped daylight saving time on 30 Oct 2022. A fixed number of hours fails for earlier dates. |

When writing queries:

- **Always use the zone's full name.** `AT TIME ZONE '-06'` moves the time the wrong way, and an invented abbreviation can be accepted without an error.
- **To filter a `timestamptz` by month, convert the bound, not the column**: `column >= $1 AND column < $2`, with the bounds already calculated in the business zone. That way the index is used.
- **Never use `BETWEEN` with instants.** It counts the one that falls exactly at midnight twice.
- **`date_trunc('month', a_date)` returns `timestamptz`** and converts with the session's zone. To group days by month: `date_trunc('month', day::timestamp)::date`.
- **Changing the body of `business_date()` does not recalculate what is stored** in `occurred_on`.

## Overview

```mermaid
erDiagram
    users ||--o| creators : is
    users ||--o| staff_members : is
    users ||--o{ brand_members : belongs
    brands ||--o{ brand_members : has
    brands ||--o{ subscriptions : pays
    subscriptions ||--o{ subscription_charges : charges
    brands ||--o{ campaigns : publishes
    campaigns ||--o{ candidacies : receives
    creators ||--o{ candidacies : joins
    candidacies ||--o| contracts : originates
    rate_cards ||--o{ contracts : sets
    contracts ||--|{ periods : splits
    contracts ||--o{ deliverables : requires
    periods ||--o{ deliverables : validates
    periods ||--|{ breakdowns : details
    obligations ||--o| periods : is
    obligations ||--o| subscription_charges : is
    obligations ||--o| referral_bonuses : is
    creators ||--o{ referral_bonuses : earns
    money_movements ||--|{ movement_allocations : allocates
    obligations ||--o{ movement_allocations : receives
    obligations ||--o{ tax_documents : invoices
    contracts ||--o{ period_charge_attempts : attempts
    periods ||--o{ period_charge_attempts : charges
    contracts ||--o{ signed_documents : signs
    creators ||--o{ warnings : receives
```

## Tables behind the current screens

The campaign and submission screens do not use the model above yet. They use tables of their own, created in the [first three migrations](../../migrations):

| Table | What it stores |
| --- | --- |
| `profiles` | Whether the account uses the screens as a Brand or as a Creator, its name and its language. |
| `creator_profiles` | Legacy sample catalog rows. The public catalog (`/creators` and `/creator/[handle]`) reads `creators` and `portfolio_videos` server-side instead. |
| `workspace_campaigns` | The saved briefs. They are not `campaigns`, which depend on a Rate card and lead to Contracts. |
| `campaign_assignments` | Which Creator a brief was assigned to. |
| `workspace_deliverables` | The versions submitted for an assignment and their review. They are not `deliverables`, which depend on a Contract. |

The browser does write to these, under their own policies.

## Starting data

The migrations insert `breakdown_line_types`, `add_on_types`, `plans` with the first version of each one and its prices, version 1 of the [Rate card](catalog.md#rate_cards-), `niches`, `sectors`, `formats`, the Brand roles and permissions, the staff roles and permissions, the `platform_terms` and `contract` templates with their version 1, which is fictional.

An Admin will publish the next versions of the Rate card and of the Plans. The local seed `pnpm seed:demo` adds a fictional Rate card, with version 0. In `staff_role_permissions`, only `objection.resolve` is assigned, to `support` and `superadmin`; which Staff role gets the other permissions is still undefined.

## Without a table yet

| Entity | Belongs to | Note |
| --- | --- | --- |
| `conversations` and `messages` | Contract | One conversation per Contract, not per Campaign. |
| `notifications` | User | |
| `reviews` | Contract | One from the Brand to the Creator at the end; the rating comes from it. |
| `ai_reviews` | Version or Publication | A suggestion from the AI; a person decides. |
| `weekly_reports` | Contract | |

## What the database does not check

- That `contract_classic_terms` or `contract_canvas_terms` exists according to `contracts.kind`.
- That the `total_cents` of a Breakdown is the sum of its lines.
- That every Brand has an owner.
- That an Allocation is positive. A negative one leaves room for the others to add up to more than the Movement without the trigger noticing.
- That a paused Contract can be resumed when the Creator has already filled their cap with others. What to do in that case is still undefined.
- What happens to a View `bonus` Period of a Contract that already charged a `week` and then terminated: it is left as it is, undefined.
