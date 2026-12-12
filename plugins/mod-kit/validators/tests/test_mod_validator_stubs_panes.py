"""Rules about test stubs and about a pane's room."""
from mod_validator_support import hits, ids, make_mod, run

def mod(tmp_path, files, **kw):
    """A throwaway mod folder holding the given files."""
    return make_mod(tmp_path, files, **kw)

PANE = "on('ui.render', { component: 'Pane', requestId: 'p' }, async ($, e) => { return null })\n"

def test_a_not_placed_open_needs_a_reason(tmp_path):
    """A not placed open needs a reason."""
    files = {
        "tests/a.test.tsx": (
            "on('ui.open', () => ({ value: { isPlaced: false } }))\n"
            "on('ui.open', () => ({ value: { isPlaced: false, reason: 'narrow' } }))\n"
        )
    }
    found = hits(run(mod(tmp_path, files)), "MOD-STUB-001")
    assert len(found) == 1 and found[0]["line"] == 1

def test_a_not_placed_open_built_with_a_spread_is_not_judged(tmp_path):
    """A not placed open built with a spread is not judged."""
    files = {"tests/a.test.tsx": "on('ui.open', () => ({ value: { ...base, isPlaced: false } }))\n"}
    assert hits(run(mod(tmp_path, files)), "MOD-STUB-001") == []

def test_a_placed_option_given_to_a_test_helper_is_not_an_open_stub(tmp_path):
    """A placed option given to a test helper is not an open stub."""
    files = {"tests/a.test.tsx": "const said = engine(on, { isPlaced: false })\n"}
    assert hits(run(mod(tmp_path, files)), "MOD-STUB-001") == []

def test_a_process_run_result_needs_both_truncation_flags(tmp_path):
    """A process run result needs both truncation flags."""
    files = {
        "tests/a.test.tsx": (
            "on('process.run', () => ({ value: { exitCode: 0, stdout: 'x', stderr: '' } }))\n"
            "on('process.run', () => ({ value: { exitCode: 0, stdout: 'x', stderr: '', isStdoutTruncated: false } }))\n"
            "on('process.run', () => ({ value: { exitCode: 0, stdout: 'x', stderr: '', isStdoutTruncated: false, isStderrTruncated: false } }))\n"
            "on('process.run', () => ({ value: { ...ran, exitCode: 0, stdout: 'x', stderr: '' } }))\n"
        )
    }
    found = hits(run(mod(tmp_path, files)), "MOD-STUB-002")
    assert sorted(f["line"] for f in found) == [1, 2]

def test_a_result_handed_to_a_plain_function_is_not_a_process_run_stub(tmp_path):
    """A result handed to a plain function is not a process run stub."""
    files = {"tests/a.test.tsx": "expect(reloadResult(osa, { exitCode: 0, stdout: 'ok', stderr: '' })).toBe(1)\n"}
    assert hits(run(mod(tmp_path, files)), "MOD-STUB-002") == []

def test_the_stub_rules_read_tests_only(tmp_path):
    """The stub rules read tests only."""
    files = {"hooks/a.ts": "on('ui.open', () => ({ value: { isPlaced: false } }))\non('process.run', () => ({ value: { exitCode: 0, stdout: '' } }))\n"}
    result = run(mod(tmp_path, files))
    assert hits(result, "MOD-STUB-001") == [] and hits(result, "MOD-STUB-002") == []

# --- panes ------------------------------------------------------------------------------------------------

PANE = "on('ui.render', { component: 'Pane', requestId: 'p' }, async ($, e) => { return null })\n"

def test_a_pane_with_no_62_column_test_is_found(tmp_path):
    """A pane with no 62 column test is found."""
    files = {"hooks/register.tsx": PANE, "tests/a.test.tsx": "it('draws', () => {})\n"}
    assert len(hits(run(mod(tmp_path, files)), "MOD-PANE-001")) == 1

def test_a_pane_with_a_62_column_test_is_fine(tmp_path):
    """A pane with a 62 column test is fine."""
    files = {"hooks/register.tsx": PANE, "tests/a.test.tsx": "it('no line is wider than 62 columns', () => { draw({ bodyColumns: 62 }) })\n"}
    assert hits(run(mod(tmp_path, files)), "MOD-PANE-001") == []

def test_a_mod_with_no_pane_needs_no_62_column_test(tmp_path):
    """A mod with no pane needs no 62 column test."""
    files = {"hooks/register.ts": "on('session.start', async ($, e, next) => next(e))\n"}
    assert hits(run(mod(tmp_path, files)), "MOD-PANE-001") == []

def test_a_fixed_width_over_62_is_found(tmp_path):
    """A fixed width over 62 is found."""
    files = {"hooks/a.ts": "const PANE_WIDTH = 80\nconst MAX_COLUMNS: number = 70\nconst NARROW_WIDTH = 62\nconst cols = e.props.bodyColumns ?? 100\n"}
    found = hits(run(mod(tmp_path, files)), "MOD-PANE-002")
    assert sorted(f["line"] for f in found) == [1, 2, 4]

def test_an_ansi_colour_is_found(tmp_path):
    """An ansi colour is found."""
    files = {"hooks/a.ts": "const c = 'ansi:green'\nconst d = 'success'\n"}
    found = hits(run(mod(tmp_path, files)), "MOD-PANE-003")
    assert len(found) == 1 and found[0]["line"] == 1

def test_the_whole_surface_viewport_is_not_a_pane_width(tmp_path):
    """The whole surface viewport is not a pane width."""
    files = {"hooks/a.ts": "const w = e.viewport.columns\nconst b = e.props.bodyColumns\n"}
    found = hits(run(mod(tmp_path, files)), "MOD-PANE-004")
    assert len(found) == 1 and found[0]["line"] == 1

def test_the_terminal_width_handed_straight_to_a_function_is_not_a_pane_size(tmp_path):
    """MOD-PANE-004 lets the terminal's width go straight to a function that words where the pane sits, and finds a stored or summed one."""
    ok = {"hooks/a.ts": "const note = placementNote(e.viewport?.columns)\nconst b = e.props.bodyColumns\n"}
    assert hits(run(mod(tmp_path / "a", ok)), "MOD-PANE-004") == []
    stored = {"hooks/a.ts": "const w = e.viewport?.columns\nconst h = e.viewport.rows\nconst x = placementNote(e.viewport.columns - 4)\n"}
    assert [f["line"] for f in hits(run(mod(tmp_path / "b", stored)), "MOD-PANE-004")] == [1, 2, 3]

# --- the first open cannot throw ---------------------------------------------------------------------------
