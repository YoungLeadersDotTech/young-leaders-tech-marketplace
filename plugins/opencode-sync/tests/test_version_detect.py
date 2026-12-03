"""Tests for opencode_version: which OpenCode major version a run targets.

Resolution order (AC-4, amended at the Phase 2 gate): explicit flag, then a
repo-level setting in .opencode-sync/config.json, then the version recorded in
the manifest, then the local binary, then v1. A missing binary warns and falls
back to v1.
"""

import json
import sys
import tempfile
import unittest
from pathlib import Path


SCRIPT_DIR = Path(__file__).resolve().parents[1] / "skills" / "opencode-sync" / "scripts"
sys.path.insert(0, str(SCRIPT_DIR))

import opencode_version as ov  # noqa: E402


def no_binary(_cmd):
    raise FileNotFoundError("opencode")


def binary_says(text):
    return lambda _cmd: text


class ParseMajorTests(unittest.TestCase):
    def test_accepts_plain_majors_and_full_versions(self):
        self.assertEqual(ov.parse_major("1"), 1)
        self.assertEqual(ov.parse_major("2"), 2)
        self.assertEqual(ov.parse_major(2), 2)
        self.assertEqual(ov.parse_major("1.19.6"), 1)
        self.assertEqual(ov.parse_major("2.4.4"), 2)
        self.assertEqual(ov.parse_major("v2.4.4"), 2)

    def test_rejects_unsupported_values_with_a_clear_message(self):
        for bad in ("3", "0", "two", "", "2.x.y.z.1", None, 3, True):
            with self.subTest(bad=bad):
                with self.assertRaises(ValueError) as ctx:
                    ov.parse_major(bad)
                self.assertIn("1 or 2", str(ctx.exception))


class ProbeBinaryTests(unittest.TestCase):
    def test_reads_the_version_the_binary_prints(self):
        self.assertEqual(ov.probe_binary(runner=binary_says("2.4.4\n")), "2.4.4")
        self.assertEqual(ov.probe_binary(runner=binary_says("opencode 1.19.6\n")), "1.19.6")

    def test_missing_binary_returns_none(self):
        self.assertIsNone(ov.probe_binary(runner=no_binary))

    def test_unreadable_output_returns_none(self):
        self.assertIsNone(ov.probe_binary(runner=binary_says("command not found\n")))


class ResolveVersionTests(unittest.TestCase):
    def setUp(self):
        self._td = tempfile.TemporaryDirectory()
        self.root = Path(self._td.name)
        self.manifest = self.root / "manifest.json"
        self.config = self.root / "config.json"

    def tearDown(self):
        self._td.cleanup()

    def resolve(self, **kw):
        kw.setdefault("manifest_path", self.manifest)
        kw.setdefault("config_path", self.config)
        kw.setdefault("runner", no_binary)
        return ov.resolve_version(**kw)

    def test_flag_wins_over_everything(self):
        self.manifest.write_text(json.dumps({"opencode_version": 1}))
        self.config.write_text(json.dumps({"opencode_version": 1}))
        result = self.resolve(flag="2", runner=binary_says("1.19.6"))
        self.assertEqual((result.major, result.source), (2, "flag"))
        self.assertEqual(result.warnings, [])

    def test_repo_setting_beats_the_manifest(self):
        # The setting is something a person wrote on purpose; the manifest only records
        # what was last generated. Every generator run writes the manifest, so with the
        # manifest first, editing the setting would do nothing once a repo had generated v1.
        self.manifest.write_text(json.dumps({"opencode_version": 1}))
        self.config.write_text(json.dumps({"opencode_version": 2}))
        result = self.resolve(runner=binary_says("1.19.6"))
        self.assertEqual((result.major, result.source), (2, "repo-setting"))

    def test_repo_setting_beats_the_manifest_in_the_other_direction_too(self):
        self.manifest.write_text(json.dumps({"opencode_version": 2}))
        self.config.write_text(json.dumps({"opencode_version": 1}))
        result = self.resolve(use_binary=False)
        self.assertEqual((result.major, result.source), (1, "repo-setting"))

    def test_manifest_beats_the_binary_when_there_is_no_repo_setting(self):
        self.manifest.write_text(json.dumps({"opencode_version": 2}))
        result = self.resolve(runner=binary_says("1.19.6"))
        self.assertEqual((result.major, result.source), (2, "manifest"))

    def test_manifest_is_used_by_generators_that_skip_the_binary(self):
        self.manifest.write_text(json.dumps({"opencode_version": 2}))
        result = self.resolve(runner=binary_says("1.19.6"), use_binary=False)
        self.assertEqual((result.major, result.source), (2, "manifest"))

    def test_repo_setting_beats_binary(self):
        self.config.write_text(json.dumps({"opencode_version": 2}))
        result = self.resolve(runner=binary_says("1.19.6"))
        self.assertEqual((result.major, result.source), (2, "repo-setting"))

    def test_binary_used_when_nothing_else_is_set(self):
        result = self.resolve(runner=binary_says("2.4.4\n"))
        self.assertEqual((result.major, result.source), (2, "binary"))
        self.assertEqual(result.warnings, [])

    def test_missing_binary_warns_and_falls_back_to_v1(self):
        result = self.resolve()
        self.assertEqual((result.major, result.source), (1, "default"))
        self.assertEqual(len(result.warnings), 1)
        self.assertIn("opencode", result.warnings[0])
        self.assertIn("v1", result.warnings[0])

    def test_unreadable_binary_output_also_warns_and_defaults(self):
        result = self.resolve(runner=binary_says("garbage"))
        self.assertEqual((result.major, result.source), (1, "default"))
        self.assertEqual(len(result.warnings), 1)

    def test_old_manifest_without_a_version_field_is_skipped(self):
        self.manifest.write_text(json.dumps({"version": 1, "generated": {}}))
        result = self.resolve(runner=binary_says("2.4.4"))
        self.assertEqual((result.major, result.source), (2, "binary"))

    def test_bad_flag_raises(self):
        with self.assertRaises(ValueError):
            self.resolve(flag="3")

    def test_bad_value_in_a_file_raises_and_names_the_file(self):
        self.config.write_text(json.dumps({"opencode_version": 3}))
        with self.assertRaises(ValueError) as ctx:
            self.resolve()
        self.assertIn(str(self.config), str(ctx.exception))

    def test_invalid_json_in_a_file_raises_and_names_the_file(self):
        self.manifest.write_text("{not json")
        with self.assertRaises(ValueError) as ctx:
            self.resolve()
        self.assertIn(str(self.manifest), str(ctx.exception))

    def test_missing_files_are_fine(self):
        result = self.resolve(runner=binary_says("1.19.6"))
        self.assertEqual((result.major, result.source), (1, "binary"))

    def test_generators_can_skip_the_binary_probe(self):
        # Generation stays on v1 unless v2 is chosen explicitly (T-04 decision (a)),
        # so a machine that happens to run v2 does not change what gets written.
        result = self.resolve(runner=binary_says("2.4.4"), use_binary=False)
        self.assertEqual((result.major, result.source), (1, "default"))
        self.assertEqual(result.warnings, [])

    def test_skipping_the_probe_still_honours_flag_manifest_and_config(self):
        self.config.write_text(json.dumps({"opencode_version": 2}))
        result = self.resolve(runner=binary_says("1.19.6"), use_binary=False)
        self.assertEqual((result.major, result.source), (2, "repo-setting"))

    def test_describe_gives_a_one_line_report(self):
        result = self.resolve(flag="2")
        self.assertEqual(result.describe(), "OpenCode target: v2 (from flag)")


if __name__ == "__main__":
    unittest.main()
