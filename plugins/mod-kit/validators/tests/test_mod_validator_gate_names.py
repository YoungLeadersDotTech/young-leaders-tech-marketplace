"""The gate (plan T-12-26h): no other plugin's, marketplace's or host's name in a mod's hooks and data."""
import json
from pathlib import Path

from mod_validator_support import GATE_ON, PREFIX, hits, ids, make_mod, run

SIBLINGS = ("flow-tools", "hive-nest", "search", "mod-kit", "random-skills")

def mod(tmp_path, files, **kw):
    """A mod with sibling plugins and a marketplace around it."""
    return make_mod(tmp_path, files, siblings=SIBLINGS, marketplace="acme-work", **kw)

def test_the_gate_applies_only_where_the_config_says(tmp_path):
    """The gate applies only where the config says."""
    m = mod(tmp_path, {"hooks/register.tsx": "const s = 'flow-tools:continue-plan'\n"})
    assert hits(run(m), "MOD-GATE-001") == []
    assert len(hits(run(m, GATE_ON), "MOD-GATE-001")) == 1

def test_the_shipped_config_turns_the_gate_on_for_the_dashboard_by_name_alone(tmp_path):
    """The shipped config turns the gate on for the dashboard by name alone."""
    m = make_mod(tmp_path, {"hooks/register.tsx": "const s = 'flow-tools:x'\n"}, name="marketplace-dashboard", siblings=SIBLINGS)
    assert len(hits(run(m), "MOD-GATE-001")) == 1

def test_the_gate_reads_the_prefixed_copy_of_a_configured_mod(tmp_path):
    """The gate reads the prefixed copy of a configured mod."""
    m = make_mod(tmp_path, {"hooks/register.tsx": "const s = 'flow-tools:x'\n"}, name=f"{PREFIX}marketplace-dashboard", siblings=SIBLINGS)
    assert len(hits(run(m), "MOD-GATE-001")) == 1

def test_no_plugin_name_is_written_in_the_rules_code(tmp_path):
    """No plugin name is written in the rules code."""
    here = Path(__file__).resolve().parent.parent
    data = json.loads((here / "data" / "gate.json").read_text(encoding="utf-8"))
    names = ["marketplace-dashboard"] + ["-".join(t) if isinstance(t, list) else t for t in data["coupling_paths"]]
    for path in list((here / "checks").glob("*.py")) + [here / "mod_validator.py"]:
        text = path.read_text(encoding="utf-8")
        for name in names:
            assert name not in text, f"{path.name} names {name}"

def test_a_sibling_plugin_name_with_the_copy_prefix_is_found(tmp_path):
    """A sibling plugin name with a name prefix is found."""
    m = mod(tmp_path, {"hooks/a.ts": f"export const X = '{PREFIX}flow-tools'\n"})
    assert len(hits(run(m, GATE_ON), "MOD-GATE-001")) == 1

def test_a_marketplace_name_is_found(tmp_path):
    """A marketplace name is found."""
    m = mod(tmp_path, {"hooks/a.ts": "export const X = 'acme-work'\n"})
    found = hits(run(m, GATE_ON), "MOD-GATE-001")
    assert len(found) == 1 and "acme-work" in found[0]["message"]
    assert found[0]["file"] == "hooks/a.ts" and found[0]["line"] == 1

def test_a_host_name_from_the_data_file_is_found(tmp_path):
    """A host name from the data file is found."""
    m = mod(tmp_path, {"hooks/a.ts": "const app = 'Ghostty'\n"})
    assert len(hits(run(m, GATE_ON), "MOD-GATE-001")) == 1

def test_the_own_name_and_the_allowlist_are_not_findings(tmp_path):
    """The own name and the allowlist are not findings."""
    files = {"hooks/a.ts": f"const a = 'mod-kit'\nconst b = 'demo'\nconst c = '{PREFIX}demo'\nconst d = 'tmux'\n"}
    assert hits(run(mod(tmp_path, files), GATE_ON), "MOD-GATE-001") == []

def test_an_allowed_phrase_hides_a_name_inside_it(tmp_path):
    """An allowed phrase hides a name inside it."""
    files = {"hooks/a.ts": "const p = 'where/flow-tools/is'\n"}
    config = {"gate": {"applies_to": ["demo"], "allow_phrases": ["where/flow-tools/is"]}}
    assert hits(run(mod(tmp_path, files), config), "MOD-GATE-001") == []

def test_an_allowed_name_is_not_a_finding(tmp_path):
    """An allowed name is not a finding."""
    files = {"hooks/a.ts": "const p = 'hive-nest:status'\n"}
    config = {"gate": {"applies_to": ["demo"], "allow_names": ["hive-nest"]}}
    assert hits(run(mod(tmp_path, files), config), "MOD-GATE-001") == []

def test_a_name_in_a_comment_is_not_a_finding(tmp_path):
    """A name in a comment is not a finding."""
    files = {"hooks/a.ts": "// flow-tools writes this\n/* hive-nest too */\nconst a = 1\n"}
    assert ids(run(mod(tmp_path, files), GATE_ON)) == []

def test_a_one_word_plugin_name_needs_a_plugin_looking_context(tmp_path):
    """A one word plugin name needs a plugin looking context."""
    prose = {"hooks/a.ts": "const s = 'search the plan for a word'\nconst t = 'search'\n"}
    assert hits(run(mod(tmp_path, prose), GATE_ON), "MOD-GATE-001") == []
    skill = {"hooks/a.ts": "const s = 'search:search-work'\n"}
    assert len(hits(run(mod(tmp_path / "b", skill), GATE_ON), "MOD-GATE-001")) == 1
    install = {"hooks/a.ts": "const s = 'search@acme-work'\n"}
    assert len(hits(run(mod(tmp_path / "c", install), GATE_ON), "MOD-GATE-001")) >= 1

def test_a_longer_name_that_only_contains_a_plugin_name_is_not_found(tmp_path):
    """A longer name that only contains a plugin name is not found."""
    files = {"hooks/a.ts": "const a = 'flow-toolser'\nconst b = 'myflow-tools'\nconst c = 'flow-tools-x'\n"}
    assert hits(run(mod(tmp_path, files), GATE_ON), "MOD-GATE-001") == []

def test_a_skipped_gate_says_why(tmp_path):
    """A skipped gate says why."""
    result = run(mod(tmp_path, {"hooks/a.ts": "const a = 1\n"}))
    skipped = {s["rule"]: s["reason"] for s in result["skipped"]}
    assert "MOD-GATE-001" in skipped and "applies_to" in skipped["MOD-GATE-001"]

