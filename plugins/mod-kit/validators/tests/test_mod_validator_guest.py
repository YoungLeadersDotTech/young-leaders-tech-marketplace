"""Guest rules: a mod reads no other plugin's state (MOD-GUEST-001) and a guest panel declares itself properly (MOD-GUEST-002)."""
import json
import re
from pathlib import Path

from mod_validator_support import PREFIX, hits, make_mod, run

DATA = Path(__file__).resolve().parent.parent / "data" / "guest.json"
DASHBOARD =Path(__file__).resolve().parents[4] / "plugins" / "marketplace-dashboard"

def mod(tmp_path, files, **kw):
    """A mod called demo beside two other plugins, in a marketplace called acme-work."""
    return make_mod(tmp_path, files, siblings=("other", "mod-kit"), marketplace="acme-work", **kw)

def test_a_mod_reading_another_plugins_state_atom_is_found(tmp_path):
    """A mod reading another plugin's state atom is found."""
    src = "const PLAN = { plugin: 'other', key: 'plan' }\nexport const read = ($) => $.state.get(PLAN)\n"
    found = hits(run(mod(tmp_path, {"hooks/register.ts": src})), "MOD-GUEST-001")
    assert len(found) == 1 and found[0]["line"] == 1 and "other" in found[0]["message"]

def test_a_mods_own_atom_and_the_kit_registry_are_not_findings(tmp_path):
    """A mod's own atom and the kit registry are not findings."""
    src = (
        "const A = { plugin: 'demo', key: 'a' }\n"
        f"const B = {{ plugin: '{PREFIX}demo', key: 'b' }}\n"
        "const C = { plugin: 'mod-kit', key: 'panels' }\n"
        'const D = { key: "d", plugin: "demo" }\n'
    )
    assert hits(run(mod(tmp_path, {"hooks/register.ts": src})), "MOD-GUEST-001") == []

def test_the_shared_list_is_data_so_an_empty_list_finds_the_registry_too(tmp_path):
    """The shared list is data so an empty list finds the registry too."""
    src = "const C = { plugin: 'mod-kit', key: 'panels' }\n"
    m = mod(tmp_path, {"hooks/register.ts": src})
    assert len(hits(run(m, {"guest": {"shared_state_plugins": []}}), "MOD-GUEST-001")) == 1

def test_a_config_row_of_another_plugin_is_found(tmp_path):
    """A config row of another plugin is found."""
    src = (
        "const rows = await $.config.list()\n"
        "const mine = rows.find(r => r.key === 'demo.sort')\n"
        "const theirs = rows.find(r => r.key === 'other.planSort')\n"
    )
    found = hits(run(mod(tmp_path, {"hooks/register.ts": src})), "MOD-GUEST-001")
    assert [f["line"] for f in found] == [3]

def test_a_foreign_atom_in_a_comment_or_a_test_is_not_a_finding(tmp_path):
    """A foreign atom in a comment or a test is not a finding."""
    files = {
        "hooks/register.ts": "// { plugin: 'other', key: 'plan' }\nexport const x = 1\n",
        "tests/read.test.ts": "const P = { plugin: 'other', key: 'plan' }\n",
    }
    assert hits(run(mod(tmp_path, files)), "MOD-GUEST-001") == []

def test_a_dotted_file_name_compared_to_a_key_is_not_another_plugins_config_row(tmp_path):
    """A dotted file name such as 'package.json' compared to .key is not read as another plugin's /config row."""
    src = "const f = files.find(f => f.key === 'package.json')\nconst g = rows.find(r => r.key === 'other.planSort')\n"
    found = hits(run(mod(tmp_path, {"hooks/register.ts": src})), "MOD-GUEST-001")
    assert [f["line"] for f in found] == [2]

def test_the_yielded_list_in_data_is_the_dashboards_own_constant():
    """The yielded list in data is the dashboards own constant, and every reserved key is listed."""
    data = json.loads(DATA.read_text(encoding="utf-8"))
    source = (DASHBOARD / "hooks" / "host-logic.ts").read_text(encoding="utf-8")
    const = re.search(r"BUILTIN_PANEL_IDS: readonly string\[\] = \[([^\]]*)\]", source)
    assert const, "BUILTIN_PANEL_IDS not found in the Dashboard's host-logic.ts"
    assert sorted(re.findall(r"'([^']+)'", const.group(1))) == sorted(data["yielded_builtin_ids"])
    reserved = re.search(r"RESERVED_KEYS = new Set\(\[([^\]]*)\]", source)
    assert reserved, "RESERVED_KEYS not found in the Dashboard's host-logic.ts"
    named = set(data["yielded_builtin_ids"]) | set(data["other_builtin_ids"])
    assert set(re.findall(r"'([^']+)'", reserved.group(1))) <= named
