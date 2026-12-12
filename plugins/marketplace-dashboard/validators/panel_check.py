"""Background full check of one panel.json (marketplace-dashboard T-03-04).

Runs the mod-panel JSON Schema and the AIQA falsification rules in
rules/panel/ (runner shape from the AIQA validator scaffolder:
OPERATORS allowlist, no eval, missing data is UNTESTED). Prints one JSON
object, {"status": "pass" | "fail" | "not-checked", "reasons": [...]}, and
exits 1 only on "fail".
"""
import argparse
import json
import re
import sys
from pathlib import Path

HERE = Path(__file__).resolve().parent
SCHEMA = HERE.parent / "schemas" / "mod-panel.schema.json"
RULES_DIR = HERE / "rules" / "panel"

# Extra panels (panels/<id>.json, panel contract 4): the id is the file name, so it is a safe name, and the contract that
# added them is the floor for an extra panel. Held equal to the panel contract's mod-panel-files.schema.json and the host's
# host-logic.ts by test_panel_check_extra.py.
EXTRA_CONTRACT = 4
SAFE_ID = re.compile(r"^[a-z0-9][a-z0-9-]{0,62}$")

OPERATORS = {
    "eq": lambda actual, expected: actual == expected,
    "ne": lambda actual, expected: actual != expected,
    "in": lambda actual, expected: actual in expected,
    "not_in": lambda actual, expected: actual not in expected,
    "lt": lambda actual, expected: actual < expected,
    "gt": lambda actual, expected: actual > expected,
    "contains": lambda actual, expected: expected in actual,
    "not_contains": lambda actual, expected: expected not in actual,
}

# The Dashboard values any guest may read (README "Add a panel from your plugin",
# step 5): reading them is the contract, not a reach into another plugin (PNL-002).
# A guest from another marketplace reading them gets an INFO row (PNL-003).
#
# Only the exact name counts, never a longer prefix such as `x-marketplace-dashboard`.
HOST_READABLE_RE = re.compile(r"marketplace-dashboard\.pane")

def is_host_readable(key):
    return bool(HOST_READABLE_RE.fullmatch(key))

def evaluate_rule(rule, data):
    """FALSIFIED, NOT_FALSIFIED or UNTESTED. Never raises."""
    field, operator = rule.get("field"), rule.get("operator")
    if rule.get("region", "tbd") == "tbd" or operator not in OPERATORS or "value" not in rule:
        return "UNTESTED"
    if field not in data:
        return "UNTESTED"
    try:
        return "NOT_FALSIFIED" if OPERATORS[operator](data[field], rule["value"]) else "FALSIFIED"
    except Exception:
        return "UNTESTED"

def facts(panel, plugin, marketplace, host_marketplace=None):
    """What the rules test, worked out from panel.json and its install."""
    data = {}
    if marketplace:
        data["source_marketplace_matches_install"] = panel.get("sourceMarketplace") == marketplace
    if plugin and isinstance(panel.get("requiredState"), list):
        keys = [k for k in panel["requiredState"] if isinstance(k, str)]
        data["state_keys_from_other_plugins"] = sum(
            1 for k in keys if not k.startswith(f"{plugin}.") and not is_host_readable(k)
        )
        # Only when both marketplaces are known: with one unknown the rule stays UNTESTED.
        if marketplace and host_marketplace:
            data["host_state_keys_from_other_marketplace"] = (
                sum(1 for k in keys if is_host_readable(k) and not k.startswith(f"{plugin}."))
                if marketplace != host_marketplace
                else 0
            )
    return data

def check(panel_path, plugin=None, marketplace=None, host_marketplace=None, extra=None):
    """`extra` is the panel id of a `panels/<id>.json` (panel contract 4, plan decision D-22): the same schema and rules
    apply, and the file is also held to its name (the id inside is the file name) and to contract 4 or more."""
    file = "panel.json" if extra is None else f"panels/{extra}.json"
    if extra is not None and not SAFE_ID.fullmatch(extra):
        # Refused before anything is read: the name came from a listing, and a name like this is never opened.
        return {"status": "fail", "reasons": [f"{file}: the file name must be a safe panel id (lowercase letters, digits and hyphens)"]}
    try:
        import yaml
    except ImportError:
        return {"status": "not-checked", "reasons": ["PyYAML is not installed"]}
    try:
        import jsonschema
    except ImportError:
        return {"status": "not-checked", "reasons": ["jsonschema is not installed"]}

    try:
        panel = json.loads(Path(panel_path).read_text())
    except (OSError, ValueError) as err:
        return {"status": "fail", "reasons": [f"{file} could not be read: {err}"]}

    reasons, info, failed = [], [], False
    schema = json.loads(SCHEMA.read_text())
    validator = jsonschema.validators.validator_for(schema)(schema)
    for err in sorted(validator.iter_errors(panel), key=lambda e: list(e.path)):
        where = ".".join(str(p) for p in err.path) or file
        reasons.append(f"{where}: {err.message}")
        failed = True
    if extra is not None and isinstance(panel, dict):
        if isinstance(panel.get("id"), str) and panel["id"] != extra:
            reasons.append(f"{file}: id must be {extra}, the same as its file name")
            failed = True
        version = panel.get("contractVersion")
        if isinstance(version, int) and not isinstance(version, bool) and version < EXTRA_CONTRACT:
            reasons.append(f"{file}: contractVersion must be {EXTRA_CONTRACT} or more: extra panels came with panel contract {EXTRA_CONTRACT}")
            failed = True

    data = facts(panel, plugin, marketplace, host_marketplace)
    for rule_file in sorted(RULES_DIR.glob("*.yaml")):
        for rule in (yaml.safe_load(rule_file.read_text()) or {}).get("rules", []):
            if evaluate_rule(rule, data) == "FALSIFIED":
                line = f"{rule.get('id')}: {rule.get('claim')}"
                if rule.get("severity") == "info":
                    info.append(line)  # said, never a warning or a fail
                    continue
                reasons.append(line)
                failed = failed or rule.get("severity", "fail") == "fail"
    out = {"status": "fail" if failed else "pass", "reasons": reasons}
    if info:
        out["info"] = info
    return out

if __name__ == "__main__":
    parser = argparse.ArgumentParser(description="Full check of one panel.json.")
    parser.add_argument("--panel", required=True)
    parser.add_argument("--plugin")
    parser.add_argument("--marketplace")
    parser.add_argument("--host-marketplace")
    parser.add_argument("--extra", help="the panel id of a panels/<id>.json: also held to its file name and to panel contract 4")
    args = parser.parse_args()
    out = check(args.panel, plugin=args.plugin, marketplace=args.marketplace, host_marketplace=args.host_marketplace, extra=args.extra)
    print(json.dumps(out))
    sys.exit(1 if out["status"] == "fail" else 0)
