"""The public rules: MOD-PUBLIC-001 (a mod published to the public marketplace names only public plugins), MOD-PUBLIC-002 (a
published mod ships no private word) and MOD-PUBLIC-003 (a test calls only skills that exist).

Which mods are published, which plugins and marketplaces are public and which folders the rules never read are in
`data/public.json`, never in this code (the same file gives `scripts/sync_public_marketplace.py` the plugins it publishes, so the
two cannot drift). The private words, the non-public marketplaces and the install line the sync rewrites are in
`data/public.private.json`, which the public copy leaves out (it would spell the words it exists to hide): without it MOD-PUBLIC-002 is
skipped with a reason and MOD-PUBLIC-001 knows only the plugins beside the mod.

MOD-PUBLIC-001 reads every file the public copy ships as advice (the whole mod folder, any suffix, minus the explicit never-read
names, tests, fixtures and the changelog) with internal-only blocks left out (the copy drops them) and the install lines the sync
rewrites read as the copy has them. MOD-PUBLIC-002 reads more: every file, tests, fixtures, schemas, the changelog, CLAUDE.md, AGENTS.md and
the whole manifest (but its author credit), because a public reader sees all of them, and it reports each file it cannot read as text
(a link, over 2 MB, binary).
"""
from __future__ import annotations

import re

from .plugin_files import PLUGIN_JSON, everything, read_json, shipped, without_internal
from .source import Mod, Source, name_of, strip_prefix
from .terms import compile_term, unwrap

NAME = r"[a-z][a-z0-9-]*"
SLASH_SKILL = re.compile(rf"(?<![\w/.:@-])/({NAME}):({NAME})(?![\w-])")
SKILL_CALL = re.compile(rf"""Skill\(\s*["']({NAME}):({NAME})["']\s*\)""")
TICK_SKILL = re.compile(rf"`({NAME}):({NAME})`")
INSTALL = re.compile(rf"(?<![\w.+-])({NAME})@({NAME})(?![\w@-])")

def _public(config: dict, key: str) -> set[str]:
    """A list of the data file as a set of names without a configured name prefix."""
    return {strip_prefix(n) for n in map(name_of, config.get(key) or []) if n}

def _left_out(mod: Mod, config: dict) -> set[str]:
    """Paths inside the mod that the public copy leaves out (left_out_of_public_copy, the list the sync reads too): a public reader
    never sees them, so the rules do not read them."""
    prefix = f"plugins/{strip_prefix(mod.name)}/"
    return {p[len(prefix):] for p in config.get("left_out_of_public_copy") or [] if isinstance(p, str) and p.startswith(prefix)}

def _non_public_universe(mod: Mod, config: dict) -> set[str]:
    """Names of the plugins and marketplaces around the mod that a public reader does not have."""
    around = set(mod.plugin_names()) | _public(config, "non_public_marketplaces")
    return around - _public(config, "public_plugins") - _public(config, "public_marketplaces")

def _as_published(text: str, config: dict) -> str:
    """The text with each install line the public sync rewrites as the copy has it: the source marketplace's name becomes the public one.

    The rewrite keeps the plugin name, so a non-public plugin in the line is still found. No newline is added or removed, so a line
    number in the result is the line number in the file."""
    pattern = config.get("rewritten_install_pattern")
    public = [n for n in map(name_of, config.get("public_marketplaces") or []) if n]
    if not isinstance(pattern, str) or not pattern or not public:
        return text
    return re.sub(pattern, lambda m: f"{m.group(1)}@{public[0]}", text)

def _refs(source: Source, config: dict, universe: set[str]):
    """Yield (line, text) for each reference to a non-public plugin, skill or marketplace in a source."""
    public = _public(config, "public_plugins")
    placeholders = _public(config, "placeholders")
    text = source.text
    # A backticked a:b is often a key (`guest:plan`), so that form counts only when the left side is a plugin around the mod.
    forms = [(SLASH_SKILL, False), (SKILL_CALL, False)] + ([(TICK_SKILL, True)] if source.rel.endswith(".md") else [])
    for form, needs_plugin in forms:
        for m in form.finditer(text):
            plugin = strip_prefix(m.group(1))
            if plugin in public or plugin in placeholders or (needs_plugin and plugin not in universe):
                continue
            yield source.line(m.start()), f"{m.group(1)}:{m.group(2)}"
    published = _as_published(text, config)
    for m in INSTALL.finditer(published):
        plugin, market = strip_prefix(m.group(1)), strip_prefix(m.group(2))
        if plugin in universe or market in universe:
            yield published.count("\n", 0, m.start()) + 1, f"{m.group(1)}@{m.group(2)}"

def check_public_names(mod: Mod, config: dict):
    """MOD-PUBLIC-001: a published mod's shipped files name no plugin, skill or marketplace outside the public list."""
    if strip_prefix(mod.name) not in _public(config, "public_mods"):
        return "the mod is not in public_mods (data/public.json or --config), so nothing says it is published"
    universe = _non_public_universe(mod, config)
    out = set()
    left = _left_out(mod, config)
    for source in shipped(mod, config.get("never_read") or [], config.get("not_advice") or []):
        if source.rel in left:
            continue
        for line, ref in _refs(source, config, universe):
            out.add((source.rel, line, f"names {ref}, which the public marketplace does not have: mark it internal-only with a public wording outside the markers, or name a public plugin"))
    return sorted(out)

AUTHOR = re.compile(r'"author"\s*:\s*(?:\{[^{}]*\}|"[^"]*")')

def _blank_author(text: str) -> str:
    """The manifest's author credit replaced by spaces (newlines kept): a person's name there is public on purpose."""
    return AUTHOR.sub(lambda m: re.sub(r"[^\n]", " ", m.group(0)), text)

def check_private_terms(mod: Mod, config: dict):
    """MOD-PUBLIC-002: a mod kept free of private words ships none, in code, comments, tests or docs.

    Reads every file of the mod (any suffix, minus the explicit never_read names) and reports each file it cannot read as text.
    Known limits: a word built at run time (a template-literal interpolation, a join of pieces in a variable) and a
    word split by something other than a separator or a quote-plus-quote join are not seen."""
    if strip_prefix(mod.name) not in _public(config, "private_term_mods"):
        return "the mod is not in private_term_mods (data/public.json or --config), so nothing says it is kept free of private terms"
    terms = [t for t in map(compile_term, config.get("private_terms") or []) if t]
    if not terms:
        return "this copy has no private-terms list (data/public.private.json is not shipped in the public copy), so nothing was checked"
    found, unread = everything(mod, config.get("never_read") or [])
    left = _left_out(mod, config)
    out = {(rel, 1, f"is not read by this rule ({why}): make it a plain text file under 2 MB so it is checked") for rel, why in unread if rel not in left}
    for rel in sorted({s.rel for s in found if s.rel not in left} | {r for r, _why in unread if r not in left}):
        # A file's own path ships too (a folder or a file named after a private word).
        out.update((rel, 1, f"has a path that holds {label!r}, a private word: rename it in plain generic words") for label, pattern in terms if pattern.search(rel))
    for source in found:
        if source.rel in left:
            continue
        # An install line is read as the public copy has it (the sync rewrites it), never as the source marketplace's name.
        base = _as_published(without_internal(_blank_author(source.text) if source.rel == PLUGIN_JSON else source.text), config)
        text, origin = unwrap(base)
        for label, pattern in terms:
            for m in pattern.finditer(text):
                number = base.count("\n", 0, origin[m.start()]) + 1 if origin else 1
                out.add((source.rel, number, f"holds {label!r}, a private word: a public reader has nothing it names; say it in plain generic words"))
    return sorted(out)

# The shapes a skill is called in: a { skill: 'plugin:skill' } object, Skill('plugin:skill'), a typed /plugin:skill, and 'plugin:skill' as the first argument
# of any call or after command:.
CALL_SHAPES = (
    re.compile(rf"""\bskill["']?:\s*['"`]({NAME}):({NAME})['"`]"""),
    re.compile(rf"""\bcommand["']?:\s*['"`]({NAME}):({NAME})['"`]"""),
    re.compile(rf"""Skill\(\s*["'`]({NAME}):({NAME})["'`]"""),
    re.compile(rf"""\w\(\s*['"`]({NAME}):({NAME})['"`]"""),
    re.compile(rf"""(?<![\w/.:@-])/({NAME}):({NAME})(?![\w-])"""),
)

def _skill_exists(folder, skill: str) -> bool:
    """Whether a plugin folder ships the skill (skills/<skill>/SKILL.md) or the command (commands/<skill>.md)."""
    return (folder / "skills" / skill / "SKILL.md").is_file() or (folder / "commands" / f"{skill}.md").is_file()

def _skill_folders(mod: Mod, config: dict) -> dict:
    """{plugin name: its folder} for the mod itself and every public plugin beside it: the only plugins whose skills can be checked."""
    public = _public(config, "public_plugins")
    folders = {strip_prefix(mod.name): mod.root}
    try:
        beside = sorted(p for p in mod.root.parent.iterdir() if p.is_dir() and not p.is_symlink() and p != mod.root)
    except OSError:
        return folders
    for folder in beside:
        manifest = read_json(folder / PLUGIN_JSON)
        name = strip_prefix(manifest.get("name", "")) if isinstance(manifest, dict) and isinstance(manifest.get("name"), str) else ""
        if name in public:
            folders[name] = folder
    return folders

def check_own_skill_calls(mod: Mod, config: dict):
    """MOD-PUBLIC-003: a test that calls a skill of this mod or of a public plugin beside it calls one that plugin still ships.

    A skill is called as { skill: 'plugin:skill' }, command: 'plugin:skill', Skill('plugin:skill'), the first argument of any call, or a typed /plugin:skill. A plugin
    that is not the mod and not a public plugin beside it is not looked into (its name may be a key, not a plugin)."""
    if strip_prefix(mod.name) not in _public(config, "public_mods"):
        return "the mod is not in public_mods (data/public.json or --config), so nothing says it is published"
    folders = _skill_folders(mod, config)
    found, _unread = everything(mod, config.get("never_read") or [])
    out = set()
    left = _left_out(mod, config)
    for source in found:
        if source.rel in left or not {"tests", "fixtures"} & set(source.rel.split("/")):
            continue
        for shape in CALL_SHAPES:
            for m in shape.finditer(source.text):
                plugin = strip_prefix(m.group(1))
                if plugin in folders and not _skill_exists(folders[plugin], m.group(2)):
                    out.add((source.rel, source.line(m.start()), f"calls {m.group(1)}:{m.group(2)}, a skill {plugin} does not ship: a deleted skill leaves a test that proves nothing"))
    return sorted(out)

CHECKS = {
    "own_skill_calls": check_own_skill_calls,
    "public_names": check_public_names,
    "private_terms": check_private_terms,
}
