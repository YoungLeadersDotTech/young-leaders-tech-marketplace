"""The gate's host files (plan T-12-26h, mod-kit 1.10.0): a mod may name the programs it supports in the files
`host_files` lists, and nowhere else."""
from mod_validator_support import hits, make_mod, run

SIBLINGS = ("flow-tools", "hive-nest", "search", "mod-kit", "random-skills")

def mod(tmp_path, files, **kw):
    """A mod with sibling plugins and a marketplace around it."""
    return make_mod(tmp_path, files, siblings=SIBLINGS, marketplace="acme-work", **kw)

def test_a_host_file_may_name_the_programs_the_mod_supports(tmp_path):
    """A host file may name the programs the mod supports (a table of supported terminals), and only that file."""
    files = {"hooks/terminals.ts": "export const NAME = 'Ghostty'\n", "hooks/a.ts": "const app = 'Ghostty'\n"}
    config = {"gate": {"applies_to": ["demo"], "host_names": ["ghostty"], "host_files": {"demo": ["hooks/terminals.ts"]}}}
    found = hits(run(mod(tmp_path, files), config), "MOD-GATE-001")
    assert [f["file"] for f in found] == ["hooks/a.ts"]

def test_a_host_file_does_not_excuse_a_plugin_name(tmp_path):
    """A host file excuses host names only: another plugin's name in it is still a finding."""
    files = {"hooks/terminals.ts": "const a = 'Ghostty'\nconst b = 'flow-tools:continue-plan'\n"}
    config = {"gate": {"applies_to": ["demo"], "host_names": ["ghostty"], "host_files": {"demo": ["hooks/terminals.ts"]}}}
    found = hits(run(mod(tmp_path, files), config), "MOD-GATE-001")
    assert len(found) == 1 and "flow-tools" in found[0]["message"] and found[0]["line"] == 2

def test_a_host_file_is_matched_by_its_exact_path(tmp_path):
    """A host file is matched by its exact path inside the mod, never by its name alone."""
    files = {"hooks/sub/terminals.ts": "const a = 'Ghostty'\n", "hooks/terminals.tsx": "const a = 'Ghostty'\n"}
    config = {"gate": {"applies_to": ["demo"], "host_names": ["ghostty"], "host_files": {"demo": ["hooks/terminals.ts"]}}}
    assert len(hits(run(mod(tmp_path, files), config), "MOD-GATE-001")) == 2

def test_the_shipped_config_lets_the_dashboard_name_its_terminals_in_one_table(tmp_path):
    """The shipped config lets the dashboard name its terminals in hooks/terminals.ts and nowhere else (the owner, 2026-12-07)."""
    files = {"hooks/terminals.ts": "export const NAME = 'Ghostty'\n", "hooks/open-session.ts": "const app = 'Ghostty'\n"}
    m = make_mod(tmp_path, files, name="marketplace-dashboard", siblings=SIBLINGS)
    assert [f["file"] for f in hits(run(m), "MOD-GATE-001")] == ["hooks/open-session.ts"]

def test_a_host_file_listed_for_another_mod_excuses_nothing_here(tmp_path):
    """host_files is keyed by mod name: a file listed for another mod does not excuse this one's file of the same name."""
    files = {"hooks/terminals.ts": "const a = 'Ghostty'\n"}
    config = {"gate": {"applies_to": ["demo"], "host_names": ["ghostty"], "host_files": {"other-mod": ["hooks/terminals.ts"]}}}
    assert len(hits(run(mod(tmp_path, files), config), "MOD-GATE-001")) == 1

def test_a_host_name_finding_says_where_the_mod_may_name_it(tmp_path):
    """A host-name finding points to `host_files` (a builder with a finding had no way to learn the mechanism from the
    message); a plugin-name finding does not, since a host file never excuses a plugin name."""
    files = {"hooks/a.ts": "const app = 'Ghostty'\nconst p = 'flow-tools:continue-plan'\n"}
    config = {"gate": {"applies_to": ["demo"], "host_names": ["ghostty"]}}
    by_line = {f["line"]: f["message"] for f in hits(run(mod(tmp_path, files), config), "MOD-GATE-001")}
    assert "host_files[demo]" in by_line[1], "the hint names the mod's own key: a flat list excuses nothing"
    assert "host_files" not in by_line[2]

def test_a_host_file_list_that_is_not_keyed_by_mod_excuses_nothing(tmp_path):
    """A bare list (the 1.10.0 draft) or any other shape excuses nothing: the exemption is only ever as wide as it says."""
    files = {"hooks/terminals.ts": "const a = 'Ghostty'\n"}
    for shape in (["hooks/terminals.ts"], "hooks/terminals.ts", {"demo": "hooks/terminals.ts"}, {"demo": [3]}):
        config = {"gate": {"applies_to": ["demo"], "host_names": ["ghostty"], "host_files": shape}}
        assert len(hits(run(mod(tmp_path / str(id(shape)), files), config), "MOD-GATE-001")) == 1
