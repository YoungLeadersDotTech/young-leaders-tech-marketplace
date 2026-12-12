"""Pane colours is one stored value that the Dashboard and mod-kit both read (2026-12-10).

Plugins cannot import one another, so mod-kit keeps its own small reader of the Dashboard's settings file. These tests hold the
two copies together: the same file name and shape, the same folder rule, the same Pane colours choices and defaults, and the
same Open Mod check at session start default. A change to one that the other does not follow fails here.
"""
import re
from pathlib import Path

import pytest
from settings_table import settings

DASH = Path(__file__).resolve().parents[2]
KIT = DASH.parent / "mod-kit"
if not (KIT / "hooks" / "settings.ts").is_file():
    pytest.skip("mod-kit is not beside the Dashboard", allow_module_level=True)

KIT_TS = (KIT / "hooks" / "settings.ts").read_text(encoding="utf-8") if (KIT / "hooks" / "settings.ts").is_file() else ""
DASH_TS = (DASH / "hooks" / "settings.ts").read_text(encoding="utf-8")
HOME_TS = (DASH / "hooks" / "home.ts").read_text(encoding="utf-8")

def test_the_two_readers_use_one_file_name_and_one_shape():
    """Both readers open settings.json and read a version 1 file with a values object."""
    assert "const FILE = 'settings.json'" in DASH_TS
    assert "`${home}/settings.json`" in KIT_TS
    assert "version: 1" in DASH_TS and "raw?.version === 1" in DASH_TS
    assert "raw?.version === 1" in KIT_TS and "raw.values" in KIT_TS and "values" in DASH_TS

def test_the_folder_rule_is_the_dashboards_dashboard_home():
    """mod-kit finds the Dashboard folder by the same three rules the Dashboard uses."""
    for line in (
        "if (env.override?.startsWith('/')) return env.override",
        "if (env.configDir) return `${env.configDir}/marketplace-dashboard`",
        "if (env.home) return `${env.home}/.claude/marketplace-dashboard`",
    ):
        assert line in HOME_TS, line
        assert line in KIT_TS, line

def test_pane_colours_has_the_same_choices_and_default_in_both():
    """Pane colours offers the same choices and the same default in both readers."""
    theme = settings()["theme"]
    kit_choices = re.findall(r"'([a-z-]+)'", re.search(r"const THEMES: readonly string\[\] = \[([^\]]*)\]", KIT_TS).group(1))
    assert theme["options"] == kit_choices
    assert f"theme: '{theme['default']}'" in KIT_TS

def test_open_mod_check_at_session_start_is_the_same_toggle_with_the_same_default():
    """The one mod-kit toggle is in the Dashboard's table with the default mod-kit uses alone."""
    own = settings()["openOnStart"]
    assert own["plugin"] == "mod-kit" and own["kind"] == "boolean" and own["default"] is False
    assert "openOnStart: false" in KIT_TS

def test_mod_kit_declares_no_user_config_and_neither_does_the_dashboard():
    """Neither manifest declares userConfig, so Claude Code's /config page lists none of these settings."""
    import json

    for plugin in (DASH, KIT):
        manifest = json.loads((plugin / ".claude-plugin" / "plugin.json").read_text(encoding="utf-8"))
        assert "userConfig" not in manifest, f"{manifest['name']} declares userConfig: Claude Code would list it on its own /config page"
