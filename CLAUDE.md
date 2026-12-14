# CLAUDE.md

Read this first. It is the contract between this repository and any agent
working in it.

## What this repository is

**church-ops-mcp** — an MCP server for church ministries, starting with
worship: schedules (availability, absences, attendance, fair rotation,
building and changing the month's schedule, explaining it) and repertoire
(song history, forgotten and overused songs, candidates for a service from
the sermon's theme).

The rule everything else follows: **the LLM interprets requests and explains
results; deterministic code decides.** A schedule is built and checked by the
optimizer in `packages/core`, never written by the model. Writes are two-step:
a tool proposes, a leader approves.

Data comes from [church-ops](https://github.com/maolivieri/church-ops) through
its HTTP API only — this repository never imports church-ops code — or from
the fictitious fixture for demos and tests.

Work arrives as GitHub issues and is built by agents through the workflow from
[agentic-dev-harness](https://github.com/maolivieri/agentic-dev-harness). A
human answers questions, reviews and merges. Never merge.

## Layout

| Path | What |
| ---- | ---- |
| `packages/core/` | Domain types, hard rules, the optimizer, analyses. **Pure TypeScript: no I/O, no dependencies, only relative imports** (the linter enforces it). Rules live here and nowhere else. |
| `packages/core/src/ports.ts` | `DataSource`: the interface every adapter implements. |
| `packages/adapter-fixture/` | Fictitious church generated from a seed (first names of The Office characters). Demos and tests. |
| `packages/adapter-church-ops/` | _(planned)_ HTTP client for the church-ops API v1, leader token. |
| `packages/server/` | _(planned)_ The MCP server: stdio first, remote with OAuth later. |
| `docs/architecture.md` | How it is built and why. Read before changing structure. |
| `docs/optimizer.md` | Hard rules H1–H6, objectives S1–S6, the algorithm, its measured limits. |
| `harness/` | The agentic workflow: constitution, domain glossary and rules, ADRs, specs, memory. |

## Commands

```bash
npm ci                 # install
npm run lint           # eslint
npm run typecheck      # tsc
npm test               # vitest (unit, property-based, benchmark)
```

**Before opening a PR, run lint, typecheck and test — all must pass.**

TypeScript runs directly on Node ≥ 22.18 (type stripping): import local files
with the `.ts` extension; use only erasable syntax (no `enum`, no parameter
properties, no `namespace`).

## Conventions

- TypeScript strict. No `any`; no `@ts-ignore` without a comment saying why.
- Code, comments, commit messages, docs, tool names: **English**. Text the
  server returns for people: **Brazilian Portuguese** is fine; the LLM speaks
  the user's language.
- The optimizer is **deterministic**: no `Math.random`, no `Date.now`, no
  iteration over unordered input without sorting first. Every tie is broken by
  a stable order (ultimately the id, by code point).
- A new hard rule or objective = code in `packages/core` + tests + a row in
  `docs/optimizer.md` and `harness/domain/rules.md`. Explanations come from
  the optimizer's data, never from the model's guess.
- Property-based tests (fast-check) for anything the optimizer promises "for
  every input". Example tests read like a leader would say them.
- Dates are calendar days (`YYYY-MM-DD`) and times `HH:MM`, as text. Never
  convert them through `Date` in local time.
- Keep PRs to one ticket. Unrelated problems go in the PR description under
  "Noticed".

## Limits

You may, without asking: read any file except the ones below, edit code and
tests, run the commands above.

**Ask in the issue or PR first** before you:
- add or upgrade a dependency (`packages/core` must stay dependency-free —
  never add one there);
- change `CLAUDE.md`, `docs/`, `.claude/` or anything in `.github/`;
- add an external service or network call, or change the church-ops API
  contract the adapter relies on.

**Never:**
- merge, approve, force-push, or push to `main`;
- read or print `.env` files or anything under the root `data/` folder;
- put real people's data anywhere in this repository — code, tests,
  fixtures, docs, screenshots. Names, absences and attendance are personal
  data (LGPD). Use the fixture generator (fictitious first names);
- add song lyrics or chord charts — metadata (title, key, BPM, themes) and an
  external link only;
- let a tool write a schedule the optimizer did not produce, or write without
  the leader's explicit approval step;
- disable, skip or loosen a test (or raise a benchmark limit) to make CI pass;
- use `--permission-mode bypassPermissions`.

If the ticket is unclear, ask one round of specific questions instead of
guessing. If you are blocked, say what blocked you and stop.

## Agentic harness

@harness/HARNESS.md
