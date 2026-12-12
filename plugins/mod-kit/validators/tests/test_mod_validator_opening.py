"""Rules about the order of a mod's hooks: the first open cannot throw, and one unmatched tool.call hook."""
from mod_validator_support import hits, ids, make_mod, run

def mod(tmp_path, files, **kw):
    """A throwaway mod folder holding the given files."""
    return make_mod(tmp_path, files, **kw)

def start(body):
    """A session.start hook whose body is the given lines."""
    return "on('session.start', async ($, e, next) => {\n" + body + "  return next(e)\n})\n"

def test_a_store_read_before_the_first_open_is_found(tmp_path):
    """A store read before the first open is found."""
    src = start("  const saved = await $.store.get('nav')\n  await $.ui.open({ id: 'p', title: 'T' })\n")
    found = hits(run(mod(tmp_path, {"hooks/register.tsx": src})), "MOD-OPEN-001")
    assert len(found) == 1 and found[0]["line"] == 2

def test_a_session_id_lookup_before_the_open_is_found(tmp_path):
    """A session id lookup before the open is found."""
    src = start("  const id = $.session.id()\n  await openPane($, { id })\n")
    assert len(hits(run(mod(tmp_path, {"hooks/register.tsx": src})), "MOD-OPEN-001")) == 1

def test_open_first_is_fine(tmp_path):
    """Open first is fine."""
    src = start("  await $.ui.open({ id: 'p', title: 'T' })\n  const saved = await $.store.get('nav')\n")
    assert hits(run(mod(tmp_path, {"hooks/register.tsx": src})), "MOD-OPEN-001") == []

def test_a_guarded_read_before_the_open_is_fine(tmp_path):
    """A guarded read before the open is fine."""
    src = start(
        "  const a = await $.store.get('nav').catch(() => undefined)\n"
        "  try {\n    const b = await $.store.get('x')\n  } catch {}\n"
        "  await $.ui.open({ id: 'p', title: 'T' })\n"
    )
    assert hits(run(mod(tmp_path, {"hooks/register.tsx": src})), "MOD-OPEN-001") == []

def test_the_open_is_found_through_a_helper_in_the_same_file(tmp_path):
    """The open is found through a helper in the same file."""
    src = (
        "async function show($) {\n  await $.ui.open({ id: 'p', title: 'T' })\n}\n"
        + start("  const saved = await $.store.get('nav')\n  await show($)\n")
    )
    assert len(hits(run(mod(tmp_path, {"hooks/register.tsx": src})), "MOD-OPEN-001")) == 1

def test_a_start_hook_that_opens_nothing_is_not_judged(tmp_path):
    """A start hook that opens nothing is not judged."""
    src = start("  const saved = await $.store.get('nav')\n")
    assert hits(run(mod(tmp_path, {"hooks/register.tsx": src})), "MOD-OPEN-001") == []

# --- hooks and nouns -----------------------------------------------------------------------------------------

def test_a_second_tool_call_hook_with_no_matcher_is_found(tmp_path):
    """A second tool call hook with no matcher is found."""
    src = "on('tool.call', async ($, e, next) => next(e))\non('tool.call', async ($, e, next) => next(e))\non('tool.call', { tool: 'Bash' }, async ($, e, next) => next(e))\n"
    found = hits(run(mod(tmp_path, {"hooks/register.ts": src})), "MOD-HOOK-001")
    assert len(found) == 1 and found[0]["line"] == 2

def test_one_unmatched_and_several_matched_tool_call_hooks_are_fine(tmp_path):
    """One unmatched and several matched tool call hooks are fine."""
    src = "on('tool.call', async ($, e, next) => next(e))\non('tool.call', { tool: 'Bash' }, async ($, e, next) => next(e))\non('tool.call', { tool: 'Edit' }, async ($, e, next) => next(e))\n"
    assert hits(run(mod(tmp_path, {"hooks/register.ts": src})), "MOD-HOOK-001") == []
