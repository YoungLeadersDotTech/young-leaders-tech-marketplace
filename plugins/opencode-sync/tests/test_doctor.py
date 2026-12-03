"""Tests for doctor.py (T-23): one read-only report that joins the version, the config format, the
validator's findings and the drift check, with one exit code.

doctor.py must not carry its own copy of any of that logic, so most tests run the real generators in a
temporary folder and then ask the doctor about what they wrote.
"""

import json
import os
import re
import shutil
import subprocess
import sys
import tempfile
import unittest
from pathlib import Path


HERE = Path(__file__).resolve().parent
SCRIPT_DIR = HERE.parent / "skills" / "opencode-sync" / "scripts"
PLUGIN_A = HERE / "fixtures" / "golden" / "plugin-a"
DOCTOR = SCRIPT_DIR / "doctor.py"

V1_SAMPLE = {
    "$schema": "https://opencode.ai/config.json",
    "skills": {"paths": ["../keep"]},
    "permission": {"skill": {"*": "allow", "ref-skill": "deny"}},
    "mcp": {"old": {"type": "remote", "url": "https://example.test/mcp", "enabled": True}},
}
V2_SAMPLE = {
    "$schema": "https://opencode.ai/config.json",
    "skills": ["../keep"],
    "permissions": [{"action": "skill", "resource": "*", "effect": "allow"}],
    "mcp": {"servers": {"old": {"type": "remote", "url": "https://example.test/mcp", "disabled": False}}},
}


class DoctorCase(unittest.TestCase):
    def setUp(self):
        self._td = tempfile.TemporaryDirectory()
        self.root = Path(self._td.name).resolve()
        (self.root / "home").mkdir()
        self.out = self.root / "out"
        self.out.mkdir()
        self.config = self.out / "opencode.json"

    def tearDown(self):
        self._td.cleanup()

    def env(self):
        return dict(os.environ, HOME=str(self.root / "home"))

    def generate(self, version):
        """Run ingest_source for the golden plugin: config, agents, commands and manifest."""
        plugin = self.root / "plugin-a"
        shutil.copytree(PLUGIN_A, plugin)
        result = subprocess.run(
            [sys.executable, str(SCRIPT_DIR / "ingest_source.py"), str(plugin), "--local-path", str(plugin),
             "--config-target", "project", "--opencode-json", str(self.config),
             "--opencode-version", str(version), "--apply"],
            cwd=str(self.root), env=self.env(), capture_output=True, text=True,
        )
        self.assertEqual(result.returncode, 0, result.stdout + result.stderr)
        return plugin

    def doctor(self, *extra, config=True):
        args = [sys.executable, str(DOCTOR), "--no-binary"]
        if config:
            args += ["--config", str(self.config)]
        return subprocess.run(
            args + [str(a) for a in extra],
            cwd=str(self.root), env=self.env(), capture_output=True, text=True,
        )

    def tree(self):
        return {
            str(p.relative_to(self.root)): p.read_bytes()
            for p in sorted(self.root.rglob("*")) if p.is_file()
        }


class CleanSetupTests(DoctorCase):
    def test_a_freshly_generated_v2_setup_is_healthy(self):
        self.generate(2)
        result = self.doctor("--opencode-version", 2)
        self.assertEqual(result.returncode, 0, result.stdout + result.stderr)
        self.assertIn("OpenCode target: v2", result.stdout)
        self.assertIn("config format: v2", result.stdout)
        self.assertIn("in sync", result.stdout)
        self.assertIn("healthy", result.stdout)

    def test_a_freshly_generated_v1_setup_is_healthy(self):
        self.generate(1)
        result = self.doctor("--opencode-version", 1)
        self.assertEqual(result.returncode, 0, result.stdout + result.stderr)
        self.assertIn("config format: v1", result.stdout)
        self.assertIn("healthy", result.stdout)

    def test_the_version_comes_from_the_manifest_when_nothing_else_says(self):
        self.generate(2)
        result = self.doctor()
        self.assertEqual(result.returncode, 0, result.stdout + result.stderr)
        self.assertIn("OpenCode target: v2 (from manifest)", result.stdout)

    def test_a_repo_setting_names_its_source(self):
        self.generate(1)
        (self.root / ".opencode-sync" / "config.json").write_text('{"opencode_version": 2}\n')
        result = self.doctor()
        self.assertIn("(from repo-setting)", result.stdout)

    def test_no_binary_means_no_probe_and_a_default_of_v1(self):
        self.config.write_text(json.dumps(V1_SAMPLE) + "\n")
        result = self.doctor()
        self.assertEqual(result.returncode, 0, result.stdout + result.stderr)
        self.assertIn("OpenCode target: v1 (from default)", result.stdout)

    def test_every_section_is_labelled(self):
        self.generate(2)
        out = self.doctor("--opencode-version", 2).stdout
        for heading in ("== Version ==", "== Config ==", "== Validator ==", "== Drift =="):
            self.assertIn(heading, out)


class ProblemTests(DoctorCase):
    def test_a_mixed_format_config_is_a_problem(self):
        mixed = dict(V1_SAMPLE, permissions=[])
        self.config.write_text(json.dumps(mixed) + "\n")
        result = self.doctor("--opencode-version", 2)
        self.assertEqual(result.returncode, 1, result.stdout + result.stderr)
        self.assertIn("config format: mixed", result.stdout)
        self.assertIn("OC-11", result.stdout)
        self.assertNotIn("healthy", result.stdout)

    def test_a_v1_config_under_a_v2_target_is_reported_but_not_a_failure(self):
        self.config.write_text(json.dumps(V1_SAMPLE) + "\n")
        result = self.doctor("--opencode-version", 2)
        self.assertEqual(result.returncode, 0, result.stdout + result.stderr)
        self.assertIn("OC-12", result.stdout)
        self.assertIn("healthy", result.stdout)

    def test_a_v2_config_under_a_v1_target_is_reported_but_not_a_failure(self):
        self.config.write_text(json.dumps(V2_SAMPLE) + "\n")
        result = self.doctor("--opencode-version", 1)
        self.assertEqual(result.returncode, 0, result.stdout + result.stderr)
        self.assertIn("OC-12", result.stdout)

    def test_invalid_json_is_a_failure(self):
        self.config.write_text("{not json")
        result = self.doctor("--opencode-version", 2)
        self.assertEqual(result.returncode, 1, result.stdout + result.stderr)
        self.assertIn("OC-10", result.stdout)

    def test_a_hand_edited_generated_file_is_drift(self):
        self.generate(2)
        agent = self.root / ".opencode" / "agents" / "helper.md"
        agent.write_text(agent.read_text() + "\nHand edit.\n")
        result = self.doctor("--opencode-version", 2)
        self.assertEqual(result.returncode, 1, result.stdout + result.stderr)
        self.assertIn("GENERATED_EDITED", result.stdout)
        self.assertNotIn("healthy", result.stdout)

    def test_a_changed_source_is_drift(self):
        plugin = self.generate(2)
        source = plugin / "agents" / "helper.md"
        source.write_text(source.read_text() + "\nChanged upstream.\n")
        result = self.doctor("--opencode-version", 2)
        self.assertEqual(result.returncode, 1, result.stdout + result.stderr)
        self.assertIn("CANONICAL_CHANGED", result.stdout)

    def test_a_version_switch_is_drift(self):
        self.generate(1)
        result = self.doctor("--opencode-version", 2)
        self.assertEqual(result.returncode, 1, result.stdout + result.stderr)
        self.assertIn("VERSION_CHANGED", result.stdout)

    def test_generated_files_in_the_manifest_are_run_through_the_validator(self):
        self.generate(2)
        agent = self.root / ".opencode" / "agents" / "helper.md"
        text = agent.read_text()
        agent.write_text(text.replace("---\n", "---\ncolor: magenta\n", 1))
        result = self.doctor("--opencode-version", 2)
        self.assertEqual(result.returncode, 1, result.stdout + result.stderr)
        self.assertIn("OC-15", result.stdout)
        self.assertIn("helper.md", result.stdout)

    def test_the_summary_counts_the_problems(self):
        self.generate(2)
        agent = self.root / ".opencode" / "agents" / "helper.md"
        agent.write_text(agent.read_text() + "\nHand edit.\n")
        result = self.doctor("--opencode-version", 2)
        self.assertIn("1 problem(s) found", result.stdout)

    def test_two_drifted_files_are_two_problems(self):
        self.generate(2)
        for rel in (".opencode/agents/helper.md", ".opencode/commands/run.md"):
            path = self.root / rel
            path.write_text(path.read_text() + "\nHand edit.\n")
        result = self.doctor("--opencode-version", 2)
        self.assertIn("2 problem(s) found", result.stdout)


class EdgeTests(DoctorCase):
    def test_a_missing_config_is_noted_and_the_rest_still_runs(self):
        result = self.doctor("--opencode-version", 2)
        self.assertEqual(result.returncode, 0, result.stdout + result.stderr)
        self.assertIn("not found", result.stdout)
        self.assertIn("first run", result.stdout)

    def test_the_default_config_path_is_opencode_json_in_the_working_directory(self):
        (self.root / "opencode.json").write_text(json.dumps(V1_SAMPLE) + "\n")
        result = self.doctor("--opencode-version", 1, config=False)
        self.assertEqual(result.returncode, 0, result.stdout + result.stderr)
        self.assertIn("config format: v1", result.stdout)

    def test_a_bad_version_is_a_usage_error(self):
        result = self.doctor("--opencode-version", 3)
        self.assertEqual(result.returncode, 2)
        self.assertIn("1 or 2", result.stderr)

    def test_a_broken_manifest_is_a_usage_error(self):
        (self.root / ".opencode-sync").mkdir()
        (self.root / ".opencode-sync" / "manifest.json").write_text("{nope")
        result = self.doctor("--opencode-version", 2)
        self.assertEqual(result.returncode, 2)

    def test_it_writes_nothing(self):
        self.generate(2)
        agent = self.root / ".opencode" / "agents" / "helper.md"
        agent.write_text(agent.read_text() + "\nHand edit.\n")
        before = self.tree()
        self.doctor("--opencode-version", 2)
        self.doctor("--opencode-version", 1)
        self.assertEqual(self.tree(), before)

    def test_a_custom_manifest_path_is_honoured(self):
        self.generate(2)
        moved = self.root / "elsewhere.json"
        shutil.copy(self.root / ".opencode-sync" / "manifest.json", moved)
        shutil.rmtree(self.root / ".opencode-sync")
        result = self.doctor("--opencode-version", 2, "--manifest", moved)
        self.assertEqual(result.returncode, 0, result.stdout + result.stderr)
        self.assertIn("in sync", result.stdout)


class ReuseTests(unittest.TestCase):
    """The doctor joins the existing checks. A second copy of any of them would drift from the original."""

    def test_doctor_defines_none_of_the_logic_it_reports_on(self):
        source = DOCTOR.read_text()
        for owned_elsewhere in ("def config_format", "def sha256_file", "def classify", "def parse_major",
                                "def resolve_version", "def rules_config", "def cmd_check", "hashlib"):
            with self.subTest(name=owned_elsewhere):
                # Whole names only: a helper called config_format_of is not a second config_format.
                self.assertNotRegex(source, rf"\b{re.escape(owned_elsewhere)}\b")

    def test_skill_md_lists_doctor_as_a_mode(self):
        skill = (SCRIPT_DIR.parent / "SKILL.md").read_text()
        self.assertIn("## Mode F: Doctor", skill)
        self.assertIn("scripts/doctor.py", skill)
        self.assertIn("six modes", skill)
        self.assertIn("Doctor", skill.split("## Phase 1: Mode Selection")[0])  # the task chain names it too

    def test_doctor_imports_the_three_modules(self):
        source = DOCTOR.read_text()
        for module in ("opencode_version", "validate_dual", "check_drift"):
            with self.subTest(module=module):
                self.assertRegex(source, rf"(?m)^import {module}\b")


if __name__ == "__main__":
    unittest.main()
