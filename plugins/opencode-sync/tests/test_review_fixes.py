"""Fixes from the pre-PR code review of the OpenCode 2 branch.

Each test was written to fail first: the V1 to V2 converter must never leave a file in a mix of formats
or widen access, it must say what it drops, and a config that is not a JSON object is a usage error.
"""

import json
import os
import shutil
import subprocess
import sys
import tempfile
import unittest
from pathlib import Path


HERE = Path(__file__).resolve().parent
SCRIPT_DIR = HERE.parent / "skills" / "opencode-sync" / "scripts"
PLUGIN_A = HERE / "fixtures" / "golden" / "plugin-a"
sys.path.insert(0, str(SCRIPT_DIR))

import ingest_source  # noqa: E402


def effective(rules, action, resource="*"):
    """Last matching rule wins, as in OpenCode 2."""
    decided = None
    for rule in rules:
        if rule["action"] == action and rule["resource"] in (resource, "*"):
            decided = rule["effect"]
    return decided


class StringPermissionShorthandTests(unittest.TestCase):
    """A V1 `permission` that is a plain string has no safe V2 form, so it is refused rather than left behind."""

    V1_STRING = {"skills": {"paths": ["a"]}, "permission": "allow"}

    def test_converting_it_is_refused_and_says_to_convert_by_hand(self):
        action, message = ingest_source.check_write(self.V1_STRING, 2, convert=True)
        self.assertEqual(action, "refuse")
        self.assertIn("permission", message)
        self.assertIn("by hand", message)

    def test_a_map_permission_still_converts(self):
        cfg = {"skills": {"paths": ["a"]}, "permission": {"skill": {"*": "allow"}}}
        self.assertEqual(ingest_source.check_write(cfg, 2, convert=True)[0], "convert")

    def test_writing_v1_into_it_is_still_fine(self):
        self.assertEqual(ingest_source.check_write(self.V1_STRING, 1, convert=False)[0], "ok")

    def test_the_converter_never_returns_a_mixed_file_for_it(self):
        out, notes = ingest_source.config_to_v2(dict(self.V1_STRING))
        self.assertNotEqual(ingest_source.config_format(out), "mixed", out)
        self.assertTrue(any("permission" in n for n in notes), notes)


class PermissionNeverWidensTests(unittest.TestCase):
    def rules(self, permission):
        return ingest_source.permission_to_rules(permission)[0]

    def test_edit_deny_then_write_allow_stays_denied(self):
        rules = self.rules({"edit": "deny", "write": "allow"})
        self.assertEqual(effective(rules, "edit"), "deny")

    def test_write_allow_then_edit_deny_stays_denied(self):
        rules = self.rules({"write": "allow", "edit": "deny"})
        self.assertEqual(effective(rules, "edit"), "deny")

    def test_agreeing_rules_are_all_kept(self):
        rules = self.rules({"edit": "allow", "write": "allow"})
        self.assertEqual(effective(rules, "edit"), "allow")

    def test_the_conflict_is_still_reported(self):
        _rules, notes = ingest_source.permission_to_rules({"edit": "deny", "write": "allow"})
        self.assertTrue(any("write" in n and "edit" in n for n in notes), notes)

    def test_an_ask_is_not_widened_by_an_allow(self):
        rules = self.rules({"edit": "ask", "write": "allow"})
        self.assertEqual(effective(rules, "edit"), "ask")


class DroppedFieldsAreReportedTests(unittest.TestCase):
    def test_a_non_object_mcp_entry_is_reported_by_name(self):
        _out, notes = ingest_source.config_to_v2({"mcp": {"foo": False, "s": {"command": ["x"]}}})
        self.assertTrue(any("foo" in n for n in notes), notes)

    def test_an_unknown_key_in_a_v1_skills_object_is_reported(self):
        _out, notes = ingest_source.config_to_v2({"skills": {"paths": ["a"], "extra": 1}})
        self.assertTrue(any("extra" in n for n in notes), notes)

    def test_nothing_is_reported_when_nothing_is_dropped(self):
        _out, notes = ingest_source.config_to_v2(
            {"skills": {"paths": ["a"], "urls": ["https://x.test/"]}, "mcp": {"s": {"command": ["x"]}}}
        )
        self.assertEqual(notes, [])


class NotAnObjectConfigTests(unittest.TestCase):
    def setUp(self):
        self._td = tempfile.TemporaryDirectory()
        self.root = Path(self._td.name).resolve()
        self.plugin = self.root / "plugin-a"
        shutil.copytree(PLUGIN_A, self.plugin)
        home = self.root / "home"
        home.mkdir()
        self.env = dict(os.environ, HOME=str(home))
        self.config = self.root / "out" / "opencode.json"
        self.config.parent.mkdir()

    def tearDown(self):
        self._td.cleanup()

    def run_cli(self, *extra):
        return subprocess.run(
            [sys.executable, str(SCRIPT_DIR / "ingest_source.py"), str(self.plugin), "--local-path", str(self.plugin),
             "--config-target", "project", "--opencode-json", str(self.config)] + list(extra),
            cwd=str(self.root), env=self.env, capture_output=True, text=True,
        )

    def test_a_list_at_the_top_level_is_a_usage_error_not_a_traceback(self):
        self.config.write_text("[]")
        for extra in ((), ("--apply",)):
            with self.subTest(extra=extra):
                result = self.run_cli(*extra)
                self.assertEqual(result.returncode, 2, result.stdout + result.stderr)
                self.assertNotIn("Traceback", result.stderr)
                self.assertIn("opencode.json", result.stderr)
        self.assertEqual(self.config.read_text(), "[]")


if __name__ == "__main__":
    unittest.main()
