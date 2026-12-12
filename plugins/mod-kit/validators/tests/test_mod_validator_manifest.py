"""Rules about plugin.json and the state contract, and a clean mod."""
import json

from mod_validator_support import hits, ids, make_mod, run

def mod(tmp_path, files, **kw):
    """A throwaway mod folder holding the given files."""
    return make_mod(tmp_path, files, **kw)

def test_a_types_key_in_plugin_json_is_found(tmp_path):
    """A types key in plugin json is found."""
    m = mod(tmp_path, {}, manifest={"types": "./types/index.d.ts"})
    assert len(hits(run(m), "MOD-MANIFEST-001")) == 1

def test_a_skills_entry_that_points_at_the_default_folder_is_found(tmp_path):
    """A skills entry that points at the default folder is found."""
    for value in ("./skills", "./skills/", "skills"):
        m = mod(tmp_path / value.replace("/", "_").replace(".", "d"), {}, manifest={"skills": [value]})
        assert len(hits(run(m), "MOD-MANIFEST-002")) == 1, value
    other = mod(tmp_path / "other", {}, manifest={"skills": ["./extra-skills/one"]})
    assert hits(run(other), "MOD-MANIFEST-002") == []

def test_a_state_contract_must_start_with_export_type_and_not_end_with_export_braces(tmp_path):
    """A state contract must start with export type and not end with export braces."""
    bad_end = "export type S = { a: number }\nexport {}\n"
    bad_start = "interface S { a: number }\nexport type T = S\n"
    good = "// the contract\nexport type S = { a: number }\n"
    assert len(hits(run(mod(tmp_path / "a", {"types/index.d.ts": bad_end})), "MOD-TYPES-001")) == 1
    assert len(hits(run(mod(tmp_path / "b", {"types/index.d.ts": bad_start})), "MOD-TYPES-001")) == 1
    assert hits(run(mod(tmp_path / "c", {"types/index.d.ts": good})), "MOD-TYPES-001") == []

def test_a_state_contract_that_imports_is_found(tmp_path):
    """A state contract that imports is found."""
    src = "import { X } from './x'\nexport type S = { a: X }\n"
    assert len(hits(run(mod(tmp_path, {"types/index.d.ts": src})), "MOD-TYPES-001")) == 1

def test_a_clean_mod_has_no_findings_and_passes(tmp_path):
    """A clean mod has no findings and passes."""
    files = {
        "hooks/register.ts": "on('session.start', async ($, e, next) => {\n  await update($, loads, n => (n ?? 0) + 1)\n  return next(e)\n})\n",
        "types/index.d.ts": "export type S = { a: number }\n",
    }
    result = run(mod(tmp_path, files))
    assert result["findings"] == [] and result["status"] == "pass"
    assert json.dumps(result)
