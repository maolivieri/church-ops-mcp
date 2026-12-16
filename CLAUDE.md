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
results; deterministic code decides.** That code lives in
[church-ops](https://github.com/maolivieri/church-ops), the system that holds
the data: its business rules and its schedule optimizer. **This repository has
no business rules.** It asks church-ops through its HTTP API — acting as the
leader who uses it, with that leader's own key — and never imports church-ops
code. Writes are two-step: a tool asks for a proposal, the leader approves, a
second tool saves it.

For tests and development, `adapter-fixture` is a fake church-ops with
fictitious data.

Work arrives as GitHub issues and is built by agents through the workflow from
[agentic-dev-harness](https://github.com/maolivieri/agentic-dev-harness). A
human answers questions, reviews and merges. Never merge.

## Layout

| Path | What |
| ---- | ---- |
| `packages/core/` | Domain types, the `DataSource` port, read-only analyses (planned). **Pure TypeScript: no I/O, no dependencies, only relative imports** (the linter enforces it). **No business rules** — who may serve where, limits and the optimizer belong to church-ops. |
| `packages/core/src/ports.ts` | `DataSource`: the interface every adapter implements. |
| `packages/adapter-fixture/` | A fake church-ops: fictitious church generated from a seed (first names of The Office characters) and a deliberately naive stand-in for the optimizer. Tests and development only. |
| `packages/adapter-church-ops/` | _(planned)_ HTTP client for the church-ops API v1, leader token. |
| `packages/server/` | _(planned)_ The MCP server: stdio first, remote with OAuth later. |
| `docs/architecture.md` | How it is built and why. Read before changing structure. |
| `docs/optimizer.md` | Where the optimizer went (church-ops) and the reference implementation. |
| `harness/` | The agentic workflow: constitution, domain glossary and rules, ADRs, specs, memory. |

## Commands

```bash
npm ci                 # install
npm run lint           # eslint
npm run typecheck      # tsc
npm test               # vitest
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
- **No business rules here.** If a ticket needs a rule (who can serve, limits,
  how a schedule is built), it belongs in church-ops: say so in the issue and
  stop. Read-only analyses over data the API returns (attendance counts,
  partnerships, forgotten songs) are fine, deterministic and tested.
- Explanations come from the data church-ops returns (reasons, load,
  capacity), never from the model's guess.
- No `Math.random` or `Date.now` in `packages/core`; sort before iterating
  over input. Example tests read like a leader would say them.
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
- let a tool write a schedule church-ops did not propose, or write without
  the leader's explicit approval step;
- disable, skip or loosen a test to make CI pass;
- use `--permission-mode bypassPermissions`.

If the ticket is unclear, ask one round of specific questions instead of
guessing. If you are blocked, say what blocked you and stop.

## Agentic harness

@harness/HARNESS.md
