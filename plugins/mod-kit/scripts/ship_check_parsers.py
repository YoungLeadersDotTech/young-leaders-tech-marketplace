"""Output readers for mod_ship_check: type errors, test counts, count deltas and the mod validator's failing rules.

Standard library only; each function takes the text a command printed and returns a number, a pair or a line.
"""
from __future__ import annotations

import re
from collections import Counter

def tsc_errors(text: str) -> int:
    """The number of type errors in tsc output."""
    return len(re.findall(r"error TS\d+", text))

def _tsc_keys(text: str) -> Counter:
    """Each type error in tsc output as `file: error TSnnnn: message`, with the line and column left out."""
    keys: Counter = Counter()
    for line in text.splitlines():
        if re.search(r"error TS\d+", line):
            keys[re.sub(r"\(\d+,\d+\)", "", line).strip()] += 1
    return keys

def new_tsc_errors(head_text: str, base_text: str) -> int:
    """How many type errors the head run has that the base run does not (same file, code and message)."""
    return sum((_tsc_keys(head_text) - _tsc_keys(base_text)).values())

def plugin_test_counts(text: str) -> tuple[int, int] | None:
    """(pass, fail) from `claude plugin test` output (' 119 pass' and ' 0 fail' lines), or None."""
    p = re.search(r"^\s*(\d+) pass\b", text, re.M)
    f = re.search(r"^\s*(\d+) fail\b", text, re.M)
    return (int(p.group(1)), int(f.group(1))) if p and f else None

def pytest_counts(text: str) -> tuple[int, int] | None:
    """(passed, failed) from pytest's summary line, or None when there is none."""
    p = re.search(r"(\d+) passed", text)
    f = re.search(r"(\d+) (?:failed|error)", text)
    if not p and not f:
        return None
    return (int(p.group(1)) if p else 0, int(f.group(1)) if f else 0)

def delta_text(now: int, base: int | None) -> str:
    """A count against its base: 'no change (4)', '+2 (was 3)', or '4 (no baseline run)' with no base."""
    if base is None:
        return f"{now} (no baseline run)"
    if now == base:
        return f"no change ({now})"
    return f"{now - base:+d} (was {base})"

def validator_detail(rc: int, out: str) -> str:
    """The mod validator's verdict: every failing rule with its count, or its first line when none are listed."""
    if rc == 0:
        return "exit 0"
    rules = Counter(re.findall(r"^\s+FAIL\s+(MOD-[A-Z0-9-]+)", out, re.M))
    if rules:
        return f"exit {rc}: " + ", ".join(f"{rule} x{n}" for rule, n in sorted(rules.items()))
    first = next((line for line in out.strip().splitlines() if line.strip()), "")
    return f"exit {rc}" + (f": {first[:100]}" if first else "")
