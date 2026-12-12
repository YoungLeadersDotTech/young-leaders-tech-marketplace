"""The gate rules (plan T-12-26h): a mod names nothing outside itself and reads no other plugin's files.

Which mods the gate applies to, which names are allowed, which files may name the programs a mod supports (`host_files`,
keyed by mod name: a mod's table of supported terminals, say) and which paths count as hidden coupling are all in
`data/gate.json`, never in this code. Only the mod's hooks (`.ts`, `.tsx`) and `data/` (`.json`) are read, with
comments left out: a name in a comment couples nothing.
"""
from __future__ import annotations

import re

from .prefixes import prefix_pattern, strip_prefix
from .source import Mod, Source, name_of

SCAN = (("hooks", {".ts", ".tsx"}), ("data", {".json"}))
EDGE_BEFORE = r"(?<![A-Za-z0-9_-])"
EDGE_AFTER = r"(?![A-Za-z0-9_-])"

def applies(mod: Mod, config: dict) -> str | None:
    """None when the gate applies to this mod, else the reason it is skipped."""
    wanted = {strip_prefix(n) for n in config.get("applies_to") or []}
    if strip_prefix(mod.name) in wanted:
        return None
    return "the gate applies only to the mods named in applies_to (data/gate.json or --config); this one is not"

def _sources(mod: Mod) -> list[Source]:
    """The mod's hooks and data files the gate reads."""
    found: list[Source] = []
    for folder, suffixes in SCAN:
        found.extend(mod.files(folder, suffixes))
    return found

def _blank_phrases(text: str, phrases) -> str:
    """The text with each allowed phrase replaced by spaces of the same length."""
    for phrase in sorted((p for p in phrases if p), key=len, reverse=True):
        text = text.replace(phrase, " " * len(phrase))
    return text

def _host_files(mod: Mod, config: dict) -> set[str]:
    """The files of THIS mod that may name host programs: `host_files` maps a mod name (a configured name prefix is ignored) to exact
    paths inside it. Any other shape, and any other mod's entry, excuses nothing."""
    table = config.get("host_files")
    if not isinstance(table, dict):
        return set()
    own = {strip_prefix(mod.name)}
    found: set[str] = set()
    for name, paths in table.items():
        if isinstance(name, str) and strip_prefix(name) in own and isinstance(paths, list):
            found |= {p for p in paths if isinstance(p, str)}
    return found

def _name_pattern(name: str, host: bool = False) -> str:
    """A hyphenated name is found wherever it stands alone; a one-word plugin name only where it looks like a plugin
    reference (`name:skill`, `name@marketplace`, `/name/`), because words such as `search` and `work` are also plain
    English. A host program's name is found as a word."""
    quoted = re.escape(name)
    if host:
        return rf"{EDGE_BEFORE}{quoted}{EDGE_AFTER}"
    if "-" in name:
        return rf"{EDGE_BEFORE}{prefix_pattern()}{quoted}{EDGE_AFTER}"
    return rf"{EDGE_BEFORE}{prefix_pattern()}{quoted}(?=[:@][A-Za-z0-9])|(?<![A-Za-z0-9_-]){quoted}/|/{prefix_pattern()}{quoted}{EDGE_AFTER}"

def _plugin_names(mod: Mod, config: dict) -> set[str]:
    """Names of the plugins around the mod, plus the extra names the config lists."""
    names = {strip_prefix(n) for n in mod.plugin_names()}
    return names | {strip_prefix(n) for n in config.get("extra_names") or []}

def _coupling_spans(text: str, config: dict, plugin_names: set[str]):
    """(start, end, token) of each use of a coupled path token in a path position: beside a slash, or alone in a string.
    A token that is also a plugin's name is a path only beside a slash: alone in a string it is that plugin's name.
    An optional configured name prefix may stand before the token, as in `_name_pattern`, so a prefixed copy's
    `<prefix><token>/` is the same coupling (#692); any other prefix (`my-<token>/`) is not."""
    for token in (t for t in map(name_of, config.get("coupling_paths") or []) if t):
        quoted = rf"{prefix_pattern()}{re.escape(strip_prefix(token))}"
        parts = [rf"/{quoted}{EDGE_AFTER}", rf"{EDGE_BEFORE}{quoted}/"]
        if strip_prefix(token) not in plugin_names:
            parts.append(rf"(?<=['\"`]){quoted}(?=['\"`])")
        for match in re.finditer("|".join(f"(?:{p})" for p in parts), text):
            inner = match.group(0).strip("/")
            start = match.start() + match.group(0).index(inner)
            yield start, start + len(inner), token

def coupling(mod: Mod, config: dict) -> list[tuple[str, int, str]]:
    """(file, line, message) for each read of a coupled path."""
    plugins = _plugin_names(mod, config)
    out = set()
    for source in _sources(mod):
        text = _blank_phrases(source.code, config.get("allow_phrases") or [])
        for start, _end, token in _coupling_spans(text, config, plugins):
            out.add((source.rel, source.line(start), f"reads a path under {token}: a mod reaches nothing outside itself"))
    return sorted(out)

def mentions(mod: Mod, config: dict) -> list[tuple[str, int, str]]:
    """(file, line, message) for each name of another plugin, marketplace or host, apart from coupled paths."""
    allow = {strip_prefix(n) for n in config.get("allow_names") or []} | {strip_prefix(mod.name)}
    plugins = _plugin_names(mod, config)
    hosts = {n.lower() for n in config.get("host_names") or [] if n}
    host_files = _host_files(mod, config)
    names = {n for n in plugins | hosts if n and n not in allow}
    out = set()
    for source in _sources(mod):
        text = _blank_phrases(source.code, config.get("allow_phrases") or [])
        spans = [(s, e) for s, e, _ in _coupling_spans(text, config, plugins)]
        for name in sorted(names):
            is_host = name in hosts and name not in plugins
            if is_host and source.rel in host_files:
                continue  # the mod's own table of the programs it supports: a host name is its job, a plugin name is not
            flags = re.IGNORECASE if is_host else 0
            for match in re.finditer(_name_pattern(name, is_host), text, flags):
                if any(s < match.end() and match.start() < e for s, e in spans):
                    continue  # already reported as a coupled path
                hint = f"; a program the mod supports goes in one table file listed under host_files[{mod.name}] in data/gate.json" if is_host else ""
                out.add((source.rel, source.line(match.start()), f"names {name}: a mod names no other plugin, marketplace or host{hint}"))
    return sorted(out)

def check_gate_names(mod: Mod, config: dict):
    """MOD-GATE-001: a mod's hooks and data name no other plugin, marketplace or host."""
    return applies(mod, config) or mentions(mod, config)

def check_gate_coupling(mod: Mod, config: dict):
    """MOD-GATE-002: a mod reads no path that belongs to another plugin's data."""
    return applies(mod, config) or coupling(mod, config)

CHECKS = {
    "gate_names": check_gate_names,
    "gate_coupling": check_gate_coupling,
}
