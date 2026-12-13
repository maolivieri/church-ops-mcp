# Architecture

## Who decides what

| Who | Does | Never does |
| --- | ---- | ---------- |
| LLM (Claude, any MCP client) | turns a request into parameters (month, who travels, what to lock), picks the tool, explains the result | builds or changes a schedule "in its head"; invents availability or history |
| Optimizer (`packages/core`) | builds the schedule, enforces the rules, records how each seat was decided | network, database or model calls |
| church-ops (HTTP API) | stores the data; re-checks every write with its own rules; is the final authority | accepts a write without a leader's token |
| Leader (human) | approves a proposal before it is saved | — |

## Shape

```mermaid
flowchart LR
    U[Leader] -- asks --> C[Claude / MCP client]
    C -- tools, resources, prompts --> S[server]
    S --> K[core: rules, optimizer, analyses]
    S --> P{{DataSource}}
    P --> F[adapter-fixture<br/>fictitious, seeded]
    P --> A[adapter-church-ops<br/>HTTP API v1, leader token]
    A --> O[(church-ops<br/>Supabase)]
```

npm workspaces, one package per box:

| Package | Depends on | Status |
| ------- | ---------- | ------ |
| `@church-ops-mcp/core` | nothing (enforced by eslint `no-restricted-imports`) | rules H1–H5, optimizer v0 (S1, S2) |
| `@church-ops-mcp/adapter-fixture` | core | done |
| `@church-ops-mcp/adapter-church-ops` | core, zod | planned — needs church-ops API tickets |
| `@church-ops-mcp/server` | core, adapters, `@modelcontextprotocol/sdk` | planned |

TypeScript runs straight on Node (type stripping): no build step until a
package is published.

## Decisions

- **The core is pure.** Same input, same output; no I/O. It is tested
  without mocks, and it can be published and reused by church-ops itself if
  the app gets a "build schedule" button — the reason it is a separate
  package from the start, but not published yet.
- **Adapters behind one port.** `DataSource` in `core/src/ports.ts`. The same
  contract tests will run against the fixture and against the church-ops
  adapter (with a fake HTTP server built from the church-ops OpenAPI).
- **No shared code with church-ops.** The contract is the church-ops API and
  its OpenAPI document. Rules that exist in both (who can serve in a role, no
  duplicates) are re-checked by church-ops on every write: the optimizer
  proposes, the app accepts or refuses with a reason.
- **Two-step writes.** `build_schedule` returns a proposal; only
  `approve_schedule` saves it, after the leader says so. Writes carry the
  version read, so a change made in the app meanwhile is not overwritten.
- **Personal data.** The server asks for, and the API returns, ids and first
  names only. Attendance is for leaders only. Real data never enters this
  repository.

See [optimizer.md](optimizer.md) for the scheduling rules and algorithm.
