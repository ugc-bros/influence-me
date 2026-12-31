# Onset

Built for the **AWS Amplify Your Ideas Competition** (`#commercial-potential`).

**Onset** connects mobile apps and consumer brands with UGC and Canvas creators. The demo lets a brand draft a brief, compare creator portfolios, and review a sample submission. A private video review can use Amazon Bedrock after explicit setup. The local simulator uses transcripts and declared details. Speech verification and real payouts remain future work.

---

## Try the one-click demo

Open **Try as brand** or **Try as creator** on the home page. Both choices open a fictional Orbit Notes campaign with two nine-second clips, original graphics and synthesized instrumental audio. No sign-in is needed. This walkthrough makes no model calls and writes no campaign data.

- At `/demo/brand`, select **Paid disclosure** at 0:00 and **Call to action** at 0:07 to see what changed. Play or scrub the two cuts together. Approve the revision or request a change and switch to the creator’s view.
- At `/demo/creator`, inspect the brand’s request and submit the revision to switch to the brand review. **Reset** restores the initial scenario.

### Walk the Brand Hub in three minutes

The Brand Hub (`/app/brand`) runs on one set of sample data for Orbit Notes, so every screen shows the same numbers. Dates are relative to today: the weekly cycle is always on Day 8, with the window to object open until tomorrow.

1. **Home** lists what needs you today. Approve Daniela’s V2 from the row, or open **Review**.
2. **Review** puts the videos that need a person on top and the ones the AI approved below; videos that meet every requirement go live without waiting. Open one to watch it full screen next to the brief checklist: switch between V1 and V2, click a requirement to jump to its second, press **A** to approve, **C** to request changes (Sofía’s V1 comes with a suggested note) and **←** **→** to move between videos.
3. **Campaigns** opens a workspace per campaign with **Overview**, **Brief**, **Creators**, **Content**, **Results** and **Payouts** tabs. Send Lucía the Back-to-Campus brief from **Creators**. On the **Creators** page, a brand invites a creator to one of its launched campaigns; there is no invite without a campaign.
4. **Results** compares the last 28 days with the 28 before. **Share report** copies the read-only `/report/orbit-notes` link.
5. **Payouts** shows the weekly cycle, where this week’s money stands for each creator, and the last four weeks. The breakdown lists creators, the 10% fee and 4.5% processing. **Object with a reason** requires a requirement from the brief; “I didn’t like it” doesn’t count.
6. **Calendar** shows every video from Filming to Published. The week shows a preview card per video; the month is a mosaic of each day’s videos with views or status. Click a day in the month to open its week. **Settings** edits the brand profile and team, and **Reset demo** restores the sample state.
- The examples are hand annotated. Scores of 3/5 and 5/5 demonstrate the review interface. There is no live model output or payment in the walkthrough.

## Why It Exists

In LatAm and global UGC marketplaces, two structural failures kill trust:
1. **Brands waste hours writing briefs and manually checking deliveries** for basic requirements (brand mention, `#Ad` / `#Publicidad` disclosure, CTA, duration, audio clarity).
2. **Creators suffer subjective rejections and 60–120 day payout delays**, while still relying on static Canva PDFs that never reflect verified delivery stats.

Onset brings these workflows together on AWS Amplify Gen 3.
- **URL → AI Campaign Brief (`/app/brand/campaigns/new`):** Extracts product context and generates a structured brief, 3 scroll-stopping hooks, shot list, and mandatory compliance rubric using **Amazon Bedrock**.
- **Private submissions** in **Review** (`/app/brand/reviews`) and **Campaign Videos** (`/app/creator/submissions`) support a video per version. Without a session, both pages show sample submissions, and `/demo/brand` walks through a sample review. The brand can choose a local transcript simulation or a separately enabled visual review.
- **Live Creator Portfolios (`/creators` & `/creator/[handle]`):** Replaces static Canva PDFs with live, sector-filterable portfolios backed by **AWS Amplify Gen 3 PostgreSQL 17 + Row-Level Security (RLS)** and transparent Bronze / Silver / Gold pricing where leveling up drops creator fees from `7% → 5% → 0%`.

---

## Architecture (AWS Amplify Gen 3 + AWS First-Party Integrations)

![Onset on AWS: the browser uses Amplify Gen 3 for sign-in, pages and data, Next.js calls Bedrock and S3, and videos upload straight to S3. Google sign-in, SES and Stripe are planned.](docs/architecture/aws.svg)

```text
Browser (Next.js 16 App Router · Tailwind v4 · Penpot Design Tokens)
  ├── Static & SSR hosting ──────────────► AWS Amplify Gen 3 (@aws-amplifygen3/adapter-nextjs)
  ├── Sign-in & RLS Data API ────────────► AWS Amplify Gen 3 Backend (PostgreSQL 17 + Better Auth)
  ├── Private video uploads (≤100 MiB) ──► S3 staging → server validation → private version
  └── AI Brief & Deliverable Audit ──────► Amazon Bedrock (Vercel AI SDK + IAM SigV4, no API keys)
```

### AWS Agent Toolkit Proof
This project was scaffolded and configured using the official **AWS Agent Toolkit** `aws-amplify` skill (v3):
```bash
aws agent-toolkit add-skill --skill-name aws-amplify --region us-east-1
aws amplifygen3 local init --type fullstack --app influence-me
aws amplifygen3 local migration create --description "create ugc marketplace schema"
```

---

## Local Development

The public product name is **Onset**. The repository, package name, local browser storage key and Amplify project identifier retain `influence-me` for compatibility.

### Prerequisites
- **Node.js 24+** and **pnpm 10.12.3**
- The optional local database needs Docker and AWS CLI v2.43+ with `aws amplifygen3`.

### Quick start for the local demo
```bash
pnpm install --frozen-lockfile
pnpm dev
```
Open [localhost:3000](http://localhost:3000) and choose **Browse creators**. On mobile, use **Creator portfolios** in the menu. With both Amplify backend variables unset, the catalog and portfolios use the four sample creators from `src/lib/demo-creators.json`.

The landing page uses a two-part O mark and self-hosted [Geist Sans](https://vercel.com/font) from Fontsource 5.3.1 ([font license](public/fonts/geist-OFL.txt)). Its styles live in `src/app/home.module.css` and `src/components/landing/`. Workspace typography is unchanged.

The pricing section uses a saved currency first, then the country supplied by CloudFront, Vercel or Cloudflare, then the region in the primary browser language. It falls back to USD. Host the page with request headers available and avoid sharing a cached HTML response across visitors.

USD and MXN are fixed price lists. The other nine currencies are whole-unit estimates based on a dated [Frankfurter](https://frankfurter.dev/) snapshot. Visitors never contact the rate service. Run `pnpm exec node scripts/refresh-rates.mjs` to update that file before a release.

Run `pnpm exec node scripts/stripe-catalog.mjs` to preview all nine recurring price definitions offline. Only fixed prices are included. The draft uses the full term in cents and requires a matching Stripe product for each plan. The demo does not create prices or charge customers.


The public page uses a fictional 30-day Orbit Notes campaign. Views, video counts and payouts are illustrative. Each graphic starts when it enters the viewport. Hover over the brand strip, payment card or channel card to hold its continuous motion. With reduced motion enabled, all examples are static. Use **Brief**, **Creators** and **Review** under **How it works** to try each step. The catalog still has the full portfolios.

### My campaigns

Public visits use a local template. The fictional `.example` preset never invokes Bedrock. Hosted brief generation requires an authenticated brand whose profile ID is in the server-only `ONSET_BRIEF_BRAND_IDS` list and a configured text model. Optional metadata fetching is restricted to exact HTTPS origins listed in `ONSET_PRODUCT_ORIGINS` and does not follow redirects. Unlisted URLs can still be used as inputs without fetching them. Leave both settings unset for the judge demo.

In the Brand Hub, choose **New campaign** (`/app/brand/campaigns/new`). It takes three steps. A signed-in brand starts from its own name and website; the demo starts from the profile saved in the browser. Enter a fictional product such as Orbit Notes at `https://orbit-notes.example` and pick Classic UGC or Canvas, then choose **Write brief with AI**. Edit the name, hooks and call to action, then pick the tier, networks, video count and creators. The summary shows the weekly cost with fees. **Launch** saves the brief and opens its campaign workspace. **Campaigns** (`/app/brand/campaigns`) lists saved briefs under **Saved briefs**, newest first, next to the sample running campaigns. Open a card and reload its link to check the format, tier, weekly amount, hooks and shot list.

- With Amplify configured, sign in to save. The signed-in user can open their own campaigns. A different account sees **This campaign is not in your workspace** at the same URL. A guest gets a sign-in prompt.
- With both backend variables unset, **Launch** saves to local storage, visible to anyone sharing that browser profile, and the campaign is marked **Saved in this browser**. Use fictional data. An account never reads these demo records. A partial configuration or failed private request reports an error.
- The brief is written in step 2, before launch. Your title, hooks, call to action, format and tier take priority over the generated text. The simulator runs when no Bedrock model is configured.

### Assignments and review history

Use the local Amplify stack with two separate browser profiles. The `/demo/brand` sample stays separate from private work. The old `/brand` and `/deliverables` links redirect to the Brand Hub and the sample review.

1. Sign in with an email code, choose **I'm a creator** and complete the first steps of **Creator profile**, up to the niches. Brands can only choose creators with a complete profile.
2. In the other browser, sign in with another email, choose **I'm a brand** and create the brand. Launch a campaign and open its brief. In the **Creators** tab, choose one or more creators under **Send to creators**. Each one receives a snapshot of the creative brief. The private campaign and its budget remain with the brand.
3. In **Campaign Videos**, refresh and open the assignment as the creator. Submit the title, duration, transcript and declared clip details. The current workflow supports one assignment per campaign and creator, with successive revisions.
4. As the brand, open it from **Review**, run the checks and choose **Request changes** with feedback or **Approve version**. The report is advisory. Only the owning brand can decide. A revision creates a new row and retains the previous decision and comments. Approval closes the assignment without initiating payment.

Existing standalone database submissions stay readable by their original owner. New submissions require an assignment.

### Test private videos locally

Run `pnpm dev:video` instead of a second dev server. It starts a dedicated [SeaweedFS](https://github.com/seaweedfs/seaweedfs) container on loopback with temporary credentials, then starts Amplify local. Docker, the AWS CLI and OpenSSL must be available. In a second terminal, run `pnpm test:video` with FFmpeg and libx264 installed. If the CLI reports a different frontend port, pass that origin in `ONSET_TEST_ORIGIN`. The test only accepts loopback addresses.

The test generates a synthetic vertical MP4 and creates three local test users. It verifies multi-part playback byte for byte and checks invalid files, unauthorized reads, repeated writes, wrong assignments and replacement attempts. Stopping the launcher discards the in-memory videos. Local users, briefs and submission rows stay in PostgreSQL, so old test videos will be unavailable after a restart. Use a fresh assignment for each run.

For a manual check, select a video on the creator’s submission form. Open the saved version as both participants, reload, and choose **View private video**. A revision gets a new file. Leaving the file field empty still allows a transcript-only submission.

### Video limits and retention

- One optional MP4, MOV, M4V or WebM per version, up to 100 MiB. Playback depends on browser codec support. The client computes SHA-256 and uploads to a staging key using a [signed PUT](https://docs.aws.amazon.com/AmazonS3/latest/userguide/using-presigned-url.html) valid for two minutes. The signed request binds the content type, size, checksum and [create-only condition](https://docs.aws.amazon.com/AmazonS3/latest/userguide/conditional-writes.html).
- The server checks the assigned creator before signing and again before finalizing. It verifies bytes, checksum, container, video track and first packet before creating the private copy. Each read checks the caller’s database access to that submission. Playback downloads authenticated chunks of up to 4 MiB into a browser blob and revokes its URL when closed. The client and validator can each hold the full file in memory. Validate memory, timeouts and transfer costs at the maximum size before rollout.
- The app refuses reads of the videos of saved briefs after 30 days. **Physical deletion requires separate bucket configuration.** Before cloud testing, use a private, encrypted competition bucket, block public access and require TLS. Limit [CORS](https://docs.aws.amazon.com/AmazonS3/latest/userguide/ManageCorsUsing.html) to the exact app origin, PUT and required headers. Set [lifecycle expiration](https://docs.aws.amazon.com/AmazonS3/latest/userguide/lifecycle-expire-general-considerations.html) for `onset/staging/` after one day and `onset/videos/` after 30 days, including noncurrent versions if versioning is enabled. Include unfinished submissions in those limits. This repository does not provision the bucket or apply lifecycle rules.
- The videos of a Contract, uploaded with `/api/v1/uploads`, share these checks but live under `onset/contracts/`. The app does not expire them, so give that prefix no lifecycle expiration. `onset/brands/` holds the logos.
- The local launcher sets `ONSET_LOCAL_S3_ENDPOINT`, `ONSET_LOCAL_ACCESS_KEY` and `ONSET_LOCAL_SECRET_KEY` for this process only. Keep them unset in hosted environments. Hosted storage reads the server-side `BUCKET_NAME` and `BUCKET_REGION` from the Amplify integration.

### Bedrock video reviews (off by default)

The public reviewer runs the local text simulator. An owner can request a visual review from a private pending submission with a video. The server accepts only the submission ID, reads its campaign and assignment under the caller’s row policies and derives the S3 path from the saved version. A creator, guest or unrelated brand cannot invoke that review. The server checks the 30-day access window, measures video duration and checks for an encoded audio packet. It sends the [S3 video source](https://docs.aws.amazon.com/bedrock/latest/APIReference/API_runtime_VideoSource.html) and visual requirements to Converse. The model receives no creator transcript as evidence. [Nova 2 Lite evaluates visual frames](https://docs.aws.amazon.com/nova/latest/nova2-userguide/using-multimodal-models.html) and does not verify speech.

Local runs cannot use this integration. After budget and media consent are confirmed, a dedicated hosted preview needs private bucket access, model invocation permission and these server-only values.

| Setting | Purpose |
| --- | --- |
| `BEDROCK_REGION`, `ONSET_VIDEO_MODEL_ID` | Region and a video-capable model or inference profile with access to the approved object |
| `ONSET_VIDEO_REVIEW_IDS` | Comma-separated list of specific authorized submission UUIDs |
| `ONSET_INPUT_USD_PER_MILLION`, `ONSET_OUTPUT_USD_PER_MILLION` | Approved input and output rates for that model, in USD per million tokens |

Each allowed version gets one attempt, reserved by a conditional write to `onset/review-attempts/`. The reservation remains on failure. Inspect it before any manual retry. Limit its retention to the same review window as the clip. Requests time out after 45 seconds with at most 1,200 output tokens and no automatic SDK retry. A failure leaves the submission pending. The brand can explicitly choose the separate text simulation. A saved report records visual evidence, clip offsets, duration, audio-track presence, usage, latency and an estimated token cost. Storage, transfer, taxes and any other costs are excluded. These limits are not a billing cap.

The automated suite uses mocked Converse responses and checks authorization against the local stack. Live model accuracy, regional availability, S3 permissions and actual charges still need a hosted verification.

### Verify the catalog, campaigns and review logic

Run these checks from the project root. The tests exercise the Amplify SDK with a simulated HTTP transport. They do not require credentials or contact AWS.

```bash
pnpm test
pnpm lint
pnpm exec tsc --noEmit
pnpm build
```

- Select **Fintech** at `/creators`, open Mariana’s portfolio and reload `/creator/mariana-fit`. Rates, niches and samples should match the listing.
- Visit `/creator/unknown-creator`. Expect HTTP 404 and **Profile unavailable**.
- Set both `AMPLIFY_BACKEND_URL` and `AMPLIFY_BACKEND_PUBLISHABLE_KEY` to use the public catalog. A missing configuration value or a failed query offers a retry. An empty live catalog stays empty.
- After editing the sample JSON, run `pnpm seed:generate` and commit both the JSON and `seed.sql`. The seed skips existing handles, preserving edits in a populated database.

### Full Local AWS Amplify Gen 3 Stack (PostgreSQL 17 + Better Auth + RLS)
```bash
pnpm install --frozen-lockfile
aws amplifygen3 local run
# In a second terminal, load sample creators into local PostgreSQL:
aws amplifygen3 local backend seed
# Optional: 12 sample creators that a brand can send a brief to:
pnpm seed:creators
# Optional: a sample brand and a sample creator with campaigns, assignments and submissions:
pnpm seed:demo
```

`pnpm seed:demo` creates `orbit-notes@example.com` (brand) and `daniela-ugc@example.com` (creator). Sign in with the code that arrives in the local Mailpit; `aws amplifygen3 local status` shows its address. Both accounts accept the current terms. The current screens read the saved briefs, assignments and submissions. It also fills the marketplace tables, from `campaigns` to `money_movements`; of these, the screens only read `campaigns`. It also adds a **fictional** Rate card with version 0. The dates count from the day of the first run. Once either account has data, running it again changes nothing, so the dates are not renewed. The seeds only write to the local stack of the folder they run in.

### Verify local sessions and row access

With the stack running, use `pnpm test:local` in another terminal. The suite checks migrations, runs the seed twice and verifies the four sample handles through the data API. It checks the campaign and submission flows with a brand, a creator, an unrelated account and a guest. It exercises retry, role restrictions, stale decisions and version history. Its users sign in with real codes read from the stack's Mailpit. Each run leaves its local accounts and test rows in place. The suite refuses non-loopback endpoints and ignores hosted backend variables.

Two more files cover the marketplace tables. `access.test.mjs` builds two complete markets and checks which rows each brand owner, brand member and creator can read. A new table fails it until you list who reads the table and give it a `can_use_app` policy. `rules.test.mjs` tries to break the rules that live in the database, inside a transaction that is rolled back.

### Database schema

`migrations/` holds the whole schema as one sequence. Never edit an applied file; add a new one. [docs/db/](docs/db/README.md) explains each table and its rules, and [GLOSSARY.md](GLOSSARY.md) defines the terms.

- `users.id` is the Amplify Auth account ID. It has no foreign key to `auth."user"`, so deleting an account keeps the row that legal records point to. The server creates the row on the account's first `/api/v1` call. When an email signs up again after its account was deleted, the old row becomes `deleted`. A suspended row keeps its email.
- People reach a brand through `brand_members`. Their role's permissions say what they can do; editing the brand takes `brand.manage`, which only the owner has.
- The browser can only read the marketplace tables, limited to the caller's own rows. Writes belong to the server. Tables without a grant are internal.
- Every table the browser reaches has a restrictive `can_use_app` policy. It hides everything from a suspended person and from anyone who has not accepted the current terms, except what they need to read and accept them.
- `workspace_campaigns` and `workspace_deliverables` store the briefs and submissions of the current screens. `campaigns` and `deliverables` belong to contracts. The Campaigns screen of a signed-in brand lists both: `campaigns` under "Campaigns for creators" and the saved briefs below.

### API

The API lives in Next.js route handlers under `/api/v1`. `GET /health` stays outside: it answers 200 when the database responds and 503 when it does not. The shared pieces are in `src/lib/api.ts`.

- Wrap each handler in `route`. Errors are `{"error": {"code", "message"}}`. Clients branch on `code`; `message` is for display. Unexpected failures answer 500 with `internal` and log the cause on the server.
- `requireSession` verifies the Amplify Auth token in `Authorization: Bearer <token>` and answers 401 with `unauthenticated` without one. It answers 403 with `terms_pending` until the caller accepts the current terms. It returns the user ID and a database client that acts as the caller, so row policies apply. Read its results with `queryData`.
- `requireAdmin` is for Admin routes. It answers 403 with `not_admin`, and with `{ sensitive: true }` also `identification_required` when the last sign-in is more than 10 minutes old.
- `serverDatabase` skips row policies. Filter its queries by the verified user and read its results with `serverData`.
- `readBody` and `parseInput` validate with Zod. A bad field answers 400 with `invalid_` and the field name. A malformed body answers `invalid_body`. Wrap a schema in `wholeBody` when a field of the wrong type should answer `invalid_body` too.
- `requireCreator`, in `src/lib/creator.ts`, is for the creator's own routes. It answers 403 with `not_creator` to anyone without a creator profile.
- `requireBrandMember`, in `src/lib/brand.ts`, is for the routes under `/api/v1/brands/{brandId}`. It answers 404 with `brand_not_found` to anyone who is not a member. Pass it a permission to also answer 403 with `permission_required` when the caller's role does not grant it. Ask for the permission, never for the role.
- `requireCampaign`, in `src/lib/brand-campaigns.ts`, is for the routes under `/api/v1/campaigns/{campaignId}`. It answers 404 with `campaign_not_found` to anyone who cannot read the campaign, and takes a permission like `requireBrandMember`.
- Never log private details or tax data. Save them with `savePrivate`, which keeps only the code of a database error.
- Sort text for display on the server, not with `order`: the local database and a deployed one order it differently.

`src/app/api/v1/brands/[brandId]/route.ts` is a complete example. With `pnpm dev:video` in one terminal, run `pnpm test:api` in another. The upload tests are in `pnpm test:video`, which needs FFmpeg. If the CLI reports a different frontend port, pass that origin in `ONSET_TEST_ORIGIN`. Each run leaves its local accounts and brands in place.

[docs/api/openapi.yaml](docs/api/openapi.yaml) describes every route. With `pnpm dev` running, open `/scalar` to read it and send requests. That page answers 404 outside development and loads its viewer from a CDN, so it needs an internet connection. [docs/api/endpoints.md](docs/api/endpoints.md) also lists the routes that are still pending. `pnpm test` fails when the routes in the app and in these files differ.

`pnpm test:terms` checks the terms. It publishes a version for a few seconds, which blocks every account of the stack, so do not run it at the same time as the other suites. [legal/README.md](legal/README.md) explains how to publish the real ones.

Every pull request runs `test:local`, `test:api`, `test:video` and `test:terms` in one job, one suite after another, against a new local stack started with `pnpm dev:video`. `test:api` runs its tests at the same time; list a file in `tests/api/parallel.mjs` when its own tests must run in order. The job reuses the backend images that the last run on `main` saved, so a registry that refuses requests does not stop it. It needs no AWS credentials or repository secrets.

### Stripe

The server talks to Stripe with these values. Set them only on the server.

| Setting | Purpose |
| --- | --- |
| `STRIPE_SECRET_KEY` | The key of the platform's account, with [Connect](https://dashboard.stripe.com/connect) on. Use a test key outside production. |
| `STRIPE_WEBHOOK_SECRET` | Signing secret of the endpoint `/api/v1/webhooks/stripe`, for events of your account: `charge.succeeded`, `charge.failed`, `refund.updated`, `refund.failed`, `checkout.session.completed`, `customer.subscription.created`, `customer.subscription.updated`, `customer.subscription.deleted`, `invoice.paid`, `invoice.payment_failed`, `payment_intent.succeeded`, `payment_intent.payment_failed` and `payment_intent.canceled`. |
| `STRIPE_CONNECT_WEBHOOK_SECRET` | Signing secret of the endpoint `/api/v1/webhooks/stripe/connect`, for events of connected accounts: `account.updated`. |
| `ONSET_APP_ORIGIN` | Public origin of the app, such as `https://example.com`, where Stripe sends a Creator or a Brand back. Without it, the origin of the request. |

In the Dashboard, set Billing > Revenue recovery > [Retries](https://docs.stripe.com/billing/revenue-recovery/smart-retries) to cancel the subscription when every retry fails: until then an unpaid Subscription stays `past_due`. The app creates one product per Plan, `onset_basic`, `onset_growth` and `onset_scale`, the first time someone subscribes to it.

`pnpm dev:video` replaces them and points the app at a stand-in for Stripe that `tests/fixtures/stripe.mjs` starts, so the tests never reach a real account. To try a Stripe test account, put the key in `.env`, which Git ignores, and use `aws amplifygen3 local run`.

### Sign-in

People enter with a 6-digit code sent by email that lasts 10 minutes. Google and Apple are supported but off for now. There are no passwords. Each method opens the same account when the verified email is the same. A session lasts 30 days. An Admin session ends after 30 minutes without use or 8 hours, whichever comes first; signing in again starts a new one. That limit lives in `requireSession`, because Postgres cannot tell one session of a person from another.

Locally the email code works without credentials, and Mailpit receives it. `aws amplifygen3 local status` prints its address. The login screen shows Google and Apple when the backend has them.

Google and Apple are off, so `local run` and `deploy` need no secrets. `deploy` stops if a configured provider has no secret, so store it first. For Google, Apple and Amazon SES, add a whole `backend.auth` block under `env.preview` and `env.production`. It replaces the root one, so repeat its settings.

```jsonc
"socialProviders": {
  "google": { "clientId": "714018095642-hlecpmpgcr1ss099sb8a205se5ibtirp.apps.googleusercontent.com", "clientSecret": "${env:GOOGLE_CLIENT_SECRET}" },
  "apple": { "clientId": "<services id>", "clientSecret": "${env:APPLE_CLIENT_SECRET}" }
},
"platform": {
  "customEmail": {
    "smtp": {
      "host": "email-smtp.<region>.amazonaws.com", "port": 587,
      "username": "${env:SES_SMTP_USERNAME}", "password": "${env:SES_SMTP_PASSWORD}",
      "from": "<verified sender>"
    }
  }
}
```

Store each secret with `printf %s "$VALUE" | aws amplifygen3 var set <NAME> --secret --scope BACKEND --env <env>` before deploying. Register `<backend URL>/auth/callback/google` and `<backend URL>/auth/callback/apple` with each provider.

To try Google locally, add it to the root `backend.auth` block and put `GOOGLE_CLIENT_SECRET=<secret>` in `.secrets/client_secrets.env`, which Git ignores. Without the real secret, any placeholder value lets the stack start; the email code still works and Google does not. Google sign-in also needs `http://localhost:<backend port>/auth/callback/google` registered in the Google client. Apple does not accept `localhost`.

### Check the Amplify build locally

Use the same adapter command as `amplify.jsonc`. It packages the app into `.amplify/` without deploying it.

```bash
pnpm dlx @aws-amplifygen3/adapter-nextjs@1.1.0
```

---

## Deploying to AWS Amplify Gen 3 (Free Tier)

1. Verify AWS credentials:
   ```bash
   aws amplifygen3 app list
   ```
2. Create the app, add its backend and connect Bedrock and S3. The bucket must already exist ([what it needs](#video-limits-and-retention)).
   ```bash
   aws amplifygen3 create --name onset
   aws amplifygen3 app edit --app onset --backend add
   aws amplifygen3 integration connect bedrock --name onset-ai --app onset --arn arn:aws:bedrock:us-east-1:<account-id>:inference-profile/global.amazon.nova-2-lite-v1:0 --env preview --env production
   aws amplifygen3 integration connect s3 --name onset-media --app onset --id <your-bucket-name> --env preview --env production
   ```
3. With the repository connected, push to the branch that `preview` follows. The push creates the database and applies `migrations/*.sql`. A push never adds the backend to an app that has none, so step 2 comes first.
4. Check that `<preview URL>/health` answers 200.

---

## Projected Running Costs

| Service | Hackathon / Free Tier (`Basic`) | Early Commercial Pilot (~50 campaigns / 1,000 videos/mo) |
|---|---|---|
| **AWS Amplify Gen 3** (Hosting + PostgreSQL 17 + Better Auth + Data API) | **$0 / mo** (`Basic`: 1 GB DB, 100 GB transfer, 1M reqs) | **$20 / mo** (`Pro`, disables 7-day inactivity pause) |
| **Amazon S3** (Direct UGC video uploads) | **~$0–1 / mo** | **~$5–15 / mo** |
| **Amazon Bedrock** (Brief generation + deliverable compliance audits) | **< $2** during testing | **~$25–60 / mo** (~$0.01–$0.04 per brief/audit) |
| **Amazon SES** (Transactional email notifications) | **$0** | **< $1 / mo** |
| **Estimated Total** | **~$0–3 / mo** | **~$50–95 / mo** |

---

## License

Licensed under the [Apache License 2.0](LICENSE) (OSI-approved Open Source License).

## Pull request checks

CI runs on pull requests and pushes to `main`, unless only `README.md` files changed. Run `pnpm install --frozen-lockfile`, `pnpm lint`, `pnpm exec tsc --noEmit`, `pnpm test`, `pnpm build` and `pnpm test:smoke` from the project root to repeat it. Use an unconfigured demo build. The smoke check starts a temporary production server on loopback. The workflow has read-only repository access and does not deploy. The separate API, database and storage suites require the local stack.
