"""Shared helpers for the mod validator tests: build a throwaway mod folder and run the validator on it."""
import json
import sys
from pathlib import Path

VALIDATORS = Path(__file__).resolve().parent.parent
if str(VALIDATORS) not in sys.path:
    sys.path.insert(0, str(VALIDATORS))

import mod_validator  # noqa: E402
import pytest  # noqa: E402

# The private half of the shipped data is left out of the public copy (`left_out_of_public_copy`), so a test that reads it, or counts on what
# it holds, must skip there. The copy's own validator pytest run (the sync) fails if a test that needs a left-out file does not skip.
HAS_PRIVATE_DATA = (VALIDATORS / "data" / "public.private.json").is_file()
needs_private_data = pytest.mark.skipif(not HAS_PRIVATE_DATA, reason="the private data is left out of the public copy, so there is nothing to read")

def make_mod(tmp_path, files=None, name="demo", siblings=(), marketplace=None, manifest=None):
    """A marketplace-shaped tree: <tmp>/plugins/<name>/ plus sibling plugins and a marketplace.json.

    `files` maps a path inside the mod to its text. Returns the mod folder.
    """
    root = Path(tmp_path)
    mod = root / "plugins" / name
    plugin_json = {"name": name, "version": "1.0.0"}
    plugin_json.update(manifest or {})
    (mod / ".claude-plugin").mkdir(parents=True)
    (mod / ".claude-plugin" / "plugin.json").write_text(json.dumps(plugin_json))
    for sibling in siblings:
        folder = root / "plugins" / sibling / ".claude-plugin"
        folder.mkdir(parents=True)
        (folder / "plugin.json").write_text(json.dumps({"name": sibling, "version": "1.0.0"}))
    if marketplace is not None:
        (root / ".claude-plugin").mkdir(exist_ok=True)
        (root / ".claude-plugin" / "marketplace.json").write_text(
            json.dumps({"name": marketplace, "plugins": [{"name": n} for n in [name, *siblings]]})
        )
    for rel, text in (files or {}).items():
        target = mod / rel
        target.parent.mkdir(parents=True, exist_ok=True)
        target.write_text(text)
    return mod

PREFIX = "pfx-"  # a made-up name prefix: the validator's real ones are data (names.private.json), which the public copy lacks
NAMES = {"names": {"name_prefixes": [["pfx"]]}}

def run(mod, config=None):
    """Run the validator on a mod folder with the given config sections laid over the shipped ones.

    The made-up prefix is configured unless the caller sets its own, so a prefixed copy is tested the same with or without the shipped data."""
    return mod_validator.validate(mod, {**NAMES, **(config or {})})

def ids(result):
    """The sorted set of rule ids that fired."""
    return sorted({f["rule"] for f in result["findings"]})

def hits(result, rule):
    """The findings of one rule."""
    return [f for f in result["findings"] if f["rule"] == rule]

GATE_ON = {"gate": {"applies_to": ["demo"], "coupling_paths": ["task-lists", "task-board", "hive-nest", "flow-tools"]}}
