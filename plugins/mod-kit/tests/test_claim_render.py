"""The claim-against-render check: a changelog sentence that says a label was removed must not find it in the
render, and one that says a label now shows must find it (the 0.32.0 pins mistake: notes said the Pin buttons
were removed while the pane still drew them)."""
import subprocess
import sys
from pathlib import Path

KIT = Path(__file__).resolve().parent.parent
sys.path.insert(0, str(KIT / "validators"))

import claim_render  # noqa: E402

CHANGELOG = """# Changelog

## [2.0.0] - 2026-12-09

### Changed
- Removed the "Pin" button from every row. The header now shows `Plan (pinned)` above the list.
- Notes say the `Sort` label was removed and the `Unpin` button now reads "Forget".

## [1.0.0] - 2026-11-01

- Added the "Legacy" button.
"""

def test_claims_are_found_with_their_direction():
    """Claims are found with their direction."""
    claims = claim_render.claims_in(claim_render.section(CHANGELOG, None))
    found = sorted((c.kind, c.label) for c in claims)
    assert found == [
        ("removed", "Pin"),
        ("removed", "Sort"),
        ("shown", "Forget"),
        ("shown", "Plan (pinned)"),
    ]

def test_only_the_asked_version_is_read():
    """Only the asked version is read."""
    claims = claim_render.claims_in(claim_render.section(CHANGELOG, "1.0.0"))
    assert [(c.kind, c.label) for c in claims] == [("shown", "Legacy")]

def test_a_removed_label_that_still_draws_fails():
    """A removed label that still draws fails."""
    render = "Plan (pinned)\n[ Pin ] row one\nForget\n"
    problems = claim_render.check(CHANGELOG, render)
    messages = " | ".join(p.message for p in problems)
    assert "Pin" in messages and "still drawn" in messages
    assert "Sort" not in messages

def test_a_shown_label_that_is_missing_fails():
    """A shown label that is missing fails."""
    render = "header\nrow one\n"
    problems = claim_render.check(CHANGELOG, render)
    missing = sorted(p.label for p in problems if p.kind == "shown")
    assert missing == ["Forget", "Plan (pinned)"]

def test_a_true_changelog_passes():
    """A true changelog passes."""
    render = "Plan (pinned)\nrow one\n[ Forget ]\n"
    assert claim_render.check(CHANGELOG, render) == []

def test_a_sentence_with_no_screen_word_is_not_a_claim():
    """A sentence with no screen word is not a claim."""
    text = "## [1.0.0] - 2026-12-09\n- Removed `register.tsx` from the build and added `helper.ts` to it.\n"
    assert claim_render.claims_in(claim_render.section(text, None)) == []

def test_each_label_takes_the_nearest_verb_before_it():
    """Each label takes the nearest verb before it."""
    text = '## [1.0.0] - 2026-12-09\n- Removed the "Old" button and added a "New" button.\n'
    claims = claim_render.claims_in(claim_render.section(text, None))
    assert [(c.kind, c.label) for c in claims] == [("removed", "Old"), ("shown", "New")]

def test_the_cli_exits_one_on_a_failed_claim_and_zero_on_a_clean_one(tmp_path):
    """The cli exits one on a failed claim and zero on a clean one."""
    log = tmp_path / "CHANGELOG.md"
    log.write_text(CHANGELOG)
    shot = tmp_path / "render.txt"
    script = KIT / "validators" / "claim_render.py"
    shot.write_text("Plan (pinned)\n[ Pin ]\nForget\n")
    bad = subprocess.run([sys.executable, str(script), str(log), str(shot)], capture_output=True, text=True)
    assert bad.returncode == 1 and "Pin" in bad.stdout
    shot.write_text("Plan (pinned)\nForget\n")
    good = subprocess.run([sys.executable, str(script), str(log), str(shot)], capture_output=True, text=True)
    assert good.returncode == 0

def test_the_cli_says_when_it_found_nothing_to_check(tmp_path):
    """The cli says when it found nothing to check."""
    log = tmp_path / "CHANGELOG.md"
    log.write_text("## [1.0.0] - 2026-12-09\n- Fixed a typo.\n")
    shot = tmp_path / "render.txt"
    shot.write_text("x\n")
    script = KIT / "validators" / "claim_render.py"
    out = subprocess.run([sys.executable, str(script), str(log), str(shot)], capture_output=True, text=True)
    assert out.returncode == 0 and "no checkable claims" in out.stdout

def test_the_cli_exits_two_without_the_files(tmp_path):
    """The cli exits two without the files."""
    script = KIT / "validators" / "claim_render.py"
    out = subprocess.run([sys.executable, str(script), str(tmp_path / "no.md"), str(tmp_path / "no.txt")],
                         capture_output=True, text=True)
    assert out.returncode == 2

def test_a_verb_governs_its_clause_not_the_rest_of_the_sentence():
    """A later clause after a semicolon or a but does not inherit the earlier verb."""
    log = 'Removed the "Pin" button; the "Sort" button stays.\n'
    found = [(c.kind, c.label) for c in claim_render.claims_in([(1, log)])]
    assert found == [("removed", "Pin")]
    log = 'The "Pin" button was removed but the "Sort" button now shows "Up".\n'
    found = sorted((c.kind, c.label) for c in claim_render.claims_in([(1, log)]))
    assert found == [("removed", "Pin"), ("shown", "Up")]

def test_the_newest_entry_skips_an_unreleased_heading():
    """With no version asked, an Unreleased heading is not the newest entry."""
    log = '## [Unreleased]\n\n## [1.0.0] - 2026-12-09\n- Removed the "Pin" button.\n'
    body = claim_render.section(log, None)
    assert [c.label for c in claim_render.claims_in(body)] == ["Pin"]
    assert claim_render.section(log, "Unreleased") == [(2, "")]
