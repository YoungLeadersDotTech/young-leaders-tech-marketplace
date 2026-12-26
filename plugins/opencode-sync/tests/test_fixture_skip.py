"""Scanning a repo or plugin must not pick up files under tests/fixtures.

Pointing a scanner at a folder that is itself inside tests/fixtures still reads it.
"""

import json
import subprocess
import sys
import tempfile
import unittest
from pathlib import Path

SCRIPT_DIR = Path(__file__).resolve().parent.parent / "skills" / "opencode-sync" / "scripts"
sys.path.insert(0, str(SCRIPT_DIR))

import ingest_source  # noqa: E402
import validate_dual  # noqa: E402

SKILL = "---\nname: {0}\ndescription: A skill.\n---\n\nBody.\n"
DOC = "---\ndescription: A {0}.\n---\n\nBody.\n"


def write(path, text):
    path.parent.mkdir(parents=True, exist_ok=True)
    path.write_text(text, encoding="utf-8")


def plugin(base, name):
    write(base / "skills" / name / "SKILL.md", SKILL.format(name))
    write(base / "agents" / f"{name}-agent.md", DOC.format("agent"))
    write(base / "commands" / f"{name}-command.md", DOC.format("command"))
    write(base / ".mcp.json", json.dumps({"mcpServers": {name: {"command": "x"}}}))


class FixtureSkip(unittest.TestCase):
    def setUp(self):
        td = tempfile.TemporaryDirectory()
        self.addCleanup(td.cleanup)
        self.root = Path(td.name) / "repo"
        self.fixture = self.root / "tests" / "fixtures" / "sample"
        plugin(self.root, "real")
        plugin(self.fixture, "fake")

    def names(self, target, depth="standard"):
        return sorted(p.parent.name if p.name == "SKILL.md" else p.stem
                      for p, _kind in validate_dual.discover(target, depth))

    def test_discover_skips_fixtures(self):
        for depth in ("standard", "deep"):
            self.assertEqual(self.names(self.root, depth), ["real", "real-agent", "real-command"])

    def test_discover_skips_fixtures_when_pointed_at_tests(self):
        self.assertEqual(self.names(self.root / "tests"), [])

    def test_discover_reads_a_target_inside_fixtures(self):
        for target in (self.root / "tests" / "fixtures", self.fixture):
            self.assertEqual(self.names(target), ["fake", "fake-agent", "fake-command"])

    def test_mcp_servers_skip_fixtures(self):
        self.assertEqual(sorted(ingest_source.find_mcp_servers(self.root)), ["real"])
        self.assertEqual(sorted(ingest_source.find_mcp_servers(self.root, scan_dirs=[self.root])), ["real"])
        self.assertEqual(sorted(ingest_source.find_mcp_servers(self.fixture)), ["fake"])

    def test_generators_skip_fixtures_in_a_folder_input(self):
        for script, suffix in (("sync_agents.py", "agent"), ("sync_commands.py", "command")):
            proc = subprocess.run(
                [sys.executable, str(SCRIPT_DIR / script), str(self.root), "--dry-run"],
                capture_output=True, text=True, cwd=self.root,
            )
            out = proc.stdout + proc.stderr
            self.assertIn(f"real-{suffix}", out, out)
            self.assertNotIn(f"fake-{suffix}", out, out)


if __name__ == "__main__":
    unittest.main()
