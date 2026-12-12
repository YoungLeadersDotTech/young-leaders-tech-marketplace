#!/usr/bin/env python3
"""Deterministic validator for a Claude Code mod (mod-kit, plan task T-12-27).

    python3 validators/mod_validator.py <mod folder> [--json] [--config <file.json>]

Reads the mod's hooks, tests, data, manifest and state contract and checks them against the rules in rules/*.json
(the gate that keeps a mod from naming anything outside itself, and the findings of references/gotchas.md that
files alone can decide). Standard library only: no other plugin, no PyYAML, no network, and nothing is written.
Missing data or a check that cannot run is reported as skipped, never as a pass.

Exit 0: no rule failed (warnings and notes may be listed). Exit 1: a rule of severity fail was broken. Exit 2: the
folder is not a mod folder (it has no .claude-plugin/plugin.json). Exit 3: no rule failed but a check crashed, so the
run is incomplete (the crash is named in the skipped list).
"""
from __future__ import annotations

import argparse
import json
import sys
from pathlib import Path

HERE = Path(__file__).resolve().parent
if str(HERE) not in sys.path:
    sys.path.insert(0, str(HERE))

from checks import build, calls, gate, guest, guest_settings, manifest, opening, panes, public, settings, stubs  # noqa: E402
from checks.prefixes import set_name_prefixes  # noqa: E402
from checks.source import Mod  # noqa: E402

RULES_DIR = HERE / "rules"
DATA_DIR = HERE / "data"

def load_checks() -> dict:
    """Check name -> function, from every module of checks/."""
    registry: dict = {}
    for module in (gate, calls, stubs, panes, opening, manifest, guest, guest_settings, settings, public, build):
        registry.update(module.CHECKS)
    return registry

def load_rules() -> list[dict]:
    """Every rule of rules/*.json, each with its file's domain (the config section its check reads)."""
    rules: list[dict] = []
    for path in sorted(RULES_DIR.glob("*.json")):
        doc = json.loads(path.read_text(encoding="utf-8"))
        for rule in doc.get("rules", []):
            rules.append({**rule, "domain": doc.get("domain", path.stem)})
    return rules

def load_config(overrides: dict | None = None) -> dict:
    """data/<domain>.json for each domain, then data/<domain>.private.json laid over its domain when it is there (the public copy
    leaves those files out), then the caller's sections laid over it key by key."""
    config: dict = {}
    for path in sorted(DATA_DIR.glob("*.json")):
        if not path.stem.endswith(".private"):
            config[path.stem] = json.loads(path.read_text(encoding="utf-8"))
    for path in sorted(DATA_DIR.glob("*.private.json")):
        domain = path.stem[: -len(".private")]
        config[domain] = {**config.get(domain, {}), **json.loads(path.read_text(encoding="utf-8"))}
    for section, values in (overrides or {}).items():
        if isinstance(values, dict) and isinstance(config.get(section), dict):
            config[section] = {**config[section], **values}
        else:
            config[section] = values
    return config

def validate(mod_dir, overrides: dict | None = None) -> dict:
    """Run every rule on the mod folder and return {mod, status, rules_run, findings, skipped, crashed}.

    Raises ValueError unless the folder holds .claude-plugin/plugin.json, so a mistyped path is never read as a pass."""
    mod_path = Path(mod_dir)
    if not (mod_path / ".claude-plugin" / "plugin.json").is_file():
        raise ValueError(f"{mod_dir} is not a mod folder: it has no .claude-plugin/plugin.json")
    mod = Mod(mod_path)
    config = load_config(overrides)
    set_name_prefixes((config.get("names") or {}).get("name_prefixes"))
    registry = load_checks()
    findings: list[dict] = []
    skipped: list[dict] = []
    crashed: list[str] = []
    ran = 0
    for rule in load_rules():
        check = registry.get(rule.get("check"))
        if check is None:
            skipped.append({"rule": rule["id"], "reason": f"no check named {rule.get('check')}"})
            continue
        try:
            answer = check(mod, config.get(rule["domain"], {}))
        except Exception as err:  # a check that crashes is UNTESTED: named, and the run is incomplete, never a pass
            crashed.append(rule["id"])
            skipped.append({"rule": rule["id"], "reason": f"the check crashed: {type(err).__name__}: {str(err)[:120]}"})
            continue
        if isinstance(answer, str):
            skipped.append({"rule": rule["id"], "reason": answer})
            continue
        ran += 1
        for file, line, message in answer:
            findings.append({"rule": rule["id"], "severity": rule["severity"], "file": file, "line": line, "message": message})
    findings.sort(key=lambda f: (f["file"], f["line"], f["rule"]))
    failed = any(f["severity"] == "fail" for f in findings)
    return {
        "mod": mod.name,
        "status": "fail" if failed else ("incomplete" if crashed else "pass"),
        "rules_run": ran,
        "findings": findings,
        "skipped": skipped,
        "crashed": crashed,
        "incomplete": bool(crashed),
    }

def exit_code(result: dict) -> int:
    """0 pass, 1 a fail rule broke, 3 no fail but a check crashed (the run is incomplete)."""
    return {"fail": 1, "incomplete": 3}.get(result["status"], 0)

def render(result: dict) -> str:
    """The result as text: one summary line, then one line per finding and per skipped rule."""
    crashed = len(result["crashed"])
    note = f", {crashed} check{'s' if crashed != 1 else ''} crashed so the run is incomplete" if crashed else ""
    lines = [f"mod {result['mod']}: {result['status']} ({result['rules_run']} rules run, {len(result['findings'])} findings, {len(result['skipped'])} skipped{note})"]
    for f in result["findings"]:
        lines.append(f"  {f['severity'].upper():4} {f['rule']} {f['file']}:{f['line']} {f['message']}")
    for s in result["skipped"]:
        lines.append(f"  skip {s['rule']} {s['reason']}")
    return "\n".join(lines)

def main(argv=None) -> int:
    """The command line: print the answer and return the exit code (0 pass, 1 a fail rule broke, 2 not a mod folder, 3 a check crashed)."""
    parser = argparse.ArgumentParser(description="Check a Claude Code mod against the mod rules.")
    parser.add_argument("mod", help="the mod's plugin folder (the one with .claude-plugin/plugin.json)")
    parser.add_argument("--json", action="store_true", help="print one JSON object instead of text")
    parser.add_argument("--config", help="a JSON file whose sections replace keys of data/<section>.json for this run")
    args = parser.parse_args(argv)
    overrides = None
    if args.config:
        try:
            overrides = json.loads(Path(args.config).read_text(encoding="utf-8"))
        except (OSError, ValueError) as err:
            print(f"cannot read --config: {err}", file=sys.stderr)
            return 2
        if not isinstance(overrides, dict):
            print("--config must hold a JSON object of sections", file=sys.stderr)
            return 2
    try:
        result = validate(args.mod, overrides)
    except ValueError as err:
        print(str(err), file=sys.stderr)
        return 2
    print(json.dumps(result) if args.json else render(result))
    return exit_code(result)

if __name__ == "__main__":
    sys.exit(main())
