"""MOD-BUILD-001: a mod ships no compiled twin of its TypeScript (a .js file beside the .ts or .tsx it was built from)."""
from pathlib import Path

from mod_validator_support import hits, make_mod, run

def test_a_js_file_beside_the_ts_it_was_built_from_is_found(tmp_path):
    """MOD-BUILD-001: hooks/copy.js beside hooks/copy.ts and tests/a.test.js beside tests/a.test.tsx are compiled twins."""
    files = {"hooks/copy.ts": "export const a = 1\n", "hooks/copy.js": "export const a = 1;\n", "tests/a.test.tsx": "export {}\n", "tests/a.test.js": "export {};\n"}
    found = hits(run(make_mod(tmp_path, files)), "MOD-BUILD-001")
    assert sorted(f["file"] for f in found) == ["hooks/copy.js", "tests/a.test.js"]
    assert "copy.ts" in found[0]["message"] and "noEmit" in found[0]["message"]

def test_a_js_file_with_no_ts_twin_is_a_plain_script_and_passes(tmp_path):
    """MOD-BUILD-001: a hand-written .js with no .ts of the same name is the mod's own code, not a compiled copy."""
    files = {"scripts/open.js": "module.exports = 1\n", "hooks/a.ts": "export const a = 1\n"}
    assert hits(run(make_mod(tmp_path, files)), "MOD-BUILD-001") == []

def test_a_twin_inside_node_modules_is_not_read(tmp_path):
    """MOD-BUILD-001: a vendored folder is never the mod's own build output."""
    files = {"node_modules/x/a.ts": "export {}\n", "node_modules/x/a.js": "export {};\n"}
    assert hits(run(make_mod(tmp_path, files)), "MOD-BUILD-001") == []

def test_the_real_mods_ship_no_compiled_twin():
    """MOD-BUILD-001 on the real mod-kit and Dashboard."""
    plugins = Path(__file__).resolve().parents[3]
    for name in ("mod-kit", "marketplace-dashboard"):
        assert hits(run(plugins / name), "MOD-BUILD-001") == [], name

def test_the_type_check_configs_never_write_files():
    """MOD-BUILD-001's cause: a tsconfig without noEmit makes `tsc -p` write the twins beside the sources."""
    import json

    plugins = Path(__file__).resolve().parents[3]
    for name in ("mod-kit", "marketplace-dashboard"):
        for config in sorted((plugins / name).glob("tsconfig*.json")):
            assert json.loads(config.read_text(encoding="utf-8")).get("compilerOptions", {}).get("noEmit") is True, config
