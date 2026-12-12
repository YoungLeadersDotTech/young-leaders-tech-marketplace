"""T-03-04a, T-06-01, T-06-02, KTLO B-154 (T-B154-02): the host's background full check treats the Dashboard's own pane
value as readable by guests (PNL-002 exempt), and says a cross-marketplace read as an INFO row (PNL-003).

Split from test_panel_check.py (ARCH-005: a test file over 15 test functions is flagged as too large). The setup
(`GOOD`, `write`) is shared in `panel_check_support.py`.
"""
import json
import sys

from panel_check_support import GOOD, VALIDATORS, write  # noqa: E402

import panel_check  # noqa: E402

# The marketplace the panels in these tests come from, read from GOOD so it follows the copy's own name
# (GOOD's sourceMarketplace is not a literal here).
HOME = GOOD["sourceMarketplace"]

# KTLO B-154 (T-B154-02, SEC-010b): the Dashboard's pane value is exempt from
# PNL-002 for every guest, but a guest from another marketplace reading them is said, as an
# INFO row (PNL-003) in `info`, not `reasons`, so it never fails or warns the panel.
HOST_STATE = ["marketplace-dashboard.pane"]

def test_a_guest_from_the_dashboards_own_marketplace_reading_its_state_has_no_row(tmp_path):
    panel = {**GOOD, "requiredState": HOST_STATE}
    out = panel_check.check(write(tmp_path, panel), plugin="guest-panel", marketplace=HOME, host_marketplace=HOME)
    assert out == {"status": "pass", "reasons": []}

def test_a_guest_from_another_marketplace_reading_its_state_gets_an_info_row_and_still_passes(tmp_path):
    panel = {**GOOD, "sourceMarketplace": "elsewhere", "requiredState": HOST_STATE}
    out = panel_check.check(write(tmp_path, panel), plugin="guest-panel", marketplace="elsewhere", host_marketplace=HOME)
    assert out["status"] == "pass"
    assert out["reasons"] == []
    assert [r.split(":")[0] for r in out["info"]] == ["PNL-003"]

def test_the_info_row_is_untested_when_either_marketplace_is_unknown(tmp_path):
    panel = {**GOOD, "requiredState": HOST_STATE}
    for mine, host in [(None, HOME), (HOME, None), (None, None)]:
        out = panel_check.check(write(tmp_path, panel), plugin="guest-panel", marketplace=mine, host_marketplace=host)
        assert "info" not in out, (mine, host)

def test_another_plugins_other_state_is_still_a_pnl_002_warning_for_every_guest(tmp_path):
    panel = {**GOOD, "requiredState": ["other-plugin.secret"]}
    out = panel_check.check(write(tmp_path, panel), plugin="guest-panel", marketplace=HOME, host_marketplace=HOME)
    assert [r.split(":")[0] for r in out["reasons"]] == ["PNL-002"]

def test_only_the_pane_key_of_the_dashboard_is_a_host_value(tmp_path):
    for key in ["marketplace-dashboard.rows", "marketplace-dashboard.plan", "x-marketplace-dashboard.pane", "marketplace-dashboard.pane\n"]:
        panel = {**GOOD, "requiredState": [key]}
        out = panel_check.check(write(tmp_path, panel), plugin="guest-panel", marketplace=HOME)
        assert [r.split(":")[0] for r in out["reasons"]] == ["PNL-002"], key

def test_the_host_marketplace_option_reaches_the_command_line(tmp_path):
    import subprocess

    panel = {**GOOD, "sourceMarketplace": "elsewhere", "requiredState": HOST_STATE}
    run = subprocess.run(
        [sys.executable, str(VALIDATORS / "panel_check.py"), "--panel", str(write(tmp_path, panel)),
         "--plugin", "guest-panel", "--marketplace", "elsewhere", "--host-marketplace", HOME],
        capture_output=True, text=True,
    )
    assert run.returncode == 0
    assert "PNL-003" in json.loads(run.stdout)["info"][0]
