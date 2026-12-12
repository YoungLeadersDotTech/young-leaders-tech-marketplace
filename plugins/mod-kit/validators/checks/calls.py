"""Gotchas about how a mod spells its calls: env and state names, folder kinds, fs deletes, nouns and prompts.

Each check takes (mod, config) and returns a list of (file, line, message). `config` is the `gotchas` section of
data/gotchas.json (or what --config put over it).
"""
from __future__ import annotations

import re

from .source import HOOKS, HOOKS_AND_TESTS, Source, each, regex_lines

def _env(source: Source):
    """Yield each $.env.get call whose name is not a literal."""
    for _index, line, m in regex_lines(source, r"\$\.env\.get\(\s*"):
        rest = source.code[m.end():]
        if not rest:
            continue
        first = rest[0]
        if first in "'\"":
            continue
        if first == "`":
            closing = rest.find("`", 1)
            if closing > 0 and "${" not in rest[1:closing]:
                continue
        yield line, "$.env.get needs a literal name where it is called: a helper that takes the name fails the module load"

def check_env_literal(mod, config):
    """MOD-ENV-001: every $.env.get names its variable with a literal."""
    return each(mod, HOOKS, _env)

def _state(source: Source):
    """Yield each $.state call that takes an identifier which is neither a const object in the file nor an import."""
    code = source.code
    for _index, line, m in regex_lines(source, r"\$\.state\.(?:get|set|update|delete|list)\(\s*([A-Za-z_$][\w$]*)\b"):
        name = m.group(1)
        if re.search(rf"\b(?:const|let|var)\s+{re.escape(name)}\s*(?::[^=]+)?=\s*\{{", code):
            continue
        imports = re.finditer(r"^[ \t]*import\b[\s\S]*?\bfrom\s*['\"][^'\"\n]+['\"]", code, re.M)
        if any(re.search(rf"\b{re.escape(name)}\b", m.group(0)) for m in imports):
            continue
        yield line, f"$.state call takes {name}, which is not a constant declared in this file: spell the reference at the call"

def check_state_literal(mod, config):
    """MOD-STATE-001: every $.state call names its atom with a literal or a constant of the file."""
    return each(mod, HOOKS, _state)

def _directory(source: Source):
    """Yield each comparison or assignment of a folder kind to 'directory'."""
    pattern = r"""\bkind\s*(?::|[!=]==?)\s*['"]directory['"]|['"]directory['"]\s*[!=]==?\s*[\w$.?]*\bkind\b"""
    for _index, line, _m in regex_lines(source, pattern):
        yield line, "a folder is kind 'dir', never 'directory' (a stub that says 'directory' passes claude plugin test and fails live)"

def check_kind_dir(mod, config):
    """MOD-FS-001: a folder is kind 'dir' in code and in test stubs."""
    return each(mod, HOOKS_AND_TESTS, _directory)

def _fs_delete(source: Source):
    """Yield each call of a delete on $.fs."""
    for _index, line, m in regex_lines(source, r"\$\.fs\.(delete|remove|unlink|rm|rmdir)\("):
        yield line, f"$.fs has no {m.group(1)}: remove a file the mod wrote with $.process.run(['rm', '-f', '--', ...]) on a path the mod built"

def check_fs_no_delete(mod, config):
    """MOD-FS-002: a mod never calls a delete on $.fs."""
    return each(mod, HOOKS, _fs_delete)

def _noun(source: Source, nouns):
    """Yield each read of a plugin noun as a value (not followed by a call or a member)."""
    for noun in nouns:
        for _index, line, _m in regex_lines(source, rf"\$\.{re.escape(noun)}\b(?!\s*\??\.)", view="bare"):
            yield line, f"$.{noun} is read as a value: a plugin noun can only be called, so call it inside a try"

def check_noun_as_value(mod, config):
    """MOD-NOUN-001: a plugin noun is only called, never read as a value."""
    nouns = config.get("nouns") or []
    return each(mod, HOOKS, lambda s: _noun(s, nouns))

def _slash_submit(source: Source):
    """Yield each $.prompt.submit whose literal text starts with a slash."""
    for _index, line, _m in regex_lines(source, r"""\$\.prompt\.submit\(\s*\{[^}]*\btext\s*:\s*['"`]/"""):
        yield line, "$.prompt.submit refuses a text that starts with /: use $.prompt.fill and let the person press Enter"

def check_prompt_slash(mod, config):
    """MOD-PROMPT-001: a mod never submits a prompt that starts with a slash."""
    return each(mod, HOOKS, _slash_submit)

CHECKS = {
    "env_literal": check_env_literal,
    "state_literal": check_state_literal,
    "kind_dir": check_kind_dir,
    "fs_no_delete": check_fs_no_delete,
    "noun_as_value": check_noun_as_value,
    "prompt_slash": check_prompt_slash,
}
