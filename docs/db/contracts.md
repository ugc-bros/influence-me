# Campaigns, contracts and deliveries

Part of the [database design](README.md). Conventions and notation are in the README.

```mermaid
erDiagram
    brands ||--o{ campaigns : publishes
    campaigns ||--o{ campaign_add_ons : "asks for"
    campaigns ||--o{ candidacies : receives
    creators ||--o{ candidacies : joins
    candidacies ||--o| contracts : originates
    contracts ||--o| contract_classic_terms : details
    contracts ||--o| contract_canvas_terms : details
    contracts ||--o{ contract_add_ons : includes
    contracts ||--o{ justified_days : justifies
    contracts ||--o| contracts : replaces
    rate_cards ||--o{ contracts : sets
    contracts ||--|{ periods : splits
    contracts ||--o{ deliverables : requires
    periods ||--o{ deliverables : validates
    deliverables ||--o{ deliverable_versions : accumulates
    deliverables ||--o| publications : publishes
    publications ||--o{ view_readings : measures
    periods ||--o{ objections : receives
    objections ||--o{ objection_deliverables : "objects to"
    deliverables ||--o{ objection_deliverables : "appears in"
```

## Campaigns

### `campaigns`

| Column | Type | Note |
| --- | --- | --- |
| `brand_id` | `uuid` | → `brands` |
| `created_by` | `text` | → `users` |
| `kind` | `text` | `classic` or `canvas`. |
| `title` | `text` | |
| `brief` | `text` | |
| `requirements` | `jsonb` | Casting filters, each one a list: `niche_ids`, `languages`, `states` and `devices` (`ios`, `android`). A missing one asks for nothing. They do not feed charges. |
| `min_level` | `text` | Minimum Level to enter. |
| `visibility` | `text` | `open` (accepts Applications) or `invite_only`. |
| `status` | `text` | `draft`, `published`, `closed`, `archived`. |
| `slots` | `int` | How many Creators it is looking for. |
| `rate_card_id` | `uuid` | → `rate_cards`. The Rate card used to build the Campaign. Editing the kind, the Level, half time, the Offered rate or the Add-ons of a draft checks them against the current one and moves the draft to it. |
| `half_time` | `boolean` | Canvas only: the Campaign asks for half time, 15 videos a month instead of 30. Only allowed if the Campaign's minimum Level has half time in the Rate card. The rate is prefilled with `half_time_cents`, and the Campaign minimum is halved for the comparison. |
| `offered_amount_cents` | `bigint` | The Campaign's Offered rate, in MXN: per video, or the monthly base in Canvas. Prefilled with the standard price of the Campaign's minimum Level. The Brand cannot go below the Rate card's floor (`floor_cents`; in Canvas, `band_min_cents`) and only goes up with the Brand bonus. It is a reference: what the Creator sees when applying and what the Brand uses to estimate its total. What is charged is the amount of each Candidacy (`candidacies.proposed_amount_cents`). In Canvas, the rate times `slots` also cannot go below the Campaign minimum (see [catalog.md](catalog.md#rate_cards-)). |
| `brand_bonus_cents` | `bigint` | Brand bonus, in MXN, visible to the Creators. Added to what each Creator in the Campaign chose. |

The API accepts an Offered rate from the lower limit to the standard price of the minimum Level. In half time both are `half_time_cents`, so the rate is fixed. The Canvas minimum is only checked when publishing.

Only a draft can be edited. A draft belongs to its Brand: a Creator with a Candidacy reads the Campaign only once it is published.

An open Campaign has `visibility = 'open'` and `status = 'published'`. Besides its Brand, the Creators whose Level reaches `min_level` read it and apply, if they are [`active`](identity.md#verification).

#### Status of a Campaign

| From | To | What happens |
| --- | --- | --- |
| `draft` | `published` | It is checked first: see below. |
| `published` | `closed` | It takes no new Applications or Invitations. Its Candidacies do not change, so the ones that wait can still be answered. |
| `draft`, `closed` | `archived` | Its `invited` and `pending` Candidacies become `expired`. The accepted ones and the Contracts do not change. |

Any other change is refused, and a Campaign is never reopened. Closing and archiving do not depend on the status of the Brand or its Subscription.

To publish:

- `brands.status` is `active`.
- The Subscription is `trialing` or `active`, and the Brand has fewer open Campaigns than `max_open_campaigns` of its Plan version. An `invite_only` Campaign does not count and is not limited.
- The Offered rate, half time and the Add-ons are valid in the current Rate card, which becomes the Campaign's. If they are not, the Brand corrects the draft: publishing never changes an amount.
- A Canvas Campaign reaches the [Campaign minimum](catalog.md#rate_cards-).

Temporary: a Brand that never had a Subscription publishes with the limit of the current Basic Plan, and the card is not checked.

`campaign_add_ons` (`campaign_id`, `add_on_key`) lists the Add-ons that the Campaign asks for; they are copied to the Contract when signing. The Brand defines them once, and they apply equally to every Creator in the Campaign. They are not negotiated with each Creator: the Contract is a template, and negotiating inside the platform would complicate the flow.

### `candidacies`

| Column | Type | Note |
| --- | --- | --- |
| `campaign_id` | `uuid` | → `campaigns`. Unique together with `creator_id`. |
| `creator_id` | `uuid` | → `creators` |
| `origin` | `text` | `application` or `invitation`. |
| `status` | `text` | `invited`, `pending`, `accepted`, `declined`, `expired`, `withdrawn`, `contracted`. See below. |
| `initiated_by` | `text` | → `users` |
| `proposed_amount_cents` | `bigint?` | What the Creator chose inside the band of their Level (`band_min_cents` to `band_max_cents`), when applying or answering an Invitation. It is what they get paid if the Brand accepts them. Null until they answer an Invitation. |
| `responded_at` | `timestamptz?` | |

Values of `status`. While the Candidacy is waiting, the state says whose turn it is:

| State | Meaning | Whose turn |
| --- | --- | --- |
| `invited` | Invitations only: the Brand invited and the Creator has not answered. There is no Price yet. | The Creator |
| `pending` | It has a Price. An Application starts here; an Invitation gets here when the Creator answers with their Price. | The Brand |
| `accepted` | The Brand accepted the Price. The Contract is drawn up and waits for signatures. | |
| `declined` | Whoever had the turn declined: the Creator the Invitation, or the Brand the Price. | |
| `expired` | It expired without an answer, or its Campaign was archived. | |
| `withdrawn` | Whoever started it withdrew it. | |
| `contracted` | Both sides signed its Contract. | |

Applying. A Creator applies to an open Campaign that they can read, once, and the Candidacy starts as `pending` with their Price:

- The band is the one of the Creator's own Level and the Campaign's kind, in the Campaign's Rate card (`campaigns.rate_card_id`), not in the current one.
- A half-time Campaign takes only the `half_time_cents` of its minimum Level, whatever the Level of the Creator.
- A Creator who was invited does not apply: they answer the Invitation.
- Temporary: `band_max_cents` also limits a Gold Creator with a verified price, until there are Contracts to count.

Fair distribution and the daily limit of invitations are counted over the rows with `origin = 'invitation'`.

Rules of an Invitation, checked by `invite_creator`:

- The Campaign is `published`, its Brand is `active` and its Subscription is `trialing` or `active`. Temporary, as when publishing: a Brand that never had a Subscription invites with the limit of the current Basic Plan.
- The Creator is one that the Brand can choose (`listed_creators`), reaches the Campaign's minimum Level and has no Candidacy in the Campaign, whatever its state.
- The Brand's Invitations of the business day (`business_date`), in all its Campaigns, are below the Plan's `max_daily_invitations`. A withdrawn, declined or expired Invitation still counts.

Answers. Each one is written only if the Candidacy is still in the state that the caller saw, so of two answers at once only one is saved:

- The Creator answers an `invited` Invitation with their Price (`answer_invitation`), which the database checks against the Rate card of the Campaign: the band of the Creator's Level and the Campaign's `kind`. In half time the Price is the `half_time_cents` of the Campaign's minimum Level. The verified price of Gold is not applied yet.
- Whoever has the turn declines (`declined`), and whoever started it withdraws it (`withdrawn`), only while it is `invited` or `pending`. For the Brand, that is a member with `campaigns.manage`. `responded_at` is when the Creator answered with their Price or when it was declined.

Which amount is charged. The Creator's price is charged, not the Campaign's rate:

- The Creator chooses an amount inside the band of their Level. The Brand sees it and accepts the Candidacy or not. There is no counteroffer.
- When the Brand accepts, the Contract copies that amount plus the Brand bonus (`price_per_video_cents` or `monthly_base_cents`). That sum is the Base pay.
- Nobody is paid less than the lowest point of their Level's band, even if the Campaign is for a lower Level.
- In half-time Canvas there is no band: `half_time_cents` is paid, plus the Brand bonus if there is one.

Example: a Campaign with a rate of 1,000. Ana chooses 1,100 and Luz, from a higher Level, chooses 1,500. If the Brand accepts both, it signs one Contract at 1,100 per video and another at 1,500.

## Contracts

### `contracts`

What both types have in common. The agreed values are copied here when the Contract is drawn up, because they are what both sides sign, and are never read from the Rate card again.

#### Drawing up and signing

When the Brand accepts a Candidacy, `accept_candidacy` creates the Contract in `pending_signature`, its terms, its Add-ons, its Periods, its Deliverables and its [document](compliance.md#contract-documents), or nothing. The Candidacy becomes `accepted`. The rates come from the Rate card of the Campaign, in the row of the Creator's Level.

A Campaign does not say how many videos or months it asks of each Creator, so for now these are fixed:

| Term | Value |
| --- | --- |
| `video_count`, `months` | 1, as in the [onboarding budget](user-flows.md#the-7-steps-of-the-brand-onboarding). |
| `delivery_days` | 7, or 3 with the `rush_72h` Add-on. |
| `max_revision_rounds` | 1 |
| `usage_license_months` | 12 |
| `bonus_validation_days` | 7 |
| `processing_fee_rate`, `processing_fee_fixed_cents` | 4.5% and MXN 3 per video in Classic UGC, or per charge in Canvas (one a week). |
| `vat_rate` | 16% |

`contract_add_ons.expires_on` stays null: from which day a license or an exclusivity counts is still undefined.

`sign_contract` records one signature per side, the Brand's and the Creator's. With both, in the same transaction, the Contract becomes `active`, the document `completed` and the Candidacy `contracted`. The dates of a Contract in `pending_signature` are provisional; the last signature moves them:

- A Classic UGC Contract starts that day, and a Canvas one the next day.
- `due_at` counts whole days from the instant of that signature.

Each signature checks that the Contract could start, so either side can be refused for something that belongs to the other:

- `brands.status` is `active` and the Subscription is `trialing` or `active` and does not end before the Contract. Temporary, as when publishing: a Brand that never had a Subscription signs with the limit of the current Basic Plan.
- The Brand and the Creator are below their [limits](#which-contracts-count-as-active).
- The Creator is not suspended or banned, nor in the two weeks without new Contracts of a step 2 [Warning](compliance.md#warnings).

The Creator's own signature also needs [their Verification and a working Payout account](identity.md#creator_payout_accounts).

The Brand is charged through the functions of [money.md](money.md#charging-a-period): a Classic UGC Contract gets one charge covering all its `video` Periods, and a Canvas Contract one per `week` on its first day. Until the charge is confirmed the Periods stay `scheduled`, which means "not charged yet", with no Breakdown or Movement. Confirming the charge marks them `funded`, fills `creator_had_rfc` and calls `validate_period`.

| Column | Type | Note |
| --- | --- | --- |
| `candidacy_id` | `uuid` | → `candidacies`. Unique. |
| `campaign_id`, `brand_id`, `creator_id` | `uuid` | Copied from the Candidacy to query without joins. |
| `kind` | `text` | `classic` or `canvas`. |
| `status` | `text` | `pending_signature`, `active`, `paused`, `completed`, `terminated`, `cancelled`. See below. |
| `charge_currency` | `text` | Charge currency (MXN or USD). The Creator's side is always in MXN. |
| `rate_card_id` | `uuid` | → `rate_cards` |
| `creator_level_at_signing` | `text` | |
| `brand_fee_rate` | `numeric(9,6)` | |
| `creator_fee_rate` | `numeric(9,6)` | |
| `creator_fee_rate_without_rfc` | `numeric(9,6)` | Which of the two applies is decided in each Period. |
| `processing_fee_rate` | `numeric(9,6)` | |
| `processing_fee_fixed_cents` | `bigint` | |
| `vat_rate` | `numeric(9,6)` | |
| `holdback_rate` | `numeric(9,6)` | Holdback rate: `0.10` in the Creator's first 3 Contracts; `0` afterwards. They count in the order they are drawn up, without the `cancelled` ones. |
| `starts_on`, `ends_on` | `date` | `ends_on` moves with the Justified days. |
| `signed_at` | `timestamptz?` | |
| `replaces_contract_id` | `uuid?` | → `contracts`. Filled in by a Replacement. |
| `failed_charge_count` | `int` | Automatic failed charges. The contract ends at the second one; a Brand attempt that fails never counts. |
| `charge_failed_at` | `timestamptz?` | When the charge that is still unpaid first failed; null when nothing is owed. At 24 hours the Contract is `paused`, at 72 hours it is retried, and at the second automatic failure it is `terminated` with `brand_charge_failed`. The Brand can read it. |
| `termination_reason` | `text?` | Only with `status = terminated`. A closed list: `brand_charge_failed` (second failed charge), `brand_cancelled` (the Brand ended it early), `creator_warning` (step 3 Warning), `creator_abandoned`, `justified_days_exceeded` (more than 7 Justified days) or `fraud`. |

Values of `status`:

| State | Meaning |
| --- | --- |
| `pending_signature` | Drawn up; a signature is missing. |
| `active` | Signed by both sides and in progress. |
| `paused` | A charge to the Brand failed and 24 hours went by without a fix. The Creator is free for other work. |
| `completed` | It reached its end with all its Periods closed. |
| `terminated` | It started and ended early. The reason is in `termination_reason`. |
| `cancelled` | It never started: it was not signed, or it was cancelled before the first charge. |

### Which Contracts count as active

Two limits count Contracts, and a paused Contract does not count the same in both:

| Limit | `active` | `paused` | Why |
| --- | --- | --- | --- |
| "Active campaigns" of the Brand's Plan (`plan_versions.max_active_contracts`) | Counts | Counts | The Contract is paused because the charge to the Brand failed. It does not gain a place by not paying. |
| The Creator's cap per Level (`max_concurrent_contracts`, `max_concurrent_total`) | Counts | Does not count | With the Contract paused, the Creator is free for other work. |

The other states count in neither. A Contract in `pending_signature` does not take up a place yet: both limits are checked when signing.

Example, with both limits at 3. Café Lupita has 2 `active` Contracts and 1 `paused`: it cannot sign another. Ana has 2 `active` and 1 `paused`: they can sign another.

An unsolved edge case: if Ana signs that other one and the paused Contract is later resumed, they end up with 4, above their cap. What to do there is still undefined.

### `contract_classic_terms`

Primary key: `contract_id`. Exists only if `kind = 'classic'`.

| Column | Type | Note |
| --- | --- | --- |
| `video_count` | `int` | One Period is created per video. |
| `price_per_video_cents` | `bigint` | Base pay of one video: what the Creator chose (`candidacies.proposed_amount_cents`) plus the Brand bonus. |
| `delivery_days` | `int` | 7 as standard. |
| `max_revision_rounds` | `int` | 0 to 3. |
| `usage_license_months` | `int` | 12 as standard. |
| `fixed_fee_cents` | `bigint` | Fixed fee, copied from the Rate card; `0` if it does not apply. |

### `contract_canvas_terms`

Primary key: `contract_id`. Exists only if `kind = 'canvas'`.

| Column | Type | Note |
| --- | --- | --- |
| `months` | `int` | Length in Canvas months, of 30 days each. See below. |
| `monthly_base_cents` | `bigint` | Base pay of one month: what the Creator chose, or `half_time_cents` in half time, plus the Brand bonus. |
| `videos_per_month` | `int` | 30, or 15 in half time. |
| `cpm_cents` | `bigint` | |
| `bonus_cap_cents` | `bigint` | Cap of the bonus, already calculated. |
| `bonus_validation_days` | `int` | 7 to 14. |

A Canvas month is 30 days. It is neither a calendar month nor 4 weeks:

- The Contract is charged by the week, and the week starts on the day the Contract starts. A month is 4 full weeks and one of 2 days.
- Each day is worth the base divided by 30. A full week is worth 7/30 of the base, and the incomplete one is paid in proportion.
- The month's 30 videos are one a day. In half time there are 15; the date of each one is in `deliverables.due_at`.

A one-month Contract with a base of MXN 6,000 has 5 `week` Periods, plus the one for the View bonus:

| Period | Days | Base pay | Videos |
| --- | --- | --- | --- |
| Weeks 1 to 4 | 7 each | 1,400.00 each (6,000 × 7/30) | 7 each |
| Week 5 | 2 | 400.00 (6,000 × 2/30) | 2 |
| **Total** | **30** | **6,000.00** | **30** |

A Canvas Contract always lasts whole months.

### `contract_add_ons`

| Column | Type | Note |
| --- | --- | --- |
| `contract_id` | `uuid` | → `contracts`. Unique together with `add_on_key`. |
| `add_on_key` | `text` | → `add_on_types` |
| `rate` | `numeric(9,6)` | Agreed percentage. |
| `amount_cents` | `bigint` | The calculated amount: `rate` times the Contract's total Base pay. It is pay for the Creator, not platform revenue (see [`breakdown_line_types`](money.md#breakdown_line_types)). |
| `expires_on` | `date?` | End of the license or of the exclusivity. |

### `justified_days`

| Column | Type | Note |
| --- | --- | --- |
| `contract_id` | `uuid` | → `contracts`. Unique together with `day`. |
| `day` | `date` | |
| `reason` | `text` | |
| `evidence_file_key` | `text?` | Required for more than 2 days in a row. For example, `onset/contracts/<id>/evidence/<upload>`. |
| `status` | `text` | `reported`, `accepted`, `rejected`. |
| `reviewed_by` | `text?` | → `users`. The Admin who reviewed it. Null if it was accepted on its own. |

Who accepts it:

- It is accepted on its own if there are no more than 2 days in a row and the Contract does not exceed 7 Justified days.
- With more than 2 days in a row it needs evidence, and an Admin with the `justified_day.review` permission reviews it.
- If the Contract exceeds 7, a Replacement is sought and the Contract ends with `termination_reason = justified_days_exceeded`, without a Warning.

When a Justified day is accepted:

- `starts_on` and `ends_on` are recalculated for the Periods still in `scheduled`;
- `contracts.ends_on` moves;
- the Periods already charged are not touched.

## Deliveries and validation

### `deliverables`

| Column | Type | Note |
| --- | --- | --- |
| `contract_id` | `uuid` | → `contracts`. Unique together with `sequence`. |
| `period_id` | `uuid` | → `periods`. In Classic UGC, each Deliverable has its own Period. |
| `sequence` | `int` | |
| `due_at` | `timestamptz` | |
| `status` | `text` | `pending`, `submitted`, `changes_requested`, `approved`, `missed`, `excused`. |
| `validation` | `text?` | `valid` or `invalid`. Filled in when validating. |
| `validated_by` | `text?` | → `users`. Null if it was automatic. |
| `invalid_reason` | `text?` | Its `reason_code` after an Objection resolved in the Brand's favor, or `not_published` / `published_late` when a `week` is validated and the Deliverable did not arrive in time. |

Which states each type of Contract uses:

| Type | `status` | `validation` |
| --- | --- | --- |
| Classic UGC | `pending`, `submitted`, `changes_requested` (and back to `submitted` with each round) and `approved`. | It becomes `valid` when approved. Only an Objection resolved in the Brand's favor turns it `invalid`. |
| Canvas | `pending` and `submitted`, when the Creator records the Publication. The Brand does not approve: `changes_requested` and `approved` are not used. | The platform sets it when it validates the week: `valid` if the Publication's `published_at` falls on or before `ends_on` in the business zone (even if it was late for its own `due_at`), and `invalid` if it was `pending` or published after the week, which also moves it to `missed`. |

In both types, `missed` is a Deliverable that did not arrive on time and `excused` is one that fell on a Justified day: it does not count and it moves. An `excused` Deliverable is left as it is when its week is validated and is not paid in that week. See the [validation rules and the exact formula for an incomplete week](money.md#how-a-funded-period-is-validated).

If the rounds of changes (`max_revision_rounds`) run out and the Brand still does not approve, there is no other round: the last Version can only be approved. The approval opens the 48 hours to object, and that is when the Brand claims a reason from the Contract. When the Period of that video is `funded`, approving also calls `validate_period` in the same transaction and issues its settlement. If the Period is not `funded`, the approval is saved and the Period stays as it is; the charge calls `validate_period` after marking it `funded`, and the 48 hours run from then. Pending: nothing approves a Version on its own when its deadline passes.

The status of the Contract does not matter to validation: a charged Period is settled even if the Contract ended.

### `deliverable_versions` 🔒

Classic UGC only. Round `0` is the original.

| Column | Type | Note |
| --- | --- | --- |
| `deliverable_id` | `uuid` | → `deliverables`. Unique together with `round`. |
| `round` | `int` | 0 to 3. |
| `video_asset_id` | `text` | Key of the video in [file storage](../api/endpoints.md#files-), for example `onset/contracts/<id>/deliverables/<id>/<upload>`. |
| `submitted_at` | `timestamptz` | |
| `decision` | `text?` | `approved`, `changes_requested` or `auto_approved`. |
| `decision_comment` | `text?` | |
| `decided_by` | `text?` | → `users` |
| `decided_at` | `timestamptz?` | |

The decision is written only once; after that the row does not change.

The Creator adds a Version only while the Deliverable is `pending` or `changes_requested`, the Contract is `active` and Classic UGC, and there are rounds left (`round 0` is the original; each change round up to `max_revision_rounds` adds one). Adding a Version moves the Deliverable to `submitted`. While the Contract is `active` or `paused`, any Member of the Brand can decide the latest Version. The decision writes `decision`, `decision_comment`, `decided_by` and `decided_at`, and moves the Deliverable to `approved` (with `validation = valid` and `validated_by`) or `changes_requested`. It cannot ask for changes once the last round is submitted.

### `publications`

Canvas only. Unique key: `deliverable_id`.

| Column | Type | Note |
| --- | --- | --- |
| `social_account_id` | `uuid` | → `social_accounts` |
| `platform` | `text` | `tiktok`, `instagram`, `youtube`. |
| `url` | `text` | |
| `external_post_id` | `text` | Unique together with `platform`: the same video is not recorded twice. |
| `published_at` | `timestamptz` | |

The Creator records the Publication of a pending Canvas Deliverable while its Contract is `active`, with one of their own social accounts of the network of `platform`. The link is HTTPS, reaches 500 characters, belongs to `platform` and carries the video id; short links are not accepted. `external_post_id` is that video id, and the same `platform` and `external_post_id` cannot be registered on another Deliverable. `published_at` cannot be in the future nor on a day before `starts_on` of the Contract. The Deliverable becomes `submitted` in the same transaction. Its `due_at` is not checked: a late Deliverable and one of a future week are both accepted while it is `pending`. Recording a Publication and validating the week lock the Deliverable: a Publication whose `published_at` is inside the week is never missed because of a concurrent validation, and one accepted after the week still leaves its Deliverable `missed` with `published_late`.

### `view_readings` 🔒

| Column | Type | Note |
| --- | --- | --- |
| `publication_id` | `uuid` | → `publications` |
| `read_at` | `timestamptz` | |
| `views`, `likes`, `comments`, `shares` | `bigint` | |
| `source` | `text` | `public_scrape` or `connected_api`. |

This table will grow the most: about 2 to 4 rows a day per Publication.

### `objections` and `objection_deliverables`

| Column | Type | Note |
| --- | --- | --- |
| `period_id` | `uuid` | → `periods`. Unique: a Period is objected to only once. |
| `raised_by` | `text` | → `users` |
| `reason_code` | `text` | A reason from the Contract, from the closed list below; "I didn't like it" is not an option. |
| `description` | `text` | |
| `status` | `text` | `open`, `upheld`, `rejected`. |
| `resolved_by` | `text?` | → `users` |
| `resolved_at` | `timestamptz?` | |
| `resolution_note` | `text?` | |

`objection_deliverables` (`objection_id`, `deliverable_id`, `upheld?`) lists the Deliverables objected to and the result of each one. `upheld` is null while the Objection is open, true if the Admin sided with the Brand on that Deliverable and false if not.

Reasons, by the kind of Period:

| `reason_code` | Meaning | `video` | `week` | `bonus` |
| --- | --- | --- | --- | --- |
| `brief_not_met` | It does not meet the brief. | Yes | Yes | |
| `late` | It arrived late. | Yes | Yes | |
| `add_on_missing` | An agreed Add-on is missing. | Yes | Yes | |
| `post_removed` | The Publication was deleted or is no longer public. | | Yes | Yes |
| `invalid_views` | The views are not authentic. | | | Yes |

The template of the Contract is still fictional and does not list them; the real one must.

Raising one (`raise_objection`):

- Any Member of the Brand can, while the Period is `validated` and before its `objection_deadline`. The Period becomes `objected` in the same transaction.
- It names every Deliverable it objects to, all of them `valid`. The ones of a `week` or `video` belong to that Period. The ones of a `bonus` belong to the weeks of the same Contract and have a Publication.
- There is one per Period, also after it is resolved, and it cannot be withdrawn.

A `funded` `video` or `week` becomes `validated` through `validate_period`: a video when its Deliverable is approved, a week when its last day has passed (see [money.md](money.md#how-a-funded-period-is-validated)). `validate_ended_weeks` is what a scheduled task would call for weeks, but nothing calls it yet. A Period reaches `funded` when its charge is confirmed through the database functions ([money.md](money.md#charging-a-period)).

What happens to a Deliverable with `upheld` true depends on the Period objected to:

| Period | What the Brand objects to | If the Admin sides with it |
| --- | --- | --- |
| `week` or `video` | The Deliverable. | The Deliverable becomes `invalid`, and a new settlement Breakdown is issued. |
| `bonus` | The Publication of that Deliverable: its views should not count. | The views of that Publication stop counting for the View bonus. The Deliverable stays `valid` and its week is not touched. |

The Objection becomes `upheld` if at least one of its Deliverables is, and `rejected` if none is.

Resolving one (`resolve_objection`) happens only once. It decides every Deliverable objected to, writes the [audit log](identity.md#admin_audit_log-) and returns the Period to `validated` with the same `objection_deadline`: there are no other 48 hours. It moves no money. If the Brand wins anything in a `video` or `week`, it recalculates `periods.validated_pay_cents` in the same transaction with the same formula (without the `invalid` Deliverables; a `video` becomes 0) and issues a new settlement Breakdown through `supersedes_id`; the charge Breakdown is never touched and the deadline stays. If the Objection is rejected, nothing is recalculated or issued. A `bonus` keeps `validated_pay_cents` null: nobody records views yet.

An Objection to a View bonus needs no other table: each Canvas Deliverable has a single Publication, so the `objection_deliverables` row says which one it is. The bonus is charged after resolving it, on the views that remained, so there is nothing to return. Validating a bonus still needs view readings and a check that the published video belongs to the Creator; until both exist, the bonus keeps `validated_pay_cents` null.
