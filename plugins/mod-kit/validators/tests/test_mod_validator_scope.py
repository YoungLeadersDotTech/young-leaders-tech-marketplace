"""MOD-PUBLIC-001 and MOD-PUBLIC-002 read every file of a mod, and a private term is a whole word.

The first pass of these rules read fixed folders and suffixes, so a new docs/ folder, a root file or a .toml, .css or .svg file was never
read and nothing said so. Now the whole mod folder is read, any suffix, minus an explicit short never-read list, and each file that
cannot be read as text is a finding.
"""
import json
from pathlib import Path

from mod_validator_support import hits, make_mod, needs_private_data, run
import mod_validator  # noqa: E402

BASE = {"public_mods": ["demo"], "public_plugins": ["demo", "skills-toolkit"], "private_term_mods": ["demo"], "never_read": ["node_modules", "__pycache__"], "not_advice": ["tests", "fixtures", "CHANGELOG.md"]}

def mod(tmp_path, files=None, **kw):
    """A mod called demo, beside a public and a non-public plugin, in a marketplace called acme-work."""
    return make_mod(tmp_path, files, siblings=("skills-toolkit", "flow-tools"), marketplace="acme-work", **kw)

def terms(*items, **extra):
    """A public config whose private terms are the given token lists (or dicts)."""
    return {"public": {**BASE, "private_terms": list(items), **extra}}

def test_a_new_folder_and_every_kind_of_file_is_read_by_the_private_rule(tmp_path):
    """MOD-PUBLIC-002: docs/, fixtures/, a root file, an extensionless script, .toml, .css, .svg and .cjs are all read."""
    where = ["docs/guide.md", "fixtures/x.json", "tsconfig.json", "VERSION", "scripts/run", "cfg/a.toml", "styles/a.css", "art/a.svg", "lib/a.cjs", ".githooks/pre-commit"]
    found = hits(run(mod(tmp_path, {rel: "the hive nest\n" for rel in where}), terms(["hive", "nest"])), "MOD-PUBLIC-002")
    assert sorted(f["file"] for f in found) == sorted(where)

def test_a_file_that_cannot_be_read_as_text_is_a_finding_never_a_silent_skip(tmp_path):
    """MOD-PUBLIC-002: a binary file, invalid UTF-8, a file link, a folder link and an oversize file are each reported."""
    m = mod(tmp_path, {"hooks/ok.ts": "const a = 1\n", "big/x.txt": "x" * 2_100_000})
    (m / "img").mkdir()
    (m / "img" / "logo.png").write_bytes(b"\x89PNG\r\n\x1a\n\x00\x00")
    (m / "img" / "latin.txt").write_bytes(b"caf\xe9\n")
    (m / "hooks" / "link.ts").symlink_to(m / "hooks" / "ok.ts")
    (m / "linked").symlink_to(m / "img", target_is_directory=True)
    found = hits(run(m, terms(["hive", "nest"])), "MOD-PUBLIC-002")
    assert sorted(f["file"] for f in found) == ["big/x.txt", "hooks/link.ts", "img/latin.txt", "img/logo.png", "linked"]
    assert all("is not read by this rule" in f["message"] for f in found)

def test_only_the_explicit_never_read_names_are_skipped(tmp_path):
    """MOD-PUBLIC-002: node_modules is skipped because the data lists it; with an empty list it is read."""
    files = {"node_modules/x/index.js": "// hive nest\n", "hooks/a.ts": "// fine\n"}
    assert hits(run(mod(tmp_path, files), terms(["hive", "nest"])), "MOD-PUBLIC-002") == []
    found = hits(run(mod(tmp_path / "b", files), terms(["hive", "nest"], never_read=[])), "MOD-PUBLIC-002")
    assert [f["file"] for f in found] == ["node_modules/x/index.js"]

def test_a_path_that_holds_a_term_is_found(tmp_path):
    """MOD-PUBLIC-002: a folder or file named after a private word ships its name, so the path is read too."""
    found = hits(run(mod(tmp_path, {"docs/hive-nest-notes.md": "plain\n"}), terms(["hive", "nest"])), "MOD-PUBLIC-002")
    assert [(f["file"], "path" in f["message"]) for f in found] == [("docs/hive-nest-notes.md", True)]

def test_a_term_is_a_whole_word(tmp_path):
    """MOD-PUBLIC-002: Robinson, hivenesting and nest eggs are plain words; Robin, hiveNestBoard, isHiveNest and Hive Nests are hits."""
    plain = "Robinson wrote it\nhive nesting\nthe nest eggs\nAlerobin\n"
    assert hits(run(mod(tmp_path, {"docs/a.md": plain}), terms(["ro", "bin"], ["hive", "nest"], {"tokens": ["nest", "egg"], "tight": True})), "MOD-PUBLIC-002") == []
    named = "Robin said\nconst hiveNestBoard = 1\nisHiveNest()\nHive Nests\n"
    found = hits(run(mod(tmp_path / "b", {"docs/a.md": named}), terms(["ro", "bin"], ["hive", "nest"])), "MOD-PUBLIC-002")
    assert sorted(f["line"] for f in found) == [1, 2, 3, 4]

def test_a_tight_term_joins_only_with_a_hyphen_an_underscore_or_nothing(tmp_path):
    """MOD-PUBLIC-002: a tool or plugin name (tight) is a hit as red-fox, red_fox and redFox, not as the prose 'red fox'."""
    text = "red-fox\nred_fox\nredFox\nthe red fox\nwe red to fox\nred ... fox\n"
    found = hits(run(mod(tmp_path, {"docs/a.md": text}), terms({"tokens": ["red", "fox"], "tight": True})), "MOD-PUBLIC-002")
    assert sorted(f["line"] for f in found) == [1, 2, 3]

def test_a_loose_term_joins_over_a_short_run_on_one_line_or_one_wrapped_break(tmp_path):
    """MOD-PUBLIC-002: 'hive - nest' and a break with a comment marker are the term; three lines or a dotted gap apart are not."""
    text = "hive - nest\nhive ... nest\nhive\n\n\nnest\n// hive\n// nest\n"
    found = hits(run(mod(tmp_path, {"docs/a.md": text}), terms(["hive", "nest"])), "MOD-PUBLIC-002")
    assert sorted(f["line"] for f in found) == [1, 7]

def test_the_manifest_author_credit_is_public_on_purpose_but_the_rest_of_the_manifest_is_read(tmp_path):
    """MOD-PUBLIC-002: a person's name in the manifest's author field is not a finding; the same name in the description is."""
    config = terms(["ro", "bin"])
    assert hits(run(mod(tmp_path, manifest={"author": {"name": "Robin Smith"}}), config), "MOD-PUBLIC-002") == []
    found = hits(run(mod(tmp_path / "b", manifest={"author": {"name": "Robin Smith"}, "description": "By Robin"}), config), "MOD-PUBLIC-002")
    assert [f["file"] for f in found] == [".claude-plugin/plugin.json"]

def test_a_file_the_public_copy_leaves_out_is_not_read(tmp_path):
    """MOD-PUBLIC-002: a path in left_out_of_public_copy is not in the public copy, so a public reader never sees it."""
    files = {"tests/guest.py": "# hive nest\n", "tests/other.py": "# hive nest\n"}
    config = terms(["hive", "nest"], left_out_of_public_copy=["plugins/demo/tests/guest.py"])
    assert [f["file"] for f in hits(run(mod(tmp_path, files), config), "MOD-PUBLIC-002")] == ["tests/other.py"]

def test_the_public_names_rule_reads_every_file_but_tests_fixtures_and_the_changelog(tmp_path):
    """MOD-PUBLIC-001: a skill reference in docs/, a .toml, a root file or an extensionless script is found; tests, fixtures and the changelog are not read."""
    ref = "Run /flow-tools:continue-plan\n"
    files = {"docs/guide.md": ref, "cfg/a.toml": ref, "NOTES": ref, "scripts/run": ref, "tests/a.test.ts": ref, "fixtures/b.txt": ref, "CHANGELOG.md": ref}
    found = hits(run(mod(tmp_path, files), {"public": BASE}), "MOD-PUBLIC-001")
    assert sorted(f["file"] for f in found) == ["NOTES", "cfg/a.toml", "docs/guide.md", "scripts/run"]

@needs_private_data
def test_the_shipped_data_names_no_allow_list_and_leaves_out_only_files_that_exist():
    """The shipped data lists files the public copy leaves out, each a real file, and holds no allow-list of findings."""
    root = Path(__file__).resolve().parents[4]
    data = json.loads((Path(__file__).resolve().parent.parent / "data" / "public.json").read_text(encoding="utf-8"))
    assert data["left_out_of_public_copy"], "the list is how the rule and the sync agree on what a public reader never sees"
    for rel in data["left_out_of_public_copy"]:
        assert (root / rel).is_file(), rel
    assert not any("allow" in key for key in data)

def test_the_loader_lays_the_private_data_over_its_domain_and_copes_without_it(tmp_path, monkeypatch):
    """data/<domain>.private.json is laid over data/<domain>.json; the public copy has no such file and MOD-PUBLIC-002 is then skipped with a reason."""
    data = tmp_path / "data"
    data.mkdir()
    (data / "public.json").write_text(json.dumps({"public_mods": ["demo"], "private_term_mods": ["demo"]}))
    (data / "public.private.json").write_text(json.dumps({"private_terms": [["hive", "nest"]]}))
    monkeypatch.setattr(mod_validator, "DATA_DIR", data)
    assert mod_validator.load_config()["public"] == {"public_mods": ["demo"], "private_term_mods": ["demo"], "private_terms": [["hive", "nest"]]}
    (data / "public.private.json").unlink()
    assert mod_validator.load_config()["public"] == {"public_mods": ["demo"], "private_term_mods": ["demo"]}
    result = run(mod(tmp_path / "m", {"docs/a.md": "the hive nest\n"}))
    assert hits(result, "MOD-PUBLIC-002") == []
    assert any(s["rule"] == "MOD-PUBLIC-002" and "private-terms list" in s["reason"] for s in result["skipped"])

@needs_private_data
def test_the_public_half_of_the_shipped_data_holds_no_private_word_and_the_private_half_is_left_out():
    """The data the public copy ships (public.json) has no private terms, non-public marketplaces or install pattern; the private file has them and is left out."""
    folder = Path(__file__).resolve().parent.parent / "data"
    public = json.loads((folder / "public.json").read_text(encoding="utf-8"))
    private = json.loads((folder / "public.private.json").read_text(encoding="utf-8"))
    keys = {"private_terms", "non_public_marketplaces", "rewritten_install_pattern"}
    assert not keys & set(public)
    assert keys <= set(private)
    assert "plugins/mod-kit/validators/data/public.private.json" in public["left_out_of_public_copy"]
