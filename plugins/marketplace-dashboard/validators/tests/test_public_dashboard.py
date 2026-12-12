"""The public Dashboard holds nothing of the built-in plan, board or worker panels (plan T-12-26c slice 3, 26e, 26g, 26h).

Those panels ship with the plugins they belong to, so the Dashboard keeps what any marketplace needs: Session control,
the guest-panel machinery, Next steps, Mod check, Config and Decision. Each test here says one removed thing is gone, so a
change that brings one back fails. The private words themselves are held as token lists in mod-kit's validators/data/public.json, so
this file names none and the validator (the last test) is what finds them.
"""

import json
import re
import subprocess
import sys
from pathlib import Path

import pytest

from settings_table import settings

ROOT = Path(__file__).resolve().parents[2]
REPO = ROOT.parents[1]
HOOKS = ROOT / "hooks"

GONE_HOOKS = [
    "plan-logic.ts", "plan-panel.ts", "plan-signals.ts", "plan-tree.ts", "plan-view.ts", "pr-state.ts", "open-in.ts", "board.ts",
]
GONE_TESTS = [
    "plan-logic.test.ts", "plan-panel.test.ts", "plan-signals.test.ts", "plan-tree.test.ts", "plan-view.test.ts", "pr-state.test.ts",
    "open-in.test.ts", "plan-wiring.test.tsx", "tree-contract-spike.test.ts",
]
FRAMEWORK_WORD = "a2" + "a"

@pytest.mark.parametrize("name", GONE_HOOKS)
def test_the_built_in_plan_and_board_modules_are_gone(name):
    assert not (HOOKS / name).exists(), name

@pytest.mark.parametrize("name", GONE_TESTS)
def test_the_tests_of_the_built_in_panels_are_gone(name):
    assert not (ROOT / "tests" / name).exists(), name

def test_the_plan_pane_skill_and_the_hosts_own_panel_file_are_gone():
    assert not (ROOT / "skills" / "plan-pane").exists()
    assert not (ROOT / "panel.json").exists()
    assert (ROOT / "skills" / "show-dashboard" / "SKILL.md").is_file()

def test_the_plan_and_board_settings_are_gone_from_the_settings_table():
    config = settings()
    assert [k for k in config if re.search(r"plan|board", k, re.I)] == []
    assert config["sticky"]["default"] == ["sessions"]

def test_redact_is_a_setting_that_is_off_by_default():
    config = settings()
    assert config["redact"]["kind"] == "boolean" and config["redact"]["default"] is False

def test_no_hooks_file_names_the_internal_framework():
    # Comments and strings too: the public copy is read by people who do not have it. The other private words are the
    # validator's job (the last test), which reads them from its data.
    found = [path.name for path in sorted(HOOKS.glob("*")) if FRAMEWORK_WORD in path.read_text(encoding="utf-8")]
    assert found == []

def test_the_legacy_home_marketplace_seed_is_gone():
    consent = (HOOKS / "consent.ts").read_text(encoding="utf-8")
    assert "migrationSeed" not in consent and "LEGACY_HOME_MARKETPLACES" not in consent
    assert "migrationSeed" not in (HOOKS / "register.tsx").read_text(encoding="utf-8")

def test_the_mod_validator_finds_no_gate_or_public_finding():
    # The findings, not the skipped list: in the public copy MOD-PUBLIC-002 is skipped (no private data there), and a skip is no finding.
    out = subprocess.run([sys.executable, str(REPO / "plugins" / "mod-kit" / "validators" / "mod_validator.py"), str(ROOT), "--json"], capture_output=True, text=True)
    bad = [f"{f['rule']} {f['file']}:{f['line']} {f['message']}" for f in json.loads(out.stdout)["findings"] if f["rule"].startswith(("MOD-GATE", "MOD-PUBLIC"))]
    assert bad == [], "\n".join(bad)
