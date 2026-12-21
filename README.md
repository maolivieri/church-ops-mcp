# church-ops-mcp

An [MCP](https://modelcontextprotocol.io) server for church ministries,
starting with worship: build the month's schedule, swap someone and
re-plan, explain why each person is where they are; track absences and
attendance; find forgotten and overused songs and candidates for a service
from the sermon's theme.

**The LLM interprets and explains; deterministic code decides.** A schedule
is never written by the model: it is built by
[church-ops](https://github.com/maolivieri/church-ops)' optimizer, under the
rules that live with the data (who plays what, absences, monthly limits, fair
rotation), and saved only after a leader approves it. This server holds no
business rules: it is a safe interface over the church-ops API, acting as the
leader who uses it.

```mermaid
flowchart LR
    U[Leader] -- asks --> C[Claude / MCP client]
    C -- tools --> S[server]
    S --> P{{DataSource}}
    P --> A[church-ops API<br/>rules + optimizer]
    P -.tests.-> F[fake church-ops]
```

Tests use a fake church-ops with a fictitious church generated from a seed
(first names of The Office characters). No real person's data, lyrics or
chord charts live in this repository.

## Status

| Piece | State |
| ----- | ----- |
| Domain types and `DataSource` port | ✅ |
| Fake church-ops for tests | ✅ |
| Schedule optimizer | moving to church-ops ([reference implementation](https://github.com/maolivieri/church-ops-mcp/tree/9c3bb8acda71d9533d05bc4bd37921751b88d54d/packages/core)) |
| MCP server (stdio): `get_schedule`, `list_availability`, `record_unavailability`, roster and schedule resources | ✅ (fixture data only) |
| `build_schedule` / `swap_volunteer` / `explain_schedule`, repertoire | planned |
| church-ops adapter | waits for the church-ops API tickets |
| Remote server with leader login (OAuth) | later |

Built ticket by ticket by coding agents with
[agentic-dev-harness](https://github.com/maolivieri/agentic-dev-harness);
a human answers their questions, reviews and merges.

## Use it

The server runs locally over stdio, on Node ≥ 22.18 (no build). For now it
reads the fictitious fixture church; the church-ops adapter comes later.

| What | Name |
| ---- | ---- |
| Tool | `get_schedule({ ministry, month })` — each service of the month (date, time), who is in each role (first names) and the open seats. `month` is `YYYY-MM`. |
| Tool | `list_availability({ ministry, month, role?, volunteer? })` — per service and role, who plays it and is free that day (`available`) and who declared an absence (`unavailable`, with the note); `assigned: true` marks who is already scheduled. Read-only; suggests no one. |
| Tool | `record_unavailability({ ministry, volunteer, dates, note?, dryRun? })` — records absences for a volunteer (first name or id) on explicit `YYYY-MM-DD` days. Write tool: `dryRun: true` shows what would be saved; existing days are not duplicated or changed; `assignedOn` is informative and the schedule is untouched. |
| Resource | `church-ops://roster` — roles, seats per service and who plays each |
| Resource template | `church-ops://schedule/{yyyy-mm}` — same content as `get_schedule` |

Environment: `CHURCH_OPS_SOURCE` (required; accepted: `fixture`) and
`CHURCH_OPS_MINISTRY` (ministry used by the resources, default `worship`).

**Claude Code**, from the repository root after `npm ci`:

```bash
claude mcp add church-ops -e CHURCH_OPS_SOURCE=fixture -- node packages/server/src/main.ts
```

**Claude Desktop**, in `claude_desktop_config.json` (use the absolute path):

```json
{
  "mcpServers": {
    "church-ops": {
      "command": "node",
      "args": ["/absolute/path/to/church-ops-mcp/packages/server/src/main.ts"],
      "env": { "CHURCH_OPS_SOURCE": "fixture" }
    }
  }
}
```

Then ask: "quem toca em janeiro?" (the fixture's planned month is 2027-01).

## Develop

```bash
npm ci
npm run lint && npm run typecheck && npm test
```

Node ≥ 22.18 runs the TypeScript directly. Read
[docs/architecture.md](docs/architecture.md) and
[docs/optimizer.md](docs/optimizer.md).

## License

MIT
