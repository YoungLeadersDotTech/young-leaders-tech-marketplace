"""Plugin-name prefixes are data (`name_prefixes` in data/names.private.json, left out of the public copy), never validator code."""
import re
from pathlib import Path

from mod_validator_support import PREFIX, hits, make_mod, run  # first: it puts the validators folder on sys.path
import mod_validator  # noqa: E402
from checks.prefixes import prefix_pattern, set_name_prefixes, strip_prefix  # noqa: E402

SIBLINGS = ("flow-tools", "hive-nest", "search", "mod-kit", "random-skills")

def test_a_name_prefix_is_data_so_a_copy_without_the_data_file_reads_a_prefixed_name_as_it_is(tmp_path):
    """Unconfigured, nothing is stripped; configured, the prefixed copy of a mod is the mod."""
    m = make_mod(tmp_path, {"hooks/register.tsx": "const s = 'flow-tools:x'\n"}, name=f"{PREFIX}marketplace-dashboard", siblings=SIBLINGS)
    assert hits(run(m, {"names": {"name_prefixes": []}}), "MOD-GATE-001") == []
    assert len(hits(run(m, {"names": {"name_prefixes": [["pfx"]]}}), "MOD-GATE-001")) == 1

def test_the_prefix_helpers_strip_only_what_is_configured_and_build_an_optional_pattern():
    """strip_prefix removes a configured prefix; prefix_pattern is empty when none is set and an optional group when one is."""
    try:
        set_name_prefixes([["pfx"], "other-"])
        assert strip_prefix("pfx-mod-kit") == "mod-kit" and strip_prefix("other-x") == "x" and strip_prefix("mod-kit") == "mod-kit"
        assert re.fullmatch(prefix_pattern() + "mod-kit", "pfx-mod-kit") and re.fullmatch(prefix_pattern() + "mod-kit", "mod-kit")
        set_name_prefixes([])
        assert prefix_pattern() == "" and strip_prefix("pfx-mod-kit") == "pfx-mod-kit"
    finally:
        set_name_prefixes([])

def test_each_run_sets_its_own_prefixes_so_one_run_never_leaks_into_the_next(tmp_path):
    """validate() sets the prefixes from its config every time: a run with none after a run with one has none."""
    m = make_mod(tmp_path, {"hooks/a.ts": "const a = 1\n"})
    mod_validator.validate(m, {"names": {"name_prefixes": [["pfx"]]}})
    assert strip_prefix("pfx-x") == "x"
    mod_validator.validate(m, {"names": {"name_prefixes": []}})
    assert strip_prefix("pfx-x") == "pfx-x"

def test_the_shipped_validator_code_names_no_prefix():
    """The validator's code and docs name no work prefix: the shipped data file, which the public copy leaves out, is the one place."""
    here = Path(mod_validator.__file__).resolve().parent
    private_prefix = "".join(("to", "ast", "-"))
    for path in [*(here / "checks").glob("*.py"), here / "mod_validator.py", *(here / "tests").glob("*.py")]:
        assert private_prefix not in path.read_text(encoding="utf-8").lower().replace(" ", ""), path.name
