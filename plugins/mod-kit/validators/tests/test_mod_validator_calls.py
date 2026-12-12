"""Rules about how a mod spells its calls: env and state names, folder kinds, fs deletes, nouns and prompts."""
from mod_validator_support import hits, ids, make_mod, run

def mod(tmp_path, files, **kw):
    """A throwaway mod folder holding the given files."""
    return make_mod(tmp_path, files, **kw)

def test_env_get_with_a_variable_name_is_found(tmp_path):
    """Env get with a variable name is found."""
    m = mod(tmp_path, {"hooks/register.tsx": "async function get($, name) {\n  return $.env.get(name)\n}\n"})
    found = hits(run(m), "MOD-ENV-001")
    assert len(found) == 1 and found[0]["line"] == 2 and found[0]["file"] == "hooks/register.tsx"

def test_env_get_with_a_literal_name_is_fine(tmp_path):
    """Env get with a literal name is fine."""
    src = "const a = await orEmpty($.env.get('HOME'))\nconst b = await $.env.get(\"CLAUDE_CONFIG_DIR\")\nconst c = await $.env.get(`X`)\n"
    assert hits(run(mod(tmp_path, {"hooks/register.tsx": src})), "MOD-ENV-001") == []

def test_env_get_with_a_template_that_builds_the_name_is_found(tmp_path):
    """Env get with a template that builds the name is found."""
    src = "const a = await $.env.get(`PREFIX_${key}`)\n"
    assert len(hits(run(mod(tmp_path, {"hooks/register.tsx": src})), "MOD-ENV-001")) == 1

def test_env_get_in_a_comment_is_not_a_finding(tmp_path):
    """Env get in a comment is not a finding."""
    src = "// a helper that calls $.env.get(name) fails the module load\nconst a = 1\n"
    assert hits(run(mod(tmp_path, {"hooks/register.tsx": src})), "MOD-ENV-001") == []

# --- a state call takes a literal reference ------------------------------------------------------

def test_state_call_with_a_parameter_is_found(tmp_path):
    """State call with a parameter is found."""
    src = "async function read($, atom) {\n  return $.state.get(atom)\n}\n"
    found = hits(run(mod(tmp_path, {"hooks/register.ts": src})), "MOD-STATE-001")
    assert len(found) == 1 and found[0]["line"] == 2

def test_state_call_with_a_module_constant_or_a_literal_is_fine(tmp_path):
    """State call with a module constant or a literal is fine."""
    src = "const LOCK = { plugin: 'x', key: 'lock' } as const\nasync function a($) { return $.state.get(LOCK) }\nasync function b($) { return $.state.set({ plugin: 'x', key: 'k' }, 1) }\n"
    assert hits(run(mod(tmp_path, {"hooks/register.ts": src})), "MOD-STATE-001") == []

def test_state_call_with_an_imported_name_is_not_judged(tmp_path):
    """State call with an imported name is not judged."""
    src = "import { LOCK } from './locks'\nasync function a($) { return $.state.get(LOCK) }\n"
    assert hits(run(mod(tmp_path, {"hooks/register.ts": src})), "MOD-STATE-001") == []

# --- a folder is kind 'dir' ---------------------------------------------------------------------------

def test_kind_directory_is_found_in_code_and_in_test_stubs(tmp_path):
    """Kind directory is found in code and in test stubs."""
    files = {
        "hooks/a.ts": "if (st.kind === 'directory') return\n",
        "tests/a.test.ts": "const stub = { kind: 'directory', name: 'x' }\n",
    }
    found = hits(run(mod(tmp_path, files)), "MOD-FS-001")
    assert sorted(f["file"] for f in found) == ["hooks/a.ts", "tests/a.test.ts"]

def test_kind_dir_is_fine(tmp_path):
    """Kind dir is fine."""
    files = {"hooks/a.ts": "if (st.kind === 'dir') return\nconst x = { kind: 'dir' }\n"}
    assert hits(run(mod(tmp_path, files)), "MOD-FS-001") == []

def test_fs_has_no_delete(tmp_path):
    """Fs has no delete."""
    files = {"hooks/a.ts": "await $.fs.delete(p)\nawait $.fs.remove(p)\nawait $.fs.unlink(p)\nawait $.fs.read(p)\n"}
    assert len(hits(run(mod(tmp_path, files)), "MOD-FS-002")) == 3

# --- stubs keep to the engine's types ---------------------------------------------------------------

def test_a_plugin_noun_read_as_a_value_is_found(tmp_path):
    """A plugin noun read as a value is found."""
    src = "const kit = $.modKit\nawait $.modKit.setPanel({ id: 'x' })\nawait $.modKit?.touch({ plugin: 'x' })\n"
    found = hits(run(mod(tmp_path, {"hooks/register.ts": src})), "MOD-NOUN-001")
    assert len(found) == 1 and found[0]["line"] == 1

def test_a_prompt_submit_that_starts_with_a_slash_is_found(tmp_path):
    """A prompt submit that starts with a slash is found."""
    src = "await $.prompt.submit({ text: '/reload-plugins' })\nawait $.prompt.fill({ text: '/reload-plugins' })\nawait $.prompt.submit({ text: 'hello' })\n"
    found = hits(run(mod(tmp_path, {"hooks/register.ts": src})), "MOD-PROMPT-001")
    assert len(found) == 1 and found[0]["line"] == 1

# --- the manifest and the state contract ------------------------------------------------------------------
