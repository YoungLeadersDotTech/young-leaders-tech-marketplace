"""Settings rules: every userConfig key is read (MOD-CONFIG-001) and every setting a hook reads is declared (MOD-CONFIG-002)."""
import json

from mod_validator_support import hits, make_mod, run

DECLARED = {"userConfig": {"theme": {"type": "string"}, "sort": {"type": "string"}}}

def mod(tmp_path, files, config=DECLARED):
    """A mod called demo that declares the given userConfig."""
    return make_mod(tmp_path, files, manifest=config)

def test_a_declared_setting_no_hook_reads_is_found(tmp_path):
    """A declared setting no hook reads is found."""
    src = "export const register = (on, options) => {\n  const c = options.theme\n}\n"
    found = hits(run(mod(tmp_path, {"hooks/register.ts": src})), "MOD-CONFIG-001")
    assert len(found) == 1 and "sort" in found[0]["message"] and found[0]["file"] == ".claude-plugin/plugin.json"

def test_a_setting_read_by_options_a_config_row_or_a_destructure_is_read(tmp_path):
    """A setting read by options, a config row or a destructure is read."""
    src = (
        "export const register = (on, options) => {\n  const c = options.theme\n}\n"
        "const row = rows.find(r => r.key === 'demo.sort')\n"
    )
    assert hits(run(mod(tmp_path / "a", {"hooks/register.ts": src})), "MOD-CONFIG-001") == []
    other = "const { theme, sort } = options\n"
    assert hits(run(mod(tmp_path / "b", {"hooks/register.ts": other})), "MOD-CONFIG-001") == []

def test_a_setting_named_only_in_a_comment_is_dead(tmp_path):
    """A setting named only in a comment is dead."""
    src = "// sort is read elsewhere\nconst c = options.theme\n"
    assert len(hits(run(mod(tmp_path, {"hooks/register.ts": src})), "MOD-CONFIG-001")) == 1

def test_a_mod_with_no_settings_has_nothing_dead(tmp_path):
    """A mod with no settings has nothing dead."""
    assert hits(run(mod(tmp_path, {"hooks/register.ts": "export const a = 1\n"}, config={})), "MOD-CONFIG-001") == []

def test_a_setting_read_but_not_declared_is_found(tmp_path):
    """A setting read but not declared is found."""
    src = (
        "export const register = (on, options) => {\n"
        "  const c = options.theme\n"
        "  const d = options.volume\n"
        "  const e = options?.size\n"
        "}\n"
        "const row = rows.find(r => r.key === 'demo.sort')\n"
        "const bad = rows.find(r => r.key === 'demo.speed')\n"
        "await $.config.set({ key: 'demo.mode', value: 'x' })\n"
    )
    found = hits(run(mod(tmp_path, {"hooks/register.ts": src})), "MOD-CONFIG-002")
    assert sorted(f["line"] for f in found) == [3, 4, 7, 8]

def test_options_in_a_file_that_is_not_a_register_callback_is_not_a_setting(tmp_path):
    """A local called options in a file that is not a register callback is not a setting."""
    src = "const options = []\nconst n = options.length\nconst r = row.options.theme\n"
    assert hits(run(mod(tmp_path, {"hooks/decision.ts": src})), "MOD-CONFIG-002") == []

def test_a_config_row_of_another_plugin_is_not_this_rules_business(tmp_path):
    """A config row of another plugin is not this rules business."""
    src = "const r = rows.find(r => r.key === 'other.sort')\n"
    assert hits(run(mod(tmp_path, {"hooks/register.ts": src})), "MOD-CONFIG-002") == []

def test_a_common_word_in_the_hooks_does_not_count_as_a_read(tmp_path):
    """A declared key that only appears as another object's member (items.sort(...)) is still dead."""
    src = "export const register = (on, options) => {\n  const c = options.theme\n  const s = items.sort((a, b) => a - b)\n}\n"
    found = hits(run(mod(tmp_path, {"hooks/register.ts": src})), "MOD-CONFIG-001")
    assert len(found) == 1 and "sort" in found[0]["message"]

def test_a_destructured_register_parameter_reads_its_keys(tmp_path):
    """register(on, { theme, sort }) reads theme and sort."""
    src = "export const register = (on, { theme, sort }) => {\n  return [theme, sort]\n}\n"
    assert hits(run(mod(tmp_path, {"hooks/register.ts": src})), "MOD-CONFIG-001") == []

