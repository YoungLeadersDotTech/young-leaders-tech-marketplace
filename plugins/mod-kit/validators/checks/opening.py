"""Gotchas about the order of a mod's hooks: the first open cannot throw, and one unmatched tool.call hook."""
from __future__ import annotations

import re

from .lexer import balanced_end, paren_end
from .source import HOOKS, Source, each, regex_lines

RISKY = re.compile(r"\$\.(?:store\.\w+|session\.id|fs\.\w+|process\.\w+)\(")
DIRECT_OPEN = re.compile(r"\$\.ui\.open\(")

def _function_bodies(source: Source) -> dict[str, tuple[int, int]]:
    """name -> (start, end) of the body of each function declared in the file, by a plain reading of its head."""
    bare = source.bare
    found: dict[str, tuple[int, int]] = {}
    heads = list(re.finditer(r"\bfunction\s+([A-Za-z_$][\w$]*)\s*(?:<[^()]*>)?\(", bare))
    heads += list(re.finditer(r"\b(?:const|let)\s+([A-Za-z_$][\w$]*)\s*(?::[^=\n]+)?=\s*(?:async\s*)?(?:function\s*)?\(", bare))
    for m in heads:
        close = paren_end(bare, m.end() - 1)
        if close < 0:
            continue
        tail = re.match(r"[^;{}=]*?(?:=>\s*)?(\{)", bare[close + 1 : close + 400].replace("\n", " "))
        if not tail:
            continue
        open_at = close + 1 + tail.start(1)
        end = balanced_end(bare, open_at)
        if end > 0:
            found.setdefault(m.group(1), (open_at, end))
    return found

def _opening_names(source: Source, helpers=()) -> set[str]:
    """Functions in this file that open a pane, directly or through another function in this file, plus the kit's
    own open helpers (data/gotchas.json open_helpers), which live in another file of the mod."""
    bodies = _function_bodies(source)
    opens = {name for name, (a, b) in bodies.items() if DIRECT_OPEN.search(source.code[a:b])} | set(helpers)
    changed = True
    while changed:
        changed = False
        for name, (a, b) in bodies.items():
            if name in opens:
                continue
            if any(re.search(rf"\b{re.escape(o)}\(", source.code[a:b]) for o in opens):
                opens.add(name)
                changed = True
    return opens

def _try_ranges(bare: str, lo: int, hi: int) -> list[tuple[int, int]]:
    """(open, close) of each try block that starts between lo and hi."""
    ranges = []
    for m in re.finditer(r"\btry\s*\{", bare[lo:hi]):
        open_at = lo + m.end() - 1
        end = balanced_end(bare, open_at)
        if end > 0:
            ranges.append((open_at, end))
    return ranges

def _statement_end(bare: str, index: int) -> int:
    """Index where the statement that holds index ends: a semicolon or a newline outside brackets, unless the next line
    carries on with a chained call (.catch or ?.)."""
    depth = 0
    for k in range(index, len(bare)):
        c = bare[k]
        if c in "([{":
            depth += 1
        elif c in ")]}":
            depth -= 1
            if depth < 0:
                return k
        elif c == ";" and depth == 0:
            return k
        elif c == "\n" and depth == 0 and not re.match(r"\s*(?:\?\.|\.(?!\.))", bare[k + 1 : k + 40]):
            return k
    return len(bare)

def _first_open_throws(source: Source, helpers=()):
    """Yield each call that can throw before the first open of a session.start hook, outside a try and with no .catch."""
    code, bare = source.code, source.bare
    opens = _opening_names(source, helpers)
    for hook in re.finditer(r"""\bon\(\s*['"]session\.start['"]""", code):
        on_close = paren_end(bare, code.index("(", hook.start()))
        arrow = re.search(r"=>\s*\{", bare[hook.end() : on_close if on_close > 0 else len(bare)])
        if not arrow:
            continue  # an expression body, or no handler we can read: not judged
        open_at = hook.end() + arrow.end() - 1
        end = balanced_end(bare, open_at)
        if end < 0:
            continue
        names = "|".join(rf"\b{re.escape(o)}\(" for o in sorted(opens))
        first = re.compile(r"\$\.ui\.open\(" + (f"|{names}" if names else "")).search(code[open_at:end])
        if not first:
            continue
        before_end = open_at + first.start()
        tries = _try_ranges(bare, open_at, before_end)
        for risky in RISKY.finditer(code, open_at, before_end):
            at = risky.start()
            if any(a < at < b for a, b in tries):
                continue
            line_start = bare.rfind("\n", 0, at) + 1
            if ".catch(" in bare[line_start : _statement_end(bare, at)]:
                continue
            yield source.line(at), f"{risky.group(0)[:-1]} runs before the first open and can throw: open first, then read (a hook that throws is skipped and nothing shows)"

def check_first_open(mod, config):
    """MOD-OPEN-001: nothing that can throw runs before a session.start hook's first open."""
    helpers = config.get("open_helpers") or []
    return each(mod, HOOKS, lambda s: list(_first_open_throws(s, helpers)))

def _unmatched_tool_call(source: Source):
    """Yield each on('tool.call', hook) with no matcher after the first one."""
    seen = 0
    for _index, line, m in regex_lines(source, r"""\bon\(\s*['"]tool\.call['"]\s*,\s*(\S)"""):
        if m.group(1) == "{":
            continue
        seen += 1
        if seen > 1:
            yield line, "a second on('tool.call', hook) with no matcher: claude plugin validate refuses it; fold both into one hook or give one a matcher"

def check_tool_call_matcher(mod, config):
    """MOD-HOOK-001: a module registers at most one tool.call hook with no matcher."""
    return each(mod, HOOKS, _unmatched_tool_call)

CHECKS = {
    "first_open": check_first_open,
    "tool_call_matcher": check_tool_call_matcher,
}
