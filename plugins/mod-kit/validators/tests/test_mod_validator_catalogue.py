"""The rule catalogue (rules/*.json) and the checks that implement it stay one list, and the docs say how to use it."""
import json
import re
from pathlib import Path

import mod_validator
import mod_validator_support  # noqa: F401

VALIDATORS = Path(__file__).resolve().parent.parent
PLUGIN = VALIDATORS.parent
GOTCHAS = PLUGIN / "skills" / "mod-builder" / "references" / "gotchas.md"
BUILDER = (PLUGIN / "skills" / "mod-builder" / "SKILL.md").read_text(encoding="utf-8")
README = (PLUGIN / "README.md").read_text(encoding="utf-8")
WRAPPER = PLUGIN / "skills" / "run-mod-validator" / "SKILL.md"

RULE_KEYS = {"id", "claim", "kill_condition", "severity", "check", "sources", "last_verified"}

def catalogue():
    """Helper for the tests in this file."""
    rules = []
    for path in sorted((VALIDATORS / "rules").glob("*.json")):
        rules.extend(json.loads(path.read_text(encoding="utf-8"))["rules"])
    return rules

def test_every_rule_has_its_fields_and_a_unique_id():
    """Every rule has its fields and a unique id."""
    rules = catalogue()
    assert rules
    seen = set()
    for rule in rules:
        assert RULE_KEYS <= set(rule), rule.get("id")
        assert re.fullmatch(r"MOD-[A-Z]+-\d{3}", rule["id"]), rule["id"]
        assert rule["severity"] in {"fail", "warn", "info"}
        assert rule["id"] not in seen
        seen.add(rule["id"])

def test_every_rule_has_a_check_and_every_check_has_a_rule():
    """Every rule has a check and every check has a rule."""
    registry = mod_validator.load_checks()
    named = {r["check"] for r in catalogue()}
    assert named <= set(registry), named - set(registry)
    assert set(registry) <= named, set(registry) - named

def test_every_rule_names_where_it_came_from_and_every_source_exists():
    """Every rule names where it came from and every source exists."""
    for rule in catalogue():
        assert rule["sources"], rule["id"]
        for source in rule["sources"]:
            if source.startswith("gotchas.md"):
                needle = source.split(":", 1)[1].strip()
                assert needle in GOTCHAS.read_text(encoding="utf-8"), (rule["id"], needle)

def test_the_last_verified_dates_are_quoted_iso_dates():
    """The last verified dates are quoted iso dates."""
    for rule in catalogue():
        assert re.fullmatch(r"\d{4}-\d{2}-\d{2}", rule["last_verified"]), rule["id"]

def test_each_rule_has_a_test_that_fires_it():
    """Each rule has a test that fires it."""
    tests = "".join(p.read_text(encoding="utf-8") for p in (VALIDATORS / "tests").glob("test_mod_validator_*.py"))
    for rule in catalogue():
        assert f'"{rule["id"]}"' in tests, f"{rule['id']} has no test that names it"

def test_mod_builder_step_5_runs_the_validator_and_step_10_turns_a_gotcha_into_a_rule():
    """Mod builder step 5 runs the validator and step 10 turns a gotcha into a rule."""
    step5 = BUILDER.split("## Step 5")[1].split("## Step 6")[0]
    step10 = BUILDER.split("## Step 10")[1]
    assert "mod_validator.py" in step5 and "python3" in step5
    assert "rule" in step10 and "validators/rules" in step10 and "tests" in step10

def test_the_readme_says_how_to_run_the_validator_alone():
    """The readme says how to run the validator alone."""
    assert "python3" in README and "validators/mod_validator.py" in README
    section = README.split("## Mod validator")[1]
    assert "standard-library" in section.lower() or "standard library" in section.lower()
    assert "run-mod-validator" in section

def test_the_wrapper_skill_runs_the_runner_as_one_plain_command():
    """The wrapper skill runs the runner as one plain command."""
    text = WRAPPER.read_text(encoding="utf-8")
    assert text.startswith("---\nname: run-mod-validator\n")
    assert "mod_validator.py" in text
    description = re.search(r"^description:\s*(.+)$", text, re.M).group(1)
    assert len(description) <= 1536 and chr(0x2014) not in text
