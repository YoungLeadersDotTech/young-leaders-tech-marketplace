"""MOD-PUBLIC-003: a test calls only skills that the mod, or a public plugin beside it, still ships."""
from pathlib import Path

from mod_validator_support import hits, make_mod, run

PUBLIC = {"public": {"public_mods": ["demo"], "public_plugins": ["demo", "pub-sibling", "no-skills"], "public_marketplaces": ["young-leaders-tech-marketplace"]}}

def mod(tmp_path, files):
    """A mod called demo, beside a public plugin (pub-sibling) and a non-public one (flow-tools)."""
    return make_mod(tmp_path, files, siblings=("pub-sibling", "flow-tools"), marketplace="acme-work")

def ship(m, plugin, skill, kind="skills"):
    """Give a plugin beside the mod a skill (skills/<skill>/SKILL.md) or a command (commands/<skill>.md)."""
    folder = m.parent / plugin
    if kind == "skills":
        (folder / "skills" / skill).mkdir(parents=True)
        (folder / "skills" / skill / "SKILL.md").write_text(f"---\nname: {skill}\n---\n")
    else:
        (folder / "commands").mkdir(parents=True)
        (folder / "commands" / f"{skill}.md").write_text(f"# {skill}\n")

def test_a_test_that_calls_a_skill_the_mod_no_longer_ships_is_found(tmp_path):
    """MOD-PUBLIC-003: a test naming the mod's own skill that has no skills/<name>/SKILL.md (a deleted skill) is found; a shipped one and another plugin's are not."""
    files = {
        "skills/go/SKILL.md": "---\nname: go\n---\nGo.\n",
        "tests/a.test.ts": "await $.tool.call({ tool: 'Skill', skill: 'demo:go' })\nawait $.tool.call({ tool: 'Skill', skill: 'demo:gone' })\nconst x = 'other:thing'\n",
    }
    found = hits(run(mod(tmp_path, files), PUBLIC), "MOD-PUBLIC-003")
    assert [(f["file"], f["line"]) for f in found] == [("tests/a.test.ts", 2)]

def test_every_call_shape_the_host_uses_is_read(tmp_path):
    """MOD-PUBLIC-003: skill:, command:, Skill(), the first argument of any call and a typed slash command are all read."""
    text = (
        "await $.tool.call({ tool: 'Skill', skill: 'demo:gone' })\n"
        "await $.command.run({ command: 'demo:gone' })\n"
        "await Skill(\"demo:gone\")\n"
        "expect(creditCommand('demo:gone', INSTALLED)).toBe('demo')\n"
        "const typed = 'type /demo:gone now'\n"
        "const key = { id: 'demo:gone' }\n"
    )
    found = hits(run(mod(tmp_path, {"tests/a.test.ts": text}), PUBLIC), "MOD-PUBLIC-003")
    assert sorted(f["line"] for f in found) == [1, 2, 3, 4, 5]

def test_a_public_plugin_beside_the_mod_is_checked_and_a_non_public_or_missing_one_is_not(tmp_path):
    """MOD-PUBLIC-003: a call to a skill of a public sibling must be one it ships (a command counts too); other names are not looked into."""
    m = mod(tmp_path, {"tests/a.test.py": "", "tests/a.test.ts": (
        "creditTool({ tool: 'Skill', skill: 'pub-sibling:real' })\n"
        "creditTool({ tool: 'Skill', skill: 'pub-sibling:cmd' })\n"
        "creditTool({ tool: 'Skill', skill: 'pub-sibling:deleted' })\n"
        "creditTool({ tool: 'Skill', skill: 'flow-tools:anything' })\n"
        "creditTool({ tool: 'Skill', skill: 'not-here:anything' })\n"
        "creditTool({ tool: 'Skill', skill: 'no-skills:anything' })\n")})
    ship(m, "pub-sibling", "real")
    ship(m, "pub-sibling", "cmd", kind="commands")
    found = hits(run(m, PUBLIC), "MOD-PUBLIC-003")
    assert [(f["file"], f["line"]) for f in found] == [("tests/a.test.ts", 3)]

def test_a_fixtures_folder_and_a_python_test_are_read_too(tmp_path):
    """MOD-PUBLIC-003: any file under a tests or fixtures folder is read, whatever its suffix."""
    files = {"fixtures/steps.json": '{"skill": "demo:gone"}\n', "validators/tests/test_x.py": "run('/demo:gone')\n", "hooks/a.ts": "skill: 'demo:gone'\n"}
    found = hits(run(mod(tmp_path, files), PUBLIC), "MOD-PUBLIC-003")
    assert sorted(f["file"] for f in found) == ["fixtures/steps.json", "validators/tests/test_x.py"]

def test_mod_kit_and_the_dashboard_call_only_skills_they_ship():
    """MOD-PUBLIC-003 on the real mods."""
    plugins = Path(__file__).resolve().parents[3]
    for name in ("mod-kit", "marketplace-dashboard"):
        assert hits(run(plugins / name), "MOD-PUBLIC-003") == [], name
