#!/usr/bin/env python3
"""After a PR is merged, leave the local repo on an up-to-date default branch.

Runs from a PostToolUse hook on Bash (.claude/settings.json). When the command was a
`gh pr merge`, the branch you are standing on is now dead history: the next piece of work
started from it would be based on a branch that will never advance again. This fetches,
switches to the default branch, and fast-forwards it.

Synchronous rather than async, unlike the docs hook: this one MUTATES the working tree, and
a background checkout racing the next git command is a much worse failure than a two-second
wait. It reports the switch back into the session too — the model's idea of which branch it
is on has to change, or its next commit lands somewhere surprising.

Refuses to act, with a reason, when acting would lose work or fail:
  - a dirty working tree (uncommitted changes would be dragged onto the default branch)
  - a linked worktree whose default branch is checked out elsewhere (git forbids it)
  - a non-fast-forward pull (local commits on the default branch that need a real merge)

Exit 0 always. A convenience must never fail a command that already succeeded.
"""

from __future__ import annotations

import json
import re
import shlex
import subprocess
import sys
from pathlib import Path


def git(*args: str) -> tuple[int, str]:
    """Run git, returning (returncode, stdout+stderr stripped)."""
    try:
        p = subprocess.run(
            ["git", *args], capture_output=True, text=True, timeout=120, check=False
        )
        return p.returncode, (p.stdout + p.stderr).strip()
    except Exception as exc:  # noqa: BLE001 — a convenience hook reports, never raises
        return 1, str(exc)


def is_pr_merge(command: str) -> bool:
    """True only for a real `gh pr merge` invocation.

    Same shlex tokenizing as docs_drift.py, for the same reason: a command carrying shell
    syntax as data must not self-trigger.
    """
    try:
        lexer = shlex.shlex(command, posix=True, punctuation_chars=True)
        lexer.whitespace_split = True
        tokens = list(lexer)
    except ValueError:
        return False

    segments: list[list[str]] = [[]]
    for tok in tokens:
        if tok in ("&&", "||", ";", "|", "&", "\n"):
            segments.append([])
        else:
            segments[-1].append(tok)

    for seg in segments:
        while seg and re.fullmatch(r"[A-Za-z_][A-Za-z0-9_]*=.*", seg[0]):
            seg.pop(0)
        if len(seg) >= 3 and seg[0] == "gh" and seg[1] == "pr" and seg[2] == "merge":
            return True
    return False


def default_branch() -> str:
    """Whatever origin actually points HEAD at, falling back to main."""
    code, out = git("symbolic-ref", "--short", "refs/remotes/origin/HEAD")
    if code == 0 and out.startswith("origin/"):
        return out[len("origin/"):]
    return "main"


def checked_out_elsewhere(branch: str) -> str | None:
    """Path of another worktree holding `branch`, if any.

    git refuses to check out a branch that is live in a second worktree, which is the normal
    state when this repo is being worked in a .claude/worktrees/ checkout.
    """
    code, out = git("worktree", "list", "--porcelain")
    if code != 0:
        return None
    here = str(Path.cwd().resolve())
    path = None
    for line in out.splitlines():
        if line.startswith("worktree "):
            path = line[len("worktree "):].strip()
        elif line.strip() == f"branch refs/heads/{branch}" and path:
            try:
                same = Path(path).resolve() == Path(here).resolve()
            except OSError:
                same = False
            if not same:
                return path
    return None


def emit(user_msg: str, model_msg: str) -> None:
    print(json.dumps({
        "systemMessage": user_msg,
        "hookSpecificOutput": {
            "hookEventName": "PostToolUse",
            "additionalContext": model_msg,
        },
    }))


def main() -> int:
    try:
        payload = json.load(sys.stdin)
    except Exception:
        return 0

    if not is_pr_merge(str(payload.get("tool_input", {}).get("command", ""))):
        return 0
    if git("rev-parse", "--git-dir")[0] != 0:
        return 0

    branch = default_branch()
    current = git("rev-parse", "--abbrev-ref", "HEAD")[1]

    # Fetch first: it is always safe, and it is the part that matters most even when the
    # switch below is refused.
    git("fetch", "origin", "--prune")

    dirty = git("status", "--porcelain")[1]
    if dirty:
        emit(
            f"PR merged. Fetched origin, but stayed on {current} — the working tree has "
            "uncommitted changes.",
            f"A PR was merged. origin was fetched, but the checkout stayed on '{current}' "
            f"because the working tree is dirty. Do NOT switch to {branch} until those "
            "changes are committed or stashed.",
        )
        return 0

    if current == branch:
        code, out = git("pull", "--ff-only")
        emit(
            f"PR merged. Already on {branch}; fast-forwarded.",
            f"A PR was merged. Already on '{branch}' and fast-forwarded it. "
            + ("" if code == 0 else f"The pull did not succeed cleanly: {out}"),
        )
        return 0

    other = checked_out_elsewhere(branch)
    if other:
        emit(
            f"PR merged. Cannot switch to {branch} here — it is checked out in another "
            f"worktree ({other}). Fetched only.",
            f"A PR was merged. This is a linked worktree and '{branch}' is checked out at "
            f"{other}, so git will not check it out here. Still on '{current}'. Continue "
            f"work in {other}, or create a fresh branch here from origin/{branch}.",
        )
        return 0

    code, out = git("checkout", branch)
    if code != 0:
        emit(
            f"PR merged. Could not switch to {branch}: {out.splitlines()[0] if out else ''}",
            f"A PR was merged but switching to '{branch}' failed, so the checkout is still "
            f"on '{current}'. git said: {out}",
        )
        return 0

    pull_code, pull_out = git("pull", "--ff-only")
    if pull_code != 0:
        emit(
            f"Switched to {branch}, but it would not fast-forward — it has local commits.",
            f"A PR was merged. Switched from '{current}' to '{branch}', but `git pull "
            f"--ff-only` failed, so {branch} is NOT up to date: {pull_out}",
        )
        return 0

    emit(
        f"PR merged. Switched {current} → {branch} and pulled.",
        f"A PR was merged. The checkout moved from '{current}' to '{branch}', which is now "
        f"up to date with origin. Any further commits land on {branch} unless you branch "
        "first — branch before making changes.",
    )
    return 0


if __name__ == "__main__":
    try:
        sys.exit(main())
    except Exception:
        sys.exit(0)  # never fail a merge that already went through
