"""The Dashboard's settings table (hooks/settings.ts), read as data for the tests that check docs and defaults against it.

Since 0.51.0 the settings are no longer under userConfig in plugin.json (Claude Code lists every userConfig field on its own
/config page); the one table is SETTINGS in hooks/settings.ts, one entry per line.
"""
import re
from pathlib import Path

PLUGIN = Path(__file__).resolve().parents[2]
SETTINGS_TS = PLUGIN / "hooks" / "settings.ts"
LINE = re.compile(r"^\s*\{ plugin: '(?P<plugin>[a-z-]+)', key: '(?P<key>\w+)', title: '(?P<title>[^']*)', kind: '(?P<kind>\w+)'(?:, options: (?P<options>\[[^\]]*\]|[A-Z_]+))?(?:, from: '(?P<source>[a-z-]+)')?(?:, ordered: (?P<ordered>true))?, default: (?P<default>'[^']*'|true|false|\[[^\]]*\])")

def settings() -> dict[str, dict]:
    """Every setting by key: plugin, title, kind, options (a list or None), source (a list the Dashboard fills, or None), ordered and default (a str, bool or list)."""
    found: dict[str, dict] = {}
    for line in SETTINGS_TS.read_text(encoding="utf-8").splitlines():
        m = LINE.match(line)
        if not m:
            continue
        raw = m["default"]
        found[m["key"]] = {
            "plugin": m["plugin"],
            "title": m["title"],
            "kind": m["kind"],
            "options": (re.findall(r"'([^']*)'", m["options"]) if m["options"].startswith("[") else m["options"]) if m["options"] else None,
            "source": m["source"],
            "ordered": m["ordered"] == "true",
            "default": raw == "true" if raw in ("true", "false") else re.findall(r"'([^']*)'", raw) if raw.startswith("[") else raw.strip("'"),
        }
    return found
