# clawdotX ↔ server contract

This is the shared contract between the Python server maintained by Claude Code and the
clawdotX frontend maintained by Codex. It records current behavior, not planned behavior.
Keep frontend implementation detail in `surfaces/clawdotx/CLAUDE.md` and backend internals in
root `CLAUDE.md` or `docs/backend-scope.md`.

## Ownership and change order

- The server is the source of truth for the wire contract.
- Claude changes `coworker/**` and the backend tests. A breaking contract change must first
  provide a backward-compatible transition unless the user explicitly approves a coordinated
  break.
- Claude updates this document when server behavior changes.
- Codex then updates `surfaces/clawdotx/src/lib/protocol.ts`, the reducer, and the UI in a
  separate frontend change. Codex does not edit the Python source to make the mirror agree.

This two-step order keeps either revision usable while the other side catches up. When a
single atomic change is genuinely required, the user must explicitly assign that cross-boundary
task rather than either maintainer assuming ownership.

## Transport and authentication

One local FastAPI process, bound to `127.0.0.1` by default, is the backend. clawdotX uses two
channels:

- REST `/v1/*`, authenticated with the `X-OpenWorker-Token` header.
- WebSocket `/ws/session/<id>?agent=<persona>`, authenticated with the subprotocol
  `["openworker", <token>]` because browsers cannot set arbitrary handshake headers.

For standalone/dev startup without `COWORKER_API_TOKEN`, the server mints a fresh token at
`<state-dir>/sidecar-<port>.token` and deletes it on exit. A launcher-provided
`COWORKER_API_TOKEN` stays in memory and does not create that file. `<state-dir>` is
`~/.config/coworker` on macOS/Linux or `%APPDATA%\coworker` on Windows, overridable with
`COWORKER_STATE_DIR`. The frontend must not cache a generated token across server restarts.

Browser origins are checked by `_BASE_ORIGIN_PATTERN` in `coworker/server/app.py`. Requests
without an `Origin` header, such as native clients and tests, are deliberately allowed. A bad
token or disallowed browser origin closes a WebSocket with code `1008` before accept.

## Endpoints used by clawdotX

The frontend currently uses four of roughly ninety server endpoints:

- `GET /v1/settings`
- `/v1/sessions`
- `/v1/sessions/<id>/messages`
- `/ws/session/<id>?agent=<persona>`

An endpoint unused by the frontend is not automatically an unused agent capability. Tools are
registered into every session by `coworker/agent.py`; consult `docs/backend-scope.md` before
removing a subsystem.

## Events and client messages

The contract is mirrored by hand; there is no code generation.

- Outbound engine-event truth: `coworker/events.py` (`EventType`).
- Client-to-server message truth: the `kind ==` chain in `ws_session` in
  `coworker/server/app.py`.
- Server-synthesized events not necessarily present in `EventType`: `ready`, `turn_done`,
  `input_rejected`, `model_changed`, and `question_requested`.
- Permission-mode truth: `coworker/permissions.py` (`Mode`), mirrored as `Mode` / `MODES`.
- Approval-decision truth: `coworker/engine.py` (`ApprovalOutcome`), mirrored as `Decision`.
- Frontend mirror: `surfaces/clawdotx/src/lib/protocol.ts`; event handling lives in
  `surfaces/clawdotx/src/store.ts`.

Current known gap: the server accepts nine inbound kinds while clawdotX sends seven.
`directory_response` and `plan_response` are missing. Therefore `directory_requested` and
`plan_proposed` can block a turn waiting for a response. This is a live deadlock, not merely a
missing UI feature.

Attachment count and size limits are enforced in `coworker/server/app.py` and mirrored as
`MAX_ATTACHMENTS` and `MAX_ATTACHMENT_BYTES` in the frontend.

## Review checklist

For every contract change, compare:

1. Server has, client lacks — identify whether the server waits for the missing response.
2. Client has, server lacks — identify dead code or a missed rename.
3. Same name, different payload — compare required fields, optional fields, and value types.
4. Declared event, no reducer branch — a TypeScript declaration alone does not make the UI
   support an event.

Use `.claude/commands/protocol-sync.md` as the full vendor-neutral comparison procedure.
