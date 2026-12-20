# Onset — AI-Verified UGC Marketplace on AWS Amplify Gen 3

Built for the **AWS Amplify Your Ideas Competition** (`#commercial-potential`).

**Onset** connects mobile apps and consumer brands with UGC and Canvas creators. The demo lets a brand draft a brief, compare creator portfolios, and review a sample submission. The review currently uses transcripts and form inputs. Direct audio and video analysis and real payouts remain future work.

---

## Why It Exists

In LatAm and global UGC marketplaces, two structural failures kill trust:
1. **Brands waste hours writing briefs and manually checking deliveries** for basic requirements (brand mention, `#Ad` / `#Publicidad` disclosure, CTA, duration, audio clarity).
2. **Creators suffer subjective rejections and 60–120 day payout delays**, while still relying on static Canva PDFs that never reflect verified delivery stats.

Onset brings these workflows together on AWS Amplify Gen 3.
- **URL → AI Campaign Brief (`/brand`):** Extracts product context and generates a structured brief, 3 scroll-stopping hooks, shot list, and mandatory compliance rubric using **Amazon Bedrock**.
- **Deliverable reviewer (`/deliverables`)** compares the transcript and submitted metadata with the brief. S3 uploads and Bedrock text analysis are optional. The local simulator is labeled in the UI.
- **Live Creator Portfolios (`/creators` & `/creator/[handle]`):** Replaces static Canva PDFs with live, sector-filterable portfolios backed by **AWS Amplify Gen 3 PostgreSQL 17 + Row-Level Security (RLS)** and transparent Bronze / Silver / Gold pricing where leveling up drops creator fees from `7% → 5% → 0%`.

---

## Architecture (AWS Amplify Gen 3 + AWS First-Party Integrations)

```text
Browser (Next.js 16 App Router · Tailwind v4 · Penpot Design Tokens)
  ├── Static & SSR hosting ──────────────► AWS Amplify Gen 3 (@aws-amplifygen3/adapter-nextjs)
  ├── Sign-in & RLS Data API ────────────► AWS Amplify Gen 3 Backend (PostgreSQL 17 + Better Auth)
  ├── Direct video uploads (≤100 MB) ────► Amazon S3 (Presigned PUT URLs via /api/storage/presign)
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
- **Node.js 22.12+** and **pnpm 10.12.3**
- The optional local database needs Docker and AWS CLI v2.43+ with `aws amplifygen3`.

### Quick Start (Demo Mode — zero setup)
```bash
pnpm install --frozen-lockfile
pnpm dev
```
Open [localhost:3000](http://localhost:3000) and choose **Browse Portfolios**. With both Amplify backend variables unset, the home page, catalog and portfolios use the four sample creators from `src/lib/demo-creators.json`.

### My campaigns

Choose **Brand Studio** and try the fictional Orbit Notes preset. Set a goal and video count, generate a brief and save it. **My campaigns** at `/brand/campaigns` lists saved briefs, newest first. Open a card and reload its link to check the goal, format, tier, weekly amount, hooks and shot list.

- With Amplify configured, sign in to save. The signed-in user can open their own campaigns. A different account sees **Campaign unavailable** at the same URL. A guest gets a sign-in prompt.
- With both backend variables unset, **Save demo in this browser** uses local storage visible to anyone sharing that browser profile. Use fictional data. An account never reads these demo records. A partial configuration or failed private request reports an error.
- Changes to the form clear the generated preview. Generate a fresh brief before saving. The simulator runs when no Bedrock model is configured.

### Assignments and review history

Use the local Amplify stack with two separate browser profiles. The standalone `/deliverables` sample stays separate from private work.

1. Create a **UGC Creator** account and open **My account → My assignments**. Copy the creator code. Share it only with brands that should be able to assign work. A code cannot open an assignment.
2. In the other browser, sign up as a **Brand**, save a campaign and open its brief. Enter the creator label and code under **Assign a creator**. The creator receives a snapshot of the creative brief. The private campaign and its budget remain with the brand.
3. In **My assignments**, refresh and open the assignment as the creator. Submit the title, duration, transcript and declared clip details. The current workflow supports one assignment per campaign and creator, with successive revisions.
4. As the brand, refresh the assignment, run the checks and choose **Request changes** with feedback or **Approve version**. The report is advisory. Only the owning brand can decide. A revision creates a new row and retains the previous decision and comments. Approval closes the assignment without initiating payment.

The simulator checks text and declared metadata. Video storage and direct audiovisual checks remain separate work. Existing standalone database submissions stay readable by their original owner. New submissions require an assignment.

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
```

### Verify local sessions and row access

With the stack running, use `pnpm test:local` in another terminal. The suite checks migrations, runs the seed twice and verifies the four sample handles through the data API. It checks the campaign and submission flows with a brand, a creator, an unrelated account and a guest. It exercises retry, role restrictions, stale decisions and version history. Each run signs out the three fictional users and leaves their local accounts and test rows in place. The suite refuses non-loopback endpoints and ignores hosted backend variables.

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
2. Create the Amplify Gen 3 app and connect first-party integrations (zero passwords — least-privilege IAM):
   ```bash
   aws amplifygen3 create --name influence-me
   aws amplifygen3 integration connect bedrock --name influence_ai --app influence-me --env preview
   aws amplifygen3 var set AI_MODEL_ID us.anthropic.claude-sonnet-4-20250514-v1:0 -e preview
   # Optional: connect an existing S3 bucket for direct video uploads
   aws amplifygen3 integration connect s3 --name influence_videos --id <your-bucket-name> --env preview
   ```
3. Deploy to `preview` (applies `migrations/*.sql` automatically):
   ```bash
   aws amplifygen3 deploy
   ```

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
