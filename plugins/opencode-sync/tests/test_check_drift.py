"""Tests for check_drift.py across OpenCode versions (AC-5).

The manifest records the OpenCode version the files were generated for. Drift
reports a version mismatch as its own class instead of as a hand edit, finds the
same agent or command name in both the old and new folders, never probes the
binary, and keeps loading manifests written before versions were recorded.
"""

import hashlib
import json
import os
import subprocess
import sys
import tempfile
import unittest
from pathlib import Path


HERE = Path(__file__).resolve().parent
SCRIPT = HERE.parent / "skills" / "opencode-sync" / "scripts" / "check_drift.py"


def sha(text):
    return hashlib.sha256(text.encode("utf-8")).hexdigest()


class DriftCase(unittest.TestCase):
    def setUp(self):
        self._td = tempfile.TemporaryDirectory()
        self.root = Path(self._td.name).resolve()
        (self.root / "home").mkdir()

    def tearDown(self):
        self._td.cleanup()

    def write(self, rel, text):
        p = self.root / rel
        p.parent.mkdir(parents=True, exist_ok=True)
        p.write_text(text)
        return p

    def track(self, source_rel, generated_rel, version="unset", source="source text\n", generated="generated text\n"):
        """Write a source and its generated file, and a manifest that matches both."""
        self.write(source_rel, source)
        self.write(generated_rel, generated)
        manifest_path = self.root / ".opencode-sync" / "manifest.json"
        manifest = json.loads(manifest_path.read_text()) if manifest_path.exists() else {"version": 1, "generated": {}}
        manifest["generated"][generated_rel] = {
            "source": source_rel,
            "source_sha256": sha(source),
            "generated_sha256": sha(generated),
            "generated_at": "2026-12-03T00:00:00Z",
            "warnings": [],
        }
        if version != "unset":
            manifest["opencode_version"] = version
        manifest_path.parent.mkdir(exist_ok=True)
        manifest_path.write_text(json.dumps(manifest, indent=2) + "\n")

    def set_config(self, data):
        self.write(".opencode-sync/config.json", json.dumps(data))

    def run_cli(self, *args, path_dirs=None):
        env = dict(os.environ, HOME=str(self.root / "home"))
        env["PATH"] = os.pathsep.join([str(d) for d in (path_dirs or [])] + ["/usr/bin", "/bin"])
        return subprocess.run(
            [sys.executable, str(SCRIPT), *[str(a) for a in args]],
            cwd=str(self.root), env=env, capture_output=True, text=True,
        )

    def stub_binary(self, version):
        d = self.root / "bin"
        d.mkdir(exist_ok=True)
        exe = d / "opencode"
        exe.write_text(f"#!/bin/sh\necho {version}\n")
        exe.chmod(0o755)
        return d


class VersionHeaderTests(DriftCase):
    def test_a_manifest_with_a_version_reports_it(self):
        self.track("src/helper.md", ".opencode/agents/helper.md", version=2)
        r = self.run_cli("--check")
        self.assertEqual(r.returncode, 0, r.stdout + r.stderr)
        self.assertIn("OpenCode version: v2 (recorded in manifest)", r.stdout)

    def test_a_legacy_manifest_without_a_version_still_loads_and_is_assumed_v1(self):
        self.track("src/helper.md", ".opencode/agent/helper.md")
        r = self.run_cli("--check")
        self.assertEqual(r.returncode, 0, r.stdout + r.stderr)
        self.assertIn("OpenCode version: v1 (manifest records no version, assumed v1)", r.stdout)
        self.assertIn("in sync: 1 tracked file(s)", r.stdout)

    def test_existing_per_file_lines_keep_their_shape(self):
        self.track("src/helper.md", ".opencode/agent/helper.md", version=1)
        r = self.run_cli("--check")
        self.assertIn("OK   OK                 .opencode/agent/helper.md", r.stdout)

    def test_first_run_with_no_manifest_is_unchanged(self):
        r = self.run_cli("--check")
        self.assertEqual(r.returncode, 0)
        self.assertIn("first run", r.stdout)

    def test_a_bad_version_flag_is_rejected(self):
        self.track("src/helper.md", ".opencode/agents/helper.md", version=2)
        r = self.run_cli("--check", "--opencode-version", "3")
        self.assertEqual(r.returncode, 2)
        self.assertIn("1 or 2", r.stderr)

    def test_a_bad_version_in_the_config_file_is_rejected_and_names_the_file(self):
        self.track("src/helper.md", ".opencode/agents/helper.md", version=2)
        self.set_config({"opencode_version": "banana"})
        r = self.run_cli("--check")
        self.assertEqual(r.returncode, 2)
        self.assertIn("config.json", r.stderr)


class VersionChangeTests(DriftCase):
    def test_the_flag_against_an_older_manifest_is_a_version_change_not_a_hand_edit(self):
        self.track("src/helper.md", ".opencode/agent/helper.md", version=1)
        r = self.run_cli("--check", "--opencode-version", "2")
        self.assertEqual(r.returncode, 1, r.stdout)
        self.assertIn("VERSION_CHANGED", r.stdout)
        self.assertNotIn("GENERATED_EDITED", r.stdout)
        self.assertNotIn("CANONICAL_CHANGED", r.stdout)
        self.assertIn("OpenCode target: v2 (from flag); manifest was written for v1", r.stdout)
        self.assertIn("--opencode-version 2", r.stdout)

    def test_every_present_file_is_reported_once_each(self):
        self.track("src/a.md", ".opencode/agent/a.md", version=1)
        self.track("src/b.md", ".opencode/agent/b.md", version=1)
        r = self.run_cli("--check", "--opencode-version", "2")
        self.assertEqual(sum(1 for ln in r.stdout.splitlines() if ln.startswith("DRIFT VERSION_CHANGED")), 2)
        self.assertIn("DRIFT: 2 of 2 tracked file(s) out of sync", r.stdout)

    def test_the_repo_setting_against_an_older_manifest_is_a_version_change(self):
        self.track("src/helper.md", ".opencode/agent/helper.md", version=1)
        self.set_config({"opencode_version": 2})
        r = self.run_cli("--check")
        self.assertEqual(r.returncode, 1, r.stdout)
        self.assertIn("VERSION_CHANGED", r.stdout)
        self.assertIn("OpenCode target: v2 (from repo-setting); manifest was written for v1", r.stdout)

    def test_the_flag_beats_the_repo_setting(self):
        self.track("src/helper.md", ".opencode/agent/helper.md", version=1)
        self.set_config({"opencode_version": 2})
        r = self.run_cli("--check", "--opencode-version", "1")
        self.assertEqual(r.returncode, 0, r.stdout)
        self.assertNotIn("VERSION_CHANGED", r.stdout)

    def test_a_matching_flag_changes_nothing(self):
        self.track("src/helper.md", ".opencode/agents/helper.md", version=2)
        r = self.run_cli("--check", "--opencode-version", "2")
        self.assertEqual(r.returncode, 0, r.stdout)

    def test_a_legacy_manifest_against_a_v2_flag_is_a_version_change_from_v1(self):
        self.track("src/helper.md", ".opencode/agent/helper.md")
        r = self.run_cli("--check", "--opencode-version", "2")
        self.assertEqual(r.returncode, 1, r.stdout)
        self.assertIn("VERSION_CHANGED", r.stdout)
        self.assertIn("manifest was written for v1", r.stdout)

    def test_going_back_from_v2_to_v1_is_also_a_version_change(self):
        self.track("src/helper.md", ".opencode/agents/helper.md", version=2)
        r = self.run_cli("--check", "--opencode-version", "1")
        self.assertEqual(r.returncode, 1, r.stdout)
        self.assertIn("manifest was written for v2", r.stdout)

    def test_a_version_change_on_a_hand_edited_file_says_so_but_is_still_a_version_change(self):
        self.track("src/helper.md", ".opencode/agent/helper.md", version=1)
        (self.root / ".opencode/agent/helper.md").write_text("edited by hand\n")
        r = self.run_cli("--check", "--opencode-version", "2")
        self.assertIn("VERSION_CHANGED", r.stdout)
        self.assertNotIn("GENERATED_EDITED", r.stdout)
        self.assertIn("also hand-edited", r.stdout)
        self.assertIn("back-port", r.stdout)

    def test_missing_and_source_missing_outrank_a_version_change(self):
        self.track("src/gone.md", ".opencode/agent/gone.md", version=1)
        self.track("src/orphan.md", ".opencode/agent/orphan.md", version=1)
        (self.root / ".opencode/agent/gone.md").unlink()
        (self.root / "src/orphan.md").unlink()
        r = self.run_cli("--check", "--opencode-version", "2")
        self.assertIn("MISSING", r.stdout)
        self.assertIn("SOURCE_MISSING", r.stdout)
        self.assertNotIn("VERSION_CHANGED", r.stdout)

    def test_without_a_version_change_hand_edits_are_still_hand_edits(self):
        self.track("src/helper.md", ".opencode/agents/helper.md", version=2)
        (self.root / ".opencode/agents/helper.md").write_text("edited by hand\n")
        r = self.run_cli("--check")
        self.assertIn("GENERATED_EDITED", r.stdout)
        self.assertNotIn("VERSION_CHANGED", r.stdout)

    def test_a_source_change_is_still_a_source_change(self):
        self.track("src/helper.md", ".opencode/agents/helper.md", version=2)
        (self.root / "src/helper.md").write_text("new source\n")
        r = self.run_cli("--check")
        self.assertIn("CANONICAL_CHANGED", r.stdout)

    def test_the_binary_is_never_probed(self):
        self.track("src/helper.md", ".opencode/agent/helper.md")
        r = self.run_cli("--check", path_dirs=[self.stub_binary("2.4.4")])
        self.assertEqual(r.returncode, 0, r.stdout + r.stderr)
        self.assertNotIn("VERSION_CHANGED", r.stdout)
        self.assertNotIn("from binary", r.stdout)


class DuplicateTests(DriftCase):
    def test_the_same_agent_in_both_folders_is_drift(self):
        self.track("src/helper.md", ".opencode/agents/helper.md", version=2)
        self.write(".opencode/agent/helper.md", "stale v1 copy\n")
        r = self.run_cli("--check")
        self.assertEqual(r.returncode, 1, r.stdout)
        self.assertIn("DUPLICATE_ID", r.stdout)
        self.assertIn(".opencode/agents/helper.md", r.stdout)
        self.assertIn(".opencode/agent/helper.md", r.stdout)

    def test_the_same_command_in_both_folders_is_drift(self):
        self.track("src/run.md", ".opencode/commands/run.md", version=2)
        self.write(".opencode/command/run.md", "stale v1 copy\n")
        r = self.run_cli("--check")
        self.assertEqual(r.returncode, 1, r.stdout)
        self.assertIn("DUPLICATE_ID", r.stdout)

    def test_a_pair_where_both_are_tracked_is_reported_once(self):
        self.track("src/helper.md", ".opencode/agents/helper.md", version=2)
        self.track("src/helper.md", ".opencode/agent/helper.md", version=2)
        r = self.run_cli("--check")
        self.assertEqual(r.returncode, 1, r.stdout)
        self.assertEqual(r.stdout.count("DUPLICATE_ID"), 1, r.stdout)

    def test_different_names_in_the_two_folders_are_fine(self):
        self.track("src/helper.md", ".opencode/agents/helper.md", version=2)
        self.write(".opencode/agent/other.md", "unrelated\n")
        r = self.run_cli("--check")
        self.assertEqual(r.returncode, 0, r.stdout)
        self.assertNotIn("DUPLICATE_ID", r.stdout)

    def test_a_single_folder_is_fine(self):
        self.track("src/helper.md", ".opencode/agent/helper.md", version=1)
        r = self.run_cli("--check")
        self.assertEqual(r.returncode, 0, r.stdout)

    def test_agents_and_commands_with_the_same_name_do_not_clash(self):
        self.track("src/x.md", ".opencode/agents/x.md", version=2)
        self.track("src/x-cmd.md", ".opencode/commands/x.md", version=2)
        r = self.run_cli("--check")
        self.assertEqual(r.returncode, 0, r.stdout)
        self.assertNotIn("DUPLICATE_ID", r.stdout)

    def test_a_custom_out_dir_pair_is_still_checked(self):
        self.track("src/helper.md", "out/agents/helper.md", version=2)
        self.write("out/agent/helper.md", "not ours\n")
        r = self.run_cli("--check")
        # Any sibling agent/agents pair is OpenCode's layout, wherever --out-dir put it.
        self.assertIn("DUPLICATE_ID", r.stdout)


class UpdateTests(DriftCase):
    def test_update_keeps_the_recorded_version(self):
        self.track("src/helper.md", ".opencode/agents/helper.md", version=2)
        (self.root / ".opencode/agents/helper.md").write_text("blessed hand edit\n")
        r = self.run_cli("--update")
        self.assertEqual(r.returncode, 0, r.stdout + r.stderr)
        manifest = json.loads((self.root / ".opencode-sync/manifest.json").read_text())
        self.assertEqual(manifest["opencode_version"], 2)
        self.assertEqual(manifest["generated"][".opencode/agents/helper.md"]["generated_sha256"], sha("blessed hand edit\n"))

    def test_update_does_not_add_a_version_to_a_legacy_manifest(self):
        self.track("src/helper.md", ".opencode/agent/helper.md")
        self.run_cli("--update")
        manifest = json.loads((self.root / ".opencode-sync/manifest.json").read_text())
        self.assertNotIn("opencode_version", manifest)

    def test_update_refuses_the_version_flag(self):
        self.track("src/helper.md", ".opencode/agent/helper.md", version=1)
        before = (self.root / ".opencode-sync/manifest.json").read_bytes()
        r = self.run_cli("--update", "--opencode-version", "2")
        self.assertEqual(r.returncode, 2)
        self.assertIn("regenerate", r.stderr)
        self.assertEqual((self.root / ".opencode-sync/manifest.json").read_bytes(), before)


if __name__ == "__main__":
    unittest.main()
