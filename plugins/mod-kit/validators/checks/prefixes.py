"""Plugin-name prefixes: a copy of a plugin kept in another marketplace may carry a prefix before the plugin's own name.

Which prefixes there are is data (`name_prefixes` in `data/names.private.json`, or `--config`), never code: the file is one the public copy
leaves out, so a copy without it has no prefix and a name is then its own. A prefix is written as a name or a token list (the data holds a
private name as tokens, so the data file passes the private-word rule it feeds) and gets its '-' here.
"""
from __future__ import annotations

import re

_PREFIXES: tuple[str, ...] = ()

def _join(item) -> str:
    """A prefix as the data writes it (a name, or a list of tokens joined with '-'), or an empty string."""
    if isinstance(item, list):
        return "-".join(t for t in item if isinstance(t, str) and t)
    return item if isinstance(item, str) else ""

def set_name_prefixes(prefixes) -> None:
    """Set the prefixes of this run, longest first; anything that is not a name or a token list is ignored."""
    global _PREFIXES
    names = {_join(p).rstrip("-") for p in prefixes or []}
    _PREFIXES = tuple(sorted((f"{n}-" for n in names if n), key=len, reverse=True))

def prefix_pattern() -> str:
    """A regex for the optional prefix that may stand before a plugin name: empty when none is configured."""
    return f"(?:{'|'.join(re.escape(p) for p in _PREFIXES)})?" if _PREFIXES else ""

def strip_prefix(name: str) -> str:
    """A plugin name without a configured name prefix."""
    return next((name[len(p):] for p in _PREFIXES if name.startswith(p)), name)
