"""The build rule: MOD-BUILD-001 (a mod ships no compiled twin of its TypeScript).

A `tsc` run without `noEmit` writes a `.js` file beside every `.ts` and `.tsx` it reads. Committed, those twins go stale, double the
folder and ship to every reader. The rule needs no data: a `.js` file whose `.ts` or `.tsx` of the same name sits beside it is a twin.
"""
from __future__ import annotations

from .source import Mod

SKIPPED_FOLDERS = {"node_modules", ".git"}
SOURCE_SUFFIXES = (".ts", ".tsx")

def check_compiled_twins(mod: Mod, config: dict):
    """MOD-BUILD-001: every `.js` file that has a `.ts` or `.tsx` of the same name beside it."""
    out = []
    for path in sorted(mod.root.rglob("*.js")):
        rel = path.relative_to(mod.root)
        if SKIPPED_FOLDERS & set(rel.parts) or path.is_symlink() or not path.is_file():
            continue
        twin = next((path.with_suffix(s) for s in SOURCE_SUFFIXES if path.with_suffix(s).is_file()), None)
        if twin is not None:
            out.append((rel.as_posix(), 1, f"is the compiled copy of {twin.name}: delete it, set noEmit in the tsconfig that built it, and ignore .js beside TypeScript in git"))
    return out

CHECKS = {"compiled_twins": check_compiled_twins}
