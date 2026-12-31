# User journeys

Part of the [database design](README.md). This file follows each type of user through the platform, step by step, and says which tables change at each step.

There are three journeys, one per type of user:

- [Creator](#creator): from signing up to getting paid.
- [Brand](#brand): from signing up to receiving videos.
- [Admin](#admin): what the platform's team does.

The three meet at the Contract: the Brand draws it up, the Creator fulfils it and the Admin steps in when something goes wrong.

## What is implemented

The tables of the three journeys exist. With the API you can already:

- sign in and accept the terms (step 1 of all three);
- create and edit the Creator's profile, with their niches, social accounts, onboarding answers, private details, portfolio videos and test videos (step 2);
- save and read their Tax data, and open, read and refresh their Payout account (step 3);
- submit the profile for review, and approve or reject it as an Admin (step 4), also from the screens: the end of `/onboarding?role=creator` and `/admin/creators`;
- create a Brand, list one's own, and edit its data, its onboarding step and its onboarding answers, and propose and create its first Campaign as a draft (part of the Brand's step 2);
- create more Campaigns as drafts, list, read and edit them, read the current Rate card, and publish, close and archive Campaigns (the Brand's step 5; publishing [does not need a Subscription or a card yet](contracts.md#status-of-a-campaign));
- list the open Campaigns that a Creator's Level reaches, apply to one with a Price, and list one's own Candidacies (the Creator's steps 5 and 6, without answering Invitations);
- accept a Price, which draws up the Contract, and list, read and [sign](contracts.md#drawing-up-and-signing) Contracts (step 7 of both). The last signature of a Classic UGC Contract [charges the Brand](money.md#charging-a-period); a Brand can also pay a charge that failed. Canvas weeks are charged by an operation that nothing runs on a schedule yet;
- read the Deliverables and the Periods of a Contract, upload the Versions of its Classic UGC Deliverables and decide them, record the Publications of its Canvas Deliverables, and read a Creator's Payouts and referred Brands (part of the Creator's steps 8 and 9; the database records the charge and the transfer to the Payout account, while Payouts to the bank are still missing);
- object to a validated Period, and resolve the Objection as an Admin (part of the Brand's step 8). Approving a funded video validates its Period, and resolving a won Objection recalculates the validated pay and issues a new settlement Breakdown; a real Period reaches `funded` when its charge is confirmed, and `validate_ended_weeks` is not called by any schedule yet, so real weeks are not validated by themselves;
- read the Plans and their prices, without signing in, save the Brand's card, and subscribe to a Plan, pause it, resume it or stop its renewal (the Brand's steps 2 and 3, without Tax documents).

The rest is pending. The current campaign and submission screens use [other tables](README.md#tables-behind-the-current-screens) and do not follow these journeys. The detail by route is in [endpoints.md](../api/endpoints.md).

## Creator

```mermaid
flowchart TD
    A["1. Signs in"] --> B["2. Builds their profile"]
    B --> C["3. Tax data and Payout account"]
    C --> D["4. Submits for review"]
    D --> E{"An Admin verifies"}
    E -- "approved" --> F["5. Looks for Campaigns"]
    E -- "rejected" --> B
    F --> G["6. Applies or answers an Invitation"]
    G --> H["7. Signs the Contract"]
    H --> I["8. Delivers videos"]
    I --> J["9. Gets paid"]
    J --> F
    I -.-> K["Reports a Justified day"]
    I -.-> L["Receives a Warning and appeals"]
    F -.-> M["Records Ambassador videos"]
    F -.-> N["Refers a Brand"]
```

| Step | What they do | Tables that change |
| --- | --- | --- |
| 1. Signs in | Signs in with Google, Apple or an email code, and accepts the terms. | `users`, `terms_acceptances` |
| 2. Builds their profile | Says what they want the platform for and which plan interests them, chooses their username and fills in country, tagline, bio, niches, social accounts and portfolio. Records their test video with a sample brief, or enters with the academy certificate. | `creators` (`status = onboarding`), `creator_onboarding_answers`, `creator_private_details`, `creator_niches`, `social_accounts`, `portfolio_videos`, `creator_test_videos` |
| 3. Tax data and Payout account | Gives their RFC (optional) and opens their Payout account in Stripe, where their bank account number (CLABE) lives. | `creator_tax_profiles`, `creators.has_rfc`, `creator_payout_accounts` |
| 4. Submits for review | Submits once they have a complete profile, an identity [validated through the Payout account](identity.md#verification) and a test video (or the academy certificate). An Admin reviews the profile and the video, and approves or rejects them. If rejected, they read why, go back to building their profile and can submit again. | `creators.status → in_review`. When approved: `→ active`, the first row of `creator_level_changes` (`reason = initial`, Bronze) and `creator_test_videos.reviewed_by`. When rejected: `→ onboarding` and `creator_private_details.review_note`. |
| 5. Looks for Campaigns | Sees the open Campaigns whose minimum Level they meet. | Only reads `campaigns` |
| 6. Applies or answers | Applies, or answers an Invitation, with an amount they choose inside the band of their Level. That amount is what they get paid if the Brand accepts them; there is no counteroffer. | `candidacies` (`proposed_amount_cents`) |
| 7. Signs the Contract | Signs the document that was drawn up when the Brand accepted. The second signature of the two starts the Contract. | `document_signers`, `signed_documents`, `contracts.status → active`, `candidacies.status → contracted`, and the dates of `periods` and `deliverables` |
| 8. Delivers videos | Classic UGC: uploads each video and its rounds of changes. Canvas: records each publication and the system reads its views. | Classic: `deliverable_versions`, `deliverables`. Canvas: `publications`, `view_readings`, `deliverables` |
| 9. Gets paid | Each Period is released 48 hours after it is validated and reaches their bank. They receive their Withholding certificate every month. | `periods`, `breakdowns`, `money_movements`, `movement_allocations`, `tax_documents`, `tax_document_lines` |
| Justified day | Reports that they cannot deliver for health or another justified cause, with evidence if it is more than 2 days. | `justified_days`. If accepted: `periods` and `contracts.ends_on` move, and the Deliverable becomes `excused`. |
| Warning and Appeal | Receives a Warning for a breach and has 5 days to appeal. | `warnings`, `appeals`, and `creator_level_changes` if the Warning lowers their Level |
| Ambassador | Records 2 approved videos in the month promoting the platform and earns a discount on their fees. | `ambassador_videos`, `ambassador_months`; the discount is recorded in `ambassador_discount_uses` when they are paid |
| Refers a Brand | Shares their referral link. If a Brand signs up with it and pays its first validated Period, the Creator earns a bonus, only once per Brand. | `brands.referred_by_creator_id`; later `referral_bonuses` with its row in `obligations`, `money_movements`, `movement_allocations` |
| Monthly review | Their Level is reviewed every month without them doing anything. | `creator_level_changes` (`reason = monthly_review`), `creators.level` |

## Brand

```mermaid
flowchart TD
    A["1. Signs in"] --> B["2. Brand onboarding"]
    B --> C["3. Chooses a Plan and pays the Subscription"]
    C --> D["4. Invites its team"]
    C --> E["5. Publishes a Campaign"]
    E --> F["6. Receives Applications or invites Creators"]
    F --> G["7. Signs the Contract and pays"]
    G --> H["8. Reviews the Deliverables"]
    H -- "approves" --> I["9. Rates the Creator"]
    H -- "objects" --> J["Opens an Objection"]
    J --> I
    H -.-> K["The Creator does not deliver: Replacement"]
```

| Step | What it does | Tables that change |
| --- | --- | --- |
| 1. Signs in | Same as the Creator. If it came through a Creator's referral link, that is recorded when the Brand is created (`brands.referred_by_creator_id`). | `users`, `terms_acceptances` |
| 2. Onboarding | Sets up the Brand in [7 steps](#the-7-steps-of-the-brand-onboarding): Goal, Experience, Target, Website, Research, Plan and Build. The last one leaves its first Campaign as a draft. Separately it registers its card, needed to publish a Campaign and to hire, and its Tax data. Whoever creates it becomes the owner. | `brands` (`status = onboarding`, `onboarding_step`; when finished, `status → active`), `brand_onboarding_answers`, `campaigns` (`status = draft`), `campaign_add_ons`, `brand_members` with the owner role, `brand_tax_profiles`, `brands.stripe_customer_id` |
| 3. Plan and Subscription | Chooses Basic, Growth or Scale for 1, 6 or 12 months. With a free trial, the Subscription starts in `trialing`. | `subscriptions`, `subscription_charges` with its row in `obligations`, `money_movements`, `movement_allocations`, `tax_documents` (`subscription_invoice`) |
| 4. Invites its team | Invites people by email with a Role, up to the Plan's limit. Each one becomes a Member on accepting. | `brand_member_invitations`, `brand_members` |
| 5. Publishes a Campaign | Writes the brief, the requirements, the minimum Level, the Add-ons and how many Creators it is looking for. The rate comes prefilled with the Level's standard price; the Brand cannot go below the floor and only goes up with the Brand bonus. | `campaigns`, `campaign_add_ons` |
| 6. Chooses Creators | Accepts Applications or sends Invitations, up to the Plan's daily limit. It sees the amount that each Creator chose and accepts it or not, with no counteroffer. | `candidacies` |
| 7. Signs and pays | Accepting the Price creates the Contract with what was agreed, copied from the Candidacy (the amount the Creator chose), the Campaign and the Rate card. The Brand signs it. When both sides have signed, the Brand is charged: Classic UGC one charge for all its videos, Canvas one per week on its first day ([money.md](money.md#charging-a-period)). Confirming the charge leaves the Periods `funded`. | `contracts` and its `*_terms`, `contract_add_ons`, `signed_documents`, `periods`, `deliverables`, `period_charge_attempts`, `breakdowns`, `money_movements`, `movement_allocations`, `tax_documents` (`brand_fee_invoice`). |
| 8. Reviews the Deliverables | Approves each video or asks for changes. Approving a `funded` video validates its Period and opens 48 hours to object; a `week` validates when its last day passes. It has 48 hours to object to a validated Period, including the View bonus. | `deliverable_versions.decision`, `deliverables`, `periods`, `breakdowns` (the settlement). Objection: `objections`, `objection_deliverables` |
| 9. Rates | Rates the Creator at the end of the Contract. | `reviews` |
| Replacement | If the Creator abandons, a new Contract is drawn up with another one, and the first one's Holdback is discounted to the Brand in the replacement's first week. | `contracts.replaces_contract_id`, `money_movements` (`transfer_reversal`), `breakdown_lines` (`holdback_discount`) |

### The 7 steps of the Brand onboarding

The API already saves the step, the Brand's data and the answers, which go in [`brand_onboarding_answers`](identity.md#brand_onboarding_answers). It also proposes the first Campaign and creates it. Reading the link is pending. The routes are in [endpoints.md](../api/endpoints.md#brand-onboarding).

| Step | What it asks or shows | Fields | Required | Route |
| --- | --- | --- | --- | --- |
| `goal` | Where will you use the videos? | `goal`, one of: `paid_ads` (in paid ads), `own_channels` (on the Brand's own social accounts or website), `creator_posts` (the Creators publish them), `not_sure` | Yes | `PATCH .../onboarding` |
| `experience` | Have you worked with creators before? | `experience`, one of: `none` (never), `some` (a few times), `regular` (often) | Yes | `PATCH .../onboarding` |
| `target` | Who do you want to sell to? | `target_age_ranges`, one or more of: `18_24`, `25_34`, `35_44`, `45_54`, `55_plus`. `target_description`, up to 300 characters | Yes, both | `PATCH .../onboarding` |
| `website` | The Brand's link. The AI reads the page and proposes its data. | `website_url` | No | `POST .../onboarding/research` |
| `research` | What was found, for the Brand to correct and confirm. Without a link, or if the reading fails, it fills it in by hand. | `name`, `website_url`, `category` and `description` (up to 500 characters), in `brands` | No | `PATCH /api/v1/brands/{brandId}` |
| `plan` | A proposal for the first Campaign, with its estimated budget. The Brand can change it. | `kind`, `slots`, `min_level`, `add_on_keys` | Yes | `GET .../onboarding/plan` |
| `build` | Creates that Campaign as a draft, with a title and a brief written by the AI. | The ones of `plan`. Creates a row in `campaigns` | Yes | `POST .../onboarding/build` |

The `plan` step is the proposal for a Campaign. It is not the **Plan** of the Subscription, which is chosen in step 3 of the journey.

**The screen.** `/onboarding?role=brand` asks for these steps once signed in. It first creates the Brand with its name, its country and, optionally, a referral code, because every answer belongs to a Brand. `plan` and `build` are one place: the Brand changes the proposal, the API recalculates the budget, and one button creates the draft. The answers stay there, folded, to go back and change them. A new `goal` or `experience` discards what the Brand had changed in the proposal; the other answers do not. Then it shows the draft, with a link to check it and publish it in the Campaigns screen. After a reload the page only says that the Brand is already set up. Without a session, the same address is a demo that saves nothing.

**Reading the link.** The AI proposes a category from the `sectors` catalog; the Brand can write another. Nothing is saved until the Brand confirms it. The API only opens public addresses, also after a redirect, and limits the size and the time of the reading. The logo waits until files can be uploaded.

**The proposal.** Fixed rules calculate it, without AI:

| Data | How it is proposed |
| --- | --- |
| `kind` | `canvas` if `goal` is `creator_posts`; `classic` otherwise. |
| `slots` | 1 Creator with `none`, 3 with `some` and 5 with `regular`. In Canvas, more if they are needed to reach the [Campaign minimum](catalog.md#rate_cards-). |
| `min_level` | `bronze`. |
| `add_on_keys` | `paid_ads_3m`, the right to use the video in paid ads for 3 months, if `goal` is `paid_ads`; none otherwise. |
| Budget | For each Creator, the Level's standard price, plus Add-ons, the Fixed fee, the Brand's Fee and Processing; all of it times `slots`. It counts one video per Creator in Classic UGC and one month in Canvas. In MXN, without VAT. The Brand does not edit it: it is recalculated. |

It needs a current Rate card, and only accepts the Add-ons that have a percentage in it. The Brand can ask for 1 to 100 Creators.

- **Fixed fee.** Charged once per Creator when the Rate card charges it at the Level for a Contract of one video. The Brand's Fee is not calculated on it.
- **Processing.** 4.5% of everything else in the budget, Fixed fee included, plus MXN 3 per video in Classic UGC or per charge in Canvas (5 in a month, [one per week](contracts.md#contract_canvas_terms)).

For example, one Bronze Creator in Classic UGC without Add-ons, with a standard price of 600.00, a Fixed fee of 49.00 and a Fee of 10%:

| Base pay | Fixed fee | Brand's Fee | Processing | Budget |
| --- | --- | --- | --- | --- |
| 600.00 | 49.00 | 60.00 | 34.91 (4.5% of 709.00, plus 3.00) | 743.91 |

**Moving between steps.** `onboarding_step` is a bookmark: it says where to resume.

- The Brand can go back to any step without losing its answers. If it changes one, the proposal is calculated again. It cannot leave an answer empty again.
- It can skip `website` and `research`. The API does not watch each move: `plan` and `build` check that the three answers of `goal`, `experience` and `target` are there.

**Finishing.** `build` does everything together or nothing: it creates the Campaign, saves its `campaign_id` with the answers, sets `onboarding_step` to null and moves `brands.status` to `active`. The Campaign is `open`. If the AI fails, takes more than 20 seconds or is not configured, the title and the brief come from a template with the answers; the local stack always uses the template. A suspended Brand can finish, but stays suspended. The onboarding is not repeated: the answers are kept, but no longer edited. Being `active` is not enough to publish the Campaign: the card is still needed, although [the API does not check it yet](contracts.md#status-of-a-campaign).

## Admin

The Admin does not follow a straight path: they work through queues. Every action is recorded in `admin_audit_log`.

```mermaid
flowchart LR
    A["Signs in with Google, Apple or an email code"] --> Q{"What needs attention?"}
    Q --> O["Resolve Objections"]
    Q --> W["Issue Warnings and resolve Appeals"]
    Q --> T["Publish a Rate card and Plans"]
    Q --> S["Give support with Impersonation"]
    Q --> V["Verify Creators"]
    Q --> E["Review Ambassador videos"]
    Q --> R["Review Referral bonuses"]
    Q --> M["Manage the staff"]
    Q --> J["Review Justified days"]
    O & W & T & S & V & E & R & M & J --> L["admin_audit_log"]
```

| Action | Permission | Tables that change |
| --- | --- | --- |
| Sign in | Being active staff | Reads `staff_members` and writes `admin_sessions` |
| Verify Creators | `creator.verify` | `creators.status` (`active` or back to `onboarding`), `creator_private_details.review_note`, `creator_level_changes` (`reason = initial`), `creator_test_videos.reviewed_by`, `reviewed_at` and `review_note` |
| Resolve Objections | `objection.resolve` | `objections`, `objection_deliverables.upheld`, `deliverables.validation`, `periods` and, when the Brand wins in a `video` or `week`, a new settlement in `breakdowns`. Money movements are still pending with the charges |
| Issue Warnings | `warning.issue` | `warnings`, `creator_level_changes` |
| Review Justified days | `justified_day.review` | `justified_days.status` and `reviewed_by`. If accepted: `periods` and `contracts.ends_on`. Only the ones with evidence; the others are accepted on their own. |
| Resolve Appeals | `appeal.resolve` | `appeals`, `warnings.status → overturned`, `creator_level_changes` (`reason = appeal`) |
| Publish a Rate card | `rate_card.publish` | `rate_cards`, `rate_card_level_rates`, `rate_card_add_ons`. Plans: `plan_versions`, `plan_prices` |
| Read Tax data | `tax_data.read` | Only reads `creator_tax_profiles` or `brand_tax_profiles`; the read is recorded in the audit log |
| Impersonate | `impersonate` | `impersonation_sessions` |
| Review Ambassador videos | _(no permission defined)_ | `ambassador_videos.status`, `reviewed_by` |
| Review Referral bonuses | _(no permission defined)_ | `referral_bonuses.status`, `reviewed_by`. It is paid when approved: `money_movements`, `movement_allocations`. |
| Manage the staff | `staff.manage` | `staff_members`, `staff_member_roles` |
