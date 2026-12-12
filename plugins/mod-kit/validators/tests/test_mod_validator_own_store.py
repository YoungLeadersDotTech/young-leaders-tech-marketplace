"""Settings that live in the Dashboard's file: no /config text (MOD-CONFIG-003), no userConfig (MOD-CONFIG-004), one declaration (MOD-CONFIG-005)."""
import json

from mod_validator_support import hits, make_mod, run

DECLARED = {"userConfig": {"theme": {"type": "string"}, "sort": {"type": "string"}}}
NONE: dict = {}

def mod(tmp_path, files, config=DECLARED):
    """A mod called demo that declares the given userConfig."""
    return make_mod(tmp_path, files, manifest=config)

def test_text_that_sends_a_person_to_slash_config_for_a_mod_with_no_settings_is_found(tmp_path):
    """MOD-CONFIG-003: a mod that declares no userConfig has nothing in /config, so a hint pointing there is a dead end."""
    src = "const hint = 'Pins are kept in /config (Pinned panels).'\nconst toast = `change it in /config`\n"
    found = hits(run(mod(tmp_path, {"hooks/register.ts": src}, config=NONE)), "MOD-CONFIG-003")
    assert sorted(f["line"] for f in found) == [1, 2]
    assert found[0]["file"] == "hooks/register.ts"

def test_slash_config_in_a_mod_that_declares_settings_or_in_a_comment_is_fine(tmp_path):
    """MOD-CONFIG-003 stays quiet when userConfig exists, and for a comment."""
    src = "const hint = 'Change it in /config.'\n"
    assert hits(run(mod(tmp_path / "a", {"hooks/register.ts": src})), "MOD-CONFIG-003") == []
    comment = "// the /config page is not used\nconst a = 1\n"
    assert hits(run(mod(tmp_path / "b", {"hooks/register.ts": comment}, config=NONE)), "MOD-CONFIG-003") == []

def test_a_plugin_with_its_settings_in_the_dashboard_file_declares_no_userconfig(tmp_path):
    """MOD-CONFIG-004: a plugin named under own_store that still declares userConfig shows those settings on Claude Code's /config page."""
    src = "export const register = (on, options) => {\n  const c = options.theme\n}\n"
    found = hits(run(mod(tmp_path, {"hooks/register.ts": src}), {"config": {"own_store": ["demo"]}}), "MOD-CONFIG-004")
    assert sorted("theme" in f["message"] or "sort" in f["message"] for f in found) == [True, True]
    assert found[0]["file"] == ".claude-plugin/plugin.json"

def test_a_plugin_that_is_not_in_own_store_may_declare_userconfig(tmp_path):
    """MOD-CONFIG-004 looks only at the plugins data/config.json names."""
    src = "export const register = (on, options) => {\n  const c = options.theme\n}\n"
    assert hits(run(mod(tmp_path, {"hooks/register.ts": src}), {"config": {"own_store": ["other"]}}), "MOD-CONFIG-004") == []
    assert hits(run(mod(tmp_path / "b", {"hooks/register.ts": src}, config=NONE), {"config": {"own_store": ["demo"]}}), "MOD-CONFIG-004") == []

def test_a_mod_with_no_userconfig_reads_its_own_rows_from_its_own_file_without_a_finding(tmp_path):
    """MOD-CONFIG-002 does not call a literal row of a mod's own plugin undeclared when the mod declares no userConfig; options.<key> still counts."""
    rows = "const row = rows.find(r => r.key === 'demo.sort')\n"
    assert hits(run(mod(tmp_path / "a", {"hooks/register.ts": rows}, config=NONE)), "MOD-CONFIG-002") == []
    opts = "export const register = (on, options) => {\n  const c = options.theme\n}\n"
    assert len(hits(run(mod(tmp_path / "b", {"hooks/register.ts": opts}, config=NONE)), "MOD-CONFIG-002")) == 1

def _sibling(tmp_path, name, manifest):
    """A plugin folder beside the mod with the given manifest keys."""
    folder = tmp_path / "plugins" / name / ".claude-plugin"
    folder.mkdir(parents=True)
    (folder / "plugin.json").write_text(json.dumps({"name": name, "version": "1.0.0", **manifest}))

def test_two_plugins_that_ship_together_declare_one_setting_once(tmp_path):
    """MOD-CONFIG-005: the same userConfig key in two plugins that ship together shows twice in /config and holds two values."""
    both = {"userConfig": {"theme": {"type": "string", "title": "Pane colours"}}}
    one = make_mod(tmp_path, {"hooks/register.ts": "const t = options.theme\n"}, name="kit-a", manifest=both)
    _sibling(tmp_path, "dash-b", both)
    found = hits(run(one, {"config": {"ships_together": [["kit-a", "dash-b"]]}}), "MOD-CONFIG-005")
    assert len(found) == 1 and "theme" in found[0]["message"] and "dash-b" in found[0]["message"]

def test_a_setting_two_unrelated_plugins_share_is_not_found(tmp_path):
    """MOD-CONFIG-005 looks only at plugins listed as shipping together."""
    both = {"userConfig": {"theme": {"type": "string", "title": "Pane colours"}}}
    one = make_mod(tmp_path, {"hooks/register.ts": "const t = options.theme\n"}, name="kit-a", manifest=both)
    _sibling(tmp_path, "elsewhere", both)
    assert hits(run(one, {"config": {"ships_together": [["kit-a", "dash-b"]]}}), "MOD-CONFIG-005") == []
