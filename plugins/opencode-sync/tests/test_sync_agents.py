"""Tests for sync_agents.py: v2 output, and v1 left exactly as it was.

v1 byte-for-byte output is frozen by test_golden_v1.py. These tests cover what
--opencode-version 2 adds (AC-1): one format per file, V2 permission actions,
the .opencode/agents/ directory and a warning for the same agent ID in two of
the directories OpenCode scans.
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
FIXTURE_AGENTS = HERE / "fixtures" / "golden" / "direct" / "agents"
sys.path.insert(0, str(SCRIPT_DIR))

import sync_agents  # noqa: E402

TIMESTAMP = re.compile(r"\d{4}-\d{2}-\d{2}T\d{2}:\d{2}:\d{2}Z")
V1_ONLY_KEYS = ("tools:", "permission:", "temperature:", "maxSteps:")


class Args:
    provider = "anthropic"
    mode = "subagent"
    annotate = True

    def __init__(self, version=None):
        self.model_aliases = dict(sync_agents.MODEL_ALIASES)
        if version is not None:
            self.opencode_version = version


def convert(frontmatter, body="You are a test agent.\n", version=2, name="helper"):
    """Run build_output on frontmatter given as a dict of already-parsed fields."""
    with tempfile.TemporaryDirectory() as td:
        src = Path(td) / f"{name}.md"
        src.write_text("---\nname: %s\n---\n%s" % (name, body))
        fm = {"name": name, "description": "A test agent."}
        fm.update(frontmatter)
        _name, output, warnings, _sha = sync_agents.build_output(src, fm, body, Args(version))
        # The GENERATED header names the source path, which differs per temp dir.
        return output.replace(Path(td).as_posix(), "<SRC>"), warnings


def frontmatter_lines(output):
    fm_lines, _body = sync_agents.split_frontmatter(output)
    return fm_lines


def permissions_of(output):
    """Return {action: effect} read from a V2 `permissions:` block."""
    rules, action = {}, None
    for line in frontmatter_lines(output):
        m = re.match(r"^\s+- action: (\S+)$", line)
        if m:
            action = m.group(1)
            continue
        m = re.match(r"^\s+effect: (\S+)$", line)
        if m and action:
            rules[action] = m.group(1)
            action = None
    return rules


class ToV2PermissionsTests(unittest.TestCase):
    def test_renames_bash_and_task_and_denies_the_rest(self):
        rules, warnings = sync_agents.to_v2_permissions({"read", "bash", "task"})
        by_action = dict(rules)
        self.assertEqual(by_action["shell"], "allow")
        self.assertEqual(by_action["subagent"], "allow")
        self.assertEqual(by_action["read"], "allow")
        self.assertEqual(by_action["webfetch"], "deny")
        self.assertEqual(by_action["edit"], "deny")
        self.assertNotIn("bash", by_action)
        self.assertNotIn("task", by_action)
        self.assertNotIn("write", by_action)
        self.assertNotIn("apply_patch", by_action)
        self.assertEqual(warnings, [])

    def test_edit_and_write_fold_into_one_edit_action(self):
        rules, warnings = sync_agents.to_v2_permissions({"edit", "write"})
        self.assertEqual(dict(rules)["edit"], "allow")
        self.assertEqual(warnings, [])

    def test_only_one_of_edit_and_write_denies_edit_and_warns(self):
        for lone in ("edit", "write"):
            with self.subTest(lone=lone):
                rules, warnings = sync_agents.to_v2_permissions({lone, "read"})
                self.assertEqual(dict(rules)["edit"], "deny")
                self.assertEqual(len(warnings), 1)
                self.assertIn("edit", warnings[0])
                self.assertIn("write", warnings[0])

    def test_every_rule_is_listed_once(self):
        rules, _ = sync_agents.to_v2_permissions({"read"})
        actions = [a for a, _e in rules]
        self.assertEqual(len(actions), len(set(actions)))
        self.assertEqual(sorted(actions), sorted(sync_agents.V2_BUILTINS))


class V2OutputTests(unittest.TestCase):
    def test_writes_permissions_not_tools_and_no_v1_field(self):
        output, _ = convert({"tools": ["Read", "Bash", "Task"], "temperature": "0.2"})
        self.assertIn("permissions:", output)
        lines = frontmatter_lines(output)
        for key in V1_ONLY_KEYS:
            self.assertFalse(any(line.startswith(key) for line in lines), key)

    def test_permission_actions_use_v2_names(self):
        output, _ = convert({"tools": ["Read", "Bash", "Task", "Edit", "Write"]})
        perms = permissions_of(output)
        self.assertEqual(perms["shell"], "allow")
        self.assertEqual(perms["subagent"], "allow")
        self.assertEqual(perms["edit"], "allow")
        self.assertEqual(perms["read"], "allow")
        self.assertEqual(perms["websearch"], "deny")
        for old in ("bash", "task", "write", "apply_patch"):
            self.assertNotIn(old, perms)

    def test_resource_is_quoted_so_yaml_does_not_read_it_as_an_alias(self):
        output, _ = convert({"tools": ["Read"]})
        self.assertIn('    resource: "*"', output)

    def test_temperature_is_dropped_with_a_warning(self):
        output, warnings = convert({"tools": ["Read"], "temperature": "0.2"})
        self.assertNotIn("temperature", "\n".join(frontmatter_lines(output)))
        self.assertTrue(any("temperature" in w and "variant" in w for w in warnings), warnings)

    def test_model_alias_maps_without_a_variant(self):
        output, _ = convert({"model": "sonnet"})
        self.assertIn("model: anthropic/claude-sonnet-4-5\n", output)
        self.assertNotIn("#", "\n".join(l for l in frontmatter_lines(output) if l.startswith("model:")))

    def test_variant_joins_the_model_after_a_hash(self):
        output, _ = convert({"model": "sonnet", "variant": "high"})
        self.assertIn("model: anthropic/claude-sonnet-4-5#high\n", output)

    def test_no_allowlist_means_no_permissions_block(self):
        output, _ = convert({})
        self.assertNotIn("permissions:", output)
        for key in V1_ONLY_KEYS:
            self.assertNotIn("\n" + key, output)

    def test_body_and_generated_header_are_kept(self):
        output, _ = convert({"tools": ["Read"]}, body="Do the thing.\n")
        self.assertIn("GENERATED by opencode-sync", output)
        self.assertTrue(output.rstrip().endswith("Do the thing."))

    def test_mcp_warning_still_reported(self):
        _, warnings = convert({"tools": ["Read", "mcp__golden__lookup"]})
        self.assertTrue(any("mcp__golden__lookup" in w for w in warnings))


class V1UnchangedTests(unittest.TestCase):
    def test_default_and_explicit_v1_produce_the_same_text(self):
        fm = {"tools": ["Read", "Bash"], "temperature": "0.2", "model": "opus"}
        default_out, default_warn = convert(fm, version=None)
        v1_out, v1_warn = convert(fm, version=1)
        self.assertEqual(default_out.replace(_ts(default_out), ""), v1_out.replace(_ts(v1_out), ""))
        self.assertEqual(default_warn, v1_warn)

    def test_v1_still_writes_a_tools_map_and_temperature(self):
        output, _ = convert({"tools": ["Read", "Bash"], "temperature": "0.2"}, version=1)
        self.assertIn("tools:\n  bash: true", output)
        self.assertIn("temperature: 0.2", output)
        self.assertNotIn("permissions:", output)


def _ts(text):
    m = TIMESTAMP.search(text)
    return m.group(0) if m else ""


class DefaultDirTests(unittest.TestCase):
    def test_default_directory_per_version(self):
        self.assertEqual(sync_agents.default_agent_out_dir(1), ".opencode/agent")
        self.assertEqual(sync_agents.default_agent_out_dir(2), ".opencode/agents")


class DuplicateIdTests(unittest.TestCase):
    def test_finds_the_same_id_in_a_sibling_directory(self):
        with tempfile.TemporaryDirectory() as td:
            root = Path(td)
            (root / "agent").mkdir()
            (root / "agents").mkdir()
            (root / "mode").mkdir()
            (root / "agent" / "helper.md").write_text("x")
            (root / "mode" / "helper.md").write_text("x")
            (root / "agents" / "other.md").write_text("x")
            found = sync_agents.duplicate_agent_paths(root / "agents", "helper")
            self.assertEqual(sorted(p.parent.name for p in found), ["agent", "mode"])

    def test_no_duplicate_when_the_id_is_only_in_its_own_directory(self):
        with tempfile.TemporaryDirectory() as td:
            root = Path(td)
            (root / "agents").mkdir()
            (root / "agents" / "helper.md").write_text("x")
            self.assertEqual(sync_agents.duplicate_agent_paths(root / "agents", "helper"), [])

    def test_missing_directories_are_fine(self):
        with tempfile.TemporaryDirectory() as td:
            self.assertEqual(sync_agents.duplicate_agent_paths(Path(td) / "agents", "helper"), [])


def run_cli(args, cwd):
    home = Path(cwd) / "home"
    home.mkdir(exist_ok=True)
    env = dict(os.environ)
    env["HOME"] = str(home)
    return subprocess.run(
        [sys.executable, str(SCRIPT_DIR / "sync_agents.py")] + [str(a) for a in args],
        cwd=str(cwd),
        env=env,
        capture_output=True,
        text=True,
    )


class CliTests(unittest.TestCase):
    def setUp(self):
        self._td = tempfile.TemporaryDirectory()
        self.root = Path(self._td.name).resolve()
        self.src = self.root / "agents-src"
        shutil.copytree(FIXTURE_AGENTS, self.src)
        self.manifest = self.root / ".opencode-sync" / "manifest.json"

    def tearDown(self):
        self._td.cleanup()

    def test_v2_run_writes_into_agents_dir_and_records_the_version(self):
        result = run_cli([self.src, "--opencode-version", "2", "--manifest", self.manifest], self.root)
        self.assertEqual(result.returncode, 0, result.stderr)
        out = self.root / ".opencode" / "agents" / "degrade-agent.md"
        self.assertTrue(out.exists(), result.stdout)
        text = out.read_text()
        self.assertIn("permissions:", text)
        self.assertNotIn("\ntools:", text)
        self.assertEqual(json.loads(self.manifest.read_text())["opencode_version"], 2)
        self.assertIn("v2", result.stderr)

    def test_v1_run_still_writes_into_agent_dir_and_records_v1(self):
        result = run_cli([self.src, "--manifest", self.manifest], self.root)
        self.assertEqual(result.returncode, 0, result.stderr)
        self.assertTrue((self.root / ".opencode" / "agent" / "degrade-agent.md").exists())
        self.assertFalse((self.root / ".opencode" / "agents").exists())
        self.assertEqual(json.loads(self.manifest.read_text())["opencode_version"], 1)

    def test_a_binary_on_path_does_not_switch_generation_to_v2(self):
        fake = self.root / "bin"
        fake.mkdir()
        exe = fake / "opencode"
        exe.write_text("#!/bin/sh\necho 2.4.4\n")
        exe.chmod(0o755)
        env_path = str(fake) + os.pathsep + os.environ.get("PATH", "")
        home = self.root / "home"
        home.mkdir(exist_ok=True)
        env = dict(os.environ, PATH=env_path, HOME=str(home))
        result = subprocess.run(
            [sys.executable, str(SCRIPT_DIR / "sync_agents.py"), str(self.src), "--manifest", str(self.manifest)],
            cwd=str(self.root), env=env, capture_output=True, text=True,
        )
        self.assertEqual(result.returncode, 0, result.stderr)
        self.assertTrue((self.root / ".opencode" / "agent" / "degrade-agent.md").exists())

    def test_manifest_version_makes_a_later_run_without_a_flag_stay_on_v2(self):
        run_cli([self.src, "--opencode-version", "2", "--manifest", self.manifest], self.root)
        result = run_cli([self.src, "--manifest", self.manifest], self.root)
        self.assertEqual(result.returncode, 0, result.stderr)
        self.assertTrue((self.root / ".opencode" / "agents" / "degrade-agent.md").exists())
        self.assertIn("manifest", result.stderr)

    def test_bad_version_flag_is_rejected(self):
        result = run_cli([self.src, "--opencode-version", "3", "--manifest", self.manifest], self.root)
        self.assertEqual(result.returncode, 2)
        self.assertIn("1 or 2", result.stderr)

    def test_duplicate_id_across_directories_is_warned_about(self):
        stale = self.root / ".opencode" / "agent"
        stale.mkdir(parents=True)
        (stale / "degrade-agent.md").write_text("old v1 copy")
        result = run_cli([self.src, "--opencode-version", "2", "--manifest", self.manifest], self.root)
        self.assertEqual(result.returncode, 0, result.stderr)
        self.assertIn("duplicate", result.stdout.lower())
        self.assertIn("agent/degrade-agent.md", result.stdout)

    def test_strict_fails_on_a_duplicate(self):
        stale = self.root / ".opencode" / "agent"
        stale.mkdir(parents=True)
        (stale / "degrade-agent.md").write_text("old v1 copy")
        result = run_cli([self.src, "--opencode-version", "2", "--manifest", self.manifest, "--strict"], self.root)
        self.assertEqual(result.returncode, 2)


if __name__ == "__main__":
    unittest.main()
