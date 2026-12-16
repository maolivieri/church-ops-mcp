# Architecture

## Who decides what

| Who | Does | Never does |
| --- | ---- | ---------- |
| LLM (Claude, any MCP client) | turns a request into parameters (month, who travels, what to lock), picks the tool, explains the result | builds or changes a schedule "in its head"; invents availability or history |
| church-ops (HTTP API) | stores the data and the business rules; its optimizer builds proposals with the reasons; re-checks every write; is the final authority | accepts a request without a leader's key |
| This server | turns tools into API calls as the leader who uses it; computes read-only analyses; keeps the two-step write | decides who serves where |
| Leader (human) | approves a proposal before it is saved | — |

## Shape

```mermaid
flowchart LR
    U[Leader] -- asks --> C[Claude / MCP client]
    C -- tools, resources, prompts --> S[server]
    S --> K[core: types, port,<br/>read-only analyses]
    S --> P{{DataSource}}
    P -.tests.-> F[adapter-fixture<br/>fake church-ops]
    P --> A[adapter-church-ops<br/>HTTP API v1, leader's own key]
    A --> O[(church-ops<br/>rules + optimizer<br/>Supabase)]
```

npm workspaces, one package per box:

| Package | Depends on | Status |
| ------- | ---------- | ------ |
| `@church-ops-mcp/core` | nothing (enforced by eslint `no-restricted-imports`) | types + `DataSource`; analyses planned |
| `@church-ops-mcp/adapter-fixture` | core | fake church-ops for tests |
| `@church-ops-mcp/adapter-church-ops` | core, zod | planned — needs church-ops API tickets |
| `@church-ops-mcp/server` | core, adapters, `@modelcontextprotocol/sdk`, zod | stdio server: `get_schedule`, `church-ops://roster`, `church-ops://schedule/{yyyy-mm}`; fixture source only (`CHURCH_OPS_SOURCE=fixture`) |

TypeScript runs straight on Node (type stripping): no build step until a
package is published.

## Decisions

- **Business rules live in church-ops** ([ADR 0002](../harness/adr/0002-business-rules-live-in-church-ops.md)):
  one rule, one place, next to the data. The app gets "build schedule" without
  an LLM; this server cannot drift from it.
- **The core is pure** and holds no rules: types, the port and read-only
  analyses over what the API returns.
- **Adapters behind one port.** `DataSource` in `core/src/ports.ts`. The same
  contract tests will run against the fixture and against the church-ops
  adapter (with a fake HTTP server built from the church-ops OpenAPI).
- **No shared code with church-ops.** The contract is the church-ops API and
  its OpenAPI document.
- **Credentials are the user's.** The server has none of its own. Locally it
  uses the personal key the leader creates in church-ops; remotely, the
  leader signs in with church-ops (OAuth) and the server acts with that token.
- **Two-step writes.** `build_schedule` returns a proposal; only
  `approve_schedule` saves it, after the leader says so. Writes carry the
  version read, so a change made in the app meanwhile is not overwritten.
- **Personal data.** The server asks for, and the API returns, ids and first
  names only. Attendance is for leaders only. Real data never enters this
  repository.

See [optimizer.md](optimizer.md) for where the optimizer went and its reference implementation.
