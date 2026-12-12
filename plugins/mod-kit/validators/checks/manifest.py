"""Gotchas about the files that describe a mod: plugin.json and the state contract."""
from __future__ import annotations

import re

MANIFEST = ".claude-plugin/plugin.json"

def check_manifest_types(mod, config):
    """MOD-MANIFEST-001: plugin.json has no types key."""
    if "types" in mod.manifest:
        return [(MANIFEST, 1, "plugin.json has a types key: the claude.ai plugin sync refuses it; leave it out (the contract is found by convention)")]
    return []

def check_manifest_skills(mod, config):
    """MOD-MANIFEST-002: plugin.json lists no skills entry for the default skills folder."""
    skills = mod.manifest.get("skills")
    if not isinstance(skills, list):
        return []
    return [
        (MANIFEST, 1, f"skills entry {value!r} points at the default skills folder, which already loads: leave it out")
        for value in skills
        if isinstance(value, str) and value.strip("./") == "skills"
    ]

def check_state_contract(mod, config):
    """MOD-TYPES-001: the state contract starts with export type, does not end with export {} and imports nothing."""
    source = mod.read("types/index.d.ts")
    if source is None:
        return "the mod has no types/index.d.ts"
    out = []
    rest = list(source.code)
    for m in re.finditer(r"^[ \t]*import\b[\s\S]*?(?:\bfrom\s*)?['\"][^'\"\n]+['\"]", source.code, re.M):
        out.append((source.rel, source.line(m.start()), "the state contract imports something: it must be self-contained (the engine refuses one that reaches outside the file)"))
        for k in range(m.start(), m.end()):
            if rest[k] != "\n":
                rest[k] = " "
    lines = []  # (offset, text) of each line that holds something once the imports are blanked
    offset = 0
    for text in "".join(rest).split("\n"):
        if text.strip():
            lines.append((offset, text.strip()))
        offset += len(text) + 1
    if not lines:
        return out or [(source.rel, 1, "the state contract is empty")]
    if not lines[0][1].startswith("export type"):
        out.append((source.rel, source.line(lines[0][0]), "the state contract must start with export type"))
    if lines[-1][1].startswith("export {}"):
        out.append((source.rel, source.line(lines[-1][0]), "the state contract must not end with export {}"))
    return out

CHECKS = {
    "manifest_types": check_manifest_types,
    "manifest_skills": check_manifest_skills,
    "state_contract": check_state_contract,
}
