"""Gotchas about a pane's room: its width, its colours and the test at 62 columns."""
from __future__ import annotations

import re

from .source import HOOKS, TESTS, Source, each, regex_lines, sources

DRAWS = r"""['"]ui\.render['"]|\$\.ui\.open\("""
# A 62 that is a width: next to columns, cols, width or bodyColumns, or the first of a list of widths.
WIDTH_TEST = r"(?:columns|cols|width)\W{0,12}(?<![\w.])62(?![\w.])|(?<![\w.])62(?![\w.])\W{0,3}(?:columns|cols|wide|col\b)|\[\s*62\s*,\s*\d+"

def check_pane_62_test(mod, config):
    """MOD-PANE-001: a mod that draws a pane has a wiring test that names 62."""
    draws = [s for s in sources(mod, HOOKS) if re.search(DRAWS, s.code)]
    if not draws:
        return "the mod draws no pane (no ui.render hook and no $.ui.open call)"
    if any(re.search(WIDTH_TEST, t.code, re.I) for t in sources(mod, TESTS)):
        return []
    first = draws[0]
    return [(first.rel, first.line(re.search(DRAWS, first.code).start()),
             "the mod draws a pane but no test names 62: add a wiring test at 62 columns that no drawn line is wider than the pane")]

def _fixed_width(source: Source, limit: int):
    """Yield each width constant, or bodyColumns fallback, over the limit."""
    patterns = [
        r"\b[A-Za-z_]*(?:WIDTH|COLUMNS|COLS)[A-Za-z_]*\s*(?::\s*number\s*)?=\s*(\d+)\b",
        r"\bbodyColumns\s*(?:\?\?|\|\|)\s*(\d+)\b",
    ]
    for pattern in patterns:
        for _index, line, m in regex_lines(source, pattern):
            if int(m.group(1)) > limit:
                yield line, f"a fixed width of {m.group(1)} is over {limit} columns: size from e.props.bodyColumns, and the owner's pane is {limit}"

def check_fixed_width(mod, config):
    """MOD-PANE-002: no width constant wider than the owner's pane."""
    limit = int(config.get("pane_columns", 62))
    return each(mod, HOOKS, lambda s: _fixed_width(s, limit))

def _ansi(source: Source):
    """Yield each string that starts with ansi:."""
    for _index, line, _m in regex_lines(source, r"""['"`]ansi:"""):
        yield line, "an ansi: colour is refused and the ui.render hook is skipped: use a theme key (success, error, subtle)"

def check_ansi_colour(mod, config):
    """MOD-PANE-003: a pane uses theme keys, never an ansi: colour."""
    return each(mod, HOOKS, _ansi)

# The terminal's width handed straight to a function, as in placementNote(e.viewport?.columns): it words where the pane will sit and
# sizes nothing. A width stored in a variable or used in a sum is a size, and is still found.
HANDED_ON = re.compile(r"[A-Za-z_$][\w$]*\(\s*[\w$.]*\.viewport\??\.columns\s*\)")

def _viewport(source: Source):
    """Yield each read of .viewport that is not the terminal's width handed straight to a function."""
    handed = [m.span() for m in HANDED_ON.finditer(source.bare)]
    for index, line, _m in regex_lines(source, r"\.viewport\b", view="bare"):
        if any(a <= index < b for a, b in handed):
            continue
        yield line, "e.viewport is the whole surface, not the pane's room: size from e.props.bodyColumns and e.props.scroll.bodyRows"

def check_viewport(mod, config):
    """MOD-PANE-004: a pane is sized from its own room, never from the whole surface."""
    return each(mod, HOOKS, _viewport)

CHECKS = {
    "pane_62_test": check_pane_62_test,
    "fixed_width": check_fixed_width,
    "ansi_colour": check_ansi_colour,
    "viewport": check_viewport,
}
