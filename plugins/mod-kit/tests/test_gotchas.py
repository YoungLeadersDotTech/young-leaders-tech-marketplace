"""The mod gotchas list keeps its shape and carries the rules sessions found.

KTLO B-151 (T-B151-03) and B-155 (T-B155-02): rules that were only in a plan
or an AGENTS.md now live in `skills/mod-builder/references/gotchas.md`, the one
list `mod-builder` reads.
"""

import re
from pathlib import Path

GOTCHAS = Path(__file__).resolve().parent.parent / "skills" / "mod-builder" / "references" / "gotchas.md"

def entries() -> list[str]:
    return [line for line in GOTCHAS.read_text(encoding="utf-8").splitlines() if line.startswith("- ")]

def find(*needles: str) -> list[str]:
    return [e for e in entries() if all(n in e for n in needles)]

def test_every_entry_names_the_claude_code_version_it_was_seen_on():
    untagged = [e[:70] for e in entries() if not re.search(r"\[CC \d+\.\d+\.\d+\]\s*$", e)]
    assert untagged == []

def test_no_em_dashes():
    assert chr(0x2014) not in GOTCHAS.read_text(encoding="utf-8")

def test_fs_stat_and_list_say_dir_not_directory():
    hits = find("fs.stat", "fs.list", "'dir'", "'directory'")
    assert len(hits) == 1, hits

def test_clock_rule_covers_work_the_hook_did_not_await():
    hits = find("$.process.run", "Date.now()")
    assert len(hits) == 1, hits
    assert "did not await" in hits[0] or "not awaited" in hits[0]

def test_clock_failure_is_marked_as_seen_in_plugin_test_only():
    hits = find("$.clock.now()", "fails when called from work a hook started")
    assert len(hits) == 1, hits
    assert "plugin test" in hits[0]
    assert "not seen live" in hits[0].lower()

def test_a_test_stub_may_answer_the_clock_only_while_a_hook_is_awaited():
    hits = find("no implementation for clock.now")
    assert len(hits) == 1, hits
    assert "while an awaited hook is running" in hits[0]

def test_env_get_takes_a_literal_name_at_the_call_site():
    hits = find("$.env.get", "literal", "variable name")
    assert len(hits) == 1, hits
