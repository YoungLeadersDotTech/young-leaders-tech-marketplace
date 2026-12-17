"""The Dashboard README is the guide people read: the story, the toolchain, building a mod and the checks.

The marketplace's own README only summarises and points here, so this file holds the guide's section order, its install table,
its links and images, and its diagrams. (What the pane draws, and the settings the README names, are in test_docs_match_pane.py.)
"""

import html
import json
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
    for shot in ("config.svg", "dashboard-narrow.svg"):
        assert f"./docs/screenshots/{shot}" in README, shot
    assert "https://tools.youngleaders.tech/prototypes/session-plugin-dashboard-mod/session-control.png" in README

STATES = ("message-a-session.svg", "reload-all-confirm.svg", "reload-all-result.svg", "next-steps.svg", "not-shown.svg")

def test_the_readme_shows_messaging_reload_all_next_steps_and_not_shown_each_under_its_own_section():
    """Each state people asked to see (2026-12-13) sits in the section that describes it. Since 0.55.19 the Message, Reload all result and Next steps pictures are real screenshots on the tools page; their illustrations are still drawn and still checked against the pane below."""
    sections = {h: README.split(f"\n{h}\n", 1)[1].split("\n## ", 1)[0] for h in ("## Message a session", "## Reload another session's plugins", "## Next steps")}
    assert "https://tools.youngleaders.tech/prototypes/session-plugin-dashboard-mod/message-a-session.png" in sections["## Message a session"]
    reload_section = sections["## Reload another session's plugins"]
    assert "./docs/screenshots/reload-all-confirm.svg" in reload_section and "https://tools.youngleaders.tech/prototypes/session-plugin-dashboard-mod/reload-all.png" in reload_section
    assert "https://tools.youngleaders.tech/prototypes/session-plugin-dashboard-mod/next-steps.png" in sections["## Next steps"]
    assert "./docs/screenshots/not-shown.svg" in README
    for shot in STATES:
        assert (PLUGIN / "docs" / "screenshots" / shot).exists(), shot

def test_the_new_illustrations_draw_only_wording_the_real_pane_uses():
    """The README says the wording follows the real pane, so each fixed phrase an illustration draws must be in the hooks."""
    hooks = "\n".join(p.read_text(encoding="utf-8") for p in (PLUGIN / "hooks").glob("*.ts*"))
    constant = re.search(r"RELOAD_TEXT = '([^']+)'", hooks)
    assert constant, "hooks/open-session.ts no longer spells RELOAD_TEXT = '...': update this test to read the new spelling"
    hooks = hooks.replace("${RELOAD_TEXT}", constant.group(1))
    busy, no_box, no_tab = "it is busy. Press again when it is idle", "its prompt box could not be confirmed empty", "it is not in a "
    unticked = "its marketplace is unticked. Tick it under Show panels from these marketplaces in the Config panel to show it"
    # Each entry is (what the illustration draws, what the pane's own source must hold for it); one text stands for both when they are the same.
    drawn = {
        "message-a-session.svg": ["Press a session to message it, open its tab or reload its plugins.", "↻N: N plugins updated since it loaded (+ 10 or more, ! Dashboard or mod-kit)",
                                  "Updated since it loaded: ", ("[ Go to its tab ]", "'Go to its tab'"), ("[ Reload plugins ]", "label: 'Reload plugins'"),
                                  ("[ Reload all ]", "label: 'Reload all'"), ("[ Show all 16 ]", "`Show all ${n}`")],
        "reload-all-confirm.svg": ["Each prompt box was read just now and is empty or holds only a suggestion. Nothing is typed until you press Type it", "Will type into (", "Skipped (",
                                   busy, no_box, no_tab, "will type (its box holds only a suggestion)", ("[ Type it into 5 ]", "`Type it into ${sends.length}`"), ("[ Cancel ]", "'Cancel'")],
        "reload-all-result.svg": [("Reload all: 5 reloaded, 3 skipped", "`${done} reloaded`"), ("5 reloaded, 3 skipped", "`${skipped} skipped`"), ("Typed /reload-plugins into garden-beds", "Typed /reload-plugins into "),
                                  ("Not typed into diy-shed-build: it is busy.", "Not typed into "), busy, no_box, no_tab, ("[ Close ]", "'Close'")],
        "next-steps.svg": [("8 of 9 steps ready", "steps ready`"), ("; 1 not installed", "} not installed"), "Copy a command, then paste it in the chat.", "Everyday tools", "Authors: tools for building plugins", ("[ Copy ]", "label: 'Copy'")],
        "not-shown.svg": [("Not shown (4)", "`Not shown (${"), ("[ Minimise ]", "'Expand' : 'Minimise'"), unticked, "hidden, as you chose", ("[ Show ]", "label: 'Show'"),
                          "needs a newer Dashboard: this panel is for panel contract "],
        "dashboard-narrow.svg": [("Not shown (1)", "`Not shown (${"), ("[ Expand ]", "'Expand' : 'Minimise'")],
    }
    for shot, items in drawn.items():
        svg = (PLUGIN / "docs" / "screenshots" / shot).read_text(encoding="utf-8")
        text = re.sub(r"\s+", " ", html.unescape(re.sub(r"<[^>]+>", " ", svg)))
        for item in items:
            in_svg, in_hooks = (item, item) if isinstance(item, str) else item
            assert in_hooks in hooks, f"{shot} draws {in_svg!r}, which the pane does not say"
            assert in_svg in text, f"{shot} does not draw {in_svg!r}"

def test_next_steps_draws_exactly_the_steps_the_public_marketplace_lists_with_their_titles_and_groups():
    """The Next steps illustration names real public steps, so each is the title, skill and group in the public marketplace's own file."""
    # The source repo keeps the public list as next-steps.public.json (its own next-steps.json is another list); the sync publishes that file as next-steps.json.
    # Which one is chosen by where the test runs (the sync script is in the source repo only), never by which file happens to exist.
    folder = PLUGIN.parents[1] / ".claude-plugin"
    in_source_repo = (PLUGIN.parents[1] / "scripts" / "sync_public_marketplace.py").exists()
    listing = folder / ("next-steps.public.json" if in_source_repo else "next-steps.json")
    steps = json.loads(listing.read_text(encoding="utf-8"))["steps"]
    svg = (PLUGIN / "docs" / "screenshots" / "next-steps.svg").read_text(encoding="utf-8")
    text = re.sub(r"\s+", " ", html.unescape(re.sub(r"<[^>]+>", " ", svg)))
    shown = [s for s in steps if s["skill"] != "marketplace-dashboard:show-dashboard"]
    for s in shown:
        assert f"{s['title']}" in text, f"the illustration does not draw the step {s['title']!r}"
        command = "/" + s["skill"]
        assert command in text or f"/plugin install {s['plugin']}@young-leaders-tech-marketplace" in text, f"the illustration does not draw a command for {s['title']!r}"
    # The pane drops the Dashboard's own step (OPEN_SELF_SKILL in hooks/next-steps.ts), so nine rows are drawn: one mark each, a tick or a gap for the one not installed.
    assert text.count("[ Copy ]") == len(shown), "the illustration draws a step the public file does not list, or misses one"
    assert text.count("✓ ") == len(shown) - 1
    assert f"{len(shown) - 1} of {len(shown)} steps ready; 1 not installed" in text
    assert "Open the Dashboard beside the chat" not in text
    core_heading, authors_heading = text.index("Everyday tools"), text.index("Authors: tools for building plugins")
    assert core_heading < authors_heading
    for s in shown:
        at = text.index(s["title"])
        assert (core_heading < at < authors_heading) if s["group"] == "core" else (at > authors_heading), f"{s['title']!r} is under the wrong group heading"

def test_not_shown_is_drawn_as_a_plain_muted_heading_with_its_button_never_a_ruled_one():
    """The real pane draws `Not shown (N) [ Minimise ]` at the left edge in the muted colour, not as a ruled panel heading (the Config illustration did)."""
    scripts = "\n".join(p.read_text(encoding="utf-8") for p in (PLUGIN / "scripts").glob("*.py"))
    assert 'rule("Not shown' not in scripts
    svg = (PLUGIN / "docs" / "screenshots" / "not-shown.svg").read_text(encoding="utf-8")
    assert re.search(r'fill="#8a8fa8"[^>]*>Not shown \(4\) </text>', svg), "the Not shown heading should be drawn in the muted colour"

def _drawn_text(svg: str) -> list[tuple[str, str]]:
    """Every <text> in an illustration as (fill, text), in drawing order."""
    return [(fill, html.unescape(body)) for fill, body in re.findall(r'<text [^>]*fill="(#[0-9a-f]{6})"[^>]*>([^<]*)</text>', svg)]

def test_every_illustration_task_list_adds_up_and_each_blocker_names_the_row_before_it():
    """The numbers an illustration draws must agree. The chat drew `12 tasks (9 done, 1 in progress, 2 open)` over a list of 8 done, 2 in progress and
    2 open, and two blockers (#3, #4) that named no row drawn. Each screen's header must equal the rows under it, and the first row drawn is
    task DONE + 1, so an open row waits on the row above it."""
    for svg_path in sorted((PLUGIN / "docs" / "screenshots").glob("*.svg")):
        drawn = _drawn_text(svg_path.read_text(encoding="utf-8"))
        texts = [t for _, t in drawn]
        head = next((i for i, t in enumerate(texts) if re.fullmatch(r"\d+ tasks \(\d+ done, \d+ in progress, \d+ open\)", t)), None)
        assert head is not None, f"{svg_path.name}: no task header is drawn in the chat"
        total, done, busy, idle = map(int, re.findall(r"\d+", texts[head]))
        folded = next((i for i, t in enumerate(texts) if i > head and re.fullmatch(r"\s*… \+\d+ completed", t)), None)
        assert folded is not None, f"{svg_path.name}: no '+N completed' line is drawn under the task header"
        assert int(re.search(r"\d+", texts[folded]).group()) == done, f"{svg_path.name}: the header's done count and the '+N completed' line disagree"
        block = texts[head:folded]
        titles = [block[i + 1] for i, t in enumerate(block) if t in ("■ ", "□ ")]  # the text after each mark is that row's title
        assert block.count("■ ") == busy, f"{svg_path.name}: in-progress rows do not match the header"
        assert block.count("□ ") == idle, f"{svg_path.name}: open rows do not match the header"
        assert total == done + busy + idle, f"{svg_path.name}: the total is not done + in progress + open"
        for place, title in enumerate(titles, start=done + 1):
            blocked = re.search(r"› blocked by #(\d+)", title)
            if blocked:
                assert int(blocked.group(1)) == place - 1, f"{svg_path.name}: row #{place} says blocked by #{blocked.group(1)}, the row before it is #{place - 1}"

def test_the_drawn_task_list_is_the_one_the_generator_holds():
    """The generator's DONE and TASKS are the source of the chat's task list. A change there that is not redrawn (or an SVG edited by hand) must
    fail, or the drawings and the script drift apart until the next redraw silently changes all eight."""
    import importlib.util

    spec = importlib.util.spec_from_file_location("make_screenshots_under_test", PLUGIN / "scripts" / "make_screenshots.py")
    generator = importlib.util.module_from_spec(spec)
    spec.loader.exec_module(generator)
    for svg_path in sorted((PLUGIN / "docs" / "screenshots").glob("*.svg")):
        texts = [t for _, t in _drawn_text(svg_path.read_text(encoding="utf-8"))]
        assert generator.TASK_HEAD in texts, f"{svg_path.name}: the task header is not '{generator.TASK_HEAD}'; redraw the screens with scripts/make_screenshots.py"
        assert "… +%d completed" % generator.DONE in [t.strip() for t in texts], f"{svg_path.name}: the completed line does not say +{generator.DONE}; redraw the screens"
        for _, title in generator.TASKS:
            assert any(t.startswith(title) for t in texts), f"{svg_path.name}: the task '{title}' is not drawn; redraw the screens"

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
