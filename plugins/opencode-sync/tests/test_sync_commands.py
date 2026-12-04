import json
import os
import re
import subprocess
import tempfile
import unittest
from pathlib import Path
import sys


SCRIPT_DIR = Path(__file__).resolve().parents[1] / "skills" / "opencode-sync" / "scripts"
sys.path.insert(0, str(SCRIPT_DIR))

import sync_commands  # noqa: E402


class SyncCommandsTests(unittest.TestCase):
    def test_build_output_drops_argument_hint_and_preserves_supported_fields(self):
        with tempfile.TemporaryDirectory() as td:
            src = Path(td) / "deploy.md"
            src.write_text(
                "---\n"
                "description: Deploy the target\n"
                "argument-hint: <service>\n"
                "agent: build\n"
                "model: sonnet\n"
                "---\n\n"
                "Deploy $ARGUMENTS\n"
            )
            text = src.read_text()
            fm_lines, body = sync_commands.split_frontmatter(text)
            fm = sync_commands.parse_frontmatter(fm_lines)

            class Args:
                provider = "anthropic"
                model_aliases = dict(sync_commands.MODEL_ALIASES)

            name, output, warnings, _sha = sync_commands.build_output(src, fm, body, Args())
            self.assertEqual(name, "deploy")
            self.assertIn("description: Deploy the target", output)
            self.assertIn("agent: build", output)
            self.assertIn("model: anthropic/claude-sonnet-4-5", output)
            self.assertIn("Deploy $ARGUMENTS", output)
            self.assertIn("argument-hint has no OpenCode equivalent - dropped", warnings)

    def test_cli_generates_command_file_and_manifest(self):
        with tempfile.TemporaryDirectory() as td:
            root = Path(td)
            command_dir = root / "commands"
            out_dir = root / ".opencode" / "command"
            manifest = root / ".opencode-sync" / "manifest.json"
            command_dir.mkdir(parents=True)
            (command_dir / "deploy.md").write_text(
                "---\n"
                "description: Deploy the target\n"
                "---\n\n"
                "Deploy $ARGUMENTS\n"
            )

            result = subprocess.run(
                [
                    sys.executable,
                    str(SCRIPT_DIR / "sync_commands.py"),
                    str(command_dir),
                    "--out-dir",
                    str(out_dir),
                    "--manifest",
                    str(manifest),
                ],
                check=True,
                capture_output=True,
                text=True,
            )

            generated = out_dir / "deploy.md"
            self.assertTrue(generated.exists())
            self.assertIn("Deploy $ARGUMENTS", generated.read_text())
            data = json.loads(manifest.read_text())
            self.assertIn(str(generated), data["generated"])
            self.assertIn("manifest updated", result.stdout)


class _Args:
    provider = "anthropic"

    def __init__(self, version=None):
        self.model_aliases = dict(sync_commands.MODEL_ALIASES)
        if version is not None:
            self.opencode_version = version


def _convert(frontmatter, version=2):
    """Run build_output on already-parsed frontmatter, with the temp path normalised."""
    with tempfile.TemporaryDirectory() as td:
        src = Path(td) / "deploy.md"
        src.write_text("---\ndescription: x\n---\nDeploy $ARGUMENTS\n")
        fm = {"description": "Deploy the target"}
        fm.update(frontmatter)
        _name, output, warnings, _sha = sync_commands.build_output(src, fm, "Deploy $ARGUMENTS\n", _Args(version))
        return output.replace(Path(td).as_posix(), "<SRC>"), warnings


def _frontmatter(output):
    lines, _body = sync_commands.split_frontmatter(output)
    return lines


class V2CommandOutputTests(unittest.TestCase):
    def test_subtask_becomes_subagent(self):
        output, _ = _convert({"subtask": "true"})
        lines = _frontmatter(output)
        self.assertIn("subagent: true", lines)
        self.assertFalse(any(l.startswith("subtask:") for l in lines))

    def test_subtask_false_becomes_subagent_false(self):
        output, _ = _convert({"subtask": "false"})
        self.assertIn("subagent: false", _frontmatter(output))

    def test_variant_merges_into_the_model(self):
        output, _ = _convert({"model": "sonnet", "variant": "high"})
        lines = _frontmatter(output)
        self.assertIn("model: anthropic/claude-sonnet-4-5#high", lines)
        self.assertFalse(any(l.startswith("variant:") for l in lines))

    def test_variant_without_a_model_is_dropped_with_a_warning(self):
        output, warnings = _convert({"variant": "high"})
        self.assertFalse(any(l.startswith("variant:") for l in _frontmatter(output)))
        self.assertTrue(any("variant" in w and "model" in w for w in warnings), warnings)

    def test_model_without_a_variant_has_no_hash(self):
        output, _ = _convert({"model": "opus"})
        self.assertIn("model: anthropic/claude-opus-4-1", _frontmatter(output))

    def test_agent_description_and_body_are_kept(self):
        output, warnings = _convert({"agent": "build", "argument-hint": "<service>"})
        lines = _frontmatter(output)
        self.assertIn("description: Deploy the target", lines)
        self.assertIn("agent: build", lines)
        self.assertIn("GENERATED by opencode-sync", output)
        self.assertTrue(output.rstrip().endswith("Deploy $ARGUMENTS"))
        self.assertIn("argument-hint has no OpenCode equivalent - dropped", warnings)

    def test_v2_command_carries_no_v1_only_field(self):
        output, _ = _convert({"subtask": "true", "variant": "high", "model": "sonnet"})
        for key in ("subtask:", "variant:"):
            self.assertFalse(any(l.startswith(key) for l in _frontmatter(output)), key)


class V1CommandUnchangedTests(unittest.TestCase):
    def test_v1_keeps_subtask_and_a_separate_variant(self):
        output, _ = _convert({"subtask": "true", "variant": "high", "model": "sonnet"}, version=1)
        lines = _frontmatter(output)
        self.assertIn("subtask: true", lines)
        self.assertIn("variant: high", lines)
        self.assertIn("model: anthropic/claude-sonnet-4-5", lines)
        self.assertFalse(any(l.startswith("subagent:") for l in lines))

    def test_default_without_a_version_is_v1(self):
        fm = {"subtask": "true", "variant": "high", "model": "sonnet"}
        default_out, _ = _convert(fm, version=None)
        v1_out, _ = _convert(fm, version=1)
        strip = lambda t: re.sub(r"\d{4}-\d{2}-\d{2}T\d{2}:\d{2}:\d{2}Z", "<TS>", t)
        self.assertEqual(strip(default_out), strip(v1_out))


class CommandDirTests(unittest.TestCase):
    def test_default_directory_per_version(self):
        self.assertEqual(sync_commands.default_command_out_dir(1), ".opencode/command")
        self.assertEqual(sync_commands.default_command_out_dir(2), ".opencode/commands")

    def test_finds_the_same_command_in_the_other_directory(self):
        with tempfile.TemporaryDirectory() as td:
            root = Path(td)
            (root / "command").mkdir()
            (root / "commands").mkdir()
            (root / "command" / "deploy.md").write_text("x")
            found = sync_commands.duplicate_command_paths(root / "commands", "deploy")
            self.assertEqual([p.parent.name for p in found], ["command"])

    def test_no_duplicate_when_only_in_its_own_directory(self):
        with tempfile.TemporaryDirectory() as td:
            root = Path(td)
            (root / "commands").mkdir()
            (root / "commands" / "deploy.md").write_text("x")
            self.assertEqual(sync_commands.duplicate_command_paths(root / "commands", "deploy"), [])


def _run_cli(args, cwd):
    home = Path(cwd) / "home"
    home.mkdir(exist_ok=True)
    env = dict(os.environ)
    env["HOME"] = str(home)
    return subprocess.run(
        [sys.executable, str(SCRIPT_DIR / "sync_commands.py")] + [str(a) for a in args],
        cwd=str(cwd),
        env=env,
        capture_output=True,
        text=True,
    )


class CommandCliVersionTests(unittest.TestCase):
    def setUp(self):
        self._td = tempfile.TemporaryDirectory()
        self.root = Path(self._td.name).resolve()
        self.src = self.root / "commands-src"
        self.src.mkdir()
        (self.src / "deploy.md").write_text(
            "---\ndescription: Deploy it\nsubtask: true\nmodel: sonnet\nvariant: high\n---\n\nDeploy $ARGUMENTS\n"
        )
        self.manifest = self.root / ".opencode-sync" / "manifest.json"

    def tearDown(self):
        self._td.cleanup()

    def test_v2_run_writes_into_commands_dir_and_records_the_version(self):
        result = _run_cli([self.src, "--opencode-version", "2", "--manifest", self.manifest], self.root)
        self.assertEqual(result.returncode, 0, result.stderr)
        out = self.root / ".opencode" / "commands" / "deploy.md"
        self.assertTrue(out.exists(), result.stdout)
        text = out.read_text()
        self.assertIn("subagent: true", text)
        self.assertIn("model: anthropic/claude-sonnet-4-5#high", text)
        self.assertEqual(json.loads(self.manifest.read_text())["opencode_version"], 2)
        self.assertIn("v2", result.stderr)

    def test_default_run_stays_v1_and_records_v1(self):
        result = _run_cli([self.src, "--manifest", self.manifest], self.root)
        self.assertEqual(result.returncode, 0, result.stderr)
        text = (self.root / ".opencode" / "command" / "deploy.md").read_text()
        self.assertIn("subtask: true", text)
        self.assertFalse((self.root / ".opencode" / "commands").exists())
        self.assertEqual(json.loads(self.manifest.read_text())["opencode_version"], 1)

    def test_manifest_version_keeps_a_later_run_on_v2(self):
        _run_cli([self.src, "--opencode-version", "2", "--manifest", self.manifest], self.root)
        result = _run_cli([self.src, "--manifest", self.manifest], self.root)
        self.assertEqual(result.returncode, 0, result.stderr)
        self.assertTrue((self.root / ".opencode" / "commands" / "deploy.md").exists())
        self.assertIn("manifest", result.stderr)

    def test_bad_version_flag_is_rejected(self):
        result = _run_cli([self.src, "--opencode-version", "3", "--manifest", self.manifest], self.root)
        self.assertEqual(result.returncode, 2)
        self.assertIn("1 or 2", result.stderr)

    def test_duplicate_command_in_the_other_directory_is_warned_about(self):
        stale = self.root / ".opencode" / "command"
        stale.mkdir(parents=True)
        (stale / "deploy.md").write_text("old v1 copy")
        result = _run_cli([self.src, "--opencode-version", "2", "--manifest", self.manifest], self.root)
        self.assertEqual(result.returncode, 0, result.stderr)
        self.assertIn("duplicate", result.stdout.lower())
        strict = _run_cli([self.src, "--opencode-version", "2", "--manifest", self.manifest, "--strict"], self.root)
        self.assertEqual(strict.returncode, 2)


if __name__ == "__main__":
    unittest.main()
