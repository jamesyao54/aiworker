# CLAUDE.md

## What this repo is

A **hard fork** of [openworker](https://github.com/andrewyng/openworker) (`origin` is
`jamesyao54/aiworker`), being turned into one product: **clawdotX**, our own agent client.

This is not a downstream that tracks upstream. The direction is:

1. **`surfaces/clawdotx/` is the product.** Build it out freely.
2. **`coworker/` is ours to cut down and customize.** openworker ships a broad
   consumer platform — 25+ connectors, an inbox, subscriptions, a cloud persona gallery,
   a TUI. clawdotX needs a fraction of it. Deleting what we don't ship is the plan, not a
   regression.
3. **Upstream merges are not a constraint.** Don't preserve a seam, a config flag, or a
   dead code path "so the merge stays clean". There is no merge.

What *is* a constraint: `tests/` and `surfaces/gui/` currently prove the backend works.
Cutting a subsystem means cutting its tests in the same change — a suite that fails
because the feature is gone is worse than no suite. See `docs/backend-scope.md` for what
is in scope, what is out, and the dependency facts behind each call.

`surfaces/gui` (the upstream React 18 + Tauri client) stays useful as a **read-only spec**
while it lasts: it exercises nearly every endpoint and event, so it answers "how is this
supposed to behave" faster than reading the Python. Don't invest in it.

## Maintainer ownership

Claude Code owns the Python server. Its normal write scope is `coworker/**`, `tests/**`,
`pyproject.toml`, backend packaging, `docs/backend-scope.md`, and server-facing shared contract
documentation. Codex owns `surfaces/clawdotx/**`.

You may read clawdotX to understand compatibility and verify a server change, but do not edit
it from a server task. When a server change affects the client contract, land a
backward-compatible server change first, update `docs/contracts/clawdotx-server.md`, and hand
the frontend update to Codex. Do not make both sides agree by quietly editing the TypeScript
mirror. A user may explicitly assign a cross-boundary task; absent that instruction, keep the
ownership split.

## Layout

```
coworker/            Python backend — the local agent server
  engine.py            TurnEngine: the agent loop (model ↔ tools), emits Events   [core]
  agent.py             assembles Agent + tools + permissions into a TurnEngine    [core]
  events.py            EventType — the contract clawdotX renders                  [core]
  permissions.py       allow / deny / ask-user per tool call; risk.py classifies  [core]
  compaction.py        history compaction when the context window fills           [core]
  conversations.py     transcript persistence (what /v1/sessions replays)         [core]
  server/app.py        FastAPI: /v1/* REST + /ws/session/<id>                     [core]
  server/manager.py    SessionManager — session lifecycle, approval routing       [core]
  providers/           per-vendor ProviderClients behind ProviderRouter           [core]
  tools/               files, shell, search, git, todo, plan, ask, subagent       [core]
  connectors/          Slack, GitHub, Gmail, … 13.5k LOC                          [cut]
  cloud.py inbox.py subscriptions.py selfwake.py automation/  tui/                [cut]
  mcp/ memory/ skills/ personas/ web/ audit.py pdf_support.py                     [decide]
surfaces/clawdotx/   THE PRODUCT — React 19 + Vite + Tailwind 4 + zustand + shadcn
surfaces/gui/        upstream client — read-only reference, being retired
stt/                 speech-to-text sidecar (Rust)
packaging/           DMG / Windows installers, dev bootstrap
tests/               backend pytest suite (95 files) — prune alongside the backend
docs/backend-scope.md  what stays, what goes, and why
```

The `[cut]` / `[decide]` tags track intent, not current state. `docs/backend-scope.md` is
the live version — read it before deleting anything, and update it when scope moves.

## Commands

```bash
bash packaging/setup_dev_env.sh            # one-time: creates .venv
```

Backend (from repo root):

```bash
.venv/bin/openworker-server --cwd ~/some/project --port 8765
```

```bash
.venv/bin/pytest tests -q
```

clawdotX (from `surfaces/clawdotx/`, needs the server running):

```bash
npm run dev
```

```bash
npm run typecheck && npm run build
```

CI (`.github/workflows/ci.yml`) runs `pytest`, `gui-unit` (upstream GUI tsc + vitest) and
`gui-e2e`. **clawdotX is in no CI job** — nothing checks it on push, so run
`npm run typecheck` yourself before calling a change good. Adding a clawdotx job (and
dropping the two gui jobs once that surface is retired) is pending work.

## These docs maintain themselves (partly)

CLAUDE.md is read into the context of every Claude session in this repo, while Codex reads
`AGENTS.md`. Shared contract facts live in `docs/contracts/clawdotx-server.md`; a stale claim
in any of these files silently misinforms future changes.

`.claude/hooks/docs_drift.py` pushes back on drift in server-owned agent docs. It runs from a
`PostToolUse` hook on Bash; when the command was a `git commit` or `gh pr create`, it maps the
changed paths against a table of claims and hands the diff plus the specific hits to
`claude -p`, which corrects them. It uses your existing `claude` login — no API key, no
repository secret, no CI. `--allowedTools Read,Edit` plus an explicit document whitelist and
maintainer-ownership rule in the prompt keep it off both source trees. Frontend guide
maintenance belongs to Codex.

It runs in the background (`asyncRewake`), so it never makes you wait on a commit, and its
edits are left **uncommitted on purpose**: it wakes the session to tell you what changed,
and you amend or add a follow-up after reading. Treat its output as a first draft and
revert freely — an automation that is confidently wrong about the wire contract is exactly
the failure this section exists to prevent.

Maintaining it:

- **When you add a durable claim to a doc** — a line number, a count, a command, a version
  — add its source path to the `RULES` table in that script. A claim with no rule is one
  nothing will notice going stale.
- **The command filter lives in the script, not in the hook's `if:` field.** `if:` did not
  filter in practice; the hook ran on unrelated Bash calls. Never assume the harness
  narrowed the input.
- **Tokenizing uses `shlex`, not `str.split`.** A command carrying shell syntax as *data* —
  a test fixture, an echoed script, a `python3 -c` program — otherwise self-triggers. That
  is not hypothetical: it fired on its own unit tests.
- The script exits 0 on every internal failure. A documentation tool must never break a
  commit.

`.claude/hooks/post_merge_sync.py` is the other half of the same hook. After a
`gh pr merge` it fetches, switches to the default branch and fast-forwards — the branch you
just merged is dead history, and starting the next task from it is the mistake this
prevents. It is synchronous (it mutates the working tree, and a background checkout racing
your next git command is worse than a two-second wait) and it reports the switch back into
the session, so the model's idea of the current branch changes with it.

It refuses, with a reason, rather than forcing: a dirty working tree, a default branch
already checked out in another worktree (git forbids that, and it is the normal state under
`.claude/worktrees/`), or a pull that would not fast-forward.

## The server contract

Read `docs/contracts/clawdotx-server.md` before changing REST routes, WebSocket behavior,
authentication, events, permission modes, approvals, or attachments. It is the shared
contract and handoff point between the Claude-maintained server and Codex-maintained frontend.
Server code remains the implementation source of truth; update the contract document in the
same server change whenever observable behavior moves.

## Endpoints vs capabilities

`coworker/agent.py` registers tools into **every** session at build time, whatever surface
opened it. So `memory`, `skills`, `web` search/fetch, `automation` scheduling, `selfwake`,
`subscriptions` and enabled connectors are all in the model's tool list on a clawdotX turn
even though clawdotX has no UI for any of them.

Two consequences:

- Deleting a subsystem is not just deleting a folder. It means unwiring `agent.py`,
  `server/manager.py` and `server/app.py` — the three assembly points where nearly all
  coupling lives. That concentration is what makes pruning tractable.
- "clawdotX never calls `/v1/skills`" does **not** mean the agent shouldn't have skills.
  Judge each subsystem as a *capability the model uses mid-turn* first, and as a *UI
  surface* second. `docs/backend-scope.md` records which test each one passed or failed.

## Conventions

Python:

- `from __future__ import annotations` at the top of every module; builtin generics
  (`list[str]`, `dict[str, Any]`), `Optional[X]` for nullables.
- Lines wrap at ~100 columns. No linter or formatter is configured — match surrounding
  style rather than reformatting.
- **Module docstrings explain the design, not the mechanics.** Comments say *why*, and
  the good ones name the incident that forced the code (`tests/conftest.py` records the
  date real telemetry leaked out of a test run). Keep that when editing; write new
  comments the same way. When deleting a subsystem, read its docstring first — it
  often names a constraint that outlives the feature.
- Registry/descriptor pattern recurs: connectors, providers, web-search and personas each
  declare data (`Field`s, `build()`, `validate()`) that a UI renders dynamically.

TypeScript (both surfaces): `strict`, plus `noUnusedLocals` / `noUnusedParameters` — an
unused import fails the typecheck.

Tests: `tests/test_<area>.py`, `asyncio_mode = "auto"` (bare `async def`, no decorator).
Every test gets an isolated state dir from the autouse `_isolated_state_dir` fixture —
never write to the real one.

Commits: Conventional Commits with a scope (`feat(surfaces):`, `fix(server):`,
`security:`, `ci:`, `docs:`). Bodies here are long and argue the decision — say what
forced the choice and what the alternative would have cost. For deletions, say what the
feature did and why clawdotX doesn't need it, so the removal is reviewable without
`git log` archaeology.

## Gotchas

- **Python floor is 3.10**, CI runs 3.12. `tomllib` is 3.11+, so `config.py` falls back to
  `tomli`. Anything stdlib-new needs the same treatment.
- `DEFAULT_ALLOWED_COMMANDS` is intentionally **empty**. There is no generally safe
  executable — nominally read-only programs read secrets, expand env vars, or exec
  helpers. Don't add entries; users opt in via their own global config.
- Secrets never enter model context, prompts, or traces (`secrets.py`). Values may be
  `${ENV_VAR}` references resolved at read time. Keep that property through any refactor.
- `aisuite` is pinned to a git commit in `pyproject.toml`, not a PyPI version. It supplies
  tool-schema generation (`tools/registry.py`) and skill loading — dropping it is a real
  project, not a dependency swap.
- The two surfaces are on **different major versions** of React (19 vs 18) and Tailwind
  (4 vs 3). Code does not port between them by copy-paste.
- Deleting a `coworker/` package usually orphans tests and `pyproject.toml` dependencies.
  Grep `tests/` and prune the dependency list in the same commit, or CI goes red on an
  import error unrelated to the change.
