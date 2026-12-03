"""Tests for ingest_source.py writing OpenCode config in one format (AC-2).

Fragments are built V1-shaped, so v1 output is unchanged by construction (and
frozen by test_golden_v1.py). For v2 they pass through config_to_v2, the same
converter that --convert-config applies to an existing file. A config file must
never end up with V1 and V2 fields mixed, so a write that would mix them is
refused before anything is written.
"""

import copy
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


V1_SAMPLE = {
    "$schema": "https://opencode.ai/config.json",
    "theme": "dark",
    "skills": {"paths": ["../keep"], "urls": ["https://example.test/skills/"]},
    "permission": {"skill": {"*": "allow", "ref-skill": "deny"}},
    "mcp": {"old": {"type": "remote", "url": "https://example.test/mcp", "enabled": True}},
}

V2_SAMPLE = {
    "$schema": "https://opencode.ai/config.json",
    "skills": ["../keep"],
    "permissions": [{"action": "skill", "resource": "*", "effect": "allow"}],
    "mcp": {"servers": {"old": {"type": "remote", "url": "https://example.test/mcp", "disabled": False}}},
}


class ServerToV2Tests(unittest.TestCase):
    def test_enabled_becomes_inverse_disabled(self):
        on = ingest_source.server_to_v2({"type": "local", "command": ["npx", "x"], "enabled": True})
        off = ingest_source.server_to_v2({"type": "local", "command": ["npx", "x"], "enabled": False})
        self.assertEqual(on, {"type": "local", "command": ["npx", "x"], "disabled": False})
        self.assertIs(off["disabled"], True)
        self.assertNotIn("enabled", off)

    def test_single_timeout_splits_into_catalog_and_execution(self):
        out = ingest_source.server_to_v2({"type": "remote", "url": "https://x", "enabled": True, "timeout": 30000})
        self.assertEqual(out["timeout"], {"catalog": 30000, "execution": 30000})

    def test_oauth_fields_become_snake_case(self):
        out = ingest_source.server_to_v2({
            "type": "remote", "url": "https://x", "enabled": True,
            "oauth": {"clientId": "a", "clientSecret": "b", "callbackPort": 1, "redirectUri": "u", "scope": "s"},
        })
        self.assertEqual(
            out["oauth"],
            {"client_id": "a", "client_secret": "b", "callback_port": 1, "redirect_uri": "u", "scope": "s"},
        )

    def test_input_is_not_mutated(self):
        src = {"type": "local", "command": ["x"], "enabled": True, "timeout": 5}
        before = copy.deepcopy(src)
        ingest_source.server_to_v2(src)
        self.assertEqual(src, before)

    def test_v1_helper_is_unchanged(self):
        out = ingest_source.to_opencode_mcp({"x": {"command": "npx", "args": ["-y", "p"]}})
        self.assertEqual(out, {"x": {"type": "local", "command": ["npx", "-y", "p"], "enabled": True}})


class ConfigToV2Tests(unittest.TestCase):
    def convert(self, cfg):
        return ingest_source.config_to_v2(copy.deepcopy(cfg))

    def test_skills_paths_and_urls_become_one_ordered_array(self):
        out, _ = self.convert(V1_SAMPLE)
        self.assertEqual(out["skills"], ["../keep", "https://example.test/skills/"])

    def test_skill_permissions_become_ordered_rules_with_the_deny_last(self):
        out, _ = self.convert(V1_SAMPLE)
        self.assertEqual(
            out["permissions"],
            [
                {"action": "skill", "resource": "*", "effect": "allow"},
                {"action": "skill", "resource": "ref-skill", "effect": "deny"},
            ],
        )
        self.assertNotIn("permission", out)

    def test_other_tool_permissions_use_v2_action_names(self):
        out, _ = self.convert({"permission": {"bash": {"git push *": "ask"}, "edit": "allow", "task": "deny"}})
        self.assertEqual(
            out["permissions"],
            [
                {"action": "shell", "resource": "git push *", "effect": "ask"},
                {"action": "edit", "resource": "*", "effect": "allow"},
                {"action": "subagent", "resource": "*", "effect": "deny"},
            ],
        )

    def test_edit_and_write_with_different_effects_warn(self):
        _, notes = self.convert({"permission": {"edit": "allow", "write": "deny"}})
        self.assertTrue(any("edit" in n and "write" in n for n in notes), notes)

    def test_mcp_servers_move_under_servers_in_v2_shape(self):
        out, _ = self.convert(V1_SAMPLE)
        self.assertEqual(
            out["mcp"],
            {"servers": {"old": {"type": "remote", "url": "https://example.test/mcp", "disabled": False}}},
        )

    def test_unrelated_keys_are_kept_and_v1_only_keys_are_reported(self):
        cfg = dict(V1_SAMPLE, plugin=["x"], agent={"a": {"prompt": "p"}}, instructions=["AGENTS.md"])
        out, notes = self.convert(cfg)
        self.assertEqual(out["theme"], "dark")
        self.assertEqual(out["instructions"], ["AGENTS.md"])
        self.assertEqual(out["plugin"], ["x"])
        self.assertEqual(out["agent"], {"a": {"prompt": "p"}})
        self.assertTrue(any("plugin" in n and "agent" in n for n in notes), notes)

    def test_already_v2_input_is_returned_unchanged(self):
        out, notes = self.convert(V2_SAMPLE)
        self.assertEqual(out, V2_SAMPLE)
        self.assertEqual(notes, [])


class ConfigFormatTests(unittest.TestCase):
    def test_detects_each_format(self):
        self.assertEqual(ingest_source.config_format({}), "empty")
        self.assertEqual(ingest_source.config_format({"$schema": "x", "theme": "dark", "instructions": []}), "empty")
        self.assertEqual(ingest_source.config_format(V1_SAMPLE), "v1")
        self.assertEqual(ingest_source.config_format(V2_SAMPLE), "v2")

    def test_any_single_marker_is_enough(self):
        self.assertEqual(ingest_source.config_format({"skills": {"paths": []}}), "v1")
        self.assertEqual(ingest_source.config_format({"permission": {"skill": {}}}), "v1")
        self.assertEqual(ingest_source.config_format({"mcp": {"x": {"type": "local"}}}), "v1")
        self.assertEqual(ingest_source.config_format({"skills": []}), "v2")
        self.assertEqual(ingest_source.config_format({"permissions": []}), "v2")
        self.assertEqual(ingest_source.config_format({"mcp": {"servers": {}}}), "v2")

    def test_both_kinds_of_marker_is_mixed(self):
        self.assertEqual(ingest_source.config_format({"skills": ["a"], "permission": {"skill": {}}}), "mixed")
        self.assertEqual(ingest_source.config_format(dict(V1_SAMPLE, permissions=[])), "mixed")


class MergeV2Tests(unittest.TestCase):
    FRAGMENT = {
        "skills": {"paths": ["../plugin-a"]},
        "permission": {"skill": {"*": "allow", "ref-skill": "deny"}},
        "mcp": {"golden-echo": {"type": "local", "command": ["npx", "x"], "enabled": True}},
    }

    def merge(self, existing):
        return ingest_source.merge_opencode(copy.deepcopy(existing), copy.deepcopy(self.FRAGMENT), 2)

    def test_writes_only_v2_fields(self):
        out = self.merge({})
        self.assertEqual(out["skills"], ["../plugin-a"])
        self.assertNotIn("permission", out)
        self.assertEqual(set(out["mcp"]), {"servers"})
        self.assertEqual(out["mcp"]["servers"]["golden-echo"]["disabled"], False)
        self.assertEqual(ingest_source.config_format(out), "v2")

    def test_keeps_unrelated_keys_and_existing_entries(self):
        out = self.merge(dict(V2_SAMPLE, theme="dark", plugins=[{"path": "./p"}]))
        self.assertEqual(out["theme"], "dark")
        self.assertEqual(out["plugins"], [{"path": "./p"}])
        self.assertEqual(out["skills"], ["../keep", "../plugin-a"])
        self.assertIn("old", out["mcp"]["servers"])
        self.assertIn("golden-echo", out["mcp"]["servers"])

    def test_skills_are_deduplicated(self):
        out = self.merge({"skills": ["../plugin-a"]})
        self.assertEqual(out["skills"], ["../plugin-a"])

    def test_existing_mcp_server_is_not_overwritten(self):
        mine = {"type": "local", "command": ["mine"], "disabled": True}
        out = self.merge({"mcp": {"servers": {"golden-echo": mine}}})
        self.assertEqual(out["mcp"]["servers"]["golden-echo"], mine)

    def test_allow_all_goes_before_existing_skill_rules_and_our_deny_goes_last(self):
        existing = {"permissions": [{"action": "skill", "resource": "user-denied", "effect": "deny"}]}
        rules = self.merge(existing)["permissions"]
        allow_all = {"action": "skill", "resource": "*", "effect": "allow"}
        user_deny = {"action": "skill", "resource": "user-denied", "effect": "deny"}
        ours = {"action": "skill", "resource": "ref-skill", "effect": "deny"}
        self.assertLess(rules.index(allow_all), rules.index(user_deny))
        self.assertEqual(rules[-1], ours)

    def test_rerun_does_not_duplicate_rules(self):
        once = self.merge({})
        twice = ingest_source.merge_opencode(copy.deepcopy(once), copy.deepcopy(self.FRAGMENT), 2)
        self.assertEqual(once["permissions"], twice["permissions"])
        self.assertEqual(once["skills"], twice["skills"])

    def test_v1_merge_is_unchanged(self):
        out = ingest_source.merge_opencode({}, copy.deepcopy(self.FRAGMENT))
        self.assertEqual(out["skills"], {"paths": ["../plugin-a"]})
        self.assertEqual(out["permission"], {"skill": {"*": "allow", "ref-skill": "deny"}})
        self.assertEqual(out["mcp"]["golden-echo"]["enabled"], True)
        self.assertNotIn("permissions", out)


class PruneV2Tests(unittest.TestCase):
    def test_prunes_this_sources_entries_from_a_v2_file(self):
        with tempfile.TemporaryDirectory() as td:
            root = Path(td).resolve()  # /var is a symlink to /private/var on macOS
            target = root / "opencode.json"
            managed = root / "plugin-a"
            managed.mkdir()
            existing = {
                "skills": ["./plugin-a", "./other"],
                "permissions": [
                    {"action": "skill", "resource": "*", "effect": "allow"},
                    {"action": "skill", "resource": "ref-skill", "effect": "deny"},
                    {"action": "skill", "resource": "unrelated", "effect": "deny"},
                    {"action": "shell", "resource": "rm *", "effect": "ask"},
                ],
            }
            ingest_source.prune_source_entries(
                existing, "project", target, root, [("plugin-a", managed)], ["ref-skill", "alpha-skill"]
            )
            self.assertEqual(existing["skills"], ["./other"])
            resources = [(r["action"], r["resource"]) for r in existing["permissions"]]
            self.assertIn(("skill", "*"), resources)
            self.assertIn(("skill", "unrelated"), resources)
            self.assertIn(("shell", "rm *"), resources)
            self.assertNotIn(("skill", "ref-skill"), resources)


class DefaultDirTests(unittest.TestCase):
    def test_version_picks_the_directory_name(self):
        self.assertEqual(ingest_source.default_agent_out_dir({"project"}, None), ".opencode/agent")
        self.assertEqual(ingest_source.default_agent_out_dir({"project"}, None, 2), ".opencode/agents")
        self.assertEqual(ingest_source.default_command_out_dir({"project"}, None), ".opencode/command")
        self.assertEqual(ingest_source.default_command_out_dir({"project"}, None, 2), ".opencode/commands")
        home = Path.home() / ".config" / "opencode"
        self.assertEqual(ingest_source.default_agent_out_dir({"global"}, None, 2), str(home / "agents"))
        self.assertEqual(ingest_source.default_command_out_dir({"global"}, None, 2), str(home / "commands"))

    def test_an_explicit_directory_always_wins(self):
        self.assertEqual(ingest_source.default_agent_out_dir({"project"}, "/x/y", 2), "/x/y")
        self.assertEqual(ingest_source.default_command_out_dir({"project"}, "/x/y", 2), "/x/y")


class CliTests(unittest.TestCase):
    def setUp(self):
        self._td = tempfile.TemporaryDirectory()
        self.root = Path(self._td.name).resolve()
        self.plugin = self.root / "plugin-a"
        shutil.copytree(PLUGIN_A, self.plugin)
        self.out = self.root / "out"
        self.out.mkdir()
        self.config = self.out / "opencode.json"

    def tearDown(self):
        self._td.cleanup()

    def run_cli(self, *extra):
        home = self.root / "home"
        home.mkdir(exist_ok=True)
        env = dict(os.environ, HOME=str(home))
        return subprocess.run(
            [
                sys.executable, str(SCRIPT_DIR / "ingest_source.py"), str(self.plugin),
                "--local-path", str(self.plugin), "--config-target", "project",
                "--opencode-json", str(self.config),
            ] + [str(a) for a in extra],
            cwd=str(self.root), env=env, capture_output=True, text=True,
        )

    def test_v2_apply_writes_one_format_only(self):
        result = self.run_cli("--opencode-version", "2", "--apply")
        self.assertEqual(result.returncode, 0, result.stdout + result.stderr)
        data = json.loads(self.config.read_text())
        self.assertEqual(data["skills"], ["../plugin-a"])
        self.assertEqual(
            data["permissions"],
            [
                {"action": "skill", "resource": "*", "effect": "allow"},
                {"action": "skill", "resource": "ref-skill", "effect": "deny"},
            ],
        )
        self.assertEqual(
            data["mcp"],
            {"servers": {"golden-echo": {"type": "local", "command": ["npx", "-y", "golden-echo-mcp"], "disabled": False}}},
        )
        self.assertNotIn("permission", data)
        self.assertEqual(ingest_source.config_format(data), "v2")

    def test_v2_apply_generates_v2_agents_and_commands_in_the_v2_directories(self):
        result = self.run_cli("--opencode-version", "2", "--apply")
        self.assertEqual(result.returncode, 0, result.stdout + result.stderr)
        agent = self.root / ".opencode" / "agents" / "helper.md"
        command = self.root / ".opencode" / "commands" / "run.md"
        self.assertTrue(agent.exists(), result.stdout)
        self.assertTrue(command.exists(), result.stdout)
        self.assertIn("permissions:", agent.read_text())
        self.assertNotIn("\ntools:", agent.read_text())
        self.assertIn("--opencode-version 2", result.stdout)
        manifest = json.loads((self.root / ".opencode-sync" / "manifest.json").read_text())
        self.assertEqual(manifest["opencode_version"], 2)

    def test_default_run_passes_v1_to_the_generators(self):
        result = self.run_cli("--apply")
        self.assertEqual(result.returncode, 0, result.stdout + result.stderr)
        self.assertIn("--opencode-version 1", result.stdout)
        self.assertTrue((self.root / ".opencode" / "agent" / "helper.md").exists())
        self.assertEqual(ingest_source.config_format(json.loads(self.config.read_text())), "v1")

    def test_v2_refuses_to_write_into_a_v1_file_and_writes_nothing(self):
        self.config.write_text(json.dumps(V1_SAMPLE, indent=2) + "\n")
        before = self.config.read_bytes()
        result = self.run_cli("--opencode-version", "2", "--apply")
        self.assertEqual(result.returncode, 2, result.stdout + result.stderr)
        self.assertEqual(self.config.read_bytes(), before)
        self.assertIn("--convert-config", result.stderr)
        self.assertFalse((self.root / ".opencode").exists())

    def test_convert_config_converts_then_merges(self):
        self.config.write_text(json.dumps(V1_SAMPLE, indent=2) + "\n")
        result = self.run_cli("--opencode-version", "2", "--convert-config", "--apply")
        self.assertEqual(result.returncode, 0, result.stdout + result.stderr)
        data = json.loads(self.config.read_text())
        self.assertEqual(ingest_source.config_format(data), "v2")
        self.assertEqual(data["theme"], "dark")
        self.assertEqual(
            data["skills"], ["../keep", "https://example.test/skills/", "../plugin-a"]
        )
        self.assertIn("old", data["mcp"]["servers"])
        self.assertIn("golden-echo", data["mcp"]["servers"])
        self.assertNotIn("permission", data)

    def test_v1_run_refuses_to_write_into_a_v2_file(self):
        self.config.write_text(json.dumps(V2_SAMPLE, indent=2) + "\n")
        before = self.config.read_bytes()
        result = self.run_cli("--opencode-version", "1", "--apply")
        self.assertEqual(result.returncode, 2, result.stdout + result.stderr)
        self.assertEqual(self.config.read_bytes(), before)
        self.assertIn("--opencode-version 2", result.stderr)

    def test_a_mixed_file_is_refused_even_with_convert_config(self):
        mixed = dict(V1_SAMPLE, permissions=[])
        self.config.write_text(json.dumps(mixed, indent=2) + "\n")
        before = self.config.read_bytes()
        result = self.run_cli("--opencode-version", "2", "--convert-config", "--apply")
        self.assertEqual(result.returncode, 2)
        self.assertEqual(self.config.read_bytes(), before)
        self.assertIn("mixed", result.stderr)

    def test_dry_run_prints_the_v2_fragment_and_writes_nothing(self):
        result = self.run_cli("--opencode-version", "2")
        self.assertEqual(result.returncode, 0, result.stdout + result.stderr)
        self.assertIn('"servers"', result.stdout)
        self.assertIn('"permissions"', result.stdout)
        self.assertFalse(self.config.exists())

    def test_dry_run_against_a_v1_file_says_it_would_refuse(self):
        self.config.write_text(json.dumps(V1_SAMPLE, indent=2) + "\n")
        result = self.run_cli("--opencode-version", "2")
        self.assertEqual(result.returncode, 0, result.stdout + result.stderr)
        self.assertIn("would refuse", result.stdout)

    def test_bad_version_flag_is_rejected(self):
        result = self.run_cli("--opencode-version", "3")
        self.assertEqual(result.returncode, 2)
        self.assertIn("1 or 2", result.stderr)


import re  # noqa: E402
from datetime import datetime, timezone  # noqa: E402

BACKUP_RE = re.compile(r"opencode\.json\.v1-backup-\d{8}T\d{6}Z(-\d+)?$")


class ConvertBackupTests(unittest.TestCase):
    """--convert-config keeps the original beside the file, and --revert-config puts it back (T-22)."""

    def setUp(self):
        self._td = tempfile.TemporaryDirectory()
        self.root = Path(self._td.name).resolve()
        self.plugin = self.root / "plugin-a"
        shutil.copytree(PLUGIN_A, self.plugin)
        self.out = self.root / "out"
        self.out.mkdir()
        self.config = self.out / "opencode.json"

    def tearDown(self):
        self._td.cleanup()

    def _env(self):
        home = self.root / "home"
        home.mkdir(exist_ok=True)
        return dict(os.environ, HOME=str(home))

    def run_cli(self, *extra):
        return subprocess.run(
            [
                sys.executable, str(SCRIPT_DIR / "ingest_source.py"), str(self.plugin),
                "--local-path", str(self.plugin), "--config-target", "project",
                "--opencode-json", str(self.config),
            ] + [str(a) for a in extra],
            cwd=str(self.root), env=self._env(), capture_output=True, text=True,
        )

    def run_revert(self, *extra, with_file=True):
        args = [sys.executable, str(SCRIPT_DIR / "ingest_source.py"), "--revert-config"]
        if with_file:
            args += ["--opencode-json", str(self.config)]
        return subprocess.run(
            args + [str(a) for a in extra],
            cwd=str(self.root), env=self._env(), capture_output=True, text=True,
        )

    def backups(self):
        return sorted(p for p in self.out.iterdir() if ".v1-backup-" in p.name)

    def write_v1(self):
        self.config.write_text(json.dumps(V1_SAMPLE, indent=2) + "\n")
        return self.config.read_bytes()

    def convert(self):
        result = self.run_cli("--opencode-version", "2", "--convert-config", "--apply")
        self.assertEqual(result.returncode, 0, result.stdout + result.stderr)
        return result

    # backup on convert

    def test_convert_writes_a_backup_of_the_original_bytes(self):
        original = self.write_v1()
        result = self.convert()
        found = self.backups()
        self.assertEqual(len(found), 1, result.stdout)
        self.assertRegex(found[0].name, BACKUP_RE)
        self.assertEqual(found[0].read_bytes(), original)
        self.assertEqual(ingest_source.config_format(json.loads(self.config.read_text())), "v2")

    def test_convert_says_where_the_backup_is(self):
        self.write_v1()
        result = self.convert()
        self.assertIn("backup:", result.stdout)
        self.assertIn(self.backups()[0].name, result.stdout)

    def test_no_backup_when_nothing_is_converted(self):
        for extra in ((), ("--opencode-version", "2")):
            with self.subTest(extra=extra):
                if self.config.exists():
                    self.config.unlink()
                result = self.run_cli(*extra, "--apply")
                self.assertEqual(result.returncode, 0, result.stdout + result.stderr)
                self.assertEqual(self.backups(), [])

    def test_a_dry_run_writes_no_backup_and_changes_nothing(self):
        original = self.write_v1()
        result = self.run_cli("--opencode-version", "2", "--convert-config")
        self.assertEqual(result.returncode, 0, result.stdout + result.stderr)
        self.assertEqual(self.backups(), [])
        self.assertEqual(self.config.read_bytes(), original)

    def test_a_refused_run_writes_no_backup(self):
        mixed = dict(V1_SAMPLE, permissions=[])
        self.config.write_text(json.dumps(mixed, indent=2) + "\n")
        result = self.run_cli("--opencode-version", "2", "--convert-config", "--apply")
        self.assertEqual(result.returncode, 2)
        self.assertEqual(self.backups(), [])

    def test_the_backup_path_never_overwrites_an_existing_one(self):
        now = datetime(2026, 12, 3, 23, 0, 0, tzinfo=timezone.utc)
        first = ingest_source.backup_path(self.config, now)
        first.write_text("old")
        second = ingest_source.backup_path(self.config, now)
        self.assertNotEqual(first, second)
        self.assertRegex(second.name, BACKUP_RE)
        second.write_text("also old")
        self.assertNotIn(ingest_source.backup_path(self.config, now), (first, second))

    def test_if_the_backup_cannot_be_written_nothing_is_converted(self):
        original = self.write_v1()
        self.out.chmod(0o500)
        try:
            if os.access(self.out, os.W_OK):
                self.skipTest("cannot make the folder read-only here (running as a user who ignores it)")
            result = self.run_cli("--opencode-version", "2", "--convert-config", "--apply")
        finally:
            self.out.chmod(0o700)
        self.assertEqual(result.returncode, 2, result.stdout + result.stderr)
        self.assertIn("backup", result.stderr)
        self.assertEqual(self.config.read_bytes(), original)

    # revert

    def test_revert_needs_a_config_file(self):
        result = self.run_revert(with_file=False)
        self.assertEqual(result.returncode, 2)
        self.assertIn("--opencode-json", result.stderr)

    def test_revert_needs_no_source_argument(self):
        original = self.write_v1()
        self.convert()
        result = self.run_revert("--apply")
        self.assertEqual(result.returncode, 0, result.stdout + result.stderr)
        self.assertEqual(self.config.read_bytes(), original)

    def test_revert_with_no_backup_exits_2_and_says_what_it_looked_for(self):
        self.write_v1()
        result = self.run_revert("--apply")
        self.assertEqual(result.returncode, 2)
        self.assertIn("no backup", result.stderr)
        self.assertIn("opencode.json.v1-backup-", result.stderr)

    def test_revert_on_a_missing_file_with_no_backup_exits_2(self):
        result = self.run_revert("--apply")
        self.assertEqual(result.returncode, 2)
        self.assertIn("no backup", result.stderr)

    def test_revert_without_apply_only_previews(self):
        self.write_v1()
        self.convert()
        converted = self.config.read_bytes()
        result = self.run_revert()
        self.assertEqual(result.returncode, 0, result.stdout + result.stderr)
        self.assertIn("would restore", result.stdout)
        self.assertIn(self.backups()[0].name, result.stdout)
        self.assertEqual(self.config.read_bytes(), converted)

    def test_revert_apply_restores_the_original_and_keeps_the_backup(self):
        original = self.write_v1()
        self.convert()
        converted = self.config.read_bytes()
        result = self.run_revert("--apply")
        self.assertEqual(result.returncode, 0, result.stdout + result.stderr)
        self.assertEqual(self.config.read_bytes(), original)
        self.assertEqual(ingest_source.config_format(json.loads(self.config.read_text())), "v1")
        self.assertEqual(len(self.backups()), 1)
        self.assertEqual(self.backups()[0].read_bytes(), original)
        saved = [p for p in self.out.iterdir() if ".pre-revert-" in p.name]
        self.assertEqual(len(saved), 1, "the file being replaced must be saved first")
        self.assertEqual(saved[0].read_bytes(), converted)

    def test_revert_picks_the_newest_backup(self):
        self.write_v1()
        older = self.out / "opencode.json.v1-backup-20260101T000000Z"
        newer = self.out / "opencode.json.v1-backup-20261201T000000Z"
        older.write_text('{"which": "older"}\n')
        newer.write_text('{"which": "newer"}\n')
        result = self.run_revert("--apply")
        self.assertEqual(result.returncode, 0, result.stdout + result.stderr)
        self.assertEqual(json.loads(self.config.read_text()), {"which": "newer"})

    def test_revert_ignores_backups_of_other_files(self):
        self.write_v1()
        (self.out / "other.json.v1-backup-20261201T000000Z").write_text('{"which": "other"}\n')
        result = self.run_revert("--apply")
        self.assertEqual(result.returncode, 2, result.stdout + result.stderr)

    def test_revert_says_generated_agents_and_commands_are_not_reverted(self):
        self.write_v1()
        self.convert()
        result = self.run_revert("--apply")
        self.assertIn("agents and commands", result.stdout)
        self.assertIn("--opencode-version 1", result.stdout)

    def test_after_a_revert_a_v1_run_works_again(self):
        self.write_v1()
        self.convert()
        self.assertEqual(self.run_revert("--apply").returncode, 0)
        result = self.run_cli("--opencode-version", "1", "--apply")
        self.assertEqual(result.returncode, 0, result.stdout + result.stderr)
        self.assertEqual(ingest_source.config_format(json.loads(self.config.read_text())), "v1")


if __name__ == "__main__":
    unittest.main()
