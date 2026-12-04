"""Characterisation tests that freeze opencode-sync's v1 output.

These run the real CLIs on small fixtures and compare what they write with golden
files in tests/fixtures/golden/expected/. They exist so that "v1 output is
byte-identical" stays a checkable statement while OpenCode 2 support is added.

Paths and timestamps are normalised before comparing. To accept an intended
change, rerun with UPDATE_GOLDEN=1 and review the diff of the expected files.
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
FIXTURES = HERE / "fixtures" / "golden"
EXPECTED = FIXTURES / "expected"

TIMESTAMP = re.compile(r"\d{4}-\d{2}-\d{2}T\d{2}:\d{2}:\d{2}Z")


def normalise(text, root):
    """Replace the temp root and timestamps so output is stable across runs."""
    text = text.replace(str(root), "<TMP>")
    text = text.replace(str(SCRIPT_DIR), "<SCRIPTS>")
    text = text.replace(sys.executable, "<PYTHON>")
    return TIMESTAMP.sub("<TS>", text)


def run(args, cwd, root):
    """Run a script with an empty HOME so nothing reads the real ~/.claude."""
    home = root / "home"
    home.mkdir(exist_ok=True)
    env = dict(os.environ)
    env["HOME"] = str(home)
    return subprocess.run(
        [sys.executable] + [str(a) for a in args],
        cwd=str(cwd),
        env=env,
        check=True,
        capture_output=True,
        text=True,
    )


class GoldenV1Tests(unittest.TestCase):
    def assert_golden(self, name, actual):
        path = EXPECTED / name
        if os.environ.get("UPDATE_GOLDEN") == "1":
            path.parent.mkdir(parents=True, exist_ok=True)
            path.write_text(actual)
            return
        self.assertTrue(
            path.exists(),
            "missing golden file %s - rerun with UPDATE_GOLDEN=1 and review it" % name,
        )
        self.assertEqual(path.read_text(), actual, "golden mismatch for %s" % name)

    def test_ingest_plugin_output_is_frozen(self):
        with tempfile.TemporaryDirectory() as td:
            root = Path(td).resolve()
            plugin = root / "plugin-a"
            shutil.copytree(FIXTURES / "plugin-a", plugin)
            out = root / "out"

            result = run(
                [
                    SCRIPT_DIR / "ingest_source.py",
                    plugin,
                    "--local-path", plugin,
                    "--config-target", "project",
                    "--opencode-json", out / "opencode.json",
                    "--opencode-agent-dir", out / "agent",
                    "--opencode-command-dir", out / "command",
                    "--apply",
                ],
                cwd=root,
                root=root,
            )

            # Not named opencode.json: this plugin's .gitignore ignores that name at any depth.
            self.assert_golden("ingest/project-config.json", normalise((out / "opencode.json").read_text(), root))
            self.assert_golden("ingest/agent/helper.md", normalise((out / "agent" / "helper.md").read_text(), root))
            self.assert_golden("ingest/command/run.md", normalise((out / "command" / "run.md").read_text(), root))
            self.assert_golden("ingest/stdout.txt", normalise(result.stdout, root))

            manifest = json.loads((root / ".opencode-sync" / "manifest.json").read_text())
            self.assertEqual(
                sorted(Path(p).name for p in manifest["generated"]),
                ["helper.md", "run.md"],
            )

    def test_agent_degradation_output_is_frozen(self):
        with tempfile.TemporaryDirectory() as td:
            root = Path(td).resolve()
            src = root / "agents"
            shutil.copytree(FIXTURES / "direct" / "agents", src)
            out = root / "out" / "agent"
            manifest = root / ".opencode-sync" / "manifest.json"

            result = run(
                [
                    SCRIPT_DIR / "sync_agents.py",
                    src,
                    "--out-dir", out,
                    "--manifest", manifest,
                ],
                cwd=root,
                root=root,
            )

            self.assert_golden("agents/degrade-agent.md", normalise((out / "degrade-agent.md").read_text(), root))
            self.assert_golden("agents/stdout.txt", normalise(result.stdout, root))

            data = json.loads(manifest.read_text())
            self.assertEqual([Path(p).name for p in data["generated"]], ["degrade-agent.md"])

    def test_command_output_is_frozen(self):
        with tempfile.TemporaryDirectory() as td:
            root = Path(td).resolve()
            src = root / "commands"
            shutil.copytree(FIXTURES / "direct" / "commands", src)
            out = root / "out" / "command"
            manifest = root / ".opencode-sync" / "manifest.json"

            result = run(
                [
                    SCRIPT_DIR / "sync_commands.py",
                    src,
                    "--out-dir", out,
                    "--manifest", manifest,
                ],
                cwd=root,
                root=root,
            )

            self.assert_golden("commands/deploy.md", normalise((out / "deploy.md").read_text(), root))
            self.assert_golden("commands/stdout.txt", normalise(result.stdout, root))

            data = json.loads(manifest.read_text())
            self.assertEqual([Path(p).name for p in data["generated"]], ["deploy.md"])


if __name__ == "__main__":
    unittest.main()
