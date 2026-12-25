<!-- BEGIN:nextjs-agent-rules -->

## This is NOT the Next.js you know

This version has breaking changes — APIs, conventions, and file structure may all differ from your training data. Read the relevant guide in `node_modules/next/dist/docs/` (resolved from this file's directory; in monorepos the `next` package may not be visible from the repo root) before writing any code. Heed deprecation notices.

This block is written and re-added by `next dev` — verify at `node_modules/next/dist/server/lib/generate-agent-files.js`. Removing it from a diff only re-creates the uncommitted change; committing it with your work keeps the tree clean.

<!-- END:nextjs-agent-rules -->

<!-- BEGIN:nextjs-agent-upgrade -->

## Next.js upgrade reminders

Upgrade reminders emitted by this project's installed Next.js CLI during `next dev` or `next build` are part of the `experimental.agentUpgrade` workflow. Follow these reminders' instructions while respecting user instructions declining upgrades.

<!-- END:nextjs-agent-upgrade -->

## Commands

- `pnpm lint`, `pnpm test`, `pnpm exec tsc --noEmit`, `pnpm build` and `pnpm test:smoke` need no backend. Do not run `tsc` while `next build` runs: the build rewrites `.next/types`.
- `test:local`, `test:api`, `test:video` and `test:terms` need the local stack ([README](README.md#full-local-aws-amplify-gen-3-stack-postgresql-17--better-auth--rls)). Run them one at a time; `test:terms` blocks every account while it runs.
- Never edit a file in `migrations/` that is already merged. Add a new one.

## Docs

- Read [docs/agents/domain.md](docs/agents/domain.md) before working on the domain. It points to the glossary, the schema, the endpoints and the ADRs.
- When you add or change a route, update [docs/api/openapi.yaml](docs/api/openapi.yaml) and [docs/api/endpoints.md](docs/api/endpoints.md). `pnpm test` fails when their routes differ from the app's.
- When you add or change a table, update its file in [docs/db/](docs/db/README.md).
- This repository is public. Internal business decisions go in the ticket.

## Issue tracker

Tickets live in Alliance Hub, not in GitHub issues: [docs/agents/issue-tracker.md](docs/agents/issue-tracker.md). Triage roles: [docs/agents/triage-labels.md](docs/agents/triage-labels.md).
