# Backend scope — what clawdotX keeps from openworker

openworker's backend is ~38k lines of Python serving a broad consumer platform. clawdotX
ships a focused agent client. This file records which subsystems stay, which go, and the
dependency facts behind each call, so a deletion is a decision someone already made rather
than a judgement call in the middle of a diff.

**Status: proposal.** Nothing below has been deleted yet. Update the verdict column as
each cut lands, and note the commit.

## The two tests each subsystem has to pass

An openworker subsystem is usually two things at once, and they fail independently:

1. **A capability the model uses mid-turn.** `coworker/agent.py` registers tools into
   *every* session at build time, whatever surface opened it — so web search, memory,
   skills, scheduling and enabled connectors are in the model's tool list on a clawdotX
   turn today, with no clawdotX UI anywhere.
2. **A UI surface** with REST endpoints behind it.

clawdotX calls **4 of ~90 endpoints** (`/v1/settings`, `/v1/sessions`,
`/v1/sessions/<id>/messages`, `/ws/session/<id>`). That makes test 2 easy and nearly
unanimous — and useless on its own. A subsystem is only safe to delete when it fails
*both*.

## Where the coupling lives

Almost every subsystem is imported by the same three assembly points:

| Subsystem | Imported by |
|---|---|
| `connectors/` | `agent.py`, `server/app.py`, `server/manager.py`, `permissions.py`, `audit.py`, `cloud.py`, `automation/models.py` |
| `cloud.py` | `server/manager.py`, `connectors/integration_tools.py` |
| `inbox.py` | `server/app.py`, `server/manager.py`, `interactions.py` |
| `subscriptions.py` | `agent.py`, `server/app.py`, `server/manager.py` |
| `selfwake.py` | `agent.py`, `server/manager.py` |
| `automation/` | `agent.py`, `server/manager.py` |
| `memory/` | `agent.py`, `server/manager.py`, `cli.py`, `tui/app.py` |
| `skills/` | `agent.py`, `server/manager.py` |
| `personas/` | `agents/registry.py`, `server/manager.py`, `cloud.py` |
| `mcp/` | `server/app.py`, `server/manager.py`, `connectors/setup.py` |
| `web/` | `agent.py`, `server/manager.py`, `connectors/{integration_tools,browser_automation}.py` |
| `tui/` | `cli.py` |

`agent.py` + `server/manager.py` + `server/app.py` carry nearly all of it. That
concentration is what makes pruning tractable: a cut is "unwire three files, delete the
package, delete its tests".

Watch the second-order edges. `connectors/` pulls in `cloud.py`, `web/` and `mcp/`, so
cutting connectors shrinks three other decisions. `personas/` is load-bearing in a way its
size hides — `agents/registry.py` resolves *every* session's agent through it, including
the `cowork` default clawdotX opens with.

## Proposed verdicts

### Cut — fails both tests

| Subsystem | LOC | Tests | Why |
|---|---|---|---|
| `connectors/` | 13.5k | ~23 files | 25+ integrations (Slack, GitHub, Gmail, Calendar, HubSpot…), OAuth relays, per-account stores. clawdotX exposes none of it and has no UI to connect an account. Largest single win in the repo. |
| `cloud.py` | 689 | `test_cloud*.py` | Sign-in + the hosted persona gallery. A managed-cloud feature of the openworker product, not ours. |
| `inbox.py`, `inbox_routing.py`, `unrouted.py`, `interactions.py` | ~590 | ~5 files | Parks approvals from *unattended* runs (a Slack mention with nobody watching). clawdotX is an attended client: approvals go over the live WS. |
| `subscriptions.py`, `mentions.py` | ~360 | 2 files | Sessions listening to chat channels. Meaningless without connectors. |
| `selfwake.py`, `automation/` | ~965 | ~3 files | Scheduled/recurring runs and the agent waking itself. A background-daemon product shape; clawdotX has no scheduler UI and no daemon. |
| `tui/` | 257 | `test_tui.py` | Textual terminal client — a third surface we don't ship. Drops the `textual` dependency. |
| `connectors/experimental`, `testing/fake_slack` | — | `test_fake_slack.py` | Follow connectors out. |

Rough total: **~17k LOC of `coworker/` and ~40 test files.**

### Keep — core

`engine.py`, `agent.py`, `events.py`, `permissions.py`, `risk.py`, `compaction.py`,
`conversations.py`, `config.py`, `secrets.py`, `server/`, `providers/`, `tools/`,
`roots.py`, `attachments.py`, `environment.py`, `sessions.py`, `catalog.py`,
`workspace_trust.py`, `overrides.py`, `project.py`.

`providers/` (4.5k) is worth a second look later — six vendors is more than clawdotX
needs on day one — but it's cheap to keep and expensive to re-add, and the model picker
already surfaces it. Not part of this pass.

### Decide — passes test 1, fails test 2

These have no clawdotX UI but are live tools in the model's hands. Each one is a product
call, not a cleanup:

| Subsystem | LOC | The question |
|---|---|---|
| `memory/` | 525 | Cross-session recall. Real capability, no UI to inspect or delete what was learned. Keep the tools and add UI later, or cut until there's a design? |
| `skills/` | 785 | Anthropic SKILL.md progressive disclosure. Genuinely useful mid-turn; needs a folder of skills to matter. |
| `mcp/` | 665 | Third-party tool servers. Arguably the highest-leverage thing to *keep* — it's how clawdotX gets capability without us writing connectors. Note `connectors/setup.py` imports it; that edge disappears with connectors. |
| `web/` | 541 | Web search + fetch, with SSRF guards (`guard.py`) that took several security commits to get right. Cheap to keep, expensive to rebuild. Lean keep. |
| `audit.py` | 174 | Tool-call audit log. Upstream GUI has an `AuditView`; clawdotX doesn't. |
| `pdf_support.py` | 251 | PDF attachments for models without native support. clawdotX's composer accepts PDFs (`protocol.ts` `Attachment`), so this is **used** — keep unless attachments get cut. |
| `personas/` | 769 | Only 3 built-in surfaces (Code / Chat / Cowork) + `ops.md` matter; the install/gallery half goes with `cloud.py`. Likely trim rather than cut. |

## Doing a cut

1. Delete the package **and** its tests in the same commit. A suite failing because the
   feature is gone is worse than no suite.
2. Unwire the three assembly points: `agent.py` (tool registration), `server/manager.py`
   (session build), `server/app.py` (routes). Grep for the module name before assuming
   you got them all.
3. Drop newly-orphaned dependencies from `pyproject.toml` — cutting connectors should
   drop `slack-bolt`, `python-telegram-bot`, `aiohttp`; cutting the TUI drops `textual`.
4. Run `.venv/bin/pytest tests -q` and `npm run typecheck` in `surfaces/clawdotx/`.
5. Check `surfaces/gui/` still builds, or accept that it doesn't and say so in the commit.
   It's being retired; it just shouldn't break silently.
6. Write the commit body as: what the feature did, why clawdotX doesn't need it. That is
   the only record a reviewer gets.
