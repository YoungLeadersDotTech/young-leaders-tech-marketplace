"""The guest settings rules (panel contract 6): settings a guest declares in panel.json are declared once, are well formed, and say what
they do and when a change takes effect.

The Dashboard keeps these settings and shows them in its Config panel, so a plugin that declares one there must not declare it in userConfig as
well (Claude Code would list it a second time), each needs a default of its type (the plugin runs on it when no Dashboard is there), and each
needs the details and takesEffect words the Config panel's info mark shows.
"""
from __future__ import annotations

import re
from pathlib import Path

from .plugin_files import PLUGIN_JSON, read_json
from .settings import declared_settings
from .source import Mod, name_of, strip_prefix

PANEL_JSON = "panel.json"
# No setting is free text: a tick, a pick from a list, or several ticks from a list. A number is a choice from a list of steps.
TYPES = ("boolean", "choice", "multichoice")
FREE_TYPES = ("string", "text", "number")
SOURCES = ("installed-marketplaces", "panels")

def _settings(mod: Mod) -> object:
    """The `settings` value of the mod's panel.json: None when there is none, else whatever it holds."""
    doc = read_json(Path(mod.root) / PANEL_JSON)
    return doc.get("settings") if isinstance(doc, dict) else None

def _items(mod: Mod) -> list[dict]:
    """The settings of panel.json that are objects, in order."""
    found = _settings(mod)
    return [s for s in found if isinstance(s, dict)] if isinstance(found, list) else []

def _name(item: dict) -> str:
    """The setting's key as a word, or a plain stand-in when it has none."""
    key = item.get("key")
    return key if isinstance(key, str) and key else "(no key)"

def check_settings_twice(mod: Mod, config: dict):
    """MOD-CONFIG-006: a setting declared in panel.json is not also a userConfig key."""
    mine = {i["key"] for i in _items(mod) if isinstance(i.get("key"), str)}
    return [
        (PLUGIN_JSON, 1, f"userConfig key {key} is also declared under settings in panel.json: the Dashboard lists and keeps it, and Claude Code's /config page would list it a second time; keep it in panel.json only and read it with $.modKit.settings")
        for key in declared_settings(mod)
        if key in mine
    ]

def _default_problem(item: dict) -> str | None:
    """Why the setting's type, choices and default do not fit, or None when they do. A free type is MOD-CONFIG-009's, not this rule's."""
    kind, default = item.get("type"), item.get("default")
    if kind in FREE_TYPES:
        return None
    if kind not in TYPES:
        return "has a type that is not boolean, choice or multichoice"
    if "default" not in item or default is None:
        return "has no default: the plugin has nothing to run on when no Dashboard is there"
    if kind == "boolean":
        return None if isinstance(default, bool) else "has a default that is not true or false"
    choices, source = item.get("choices"), item.get("choicesFrom")
    if (choices is None) == (source is None):
        return "needs its choices, or the name of a list to fill them from, and not both"
    if source is not None and source not in SOURCES:
        return f"has a choicesFrom that is not one of {', '.join(SOURCES)}"
    if choices is not None and (not isinstance(choices, list) or len(choices) < 2 or not all(isinstance(c, str) for c in choices)):
        return "is a pick with fewer than two text choices"
    if kind == "choice":
        if not isinstance(default, str):
            return "has a default that is not text"
        return "has a default that is not one of its choices" if choices is not None and default not in choices else None
    if not isinstance(default, list) or not all(isinstance(d, str) for d in default):
        return "has a default that is not a list of its choices"
    return "has a default that is not a list of its choices" if choices is not None and not all(d in choices for d in default) else None

def check_settings_form(mod: Mod, config: dict):
    """MOD-CONFIG-007: every setting in panel.json is an object with its own key, a known type and a default of that type."""
    found = _settings(mod)
    if found is None:
        return []
    if not isinstance(found, list):
        return [(PANEL_JSON, 1, "settings must be a list of settings")]
    out, seen = [], set()
    for item in found:
        if not isinstance(item, dict) or not isinstance(item.get("key"), str) or not item["key"]:
            out.append((PANEL_JSON, 1, "a setting is not an object with a key"))
            continue
        if item["key"] in seen:
            out.append((PANEL_JSON, 1, f"setting {item['key']} is declared twice"))
        seen.add(item["key"])
        why = _default_problem(item)
        if why:
            out.append((PANEL_JSON, 1, f"setting {item['key']} {why}"))
    return out

def _blank(value: object) -> bool:
    """True when a words field is missing, not text, or only spaces."""
    return not isinstance(value, str) or not value.strip()

def check_settings_words(mod: Mod, config: dict):
    """MOD-CONFIG-008: every setting in panel.json has details (what it does) and takesEffect (when a change counts)."""
    out = []
    for item in _items(mod):
        missing = [k for k in ("details", "takesEffect") if _blank(item.get(k))]
        if missing:
            out.append((PANEL_JSON, 1, f"setting {_name(item)} has no {' or '.join(missing)}: the Config panel's info mark shows what it does and when a change takes effect, so say both"))
    return out

TEXT_KIND = re.compile(r"""key:\s*['"]([A-Za-z][A-Za-z0-9]*)['"].*\bkind:\s*['"]text['"]""")

def check_settings_free_text(mod: Mod, config: dict):
    """MOD-CONFIG-009: no setting is free text: not a type string, text or number in panel.json, and not a text kind in a settings table of a plugin that keeps its own store (data/config.json lists those still to convert)."""
    out = [
        (PANEL_JSON, 1, f"setting {_name(item)} is of type {item['type']}, which is free text: nobody should have to type a config in and be wrong, so make it a boolean, a choice or a multichoice (a number is a choice from a list of steps)")
        for item in _items(mod)
        if item.get("type") in FREE_TYPES
    ]
    own = {strip_prefix(name_of(n)) for n in config.get("own_store") or [] if name_of(n)}
    if strip_prefix(mod.name) in own:
        # Settings the pane itself writes (the view, the ticked squares) are never a field in the Config panel, so they are not free text.
        waiting = set(config.get("free_text_next_pass") or []) | set(config.get("pane_written") or [])
        table = Path(mod.root) / "hooks" / "settings.ts"
        try:
            lines = table.read_text(encoding="utf-8").splitlines()
        except OSError:
            lines = []
        for number, line in enumerate(lines, 1):
            m = TEXT_KIND.search(line)
            if m and m.group(1) not in waiting:
                out.append(("hooks/settings.ts", number, f"setting {m.group(1)} is a free-text field: nobody should have to type a config in and be wrong, so make it a choice or a multichoice, or name it under free_text_next_pass in data/config.json until it is converted"))
    return out

CHECKS = {
    "settings_free_text": check_settings_free_text,
    "settings_twice": check_settings_twice,
    "settings_form": check_settings_form,
    "settings_words": check_settings_words,
}
