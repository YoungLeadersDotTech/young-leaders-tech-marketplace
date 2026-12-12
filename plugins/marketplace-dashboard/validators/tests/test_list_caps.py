"""Every capped list in register.tsx draws its Show all / Hide control through capControl (hooks/list-cap.ts).

User report 2026-11-17: expanding an item in a list lost the list's Show all control. The rule is one
helper (hooks/list-cap.ts, `capControl`) that decides the control from the count and the cap alone; this test
holds every list register.tsx caps to it, so a new capped list cannot be added without its control.
"""

import re
from pathlib import Path

HOOKS = Path(__file__).resolve().parents[2] / "hooks"
REGISTER = (HOOKS / "register.tsx").read_text()
CAP = (HOOKS / "list-cap.ts").read_text()

# Every call that cuts a list to a cap in register.tsx, and the capped list it belongs to.
CUTTERS = {
    "sessionsShown(": "sessions",
}

def registered_lists():
    block = re.search(r"CAPPED_LISTS = \[([^\]]*)\]", CAP).group(1)
    return re.findall(r"'([a-z-]+)'", block)

def test_every_registered_list_is_drawn_through_capcontrol():
    drawn = re.findall(r"capControl\('([a-z-]+)'", REGISTER)
    assert sorted(set(drawn)) == sorted(registered_lists())
    # Once each: two controls for one list would both toggle it.
    assert len(drawn) == len(set(drawn))

def test_every_call_that_caps_a_list_has_a_registered_control():
    for call, name in CUTTERS.items():
        if call in REGISTER:
            assert name in registered_lists(), f"{call} caps a list with no capControl entry"
            assert f"capControl('{name}'" in REGISTER, f"{call} caps the {name} list but register.tsx draws no control for it"
