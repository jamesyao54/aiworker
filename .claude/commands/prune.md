---
argument-hint: [subsystem, e.g. connectors | inbox | tui]
description: Cut one openworker subsystem clawdotX doesn't ship, end to end
---

Remove **$1** from the backend, following `docs/backend-scope.md`.

Read that file first. If `$1` is listed under **Decide**, stop and ask — those pass the
"capability the model uses mid-turn" test and are product calls, not cleanup. If it isn't
listed at all, say so and propose a verdict before touching anything.

Do the whole cut in one commit:

1. **Map it.** `grep -rn "$1" coworker/ tests/ pyproject.toml` and read every hit. Report
   what you found before editing — especially second-order edges (`connectors/` pulls in
   `cloud.py`, `web/` and `mcp/`; `personas/` is load-bearing for the default `cowork`
   agent every clawdotX session opens with).
2. **Read the module docstrings you're deleting.** They routinely name a constraint or an
   incident that outlives the feature. If one does, carry it into the commit body or into
   the code that keeps the constraint.
3. **Unwire the three assembly points**, in this order: `coworker/agent.py` (tool
   registration), `coworker/server/manager.py` (session build), `coworker/server/app.py`
   (routes). Nearly all coupling lives there.
4. **Delete the package and its tests together.** A suite that fails because the feature
   is gone is worse than no suite.
5. **Drop orphaned dependencies** from `pyproject.toml` (connectors → `slack-bolt`,
   `python-telegram-bot`, `aiohttp`; tui → `textual`). Check nothing else imports them.
6. **Verify:** `.venv/bin/pytest tests -q`, then `npm run typecheck` in
   `surfaces/clawdotx/`. `surfaces/gui/` may break — check, and say so plainly in the
   commit rather than silently leaving it broken.
7. **Update `docs/backend-scope.md`** — move the row to done and record the commit.

Commit body: what the feature did, and why clawdotX doesn't need it. That's the only
record a reviewer gets once the code is gone.

Report honestly at the end: lines removed, tests removed, anything left behind that you
couldn't cleanly untangle.
