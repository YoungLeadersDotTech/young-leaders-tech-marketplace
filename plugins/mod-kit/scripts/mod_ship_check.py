#!/usr/bin/env python3
"""The mod-builder Step 8 checks in one command, with the counts compared against origin/main.

    python3 scripts/mod_ship_check.py plugins/<name> [--base-dir <checkout of origin/main>]
        [--repo-tests-filter EXPR | --no-repo-tests] [--typescript SPEC]

Runs, for the plugin folder given (skipping what the plugin does not have): `claude plugin test`, `claude plugin
validate`, `tsc` (with the plugin's tsconfig.check.json), the plugin's python tests, the mod validator, and the
repo's version, marketplace, README and changelog tests. With --base-dir (a checkout of origin/main, for example
`git worktree add .claude/worktrees/base-check origin/main`) it runs the type-check and the two test suites there too
and prints each count against the base. Type errors are compared one by one (file, code and message, ignoring line
numbers), so a base that lacks the engine-written types folder, and so has many errors of its own, cannot hide an
error the branch added. The mod validator step names every failing rule with its count (for example
`MOD-PUBLIC-001 x15`), the same way for every rule. Without --base-dir the counts print with "no baseline run" and any
non-zero exit fails. The repo version tests default to this marketplace's pytest filter; --repo-tests-filter changes
the expression, --no-repo-tests drops the step, and a filter that matches nothing (pytest exit 5) passes with a note.
Standard library only; it writes nothing.

Exit 0: every step passed. Exit 1: a step failed (or got worse than the base). Exit 2: not a plugin folder.
"""
from __future__ import annotations

import argparse
import shutil
import subprocess
import sys
from dataclasses import dataclass, field
from pathlib import Path
from typing import Callable

sys.path.insert(0, str(Path(__file__).resolve().parent))

from ship_check_parsers import (  # noqa: E402,F401  (re-exported: the tests and callers read them from here)
    delta_text, new_tsc_errors, plugin_test_counts, pytest_counts, tsc_errors, validator_detail,
)

KIT = Path(__file__).resolve().parent.parent
KIT_VALIDATOR = KIT / "validators" / "mod_validator.py"
COUNTED = ("tsc", "bun", "pytest")
DEFAULT_REPO_TESTS_FILTER = "version or marketplace or readme or changelog"
DEFAULT_TYPESCRIPT = "typescript@5.6"

@dataclass
class Step:
    """One command of the list: its name, the argv to run, how its output is read, and whether pytest exit 5 is fine."""
    name: str
    argv: list[str]
    kind: str = "plain"  # plain | tsc | bun | pytest | validator
    empty_ok: bool = False

@dataclass
class Result:
    """The verdict on one step: its name, whether it passed, and the one-line detail printed after it."""
    name: str
    ok: bool
    detail: str

@dataclass
class Report:
    """Every step's Result, in the order the steps ran."""
    results: list[Result] = field(default_factory=list)

    @property
    def ok(self) -> bool:
        """True when every step passed."""
        return all(r.ok for r in self.results)

def claude_bin() -> str:
    """The claude command: ~/.local/bin/claude when it exists, else the one on the PATH, else bare `claude`."""
    home = Path.home() / ".local" / "bin" / "claude"
    if home.exists():
        return str(home)
    return shutil.which("claude") or "claude"

def steps_for(plugin: Path, repo_root: Path, kit_validator: Path | None = KIT_VALIDATOR,
              repo_tests_filter: str = DEFAULT_REPO_TESTS_FILTER, typescript: str = DEFAULT_TYPESCRIPT) -> list[Step]:
    """The Step 8 list for one plugin folder, leaving out what the plugin lacks (and the repo tests when the filter is empty)."""
    steps: list[Step] = []
    tests = plugin / "tests"
    if tests.is_dir() and any(tests.glob("*.test.ts*")):
        steps.append(Step("plugin test", [claude_bin(), "plugin", "test", str(plugin)], "bun"))
    steps.append(Step("plugin validate", [claude_bin(), "plugin", "validate", str(plugin)]))
    if (plugin / "tsconfig.check.json").exists():
        steps.append(Step("tsc", ["npx", "-y", "-p", typescript, "tsc", "-p", str(plugin / "tsconfig.check.json")], "tsc"))
    py_dirs = [str(d) for d in (tests, plugin / "validators" / "tests") if d.is_dir() and any(d.glob("test_*.py"))]
    if py_dirs:
        steps.append(Step("pytest", [sys.executable, "-m", "pytest", *py_dirs, "-q"], "pytest"))
    if kit_validator is not None and Path(kit_validator).exists():
        steps.append(Step("mod validator", [sys.executable, str(kit_validator), str(plugin)], "validator"))
    if repo_tests_filter and (repo_root / "tests").is_dir():
        steps.append(Step("repo version tests", [sys.executable, "-m", "pytest", "tests", "-q", "-k", repo_tests_filter],
                          empty_ok=True))
    return steps

def rebased(step: Step, old_root: Path, new_root: Path) -> Step:
    """The same step with every path under old_root moved under new_root."""
    return Step(step.name, [a.replace(str(old_root), str(new_root)) for a in step.argv], step.kind, step.empty_ok)

def real_runner(step: Step, cwd: Path) -> tuple[int, str]:
    """Run the step's command in cwd and return (exit code, stdout and stderr); 127 if missing, 124 on timeout."""
    try:
        done = subprocess.run(step.argv, cwd=cwd, capture_output=True, text=True, timeout=1800)
    except FileNotFoundError as err:
        return 127, f"cannot run {step.argv[0]}: {err}"
    except subprocess.TimeoutExpired:
        return 124, "timed out after 30 minutes"
    return done.returncode, (done.stdout or "") + (done.stderr or "")

def _counts(kind: str, out: str) -> tuple[int, int] | None:
    """The (pass, fail) counts in a bun or pytest run's output, or None for any other kind."""
    if kind == "bun":
        return plugin_test_counts(out)
    if kind == "pytest":
        return pytest_counts(out)
    return None

def _judge(step: Step, rc: int, out: str, base_out: tuple[int, str] | None) -> Result:
    """Turn one step's exit code and output (and the base run's, when there is one) into a Result."""
    if step.kind == "tsc":
        n = tsc_errors(out)
        if base_out is None:
            return Result(step.name, rc == 0 and n == 0, f"type errors {delta_text(n, None)}")
        new = new_tsc_errors(out, base_out[1])
        ok = new == 0 and not (rc != 0 and n == 0)
        return Result(step.name, ok, f"type errors {delta_text(n, tsc_errors(base_out[1]))}; {new} new")
    if step.kind in ("bun", "pytest"):
        now = _counts(step.kind, out)
        if now is None:
            return Result(step.name, rc == 0, f"exit {rc}, no test counts found in the output")
        base = _counts(step.kind, base_out[1]) if base_out else None
        ok = (now[1] <= base[1]) if base is not None else (rc == 0 and now[1] == 0)
        return Result(step.name, ok, f"{now[0]} pass, {now[1]} fail; pass {delta_text(now[0], base[0] if base else None)};"
                                     f" fail {delta_text(now[1], base[1] if base else None)}")
    if step.kind == "validator":
        return Result(step.name, rc == 0, validator_detail(rc, out))
    if step.empty_ok and rc == 5:
        return Result(step.name, True, "no matching tests in this repo (pytest exit 5)")
    last = next((line for line in reversed(out.strip().splitlines()) if line.strip()), "")
    return Result(step.name, rc == 0, f"exit {rc}" + (f": {last[:100]}" if rc != 0 and last else ""))

def run_all(plugin: Path, repo_root: Path, base_root: Path | None = None, kit_validator: Path | None = KIT_VALIDATOR,
            run_head: Callable[[Step, Path], tuple[int, str]] = real_runner,
            run_base: Callable[[Step, Path], tuple[int, str]] | None = real_runner,
            repo_tests_filter: str = DEFAULT_REPO_TESTS_FILTER, typescript: str = DEFAULT_TYPESCRIPT) -> Report:
    """Run every step for the plugin (and the counted ones on the base checkout too) and collect the Results."""
    report = Report()
    for step in steps_for(plugin, repo_root, kit_validator, repo_tests_filter, typescript):
        rc, out = run_head(step, repo_root)
        base_out = None
        if base_root is not None and run_base is not None and step.kind in COUNTED:
            base_out = run_base(rebased(step, repo_root, base_root), base_root)
        report.results.append(_judge(step, rc, out, base_out))
    return report

def format_report(report: Report) -> str:
    """One PASS or FAIL line per step, then one verdict line."""
    lines = [f"{'PASS' if r.ok else 'FAIL'}  {r.name}  - {r.detail}" for r in report.results]
    failed = [r.name for r in report.results if not r.ok]
    if failed:
        lines.append(f"mod ship check: {len(failed)} of {len(report.results)} steps failed: {', '.join(failed)}")
    else:
        lines.append(f"mod ship check: all {len(report.results)} steps passed")
    return "\n".join(lines)

def main(argv: list[str] | None = None) -> int:
    """The command line: run the list for one plugin folder, print the report, return the exit code."""
    parser = argparse.ArgumentParser(description="Run the mod-builder Step 8 checks for one plugin folder.")
    parser.add_argument("plugin", help="the plugin folder, plugins/<name>")
    parser.add_argument("--base-dir", default=None, help="a checkout of origin/main to compare counts against")
    parser.add_argument("--repo-tests-filter", default=DEFAULT_REPO_TESTS_FILTER,
                        help="the pytest -k expression for the repo's version tests (default: this marketplace's)")
    parser.add_argument("--no-repo-tests", action="store_true", help="leave the repo version tests step out")
    parser.add_argument("--typescript", default=DEFAULT_TYPESCRIPT, help="the npm spec npx runs tsc from")
    args = parser.parse_args(argv)
    plugin = Path(args.plugin).resolve()
    if not (plugin / ".claude-plugin" / "plugin.json").exists():
        print(f"mod_ship_check: {plugin} has no .claude-plugin/plugin.json")
        return 2
    repo_root = plugin.parent.parent
    base_root = Path(args.base_dir).resolve() if args.base_dir else None
    report = run_all(plugin, repo_root, base_root, repo_tests_filter="" if args.no_repo_tests else args.repo_tests_filter,
                     typescript=args.typescript)
    print(format_report(report))
    return 0 if report.ok else 1

if __name__ == "__main__":
    sys.exit(main())
