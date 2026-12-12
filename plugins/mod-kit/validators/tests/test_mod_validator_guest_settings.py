"""A guest that declares settings in panel.json (panel contract 6): one home for each setting (MOD-CONFIG-006), a well-formed declaration
(MOD-CONFIG-007), the words the Config panel's info mark shows (MOD-CONFIG-008) and no free text (MOD-CONFIG-009)."""
import json

from mod_validator_support import hits, make_mod, run

GOOD = {"key": "liveChecks", "title": "Live checks", "type": "boolean", "default": True, "details": "What it does.", "takesEffect": "immediately"}

def panel(settings, version=6):
    """A panel.json that declares the given settings."""
    return json.dumps({"id": "demo", "title": "Demo", "contractVersion": version, "requiredState": [], "sourceMarketplace": "m", "settings": settings})

def mod(tmp_path, settings, manifest=None, version=6, extra=None):
    """A mod called demo with that panel.json and manifest."""
    files = {"panel.json": panel(settings, version), "hooks/register.ts": "export const register = () => {}\n", **(extra or {})}
    return make_mod(tmp_path, files, manifest=manifest)

def test_a_setting_declared_in_panel_json_and_in_userconfig_is_found(tmp_path):
    """MOD-CONFIG-006: the Config panel would list it from both, and Claude Code's /config page would too."""
    both = {"userConfig": {"liveChecks": {"type": "string"}, "other": {"type": "string"}}}
    found = hits(run(mod(tmp_path, [GOOD], manifest=both)), "MOD-CONFIG-006")
    assert len(found) == 1 and "liveChecks" in found[0]["message"] and found[0]["file"] == ".claude-plugin/plugin.json"

def test_a_setting_in_one_place_only_is_fine(tmp_path):
    """MOD-CONFIG-006 stays quiet for settings that live only in panel.json, and for userConfig keys panel.json does not declare."""
    assert hits(run(mod(tmp_path / "a", [GOOD])), "MOD-CONFIG-006") == []
    assert hits(run(mod(tmp_path / "b", [GOOD], manifest={"userConfig": {"other": {"type": "string"}}})), "MOD-CONFIG-006") == []

def test_a_setting_with_no_default_is_found(tmp_path):
    """MOD-CONFIG-007: a setting with nothing to run on when the Dashboard is absent."""
    bad = {"key": "board", "title": "Board", "type": "choice", "choices": ["a", "b"], "details": "d", "takesEffect": "t"}
    found = hits(run(mod(tmp_path, [bad])), "MOD-CONFIG-007")
    assert len(found) == 1 and "board" in found[0]["message"] and "default" in found[0]["message"] and found[0]["file"] == "panel.json"

def test_a_setting_with_a_bad_type_or_a_default_of_the_wrong_kind_is_found(tmp_path):
    """MOD-CONFIG-007: the type is string, boolean, number or choice, and the default is of that type."""
    for n, bad in enumerate([
        {**GOOD, "type": "list"},
        {**GOOD, "type": None},
        {**GOOD, "default": "on"},
        {**GOOD, "type": "multichoice", "choices": ["a", "b"], "default": "a"},
        {**GOOD, "type": "multichoice", "choices": ["a", "b"], "default": ["z"]},
        {**GOOD, "type": "choice", "choices": ["a", "b"], "default": 3},
        {"key": "c", "title": "C", "type": "choice", "choices": ["a", "b"], "default": "z", "details": "d", "takesEffect": "t"},
        {"key": "c", "title": "C", "type": "choice", "default": "a", "details": "d", "takesEffect": "t"},
    ]):
        assert len(hits(run(mod(tmp_path / str(n), [bad])), "MOD-CONFIG-007")) == 1, bad

def test_settings_that_are_not_a_list_or_have_a_repeated_or_missing_key_are_found(tmp_path):
    """MOD-CONFIG-007: the list is a list, each setting an object with its own key."""
    assert len(hits(run(mod(tmp_path / "a", {"liveChecks": GOOD})), "MOD-CONFIG-007")) == 1
    assert len(hits(run(mod(tmp_path / "b", [GOOD, GOOD])), "MOD-CONFIG-007")) == 1
    assert len(hits(run(mod(tmp_path / "c", [{**GOOD, "key": None}])), "MOD-CONFIG-007")) == 1

def test_well_formed_settings_of_every_type_are_not_found(tmp_path):
    """MOD-CONFIG-007 passes a boolean, a choice, a string and a number with defaults of their type."""
    full = [
        GOOD,
        {"key": "sort", "title": "Order", "type": "choice", "choices": ["a", "b"], "default": "a", "details": "d", "takesEffect": "t"},
        {"key": "lanes", "title": "Lanes", "type": "multichoice", "choices": ["a", "b"], "default": ["a"], "details": "d", "takesEffect": "t"},
        {"key": "market", "title": "Market", "type": "choice", "choicesFrom": "installed-marketplaces", "default": "auto", "details": "d", "takesEffect": "t"},
        {"key": "limit", "title": "Limit", "type": "choice", "choices": ["4", "8"], "default": "8", "details": "d", "takesEffect": "t"},
    ]
    result = run(mod(tmp_path, full))
    for rule in ("MOD-CONFIG-006", "MOD-CONFIG-007", "MOD-CONFIG-008", "MOD-CONFIG-009"):
        assert hits(result, rule) == [], rule

def test_a_setting_with_no_details_or_no_takes_effect_is_found(tmp_path):
    """MOD-CONFIG-008: the info mark needs what it does and when it takes effect, from the plugin that owns the setting."""
    no_details = {k: v for k, v in GOOD.items() if k != "details"}
    no_effect = {k: v for k, v in GOOD.items() if k != "takesEffect"}
    blank = {**GOOD, "details": "  "}
    assert len(hits(run(mod(tmp_path / "a", [no_details])), "MOD-CONFIG-008")) == 1
    assert len(hits(run(mod(tmp_path / "b", [no_effect])), "MOD-CONFIG-008")) == 1
    assert len(hits(run(mod(tmp_path / "c", [blank])), "MOD-CONFIG-008")) == 1
    found = hits(run(mod(tmp_path / "d", [{**GOOD, "key": "x"}, {**GOOD, "key": "y", "details": "", "takesEffect": ""}])), "MOD-CONFIG-008")
    assert len(found) == 1 and "y" in found[0]["message"] and "details" in found[0]["message"] and "takesEffect" in found[0]["message"]

def test_a_mod_with_no_settings_in_panel_json_is_not_touched_by_these_rules(tmp_path):
    """The three rules look only at a panel.json that declares settings."""
    plain = make_mod(tmp_path, {"panel.json": json.dumps({"id": "demo", "title": "Demo", "contractVersion": 5, "requiredState": [], "sourceMarketplace": "m"}), "hooks/register.ts": "x\n"})
    result = run(plain)
    for rule in ("MOD-CONFIG-006", "MOD-CONFIG-007", "MOD-CONFIG-008", "MOD-CONFIG-009"):
        assert hits(result, rule) == []

def test_a_setting_of_a_free_type_is_found(tmp_path):
    """MOD-CONFIG-009: nobody should have to type a config in and be wrong, so a setting is a tick or a pick from a list."""
    for n, kind in enumerate(["string", "text", "number"]):
        bad = {**GOOD, "type": kind, "default": "x" if kind != "number" else 8}
        found = hits(run(mod(tmp_path / str(n), [bad])), "MOD-CONFIG-009")
        assert len(found) == 1 and "liveChecks" in found[0]["message"] and found[0]["file"] == "panel.json", kind
        # The type is named once, by this rule, not also as a bad type.
        assert hits(run(mod(tmp_path / f"x{n}", [bad])), "MOD-CONFIG-007") == [], kind

SETTINGS_TS = (
    "export const SETTINGS = [\n"
    "  { plugin: 'demo', key: 'theme', title: 'Colours', kind: 'choice', options: ['a', 'b'], default: 'a' },\n"
    "  { plugin: 'demo', key: 'folder', title: 'Folder', kind: 'text', default: '' },\n"
    "  { plugin: 'demo', key: 'redact', title: 'Redact', kind: 'boolean', default: false },\n"
    "]\n"
)

def test_a_setting_of_a_plugin_that_keeps_its_own_store_and_is_a_free_text_field_is_found(tmp_path):
    """MOD-CONFIG-009: a settings table that holds a text kind fails, unless the key is named under free_text_next_pass."""
    config = {"config": {"own_store": ["demo"]}}
    found = hits(run(mod(tmp_path, [GOOD], extra={"hooks/settings.ts": SETTINGS_TS}), config), "MOD-CONFIG-009")
    assert len(found) == 1 and "folder" in found[0]["message"] and found[0]["file"] == "hooks/settings.ts" and found[0]["line"] == 3

def test_a_free_text_setting_listed_for_the_next_pass_is_not_found_and_other_plugins_are_not_read(tmp_path):
    """MOD-CONFIG-009 skips keys data/config.json lists as still free text, and reads the table only for plugins under own_store."""
    listed = {"config": {"own_store": ["demo"], "free_text_next_pass": ["folder"]}}
    assert hits(run(mod(tmp_path / "a", [GOOD], extra={"hooks/settings.ts": SETTINGS_TS}), listed), "MOD-CONFIG-009") == []
    other = {"config": {"own_store": ["elsewhere"]}}
    assert hits(run(mod(tmp_path / "b", [GOOD], extra={"hooks/settings.ts": SETTINGS_TS}), other), "MOD-CONFIG-009") == []

def test_a_setting_the_pane_writes_itself_is_not_a_free_text_field(tmp_path):
    """MOD-CONFIG-009 leaves out keys data/config.json lists under pane_written: the Config panel never draws them as a field."""
    config = {"config": {"own_store": ["demo"], "pane_written": ["folder"]}}
    assert hits(run(mod(tmp_path, [GOOD], extra={"hooks/settings.ts": SETTINGS_TS}), config), "MOD-CONFIG-009") == []

def test_no_free_text_setting_is_left_to_a_next_pass_and_the_dashboard_passes_the_rule_as_shipped():
    """2026-12-10 pick-list pass: data/config.json lists nothing under free_text_next_pass, and the Dashboard's own settings table has
    no text setting but the ones the pane writes itself, so MOD-CONFIG-009 finds nothing in it with the shipped data."""
    from pathlib import Path

    plugins = Path(__file__).resolve().parents[3]
    shipped = json.loads((plugins / "mod-kit" / "validators" / "data" / "config.json").read_text(encoding="utf-8"))
    assert shipped.get("free_text_next_pass") == []
    assert hits(run(plugins / "marketplace-dashboard"), "MOD-CONFIG-009") == []
