"""The gate (plan T-12-26h): hidden coupling, a read of another plugin's data path."""
import json

from mod_validator_support import GATE_ON, PREFIX, hits, ids, make_mod, run

SIBLINGS = ("flow-tools", "hive-nest", "search", "mod-kit", "random-skills")

def mod(tmp_path, files, **kw):
    """A mod with sibling plugins and a marketplace around it."""
    return make_mod(tmp_path, files, siblings=SIBLINGS, marketplace="acme-work", **kw)

def test_data_files_are_scanned_and_tests_are_not(tmp_path):
    """Data files are scanned and tests are not."""
    files = {
        "data/steps.json": json.dumps({"plugin": "hive-nest"}),
        "tests/a.test.ts": "const x = 'flow-tools'\n",
        "README.md": "flow-tools\n",
    }
    found = hits(run(mod(tmp_path, files), GATE_ON), "MOD-GATE-001")
    assert [f["file"] for f in found] == ["data/steps.json"]

def test_a_read_of_a_coupled_path_is_its_own_finding(tmp_path):
    """A read of a coupled path is its own finding."""
    files = {"hooks/a.ts": "const p = join(root, 'task-lists', slug)\nconst q = home + '/task-board/x.json'\n"}
    result = run(mod(tmp_path, files), GATE_ON)
    found = hits(result, "MOD-GATE-002")
    assert len(found) == 2
    assert {f["line"] for f in found} == {1, 2}

def test_the_coupling_rule_covers_hive_nest_and_flow_tools_paths(tmp_path):
    """The coupling rule covers hive-nest and flow-tools paths."""
    files = {"hooks/a.ts": "const a = '/hive-nest/state.json'\nconst b = 'plugins/flow-tools/scripts/x.py'\n"}
    assert len(hits(run(mod(tmp_path, files), GATE_ON), "MOD-GATE-002")) == 2

def test_a_work_prefixed_coupled_path_counts_as_coupling(tmp_path):
    """A prefixed copy's paths (prefix + `flow-tools/`, `/` + prefix + `hive-nest`) are the same coupling, not a plugin name (#692)."""
    files = {"hooks/a.ts": f"const a = '/{PREFIX}hive-nest/state.json'\nconst b = 'cache/m/{PREFIX}flow-tools/2.30.1/scripts/x.py'\n"}
    result = run(mod(tmp_path, files), GATE_ON)
    assert len(hits(result, "MOD-GATE-002")) == 2
    assert hits(result, "MOD-GATE-001") == []

def test_a_longer_name_ending_in_a_coupled_token_is_not_coupling(tmp_path):
    """Only the configured prefix may stand before the token: `my-flow-tools/` is another name, not the coupled path."""
    files = {"hooks/a.ts": "const b = 'plugins/my-flow-tools/scripts/x.py'\n"}
    assert hits(run(mod(tmp_path, files), GATE_ON), "MOD-GATE-002") == []

def test_a_mention_found_as_a_coupled_path_is_not_also_a_name_finding(tmp_path):
    """A mention found as a coupled path is not also a name finding."""
    files = {"hooks/a.ts": "const a = '/hive-nest/state.json'\n"}
    result = run(mod(tmp_path, files), GATE_ON)
    assert hits(result, "MOD-GATE-001") == []
    assert len(hits(result, "MOD-GATE-002")) == 1

def test_the_coupling_rule_is_off_where_the_gate_is_off(tmp_path):
    """The coupling rule is off where the gate is off."""
    files = {"hooks/a.ts": "const p = join(root, 'task-lists')\n"}
    assert hits(run(mod(tmp_path, files)), "MOD-GATE-002") == []

def test_the_coupled_paths_come_from_config(tmp_path):
    """The coupled paths come from config."""
    files = {"hooks/a.ts": "const p = join(root, 'elsewhere')\n"}
    config = {"gate": {"applies_to": ["demo"], "coupling_paths": ["elsewhere"]}}
    assert len(hits(run(mod(tmp_path, files), config), "MOD-GATE-002")) == 1
