# Issue tracker: Alliance Hub

The tickets and specs of this repo live in **Alliance Hub** (the team's CRM), project `plataforma-ugc`. Use `curl` against its REST API. GitHub (`ugc-bros/influence-me`) is only for code and pull requests, not for issues.

The tracker also exists to **leave a trail of progress**: all work, however small, has a ticket, and each relevant change is recorded as a comment or a change of state.

## Access

- Base origin: `$ALLIANCE_HUB_URL`, without a trailing `/`. Ask someone on the team for it.
- Authentication on every request: `-H "Authorization: Bearer $ALLIANCE_HUB_API_KEY"`. The address and the key live in `.env` (ignored by Git), as `ALLIANCE_HUB_URL` and `ALLIANCE_HUB_API_KEY`. **Never** write them in a versioned file, a commit, a PR or a ticket.
- Load them, with `bash`: `set -a; . ./.env; set +a`
- `GET /api/prompt` returns the live documentation of the API; `GET /api/contextos` returns the key's real scope and a `promptVersion`. If an operation below fails with 400 or 404, read `/api/prompt` again before retrying.
- The only allowed slug is `plataforma-ugc`. Do not use others.
- The API **cannot delete tickets**: check the title and the body before creating one.

Shorthand used below: `$T = $ALLIANCE_HUB_URL/api/proyectos/plataforma-ugc/tareas`

## What goes in the repo and what goes in the Hub

This repository is **public**. Internal business decisions (real rates, legal or tax questions, plans, competitors) go in the ticket, not in the code, the docs, the commits or the PRs.

## Conventions

The API's paths are in Spanish; write them exactly as shown. The marker lines in ticket bodies are in English. Older tickets use `Parte de:`, `Bloqueado por:`, `Área:` and `[mapa]`, which mean `Part of:`, `Blocked by:`, `Area:` and `[map]`: recognize both when reading, and write only the English ones.

- **Create a ticket**: `POST $T` with `{"title","type","priority"}` and, optionally, `description`, `githubUrl`, `isMilestone`, `tagIds`, `assigneeId`, `dueAt`, `startAt`. Build the JSON with `jq -n --arg ...` for multi-line bodies.
  - `type`: `task` | `bug` | `feature` | `research` | `meeting`
  - `priority`: `low` | `medium` | `high` | `urgent`
- **Read a ticket**: `GET $T/<taskId>`
- **List tickets**: `GET $T`, then filter with `jq` by `status`, `type` or text in the body.
- **Edit**: `PATCH $T/<taskId>`, sending only the fields that change.
- **Comment**: `POST $T/<taskId>/comentarios` with `{"body": "..."}`
- **Change state**: `POST $T/<taskId>/estado` with `{"status": "..."}`. States: `todo` → `in_progress` → `in_review` → `done`, plus `blocked` (with `reason`). A ticket has to go through `in_progress` before `in_review`.
- **Link a PR, commit or doc**: `POST $T/<taskId>/enlaces` with `{"title","url"}`. The main PR also goes in the ticket's `githubUrl` field.
- **Internal checklist**: `POST $T/<taskId>/subtareas` with `{"title"}`; check an item with `PATCH $T/subtareas/<subtaskId>` and `{"completed": true}`. Subtasks are checkboxes inside a ticket, **not** child tickets.
- **Child of another ticket**: there is no native relation. Write `Part of: <parent title> (<taskId>)` as the first line of the child's body.
- **Blockers**: there are no native dependencies. Write `Blocked by: <title> (<taskId>), ...` at the start of the body. A ticket is unblocked when all its blockers are `done`. Keep the `blocked` state for external blockers (waiting for a person or a credential), with its `reason`.
- **Tags**: `GET /api/proyectos/plataforma-ugc/etiquetas` lists the existing ones; the API cannot create them (that happens in Alliance Hub's interface). See **Area tags** below and `triage-labels.md`.

## Area tags (required)

**Every ticket must have tags for the kind of work it involves**: one or more areas such as `backend`, `infraestructura`, `base de datos`, `documentación`. This applies to any skill that publishes tickets (`/to-tickets`, `/to-spec`, `/triage`, `/wayfinder`) and to tickets created by hand.

1. Before creating one, list the tags (`GET .../etiquetas`) and pass the matching ids in `tagIds`.
2. If a tag that the ticket needs is missing, the API cannot create it: write `Area: <area>, <area>` as a line of its own at the start of the body, and tell the user which tags are missing so that they create them in the interface.
3. Once the tag exists, apply it with `PATCH` (`tagIds`) and remove the `Area:` line.

Prefer the existing tags over proposing new ones; do not invent synonyms of one that is already there.

## Trail of progress

- When starting a ticket: state `in_progress`.
- When opening a PR: add it as a link (and in `githubUrl`) and comment on what it covers.
- At each milestone or relevant decision: a short comment with what was done and what is left.
- When finishing: a closing comment with the result and the evidence, then state `in_review`. Moving to `done` means approving; if the API rejects it for lack of permission, leave it in `in_review` and tell the user.

## When a skill says "publish to the issue tracker"

Create a ticket in Alliance Hub. A spec is a `type: feature` ticket with `isMilestone: true`.

## When a skill says "fetch the relevant ticket"

Read it as in **Read a ticket**; the comments come in the same response or in the list.

## When a skill says "close the issue"

Follow the "When finishing" step of **Trail of progress**.

## Pull requests as a triage surface

**No.** PRs live in GitHub and are only linked from the tickets.

## Wayfinding operations

Used by `/wayfinder`.

- **Map**: a `type: research` ticket with `isMilestone: true`, whose title starts with `[map]`, with the body Notes / Decisions-so-far / Fog.
- **Child ticket**: a ticket with `Part of: <map title> (<taskId>)` on the first line and the wayfinder type on the second (`Wayfinder: research|prototype|grilling|task`). The map keeps the list of children in its body.
- **Blockers**: see **Blockers** above.
- **Frontier query**: list the tickets, keep the map's children in `todo`, and discard the ones with a blocker that is not `done` or with an `assigneeId`; the first in the map's order wins.
- **Claim**: state `in_progress` (and your own `assigneeId` if known), as the session's first write.
- **Resolve**: a comment with the answer, state `in_review` or `done`, and add the pointer (summary + taskId) to the map's Decisions-so-far.
