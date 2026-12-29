# Compliance and legal documents

Part of the [database design](README.md). Conventions and notation are in the README.

```mermaid
erDiagram
    creators ||--o{ warnings : receives
    contracts ||--o{ warnings : causes
    warnings ||--o| appeals : "is appealed in"
    legal_templates ||--|{ legal_template_versions : versions
    legal_template_versions ||--o{ terms_acceptances : "is accepted in"
    users ||--o{ terms_acceptances : signs
    contracts ||--o{ signed_documents : signs
    legal_template_versions ||--o{ signed_documents : "is used in"
    signed_documents ||--|{ document_signers : "is signed by"
    signed_documents ||--o{ document_evidences : "is backed by"
```

## Warnings and appeals

### `warnings`

| Column | Type | Note |
| --- | --- | --- |
| `creator_id` | `uuid` | → `creators` |
| `contract_id` | `uuid?` | → `contracts` |
| `step` | `int` | From 1 to 5. A new Warning takes the step of the Creator's highest `active` Warning, plus 1. |
| `reason` | `text` | |
| `status` | `text` | `active`, `overturned` or `expired`. `overturned`: an Appeal cancelled it. `expired`: it was valid but no longer counts on the ladder. |
| `issued_by` | `text?` | → `users`. Null if it was automatic. |
| `appeal_deadline` | `timestamptz` | 5 days. |

The consequence comes from the step of the Creator's highest `active` Warning, not from how many Warnings they have:

| `step` | Consequence |
| --- | --- |
| 1 | Ranks lower in searches. |
| 2 | Two weeks without new Contracts. |
| 3 | The Contract ends (`termination_reason = creator_warning`) and the Creator drops one Level. |
| 4 | A 90-day suspension (`creators.status = suspended`, with `suspended_until`). |
| 5 | A permanent ban (`creators.status = banned`). |

Overturning a Warning on Appeal reverses its consequence without undoing anything by hand.

When the Creator comes back from the suspension, they return at Bronze and with 1 Warning counted: the fourth stays `active` and the earlier ones become `expired`. The drop to Bronze is a row in `creator_level_changes` with `reason = warning`. Their next Warning is step 5. That is why Warnings are not counted: on returning they have only one, and even so the next one is the permanent ban.

### `appeals`

| Column | Type | Note |
| --- | --- | --- |
| `warning_id` | `uuid` | → `warnings`. Unique: one Appeal per Warning. |
| `statement` | `text` | |
| `status` | `text` | `open`, `accepted`, `rejected`. |
| `resolved_by` | `text?` | → `users` |
| `resolved_at` | `timestamptz?` | |

## Legal documents

Independent of the signature provider. Nothing in these tables is deleted: legal documents are kept for 10 years.

| Table | What it stores | Main columns |
| --- | --- | --- |
| `legal_templates` | The templates: `platform_terms` and `contract`. | `key`, `name` |
| `legal_template_versions` 🔒 | Each version of the text. | `template_id`, `version`, `file_key`, `sha256`, `published_at` |
| `terms_acceptances` 🔒 | Acceptance with a checkbox. | `user_id`, `template_version_id`, `brand_id?`, `ip`, `user_agent`, `accepted_at` |
| `signed_documents` | The signed document of a Contract. | `contract_id`, `template_version_id`, `provider`, `provider_document_id`, `file_key`, `sha256`, `status`, `completed_at?` |
| `document_signers` 🔒 | One row per signer. | `signed_document_id`, `user_id`, `party` (`brand`, `creator`, `platform`), `method`, `ip`, `user_agent?`, `signed_at`. One row per document and `party` |
| `document_evidences` 🔒 | Supporting files: preservation certificate, provider certificate. | `signed_document_id`, `type`, `file_key`, `sha256`, `issued_at` |

`signed_documents.status`: `pending` (signatures missing), `completed` (everyone signed; `completed_at` is filled in), `voided` (cancelled before completion) or `expired` (the time to sign ran out).

A contract accepted with one click inside the platform is stored the same way, with `provider = 'internal'`.

### Contract documents

A Contract is signed inside the platform, with `provider = 'internal'` and `method = 'click'`.

- The document is written when the Contract is drawn up, from the current version of the `contract` template, which lives in [`legal/`](../../legal/README.md). It is a text file in object storage (`file_key`) that does not change afterwards: both sides sign the same `sha256`.
- Each signature stores who signed (`user_id`), when (`signed_at`), from where (`ip` and `user_agent`) and which document (`signed_document_id`, with its `template_version_id`).
- The Brand and the Creator sign. The platform (`party = 'platform'`) does not.
- Each party reads who signed and when, but not the `ip` or the `user_agent`.
- Version 1 of the template is fictional: the real text has to be published before launch.

### Platform terms

- Every User accepts the `platform_terms` template when they sign in. Whether there will be separate terms for the Brand and for the Creator is still undefined.
- The current version is the highest one whose `published_at` has passed.
- If none is published, nobody is blocked. Version 1 is fictional: the real terms have to be published before launch ([how to publish them](../../legal/README.md)).
- The text lives in the repository, in [`legal/`](../../legal/README.md), and not in object storage: there, `file_key` is the name of the file. The API checks its `sha256` before showing it.
- Accepting the same version twice leaves a single row, the first one: `user_id`, `template_version_id` and `brand_id` are unique together.
