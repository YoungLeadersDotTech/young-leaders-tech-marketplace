"""Tests for the generated compatibility note (T-26).

A generated agent or command whose body names a Claude tool gets a short marked block that maps those
names to OpenCode's. It replaces the OC-05 warning ("uses AskUserQuestion with no degradation wording")
with the fix. The block sits inside the generated text, so the manifest hash already covers it and the
drift check needs no special case; these tests prove that rather than assume it.
"""

import json
import re
import subprocess
import sys
import tempfile
import unittest
from pathlib import Path


HERE = Path(__file__).resolve().parent
SCRIPT_DIR = HERE.parent / "skills" / "opencode-sync" / "scripts"
sys.path.insert(0, str(SCRIPT_DIR))

import compat_note  # noqa: E402
import sync_agents  # noqa: E402
import validate_dual  # noqa: E402

BEGIN = "<!-- opencode-sync:compat-note:begin -->"
END = "<!-- opencode-sync:compat-note:end -->"
TIMESTAMP = re.compile(r" on \d{4}-\d{2}-\d{2}T[0-9:]+Z?\.")


class NoteForTests(unittest.TestCase):
    def test_a_body_with_no_distinctive_tool_name_gets_no_note(self):
        self.assertEqual(compat_note.note_for("Read the file, Write the result, run Bash, Edit it, Glob and Grep."), "")

    def test_the_note_sits_between_the_markers(self):
        note = compat_note.note_for("Ask with AskUserQuestion.")
        self.assertTrue(note.startswith(BEGIN + "\n"), note)
        self.assertTrue(note.rstrip().endswith(END), note)
        self.assertEqual(note.count(BEGIN), 1)
        self.assertEqual(note.count(END), 1)

    def test_it_maps_each_named_tool(self):
        note = compat_note.note_for("Use AskUserQuestion, then TaskCreate and TaskGet, then WebFetch.")
        self.assertRegex(note, r"AskUserQuestion.*`question`")
        self.assertRegex(note, r"TaskCreate.*`todowrite`")
        self.assertRegex(note, r"TaskGet.*`todoread`")
        self.assertRegex(note, r"WebFetch.*`webfetch`")

    def test_it_says_what_tasks_lose(self):
        self.assertIn("addBlockedBy", compat_note.note_for("TaskCreate a chain."))

    def test_a_tool_with_no_equivalent_says_to_skip_it(self):
        note = compat_note.note_for("Then SendMessage to the lead.")
        self.assertRegex(note, r"SendMessage.*no OpenCode equivalent")

    def test_only_the_names_present_are_listed(self):
        note = compat_note.note_for("Use AskUserQuestion.")
        self.assertIn("AskUserQuestion", note)
        for absent in ("TaskCreate", "SendMessage", "WebFetch", "ToolSearch"):
            self.assertNotIn(absent, note)

    def test_whole_names_only(self):
        for body in ("TaskCreated yesterday", "MyAskUserQuestionHelper", "TodoWriter"):
            with self.subTest(body=body):
                self.assertEqual(compat_note.note_for(body), "")

    def test_the_order_does_not_depend_on_the_body(self):
        a = compat_note.note_for("TaskCreate then AskUserQuestion then SendMessage")
        b = compat_note.note_for("SendMessage then AskUserQuestion then TaskCreate")
        self.assertEqual(a, b)

    def test_the_same_body_gives_the_same_note(self):
        body = "Use AskUserQuestion and TaskUpdate."
        self.assertEqual(compat_note.note_for(body), compat_note.note_for(body))

    def test_the_note_counts_as_degradation_wording_to_the_validator(self):
        note = compat_note.note_for("Use AskUserQuestion and SendMessage.")
        self.assertTrue(validate_dual.MITIGATION.search(note), note)

    def test_the_note_has_no_em_dash(self):
        self.assertNotIn(chr(0x2014), compat_note.note_for("Use every tool: " + " ".join(n for n, _t, _x in compat_note.TABLE)))

    def test_the_table_agrees_with_the_generators_tool_tables(self):
        for name, target, _extra in compat_note.TABLE:
            with self.subTest(name=name):
                if target is None:
                    self.assertIn(name, sync_agents.DROPPED)
                elif name in sync_agents.TOOL_MAP:
                    self.assertEqual(sync_agents.TOOL_MAP[name], target)
                else:
                    self.assertEqual(sync_agents.DEGRADED_MAP[name], [target])

    def test_every_dropped_or_degraded_tool_is_covered(self):
        covered = {n for n, _t, _x in compat_note.TABLE}
        for name in list(sync_agents.DEGRADED_MAP) + sorted(sync_agents.DROPPED):
            with self.subTest(name=name):
                self.assertIn(name, covered)


# No `tools:` list on purpose: a generated tools block spells out `todowrite: false`, which the validator's
# MITIGATION pattern matches by accident and would hide the OC-05 warning these tests are about.
AGENT_SRC = (
    "---\nname: helper\ndescription: Helps.\nmodel: sonnet\n---\n\n"
    "Ask the user with AskUserQuestion before you TaskCreate anything.\n"
)
PLAIN_AGENT_SRC = "---\nname: helper\ndescription: Plain.\nmodel: sonnet\n---\n\nRead the file and report.\n"
COMMAND_SRC = "---\ndescription: Deploy it.\n---\n\nUse AskUserQuestion to confirm, then run the deploy.\n"
PLAIN_COMMAND_SRC = "---\ndescription: Plain.\n---\n\nRun the deploy.\n"


class GeneratorCase(unittest.TestCase):
    def setUp(self):
        self._td = tempfile.TemporaryDirectory()
        self.root = Path(self._td.name).resolve()
        self.src = self.root / "src"
        (self.src / "agents").mkdir(parents=True)
        (self.src / "commands").mkdir(parents=True)

    def tearDown(self):
        self._td.cleanup()

    def write(self, rel, text):
        path = self.src / rel
        path.write_text(text)
        return path

    def run_script(self, script, source, out, version, *extra):
        manifest = self.root / "manifest.json"
        result = subprocess.run(
            [sys.executable, str(SCRIPT_DIR / script), str(source), "--out-dir", str(out),
             "--opencode-version", str(version), "--manifest", str(manifest), *extra],
            cwd=str(self.root), capture_output=True, text=True,
        )
        self.assertEqual(result.returncode, 0, result.stdout + result.stderr)
        return manifest

    def agent(self, text=AGENT_SRC, version=1, out="out", *extra):
        source = self.write("agents/helper.md", text)
        self.run_script("sync_agents.py", source, self.root / out, version, *extra)
        return (self.root / out / "helper.md").read_text()

    def command(self, text=COMMAND_SRC, version=1, out="cmd", *extra):
        source = self.write("commands/deploy.md", text)
        self.run_script("sync_commands.py", source, self.root / out, version, *extra)
        return (self.root / out / "deploy.md").read_text()


class AgentNoteTests(GeneratorCase):
    def test_an_agent_that_names_claude_tools_gets_one_note_on_either_version(self):
        for version in (1, 2):
            with self.subTest(version=version):
                text = self.agent(version=version, out=f"o{version}")
                self.assertEqual(text.count(BEGIN), 1)
                self.assertEqual(text.count(END), 1)
                self.assertRegex(text, r"AskUserQuestion.*`question`")
                self.assertRegex(text, r"TaskCreate.*`todowrite`")

    def test_the_note_sits_after_the_generated_marker_and_before_the_body(self):
        text = self.agent()
        self.assertLess(text.index(sync_agents.GENERATED_MARKER), text.index(BEGIN))
        self.assertLess(text.index(END), text.index("Ask the user with AskUserQuestion"))

    def test_the_note_stays_out_of_the_frontmatter(self):
        text = self.agent()
        frontmatter = text.split("---\n")[1]
        self.assertNotIn("compat-note", frontmatter)

    def test_an_agent_with_no_claude_tool_names_is_unchanged(self):
        text = self.agent(PLAIN_AGENT_SRC)
        self.assertNotIn("compat-note", text)

    def test_no_compat_note_leaves_it_out(self):
        text = self.agent(AGENT_SRC, 1, "off", "--no-compat-note")
        self.assertNotIn("compat-note", text)

    def test_running_again_changes_nothing_but_the_timestamp(self):
        first = self.agent(out="same")
        second = self.agent(out="same")
        self.assertEqual(TIMESTAMP.sub(" on T.", first), TIMESTAMP.sub(" on T.", second))
        self.assertEqual(second.count(BEGIN), 1)

    def test_the_runtime_notes_block_and_the_compat_note_do_not_collide(self):
        src = AGENT_SRC.replace("model: sonnet\n", "model: sonnet\ntools:\n  - Read\n  - TaskCreate\n")
        text = self.agent(src)
        self.assertIn("Runtime notes (OpenCode)", text)
        self.assertEqual(text.count(BEGIN), 1)


class CommandNoteTests(GeneratorCase):
    def test_a_command_that_names_claude_tools_gets_one_note_on_either_version(self):
        for version in (1, 2):
            with self.subTest(version=version):
                text = self.command(version=version, out=f"c{version}")
                self.assertEqual(text.count(BEGIN), 1)
                self.assertRegex(text, r"AskUserQuestion.*`question`")

    def test_the_note_comes_before_the_template_body(self):
        text = self.command()
        self.assertLess(text.index(END), text.index("Use AskUserQuestion to confirm"))

    def test_a_command_with_no_claude_tool_names_is_unchanged(self):
        self.assertNotIn("compat-note", self.command(PLAIN_COMMAND_SRC))

    def test_no_compat_note_leaves_it_out(self):
        self.assertNotIn("compat-note", self.command(COMMAND_SRC, 1, "off", "--no-compat-note"))


class DriftTests(GeneratorCase):
    def drift(self, manifest):
        return subprocess.run(
            [sys.executable, str(SCRIPT_DIR / "check_drift.py"), "--check", "--manifest", str(manifest)],
            cwd=str(self.root), capture_output=True, text=True,
        )

    def test_a_note_is_not_read_as_a_hand_edit(self):
        source = self.write("agents/helper.md", AGENT_SRC)
        manifest = self.run_script("sync_agents.py", source, self.root / "out", 1)
        cmd_source = self.write("commands/deploy.md", COMMAND_SRC)
        self.run_script("sync_commands.py", cmd_source, self.root / "cmd", 1)
        self.assertIn(BEGIN, (self.root / "out" / "helper.md").read_text())
        result = self.drift(manifest)
        self.assertEqual(result.returncode, 0, result.stdout + result.stderr)
        self.assertNotIn("GENERATED_EDITED", result.stdout)

    def test_editing_inside_the_note_is_still_a_hand_edit(self):
        source = self.write("agents/helper.md", AGENT_SRC)
        manifest = self.run_script("sync_agents.py", source, self.root / "out", 1)
        generated = self.root / "out" / "helper.md"
        generated.write_text(generated.read_text().replace("`question`", "`ask`"))
        result = self.drift(manifest)
        self.assertEqual(result.returncode, 1, result.stdout)
        self.assertIn("GENERATED_EDITED", result.stdout)

    def test_the_recorded_hash_covers_the_note(self):
        source = self.write("agents/helper.md", AGENT_SRC)
        manifest = self.run_script("sync_agents.py", source, self.root / "out", 1)
        entry = json.loads(manifest.read_text())["generated"]
        (recorded,) = [e for e in entry.values()]
        self.assertEqual(recorded["generated_sha256"], sync_agents.sha256_file(self.root / "out" / "helper.md"))


class ValidatorTests(GeneratorCase):
    """OC-05 warns when a body uses a Claude-only tool with no degradation wording."""

    def findings(self, text, rel=".opencode/agents/helper.md", major=2):
        path = self.root / rel
        path.parent.mkdir(parents=True, exist_ok=True)
        path.write_text(text)
        return validate_dual.validate_file(path, validate_dual.classify(path), "both", major)

    def rules(self, findings):
        return [f.rule for f in findings]

    def test_a_generated_file_without_the_note_still_warns(self):
        text = self.agent(AGENT_SRC, 1, "bare", "--no-compat-note")
        self.assertIn("OC-05", self.rules(self.findings(text)))

    def test_a_generated_file_with_the_note_does_not_warn(self):
        for version in (1, 2):
            with self.subTest(version=version):
                text = self.agent(AGENT_SRC, version, f"noted{version}")
                self.assertNotIn("OC-05", self.rules(self.findings(text, major=version)))

    def test_a_generated_command_with_the_note_does_not_warn(self):
        text = self.command(COMMAND_SRC, 2, "cmdnoted")
        found = self.findings(text, rel=".opencode/commands/deploy.md")
        self.assertNotIn("OC-05", self.rules(found))

    def test_the_markers_alone_count_even_if_the_wording_is_edited(self):
        text = (
            "---\ndescription: x\nmode: subagent\n---\n\n"
            f"{BEGIN}\n> Edited wording with none of the usual words.\n{END}\n\n"
            "Ask with AskUserQuestion.\n"
        )
        self.assertFalse(validate_dual.MITIGATION.search(text))
        self.assertNotIn("OC-05", self.rules(self.findings(text)))

    def test_a_claude_source_agent_is_still_judged(self):
        src = "---\nname: helper\ndescription: x\n---\n\nAsk with AskUserQuestion.\n"
        path = self.root / "plugin" / "agents" / "helper.md"
        path.parent.mkdir(parents=True)
        path.write_text(src)
        found = validate_dual.validate_file(path, "agent", "both", 2)
        self.assertIn("OC-05", self.rules(found))

    def test_a_begin_marker_without_a_body_that_needs_it_is_harmless(self):
        text = f"---\ndescription: x\nmode: subagent\n---\n\n{BEGIN}\n> note\n{END}\n\nPlain body.\n"
        self.assertNotIn("OC-05", self.rules(self.findings(text)))


if __name__ == "__main__":
    unittest.main()
