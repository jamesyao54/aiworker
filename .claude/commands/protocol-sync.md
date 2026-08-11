---
description: Check surfaces/clawdotx/src/lib/protocol.ts against the Python server contract
---

`protocol.ts` is a hand-written mirror of the server's wire contract. Nothing enforces
agreement, so drift is silent until a turn hangs or an event renders as nothing.

Compare the three sources and report every mismatch.

**Server truth:**

- `coworker/events.py` — the `EventType` enum. Every member is an outbound event.
- `coworker/server/app.py`, `ws_session` handler (~line 1940) — the inbound `kind ==`
  chain. Every branch is a client → server message the server accepts.
- `coworker/server/app.py` — events the server *synthesizes* itself (`ready`, `turn_done`,
  `input_rejected`, `model_changed`, and the `question_requested` it emits), which are not
  in `EventType`.
- `coworker/permissions.py` — the `Mode` enum, mirrored as `Mode` / `MODES`.
- `coworker/engine.py` — `ApprovalOutcome`, mirrored as `Decision`. `manager.py`'s
  `approval_outcome` accepts extra aliases; note them but don't invent values.
- Attachment caps enforced in `app.py`, mirrored as `MAX_ATTACHMENTS` /
  `MAX_ATTACHMENT_BYTES`.

**Client:** `surfaces/clawdotx/src/lib/protocol.ts` (the type unions) and
`surfaces/clawdotx/src/store.ts` (the reducer — a type declared but never handled is its
own bug).

Report as three lists:

1. **Server has, client lacks** — and for each, whether it blocks the engine while it
   waits for a response. Blocking ones are deadlocks, not gaps. (Known today:
   `directory_response` and `plan_response`.)
2. **Client has, server lacks** — dead code, or a rename the client missed.
3. **Shape mismatches** — same name, different payload fields or types.

Then say which side should change for each. Don't edit anything unless asked, and respect the
active maintainer boundary:

- Claude changes the server and `docs/contracts/clawdotx-server.md`, then hands the frontend
  work to Codex.
- Codex changes `surfaces/clawdotx/src/lib/protocol.ts`, the reducer, and the UI, but does not
  change Python.
- Prefer a backward-compatible server change followed by a separate frontend change. Change
  both sides atomically only when the user explicitly assigns a cross-boundary task.
