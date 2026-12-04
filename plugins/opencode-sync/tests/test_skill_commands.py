"""Tests for sync_commands.py --skill-commands (T-27).

OpenCode shows a skill in the prompt box's slash menu only when a command of that name exists, so
--skill-commands writes one thin command per skill that loads it. It is off by default, ids are
kebab-case (a colon becomes a hyphen, a single word gets its plugin as a prefix), and a name that clashes
with something already there is refused rather than overwritten.
"""

import json
import subprocess
import sys
import tempfile
import unittest
from pathlib import Path


HERE = Path(__file__).resolve().parent
SCRIPT_DIR = HERE.parent / "skills" / "opencode-sync" / "scripts"
sys.path.insert(0, str(SCRIPT_DIR))

import sync_commands  # noqa: E402
import validate_dual  # noqa: E402


class KebabIdTests(unittest.TestCase):
    def check(self, name, plugin, expected):
        with self.subTest(name=name, plugin=plugin):
            self.assertEqual(sync_commands.skill_command_id(name, plugin), expected)

    def test_a_colon_becomes_a_hyphen_and_no_prefix_is_added(self):
        self.check("ef:init", "ef", "ef-init")
        self.check("plugin:skill:extra", "other", "plugin-skill-extra")

    def test_a_single_word_gets_its_plugin_as_a_prefix(self):
        self.check("init", "ef-ticket-to-pr", "ef-ticket-to-pr-init")
        self.check("INIT", "p", "p-init")

    def test_a_name_that_already_has_a_hyphen_is_left_alone(self):
        self.check("code-review", "acme", "code-review")

    def test_case_and_underscores_are_normalised(self):
        self.check("Code_Review", "x", "code-review")

    def test_a_single_word_with_no_plugin_stays_bare(self):
        self.check("init", None, "init")

    def test_the_plugin_name_is_normalised_too(self):
        self.check("init", "My Plugin", "my-plugin-init")

    def test_odd_characters_collapse_to_single_hyphens(self):
        self.check("  weird  name!! ", "p", "weird-name")

    def test_a_name_with_nothing_usable_has_no_id(self):
        self.check("::", "p", None)
        self.check("", "p", None)


class SkillCommandCase(unittest.TestCase):
    def setUp(self):
        self._td = tempfile.TemporaryDirectory()
        self.root = Path(self._td.name).resolve()
        self.manifest = self.root / "manifest.json"

    def tearDown(self):
        self._td.cleanup()

    def skill(self, rel, name, description="Does a thing.", extra="", body="Steps.\n"):
        path = self.root / rel / "SKILL.md"
        path.parent.mkdir(parents=True, exist_ok=True)
        fm = f"---\nname: {name}\n"
        if description is not None:
            fm += f"description: {description}\n"
        path.write_text(fm + extra + "---\n\n" + body)
        return path

    def plugin(self, name, folder=None):
        folder = folder or name
        path = self.root / folder / ".claude-plugin" / "plugin.json"
        path.parent.mkdir(parents=True, exist_ok=True)
        path.write_text(json.dumps({"name": name}))
        return self.root / folder

    def run_cli(self, *args, version=1, out="out", with_flag=True, check=True):
        cmd = [sys.executable, str(SCRIPT_DIR / "sync_commands.py")]
        if with_flag:
            cmd.append("--skill-commands")
        cmd += [str(a) for a in args]
        cmd += ["--out-dir", str(self.root / out), "--opencode-version", str(version),
                "--manifest", str(self.manifest)]
        result = subprocess.run(cmd, cwd=str(self.root), capture_output=True, text=True)
        if check:
            self.assertEqual(result.returncode, 0, result.stdout + result.stderr)
        return result

    def files(self, out="out"):
        folder = self.root / out
        return sorted(p.name for p in folder.glob("*.md")) if folder.is_dir() else []

    def read(self, name, out="out"):
        return (self.root / out / name).read_text()


class EmitTests(SkillCommandCase):
    def test_one_command_per_skill_named_by_its_id(self):
        plugin = self.plugin("ef")
        self.skill("ef/skills/init", "init")
        self.skill("ef/skills/review", "ef:review")
        self.skill("ef/skills/code-check", "code-check")
        self.run_cli(plugin / "skills")
        self.assertEqual(self.files(), ["code-check.md", "ef-init.md", "ef-review.md"])

    def test_the_command_is_thin_and_loads_the_skill_by_name(self):
        plugin = self.plugin("ef")
        self.skill("ef/skills/init", "init", description="Starts a ticket.")
        self.run_cli(plugin)
        text = self.read("ef-init.md")
        self.assertIn("description: Starts a ticket.", text)
        self.assertIn("`init`", text)
        self.assertIn("skill tool", text)
        self.assertIn("$ARGUMENTS", text)
        self.assertIn(sync_commands.GENERATED_MARKER, text)
        self.assertLess(len(text), 900, "a wrapper must stay thin")

    def test_a_folded_description_is_joined_not_left_as_a_marker(self):
        plugin = self.plugin("ef")
        path = self.root / "ef" / "skills" / "init" / "SKILL.md"
        path.parent.mkdir(parents=True)
        path.write_text("---\nname: init\ndescription: >\n  First line\n  second line.\n---\n\nBody.\n")
        self.run_cli(plugin)
        text = self.read("ef-init.md")
        self.assertIn("First line second line.", text)
        self.assertNotIn("description: >", text)

    def test_a_quoted_description_loses_its_quotes(self):
        plugin = self.plugin("ef")
        self.skill("ef/skills/init", "init", description='"Plain: text"')
        self.run_cli(plugin)
        self.assertIn('description: "Plain: text"', self.read("ef-init.md"))

    def test_a_missing_description_gets_a_placeholder_and_a_warning(self):
        plugin = self.plugin("ef")
        self.skill("ef/skills/init", "init", description=None)
        result = self.run_cli(plugin)
        self.assertIn("TODO", self.read("ef-init.md"))
        self.assertIn("description missing", result.stdout)

    def test_a_long_description_is_cut_to_the_opencode_cap_with_a_warning(self):
        plugin = self.plugin("ef")
        self.skill("ef/skills/init", "init", description="x" * 1500)
        result = self.run_cli(plugin)
        line = [ln for ln in self.read("ef-init.md").splitlines() if ln.startswith("description:")][0]
        self.assertLessEqual(len(line) - len("description: "), 1024)
        self.assertIn("cut to 1024", result.stdout)

    def test_skills_that_are_not_user_invocable_get_no_command(self):
        plugin = self.plugin("ef")
        self.skill("ef/skills/init", "init")
        self.skill("ef/skills/hidden", "hidden-ref", extra="user-invocable: false\n")
        result = self.run_cli(plugin)
        self.assertEqual(self.files(), ["ef-init.md"])
        self.assertIn("hidden-ref", result.stdout)
        self.assertIn("user-invocable: false", result.stdout)

    def test_a_skill_the_model_may_not_auto_invoke_still_gets_one(self):
        plugin = self.plugin("ef")
        self.skill("ef/skills/manual", "manual-run", extra="disable-model-invocation: true\n")
        self.run_cli(plugin)
        self.assertEqual(self.files(), ["manual-run.md"])


class InputTests(SkillCommandCase):
    def setUp(self):
        super().setUp()
        self.plugin("ef")
        self.skill("ef/skills/alpha", "alpha-run")
        self.skill("ef/skills/beta", "beta-run")

    def test_a_skill_md_file(self):
        self.run_cli(self.root / "ef" / "skills" / "alpha" / "SKILL.md")
        self.assertEqual(self.files(), ["alpha-run.md"])

    def test_a_skill_folder(self):
        self.run_cli(self.root / "ef" / "skills" / "alpha")
        self.assertEqual(self.files(), ["alpha-run.md"])

    def test_a_folder_of_skills(self):
        self.run_cli(self.root / "ef" / "skills")
        self.assertEqual(self.files(), ["alpha-run.md", "beta-run.md"])

    def test_a_plugin_folder_ignores_its_commands_and_docs(self):
        (self.root / "ef" / "commands").mkdir()
        (self.root / "ef" / "commands" / "deploy.md").write_text("---\ndescription: d\n---\n\nRun.\n")
        (self.root / "ef" / "README.md").write_text("# Readme\n")
        self.run_cli(self.root / "ef")
        self.assertEqual(self.files(), ["alpha-run.md", "beta-run.md"])

    def test_several_inputs_are_combined(self):
        self.run_cli(self.root / "ef" / "skills" / "alpha", self.root / "ef" / "skills" / "beta")
        self.assertEqual(self.files(), ["alpha-run.md", "beta-run.md"])

    def test_the_same_skill_named_twice_is_written_once_not_refused_as_a_clash(self):
        self.run_cli(self.root / "ef", self.root / "ef" / "skills" / "alpha")
        self.assertEqual(self.files(), ["alpha-run.md", "beta-run.md"])

    def test_the_same_skill_through_a_dotdot_path_is_still_one_skill(self):
        self.run_cli(self.root / "ef" / "skills" / "alpha", self.root / "ef" / "skills" / ".." / "skills" / "alpha")
        self.assertEqual(self.files(), ["alpha-run.md"])

    def test_tests_fixtures_and_hidden_folders_are_not_searched(self):
        self.skill("ef/skills/tests/fake", "fake-test")
        self.skill("ef/skills/fixtures/fake", "fake-fixture")
        self.skill("ef/skills/.hidden/fake", "fake-hidden")
        self.run_cli(self.root / "ef")
        self.assertEqual(self.files(), ["alpha-run.md", "beta-run.md"])

    def test_no_skills_found_is_an_error(self):
        empty = self.root / "empty"
        empty.mkdir()
        result = self.run_cli(empty, check=False)
        self.assertEqual(result.returncode, 1)
        self.assertIn("no skills", result.stderr)

    def test_without_the_flag_the_inputs_are_commands_as_before(self):
        commands = self.root / "ef" / "commands"
        commands.mkdir()
        (commands / "deploy.md").write_text("---\ndescription: Deploys.\n---\n\nRun the deploy.\n")
        self.run_cli(commands, with_flag=False)
        self.assertEqual(self.files(), ["deploy.md"])
        self.assertNotIn("skill tool", self.read("deploy.md"))


class PluginPrefixTests(SkillCommandCase):
    def test_the_prefix_comes_from_plugin_json(self):
        self.plugin("ef-ticket-to-pr", folder="some-checkout-folder")
        self.skill("some-checkout-folder/skills/init", "init")
        self.run_cli(self.root / "some-checkout-folder")
        self.assertEqual(self.files(), ["ef-ticket-to-pr-init.md"])

    def test_without_plugin_json_the_prefix_is_the_folder_that_holds_skills(self):
        self.skill("acme/skills/deploy", "deploy")
        self.run_cli(self.root / "acme")
        self.assertEqual(self.files(), ["acme-deploy.md"])

    def test_a_loose_skill_with_no_plugin_stays_bare(self):
        self.skill("loose/foo", "foo")
        self.run_cli(self.root / "loose" / "foo")
        self.assertEqual(self.files(), ["foo.md"])


class ClashTests(SkillCommandCase):
    def test_two_skills_that_map_to_one_id_are_both_refused_and_the_rest_still_written(self):
        plugin = self.plugin("ef")
        self.skill("ef/skills/a", "ef:init")
        self.skill("ef/skills/b", "init")      # also ef-init
        self.skill("ef/skills/c", "fine-one")
        result = self.run_cli(plugin, check=False)
        self.assertEqual(result.returncode, 1, result.stdout + result.stderr)
        self.assertEqual(self.files(), ["fine-one.md"])
        self.assertIn("REFUSED", result.stderr)
        self.assertIn("ef-init", result.stderr)

    def test_an_existing_hand_written_command_is_never_overwritten(self):
        plugin = self.plugin("ef")
        self.skill("ef/skills/init", "init")
        out = self.root / "out"
        out.mkdir()
        mine = out / "ef-init.md"
        mine.write_text("---\ndescription: mine\n---\n\nMy own command.\n")
        result = self.run_cli(plugin, check=False)
        self.assertEqual(result.returncode, 1)
        self.assertEqual(mine.read_text(), "---\ndescription: mine\n---\n\nMy own command.\n")
        self.assertIn("REFUSED", result.stderr)
        self.assertIn("not generated", result.stderr)

    def test_a_command_generated_from_a_different_source_is_not_overwritten(self):
        plugin = self.plugin("ef")
        self.skill("ef/skills/deploy", "deploy-it")
        commands = self.root / "ef" / "commands"
        commands.mkdir()
        (commands / "deploy-it.md").write_text("---\ndescription: Deploys.\n---\n\nRun the deploy.\n")
        subprocess.run(
            [sys.executable, str(SCRIPT_DIR / "sync_commands.py"), str(commands), "--out-dir", str(self.root / "out"),
             "--opencode-version", "1", "--manifest", str(self.manifest)],
            cwd=str(self.root), capture_output=True, text=True, check=True,
        )
        before = self.read("deploy-it.md")
        result = self.run_cli(plugin, check=False)
        self.assertEqual(result.returncode, 1)
        self.assertEqual(self.read("deploy-it.md"), before)
        self.assertIn("different source", result.stderr)

    def test_running_again_regenerates_its_own_files(self):
        plugin = self.plugin("ef")
        self.skill("ef/skills/init", "init", description="First.")
        self.run_cli(plugin)
        self.skill("ef/skills/init", "init", description="Second.")
        self.run_cli(plugin)
        self.assertEqual(self.files(), ["ef-init.md"])
        self.assertIn("Second.", self.read("ef-init.md"))

    def test_the_other_folder_of_the_same_name_is_reported_not_ignored(self):
        plugin = self.plugin("ef")
        self.skill("ef/skills/init", "init")
        old = self.root / "base" / "command"
        old.mkdir(parents=True)
        (old / "ef-init.md").write_text("---\ndescription: old\n---\n\nOld.\n")
        result = self.run_cli(plugin, out="base/commands", version=2)
        self.assertIn("duplicate command 'ef-init'", result.stdout)


class DryRunAndManifestTests(SkillCommandCase):
    def test_a_dry_run_writes_nothing_and_says_what_it_would_do(self):
        plugin = self.plugin("ef")
        self.skill("ef/skills/init", "init")
        result = self.run_cli(plugin, "--dry-run")
        self.assertEqual(self.files(), [])
        self.assertFalse(self.manifest.exists())
        self.assertIn("ef-init", result.stdout)

    def test_the_manifest_records_the_skill_as_the_source(self):
        plugin = self.plugin("ef")
        skill = self.skill("ef/skills/init", "init")
        self.run_cli(plugin)
        generated = json.loads(self.manifest.read_text())["generated"]
        (entry,) = generated.values()
        self.assertEqual(Path(entry["source"]).resolve(), skill.resolve())
        self.assertEqual(json.loads(self.manifest.read_text())["opencode_version"], 1)

    def drift(self):
        return subprocess.run(
            [sys.executable, str(SCRIPT_DIR / "check_drift.py"), "--check", "--manifest", str(self.manifest)],
            cwd=str(self.root), capture_output=True, text=True,
        )

    def test_the_drift_check_is_clean_until_a_wrapper_is_edited_or_its_skill_changes(self):
        plugin = self.plugin("ef")
        skill = self.skill("ef/skills/init", "init")
        self.run_cli(plugin)
        self.assertEqual(self.drift().returncode, 0, self.drift().stdout)
        skill.write_text(skill.read_text() + "\nMore steps.\n")
        result = self.drift()
        self.assertEqual(result.returncode, 1)
        self.assertIn("CANONICAL_CHANGED", result.stdout)

    def test_a_hand_edited_wrapper_is_drift(self):
        plugin = self.plugin("ef")
        self.skill("ef/skills/init", "init")
        self.run_cli(plugin)
        wrapper = self.root / "out" / "ef-init.md"
        wrapper.write_text(wrapper.read_text() + "\nHand edit.\n")
        result = self.drift()
        self.assertEqual(result.returncode, 1)
        self.assertIn("GENERATED_EDITED", result.stdout)


class ValidatorTests(SkillCommandCase):
    def test_output_validates_on_both_versions(self):
        plugin = self.plugin("ef")
        self.skill("ef/skills/init", "init", description="Starts a ticket.")
        self.skill("ef/skills/review", "ef:review", description="x" * 1500)
        for version in (1, 2):
            with self.subTest(version=version):
                out = f"o{version}"
                self.run_cli(plugin, version=version, out=out)
                for path in sorted((self.root / out).glob("*.md")):
                    findings = validate_dual.validate_file(path, "oc-command", "both", version)
                    self.assertEqual([f.rule for f in findings if f.sev == "FAIL"], [], f"{path.name}: {[f.rule for f in findings]}")

    def test_the_default_folder_is_command_on_v1_and_commands_on_v2(self):
        plugin = self.plugin("ef")
        self.skill("ef/skills/init", "init")
        for version, folder in ((1, ".opencode/command"), (2, ".opencode/commands")):
            with self.subTest(version=version):
                cmd = [sys.executable, str(SCRIPT_DIR / "sync_commands.py"), "--skill-commands", str(plugin),
                       "--opencode-version", str(version), "--manifest", str(self.root / f"m{version}.json")]
                result = subprocess.run(cmd, cwd=str(self.root), capture_output=True, text=True)
                self.assertEqual(result.returncode, 0, result.stdout + result.stderr)
                self.assertTrue((self.root / folder / "ef-init.md").is_file(), result.stdout)


if __name__ == "__main__":
    unittest.main()
