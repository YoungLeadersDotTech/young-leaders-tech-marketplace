"""The Dashboard README is the guide people read: the story, the toolchain, building a mod and the checks.

The marketplace's own README only summarises and points here, so this file holds the guide's section order, its install table,
its links and images, and its diagrams. (What the pane draws, and the settings the README names, are in test_docs_match_pane.py.)
"""

import re
from pathlib import Path

PLUGIN = Path(__file__).resolve().parents[2]
README = (PLUGIN / "README.md").read_text(encoding="utf-8")

GUIDE_HEADINGS = (
    "## How the mods fit together",
    "## Install the toolchain",
    "## Get started",
    "## What the pane shows",
    "## Add a panel from your plugin",
    "## Building a mod with `/mod-kit:mod-builder`",
    "## Validations",
    "## How panels are checked",
)

def test_readme_tells_the_story_then_the_toolchain_then_the_reference_in_that_order():
    at = [README.find(h + "\n") for h in GUIDE_HEADINGS]
    assert all(i >= 0 for i in at), [h for h, i in zip(GUIDE_HEADINGS, at) if i < 0]
    assert at == sorted(at), "the guide sections are out of order"

def test_the_toolchain_table_names_the_dashboard_and_mod_kit_installs():
    table = README.split("## Install the toolchain\n", 1)[1].split("\n## ", 1)[0]
    assert "/plugin install marketplace-dashboard@young-leaders-tech-marketplace" in table
    assert "/plugin install mod-kit@young-leaders-tech-marketplace" in table
    assert "| Step | Plugin |" in table and "terminal-setup-macos" in table

def test_every_relative_link_and_image_in_the_readme_resolves():
    for target in re.findall(r"\]\((\.{1,2}/[^)#\s]+)", README):
        assert (PLUGIN / target).exists(), f"README links to {target}, which is not in the plugin"
    for shot in ("dashboard-feed.svg", "config.svg", "dashboard-narrow.svg"):
        assert f"./docs/screenshots/{shot}" in README, shot

def test_the_screens_are_marked_as_illustrations_and_the_readme_has_no_em_dash():
    assert "illustration" in README.lower()
    assert chr(0x2014) not in README

def test_the_config_illustration_draws_only_settings_the_real_panel_lists_under_the_right_plugin():
    """The README says the wording follows the real pane, so a drawn setting must be one in hooks/settings.ts, under its own plugin."""
    real = set(re.findall(r"\{ plugin: '([a-z-]+)', key: '\w+', title: '([^']*)'", (PLUGIN / "hooks" / "settings.ts").read_text(encoding="utf-8")))
    script = (PLUGIN / "scripts" / "make_screenshots.py").read_text(encoding="utf-8")
    config = script.split('"config":', 1)[1].split('"dashboard-narrow"', 1)[0]
    plugin, drawn = None, []
    for line in config.splitlines():
        header = re.search(r'L\(\("  ([a-z-]+)", FG\)\)', line)
        title = re.search(r'L\("  (.+?)  ", \("i", ACC\)\)', line)
        plugin = header.group(1) if header else plugin
        if title:
            drawn.append((plugin, title.group(1)))
    assert len(drawn) >= 3, "the Config illustration should draw several settings"
    assert [d for d in drawn if d not in real] == []

def test_the_readme_carries_the_three_diagrams_the_guide_promises():
    """The panel flow, the mod-builder walk and the validations."""
    assert README.count("```mermaid") == 3
