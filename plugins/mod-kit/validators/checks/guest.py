"""The guest rules: a mod reads no other plugin's state, and a guest panel declares itself so the host can show it.

Which plugins' state may be shared, which mods are hosts, which panel ids the host draws itself and the words that
make a skill "open" a panel are all in `data/guest.json`, never in this code.
"""
from __future__ import annotations

import re

from .plugin_files import PLUGIN_JSON, dependencies, marketplace_name, panel_files, sibling_panel_owners
from .settings import CONFIG_ROW
from .source import HOOKS, Mod, each, strip_prefix

ATOM = re.compile(r"""\{\s*(?:plugin\s*:\s*(['"])([^'"]+)\1\s*,\s*key\s*:\s*['"]([^'"]+)['"]|key\s*:\s*['"]([^'"]+)['"]\s*,\s*plugin\s*:\s*(['"])([^'"]+)\5)""")

def _allowed(mod: Mod, config: dict) -> set[str]:
    """Plugin names a mod's hooks may name in a state or config key: its own and the shared ones in data."""
    return {strip_prefix(mod.name)} | {strip_prefix(n) for n in config.get("shared_state_plugins") or []}

def _is_host(mod: Mod, config: dict) -> bool:
    """True when data/guest.json lists the mod under host_mods (the mod that draws the guests' panels)."""
    return strip_prefix(mod.name) in {strip_prefix(n) for n in config.get("host_mods") or []}

def _foreign_refs(source, allowed: set[str], around: set[str]):
    """Yield (line, plugin, key) for each state atom or config row of a plugin that is not allowed.

    A config row counts only when its first part names a plugin around the mod, so `f.key === 'package.json'` is a file name, not a row."""
    for m in ATOM.finditer(source.code):
        plugin, key = (m.group(2), m.group(3)) if m.group(2) else (m.group(6), m.group(4))
        if strip_prefix(plugin) not in allowed:
            yield source.line(m.start()), plugin, key
    for m in CONFIG_ROW.finditer(source.code):
        plugin, key = (m.group(1), m.group(2)) if m.group(1) else (m.group(3), m.group(4))
        if strip_prefix(plugin) not in allowed and strip_prefix(plugin) in around:
            yield source.line(m.start()), plugin, key

def check_guest_state(mod: Mod, config: dict):
    """MOD-GUEST-001: a mod's hooks read no state atom or config row that belongs to another plugin."""
    allowed = _allowed(mod, config)
    around = {strip_prefix(n) for n in mod.plugin_names()}
    return each(
        mod,
        HOOKS,
        lambda s: [
            (line, f"reads {plugin}.{key}, which belongs to another plugin: a mod reads only its own atoms and the kit registry; "
                   f"keep the data in this plugin (write its own atom) so the other plugin can change without blanking this one")
            for line, plugin, key in _foreign_refs(s, allowed, around)
        ],
    )

def _panel_problems(rel: str, doc: dict, config: dict, market: str | None):
    """Yield the (file, line, message) rows for one panel file of a guest."""
    pid = doc.get("id")
    source = doc.get("sourceMarketplace")
    if not isinstance(source, str) or not source:
        yield rel, 1, "the panel declares no sourceMarketplace: name the marketplace this plugin ships from, or the host fails it (PNL-001)"
    elif market is not None and source != market:
        yield rel, 1, f"sourceMarketplace is {source} but the plugin ships from {market}: use {market}, or the host fails the panel (PNL-001)"
    if pid in (config.get("other_builtin_ids") or []):
        yield rel, 1, f"the panel id {pid} is a built-in panel the host never yields: a guest with it is keyed apart and never takes its place; pick another id"

def check_guest_panel(mod: Mod, config: dict):
    """MOD-GUEST-002: a guest panel names its marketplace and takes no built-in id the host never yields (any contract may take a yielded one)."""
    if _is_host(mod, config):
        return "the mod is a host: its own panel file is the built-in's declaration, not a guest panel"
    panels = panel_files(mod.root)
    if not panels:
        return "the mod ships no panel.json"
    market = marketplace_name(mod)
    return [row for rel, doc in panels for row in _panel_problems(rel, doc, config, market)]

def _noun_owners(token: str, owners: dict[str, set[str]], names: set[str]) -> set[str]:
    """The plugins a word names as a panel or a plugin: whoever declares a panel with that id, else the plugin of that name."""
    return set(owners.get(token, set())) | ({token} if token in names else set())

def _sentences(text: str):
    """Yield (line number, sentence) for each sentence of each line of the text."""
    for number, line in enumerate(text.split("\n"), 1):
        for sentence in re.split(r"(?<=[.!?])\s+", line):
            if sentence.strip():
                yield number, sentence

def _opened_owners(sentence: str, config: dict, owners: dict[str, set[str]], names: set[str]):
    """Yield (phrase, owners) for each panel, pane or plugin a sentence with an opening verb names."""
    verbs = "|".join(re.escape(v) for v in config.get("open_verbs") or [])
    words = "|".join(re.escape(w) for w in config.get("panel_words") or [])
    if not verbs or not words or not re.search(rf"\b(?:{verbs})\b", sentence, re.I):
        return
    for m in re.finditer(rf"([A-Za-z][\w-]*(?:\s+[A-Za-z][\w-]*){{0,2}})\s+(?:{words})\b", sentence, re.I):
        parts = m.group(1).lower().split()
        for token in (parts[-1], "-".join(parts[-2:])):
            found = _noun_owners(token, owners, names)
            if found:
                yield token, found
                break

def check_skill_panels(mod: Mod, config: dict):
    """MOD-SKILL-001: a skill does not open, read or run a panel or plugin that is not the mod's own or a declared dependency."""
    own = {strip_prefix(mod.name)} | dependencies(mod)
    own_ids = {d["id"] for _rel, d in panel_files(mod.root) if isinstance(d.get("id"), str)}
    if _is_host(mod, config):
        own_ids -= set(config.get("yielded_builtin_ids") or [])  # a host's built-in under a yielded id is a stand-in for the guest that owns it
    owners = {pid: who for pid, who in sibling_panel_owners(mod).items() if pid not in own_ids}
    names = {n for n in mod.plugin_names() if n not in own}
    out: dict[tuple[str, str], tuple[str, int, str]] = {}
    for source in mod.files("skills", {".md"}):
        if not source.rel.endswith("SKILL.md"):
            continue
        for number, sentence in _sentences(source.text):
            for phrase, who in _opened_owners(sentence, config, owners, names):
                if who & own:
                    continue
                owner = ", ".join(sorted(who))
                out.setdefault((source.rel, owner), (source.rel, number, f"opens or reads {phrase}, which belongs to {owner}: it is not a dependency in {PLUGIN_JSON}; "
                                                                         f"add it as a dependency, move the skill into that plugin, or drop the mention"))  # the first mention of each plugin in a skill
    return sorted(out.values())

CHECKS = {
    "guest_state": check_guest_state,
    "guest_panel": check_guest_panel,
    "skill_panels": check_skill_panels,
}
