#!/usr/bin/env python3
"""Keep the Claude docs true to the code, locally and with no credentials of their own.

Runs from a PostToolUse hook on Bash (.claude/settings.json). When the command was a
`git commit` or `gh pr create`, it maps the changed paths against a table of facts the docs
actually state, and hands the diff to `claude -p` to correct them. Uses your existing
`claude` login — no API key, no CI.

Edits are left UNCOMMITTED on purpose. An automation that is wrong about the wire contract
must not slip into a commit unreviewed; you amend or add a follow-up after reading them.

Exit 0 = nothing to say (the overwhelmingly common case, and the only safe default).
Exit 2 = wake the session with whatever went to stdout.

Written in Python rather than shell because the prompt it builds is full of quotes,
backticks and parentheses, and bash 3.2 — what macOS ships — mis-parses several of those
constructs inside command substitutions and heredocs. Three separate quoting bugs during
development is enough evidence.

The command filter lives HERE rather than in the hook's `if:` field, which did not filter
in practice — the hook ran on unrelated Bash calls. Never assume the harness narrowed the
input for you.
"""

from __future__ import annotations

import json
import os
import re
import shlex
import shutil
import subprocess
import sys

# Only these paths are ever edited.
DOCS = [
    "CLAUDE.md",
    "surfaces/clawdotx/CLAUDE.md",
    "docs/backend-scope.md",
    ".claude",
]

# path pattern → which doc, and which claim in it, the change can invalidate.
# Keep this in sync with what the docs actually assert: a rule matching a claim no doc
# makes is noise, and a claim with no rule is one nobody will notice going stale.
RULES: list[tuple[str, str]] = [
    (r"^coworker/events\.py",
     "CLAUDE.md + surfaces/clawdotx/CLAUDE.md — the event contract is mirrored BY HAND in "
     "surfaces/clawdotx/src/lib/protocol.ts; recheck the mirror and the stated inbound-kind counts"),
    (r"^coworker/server/app\.py",
     'CLAUDE.md "The server contract" — routes, the ws_session inbound kinds, the origin gate, '
     'and the "~line 1940" pointer'),
    (r"^surfaces/clawdotx/src/lib/protocol\.ts",
     "CLAUDE.md + surfaces/clawdotx/CLAUDE.md — whether the mirror still matches events.py, and "
     'whether the "9 accepted vs 7 implemented" gap still holds'),
    (r"^surfaces/clawdotx/src/store\.ts",
     "surfaces/clawdotx/CLAUDE.md — it cites store.ts line numbers for the unimplemented "
     "directory/plan responses"),
    (r"^coworker/agent\.py",
     'CLAUDE.md "Endpoints vs capabilities" — this file registers tools into every session, '
     "which is that whole section's basis"),
    (r"^coworker/permissions\.py",
     "CLAUDE.md — permission modes are mirrored as Mode/MODES in protocol.ts, and the "
     "empty-allowlist gotcha lives here"),
    (r"^coworker/config\.py",
     "CLAUDE.md gotchas — DEFAULT_ALLOWED_COMMANDS is documented as intentionally empty"),
    (r"^pyproject\.toml",
     'CLAUDE.md "Commands" and gotchas — the dependency set, the aisuite git pin, the Python '
     "3.10 floor"),
    (r"^\.github/workflows/",
     'CLAUDE.md "Commands" — the CI job list, including the claim that clawdotX has no job'),
    (r"^packaging/setup_dev_env\.sh",
     'CLAUDE.md "Commands" — the bootstrap step is quoted verbatim'),
    (r"^surfaces/clawdotx/package\.json",
     "surfaces/clawdotx/CLAUDE.md — scripts, and the stack list (React 19 / Tailwind 4 / "
     "zustand / shadcn)"),
    (r"^surfaces/clawdotx/vite\.config\.ts",
     'surfaces/clawdotx/CLAUDE.md — port 1421, the dev-only /__token endpoint, base:"./"'),
    (r"^surfaces/clawdotx/src/index\.css",
     "surfaces/clawdotx/CLAUDE.md — the brand tokens and the coral-is-the-only-saturated-colour "
     "rule"),
    (r"^\.claude/",
     'CLAUDE.md "These docs maintain themselves" — the hook and its RULES table are described '
     "there"),
]

RULES_RE = [(re.compile(p), advice) for p, advice in RULES]


def git(*args: str) -> str:
    """Run git, returning stdout. Empty string on any failure — this tool never raises."""
    try:
        out = subprocess.run(
            ["git", *args], capture_output=True, text=True, timeout=30, check=False
        )
        return out.stdout if out.returncode == 0 else ""
    except Exception:
        return ""


def classify(command: str) -> str | None:
    """`commit`, `pr`, or None when this Bash call is none of our business.

    Matches on the FIRST token of each shell segment, not on a substring: `echo git commit`
    is not a commit, while `cd x && git commit -m y` is. Splitting on separators is what
    makes the realistic chained form work.

    Tokens are compared exactly, so `git -C /repo commit` matches (global flags and their
    values are just tokens in between) while `git log --grep=commit` does not.

    Tokenizing with shlex rather than str.split is load-bearing: a command that carries
    shell syntax as DATA — a test fixture, an echoed script, a -c program — would otherwise
    self-trigger. That is not hypothetical; splitting on whitespace made this hook fire on
    its own unit tests, whose fixtures contain the string "&& git commit -m y".
    """
    try:
        lexer = shlex.shlex(command, posix=True, punctuation_chars=True)
        lexer.whitespace_split = True
        all_tokens = list(lexer)
    except ValueError:
        return None  # unbalanced quotes; not worth guessing at

    segments: list[list[str]] = [[]]
    for tok in all_tokens:
        if tok in ("&&", "||", ";", "|", "&", "\n"):
            segments.append([])
        else:
            segments[-1].append(tok)

    for tokens in segments:
        tokens = list(tokens)
        if not tokens:
            continue
        # Skip leading VAR=value assignments, which precede the real command.
        while tokens and re.fullmatch(r"[A-Za-z_][A-Za-z0-9_]*=.*", tokens[0]):
            tokens.pop(0)
        if not tokens:
            continue
        if tokens[0] == "git" and "commit" in tokens[1:]:
            # An --amend of our own follow-up would re-run this over the same diff.
            return None if "--amend" in tokens else "commit"
        if tokens[0] == "gh" and "pr" in tokens[1:] and "create" in tokens[1:]:
            return "pr"
    return None


def main() -> int:
    # The nested `claude -p` loads this same settings.json. It is restricted to Read/Edit
    # and so cannot run Bash at all, but a hook able to spawn itself is not something to
    # leave to a tool allowlist.
    if os.environ.get("CLAUDE_DOCS_SYNC"):
        return 0

    try:
        payload = json.load(sys.stdin)
    except Exception:
        return 0

    mode = classify(str(payload.get("tool_input", {}).get("command", "")))
    if mode is None:
        return 0

    if not git("rev-parse", "--git-dir"):
        return 0

    if mode == "pr":
        base = (git("merge-base", "HEAD", "origin/main")
                or git("merge-base", "HEAD", "main")).strip()
        if not base:
            return 0
        rng = f"{base}...HEAD"
        files = git("diff", "--name-only", rng)
        status = git("diff", "--name-status", rng)
        what = "This branch"
    else:
        rng = "HEAD~1...HEAD"
        files = git("diff-tree", "--no-commit-id", "--name-only", "-r", "HEAD")
        status = git("diff-tree", "--no-commit-id", "--name-status", "-r", "HEAD")
        what = "The commit just made"

    paths = [p for p in files.splitlines() if p.strip()]
    if not paths:
        return 0

    hits: list[str] = []
    for pattern, advice in RULES_RE:
        matched = [p for p in paths if pattern.search(p)][:3]
        if matched:
            hits.append(f"- {' '.join(matched)} → {advice}")

    # A deleted coworker/ package is the change docs/backend-scope.md exists to track.
    deleted = [
        line.split("\t", 1)[1]
        for line in status.splitlines()
        if line.startswith("D\t") and "\t" in line and line.split("\t", 1)[1].startswith("coworker/")
    ][:5]
    if deleted:
        hits.append(
            f"- deleted: {' '.join(deleted)} → docs/backend-scope.md — move the row to done and "
            "record the commit; also fix the [core]/[cut]/[decide] tags in CLAUDE.md's layout block"
        )

    if not hits:
        return 0

    hit_text = "\n".join(hits)
    docs_text = " ".join(DOCS)

    if shutil.which("claude") is None:
        print(
            f"{what} touched files these docs describe, and `claude` is not on PATH to update "
            f"them automatically. Check by hand:\n\n{hit_text}\n\nDocs in scope: {docs_text}"
        )
        return 2

    # Lockfiles are generated and would eat the whole budget.
    diff = git("diff", rng, "--", ".", ":(exclude)*.lock", ":(exclude)package-lock.json")[:120_000]

    prompt = f"""You are maintaining this repository's Claude documentation so it stays true to the code.
Read CLAUDE.md first — it explains what this fork is and how the pieces fit.

{what} touched files the docs describe. Here is the diff:

{diff}

Claims that may now be wrong, by path:

{hit_text}

You may edit ONLY these: {docs_text}

Rules:
- Correct only claims the diff actually falsified. A claim that is still true stays EXACTLY
  as written — do not rephrase, reorder, expand, or "improve" prose.
- Verify line-number and route pointers ("~line 1940", "store.ts:336") against the code as
  it now stands. Delete a pointer whose target is gone.
- Never document something this change did not touch. This is drift correction, not new
  documentation.
- House style: explain WHY and name the constraint that forced the code; lines under ~100
  columns; prose and code comments in English (clawdotX's user-facing UI strings stay Chinese).
- If nothing stated in the docs actually changed, edit nothing. That is the expected outcome
  most of the time, and a perfectly good result."""

    before = git("status", "--porcelain", "--", *DOCS)
    env = {**os.environ, "CLAUDE_DOCS_SYNC": "1"}
    try:
        subprocess.run(
            ["claude", "-p", prompt,
             "--model", "claude-sonnet-5",
             "--allowedTools", "Read,Edit",
             "--max-turns", "20"],
            env=env, capture_output=True, text=True, timeout=600, check=False,
        )
    except Exception:
        return 0  # a failed doc sync is never worth interrupting the session over

    if git("status", "--porcelain", "--", *DOCS) == before:
        return 0

    print(
        "The Claude docs were auto-updated against this change; the edits are UNCOMMITTED in "
        "the working tree. Review them before amending or adding a follow-up commit — treat "
        "them as a first draft and revert anything wrong:\n\n"
        + git("diff", "--stat", "--", *DOCS)
    )
    return 2


if __name__ == "__main__":
    try:
        sys.exit(main())
    except Exception:
        sys.exit(0)  # never break a commit over documentation
