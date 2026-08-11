# Codex: clawdotX frontend maintainer

## Ownership

Codex owns the clawdotX frontend. Its normal write scope is:

- `surfaces/clawdotx/**`
- frontend-specific documentation and tests
- this `AGENTS.md` and narrower `AGENTS.md` files that govern the frontend

Codex may read the Python server to understand behavior, but must not modify `coworker/**`,
`tests/**`, `pyproject.toml`, backend packaging, or backend-only documentation unless the user
explicitly changes the ownership boundary for the task. `surfaces/gui/**` is a read-only
behavioral reference and is being retired.

Claude Code owns the server. Root `CLAUDE.md` contains its server-maintainer instructions.
Do not copy server implementation rules into this file.

## Before frontend work

1. Read `surfaces/clawdotx/CLAUDE.md`; it is the canonical frontend engineering guide shared
   by Claude Code and Codex.
2. For REST, WebSocket, authentication, event, message, permission-mode, or attachment work,
   read `docs/contracts/clawdotx-server.md`.
3. Inspect the relevant server implementation when the contract document is insufficient,
   but keep server files read-only.

## Cross-boundary changes

The server owns the wire contract; the frontend mirrors it in
`surfaces/clawdotx/src/lib/protocol.ts`. When frontend work requires a server change:

1. State the required server behavior and cite the current server files and symbols.
2. Do not implement the server change in the frontend task.
3. After Claude lands a backward-compatible server change and updates the shared contract,
   update the TypeScript mirror, reducer, and UI in a separate frontend change.
4. Run the protocol comparison described in `.claude/commands/protocol-sync.md`; the command
   is vendor-neutral even though Claude Code exposes it as a slash command.

Never silently make both sides agree by changing Python from a Codex frontend task.

## Verification

From `surfaces/clawdotx/`, run:

```bash
npm run typecheck && npm run build
```

The frontend currently has no test suite or CI job, so both checks are required before calling
a frontend change complete. Report any server dependency or unavailable runtime separately.

When a frontend change invalidates a durable claim in `surfaces/clawdotx/CLAUDE.md`, update that
guide in the same change. Do not duplicate shared wire-contract facts there; update or request an
update to `docs/contracts/clawdotx-server.md` according to ownership.
