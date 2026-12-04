"""A real-world config on both OpenCode versions (T-13).

The config here is the ai-os-personal repo's own opencode.json: V1 shape, ten
skill folders, an allow-all skill rule with one deny after it, and instructions.
It must keep working, so this checks that it validates on v1 and v2, that its
conversion to V2 validates and keeps the same meaning, and that the one skill it
denies stays denied while every other skill stays allowed, in both formats.

Two layers. SNAPSHOT is a copy of the file, so the checks always run. The live
test reads the real file when it can be found (OPENCODE_SYNC_REAL_CONFIG, else
~/Projects/ai-os-personal/opencode.json) and is skipped, with the reason, when it
cannot, because that repo is not part of this one.
"""

import copy
import json
import os
import sys
import tempfile
import unittest
from pathlib import Path


SCRIPT_DIR = Path(__file__).resolve().parents[1] / "skills" / "opencode-sync" / "scripts"
sys.path.insert(0, str(SCRIPT_DIR))

import ingest_source  # noqa: E402
import validate_dual  # noqa: E402


SNAPSHOT = {
    "$schema": "https://opencode.ai/config.json",
    "skills": {
        "paths": [
            "plugins/claude-code-patterns/skills",
            "plugins/content-creation/skills",
            "plugins/google-workspace/skills",
            "plugins/transition-research/skills",
            "plugins/john-conneely/skills",
            "plugins/claude-alias-setup",
            "plugins/north-star-check/skills",
            "plugins/memory-os/skills",
            "plugins/skills-toolkit/skills",
            "plugins/plugin-html-demo/skills",
        ]
    },
    "instructions": ["AGENTS.md", "~/work-registry/memory/memory.md"],
    "permission": {"skill": {"*": "allow", "john-conneely": "deny"}},
}

DENIED = "john-conneely"
ALLOWED = ["content-creation", "memory-os", "skills-toolkit", "google-workspace", "north-star-check"]

REAL_PATH = Path(
    os.environ.get("OPENCODE_SYNC_REAL_CONFIG", Path.home() / "Projects" / "ai-os-personal" / "opencode.json")
)


def effective_v1(cfg, skill):
    """What a V1 config decides for one skill name: its own rule, else the * rule."""
    rules = (cfg.get("permission") or {}).get("skill")
    if isinstance(rules, str):
        return rules
    rules = rules or {}
    return rules.get(skill, rules.get("*"))


def effective_v2(cfg, skill):
    """What a V2 config decides: the last rule that matches the skill name or *."""
    decided = None
    for rule in cfg.get("permissions") or []:
        if rule.get("action") == "skill" and rule.get("resource") in (skill, "*"):
            decided = rule.get("effect")
    return decided


def make_folders(root, cfg):
    for entry in cfg["skills"]["paths"]:
        (root / entry).mkdir(parents=True, exist_ok=True)


def findings_for(path, major):
    return validate_dual.validate_file(path, "config", "both", major)


def rules(findings):
    return sorted(f.rule for f in findings)


class SnapshotTests(unittest.TestCase):
    def setUp(self):
        self._td = tempfile.TemporaryDirectory()
        self.root = Path(self._td.name).resolve()
        make_folders(self.root, SNAPSHOT)
        self.v1_path = self.root / "opencode.json"
        self.v1_path.write_text(json.dumps(SNAPSHOT, indent=2) + "\n")

    def tearDown(self):
        self._td.cleanup()

    def converted(self):
        out, _notes = ingest_source.config_to_v2(copy.deepcopy(SNAPSHOT))
        return out

    def write_v2(self):
        path = self.root / "v2" / "opencode.json"
        path.parent.mkdir()
        for entry in SNAPSHOT["skills"]["paths"]:
            (path.parent / entry).mkdir(parents=True)
        path.write_text(json.dumps(self.converted(), indent=2) + "\n")
        return path

    def test_it_validates_cleanly_on_v1(self):
        self.assertEqual(rules(findings_for(self.v1_path, 1)), [])

    def test_on_v2_it_is_still_read_and_only_says_it_is_not_native(self):
        found = findings_for(self.v1_path, 2)
        self.assertEqual(rules(found), ["OC-12"])
        self.assertEqual({f.sev for f in found}, {"WARN"})

    def test_the_converted_file_validates_cleanly_on_v2(self):
        self.assertEqual(rules(findings_for(self.write_v2(), 2)), [])

    def test_the_converted_file_is_flagged_on_v1_as_not_readable_there(self):
        found = findings_for(self.write_v2(), 1)
        self.assertEqual(rules(found), ["OC-12"])

    def test_the_conversion_is_one_format_not_a_mix(self):
        self.assertEqual(ingest_source.config_format(SNAPSHOT), "v1")
        self.assertEqual(ingest_source.config_format(self.converted()), "v2")

    def test_the_skill_folders_survive_in_order(self):
        self.assertEqual(self.converted()["skills"], SNAPSHOT["skills"]["paths"])

    def test_other_keys_survive(self):
        out = self.converted()
        self.assertEqual(out["$schema"], SNAPSHOT["$schema"])
        self.assertEqual(out["instructions"], SNAPSHOT["instructions"])

    def test_the_input_is_not_changed_by_converting_it(self):
        before = copy.deepcopy(SNAPSHOT)
        ingest_source.config_to_v2(SNAPSHOT)
        self.assertEqual(SNAPSHOT, before)

    def test_the_denied_skill_stays_denied_and_the_rest_stay_allowed_in_both_formats(self):
        out = self.converted()
        for label, decide, cfg in (("v1", effective_v1, SNAPSHOT), ("v2", effective_v2, out)):
            with self.subTest(format=label):
                self.assertEqual(decide(cfg, DENIED), "deny")
                for name in ALLOWED:
                    self.assertEqual(decide(cfg, name), "allow", name)

    def test_the_v2_deny_comes_after_the_allow_all(self):
        rules_ = [r for r in self.converted()["permissions"] if r["action"] == "skill"]
        self.assertEqual([(r["resource"], r["effect"]) for r in rules_], [("*", "allow"), (DENIED, "deny")])

    def test_converting_twice_changes_nothing(self):
        once = self.converted()
        twice, _notes = ingest_source.config_to_v2(copy.deepcopy(once))
        self.assertEqual(twice, once)

    def test_writing_v2_into_the_v1_file_is_refused_unless_asked_to_convert(self):
        action, message = ingest_source.check_write(SNAPSHOT, 2, convert=False)
        self.assertEqual(action, "refuse")
        self.assertIn("--convert-config", message)
        self.assertEqual(ingest_source.check_write(SNAPSHOT, 2, convert=True)[0], "convert")
        self.assertEqual(ingest_source.check_write(SNAPSHOT, 1, convert=False)[0], "ok")

    def test_merging_into_the_converted_file_keeps_the_deny_last(self):
        merged = ingest_source.merge_opencode(
            self.converted(),
            {"skills": {"paths": ["plugins/new-one/skills"]}, "permission": {"skill": {"*": "allow"}}},
            major=2,
        )
        self.assertEqual(effective_v2(merged, DENIED), "deny")
        self.assertEqual(effective_v2(merged, "new-one"), "allow")
        self.assertIn("plugins/new-one/skills", merged["skills"])

    # Negative controls: prove the checks above can actually fail.

    def test_control_a_deny_before_the_allow_all_is_seen_as_allowed_and_flagged(self):
        broken = {"permissions": [
            {"action": "skill", "resource": DENIED, "effect": "deny"},
            {"action": "skill", "resource": "*", "effect": "allow"},
        ]}
        self.assertEqual(effective_v2(broken, DENIED), "allow")
        path = self.root / "broken" / "opencode.json"
        path.parent.mkdir()
        path.write_text(json.dumps(broken))
        self.assertIn("OC-14", rules(findings_for(path, 2)))

    def test_control_a_missing_skill_folder_is_reported(self):
        cfg = copy.deepcopy(SNAPSHOT)
        cfg["skills"]["paths"].append("plugins/does-not-exist/skills")
        path = self.root / "gone" / "opencode.json"
        path.parent.mkdir()
        path.write_text(json.dumps(cfg))
        self.assertIn("OC-13", rules(findings_for(path, 1)))


@unittest.skipUnless(REAL_PATH.is_file(), f"no real opencode.json at {REAL_PATH} (set OPENCODE_SYNC_REAL_CONFIG)")
class LiveConfigTests(unittest.TestCase):
    """The same promises, checked on the file itself."""

    @classmethod
    def setUpClass(cls):
        cls.cfg = json.loads(REAL_PATH.read_text())

    def skill_folders(self):
        """The skill folders the file lists, whichever format it is in."""
        skills = self.cfg.get("skills")
        return skills if isinstance(skills, list) else (skills or {}).get("paths", [])

    def test_it_is_in_one_format_not_a_mix(self):
        self.assertIn(ingest_source.config_format(self.cfg), ("v1", "v2"))

    def test_it_validates_with_no_failure_and_no_missing_folder_on_both_versions(self):
        for major in (1, 2):
            with self.subTest(major=major):
                found = findings_for(REAL_PATH, major)
                self.assertEqual([f.rule for f in found if f.sev == "FAIL"], [])
                self.assertNotIn("OC-13", rules(found), [f.msg for f in found])
                self.assertNotIn("OC-14", rules(found))

    def test_every_skills_path_exists(self):
        self.assertTrue(self.skill_folders(), "the file lists no skill folders")
        for entry in self.skill_folders():
            self.assertTrue((REAL_PATH.parent / entry).exists(), entry)

    def test_the_denied_skill_is_still_denied_and_the_rest_allowed(self):
        """On a V1 file this also checks the conversion; on a V2 file it checks the file itself."""
        if ingest_source.config_format(self.cfg) == "v1":
            out, _notes = ingest_source.config_to_v2(copy.deepcopy(self.cfg))
            self.assertEqual(ingest_source.config_format(out), "v2")
            pairs = ((effective_v1, self.cfg), (effective_v2, out))
        else:
            pairs = ((effective_v2, self.cfg),)
        for decide, cfg in pairs:
            self.assertEqual(decide(cfg, DENIED), "deny")
            for name in ALLOWED:
                self.assertEqual(decide(cfg, name), "allow", name)


if __name__ == "__main__":
    unittest.main()
