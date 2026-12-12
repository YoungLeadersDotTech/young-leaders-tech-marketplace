"""The README, AGENTS.md and the skills say what the pane draws now, not what it drew in 0.8.0.

Each check below fails on wording that went stale: a version line, a built-in panel that no longer exists, a default pin list
that is not what the code holds, a status line that is release history, or a setting the settings table does not declare.
"""

import json
import re
from pathlib import Path

from settings_table import settings

PLUGIN = Path(__file__).resolve().parents[2]
README = (PLUGIN / "README.md").read_text(encoding="utf-8")
AGENTS = (PLUGIN / "AGENTS.md").read_text(encoding="utf-8")
HOST_LOGIC = (PLUGIN / "hooks" / "host-logic.ts").read_text(encoding="utf-8")
MANIFEST = json.loads((PLUGIN / ".claude-plugin" / "plugin.json").read_text(encoding="utf-8"))

def default_sticky():
    return re.findall(r"'([a-z-]+)'", re.search(r"DEFAULT_STICKY[^=]*=\s*\[([^\]]*)\]", HOST_LOGIC).group(1))

def test_there_is_no_version_line_any_more():
    for name, text in (("README.md", README), ("AGENTS.md", AGENTS)):
        assert "version line" not in text, f"{name} still names a version line; the top line and the footer replaced it"

def test_readme_says_the_version_is_on_the_top_line_and_names_no_literal_one():
    bullet = next((l for l in README.splitlines() if l.startswith("- **Top line**")), "")
    assert bullet, "README has no '- **Top line**' bullet"
    assert "Marketplace Dashboard" in bullet and "version" in bullet
    assert not re.search(r"Marketplace Dashboard \d+\.\d+", bullet), "the Top line bullet names a literal version"

def test_the_default_pin_is_session_control_alone_and_the_docs_agree():
    assert default_sticky() == ["sessions"]
    assert settings()["sticky"]["default"] == ["sessions"]
    assert "default `sessions`" in README

def test_readme_names_each_built_in_panel_and_no_removed_one():
    for built_in in ("Session control", "Decision", "Next steps", "Config"):
        assert f"**{built_in}**" in README, built_in
    assert "Plan square" not in README and "Workers square" not in README
    # D-30: the Mod check row is gone; mod-kit's own pane is not a Dashboard panel.
    assert "**Mod check**" not in README

def test_manifest_descriptions_do_not_claim_mod_check_is_first():
    marketplace = (PLUGIN.parents[1] / ".claude-plugin" / "marketplace.json").read_text()
    assert "first built-in" not in json.dumps(MANIFEST)
    assert "first built-in" not in marketplace

def test_readme_status_is_short_and_the_history_lives_in_the_changelog():
    status = next((l for l in README.splitlines() if l.startswith("**Status:")), "")
    assert status, "README has no line starting '**Status:'"
    assert len(status) < 800, "the README status line is release history; CHANGELOG.md holds that"

def test_readme_header_version_is_the_manifest_version():
    assert README.startswith(f"# marketplace-dashboard (v{MANIFEST['version']})")
    assert f"**Status: {MANIFEST['version']}.**" in README
    assert (PLUGIN / "VERSION").read_text().strip() == MANIFEST["version"]

def test_every_setting_the_readme_names_is_declared():
    declared = set(settings())
    for key in re.findall(r"\*\*[^*]+\*\* \(`([a-zA-Z]+)`\)", README):
        assert key in declared, f"the README names the setting {key}, which hooks/settings.ts does not declare"

def test_the_manifest_declares_no_user_config_so_claude_codes_config_page_lists_none_of_these_settings():
    """The manifest has no userConfig, so Claude Code lists none of the Dashboard's settings on its own page."""
    assert "userConfig" not in MANIFEST

def test_agents_does_not_describe_removed_tabs_or_deny_the_pin_buttons():
    for gone in ("Board tab", "**Plan** and **Workers** tabs", "toggles under headings are gone"):
        assert gone not in AGENTS, f"AGENTS.md still says: {gone}"
