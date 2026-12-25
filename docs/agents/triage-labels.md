# Triage labels

The skills speak of five canonical triage roles. This file maps them to how they appear in Alliance Hub.

| Role in mattpocock/skills | In our tracker | Meaning |
| --- | --- | --- |
| `needs-triage` | `needs-triage` | A maintainer still has to evaluate the ticket |
| `needs-info` | `needs-info` | Waiting for more information from the reporter |
| `ready-for-agent` | `ready-for-agent` | Fully specified, ready for an agent |
| `ready-for-human` | `ready-for-human` | Needs a human to implement it |
| `wontfix` | `wontfix` | It will not be done |

## How to apply them

The Alliance Hub API cannot create tags, only use the existing ones (`GET /api/proyectos/plataforma-ugc/etiquetas`).

- If a tag with the role's name exists, apply it with `tagIds`.
- If it does not, write `Triage: <role>` as a line of its own at the start of the ticket's body (after `Parte de:` / `Bloqueado por:` if they are there). To change the role, edit that line with `PATCH`.

When a skill mentions a role (for example, "apply the AFK-ready triage label"), use the matching string from the table.
