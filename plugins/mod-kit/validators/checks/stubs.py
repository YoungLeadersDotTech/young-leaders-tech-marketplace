"""Gotchas about test stubs: they keep to the engine's types.

A stub rule is scoped to the handler it is about (`on('ui.open', ...)`, `on('process.run', ...)`): the same object
shape handed to a plain function or a test helper is that function's type, not the engine's.
"""
from __future__ import annotations

import re

from .lexer import enclosing_braces, paren_end
from .source import TESTS, Source, each, regex_lines

def _object_at(source: Source, index: int):
    """The text of the innermost braces around index in the bare view, or None."""
    start, end = enclosing_braces(source.bare, index)
    if start < 0 or end < 0:
        return None
    return source.bare[start : end + 1]

def _handler_spans(source: Source, event: str):
    """(open, close) of the parentheses of each on('<event>', ...) call: a stub for that event lives inside."""
    spans = []
    for m in re.finditer(rf"""\bon\(\s*['"]{re.escape(event)}['"]""", source.code):
        open_at = source.code.index("(", m.start())
        close = paren_end(source.bare, open_at)
        if close > 0:
            spans.append((open_at, close))
    return spans

def _not_placed(source: Source):
    """Yield each not-placed ui.open answer that has no reason."""
    spans = _handler_spans(source, "ui.open")
    for index, line, _m in regex_lines(source, r"\bisPlaced\s*:\s*false\b", view="bare"):
        if not any(a < index < b for a, b in spans):
            continue
        body = _object_at(source, index)
        if body is None or "..." in body:
            continue
        if not re.search(r"\breason\b", body):
            yield line, "a not-placed ui.open stub needs a reason, or the stub fails the type check"

def check_stub_not_placed(mod, config):
    """MOD-STUB-001: a not-placed ui.open stub carries a reason."""
    return each(mod, TESTS, _not_placed)

def _process_result(source: Source):
    """Yield each process.run answer (exitCode and stdout) that lacks a truncation flag."""
    seen = set()
    spans = _handler_spans(source, "process.run")
    for index, _line, _m in regex_lines(source, r"\bstdout\s*:", view="bare"):
        if not any(a < index < b for a, b in spans):
            continue
        start, end = enclosing_braces(source.bare, index)
        if start < 0 or end < 0 or start in seen:
            continue
        body = source.bare[start : end + 1]
        if "..." in body or not re.search(r"\bexitCode\b", body):
            continue
        seen.add(start)
        missing = [k for k in ("isStdoutTruncated", "isStderrTruncated") if not re.search(rf"\b{k}\b", body)]
        if missing:
            yield source.line(start), f"a process.run result stub needs {' and '.join(missing)}"

def check_stub_process_result(mod, config):
    """MOD-STUB-002: a process.run result stub carries both truncation flags."""
    return each(mod, TESTS, _process_result)

CHECKS = {
    "stub_not_placed": check_stub_not_placed,
    "stub_process_result": check_stub_process_result,
}
