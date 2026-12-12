"""MOD-SKILL-001: a skill opens, focuses or reads only a panel or plugin that is the mod's own or a declared dependency."""
import json
from pathlib import Path

from mod_validator_support import hits, make_mod, run

def mod(tmp_path, files, **kw):
    """A mod called demo, beside a flow-tools plugin, in a marketplace called acme-work."""
    return make_mod(tmp_path, files, siblings=("skills-toolkit", "flow-tools"), marketplace="acme-work", **kw)

def plan_sibling(tmp_path, pid="plan"):
    """Give the flow-tools sibling a panel with the id (plan unless told otherwise)."""
    panel = Path(tmp_path) / "plugins" / "flow-tools" / "panel.json"
    panel.write_text(json.dumps({"id": pid, "title": "Plan"}))

SKILL = "---\nname: plan-pane\ndescription: Opens the pane on the plan panel.\n---\n# Plan pane\nBody.\n"

def test_a_skill_that_opens_a_panel_of_a_plugin_that_is_not_a_dependency_is_found(tmp_path):
    """A skill that opens a panel of a plugin that is not a dependency is found."""
    m = mod(tmp_path, {"skills/plan-pane/SKILL.md": SKILL}, manifest={"dependencies": ["mod-kit"]})
    plan_sibling(tmp_path)
    found = hits(run(m), "MOD-SKILL-001")
    assert len(found) == 1 and found[0]["line"] == 3 and "flow-tools" in found[0]["message"]

def test_a_declared_dependency_or_the_mods_own_panel_is_fine(tmp_path):
    """A declared dependency or the mods own panel is fine."""
    dep = mod(tmp_path / "a", {"skills/plan-pane/SKILL.md": SKILL}, manifest={"dependencies": ["flow-tools"]})
    plan_sibling(tmp_path / "a")
    assert hits(run(dep), "MOD-SKILL-001") == []
    own = mod(tmp_path / "b", {"skills/plan-pane/SKILL.md": SKILL.replace("plan panel", "sub panel"), "panel.json": json.dumps({"id": "sub"})})
    plan_sibling(tmp_path / "b", "sub")
    assert hits(run(own), "MOD-SKILL-001") == []

def test_a_hosts_built_in_under_a_yielded_id_is_not_its_own_but_a_guests_panel_is(tmp_path):
    """A hosts built in under a yielded id is not its own but a guests panel is."""
    m = mod(tmp_path, {"skills/plan-pane/SKILL.md": SKILL, "panel.json": json.dumps({"id": "plan"})})
    plan_sibling(tmp_path)
    assert hits(run(m), "MOD-SKILL-001") == []
    assert len(hits(run(m, {"guest": {"host_mods": ["demo"], "yielded_builtin_ids": ["plan"]}}), "MOD-SKILL-001")) == 1

def test_a_skill_that_runs_another_plugins_script_is_not_opening_a_panel(tmp_path):
    """A skill that runs another plugins script is not opening a panel."""
    m = mod(tmp_path, {"skills/x/SKILL.md": "---\nname: x\n---\nIt finds the flow-tools plugin and runs its script.\n"})
    assert hits(run(m), "MOD-SKILL-001") == []

def test_a_sentence_without_an_opening_verb_and_an_unknown_panel_are_not_findings(tmp_path):
    """A sentence without an opening verb and an unknown panel are not findings."""
    text = "---\nname: x\ndescription: Notes about the plan panel.\n---\nIt opens the Dashboard pane and the config panel.\n"
    m = mod(tmp_path, {"skills/x/SKILL.md": text})
    plan_sibling(tmp_path)
    assert hits(run(m), "MOD-SKILL-001") == []

def test_a_sibling_plugin_named_as_the_thing_opened_is_found(tmp_path):
    """A sibling plugin named as the thing opened is found."""
    m = mod(tmp_path, {"skills/x/SKILL.md": "---\nname: x\n---\nThis skill reads the flow-tools plugin and opens it.\n"})
    assert len(hits(run(m), "MOD-SKILL-001")) == 1

def test_each_plugin_is_reported_once_per_skill(tmp_path):
    """Each plugin is reported once per skill."""
    text = SKILL + "It opens the plan panel again.\nIt shows the plan panel twice.\n"
    m = mod(tmp_path, {"skills/plan-pane/SKILL.md": text})
    plan_sibling(tmp_path)
    assert len(hits(run(m), "MOD-SKILL-001")) == 1
