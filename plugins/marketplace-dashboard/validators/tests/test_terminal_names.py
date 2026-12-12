"""The terminal table (hooks/terminals.ts) is the one place a terminal program is named (plan T-12-26h; the owner,
2026-12-07: "name Ghostty as a supported terminal in settings"). Every other hooks file asks it by id, so the
Dashboard's logic holds no knowledge of a particular terminal. Comments are left out: a word in a comment couples
nothing. The `terminal` setting in plugin.json names the same ids as the table."""
import json
import re
from pathlib import Path

from settings_table import settings

ROOT = Path(__file__).resolve().parents[2]
HOOKS = ROOT / "hooks"
TABLE = HOOKS / "terminals.ts"
# The programs the table names (its `name:` values, bar the bare word Terminal, which is also plain English), the
# terminals mod-kit's gate treats as hosts, and Terminal's own app and bundle spellings.
TABLE_NAMES = [n for n in re.findall(r"name: '([A-Za-z0-9]+)'", TABLE.read_text()) if n.lower() != "terminal"]
NAMES = re.compile(
    r"(?<![A-Za-z0-9_-])(?:%s|iterm2?|wezterm|alacritty|Terminal\.app|application \"Terminal\")(?![A-Za-z0-9_-])" % "|".join(re.escape(n) for n in TABLE_NAMES),
    re.I,
)

def code_of(path):
    """The file's text without // comments and /* */ blocks (string text is kept: a string is code)."""
    text = re.sub(r"/\*.*?\*/", "", path.read_text(), flags=re.S)
    return "\n".join(re.sub(r"(^|\s)//.*$", r"\1", line) for line in text.split("\n"))

def test_only_the_table_names_a_terminal():
    found = []
    for path in sorted(HOOKS.rglob("*.ts*")):
        if path == TABLE:
            continue
        for number, line in enumerate(code_of(path).split("\n"), 1):
            if NAMES.search(line):
                found.append(f"{path.name}:{number}: {line.strip()[:90]}")
    assert TABLE_NAMES, "the table names no terminal to look for"
    assert not found, "a terminal is named outside hooks/terminals.ts:\n" + "\n".join(found)

def test_the_table_exists_and_names_the_supported_terminals():
    text = TABLE.read_text()
    assert "export const TERMINALS" in text
    assert re.search(r"id: 'ghostty'", text) and re.search(r"id: 'terminal'", text)

def test_the_terminal_setting_offers_auto_and_every_table_id():
    config = settings()["terminal"]
    ids = re.findall(r"id: '([a-z0-9]+)'", TABLE.read_text())
    assert ids, "the table names no terminal"
    # The options are built from the table, so a terminal added there is offered with no second list to keep.
    assert config["options"] == "TERMINAL_OPTIONS"
    assert "['auto', ...TERMINALS.map(t => t.id)]" in (HOOKS / "settings.ts").read_text()
    assert config["default"] == "auto" and config["kind"] == "choice"
