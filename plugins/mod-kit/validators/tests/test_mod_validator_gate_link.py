"""The gate and the public marketplace link (plan T-12-26h)."""
from mod_validator_support import hits, make_mod, run

SIBLINGS = ("flow-tools", "hive-nest", "search", "mod-kit", "random-skills")

def test_a_link_to_the_public_marketplace_page_is_not_a_name_in_its_own_copy(tmp_path):
    """The Dashboard's link to the public marketplace page is a link, not a coupling, even in the copy that lives in that marketplace."""
    link = "export const REPO = 'https://github.com/YoungLeadersDotTech/young-leaders-tech-marketplace'\n"
    files = {"hooks/brand.ts": link, "hooks/a.ts": "const s = 'young-leaders-tech-marketplace'\n"}
    m = make_mod(tmp_path, files, name="marketplace-dashboard", siblings=SIBLINGS, marketplace="young-leaders-tech-marketplace")
    assert [f["file"] for f in hits(run(m), "MOD-GATE-001")] == ["hooks/a.ts"]

