# Codex frontend scope

This directory is Codex's normal write scope. Before editing, read `CLAUDE.md` in this
directory; it is the canonical clawdotX frontend guide shared by Claude Code and Codex.

The Python server is read-only from a frontend task. Read
`../../docs/contracts/clawdotx-server.md` for the shared contract and inspect `../../coworker/`
only when implementation evidence is needed. If the server must change, prepare a handoff for
Claude instead of editing it.

After changes, run `npm run typecheck && npm run build` from this directory.
