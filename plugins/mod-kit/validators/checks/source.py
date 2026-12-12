"""Reading a mod's files: the mod folder, its sources in two views, and the helpers every check uses.

Standard library only. A file the reader cannot open, a link, and a file over 2 MB are left out, never guessed at.
"""
from __future__ import annotations

import json
import re
from pathlib import Path

from .lexer import blank, line_of
from .prefixes import strip_prefix

MAX_BYTES = 2_000_000
TS_SUFFIXES = {".ts", ".tsx"}

class Source:
    """One file of a mod: its path inside the mod, its text and, for TypeScript, the two views."""

    def __init__(self, rel: str, text: str):
        """Keep the text and build the `code` and `bare` views (both are the text itself for a non-TypeScript file)."""
        self.rel = rel
        self.text = text
        if Path(rel).suffix in TS_SUFFIXES or rel.endswith(".d.ts"):
            self.code, self.bare = blank(text, jsx=rel.endswith(".tsx"))
        else:
            self.code, self.bare = text, text

    def line(self, index: int) -> int:
        """The 1-based line of an index in this file."""
        return line_of(self.text, index)

class Mod:
    """A mod folder: its name, its files by area, the plugins around it and the manifest."""

    def __init__(self, root):
        """Read the manifest; the mod's name is the manifest's name, else the folder's."""
        self.root = Path(root).resolve()
        self._cache: dict[str, Source | None] = {}
        self.manifest = self._json(self.root / ".claude-plugin" / "plugin.json") or {}
        name = self.manifest.get("name") if isinstance(self.manifest, dict) else None
        self.name = name if isinstance(name, str) and name else self.root.name

    @staticmethod
    def _json(path: Path):
        """The parsed JSON file, or None when it is missing or not JSON."""
        try:
            return json.loads(path.read_text(encoding="utf-8"))
        except (OSError, ValueError):
            return None

    def read(self, rel: str) -> Source | None:
        """One file of the mod by its path inside it, or None."""
        if rel not in self._cache:
            self._cache[rel] = self._load(rel)
        return self._cache[rel]

    def _load(self, rel: str) -> Source | None:
        """Open a plain file of at most MAX_BYTES; never a link."""
        path = self.root / rel
        try:
            if path.is_symlink() or not path.is_file() or path.stat().st_size > MAX_BYTES:
                return None
            return Source(rel, path.read_bytes().decode("utf-8", errors="replace"))
        except OSError:
            return None

    def files(self, folder: str, suffixes) -> list[Source]:
        """Files under `folder` (relative to the mod) with one of the suffixes, never a link, sorted by path."""
        base = self.root / folder
        found: list[Source] = []
        try:
            if base.is_symlink() or not base.is_dir():
                return found
            paths = sorted(base.rglob("*"))
        except OSError:
            return found
        for path in paths:
            rel = path.relative_to(self.root).as_posix()
            if any(part in {"node_modules", ".git"} for part in path.relative_to(self.root).parts):
                continue
            if path.suffix in suffixes or any(rel.endswith(s) for s in suffixes):
                source = self.read(rel)
                if source is not None:
                    found.append(source)
        return found

    def unreadable(self, folders, files, suffixes) -> list[tuple[str, str]]:
        """(path, reason) for each file the readers above leave out: a link, a file over MAX_BYTES, or one that cannot be opened.

        A check that must not miss a file asks this and reports each row, so a skipped file is never silent."""
        found: list[tuple[str, str]] = []
        candidates: list[Path] = []
        for folder in folders:
            base = self.root / folder
            try:
                if base.is_symlink():
                    found.append((folder, "a link, never followed"))
                    continue
                if base.is_dir():
                    candidates.extend(p for p in sorted(base.rglob("*")) if p.suffix in suffixes)
            except OSError:
                found.append((folder, "cannot be listed"))
        candidates.extend(self.root / rel for rel in files if (self.root / rel).is_symlink() or (self.root / rel).exists())
        for path in candidates:
            rel = path.relative_to(self.root).as_posix()
            if any(part in {"node_modules", ".git"} for part in path.relative_to(self.root).parts):
                continue
            try:
                if path.is_symlink():
                    found.append((rel, "a link, never followed"))
                elif path.is_file() and path.stat().st_size > MAX_BYTES:
                    found.append((rel, f"over {MAX_BYTES // 1_000_000} MB"))
            except OSError:
                found.append((rel, "cannot be opened"))
        return found

    def plugin_names(self) -> set[str]:
        """Names of the plugins beside this one and of the marketplace around it, without a configured name prefix."""
        names: set[str] = set()
        parent = self.root.parent
        try:
            siblings = sorted(p for p in parent.iterdir() if p.is_dir() and not p.is_symlink())
        except OSError:
            siblings = []
        for folder in siblings:
            if folder == self.root:
                continue
            manifest = self._json(folder / ".claude-plugin" / "plugin.json")
            if isinstance(manifest, dict) and isinstance(manifest.get("name"), str):
                names.add(manifest["name"])
        for up in (self.root.parent, self.root.parent.parent, self.root.parent.parent.parent):
            market = self._json(up / ".claude-plugin" / "marketplace.json")
            if isinstance(market, dict):
                if isinstance(market.get("name"), str):
                    names.add(market["name"])
                for entry in market.get("plugins") or []:
                    if isinstance(entry, dict) and isinstance(entry.get("name"), str):
                        names.add(entry["name"])
                break
        return {strip_prefix(n) for n in names if n}

def name_of(item) -> str:
    """A name from a data file: a string, or a list of tokens joined with '-' (the data holds a private name as tokens, so the data
    files pass the private-word rule they feed). Anything else is an empty name."""
    if isinstance(item, list):
        return "-".join(t for t in item if isinstance(t, str) and t)
    return item if isinstance(item, str) else ""

def regex_lines(source: Source, pattern: str, view: str = "code", flags: int = 0):
    """(index, line, match) for each match of pattern in a view of the source."""
    text = getattr(source, view)
    for match in re.finditer(pattern, text, flags):
        yield match.start(), source.line(match.start()), match

def sources(mod: Mod, areas) -> list[Source]:
    """Every source of the mod in the given (folder, suffixes) areas."""
    found: list[Source] = []
    for folder, suffixes in areas:
        found.extend(mod.files(folder, suffixes))
    return found

def each(mod: Mod, areas, finder):
    """Run finder(source) over the sources of the areas; it yields (line, message), this returns (file, line, message) rows."""
    out = []
    for source in sources(mod, areas):
        out.extend((source.rel, line, message) for line, message in finder(source))
    return out

HOOKS = (("hooks", {".ts", ".tsx"}),)
HOOKS_AND_TESTS = (("hooks", {".ts", ".tsx"}), ("tests", {".ts", ".tsx"}))
TESTS = (("tests", {".ts", ".tsx"}),)
