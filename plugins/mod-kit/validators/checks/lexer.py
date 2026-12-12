"""A small TypeScript reader: blank comments and string text without moving a character, and find matching braces.

Two views of one file, both the same length as the original so an index means the same place in each:

- `code`: comments blanked, string text kept (a name inside a string is a name the mod uses).
- `bare`: comments and the text of strings and regexes blanked (what is left is structure, so a brace in a
  string never counts).

Standard library only. This is a reader, not a parser: it follows quotes, templates, comments and regex
literals well enough to find calls and braces.
"""
from __future__ import annotations

REGEX_AFTER = set("(,=:[!&|?{;+-*%~^")
REGEX_AFTER_WORDS = {"return", "typeof", "case", "in", "of", "delete", "void", "throw", "else", "do"}

def _blank(chars: list[str], start: int, end: int) -> None:
    """Replace chars[start:end] with spaces, keeping newlines so line numbers hold."""
    for k in range(start, min(end, len(chars))):
        if chars[k] != "\n":
            chars[k] = " "

class _Reader:
    """One pass over a text that fills the `code` and `bare` views."""

    def __init__(self, text: str, jsx: bool = False):
        """Start with both views equal to the text; `jsx` says the file may hold JSX text (a .tsx file)."""
        self.jsx = jsx
        self.text = text
        self.n = len(text)
        self.code = list(text)
        self.bare = list(text)
        self.prev_sig = ""
        self.prev_word = ""

    def run(self) -> None:
        """Read the whole text."""
        self._code(0, False)

    def _code(self, i: int, in_expr: bool) -> int:
        """Read code from i to the end, or (inside a template expression) to its closing brace."""
        text, n = self.text, self.n
        depth = 0
        while i < n:
            c = text[i]
            nxt = text[i + 1] if i + 1 < n else ""
            if c == "/" and nxt == "/":
                j = text.find("\n", i)
                j = n if j < 0 else j
                _blank(self.code, i, j)
                _blank(self.bare, i, j)
                i = j
                continue
            if c == "/" and nxt == "*":
                j = text.find("*/", i + 2)
                j = n if j < 0 else j + 2
                _blank(self.code, i, j)
                _blank(self.bare, i, j)
                i = j
                continue
            if self.jsx and c == "'" and i > 0 and text[i - 1].isalpha():
                i += 1  # an apostrophe inside a word of JSX text (Don't), not a string
                continue
            if c in "'\"":
                j = i + 1
                while j < n and text[j] != c and text[j] != "\n":
                    j += 2 if text[j] == "\\" else 1
                _blank(self.bare, i + 1, j)
                i = min(j + 1, n)
                self.prev_sig, self.prev_word = c, ""
                continue
            if c == "`":
                i = self._template(i + 1)
                self.prev_sig, self.prev_word = "`", ""
                continue
            if c == "/" and self._regex_allowed(i):
                j = self._regex_end(i)
                if j > i:
                    _blank(self.bare, i + 1, j - 1)
                    i = j
                    self.prev_sig, self.prev_word = "/", ""
                    continue
            if c == "{":
                depth += 1
            elif c == "}":
                if in_expr and depth == 0:
                    return i + 1
                depth -= 1
            if c.isalnum() or c in "_$":
                j = i
                while j < n and (text[j].isalnum() or text[j] in "_$"):
                    j += 1
                self.prev_word, self.prev_sig = text[i:j], text[j - 1]
                i = j
                continue
            if not c.isspace():
                self.prev_sig, self.prev_word = c, ""
            i += 1
        return n

    def _template(self, i: int) -> int:
        """Read a template literal from just after its opening backtick; its expressions are read as code."""
        text, n = self.text, self.n
        start = i
        while i < n:
            c = text[i]
            if c == "\\":
                i += 2
                continue
            if c == "`":
                _blank(self.bare, start, i)
                return i + 1
            if c == "$" and text[i + 1 : i + 2] == "{":
                _blank(self.bare, start, i)
                i = self._code(i + 2, True)
                start = i
                continue
            i += 1
        _blank(self.bare, start, n)
        return n

    def _regex_allowed(self, i: int) -> bool:
        """True when a slash at i starts a regex literal rather than dividing or closing a JSX tag."""
        if self.prev_sig == "" or self.prev_sig in REGEX_AFTER:
            return True
        if self.prev_sig == ">":
            j = i - 1
            while j > 0 and self.text[j].isspace():
                j -= 1
            return self.text[j - 1 : j + 1] == "=>"
        return self.prev_word in REGEX_AFTER_WORDS

    def _regex_end(self, i: int) -> int:
        """Index just past the regex literal that starts at i, or i when the line holds no closing slash."""
        text, n = self.text, self.n
        j, in_class = i + 1, False
        while j < n and text[j] != "\n":
            c = text[j]
            if c == "\\":
                j += 2
                continue
            if c == "[":
                in_class = True
            elif c == "]":
                in_class = False
            elif c == "/" and not in_class:
                return j + 1
            j += 1
        return i

def blank(text: str, jsx: bool = False) -> tuple[str, str]:
    """(code, bare) views of TypeScript or JavaScript text; pass jsx=True for a .tsx file."""
    reader = _Reader(text, jsx)
    reader.run()
    return "".join(reader.code), "".join(reader.bare)

def line_of(text: str, index: int) -> int:
    """The 1-based line number of an index."""
    return text.count("\n", 0, max(0, index)) + 1

def balanced_end(bare: str, open_index: int) -> int:
    """Index of the brace that closes the one at open_index, or -1."""
    depth = 0
    for k in range(open_index, len(bare)):
        c = bare[k]
        if c == "{":
            depth += 1
        elif c == "}":
            depth -= 1
            if depth == 0:
                return k
    return -1

def enclosing_braces(bare: str, index: int) -> tuple[int, int]:
    """(open, close) of the innermost braces around index, or (-1, -1)."""
    depth = 0
    for k in range(index - 1, -1, -1):
        c = bare[k]
        if c == "}":
            depth += 1
        elif c == "{":
            if depth == 0:
                return k, balanced_end(bare, k)
            depth -= 1
    return -1, -1

def paren_end(bare: str, open_index: int) -> int:
    """Index of the parenthesis that closes the one at open_index, or -1."""
    depth = 0
    for k in range(open_index, len(bare)):
        c = bare[k]
        if c == "(":
            depth += 1
        elif c == ")":
            depth -= 1
            if depth == 0:
                return k
    return -1
