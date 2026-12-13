# church-ops-mcp

An [MCP](https://modelcontextprotocol.io) server for church ministries,
starting with worship: build the month's schedule, swap someone and
re-plan, explain why each person is where they are; track absences and
attendance; find forgotten and overused songs and candidates for a service
from the sermon's theme.

**The LLM interprets and explains; a deterministic optimizer decides.** A
schedule is never written by the model: it is built by
[`packages/core`](packages/core) under hard rules (coverage of every role,
monthly limits, fair rotation, absences), and saved only after a leader
approves it.

```mermaid
flowchart LR
    U[Leader] -- asks --> C[Claude / MCP client]
    C -- tools --> S[server]
    S --> K[core: rules + optimizer]
    S --> P{{DataSource}}
    P --> F[fixture: fictitious church]
    P --> A[church-ops API]
```

Data comes from [church-ops](https://github.com/maolivieri/church-ops)
through its API, or from a fictitious church generated from a seed (first
names of The Office characters) for demos and tests. No real person's data,
lyrics or chord charts live in this repository.

## Status

| Piece | State |
| ----- | ----- |
| Rules H1–H6 and optimizer v0 (coverage, fair rotation) | ✅ property-tested, benchmarked against brute force |
| Fixture church | ✅ |
| MCP server (stdio) with query tools | next |
| `build_schedule` / `swap_volunteer` / `explain_schedule`, repertoire | planned |
| church-ops adapter | waits for the church-ops API tickets |
| Remote server with leader login (OAuth) | later |

Built ticket by ticket by coding agents with
[agentic-dev-harness](https://github.com/maolivieri/agentic-dev-harness);
a human answers their questions, reviews and merges.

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
