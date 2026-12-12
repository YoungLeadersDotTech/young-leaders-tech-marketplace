"""Guest panel rules (MOD-GUEST-002): a guest panel declares its marketplace and takes only the built-in ids the host yields, at any contract."""
import json
import re
import shutil
from pathlib import Path

from mod_validator_support import hits, make_mod, run

DATA = Path(__file__).resolve().parent.parent / "data" / "guest.json"
FIXTURES = Path(__file__).resolve().parent / "fixtures"
DASHBOARD = Path(__file__).resolve().parents[4] / "plugins" / "marketplace-dashboard"

def mod(tmp_path, files, **kw):
    """A mod called demo beside two other plugins, in a marketplace called acme-work."""
    return make_mod(tmp_path, files, siblings=("other", "mod-kit"), marketplace="acme-work", **kw)

def write_panel(m, rel, doc):
    """Write a panel file into the mod folder."""
    target = Path(m) / rel
    target.parent.mkdir(parents=True, exist_ok=True)
    target.write_text(json.dumps(doc))

def panel(**kw):
    """A valid guest panel for the marketplace called acme-work."""
    return {"id": "sub", "title": "Sub", "contractVersion": 5, "sourceMarketplace": "acme-work", **kw}

def test_a_guest_panel_from_the_marketplace_it_ships_from_is_clean(tmp_path):
    """A guest panel from the marketplace it ships from is clean."""
    m = mod(tmp_path, {})
    write_panel(m, "panel.json", panel())
    assert hits(run(m), "MOD-GUEST-002") == []

def test_a_guest_panel_with_the_wrong_or_no_source_marketplace_is_found(tmp_path):
    """A guest panel with the wrong or no source marketplace is found."""
    wrong = mod(tmp_path / "a", {})
    write_panel(wrong, "panel.json", panel(sourceMarketplace="somewhere-else"))
    found = hits(run(wrong), "MOD-GUEST-002")
    assert len(found) == 1 and "somewhere-else" in found[0]["message"] and found[0]["file"] == "panel.json"
    none = mod(tmp_path / "b", {})
    doc = panel()
    del doc["sourceMarketplace"]
    write_panel(none, "panel.json", doc)
    assert len(hits(run(none), "MOD-GUEST-002")) == 1

def test_the_extra_panels_are_read_too(tmp_path):
    """The extra panels are read too."""
    m = mod(tmp_path, {})
    write_panel(m, "panel.json", panel())
    write_panel(m, "panels/second.json", panel(id="second", sourceMarketplace="somewhere-else"))
    found = hits(run(m), "MOD-GUEST-002")
    assert [f["file"] for f in found] == ["panels/second.json"]

def test_a_guest_cannot_declare_a_built_in_id_the_host_never_yields(tmp_path):
    """A guest cannot declare a built-in id the host never yields."""
    m = mod(tmp_path, {})
    write_panel(m, "panel.json", panel(id="config"))
    found = hits(run(m), "MOD-GUEST-002")
    assert len(found) == 1 and "config" in found[0]["message"]

def test_a_guest_takes_over_a_yielded_built_in_at_any_contract(tmp_path):
    """A guest takes over a yielded built-in at any contract, because the host asks for none."""
    for number, contract in enumerate((1, 4, 5)):
        m = mod(tmp_path / str(number), {})
        write_panel(m, "panel.json", panel(id="plan", contractVersion=contract))
        assert hits(run(m), "MOD-GUEST-002") == []

def test_the_host_yields_a_built_in_whatever_the_guests_contract():
    """The host's yieldedBuiltins reads only an id and a built-in flag, so the rule may not ask for a contract."""
    source = (DASHBOARD / "hooks" / "host-logic.ts").read_text(encoding="utf-8")
    body = re.search(r"export function yieldedBuiltins\(.*?\n\}\n", source, re.S)
    assert body, "yieldedBuiltins not found in the Dashboard's host-logic.ts"
    assert "contract" not in body.group(0).lower()
    assert "yield_min_contract" not in json.loads(DATA.read_text(encoding="utf-8"))

def test_the_hive_nest_guest_panels_pass(tmp_path):
    """The hive-nest panel files (contract 1 and 4, from PR 753) pass MOD-GUEST-002 with no finding at all."""
    m = make_mod(tmp_path, {}, name="hive-nest", siblings=("other",), marketplace="acme-work")
    shutil.copytree(FIXTURES / "hive-nest-guest", m, dirs_exist_ok=True)
    assert hits(run(m), "MOD-GUEST-002") == []

def test_the_host_and_a_mod_with_no_panel_are_skipped(tmp_path):
    """The host and a mod with no panel are skipped."""
    plain = run(mod(tmp_path / "a", {}))
    assert any(s["rule"] == "MOD-GUEST-002" for s in plain["skipped"])
    host = mod(tmp_path / "b", {})
    write_panel(host, "panel.json", panel(sourceMarketplace="somewhere-else"))
    result = run(host, {"guest": {"host_mods": ["demo"]}})
    assert hits(result, "MOD-GUEST-002") == [] and any(s["rule"] == "MOD-GUEST-002" for s in result["skipped"])
