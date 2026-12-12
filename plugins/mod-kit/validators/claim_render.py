#!/usr/bin/env python3
"""Claim-against-render check for a mod's changelog (mod-kit; the 0.32.0 pins mistake).

    python3 validators/claim_render.py <CHANGELOG.md> <render.txt> [--version X.Y.Z]

Reads one changelog entry (the newest, or --version) and the drawn pane as plain text (the output of the Step 6
render). A claim is a sentence that names a screen thing (label, button, heading, row, line ...) and puts a label
in "double quotes" or `backticks` after a verb:

  - removed: "removed", "dropped", "deleted", "no longer shows/draws/reads/says/has", or "<label> was removed".
    The label must NOT be in the render.
  - shown: "added", "adds", "now shows/draws/reads/says/has/carries". The label MUST be in the render.

A label matches as a whole word, case-sensitive. A sentence with no screen word is not a claim ("removed `x.ts` from
the build"). Standard library only; nothing is written.

Exit 0: every claim holds, or there was nothing to check (it says so). Exit 1: a claim does not match the render.
Exit 2: a file or the asked version is missing.
"""
from __future__ import annotations

import argparse
import re
import sys
from dataclasses import dataclass
from pathlib import Path

SCREEN_WORDS = re.compile(
    r"\b(label|button|heading|row|line|column|badge|hint|title|header|text|word|tab|toggle|link|pane|panel|screen|render)s?\b",
    re.I,
)
LABEL = r'"([^"\n]{1,60})"|`([^`\n]{1,60})`|“([^”\n]{1,60})”'
PASSIVE = r"(?:was|were|is|are|been)\s+(?:removed|dropped|deleted|gone)|(?:is|are)\s+gone"
ACTIVE_REMOVED = r"no longer (?:shows?|draws?|reads?|says?|has|carries)|removed|removes?|dropped|drops?|deleted"
ACTIVE_SHOWN = r"now (?:shows?|draws?|reads?|says?|has|carries)|added|adds?"
TOKEN = re.compile(
    rf"(?P<label>{LABEL})|(?P<passive>\b(?:{PASSIVE})\b)|(?P<removed>\b(?:{ACTIVE_REMOVED})\b)|(?P<shown>\b(?:{ACTIVE_SHOWN})\b)",
    re.I,
)

@dataclass
class Claim:
    """One checkable statement in a changelog entry: a label said to be removed or shown, and the line it came from."""
    kind: str  # "removed" or "shown"
    label: str
    line: int

@dataclass
class Problem:
    """A claim the render contradicts: its kind and label, the message to print, and the changelog line."""
    kind: str
    label: str
    message: str
    line: int

def section(text: str, version: str | None) -> list[tuple[int, str]]:
    """The (line number, text) lines of one changelog entry: the one for `version`, else the first."""
    lines = text.splitlines()
    starts = [i for i, line in enumerate(lines) if line.startswith("## [")]
    pick = None
    for i in starts:
        if version is None and lines[i].lower().startswith("## [unreleased]"):
            continue
        if version is None or lines[i].startswith(f"## [{version}]"):
            pick = i
            break
    if pick is None:
        return []
    later = [i for i in starts if i > pick]
    end = later[0] if later else len(lines)
    return [(n + 1, lines[n]) for n in range(pick + 1, end)]

def _sentences(line: str) -> list[str]:
    """One changelog line cut into sentences, with the bullet marker removed."""
    return [s for s in re.split(r"(?<=[.!?])\s+(?=[A-Z\"`“])", line.strip().lstrip("-* ").strip()) if s]

def _label_of(match: re.Match) -> str:
    """The text of the quoted label a TOKEN match found, trimmed of spaces and square brackets."""
    return next(g for g in match.groups()[1:4] if g is not None).strip().strip("[]").strip()

def _clauses(sentence: str) -> list[str]:
    """A sentence cut at semicolons and at 'but', so a verb governs only the clause it sits in."""
    return [c for c in re.split(r";|,?\s+\bbut\b\s+", sentence) if c.strip()]

def claims_in(body: list[tuple[int, str]]) -> list[Claim]:
    """The claims of an entry: each label bound to the verb that governs it, within its own clause."""
    claims: list[Claim] = []
    for number, line in body:
        for sentence in _sentences(line):
            if not SCREEN_WORDS.search(sentence):
                continue
            for clause in _clauses(sentence):
                pending: str | None = None
                unbound: list[str] = []
                for tok in TOKEN.finditer(clause):
                    if tok.group("label") is not None:
                        label = _label_of(tok)
                        if not label:
                            continue
                        if pending:
                            claims.append(Claim(pending, label, number))
                        else:
                            unbound.append(label)
                    elif tok.group("passive"):
                        if unbound:
                            claims.append(Claim("removed", unbound.pop(), number))
                    elif tok.group("removed"):
                        pending = "removed"
                    elif tok.group("shown"):
                        pending = "shown"
    return claims

def _drawn(label: str, render: str) -> bool:
    """True when the label appears in the render as a whole word, case-sensitive."""
    return re.search(rf"(?<!\w){re.escape(label)}(?!\w)", render) is not None

def check(changelog: str, render: str, version: str | None = None) -> list[Problem]:
    """Every claim of the entry that the render contradicts."""
    problems: list[Problem] = []
    for claim in claims_in(section(changelog, version)):
        drawn = _drawn(claim.label, render)
        if claim.kind == "removed" and drawn:
            problems.append(Problem("removed", claim.label,
                                    f'"{claim.label}" is claimed removed but is still drawn in the render', claim.line))
        if claim.kind == "shown" and not drawn:
            problems.append(Problem("shown", claim.label,
                                    f'"{claim.label}" is claimed shown but is not drawn in the render', claim.line))
    return problems

def main(argv: list[str] | None = None) -> int:
    """The command line: read the changelog and the render, print each failed claim, return the exit code (0, 1 or 2)."""
    parser = argparse.ArgumentParser(description="Check a changelog entry's claims against a text render.")
    parser.add_argument("changelog")
    parser.add_argument("render")
    parser.add_argument("--version", default=None)
    args = parser.parse_args(argv)
    try:
        log_text = Path(args.changelog).read_text(encoding="utf-8")
        render_text = Path(args.render).read_text(encoding="utf-8")
    except OSError as err:
        print(f"claim_render: cannot read {err.filename}: {err.strerror}")
        return 2
    body = section(log_text, args.version)
    if not body:
        print(f"claim_render: no changelog entry for {args.version or 'the newest version'}")
        return 2
    claims = claims_in(body)
    if not claims:
        print("claim_render: no checkable claims in this entry (a claim is a sentence with a screen word and a quoted label)")
        return 0
    problems = check(log_text, render_text, args.version)
    for p in problems:
        print(f"FAIL  CHANGELOG line {p.line}: {p.message}")
    print(f"claim_render: {len(claims)} claims, {len(problems)} not matching the render")
    return 1 if problems else 0

if __name__ == "__main__":
    sys.exit(main())
