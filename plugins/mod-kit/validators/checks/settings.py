"""The settings rules: what plugin.json declares under userConfig and what the hooks read stay one list.

A hook reads a setting as `options.<key>` (or a destructured option) in the `register(on, options)` callback, or as a `/config` row
(`r.key === '<plugin>.<key>'`, `$.config.set({ key: '<plugin>.<key>' })`). A key built from a variable is not read here:
the rules look only at keys spelled out, so a hit is evidence to read.
"""
from __future__ import annotations

import json
import re

from .plugin_files import PLUGIN_JSON
from .source import HOOKS, Mod, Source, name_of, sources, strip_prefix

CONFIG_ROW = re.compile(r"""\.key\s*===?\s*['"`]([a-z][a-z0-9-]*)\.([\w-]+)['"`]|\$\.config\.set\(\s*\{\s*key\s*:\s*['"`]([a-z][a-z0-9-]*)\.([\w-]+)['"`]""")
REGISTER_OPTIONS = re.compile(r"\(\s*on\s*,\s*options\b")
OPTIONS_READ = re.compile(r"""(?<![\w$.])options\s*(?:\?\.|\.)\s*([A-Za-z_$][\w$]*)|(?<![\w$.])options\s*\??\.?\[\s*['"]([\w$-]+)['"]\s*\]""")

def declared_settings(mod: Mod) -> list[str]:
    """The keys the manifest declares under userConfig."""
    table = mod.manifest.get("userConfig")
    return [k for k in table if isinstance(k, str)] if isinstance(table, dict) else []

def _is_read(key: str, code: str) -> bool:
    """True when the key is spelled in the code as a name or a string, other than as a method call on some object.

    A key such as `sort` is not read by `items.sort(...)`; `opts.sort`, `options.sort` and `{ sort }` are reads."""
    for m in re.finditer(rf"(?<![\w$]){re.escape(key)}(?![\w$])", code):
        after = code[m.end():].lstrip()
        if m.start() > 0 and code[m.start() - 1] == "." and after.startswith("("):
            continue
        return True
    return False

def check_config_dead(mod: Mod, config: dict):
    """MOD-CONFIG-001: every userConfig key is read somewhere in the hooks, as a name, a string or options.<key>."""
    code = "\n".join(s.code for s in sources(mod, HOOKS))
    return [
        (PLUGIN_JSON, 1, f"userConfig key {key} is read by no hook: a setting that does nothing still shows in /config; read it, or remove it from plugin.json")
        for key in declared_settings(mod)
        if not _is_read(key, code)
    ]

def _options_reads(source: Source):
    """Yield (line, key) for each options.<key> read in a file that takes `options` from the register callback."""
    if not REGISTER_OPTIONS.search(source.code):
        return
    for m in OPTIONS_READ.finditer(source.code):
        yield source.line(m.start()), m.group(1) or m.group(2)

def _row_reads(source: Source, own: str):
    """Yield (line, key) for each literal /config row of this plugin the file reads or sets."""
    for m in CONFIG_ROW.finditer(source.code):
        plugin, key = (m.group(1), m.group(2)) if m.group(1) else (m.group(3), m.group(4))
        if strip_prefix(plugin) == own:
            yield source.line(m.start()), key

def check_config_undeclared(mod: Mod, config: dict):
    """MOD-CONFIG-002: every setting a hook reads by a literal key is declared in plugin.json."""
    declared = set(declared_settings(mod))
    own = strip_prefix(mod.name)
    out = []
    for source in sources(mod, HOOKS):
        # A mod that declares no userConfig keeps its settings in a file of its own (MOD-CONFIG-004), so a row of its own plugin read
        # from that file is not an undeclared key; an options.<key> read is still always undefined.
        rows = _row_reads(source, own) if declared else []
        for line, key in [*_options_reads(source), *rows]:
            if key not in declared:
                out.append((source.rel, line, f"reads the setting {key}, which {PLUGIN_JSON} does not declare under userConfig: it is always undefined; declare it, or stop reading it"))
    return sorted(set(out))

CONFIG_WORD = re.compile(r"(?<![\w/.~-])/config\b(?![\w/-])")

def check_config_dead_pointer(mod: Mod, config: dict):
    """MOD-CONFIG-003: text that says /config in a mod whose plugin.json declares no userConfig, so nothing of its is there."""
    if declared_settings(mod):
        return []
    out = []
    for source in sources(mod, HOOKS):
        for m in CONFIG_WORD.finditer(source.code):
            out.append((source.rel, source.line(m.start()), f"says /config, but {PLUGIN_JSON} declares no userConfig, so nothing of this mod is on that page: name the panel or file that holds the setting"))
    return sorted(set(out))

def check_config_own_store(mod: Mod, config: dict):
    """MOD-CONFIG-004: a plugin whose settings live in the Dashboard's settings file (own_store in data/config.json) declares userConfig keys."""
    own = strip_prefix(mod.name)
    if own not in {strip_prefix(name_of(n)) for n in config.get("own_store") or [] if name_of(n)}:
        return []
    return [
        (PLUGIN_JSON, 1, f"userConfig key {key} is declared, but this plugin's settings live in the Dashboard's settings file: Claude Code lists every userConfig field on its own /config page and a mod cannot hide one; keep {key} in the settings table and edit it in the Config panel")
        for key in declared_settings(mod)
    ]

def _declared_by(folder, name: str) -> list[str]:
    """The userConfig keys the plugin folder's manifest declares (empty when it has none or cannot be read)."""
    try:
        manifest = json.loads((folder / ".claude-plugin" / "plugin.json").read_text(encoding="utf-8"))
    except (OSError, ValueError):
        return []
    table = manifest.get("userConfig") if isinstance(manifest, dict) else None
    return [k for k in table if isinstance(k, str)] if isinstance(table, dict) else []

def check_config_twin(mod: Mod, config: dict):
    """MOD-CONFIG-005: a userConfig key this plugin declares that another plugin shipped with it declares too: it shows twice in /config and holds two values."""
    own = strip_prefix(mod.name)
    mine = set(declared_settings(mod))
    out = []
    for group in config.get("ships_together") or []:
        names = {strip_prefix(name_of(n)) for n in group if name_of(n)}
        if own not in names:
            continue
        for folder in sorted(p for p in mod.root.parent.iterdir() if p.is_dir() and not p.is_symlink() and p != mod.root):
            manifest = Mod._json(folder / ".claude-plugin" / "plugin.json")
            other = manifest.get("name") if isinstance(manifest, dict) else None
            if not isinstance(other, str) or strip_prefix(other) not in names:
                continue
            for key in sorted(mine & set(_declared_by(folder, other))):
                out.append((PLUGIN_JSON, 1, f"userConfig key {key} is also declared by {other}, which ships with this plugin: it shows twice in /config with two values; keep one setting both read"))
    return out

CHECKS = {
    "config_dead": check_config_dead,
    "config_undeclared": check_config_undeclared,
    "config_dead_pointer": check_config_dead_pointer,
    "config_own_store": check_config_own_store,
    "config_twin": check_config_twin,
}
