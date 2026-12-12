"""Cases a code review of the first version found: JSX, expression hooks, chained catches, imports, exits."""
import mod_validator_support as support
from mod_validator_support import hits, make_mod, run

PANE = "on('ui.render', { component: 'Pane', requestId: 'p' }, async ($, e) => { return null })\n"

def mod(tmp_path, files, **kw):
    """A throwaway mod folder holding the given files."""
    return make_mod(tmp_path, files, **kw)

def start(body):
    """A session.start hook whose body is the given lines."""
    return "on('session.start', async ($, e, next) => {\n" + body + "  return next(e)\n})\n"

def test_a_viewport_read_next_to_jsx_is_found(tmp_path):
    """MOD-PANE-004 sees a viewport read that sits after a closing tag on one line."""
    src = "export const row = () => <Box><Text>x</Text></Box>\nconst w = e.viewport.columns\n"
    assert len(hits(run(mod(tmp_path, {"hooks/a.tsx": src})), "MOD-PANE-004")) == 1

def test_an_expression_body_hook_does_not_borrow_the_next_hooks_body(tmp_path):
    """A session.start hook with no block body is not judged by the next hook's block."""
    src = "on('session.start', () => foo())\non('x', async e => { await $.fs.read('a'); await $.ui.open({}) })\n"
    assert hits(run(mod(tmp_path, {"hooks/register.tsx": src})), "MOD-OPEN-001") == []

def test_a_catch_chained_on_the_next_line_guards_the_read(tmp_path):
    """A .catch on the next line, as prettier lays it out, still guards the read."""
    src = start("  const f = await $.fs.read('x')\n    .catch(() => null)\n  await $.ui.open({ id: 'p', title: 'T' })\n")
    assert hits(run(mod(tmp_path, {"hooks/register.tsx": src})), "MOD-OPEN-001") == []

def test_a_state_call_after_an_import_in_a_file_with_no_semicolons_is_still_judged(tmp_path):
    """An import line does not excuse a later name in a file written without semicolons."""
    src = "import { a } from 'b'\nconst k = 1\nasync function f($) { return $.state.get(zzz) }\n"
    assert len(hits(run(mod(tmp_path, {"hooks/register.ts": src})), "MOD-STATE-001")) == 1

def test_a_multi_line_import_in_the_state_contract_is_one_finding_at_the_right_line(tmp_path):
    """A multi-line import is one finding, and the line numbers are the real ones."""
    src = "import {\n  A,\n} from './x'\nexport type S = {}\nexport {}\n"
    found = hits(run(mod(tmp_path, {"types/index.d.ts": src})), "MOD-TYPES-001")
    assert sorted(f["line"] for f in found) == [1, 5]

def test_a_62_that_is_not_a_width_does_not_satisfy_the_pane_test(tmp_path):
    """A 62 that is a count, not a width, is not a 62-column test."""
    files = {"hooks/register.tsx": PANE, "tests/a.test.tsx": "expect(rows.length).toBe(62)\n"}
    assert len(hits(run(mod(tmp_path, files)), "MOD-PANE-001")) == 1

def test_a_loop_over_the_three_widths_is_a_62_column_test(tmp_path):
    """A test looped over 62, 80 and 110 columns counts."""
    files = {"hooks/register.tsx": PANE, "tests/a.test.tsx": "for (const columns of [62, 80, 110]) draw(columns)\n"}
    assert hits(run(mod(tmp_path, files)), "MOD-PANE-001") == []

def test_a_mod_folder_under_a_node_modules_path_is_still_read(tmp_path):
    """Only a folder inside the mod is skipped as node_modules, never a parent of the mod."""
    m = mod(tmp_path / "node_modules" / "pkg", {"hooks/a.ts": "const k = st.kind === 'directory'\n"})
    assert len(hits(run(m), "MOD-FS-001")) == 1

def test_a_folder_with_no_plugin_json_is_not_a_mod(tmp_path):
    """A real folder with no .claude-plugin/plugin.json is refused, so a mistyped path never reads as a pass."""
    (tmp_path / "plain").mkdir()
    try:
        run(tmp_path / "plain")
    except ValueError as err:
        assert "not a mod folder" in str(err)
    else:
        raise AssertionError("expected a ValueError")

def test_the_command_line_exits_2_for_a_folder_with_no_plugin_json(tmp_path):
    """The command line says so on stderr and exits 2."""
    (tmp_path / "plain").mkdir()
    assert support.mod_validator.main([str(tmp_path / "plain")]) == 2

def test_a_check_that_crashes_makes_the_run_incomplete_and_says_why(tmp_path, monkeypatch):
    """A crashed check is named with its message and the run is incomplete (exit 3), never a clean pass."""
    def boom(mod, config):
        """A check that fails the way a bad manifest shape would."""
        raise AttributeError("manifest shape")

    registry = support.mod_validator.load_checks()
    registry["env_literal"] = boom
    monkeypatch.setattr(support.mod_validator, "load_checks", lambda: registry)
    result = run(make_mod(tmp_path, {"hooks/a.ts": "const a = 1\n"}))
    assert result["status"] == "incomplete"
    assert result["crashed"] == ["MOD-ENV-001"]
    assert any("manifest shape" in s["reason"] for s in result["skipped"])
    assert support.mod_validator.exit_code(result) == 3
