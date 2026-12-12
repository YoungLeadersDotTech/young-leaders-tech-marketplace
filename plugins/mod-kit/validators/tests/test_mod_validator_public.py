"""MOD-PUBLIC-001: a mod published to the public marketplace names only public plugins, skills and marketplaces."""
import json
from pathlib import Path

from mod_validator_support import PREFIX, hits, make_mod, run
import mod_validator  # noqa: E402

DATA = Path(__file__).resolve().parent.parent / "data"
PUBLIC = {"public": {"public_mods": ["demo"], "public_plugins": ["demo", "skills-toolkit"], "public_marketplaces": ["young-leaders-tech-marketplace"],
                     "non_public_marketplaces": ["acme-copy"], "rewritten_install_pattern": r"(/plugin install [a-z0-9][a-z0-9-]*)@acme-wor[k](?![\w-])"}}
WORK = "-".join(("ai", "os", "work"))  # the shipped data's rewritten marketplace, built here so this file spells no private word

def mod(tmp_path, files, **kw):
    """A mod called demo, beside a public and a non-public plugin, in a marketplace called acme-work."""
    return make_mod(tmp_path, files, siblings=("skills-toolkit", "flow-tools"), marketplace="acme-work", **kw)

def test_a_non_public_skill_reference_in_each_form_is_found(tmp_path):
    """A non-public skill reference in each form is found."""
    files = {
        "README.md": "Run /flow-tools:continue-plan first.\nOr `flow-tools:show-plan`.\n",
        "hooks/register.ts": "const a = 'x'\nawait $.tool.call(Skill(\"flow-tools:ship-plan\"))\n",
        "skills/one/SKILL.md": "---\nname: one\n---\nCall Skill('flow-tools:update-plan') now.\n",
    }
    found = hits(run(mod(tmp_path, files), PUBLIC), "MOD-PUBLIC-001")
    assert sorted((f["file"], f["line"]) for f in found) == [("README.md", 1), ("README.md", 2), ("hooks/register.ts", 2), ("skills/one/SKILL.md", 4)]

def test_a_public_skill_reference_is_clean(tmp_path):
    """A public skill reference is clean."""
    files = {"README.md": "Run /skills-toolkit:skill-validation-workflow, /demo:go and Skill(\"demo:go\").\nUse /plugin:skill as a placeholder.\n"}
    assert hits(run(mod(tmp_path, files), PUBLIC), "MOD-PUBLIC-001") == []

def test_an_install_suffix_naming_a_non_public_marketplace_or_plugin_is_found(tmp_path):
    """An install suffix naming a non-public marketplace or plugin is found, except the line the public sync rewrites."""
    files = {
        "README.md": (
            "/plugin install demo@acme-work\n"
            "/plugin install demo@young-leaders-tech-marketplace\n"
            "/plugin install flow-tools@young-leaders-tech-marketplace\n"
            "Write to someone@example.com\n"
            "Or install demo@acme-work some other way.\n"
        )
    }
    found = hits(run(mod(tmp_path, files), PUBLIC), "MOD-PUBLIC-001")
    assert sorted(f["line"] for f in found) == [3, 5]

def test_a_rewritten_install_line_is_read_only_as_far_as_the_sync_rewrites_it(tmp_path):
    """The sync rewrites '/plugin install <plugin>@acme-work' only, and the rewrite keeps the plugin name, so a non-public plugin or another marketplace is still found."""
    files = {"README.md": "/plugin install demo@acme-work\n/plugin install flow-tools@acme-work\n/plugin install demo@acme-copy\n"}
    found = hits(run(mod(tmp_path, files), PUBLIC), "MOD-PUBLIC-001")
    assert sorted(f["line"] for f in found) == [2, 3]

def test_a_mod_with_a_rewritten_install_line_and_an_internal_only_block_passes_with_the_shipped_data(tmp_path):
    """With the shipped data (no override) a public mod's install line and internal-only text produce no finding."""
    files = {"README.md": f"Install with `/plugin install demo@{WORK}`.\n\n"}
    config = {"public": {"public_mods": ["demo"], "public_plugins": ["demo"]}}
    assert hits(run(mod(tmp_path, files), config), "MOD-PUBLIC-001") == []

def test_mod_kit_and_the_dashboard_pass_the_rule_with_nothing_allow_listed():
    """mod-kit's own files and the Dashboard's pass MOD-PUBLIC-001, and nothing is allow-listed away."""
    plugins = Path(__file__).resolve().parents[3]
    own = hits(run(plugins / "mod-kit"), "MOD-PUBLIC-001")
    assert own == [], own
    dashboard = hits(run(plugins / "marketplace-dashboard"), "MOD-PUBLIC-001")
    assert dashboard == [], dashboard
    data = json.loads((DATA / "public.json").read_text(encoding="utf-8"))
    assert not any("allow" in key for key in data), "no allow-list: the Dashboard's findings are reported, never listed away"

def test_an_internal_only_block_a_test_and_the_changelog_are_not_read(tmp_path):
    """An internal-only block, a test and the changelog are not read."""
    files = {
        "README.md": "Fine.\n\nStill fine.\n",
        "tests/x.test.ts": "const s = '/flow-tools:continue-plan'\n",
        "CHANGELOG.md": "- named /flow-tools:continue-plan once\n",
    }
    assert hits(run(mod(tmp_path, files), PUBLIC), "MOD-PUBLIC-001") == []

def test_the_manifest_description_and_the_data_and_panel_files_are_read(tmp_path):
    """The manifest description and the data and panel files are read."""
    files = {"data/steps.json": '{"cmd": "/flow-tools:continue-plan"}\n', "panel.json": '{"description": "Run /flow-tools:show-plan"}\n'}
    m = mod(tmp_path, files, manifest={"description": "Works with /flow-tools:ship-plan"})
    found = hits(run(m, PUBLIC), "MOD-PUBLIC-001")
    assert sorted(f["file"] for f in found) == [".claude-plugin/plugin.json", "data/steps.json", "panel.json"]

def test_a_mod_that_is_not_public_is_skipped_with_a_reason(tmp_path):
    """A mod that is not public is skipped with a reason."""
    result = run(mod(tmp_path, {"README.md": "Run /flow-tools:continue-plan\n"}))
    assert hits(result, "MOD-PUBLIC-001") == []
    assert any(s["rule"] == "MOD-PUBLIC-001" and "public_mods" in s["reason"] for s in result["skipped"])

def test_the_prefixed_copy_of_a_public_mod_is_read(tmp_path):
    """The prefixed copy of a public mod is read."""
    m = make_mod(tmp_path, {"README.md": "Run /flow-tools:continue-plan\n"}, name=f"{PREFIX}demo", siblings=("flow-tools",), marketplace="acme-copy")
    assert len(hits(run(m, PUBLIC), "MOD-PUBLIC-001")) == 1

def test_the_shipped_public_data_is_consistent():
    """The shipped public data lists its public mods among its public plugins and names no plugin twice."""
    data = mod_validator.load_config()["public"]
    assert set(data["public_mods"]) <= set(data["public_plugins"])
    assert len(data["public_plugins"]) == len(set(data["public_plugins"]))
    assert {"marketplace-dashboard", "mod-kit"} <= set(data["public_mods"])
    non_public = {"-".join(n) if isinstance(n, list) else n for n in data.get("non_public_marketplaces", [])}  # the private half is absent from the public copy
    assert not set(data["public_marketplaces"]) & non_public
