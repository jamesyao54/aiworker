---
description: Run the right checks for whatever the working tree touched
---

Look at `git status` / `git diff` and run only the checks the changes actually need.
Report real output — if something fails, show it rather than summarizing it away.

**Touched `coworker/` or `tests/`:**

```bash
.venv/bin/pytest tests -q
```

Narrow to the relevant files first if the change is small (`pytest tests/test_server.py -q`),
then run the full suite before declaring done. If `.venv` is missing, say so and point at
`bash packaging/setup_dev_env.sh` — don't silently fall back to a system Python.

**Touched `surfaces/clawdotx/`:** from that directory —

```bash
npm run typecheck && npm run build
```

This surface has no tests and no CI job. The typecheck is the only gate, and
`noUnusedLocals` / `noUnusedParameters` mean a leftover import fails it.

**Touched `surfaces/gui/`:** from that directory — `npx tsc --noEmit && npm test`. It's
being retired, so a failure here is worth reporting but not worth a detour to fix unless
the change caused it.

**Touched the wire contract** (`coworker/events.py`, `ws_session` in
`coworker/server/app.py`, or `protocol.ts`): also run `/protocol-sync`. A server-side contract
change must update `docs/contracts/clawdotx-server.md`; report the required Codex handoff rather
than editing the frontend from a Claude server task.

**Deleted a `coworker/` subsystem:** additionally confirm nothing still imports it
(`grep -rn "<module>" coworker/ tests/`), that no orphaned tests remain, and that
`pyproject.toml` no longer lists dependencies only that subsystem used.
