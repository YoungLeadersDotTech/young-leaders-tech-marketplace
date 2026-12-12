"""Private terms as patterns: how a word the public copy must not carry is written in the data and found in a text.

A term is a list of tokens (["red", "fox"]), or an object {"tokens": [...], "tight": true}. The data holds tokens, never a term
whole, so the data file passes the rule it feeds (a one-word term is two tokens: ["sw", "arm"]).

- Case does not matter between tokens. Tokens are joined by a short run of '-', '_', space, '*', '#' or '>' (at most three characters, all
  on one line) or by one line break and a comment marker, or by nothing at all: Red Fox, red-fox, red_fox, RedFox, redFoxBoard and a
  wrapped line are one term. A text like "red ... fox" is not.
- A tight term (a name that is a plugin or a tool: red-fox) is joined by '-' or '_' or nothing only, so the same two words as plain
  prose ("red fox", "fox tabs") are not a hit.
- A term is a whole word: no letter or digit may touch it on the left (a capital after a lowercase letter starts a new word, so
  isRedFox is found), and no lowercase letter or digit on the right except a plural s (Red Foxes is found, Red Foxy is not).
- A term whose last token is a lone '-' or '_' (["red", "-"]) is a name prefix: it needs the hyphen and no letter before it, so the plain
  word is not a hit. What follows the hyphen does not matter: `red-fox`, `"red-"` (a prefix written on its own, in code or a regex) and
  `red-<name>` are all hits.
"""
from __future__ import annotations

import re

SAME_LINE = r"[-_ \t*#>]{0,3}"
WRAPPED = r"[ \t]*\r?\n[ \t]*(?:[*#>/-]+[ \t]*)?"
LOOSE_JOIN = rf"(?:{SAME_LINE}|{WRAPPED})"
TIGHT_JOIN = r"[-_]?"
# Where a word may start: not touching a letter or digit on its left, or a capital that follows a lowercase letter or digit (camelCase).
LEFT = r"(?-i:(?:(?<![A-Za-z0-9])|(?<=[a-z0-9])(?=[A-Z])))"
# Where it may end: not before a lowercase letter or digit (a plural s is allowed first).
RIGHT = r"(?:s|es)?(?-i:(?![a-z0-9]))"
JOINS = re.compile(r"\\u([0-9a-fA-F]{4})|\\x([0-9a-fA-F]{2})|[\"'`]\s*\+\s*[\"'`]")

def unwrap(text: str) -> tuple[str, list[int]]:
    """The text with adjacent string literals joined ('a' + 'b') and \\u and \\x escapes decoded, and for each character of the
    result the index it came from, so a hit is reported on the line of the file. Template-literal interpolation is not resolved."""
    out: list[str] = []
    origin: list[int] = []
    pos = 0
    for m in JOINS.finditer(text):
        out.append(text[pos:m.start()])
        origin.extend(range(pos, m.start()))
        code = m.group(1) or m.group(2)
        if code:
            out.append(chr(int(code, 16)))
            origin.append(m.start())
        pos = m.end()
    out.append(text[pos:])
    origin.extend(range(pos, len(text)))
    return "".join(out), origin

def compile_term(term) -> tuple[str, re.Pattern] | None:
    """(label, pattern) for a private term as the data writes it, or None when it holds no word."""
    tight = isinstance(term, dict) and bool(term.get("tight"))
    listed = term.get("tokens") if isinstance(term, dict) else term
    raw = listed if isinstance(listed, list) else re.split(r"(?<=[-_])|(?=[-_])|\s+", listed) if isinstance(listed, str) else []
    tokens = [t for t in raw if isinstance(t, str) and t.strip()]
    prefix = bool(tokens) and tokens[-1] == "-"
    words = [w for w in (t.strip("-_ ") for t in tokens) if w]
    if not words:
        return None
    body = (TIGHT_JOIN if tight else LOOSE_JOIN).join(re.escape(w) for w in words)
    label = "-".join(words) + ("-" if prefix else "")
    pattern = rf"{LEFT}{body}-" if prefix else rf"{LEFT}{body}{RIGHT}"
    return label, re.compile(pattern, re.I)
