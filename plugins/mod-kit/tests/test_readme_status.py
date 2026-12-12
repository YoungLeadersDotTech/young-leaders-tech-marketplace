"""The README's status line is the current state in a few sentences; the history of each release lives in CHANGELOG.md
(the marketplace-dashboard README has had the same rule since 0.43.3). /code-review of the 1.10.3 change found this one
growing by a clause per release, about 6 KB by then."""
from pathlib import Path

README = (Path(__file__).resolve().parents[1] / "README.md").read_text(encoding="utf-8")

def test_the_readme_status_line_is_short_and_the_history_lives_in_the_changelog():
    """One line under 800 characters, with the version the plugin is at and a pointer to the changelog."""
    status = next((l for l in README.splitlines() if l.startswith("**Status:")), "")
    assert status, "README has no line starting '**Status:'"
    assert len(status) < 800, "the README status line is release history; CHANGELOG.md holds that"
    assert "CHANGELOG.md" in status

def test_the_readme_status_line_names_the_current_version():
    """The status line's version is the plugin's VERSION, so it cannot be left behind by a release."""
    status = next(l for l in README.splitlines() if l.startswith("**Status:"))
    version = (Path(__file__).resolve().parents[1] / "VERSION").read_text(encoding="utf-8").strip()
    assert f"Status: {version}" in status
