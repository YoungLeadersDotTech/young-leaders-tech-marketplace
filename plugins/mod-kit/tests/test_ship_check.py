"""mod_ship_check: the Step 8 list in one command, with the type-check and test-count deltas against origin/main."""
import sys
from pathlib import Path

KIT = Path(__file__).resolve().parent.parent
sys.path.insert(0, str(KIT / "scripts"))

import mod_ship_check as sc  # noqa: E402

TSC_BAD = "src/a.ts(1,1): error TS2322: x\nsrc/b.ts(2,2): error TS2304: y\nFound 2 errors.\n"
BUN = " 119 pass\n 0 fail\nRan 119 tests across 12 files. [0.64s]\n"
BUN_FAIL = " 117 pass\n 2 fail\nRan 119 tests across 12 files. [0.64s]\n"
PYTEST = "== 40 passed, 1 failed, 2 skipped in 1.20s ==\n"

def test_tsc_errors_are_counted_by_code():
    """Tsc errors are counted by code."""
    assert sc.tsc_errors(TSC_BAD) == 2
    assert sc.tsc_errors("") == 0

def test_bun_counts_read_pass_and_fail():
    """Bun counts read pass and fail."""
    assert sc.plugin_test_counts(BUN) == (119, 0)
    assert sc.plugin_test_counts(BUN_FAIL) == (117, 2)
    assert sc.plugin_test_counts("nothing") is None

def test_pytest_counts_read_passed_and_failed():
    """Pytest counts read passed and failed."""
    assert sc.pytest_counts(PYTEST) == (40, 1)
    assert sc.pytest_counts("== 7 passed in 0.1s ==") == (7, 0)
    assert sc.pytest_counts("no tests ran") is None

def test_delta_text_is_signed_and_says_unknown_without_a_baseline():
    """Delta text is signed and says unknown without a baseline."""
    assert sc.delta_text(5, 3) == "+2 (was 3)"
    assert sc.delta_text(3, 5) == "-2 (was 5)"
    assert sc.delta_text(4, 4) == "no change (4)"
    assert sc.delta_text(4, None) == "4 (no baseline run)"

def test_steps_for_a_plugin_use_its_own_folder_and_skip_what_it_lacks(tmp_path):
    """Steps for a plugin use its own folder and skip what it lacks."""
    plugin = tmp_path / "plugins" / "demo"
    (plugin / ".claude-plugin").mkdir(parents=True)
    (tmp_path / "tests").mkdir()
    names = [s.name for s in sc.steps_for(plugin, repo_root=tmp_path, kit_validator=None)]
    assert names == ["plugin validate", "repo version tests"]
    (plugin / "tests").mkdir()
    (plugin / "tests" / "a.test.ts").write_text("x")
    (plugin / "tests" / "test_a.py").write_text("x")
    (plugin / "tsconfig.check.json").write_text("{}")
    validator = tmp_path / "mod_validator.py"
    validator.write_text("x")
    names = [s.name for s in sc.steps_for(plugin, repo_root=tmp_path, kit_validator=validator)]
    assert names == ["plugin test", "plugin validate", "tsc", "pytest", "mod validator", "repo version tests"]

def test_a_step_command_names_the_plugin_folder(tmp_path):
    """A step command names the plugin folder."""
    plugin = tmp_path / "plugins" / "demo"
    (plugin / ".claude-plugin").mkdir(parents=True)
    step = sc.steps_for(plugin, repo_root=tmp_path, kit_validator=None)[0]
    assert step.argv[-1] == str(plugin)

def test_run_all_reports_pass_fail_and_deltas_with_a_fake_runner(tmp_path):
    """Run all reports pass fail and deltas with a fake runner."""
    plugin = tmp_path / "plugins" / "demo"
    (plugin / ".claude-plugin").mkdir(parents=True)
    (plugin / "tests").mkdir()
    (plugin / "tests" / "a.test.ts").write_text("x")
    (plugin / "tsconfig.check.json").write_text("{}")
    calls = []

    def head(step, cwd):
        """Head run: tsc has two errors and the plugin tests two failures."""
        calls.append(("head", step.name))
        if step.name == "tsc":
            return 2, TSC_BAD
        if step.name == "plugin test":
            return 1, BUN_FAIL
        return 0, "ok"

    def base(step, cwd):
        """Base run: the same two tsc errors and all plugin tests passing."""
        calls.append(("base", step.name))
        if step.name == "tsc":
            return 2, TSC_BAD
        if step.name == "plugin test":
            return 0, BUN
        return 0, "ok"

    base_dir = tmp_path / "base"
    (base_dir / "plugins" / "demo").mkdir(parents=True)
    report = sc.run_all(plugin, repo_root=tmp_path, kit_validator=None, base_root=base_dir, run_head=head, run_base=base)
    by = {r.name: r for r in report.results}
    assert by["plugin test"].ok is False
    assert "117 pass" in by["plugin test"].detail and "fail +2 (was 0)" in by["plugin test"].detail
    assert by["tsc"].ok is True and "no change (2)" in by["tsc"].detail
    assert by["plugin validate"].ok is True
    assert report.ok is False
    assert ("base", "tsc") in calls and ("base", "plugin validate") not in calls

def test_a_tsc_error_the_base_already_had_is_not_a_new_failure(tmp_path):
    """A tsc error the base already had is not a new failure."""
    plugin = tmp_path / "plugins" / "demo"
    (plugin / ".claude-plugin").mkdir(parents=True)
    (plugin / "tsconfig.check.json").write_text("{}")
    base_dir = tmp_path / "base"
    (base_dir / "plugins" / "demo").mkdir(parents=True)

    def runner(step, cwd):
        """Runner: head and base both show the same two tsc errors."""
        return (2, TSC_BAD) if step.name == "tsc" else (0, "ok")

    report = sc.run_all(plugin, repo_root=tmp_path, kit_validator=None, base_root=base_dir, run_head=runner, run_base=runner)
    tsc = {r.name: r for r in report.results}["tsc"]
    assert tsc.ok is True and "no change" in tsc.detail
    assert report.ok is True

def test_without_a_base_a_nonzero_exit_is_a_failure_and_the_count_says_no_baseline(tmp_path):
    """Without a base a nonzero exit is a failure and the count says no baseline."""
    plugin = tmp_path / "plugins" / "demo"
    (plugin / ".claude-plugin").mkdir(parents=True)
    (plugin / "tsconfig.check.json").write_text("{}")

    def runner(step, cwd):
        """Runner: tsc fails with two errors, everything else passes."""
        return (2, TSC_BAD) if step.name == "tsc" else (0, "ok")

    report = sc.run_all(plugin, repo_root=tmp_path, kit_validator=None, base_root=None, run_head=runner, run_base=None)
    tsc = {r.name: r for r in report.results}["tsc"]
    assert tsc.ok is False and "no baseline run" in tsc.detail

def test_format_lists_every_step_then_one_verdict_line(tmp_path):
    """Format lists every step then one verdict line."""
    plugin = tmp_path / "plugins" / "demo"
    (plugin / ".claude-plugin").mkdir(parents=True)

    def runner(step, cwd):
        """Runner: every step passes."""
        return 0, "ok"

    (tmp_path / "tests").mkdir()
    report = sc.run_all(plugin, repo_root=tmp_path, kit_validator=None, base_root=None, run_head=runner, run_base=None)
    text = sc.format_report(report)
    lines = text.splitlines()
    assert lines[0].startswith("PASS  plugin validate")
    assert lines[-1] == "mod ship check: all 2 steps passed"

def test_new_head_errors_fail_even_when_the_base_has_more_missing_types_errors(tmp_path):
    """A base run that lacks the engine-written types has many errors; a few new head errors must still fail."""
    plugin = tmp_path / "plugins" / "demo"
    (plugin / ".claude-plugin").mkdir(parents=True)
    (plugin / "tsconfig.check.json").write_text("{}")
    base_dir = tmp_path / "base"
    (base_dir / "plugins" / "demo").mkdir(parents=True)
    base_text = "".join(f"types/x{i}.d.ts({i},1): error TS2307: Cannot find module 'm{i}'.\n" for i in range(40))
    head_text = "".join(f"hooks/new{i}.ts({i},1): error TS2322: bad {i}\n" for i in range(3))

    def head(step, cwd):
        """Head run: three real errors."""
        return (2, head_text) if step.name == "tsc" else (0, "ok")

    def base(step, cwd):
        """Base run: forty missing-types errors."""
        return (2, base_text) if step.name == "tsc" else (0, "ok")

    report = sc.run_all(plugin, repo_root=tmp_path, kit_validator=None, base_root=base_dir, run_head=head, run_base=base)
    tsc = {r.name: r for r in report.results}["tsc"]
    assert tsc.ok is False and "3 new" in tsc.detail

def test_a_moved_line_number_is_not_a_new_type_error():
    """The same error on a different line is the same error."""
    old = "hooks/a.ts(3,1): error TS2322: bad\n"
    new = "hooks/a.ts(9,4): error TS2322: bad\n"
    assert sc.new_tsc_errors(new, old) == 0
    assert sc.new_tsc_errors(new + new, old) == 1

def test_no_matching_repo_tests_is_not_a_failure_for_a_public_repo(tmp_path):
    """pytest exit 5 (nothing collected) on the repo version tests step passes with a note."""
    plugin = tmp_path / "plugins" / "demo"
    (plugin / ".claude-plugin").mkdir(parents=True)
    (tmp_path / "tests").mkdir()

    def runner(step, cwd):
        """Runner: the repo tests step collects nothing."""
        return (5, "no tests ran") if step.name == "repo version tests" else (0, "ok")

    report = sc.run_all(plugin, repo_root=tmp_path, kit_validator=None, base_root=None, run_head=runner, run_base=None)
    repo = {r.name: r for r in report.results}["repo version tests"]
    assert repo.ok is True and "no matching tests" in repo.detail

def test_the_repo_tests_expression_and_typescript_spec_can_be_set(tmp_path):
    """A repo with other conventions can change the pytest filter and the typescript package, or skip the step."""
    plugin = tmp_path / "plugins" / "demo"
    (plugin / ".claude-plugin").mkdir(parents=True)
    (plugin / "tsconfig.check.json").write_text("{}")
    (tmp_path / "tests").mkdir()
    steps = sc.steps_for(plugin, repo_root=tmp_path, kit_validator=None, repo_tests_filter="release", typescript="typescript@5.9")
    by = {s.name: s for s in steps}
    assert "release" in by["repo version tests"].argv and "typescript@5.9" in by["tsc"].argv
    names = [s.name for s in sc.steps_for(plugin, repo_root=tmp_path, kit_validator=None, repo_tests_filter="")]
    assert "repo version tests" not in names

def test_the_claude_command_falls_back_to_the_path(monkeypatch, tmp_path):
    """With no ~/.local/bin/claude the command found on the PATH is used, and bare claude is the last resort."""
    monkeypatch.setattr(sc.Path, "home", classmethod(lambda cls: tmp_path))
    monkeypatch.setattr(sc.shutil, "which", lambda name: "/opt/bin/claude")
    assert sc.claude_bin() == "/opt/bin/claude"
    monkeypatch.setattr(sc.shutil, "which", lambda name: None)
    assert sc.claude_bin() == "claude"

VALIDATOR_OUT = (
    "mod marketplace-dashboard: fail (30 rules run, 17 findings, 0 skipped)\n"
    + "".join(f"  FAIL MOD-PUBLIC-001 README.md:{i} names flow-tools:continue-plan\n" for i in range(15))
    + "  FAIL MOD-SKILL-001 skills/x/SKILL.md:1 a skill the panel does not own\n"
    + "  WARN MOD-GATE-004 panel.json:1 something\n"
)

def test_the_mod_validator_step_reports_every_failing_rule_like_any_other(tmp_path):
    """The Dashboard case: MOD-PUBLIC-001 findings are named with their count, beside the other failing rules."""
    plugin = tmp_path / "plugins" / "marketplace-dashboard"
    (plugin / ".claude-plugin").mkdir(parents=True)
    validator = tmp_path / "mod_validator.py"
    validator.write_text("x")

    def runner(step, cwd):
        """Runner: the validator exits 1 with sixteen failing findings."""
        return (1, VALIDATOR_OUT) if step.name == "mod validator" else (0, "ok")

    report = sc.run_all(plugin, repo_root=tmp_path, kit_validator=validator, base_root=None, run_head=runner, run_base=None)
    step = {r.name: r for r in report.results}["mod validator"]
    assert step.ok is False
    assert "MOD-PUBLIC-001 x15" in step.detail and "MOD-SKILL-001 x1" in step.detail
    assert "MOD-GATE-004" not in step.detail
    assert "FAIL  mod validator" in sc.format_report(report)

def test_a_crashed_validator_check_is_a_failure_with_its_summary(tmp_path):
    """Exit 3 (a check crashed) fails and names the summary line."""
    assert sc.validator_detail(3, "mod demo: pass (30 rules run, 0 findings, 0 skipped, 1 check crashed so the run is incomplete)\n").startswith("exit 3")
