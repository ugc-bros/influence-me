# Money

Part of the [database design](README.md). Conventions and notation are in the README.

The Periods are created with the [Contract](contracts.md#drawing-up-and-signing) and stay `scheduled` until charged through the functions of [Charging a Period](#charging-a-period). Stripe's events move a Movement to its final state, and a paid Subscription invoice creates its Subscription charge with its Movement and Allocations. The database charges Periods and records the transfer to the Creator's Payout account; the Payouts to their bank are still missing. The API already reads the Periods of a Contract, a Period's Breakdown, a Creator's Payouts and the Brands they referred.

Three pieces, from what was agreed to what really moved:

| Piece | Answers | Tables |
| --- | --- | --- |
| **Obligation** | Why does money move? | `obligations` and its subtypes `periods`, `subscription_charges` and `referral_bonuses` |
| **Breakdown** | How much should it be, and what is it made of? | `breakdowns`, `breakdown_lines`, `breakdown_line_types` |
| **Movement** and **Allocation** | What moved in Stripe, and which Obligation does it belong to? | `money_movements`, `movement_allocations` |

```mermaid
erDiagram
    obligations ||--o| periods : is
    obligations ||--o| subscription_charges : is
    obligations ||--o| referral_bonuses : is
    contracts ||--|{ periods : splits
    periods ||--|{ breakdowns : details
    breakdowns ||--|{ breakdown_lines : itemizes
    breakdown_line_types ||--o{ breakdown_lines : classifies
    money_movements ||--|{ movement_allocations : allocates
    obligations ||--o{ movement_allocations : receives
    money_movements ||--o| money_movements : reverses
    obligations ||--o{ tax_documents : invoices
    tax_documents ||--o{ tax_document_lines : itemizes
    periods ||--o{ tax_document_lines : "is covered by"
    contracts ||--o{ period_charge_attempts : attempts
    periods ||--o{ period_charge_attempts : charges
```

## Obligations

### `obligations`

The parent table: everything that moves money has a row here. Each subtype uses the same `id` as its primary key, which is also a foreign key to this table.

| Column | Type | Note |
| --- | --- | --- |
| `obligation_kind` | `text` | The source of the money: which subtype table holds its pair. `period`, `subscription_charge` or `referral_bonus`. |

So that an `id` cannot be a Period and a Subscription charge at once:

- `obligations` has a `UNIQUE (id, obligation_kind)`;
- each subtype also has an `obligation_kind` column with a fixed value (`CHECK`), and a composite foreign key `(id, obligation_kind)` to `obligations`.

Adding a new source means creating its table and one more value of `obligation_kind`, without touching the Movements (see [Adding a source](#adding-a-source)).

What sharing the key implies:

- Creating a Period takes two `INSERT`s in the same transaction: first the `obligations` row, then the `periods` one with the same `id`.
- `movement_allocations` and `tax_documents` point to a single table with a real foreign key, whatever the source of the money.
- The composite foreign key prevents an `id` from being two subtypes at once. A deferred trigger, described below, guarantees that an Obligation is not left without a subtype.
- The `id` of the subtypes has no `DEFAULT`: if it did, it would differ from the one in its `obligations` row.
- Subtypes are not deleted. A Period that will not happen becomes `cancelled`, which keeps the history: if the Creator abandons in week 2, weeks 1 and 2 end up `settled` and the rest `cancelled`.

### How an Obligation is created

Both rows are inserted with a single statement. The database generates the `id` once and uses it in both, so the application never handles the `id` and the rows cannot end up with different values.

A Subscription charge (step 3 of the [Brand's journey](user-flows.md#brand)):

```sql
WITH o AS (
    -- 1. Create the Obligation; the database generates its id.
    INSERT INTO obligations (obligation_kind)
    VALUES ('subscription_charge')
    RETURNING id
)
-- 2. Create its pair with that same id.
INSERT INTO subscription_charges
       (id, subscription_id, amount_cents, tax_cents, currency, covers_from, covers_to, stripe_invoice_id)
SELECT o.id, $1, $2, $3, $4, $5, $6, $7
  FROM o;
```

The three Periods of a 3-video Classic UGC Contract (step 7):

```sql
WITH new AS MATERIALIZED (
    -- 1. Generate three ids, one per video.
    SELECT gen_random_uuid() AS id, n AS sequence
      FROM generate_series(1, 3) AS n
), o AS (
    -- 2. Create the three Obligations with those ids.
    INSERT INTO obligations (id, obligation_kind)
    SELECT id, 'period' FROM new
)
-- 3. Create the three Periods with the same ids.
INSERT INTO periods (id, contract_id, period_kind, sequence, starts_on, ends_on, agreed_pay_cents)
SELECT id, $1, 'video', sequence, $2, $3, $4
  FROM new;
```

If someone tries to insert the subtype alone, the database rejects it immediately:

| Attempt | Result |
| --- | --- |
| Insert a Period without an `id` | Error: `id` does not accept null. |
| Insert a Period with an `id` that is not in `obligations` | Foreign key error. |
| Insert a Period with the `id` of a Subscription charge | Foreign key error: that `id` already belongs to another source. |

These errors do not cover the opposite case, inserting the Obligation and not its pair. The trigger described below rejects that one.

### Trigger: every Obligation has its subtype

This rule is not in the application's code: Postgres applies it at the end of each transaction.

**What it protects.** The `obligations` row is inserted first, because the subtype's row points to it. If a bug, a correction script or someone in `psql` inserts the first and not the second, the result is an Obligation that claims to be a Period but has no Contract, amount or dates. A charge allocated to that Obligation would not appear in the total of any Brand or Creator, and the reports would stop matching Stripe. A `CHECK` does not help, because it only sees the row being inserted and here another table has to be read.

```mermaid
flowchart TD
    A["INSERT into obligations"] --> B["INSERT into periods with the same id"]
    B --> C["COMMIT"]
    C --> D{"Does each new Obligation have its subtype row?"}
    D -- "yes" --> E["Everything is saved"]
    D -- "no" --> F["Error: the whole transaction is rolled back"]
```

It is a deferred trigger: it checks at the end of the transaction, because when the Obligation is inserted its pair does not exist yet. It also checks the opposite: if a subtype row is deleted, or its `id` changes, its Obligation must still have a pair at `COMMIT`.

**How the application sees it.** The error arrives at `COMMIT` and not at `INSERT`, with SQLSTATE `23514` and the constraint name `obligations_has_subtype`. `SET CONSTRAINTS obligations_has_subtype IMMEDIATE` runs the check earlier, inside the transaction. The SQL is in the [obligations migration](../../migrations/20261223184004_obligations_and_periods.sql), in `enforce_obligation_has_subtype()`.

**What it does not cover:** `TRUNCATE` on a subtype table, or anyone who disables the triggers with `ALTER TABLE ... DISABLE TRIGGER` or with `session_replication_role`.

### Adding a source

| # | What to do | What happens if you forget |
| --- | --- | --- |
| 1 | Add the value to the `CHECK` of `obligations.obligation_kind`. | Inserting the Obligation fails. |
| 2 | Create its table, with an `id` without `DEFAULT`, its fixed `obligation_kind` and the composite foreign key. | Without the composite key, one `id` could belong to two sources at once. No error. |
| 3 | Add its `WHEN` to `enforce_obligation_has_subtype()`. | The trigger rejects every Obligation of that source. |
| 4 | Create its `DELETE OR UPDATE OF id` trigger. | Deleting a row would leave its Obligation without a pair. No error. |

Steps 2 and 4 fail silently. A test in `tests/local/rules.test.mjs` covers them: it goes through the values of `obligation_kind` and checks that each one has its table, its composite key and its trigger.

### `periods`

A subtype of Obligation: a stretch of a Contract with its own cycle of validation and release. Its `id` has no automatic value: it is the one in its `obligations` row.

| Column | Type | Note |
| --- | --- | --- |
| `contract_id` | `uuid` | → `contracts`. Unique together with `sequence`. |
| `obligation_kind` | `text` | Always `period`. It only serves the composite foreign key to `obligations`. |
| `period_kind` | `text` | Type of Period: `week` (Canvas), `bonus` (Canvas, at the end) or `video` (Classic UGC, one per video). |
| `sequence` | `int` | |
| `starts_on`, `ends_on` | `date` | The Period's month, for the Ambassador discount, comes from `starts_on`. |
| `status` | `text` | See the cycle below. |
| `agreed_pay_cents` | `bigint` | Agreed pay of this Period, in MXN. In Canvas, the days of the week times the base divided by 30: an incomplete week is paid in proportion (see [contracts.md](contracts.md#contract_canvas_terms)). It includes this Period's share of the Add-ons. In a `bonus` Period it is 0: the bonus is known when the views are validated. |
| `creator_had_rfc` | `boolean?` | Whether the Creator had an RFC when the Period was charged. Filled together with `funded`; null before. It decides the Withholding (50% with an RFC, 100% without) and which Creator fee rate applies. |
| `validated_pay_cents` | `bigint?` | Filled in when validating. When an [Objection](contracts.md#objections-and-objection_deliverables) in a `video` or `week` is resolved in the Brand's favor, it is recalculated in the same transaction without the `invalid` Deliverables and a new settlement Breakdown is issued; the charge Breakdown is untouched. In a `bonus` Period it stays null after an `upheld` Objection: nobody records views yet. |
| `validated_at` | `timestamptz?` | |
| `objection_deadline` | `timestamptz?` | Validation plus 48 hours. It applies to all three types of Period, `bonus` included. |
| `settled_at` | `timestamptz?` | |
| `holdback_release_due_on` | `date?` | When the Holdback is paid. |
| `frozen_until_limit` | `date?` | Internal limit of 80 days frozen. |

Cycle of `status`:

| State | Meaning |
| --- | --- |
| `scheduled` | Not charged yet. |
| `charge_failed` | The charge did not go through; the Period does not start. |
| `funded` | Charged and frozen in the Creator's account. |
| `validated` | Validated; the 48-hour window is running, or it passed and the Period waits to be released. A `funded` `video` or `week` is moved here by `validate_period`. An Objection returns here when resolved, with the same deadline. |
| `objected` | There is an open Objection. |
| `settled` | What was validated was released and the rest was returned. |
| `cancelled` | The contract ended before it was charged. |

How each type of Period starts:

- **Canvas**: one Period per week, each with its own charge on day 1. A month is 30 days, so it has 4 full weeks and one of 2 days. At the end, a `bonus` Period is charged after the views are validated. That is why its order is different: `scheduled`, `validated` (views validated, 7 to 14 days after the end), `funded` (charged to the Brand and transferred) and `settled`. The Brand has 48 hours to object to the bonus. They run from the moment the views are validated, and the bonus is charged when they pass without an Objection. If it objects, the Period goes through `objected` and what remains validated after resolving it is charged. What it objects to are Publications: the views of the ones the Admin discards stop counting, and their Deliverables stay valid (see [contracts.md](contracts.md#objections-and-objection_deliverables)). That way a bonus that was already charged never has to be returned. Validating a bonus still needs the view readings and a check that the published video belongs to the Creator; until both exist, nothing validates a bonus and `validated_pay_cents` stays null.
- **Classic UGC**: one Period per video. All are charged together when signing, with a single charge split among them (see the examples). Each one is released separately, 48 hours after its video is approved.

### Charging a Period

**Classic UGC**: one charge when both sides have signed, covering all its `video` Periods. **Canvas**: one charge per `week`, on its first day. `bonus` Periods are out of scope here: nothing charges the View bonus yet.

#### `period_charge_attempts`

Internal: only the server uses it. It has no grants and no client policies.

| Column | Type | Note |
| --- | --- | --- |
| `contract_id` | `uuid` | → `contracts` |
| `period_id` | `uuid` | → `periods`. The week in Canvas, or the first `video` in Classic UGC (its charge covers every `video` Period of the Contract). |
| `origin` | `text` | `automatic` (the platform's charge at signing, the week's first day or the 72-hour retry) or `brand` (the Brand paying a failed charge). |
| `status` | `text` | `open`, `succeeded`, `failed` or `canceled`. A late success marks a `failed` or `canceled` attempt `succeeded`; it cancels an `open` attempt of the same Period. An attempt is also `canceled` when the server cancels an unfinished charge in Stripe. |
| `currency`, `amount_cents` | `text`, `bigint` | The Charge currency, and the sum of the `charge_breakdown_lines` of the covered Periods. |
| `mxn_per_usd`, `stripe_fx_quote_id` | `numeric(18,10)?`, `text?` | Only in USD: the locked quote's MXN per USD rate and its id. |
| `stripe_payment_intent_id` | `text?` | Unique. Null until the server creates the PaymentIntent, which it does before confirming it. |
| `failure_code` | `text?` | The code of the failed attempt. |

A partial unique index (`period_charge_attempts_one_open_or_succeeded`, on `period_id` where `status IN ('open', 'succeeded')`) is the database guard against charging twice. `failed` and `canceled` attempts do not block a new one.

#### Finding what to charge

`due_period_charges()` returns `(period_id, reason)` ordered by contract and sequence, one row per Period:

- `due`: Contract `active`, `charge_failed_at` null, Period `scheduled`. Classic UGC returns only its first video; Canvas returns the `week`s with `starts_on <= business_date(now())`.
- `retry`: Period `charge_failed` and `charge_failed_at` at least 72 hours old, Contract `active` or `paused`.
- `unfinished`: the Period has an `open` attempt older than one minute, so its result is unknown. It takes precedence over `due` and `retry`.

#### Opening, confirming and failing

`open_period_charge(charged_id, attempt_origin, quoted_rate, quote_id)` returns `(outcome, attempt jsonb)`. It locks the Contract, its Periods by sequence and the attempt. Outcomes: `open` (new attempt), `unfinished` (the open attempt of that Period, whoever opened it), `needs_rate` (USD and no positive rate), `not_due`, `paid` or `not_found`. `automatic` rechecks the conditions of `due` and `retry` under the lock; `brand` only accepts a `charge_failed` Period of an `active` or `paused` Contract. `amount_cents` is the sum of `charge_breakdown_lines` over the covered Periods. The jsonb is the row plus `brand_id`, `stripe_customer_id`, `period_ids` and `stale` (older than one minute).

`confirm_period_charge(attempt_id, movement)` returns `saved`, `already_saved`, `not_fundable` or `unknown`. It raises if the Movement's amount or currency differ from the attempt. In one transaction it:

- marks the attempt `succeeded`;
- saves one `money_movements` `charge` with `idempotency_key = period-charge-<attempt id>`;
- for each covered Period, saves its immutable `charge` Breakdown with its lines (computed with the attempt's `mxn_per_usd`; `stripe_exchange_rate` and `stripe_balance_transaction_id` come from the Movement) and its Allocations;
- sets the Periods `funded` with `creator_had_rfc` from `creators.has_rfc` and `frozen_until_limit` 80 days after the charge, clears `contracts.charge_failed_at`, returns `paused` to `active`, moves the dates if the charge had failed and calls `validate_period`;
- when the Contract ended or a Period is not chargeable, it is `not_fundable`: the Movement and Allocations are still saved and nothing is funded, so the money is never lost.

A success is recorded even if the attempt was already `failed` or `canceled`. If another attempt of the same Period already succeeded it is not marked `succeeded` (the unique index allows only one) but its Movement and Allocations are still recorded. If an `open` attempt exists meanwhile, it is canceled first.

`fail_period_charge(attempt_id, seen_failure_code)` returns `saved`, `terminated`, `already_closed` or `unknown`. It only acts on an `open` attempt, so repeating never counts twice. An **automatic** failure sets the covered Periods to `charge_failed`, sets `charge_failed_at` if it was null and increments `contracts.failed_charge_count`. At the second automatic failure of the Contract (the 72-hour retry, or a later Canvas week) it ends at once: `terminated` with `termination_reason = brand_charge_failed`, its uncharged `video`/`week` Periods `cancelled`. A failure of an attempt opened by the Brand never counts.

On termination, a `bonus` Period is cancelled only if no `week` was ever charged. If a week was charged before, the bonus is left as it is: what happens to it is still undefined.

`pause_unpaid_contracts()` moves `active` Contracts whose `charge_failed_at` is 24 hours old to `paused` and returns how many it paused.

#### Allocations of the charge

Each Period of the Movement gets one Allocation per non-zero category; together they add up exactly to the Breakdown total (and the Movement):

| Category | Amount |
| --- | --- |
| `third_party` | The settlement lines of the Period's Agreed pay, without the Holdback. |
| `platform_revenue` | `brand_fee` + `fixed_fee` + the Creator fee (`creator_fee`). |
| `processing` | The `processing_fee` line. |
| `tax` | The rest, so the Allocations add up to the Breakdown total. |

In USD the same rates are applied to the Agreed pay in USD cents (`base_pay` + `add_on` lines). The settlement lines are reused; zero amounts are skipped. The example of the three videos in the [Examples](#examples) gives 998.80 / 170.00 / 52.50 / 115.60 = 1,336.90 per Period.

#### Moving the dates

When a failed charge is paid, the dates move by the calendar days between the failure and the payment, counted in the business time zone: this Period and the uncharged Periods after it (the `bonus` included), `contracts.ends_on`, and `due_at` of their `pending` or `changes_requested` Deliverables. `contracts.starts_on` does not move, nor do Periods charged before.

#### Transfers to the Creator

`due_period_transfers()` returns the charged Periods whose money has not been transferred to the Creator's Payout account yet: `(period_id, amount_cents, stripe_account_id, charge_id)`. The amount, in MXN, is the settlement of the full `agreed_pay_cents` without subtracting the Holdback, which stays frozen in that account. `charge_id` is the `ch_…` of the charge Movement, and `stripe_account_id` is the active Payout account.

`record_period_transfer(period_id, movement)` returns `saved` or `already_saved`. It records one `transfer` Movement with `stripe_account_id` set from the Creator's Payout account even if that account is no longer active (the money already moved), keyed `period-transfer-<period id>`, and one `third_party`/`regular` Allocation.

### How a funded Period is validated

Only a `video` or `week` Period in `funded` can be validated. A real Period reaches `funded` when `confirm_period_charge` confirms its charge, which fills `creator_had_rfc` and `funded` together and calls `validate_period` right after; the 48 hours run from then. The local seed and the tests can also mark one `funded` with SQL.

`validate_period` runs in one transaction and locks the Period first:

- **`video`**: its Deliverable must be `approved` and `valid`. Pay is the agreed pay of the Period. The status of the Contract does not matter: a charged Period is settled even if the Contract ended.
- **`week`**: its last day must have passed (`business_date(now()) > ends_on`). A Deliverable counts if it is `submitted` and its Publication's `published_at` falls on or before `ends_on` in the business zone; it gets `validation = valid` with `validated_by` null. A Publication that is late for its own `due_at` but inside the week counts in full, and the Brand can still object to it with `late`. A `pending` Deliverable, or one published after `ends_on`, becomes `missed` and `invalid` with `invalid_reason` `not_published` or `published_late`, and is not paid. An `excused` Deliverable is left as it is and is not paid in this week.
- On success it sets `validated_at`, `validated_pay_cents`, `objection_deadline` = `validated_at` + 48 hours, moves the Period to `validated` and calls `issue_settlement`. Retries and simultaneous calls validate and issue only once.
- It answers `saved`, `not_found`, `already_validated` (the Period is `validated`, `objected` or `settled`), `not_funded`, `not_ready` (video not approved, or week not over) or `not_supported` (for a `bonus`).

**The exact rule for an incomplete week.** Let `valid` be the Deliverables of the Period with `validation = valid` and `status <> 'excused'`, and let `all` be **every** Deliverable of the Period, including `pending`, `missed` and `excused`:

```
validated_pay_cents = round(agreed_pay_cents * valid / all)   to the nearest cent
```

A week with none `valid`, or with no Deliverables, validates with `0`. In half time the same formula uses the Deliverables the half-time Contract has (15 a month instead of 30).

Example: a week with an agreed pay of MXN 1,400.00 and 7 Deliverables: 5 are valid (one of them published after its own `due_at` but inside the week), 1 stays `pending` and becomes `missed`, and 1 is `excused`. Only the 5 valid ones enter the numerator; all 7 enter the denominator:

| Agreed pay | Valid | All Deliverables | Pay |
| --- | --- | --- | --- |
| 140000 | 5 | 7 | `round(140000 * 5 / 7) = 100000` (MXN 1,000.00) |

`validate_ended_weeks()` would be what a scheduled task calls: it runs `validate_period` on every `funded` week whose last day passed, skips rows locked by another run, and returns how many it validated and how many failed. A Period that fails leaves a `WARNING` in the server log and does not stop the rest; the caller has to raise an alarm if `failed` is not 0. **Nothing calls it yet**: there is no schedule or route.

### `referral_bonuses`

A subtype of Obligation: the Referral bonus. Its `id` has no automatic value: it is the one in its `obligations` row.

How it works:

1. Each Creator has a referral link (`creators.referral_code`).
2. A Brand that signs up with that link is recorded (`brands.referred_by_creator_id`).
3. When that Brand pays its first validated Period, the bonus is created: a row here with its Obligation. It is not created at sign-up.
4. An Admin reviews it, and approves or rejects it.
5. Once approved, it is paid to the Creator's bank, through Stripe, with the platform's money.

| Column | Type | Note |
| --- | --- | --- |
| `obligation_kind` | `text` | Always `referral_bonus`. It only serves the composite foreign key to `obligations`. |
| `creator_id` | `uuid` | → `creators`. Who referred. |
| `brand_id` | `uuid` | → `brands`. Unique: a Brand gives a single bonus, only once. |
| `qualifying_period_id` | `uuid` | → `periods`. That Brand's first validated and paid Period, which is what creates the bonus. |
| `amount_cents` | `bigint` | In MXN. Copied from `rate_cards.referral_bonus_cents` when created. |
| `status` | `text` | `pending_review`, `approved` or `rejected`. |
| `reviewed_by` | `text?` | → `users`. The Admin who reviewed it. |
| `reviewed_at` | `timestamptz?` | |
| `rejection_reason` | `text?` | Only with `rejected`. |

Rules:

- **How it is paid.** With a `transfer` to the Creator's account and its `payout`, allocated to this Obligation with `category = platform_expense`. Never as points, balance or a discount.
- **Who it applies to.** Every Level.
- **It has no Breakdown.** It is a fixed amount, without fees.
- That the payment only leaves with `status = approved` is a rule of the application.

It is created like the other Obligations, with a single statement:

```sql
WITH o AS (
    -- 1. Create the Obligation; the database generates its id.
    INSERT INTO obligations (obligation_kind)
    VALUES ('referral_bonus')
    RETURNING id
)
-- 2. Create its pair with that same id.
INSERT INTO referral_bonuses (id, creator_id, brand_id, qualifying_period_id, amount_cents)
SELECT o.id, $1, $2, $3, $4
  FROM o;
```

## Breakdown

### `breakdowns` 🔒

Each Period has two Breakdowns: the one for the charge to the Brand and the one for the settlement to the Creator.

| Column | Type | Note |
| --- | --- | --- |
| `period_id` | `uuid` | → `periods` |
| `kind` | `text` | `charge` or `settlement`. |
| `currency` | `text` | `charge`: the contract's Charge currency. `settlement`: always MXN. |
| `total_cents` | `bigint` | What the Brand pays, or what the Creator receives. |
| `stripe_exchange_rate` | `numeric(18,10)?` | If the charge was in USD: the exchange rate that Stripe applied (`balance_transaction.exchange_rate`). |
| `stripe_balance_transaction_id` | `text?` | Where that exchange rate came from. |
| `fix_rate` | `numeric(18,10)?` | The DOF's FIX rate, for the Tax documents. |
| `fix_published_on` | `date?` | |
| `supersedes_id` | `uuid?` | → `breakdowns`. Filled in by a correction, for example after an Objection. Unique: a Breakdown is replaced only once. |

### `breakdown_lines` 🔒

One row per line of the Breakdown, with the rate that produced it and the result already rounded.

| Column | Type | Note |
| --- | --- | --- |
| `breakdown_id` | `uuid` | → `breakdowns` |
| `line_type` | `text` | → `breakdown_line_types`. A closed list: it only accepts the types in that catalog. |
| `rate` | `numeric(9,6)?` | Rate applied. |
| `base_cents` | `bigint?` | Amount it was applied to. |
| `amount_cents` | `bigint` | Signed: positive adds to the total, negative subtracts. |
| `position` | `int` | Order on screen and on the invoice. |

| Breakdown | `line_type` |
| --- | --- |
| Charge | `base_pay`, `add_on`, `fixed_fee`, `brand_fee`, `processing_fee`, `vat`, `holdback_discount` |
| Settlement | `validated_pay`, `vat`, `vat_withheld`, `creator_fee`, `creator_fee_vat`, `creator_fee_discount`, `holdback`, `unrecovered_processing_fee`, `refund_to_brand` |

In the charge, `base_pay` is the Base pay and `add_on` is what the Add-ons add. Both belong to the Creator, and together they make the Agreed pay, `periods.agreed_pay_cents`.

What each type means, whose money it is and whether it counts as revenue is in [`breakdown_line_types`](#breakdown_line_types), below.

### Calculating a Breakdown

Two database functions return the lines of a Breakdown without saving them:

- `charge_breakdown_lines(period_id, mxn_per_usd)`: the charge, in the Contract's Charge currency. `mxn_per_usd` is Stripe's direction (MXN per 1 USD) and is required for a USD Contract and forbidden for an MXN one. A `bonus` Period raises until views are recorded.
- `settlement_breakdown_lines(period_id, pay_cents)`: the settlement, always in MXN, from the validated pay.

`issue_settlement(period_id)` saves the settlement with the total of its lines. It inserts nothing if the current settlement already has the same `validated_pay` amount, and returns its id. When the amount changed, it creates a new Breakdown with `supersedes_id` pointing to the current one. It locks the Period so simultaneous calls issue once, and never touches the charge.

Every line is rounded to the nearest cent on its own, half away from zero, and keeps its rate and base. Lines of 0 are omitted, except `base_pay` in the charge and `validated_pay` in the settlement. `total_cents` is the sum of the lines.

The lines of the **charge**, in order:

- `base_pay` and `add_on` (one per Add-on, by `add_on_key`, with its rate): the Period's Agreed pay. The Contract's Add-ons and its Fixed fee are split among its Periods as [`accept_candidacy`](contracts.md#drawing-up-and-signing) does, accumulated to the end of the Period minus accumulated to its start: videos in Classic UGC, days of the Contract in Canvas, by `sequence`. With several Add-ons, the partial sums ordered by key are split so that the lines add up to the split of the total; over all Periods they equal each `contract_add_ons.amount_cents` and the Fixed fee.
- `fixed_fee`.
- `brand_fee`: its rate on the Agreed pay, not on the Fixed fee.
- `processing_fee`: its rate on everything before it, Fixed fee included, plus the whole fixed amount (MXN 3) in every Period.
- `vat`: its rate on everything before it.

In a USD Contract, the peso amounts (`base_pay`, each `add_on`, `fixed_fee` and the fixed processing amount) are converted to cents of USD with `mxn_per_usd` before the rates are applied.

The lines of the **settlement**, in order: `validated_pay`, `vat`, `vat_withheld`, `creator_fee`, `creator_fee_vat`, `holdback`. Deductions are negative and `base_cents` is positive. `vat_withheld` is 50% of the VAT with an RFC and 100% without; `creator_fee` uses `creator_fee_rate` or `creator_fee_rate_without_rfc`; `holdback` is `holdback_rate` of the validated pay. Both RFC decisions read `periods.creator_had_rfc`, which the charge fills with `funded`.

`creator_fee_discount`, `holdback_discount`, `unrecovered_processing_fee` and `refund_to_brand` are not calculated yet: nothing originates them.

### Example Breakdown

A Classic UGC video agreed at MXN 1,000, from a Creator with an RFC. The rates are examples: a Brand fee of 10%, a Creator fee of 7% and processing of 4.5% plus MXN 3.

Processing is what the platform charges the Brand to cover Stripe's fee for the card. What Stripe really charged is kept separately, in `money_movements.stripe_fee_cents`.

```mermaid
flowchart LR
    P["periods: video 1, agreed pay 1,000.00"] --> B1["breakdowns: charge, total 1,336.90"]
    P --> B2["breakdowns: settlement, total 998.80"]
    B1 --> L1["4 rows in breakdown_lines"]
    B2 --> L2["5 rows in breakdown_lines"]
```

The Period is a row in `periods`:

| `id` | `period_kind` | `sequence` | `agreed_pay_cents` |
| --- | --- | --- | --- |
| `P1` | `video` | 1 | 100000 |

That Period has two rows in `breakdowns`. The first says how much the Brand pays; the second, how much the Creator receives:

| `id` | `period_id` | `kind` | `currency` | `total_cents` |
| --- | --- | --- | --- | --- |
| `B1` | `P1` | `charge` | `MXN` | 133690 |
| `B2` | `P1` | `settlement` | `MXN` | 99880 |

Each Breakdown has its lines in `breakdown_lines`. The ones of the charge (`B1`):

| `breakdown_id` | `position` | `line_type` | `rate` | `base_cents` | `amount_cents` | In pesos |
| --- | --- | --- | --- | --- | --- | --- |
| `B1` | 1 | `base_pay` | | | 100000 | 1,000.00 |
| `B1` | 2 | `brand_fee` | 0.100000 | 100000 | 10000 | 100.00 |
| `B1` | 3 | `processing_fee` | 0.045000 | 110000 | 5250 | 52.50 (49.50 plus a fixed 3.00) |
| `B1` | 4 | `vat` | 0.160000 | 115250 | 18440 | 184.40 |
| | | | | **Total** | **133690** | **1,336.90** |

The ones of the settlement (`B2`). Negative lines subtract:

| `breakdown_id` | `position` | `line_type` | `rate` | `base_cents` | `amount_cents` | In pesos |
| --- | --- | --- | --- | --- | --- | --- |
| `B2` | 1 | `validated_pay` | | | 100000 | 1,000.00 |
| `B2` | 2 | `vat` | 0.160000 | 100000 | 16000 | 160.00 |
| `B2` | 3 | `vat_withheld` | 0.500000 | 16000 | -8000 | -80.00 |
| `B2` | 4 | `creator_fee` | 0.070000 | 100000 | -7000 | -70.00 |
| `B2` | 5 | `creator_fee_vat` | 0.160000 | 7000 | -1120 | -11.20 |
| | | | | **Total** | **99880** | **998.80** |

They are lines and not fixed columns because each Breakdown stores only the concepts that apply to it, a new concept is one more row in `breakdown_line_types`, and each line keeps the rate and the base that produced it. The cost: the database does not guarantee that `total_cents` matches the sum of the lines.

Why two Breakdowns. The charge and the settlement happen at different times (the charge when signing; the settlement after validating) and have different concepts. The settlement can also be corrected after an Objection with a new Breakdown that points to the previous one (`supersedes_id`), without touching the charge's.

### Adding up lines

Lines are the natural shape for a `SUM ... GROUP BY`: each concept is a row with its type, so grouping by `line_type` does not need to know which columns exist. For example, what the platform should have earned in fees each month:

```sql
SELECT date_trunc('month', p.starts_on::timestamp)::date AS month,
       b.currency,
       l.line_type,
       SUM(abs(l.amount_cents))       AS total_cents
  FROM breakdown_lines l
  JOIN current_breakdowns b ON b.id = l.breakdown_id  -- current Breakdowns only
  JOIN periods            p ON p.id = b.period_id
 WHERE l.line_type IN ('brand_fee', 'creator_fee')
 GROUP BY 1, 2, 3;
```

Three things to watch when adding up:

- **Replaced Breakdowns.** A correction leaves the old Breakdown in the table. If it is not discarded, it is counted twice. That is why reports read from the `current_breakdowns` view, described below, and never from `breakdowns`.
- **Currency.** The charge Breakdown can be in USD. Always group by `currency`; never add cents of different currencies.
- **Sign.** In the settlement, what is deducted from the Creator is negative. `creator_fee` is platform revenue, but it is stored as `-7000`. The `breakdown_line_types` catalog, below, solves it.

The Breakdown says how much it should be. To know how much money really moved, add up `money_movements` and `movement_allocations`, not the lines.

### The `current_breakdowns` view

It returns only the current Breakdowns: the ones that no correction has replaced. It has the same columns as `breakdowns`. It stores no data; it is a query with a name.

Example. An Objection cancels the video of Period `P1` and a new settlement is issued, `B3`, which replaces `B2`:

| `id` | `kind` | `total_cents` | `supersedes_id` | Is it in `current_breakdowns`? |
| --- | --- | --- | --- | --- |
| `B1` | `charge` | 133690 | | Yes |
| `B2` | `settlement` | 99880 | | No: `B3` replaces it |
| `B3` | `settlement` | 0 | `B2` | Yes |

`B2` stays in `breakdowns` as history, but it is no longer part of any sum.

A unique index on `supersedes_id` prevents two corrections from pointing to the same Breakdown; without it, both would appear as current. Another partial unique index leaves only one first Breakdown per Period and kind (`period_id, kind` where `supersedes_id IS NULL`). The view uses `security_invoker`, so each person only sees their own Breakdowns.

### `breakdown_line_types`

The catalog of line types: for each one, it says whose money it is and whether it counts as platform revenue. `breakdown_lines.line_type` is a foreign key to this table.

| Column | Type | Note |
| --- | --- | --- |
| `key` | `text` | Primary key. It is the value of `breakdown_lines.line_type`. |
| `name` | `text` | Name shown on screen and on the invoice. Stored in Spanish. |
| `beneficiary` | `text` | Whose money it is: `creator`, `platform`, `processor` (Stripe), `tax` (SAT) or `brand`. |
| `platform_revenue_sign` | `smallint` | `1` adds to platform revenue, `-1` adds it with the sign inverted, `0` is not revenue. |

The rows are inserted by the migration, not from the admin panel. `beneficiary` and `platform_revenue_sign` also apply to the lines already stored: changing them in a row changes past revenue reports.

The rows of the catalog:

| `key` | Meaning | `beneficiary` | `platform_revenue_sign` |
| --- | --- | --- | --- |
| `base_pay` | Base pay | `creator` | 0 |
| `add_on` | Add-on | `creator` | 0 |
| `fixed_fee` | Fixed fee | `platform` | 1 |
| `brand_fee` | Brand fee | `platform` | 1 |
| `processing_fee` | Processing | `processor` | 0 |
| `vat` | VAT | `tax` | 0 |
| `validated_pay` | Validated pay | `creator` | 0 |
| `vat_withheld` | VAT withheld | `tax` | 0 |
| `creator_fee` | Creator fee | `platform` | -1 |
| `creator_fee_vat` | VAT on the fee | `tax` | 0 |
| `creator_fee_discount` | Ambassador discount | `platform` | -1 |
| `holdback` | 10% Holdback | `creator` | 0 |
| `unrecovered_processing_fee` | Unrecovered processing | `processor` | 0 |
| `refund_to_brand` | Refund to the Brand | `brand` | 0 |
| `holdback_discount` | Holdback discount | `brand` | 0 |

Why `-1` in the settlement lines. The settlement is written from the Creator's side: their fee appears as `-7000` because it is subtracted from them. For the platform those same 7000 are revenue, so they are multiplied by `-1`. The Ambassador discount works the other way round: it adds to the Creator and subtracts from the platform.

**How it looks with the example.** The same nine lines of the [Example Breakdown](#example-breakdown), joined with the catalog. The last column is `amount_cents × platform_revenue_sign`:

| Breakdown | `line_type` | `beneficiary` | `amount_cents` | Sign | Platform revenue |
| --- | --- | --- | --- | --- | --- |
| `B1` | `base_pay` | `creator` | 100000 | 0 | 0 |
| `B1` | `brand_fee` | `platform` | 10000 | 1 | 10000 |
| `B1` | `processing_fee` | `processor` | 5250 | 0 | 0 |
| `B1` | `vat` | `tax` | 18440 | 0 | 0 |
| `B2` | `validated_pay` | `creator` | 100000 | 0 | 0 |
| `B2` | `vat` | `tax` | 16000 | 0 | 0 |
| `B2` | `vat_withheld` | `tax` | -8000 | 0 | 0 |
| `B2` | `creator_fee` | `platform` | -7000 | -1 | 7000 |
| `B2` | `creator_fee_vat` | `tax` | -1120 | 0 | 0 |
| | | | | **Total** | **17000** |

The platform earns MXN 170.00 for that video: 100.00 of Brand fee and 70.00 of Creator fee. The 52.50 of processing do not count: they are charged to cover Stripe's fee. The query no longer lists line types or worries about the sign:

```sql
SELECT SUM(l.amount_cents * t.platform_revenue_sign) AS platform_revenue_cents
  FROM breakdown_lines l
  JOIN breakdown_line_types t ON t.key = l.line_type
  JOIN current_breakdowns   b ON b.id  = l.breakdown_id
 WHERE b.period_id = 'P1';
-- 17000
```

If the Objection in the view's example cancels the video, `B2` stops counting and the same query gives 10000: the platform keeps the Brand fee, but no longer charges the Creator fee.

**The Add-on belongs to the Creator:**

- Its amount is its percentage applied to the Contract's total Base pay (`contract_add_ons.amount_cents`).
- It goes into `periods.agreed_pay_cents` and into the settlement, split among the Contract's Periods. If a video is not validated, its share of the Add-on is not paid either.
- In `movement_allocations` it is `third_party`. In the charge Breakdown it keeps its own line, `add_on`, so that the Brand sees how much it pays for each thing.
- The Fees, the VAT and the Holdback are calculated on the Agreed pay, which already includes it.

The same video of the [Example Breakdown](#example-breakdown), without and with a 20% Add-on:

| | Without the Add-on | With the Add-on (+20%) |
| --- | --- | --- |
| Base pay (`base_pay`) | 1,000.00 | 1,000.00 |
| Add-on (`add_on`) | | 200.00 |
| Brand fee, 10% | 100.00 | 120.00 |
| **The Brand pays**, with processing and VAT | **1,336.90** | **1,603.58** |
| Creator fee, 7% | 70.00 | 84.00 |
| **The Creator receives**, with VAT and withholding | **998.80** | **1,198.56** |

**Unrecovered processing** (`unrecovered_processing_fee`) is the Stripe fee that does not come back when money is returned to the Brand:

- **How much.** The part of the original charge's `money_movements.stripe_fee_cents` that corresponds to what was returned. If Stripe charged 90.00 for a 3-video Contract and one is returned, it is 30.00.
- **Where it comes from.** From what the Creator who failed to deliver still has to receive in the same Contract: the pay of their other Periods and their Holdback. The line goes in the settlement of the Period it is deducted from.
- **If nothing is left,** the platform absorbs it and no line is written. It is not taken from other Contracts and does not become the Creator's debt.

**What counts as platform revenue:**

- **It is revenue:** both fees and the fixed fee.
- **It is not revenue:** the Creator's pay, with its Add-ons (`base_pay`, `add_on`); the VAT (`vat`, `vat_withheld`, `creator_fee_vat`), which belongs to the SAT; or processing (`processing_fee`, `unrecovered_processing_fee`), which covers Stripe's fee.

Allocations follow the same rule with `movement_allocations.category`. That way, the reports that come from the Breakdowns match the ones that come from the Movements.

Processing is charged to cover Stripe's fee, but they are not the same number. What Stripe really charged is in `money_movements.stripe_fee_cents`.

## Movements and allocations

### `money_movements`

A one-to-one mirror of Stripe's objects, including subscription charges. It does not point to any Obligation: the split is in `movement_allocations`.

| Column | Type | Note |
| --- | --- | --- |
| `kind` | `text` | `charge`, `transfer`, `transfer_reversal`, `refund`, `payout`, `chargeback`. |
| `amount_cents` | `bigint` | Always positive; `kind` says which way it goes. |
| `currency` | `text` | Currency of the Stripe object. |
| `settlement_amount_cents` | `bigint?` | If Stripe converted: the MXN amount that reached the balance. |
| `exchange_rate` | `numeric(18,10)?` | The one in Stripe's balance transaction. |
| `stripe_fee_cents` | `bigint?` | Stripe's fee for that movement. |
| `stripe_account_id` | `text?` | Connected account where it happened; null if it was in the platform's account. |
| `status` | `text` | `pending`, `succeeded`, `failed`. |
| `stripe_object_id` | `text` | Unique. ID of the Stripe object: the Charge (`ch_…`) for a charge, the Transfer (`tr_…`) for a transfer, etc. |
| `stripe_payment_intent_id` | `text?` | Only in `kind = charge`: the PaymentIntent (`pi_…`) that originated the charge. |
| `stripe_balance_transaction_id` | `text?` | To reconcile row by row. |
| `idempotency_key` | `text` | Unique. Stripe purges its own after 24 hours. |
| `reverses_movement_id` | `uuid?` | → `money_movements` |
| `occurred_at` | `timestamptz?` | The instant it happened. Filled in with the Stripe object's `created`, not with the time the event arrived. |
| `occurred_on` | `date?` | The day it happened, in the business time zone. A generated column: the database calculates it with `business_date(occurred_at)` and nobody writes it. "A Movement's month" is the month of this column. |

Amounts and references are never edited. A refund, a reversal or a correction is always a new Movement that points to the original with `reverses_movement_id`.

The only column that changes is `status`, which goes from `pending` to its final state. It is not a correction: it is the same Stripe object finishing its processing. A charge starts as `pending` and Stripe says later whether it went through or failed. Only a refund can change once more, from `succeeded` to `failed`: the bank can return the money after Stripe reported it as sent. Each event is stored in `stripe_webhook_events`, so the history of states is not lost.

Two more rules:

- A `CHECK` (`money_movements_succeeded_has_date`) requires a `succeeded` Movement to have `occurred_at`. Without a date it would disappear from any monthly report.
- Monthly reports filter by `occurred_on`, which has an index: `occurred_on >= '2026-11-01' AND occurred_on < '2026-12-01'`.

### How it fits Stripe Connect

The schema is designed for the Stripe Connect model called "separate charges and transfers", with manual payouts:

| Step | Stripe object | `money_movements.kind` | `stripe_account_id` |
| --- | --- | --- | --- |
| The Brand pays with its card. | Charge, in the platform's account | `charge` | null |
| The Creator's money goes to their connected account and is frozen there. | Transfer | `transfer` | the Creator's account |
| It is released to their bank. | Payout | `payout` | the Creator's account |
| Money is returned to the Brand. | Transfer reversal and Refund | `transfer_reversal`, `refund` | |

The platform keeps its fees by transferring less than it charged; that is why the Allocations separate what belongs to the Creator (`third_party`) from what belongs to the platform (`platform_revenue`), to Stripe (`processing`) and to the SAT (`tax`).

With manual payouts, Stripe lets the money stay in the connected account for up to 90 days in Mexico. The limit in `periods.frozen_until_limit`, 80 days, fits inside.

The Creator's connected account and its state (whether they can receive transfers and payouts) are in [`creator_payout_accounts`](identity.md#creator_payout_accounts).

### `movement_allocations` 🔒

The part of a Movement that belongs to an Obligation.

| Column | Type | Note |
| --- | --- | --- |
| `movement_id` | `uuid` | → `money_movements`. Unique together with `obligation_id`, `category` and `purpose`. |
| `obligation_id` | `uuid` | → `obligations` |
| `amount_cents` | `bigint` | In the Movement's currency. |
| `category` | `text` | Whose part it is: `third_party` (the Creator's money, with their Add-ons), `platform_revenue` (fees, fixed fee and subscription), `processing` (processing, which covers Stripe's fee), `tax` (VAT that the platform charges or withholds and hands to the SAT) or `platform_expense` (the platform's money going out: the Referral bonus). Only `platform_revenue` is platform revenue. |
| `purpose` | `text` | `regular` or `holdback`. It tells the Holdback payment apart. |

Rule: the Allocations of a Movement never add up to more than its amount. A trigger, described below, applies it.

### Trigger: Allocations never exceed the Movement

This rule is not in the application's code: Postgres applies it every time a row is inserted into `movement_allocations`.

**What it protects.** A charge of MXN 4,010.70 for a 3-video Contract is split into Allocations for Periods 1, 2 and 3. If a mistake allocated MXN 4,100, the reports would say that more money came in than Stripe charged. The trigger rejects the Allocation that would push the sum over.

**Why in the database.** It is money, and the rule has to hold even if another service, a correction script or someone in `psql` inserts the row. A `CHECK` does not help: it only sees the row being inserted, and here all the rows of the same Movement have to be added up.

**What happens when an Allocation is inserted:**

```mermaid
flowchart TD
    A["INSERT into movement_allocations"] --> B["Lock the Movement's row"]
    B --> C["Add up the Allocations that Movement already has"]
    C --> D{"Is what is allocated plus the new row above the amount?"}
    D -- "no" --> E["The row is inserted"]
    D -- "yes" --> F["Error 23514: movement_allocations_within_movement"]
```

The lock in the first step is there for concurrency. If two transactions insert Allocations of the same Movement at the same time, the second waits for the first to finish and sees its rows when adding up. Without the lock, both could pass the check and together exceed the amount.

**How the application sees it.** The `INSERT` fails with SQLSTATE `23514` and the constraint name `movement_allocations_within_movement`. The SQL is in the [movements migration](../../migrations/20261223184008_money_movements_and_tax_documents.sql), in `enforce_allocations_within_movement()`.

**What it does not cover:**

- It only runs on `INSERT`. The table is immutable (🔒), so there is no `UPDATE` or `DELETE` to watch; if they were allowed some day, the trigger would have to cover them too.
- It does not require the Movement to be fully allocated. Part of the amount can stay unallocated.
- It accepts negative amounts, which would leave room for the others to add up to more than the Movement.
- It does not compare currencies: the Allocation's `amount_cents` is in the Movement's currency by definition.

### `stripe_webhook_events` 🔒

| Column | Type | Note |
| --- | --- | --- |
| `stripe_event_id` | `text` | Primary key. Prevents processing an event twice. |
| `type` | `text` | |
| `payload` | `jsonb` | |
| `received_at` | `timestamptz` | |
| `processed_at` | `timestamptz?` | The only column that is updated. |

### Examples

**Classic UGC of 3 videos at MXN 1,000.** One charge when signing, split among three `video` Periods:

| Movement | Allocations |
| --- | --- |
| `charge` of 4,010.70, the total with fees and VAT | Period 1, with the amounts of the [Example Breakdown](#example-breakdown): 998.80 as `third_party`, 170.00 as `platform_revenue` (both fees), 52.50 as `processing` and 115.60 as `tax`. They add up to 1,336.90. The same for Periods 2 and 3. |
| 3 × `transfer` to the Creator's account | One per Period. |
| `payout` on Monday | Period 1 (its video was approved on Saturday and 48 hours passed). |
| `payout` on Thursday | Periods 2 and 3, if they were approved together: a single payout with two Allocations. |

**A new Creator who abandons in week 6.** The Holdback of weeks 2 to 5 goes to the Brand as a discount in the replacement's first week. The platform keeps nothing:

| Movement | Allocations |
| --- | --- |
| `transfer_reversal` from the account of the Creator who abandoned | Their Periods 2, 3, 4 and 5, with `purpose = holdback`. |
| `charge` for the first week of the Replacement, lower because of the discount | Period 1 of the Replacement Contract. |
| `transfer` to the replacement Creator, for their full pay | The same Period 1. |

In that week's charge Breakdown, the discount is a negative `holdback_discount` line: the Brand pays less, and the replacement Creator is paid in full because the difference comes from what was reversed from the other Creator.

If there is no Replacement, there is no week to discount: the Holdback is refunded to the Brand's card, with a `refund`.

**Referral bonus.** Ana referred Café Lupita, which has paid its first validated Period. An Admin approves a bonus of MXN 500:

| Movement | Allocations |
| --- | --- |
| `transfer` of 500.00 to Ana's account | The Referral bonus, as `platform_expense`. |
| `payout` of 500.00 to their bank | The same bonus. |

There is no `charge`: the money comes from the platform's balance, not from a Brand.

**Subscription.** One `charge` with two Allocations to the Subscription charge: the price without VAT as `platform_revenue` and its VAT (`subscription_charges.tax_cents`) as `tax`.

## Tax documents

The invoicing provider that will issue them is still missing.

### `tax_documents`

| Column | Type | Note |
| --- | --- | --- |
| `kind` | `text` | `brand_fee_invoice`, `third_party_invoice`, `subscription_invoice`, `withholding_certificate`. |
| `obligation_id` | `uuid?` | → `obligations`. For invoices: the Period or the Subscription charge. |
| `creator_id` | `uuid?` | → `creators`. Recipient of the Withholding certificate, or issuer in the invoice on behalf of third parties. |
| `fiscal_year`, `fiscal_month` | `int?` | Only in the Withholding certificate. They are the year and month of `service_paid_on` in its lines. `CHECK`: `fiscal_month` between 1 and 12. |
| `brand_id` | `uuid?` | → `brands`. Recipient of the invoices to the Brand. |
| `fiscal_folio` | `text` | Unique. The SAT's folio. |
| `provider` | `text` | |
| `provider_document_id` | `text` | |
| `xml_file_key`, `pdf_file_key` | `text` | |
| `total_cents` | `bigint` | |
| `currency` | `text` | The Withholding certificate is always in MXN: the format has no currency field. |
| `fx_rate` | `numeric(18,10)?` | In invoices that are not in MXN. |
| `status` | `text` | `issued`, `cancellation_requested` or `cancelled`. `cancellation_requested`: cancellation was requested from the SAT and the recipient still has to accept. |
| `replaces_tax_document_id` | `uuid?` | → `tax_documents` |
| `relation_type` | `text?` | The SAT's relation code when it replaces another. |
| `issued_at` | `timestamptz` | Instant of issue. The local time that the CFDI (the Mexican electronic invoice) asks for is calculated when issuing and stays in the XML. |

`CHECK` by type:

- Withholding certificate: has `creator_id`, `fiscal_year` and `fiscal_month`, and no `obligation_id`.
- The others: have `obligation_id`.

Partial unique index: a single current Withholding certificate per Creator and month.

### `tax_document_lines` 🔒

One row per operation inside the Withholding certificate. It mirrors the service details of the SAT's complement.

| Column | Type | Note |
| --- | --- | --- |
| `tax_document_id` | `uuid` | → `tax_documents` |
| `period_id` | `uuid` | → `periods` |
| `service_paid_on` | `date` | The day the Brand paid: the `occurred_on` of the `charge` Movement, copied when issuing. It defines the month of the certificate. |
| `service_type` | `text` | Code from the SAT catalog. |
| `payment_method` | `text` | Code from the SAT catalog. |
| `price_ex_vat_cents` | `bigint` | |
| `vat_rate` | `numeric(9,6)` | `0.160000`. |
| `vat_cents` | `bigint` | |
| `commission_rate` | `numeric(9,6)` | The SAT asks for 3 decimals: `0.070`. |
| `commission_cents` | `bigint` | |
| `vat_withheld_rate` | `numeric(9,6)` | `0.500000` with an RFC or `1.000000` without one. |
| `vat_withheld_cents` | `bigint` | Calculated per line, not on the month's total. |
| `creator_had_rfc` | `boolean` | How it was when charging; it decides whether 50% or 100% is withheld. |
| `foreign_account` | `boolean` | Whether the payment went to a foreign account (100% withheld). |

The certificate's totals are the sum of its lines and are not recalculated. The SAT's precision: totals with 2 decimals; amounts in the complement up to 6; rates with 6; fee percentage with 3. Cents in `bigint` are enough.

## Ambassadors

| Table | What it stores | Main columns |
| --- | --- | --- |
| `ambassador_videos` | Videos that promote the platform. | `creator_id`, `month`, `video_asset_id`, `published_url?`, `status` (`submitted`, `approved`, `rejected`), `reviewed_by?` |
| `ambassador_months` | The discount earned in a month. | `creator_id`, `month` (unique together), `rate_card_id`, `cap_cents` (MXN, copied from the Rate card), `earned_at` |
| `ambassador_discount_uses` 🔒 | Each time the discount was applied. | `ambassador_month_id`, `breakdown_id`, `amount_cents` |

Rules:

- `month` is a `date` with the first day of the month (`CHECK`: the day is 1). A video's month comes from `business_date()` of the instant it was approved.
- The `ambassador_months` row is created when the Creator reaches 2 approved videos in the month.
- The discount appears in the settlement Breakdown as a `creator_fee_discount` line, and applies to the Periods whose `starts_on` falls in that month.
- The sum of uses never exceeds the cap or the month's fee, and what is left does not carry over.
