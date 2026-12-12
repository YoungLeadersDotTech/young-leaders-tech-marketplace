"""MOD-PUBLIC-002: a published mod ships no private word. Its scope and word rules are in test_mod_validator_scope.py."""
import json
from pathlib import Path

from mod_validator_support import hits, make_mod, needs_private_data, run
import mod_validator  # noqa: E402

DATA = Path(__file__).resolve().parent.parent / "data"
PUBLIC = {"public": {"public_mods": ["demo"], "public_plugins": ["demo", "skills-toolkit"], "public_marketplaces": ["young-leaders-tech-marketplace"]}}

def mod(tmp_path, files, **kw):
    """A mod called demo, beside a public and a non-public plugin, in a marketplace called acme-work."""
    return make_mod(tmp_path, files, siblings=("skills-toolkit", "flow-tools"), marketplace="acme-work", **kw)

PRIVATE = {"public": {"public_mods": ["demo"], "public_plugins": ["demo"], "private_term_mods": ["demo"], "private_terms": ["acme-work", "gadget-", "Hive Nest"]}}

def test_a_private_term_in_a_shipped_file_a_test_or_a_comment_is_found(tmp_path):
    """MOD-PUBLIC-002: a private marketplace's own words are found in hooks, tests and docs, a comment included, where a public reader would see them."""
    files = {
        "hooks/register.ts": "// the Hive Nest board\nconst home = 'x'\n",
        "tests/a.test.ts": "const m = 'acme-work'\n",
        "AGENTS.md": "Install gadget-demo.\n",
        "README.md": "Clean.\n\n",
    }
    found = hits(run(mod(tmp_path, files), PRIVATE), "MOD-PUBLIC-002")
    assert sorted((f["file"], f["line"]) for f in found) == [("AGENTS.md", 1), ("hooks/register.ts", 1), ("tests/a.test.ts", 1)]

def test_a_mod_free_of_private_terms_is_clean_and_a_non_public_mod_is_skipped(tmp_path):
    """MOD-PUBLIC-002: clean files pass; a mod that is not published is skipped with a reason."""
    assert hits(run(mod(tmp_path, {"hooks/register.ts": "const a = 1\n"}), PRIVATE), "MOD-PUBLIC-002") == []
    other = make_mod(tmp_path / "o", {"hooks/register.ts": "// Hive Nest\n"}, name="solo")
    result = run(other, PRIVATE)
    assert hits(result, "MOD-PUBLIC-002") == []
    assert any(s["rule"] == "MOD-PUBLIC-002" for s in result["skipped"])

def test_the_dashboard_ships_no_private_term_with_the_shipped_data():
    """MOD-PUBLIC-002 on the real Dashboard, with the shipped data and nothing allow-listed."""
    plugins = Path(__file__).resolve().parents[3]
    assert hits(run(plugins / "marketplace-dashboard"), "MOD-PUBLIC-002") == []

def _private(tmp_path, files, **kw):
    """A mod called demo whose private terms are written as token lists, the way the shipped data holds them."""
    config = {"public": {"public_mods": ["demo"], "public_plugins": ["demo"], "private_term_mods": ["demo"],
                         "private_terms": [["hive", "nest"], ["acme", "work"], ["task", "list"], ["gadget", "-"]]}}
    return hits(run(mod(tmp_path, files, **kw), config), "MOD-PUBLIC-002")

def test_case_and_separator_variants_of_a_private_term_are_found(tmp_path):
    """MOD-PUBLIC-002: Hive Nest, hive nest, HiveNest, hiveNestBoard, Hive-Nest, hive_nest, ACMEWORK, acme_work_x and Task List are all one term."""
    lines = ["hive nest", "HiveNest", "const hiveNestBoard = 1", "Hive-Nest", "hive_nest", "ACMEWORK", "acme_work_x", "Task List", "task-lists"]
    found = _private(tmp_path, {"hooks/a.ts": "\n".join(f"// {x}" for x in lines) + "\n"})
    assert sorted(f["line"] for f in found) == list(range(1, len(lines) + 1))

def test_a_name_prefix_is_found_but_the_plain_word_is_not(tmp_path):
    """MOD-PUBLIC-002: a name prefix ('gadget-') is found, the plain word (a gadget, gadgets) is not."""
    found = _private(tmp_path, {"hooks/a.ts": "// gadget-demo\n// show a gadget\n// the gadgets stack\n"})
    assert [f["line"] for f in found] == [1]

def test_a_name_prefix_written_on_its_own_is_found_whatever_follows_it(tmp_path):
    """MOD-PUBLIC-002: 'gadget-' alone in a string or a regex group, or before a placeholder, is found; a letter before it is not."""
    text = "const p = 'gadget-'\nconst r = `(?:gadget-)?x`\n// gadget-<name>/\n// widgetgadget-x\n"
    found = _private(tmp_path, {"hooks/a.ts": text})
    assert [f["line"] for f in found] == [1, 2, 3]

def test_string_concatenation_escapes_and_wrapped_lines_are_found(tmp_path):
    """MOD-PUBLIC-002: the scan joins adjacent string literals, decodes \\u escapes and reads across a wrapped line."""
    files = {
        "hooks/a.ts": "const a = 'hive' + '-nest'\nconst b = 'h\\u0069ve nest'\nconst c = `acme` + \"-work\"\n",
        "README.md": "The Hive\nNest board.\n",
    }
    found = _private(tmp_path, files)
    assert sorted((f["file"], f["line"]) for f in found) == [("README.md", 1), ("hooks/a.ts", 1), ("hooks/a.ts", 2), ("hooks/a.ts", 3)]

def test_data_schemas_the_changelog_and_the_manifest_are_read(tmp_path):
    """MOD-PUBLIC-002: data and schemas folders, CHANGELOG.md and plugin.json (a userConfig title too) are read."""
    files = {
        "data/x.json": '{"a": "hive nest"}\n',
        "schemas/s.json": '{"$id": "https://example.com/acme-work/s.json"}\n',
        "CHANGELOG.md": "- fixed the task list\n",
    }
    manifest = {"userConfig": {"x": {"title": "Hive Nest board"}}}
    found = _private(tmp_path, files, manifest=manifest)
    assert sorted(f["file"] for f in found) == [".claude-plugin/plugin.json", "CHANGELOG.md", "data/x.json", "schemas/s.json"]

def test_two_terms_on_one_line_are_two_findings_and_a_comment_only_hit_counts(tmp_path):
    """MOD-PUBLIC-002: each term on a line is its own finding, and a comment-only hit is still a hit."""
    found = _private(tmp_path, {"hooks/a.ts": "// hive nest and the task list\n", "tests/a.py": "# acme work\n"})
    assert len(found) == 3

def test_a_symlink_and_an_oversize_file_are_reported_never_skipped_silently(tmp_path):
    """MOD-PUBLIC-002: a file the scan cannot read (a symlink, over 2 MB) is a finding."""
    m = mod(tmp_path, {"hooks/a.ts": "const a = 1\n", "hooks/big.ts": "x" * 2_100_000})
    (m / "hooks" / "link.ts").symlink_to(m / "hooks" / "a.ts")
    config = {"public": {"public_mods": ["demo"], "public_plugins": ["demo"], "private_term_mods": ["demo"], "private_terms": [["hive", "nest"]]}}
    found = hits(run(m, config), "MOD-PUBLIC-002")
    assert sorted(f["file"] for f in found) == ["hooks/big.ts", "hooks/link.ts"]

@needs_private_data
def test_the_shipped_terms_are_token_lists_so_the_data_does_not_hold_a_term():
    """The private half of the shipped data holds each term as tokens, so the validator's own data passes the rule it feeds."""
    data = mod_validator.load_config()["public"]
    assert data["private_terms"]
    for term in data["private_terms"]:
        tokens = term["tokens"] if isinstance(term, dict) else term
        assert isinstance(tokens, list) and len(tokens) >= 2 and all(isinstance(t, str) for t in tokens), term
    assert {"marketplace-dashboard", "mod-kit"} <= set(data["private_term_mods"])

def test_mod_kit_ships_no_private_term_with_the_shipped_data():
    """MOD-PUBLIC-002 on the real mod-kit, with the shipped data and nothing allow-listed."""
    plugins = Path(__file__).resolve().parents[3]
    found = hits(run(plugins / "mod-kit"), "MOD-PUBLIC-002")
    assert found == [], found
