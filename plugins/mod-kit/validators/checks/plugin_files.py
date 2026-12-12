"""Reading what surrounds a mod: its marketplace, its declared dependencies, its panel files, the panels its siblings
declare and the files it ships.

Standard library only; every answer comes from files, never from a plugin name held in code. Shared by the guest, config,
public and skill rules.
"""
from __future__ import annotations

import json
import os
import re
from pathlib import Path

from .source import MAX_BYTES, Mod, Source, strip_prefix

INTERNAL_BLOCK = re.compile(r"<!--\s*internal-only:start\s*-->.*?<!--\s*internal-only:end\s*-->", re.S)
PLUGIN_JSON = ".claude-plugin/plugin.json"

def read_json(path: Path):
    """The parsed JSON file, or None when it is missing or not JSON."""
    try:
        return json.loads(path.read_text(encoding="utf-8"))
    except (OSError, ValueError):
        return None

def marketplace_name(mod: Mod) -> str | None:
    """The name in the nearest marketplace.json above the mod (the marketplace it ships from), or None."""
    for up in (mod.root.parent, mod.root.parent.parent, mod.root.parent.parent.parent):
        market = read_json(up / ".claude-plugin" / "marketplace.json")
        if isinstance(market, dict):
            name = market.get("name")
            return name if isinstance(name, str) and name else None
    return None

def dependencies(mod: Mod) -> set[str]:
    """Names the manifest lists under dependencies (a string or an object with a name), without a configured name prefix."""
    found: set[str] = set()
    for entry in mod.manifest.get("dependencies") or []:
        name = entry.get("name") if isinstance(entry, dict) else entry
        if isinstance(name, str) and name:
            found.add(strip_prefix(name))
    return found

def panel_files(folder: Path) -> list[tuple[str, dict]]:
    """(path inside the plugin, parsed panel) for panel.json and each panels/<id>.json of a plugin folder."""
    paths = [folder / "panel.json", *sorted((folder / "panels").glob("*.json"))] if (folder / "panels").is_dir() else [folder / "panel.json"]
    found = []
    for path in paths:
        doc = read_json(path)
        if isinstance(doc, dict):
            found.append((path.relative_to(folder).as_posix(), doc))
    return found

def sibling_panel_owners(mod: Mod) -> dict[str, set[str]]:
    """Panel id -> the plugins beside the mod that declare it (never the mod itself)."""
    owners: dict[str, set[str]] = {}
    try:
        folders = sorted(p for p in mod.root.parent.iterdir() if p.is_dir() and not p.is_symlink() and p != mod.root)
    except OSError:
        return owners
    for folder in folders:
        manifest = read_json(folder / PLUGIN_JSON)
        name = manifest.get("name") if isinstance(manifest, dict) else None
        if not isinstance(name, str):
            continue
        for _rel, doc in panel_files(folder):
            if isinstance(doc.get("id"), str):
                owners.setdefault(doc["id"], set()).add(strip_prefix(name))
    return owners

def without_internal(text: str) -> str:
    """The text with each internal-only block replaced by spaces (newlines kept): the public copy drops them."""
    return INTERNAL_BLOCK.sub(lambda m: re.sub(r"[^\n]", " ", m.group(0)), text)

def everything(mod: Mod, never_read) -> tuple[list[Source], list[tuple[str, str]]]:
    """(every file of the mod as text, (path, why) for each file that could not be read as text).

    The walk is the whole mod folder, any suffix, minus the explicit `never_read` names (a folder or a file name, such as
    node_modules): a new folder or a new kind of file is read without anyone adding it to a list. A link, a file over 2 MB and a
    file that is not text (a NUL byte or invalid UTF-8) are never skipped silently: each comes back as a (path, why) row."""
    skip = set(never_read)
    found: list[Source] = []
    unread: list[tuple[str, str]] = []
    for base, dirs, names in os.walk(mod.root, followlinks=False):
        dirs[:] = sorted(d for d in dirs if d not in skip)
        unread.extend(((Path(base) / d).relative_to(mod.root).as_posix(), "a link, never followed") for d in dirs if (Path(base) / d).is_symlink())
        for name in sorted(names):
            if name in skip:
                continue
            path = Path(base) / name
            rel = path.relative_to(mod.root).as_posix()
            try:
                if path.is_symlink():
                    unread.append((rel, "a link, never followed"))
                elif path.stat().st_size > MAX_BYTES:
                    unread.append((rel, f"over {MAX_BYTES // 1_000_000} MB"))
                else:
                    raw = path.read_bytes()
                    if b"\0" in raw:
                        unread.append((rel, "not a text file (it holds a NUL byte)"))
                    else:
                        found.append(Source(rel, raw.decode("utf-8")))
            except UnicodeDecodeError:
                unread.append((rel, "not a text file (it is not valid UTF-8)"))
            except OSError:
                unread.append((rel, "cannot be opened"))
    return found, unread

def shipped(mod: Mod, never_read, not_advice) -> list[Source]:
    """The files of the mod a public copy ships as advice a reader follows: every file except the `not_advice` names (a tests or
    fixtures folder, the changelog, which are history and fixtures, not advice), with internal-only blocks blanked. The manifest is one
    of them, so its description is read as part of it."""
    skip = set(not_advice)
    found, _unread = everything(mod, never_read)
    return [Source(s.rel, without_internal(s.text)) for s in found if not skip & set(Path(s.rel).parts)]
