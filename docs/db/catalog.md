# Plans, subscription and rate card

Part of the [database design](README.md). Conventions and notation are in the README.

Everything in this area is prices, and prices are versioned: a change publishes a new version and never edits the previous one.

## Plans and subscription

```mermaid
erDiagram
    plans ||--|{ plan_versions : versions
    plan_versions ||--|{ plan_prices : costs
    plan_versions ||--o{ subscriptions : "is bought in"
    brands ||--o{ subscriptions : pays
    subscriptions ||--o{ subscription_charges : charges
    obligations ||--o| subscription_charges : is
```

### `plans`

| Column | Type | Note |
| --- | --- | --- |
| `key` | `text` | `basic`, `growth`, `scale`. Unique. |
| `name` | `text` | |

### `plan_versions` 🔒

Whoever has already paid keeps their version until they renew.

| Column | Type | Note |
| --- | --- | --- |
| `plan_id` | `uuid` | → `plans` |
| `valid_from` | `date` | The current one has the most recent date that is not in the future; with the same date, the last one created. `current_plans()` returns it. |
| `max_active_contracts` | `int?` | The Plan's "active campaigns". Null means unlimited. The Brand's `active` and `paused` Contracts count (see [contracts.md](contracts.md#which-contracts-count-as-active)). |
| `max_open_campaigns` | `int?` | How many [open Campaigns](contracts.md#status-of-a-campaign) the Brand can have. Null means unlimited. Checked when publishing. |
| `max_members` | `int?` | Null means unlimited. Active and suspended Members plus pending unexpired invitations count. Without an open Subscription (or with an `ended` one), the limit is `1` (only the owner). |
| `max_daily_invitations` | `int` | |
| `report_tier` | `text` | `basic`, `advanced`, `custom`. |
| `support_tier` | `text` | `email`, `chat`, `dedicated`. |

### `plan_prices` 🔒

| Column | Type | Note |
| --- | --- | --- |
| `plan_version_id` | `uuid` | → `plan_versions`. Unique together with `currency` and `term_months`. |
| `currency` | `text` | |
| `term_months` | `int` | `1`, `6` or `12`. |
| `amount_cents` | `bigint` | |
| `tax_included` | `boolean` | Whether the price already includes VAT. True for MXN, false for USD. |

### `subscriptions`

| Column | Type | Note |
| --- | --- | --- |
| `brand_id` | `uuid` | → `brands`. Only one Subscription that has not ended per Brand (partial unique index). |
| `plan_version_id` | `uuid` | → `plan_versions` |
| `term_months` | `int` | |
| `currency` | `text` | |
| `status` | `text` | `trialing`, `active`, `paused`, `past_due`, `ended`. See below. |
| `current_term_starts_on` | `date` | |
| `paid_through` | `date` | No contract can end after this date. |
| `stripe_subscription_id` | `text?` | Unique. It changes each time the Subscription is resumed. |
| `cancel_at_period_end` | `boolean` | The Brand asked not to renew. It stays current until `paid_through` and then becomes `ended`. |
| `payment_failed_at` | `timestamptz?` | When the charge that is still unpaid failed. Null when nothing is owed. |
| `synced_at` | `timestamptz` | When this copy was read from Stripe. An older read never replaces it. |

Values of `status`:

| State | Meaning |
| --- | --- |
| `trialing` | A free trial of 1 month, only in the first Subscription of a Brand and for any term. It needs a saved card, which is charged when the trial ends. During the trial, Contracts last at most 1 month. The Brand can skip it when subscribing and pay its first Subscription charge. |
| `active` | Paid and current. |
| `paused` | Monthly only, and only if the Brand has no `active` or `paused` Contracts. The Brand cannot publish Campaigns. The days left of the month are lost, and resuming charges a new month. |
| `past_due` | The Subscription charge failed and 24 hours went by without a fix. The Brand cannot publish Campaigns or sign new Contracts until it pays. Its active Contracts are not touched. |
| `ended` | It ended and was not renewed. The Brand cannot publish Campaigns. |

How it follows Stripe:

- **Stripe Billing renews and charges it**, for the same term. The webhooks only say which subscription to read again, so repeated or late events change nothing.
- **`paid_through` only moves with a paid invoice**, never with a pending one, and never goes back.
- **The 24 hours before `past_due`** count from `payment_failed_at`. Nothing runs on a schedule: `mark_overdue_subscriptions()` runs before the status is read or used to publish, invite or sign. Saving another card tries the unpaid invoice again.
- **A pause ends the subscription in Stripe**, and resuming creates another for the same row.
- **VAT.** The MXN price includes 16%. The USD price is charged as published, with a VAT of 0.
- Not implemented: moving a Subscription to a newer version of its Plan when it renews. Stripe keeps charging the price it was bought at.

### `subscription_attempts`

Internal. An attempt to subscribe or resume that Stripe has not answered yet, one per Brand. Its `id` is the idempotency key in Stripe, so two calls at once, or another call after a failure, charge once. It is deleted when Stripe creates the subscription or refuses it.

| Column | Type | Note |
| --- | --- | --- |
| `brand_id` | `uuid` | Primary key. → `brands` |
| `id` | `uuid` | Unique. |
| `subscription_id` | `uuid` | The `id` that the new Subscription will have, or the one of the Subscription being resumed. No foreign key: a new one does not exist yet. |
| `plan_version_id` | `uuid` | → `plan_versions` |
| `term_months`, `currency`, `amount_cents` | | What will be charged. |
| `trial_ends_at` | `timestamptz?` | Null if it is charged now. |

### A month without a charge

If a Creator fails and there is no Replacement within 72 hours, that month of the Subscription is not charged. It is recorded by moving `paid_through` one month forward, without creating a Subscription charge.

### `subscription_charges` 🔒

The Subscription charge is an Obligation, so its `id` is also a foreign key to `obligations` and has no automatic value (see [money.md](money.md#how-an-obligation-is-created)). It stores what was invoiced; the money that really moved is in `money_movements`.

| Column | Type | Note |
| --- | --- | --- |
| `obligation_kind` | `text` | Always `subscription_charge`. It only serves the composite foreign key to `obligations`. |
| `subscription_id` | `uuid` | → `subscriptions` |
| `amount_cents` | `bigint` | Total invoiced. |
| `tax_cents` | `bigint` | VAT included in the total. |
| `currency` | `text` | |
| `covers_from`, `covers_to` | `date` | |
| `stripe_invoice_id` | `text` | Unique. Only paid invoices are stored. |

## Rate card

```mermaid
erDiagram
    rate_cards ||--|{ rate_card_level_rates : contains
    rate_cards ||--o{ rate_card_add_ons : contains
    add_on_types ||--o{ rate_card_add_ons : prices
```

### `rate_cards` 🔒

| Column | Type | Note |
| --- | --- | --- |
| `version` | `int` | Unique, consecutive. |
| `valid_from` | `date` | The current one has the most recent date that is not in the future; with the same date, the highest version. |
| `ambassador_discount_cap_cents` | `bigint` | Monthly cap of the Ambassador discount, in MXN. |
| `referral_bonus_cents` | `bigint` | Referral bonus, in MXN. Paid only once per Brand. Copied to `referral_bonuses.amount_cents`. |
| `canvas_campaign_min_cents` | `bigint` | Canvas minimum, in MXN. It is not a floor: the "floor" is the Classic UGC one per Level (`floor_cents`). It applies to the Brand's whole Campaign: the least it pays to start a Canvas Campaign, adding up the base of all its Creators. It is not a minimum per Creator. It is checked only when the Campaign is published: see below. |
| `published_by` | `text?` | → `users`. Null only in version 1, which a migration published. |
| `notes` | `text?` | Reason for the revision. |

How the Canvas minimum is checked. When the Campaign is published, its monthly rate per Creator (`campaigns.offered_amount_cents`) is multiplied by how many Creators it is looking for (`campaigns.slots`). If the result is below the minimum, the Campaign is not published. The View bonus and the Brand bonus do not count. With a minimum of 5,000:

| Campaign's Offered rate | Looking for | Result | Can it publish? |
| --- | --- | --- | --- |
| 5,000 a month | 1 Creator | 5,000 | Yes |
| 4,000 a month | 1 Creator | 4,000 | No: raise the rate or look for more Creators |
| 4,000 a month | 2 Creators | 8,000 | Yes |

Half time. A Level can have a half-time Canvas: 15 videos a month instead of 30. So that the minimum does not prevent it, a half-time Campaign (`campaigns.half_time`) is compared against half the minimum.

It is not checked again after publishing. If the Brand was looking for 2 Creators and signs only 1, the Campaign continues: that is allowed. The rule lives in the application, not in the database.

### `rate_card_level_rates` 🔒

One row per Level and contract type. Amounts in MXN without VAT.

| Column | Type | Note |
| --- | --- | --- |
| `rate_card_id` | `uuid` | → `rate_cards`. Unique together with `level` and `contract_kind`. |
| `level` | `text` | |
| `contract_kind` | `text` | `classic` or `canvas`. |
| `standard_cents` | `bigint` | The Level's standard price: per video, or the monthly base in Canvas. Prefilled as the Campaign's rate (`campaigns.offered_amount_cents`). |
| `band_min_cents`, `band_max_cents` | `bigint` | The band in which the Creator chooses their price (`candidacies.proposed_amount_cents`). That price is what they get paid (see [contracts.md](contracts.md#candidacies)). At Gold, `band_max_cents` stops applying with a verified price: 3 Contracts closed at that price. |
| `floor_cents` | `bigint?` | Classic UGC floor: the Brand cannot go below it, and only goes up with the Brand bonus. Null in Canvas: the lower limit is `band_min_cents`. |
| `half_time_cents` | `bigint?` | Canvas only: the monthly base of half time, 15 videos a month instead of 30. Null if the Level has no half time. |
| `cpm_cents` | `bigint?` | Canvas only. |
| `bonus_cap_multiplier` | `numeric(9,6)?` | Canvas only: `1` or `1.5` times the base. |
| `brand_fee_rate` | `numeric(9,6)` | |
| `creator_fee_rate` | `numeric(9,6)` | |
| `creator_fee_rate_without_rfc` | `numeric(9,6)` | |
| `fixed_fee_cents` | `bigint?` | Classic UGC only: a fixed fee per small Contract. Null if the Level does not charge it. It is platform revenue. |
| `fixed_fee_below_videos` | `int?` | The fixed fee is charged if the Contract has fewer videos than this number. |
| `max_concurrent_contracts` | `int?` | How many Contracts of this type a Creator of the Level can have at once. Only `active` ones count: a paused one does not take up a place (see [contracts.md](contracts.md#which-contracts-count-as-active)). Null in the `classic` row: Classic UGC has no cap of its own. |
| `max_concurrent_total` | `int?` | How many Contracts they can have at once, adding both types. Null means no cap. Repeated in both rows of the Level. |

### `add_on_types` and `rate_card_add_ons` 🔒

| Table | Columns | Note |
| --- | --- | --- |
| `add_on_types` | `key` (primary key), `name`, `has_expiry` | `paid_ads_3m`, `paid_ads_perpetual`, `raw_footage`, `rush_72h`, `exclusivity_30d`, `scarce_niche`. |
| `rate_card_add_ons` | `rate_card_id`, `add_on_key`, `rate` | The percentage of each Add-on in that version of the Rate card. What it adds is pay for the Creator. An Add-on without a row has no price in that version: `scarce_niche` in version 1. |
