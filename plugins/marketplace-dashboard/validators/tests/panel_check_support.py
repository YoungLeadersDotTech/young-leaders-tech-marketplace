"""Shared setup for the Panel check tests (test_panel_check.py and test_panel_check_host_state.py): the validators
folder on `sys.path`, a good panel and the `write` helper."""
import json
import sys
from pathlib import Path

HERE = Path(__file__).resolve().parent
VALIDATORS = HERE.parent
sys.path.insert(0, str(VALIDATORS))

GOOD = {
    "id": "plan",
    "title": "Plan",
    "contractVersion": 1,
    "requiredState": ["sample-panel.activePlan"],
    "sourceMarketplace": "home-market",
}

def write(tmp_path, panel):
    p = tmp_path / "panel.json"
    p.write_text(json.dumps(panel))
    return p
