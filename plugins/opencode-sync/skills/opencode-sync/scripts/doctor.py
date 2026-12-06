#!/usr/bin/env python3
"""doctor.py - one read-only health report for an opencode-sync setup.

Part of the opencode-sync skill. It joins four checks that otherwise run as separate
commands, and it carries none of their logic: it calls opencode_version.py,
validate_dual.py and check_drift.py and prints what they say under four headings.

  == Version ==    which OpenCode major version applies and where that came from
  == Config ==     the format of opencode.json: v1, v2, mixed, empty or unreadable
  == Validator ==  validate_dual's findings for opencode.json and for every generated
                   agent and command the manifest tracks
  == Drift ==      check_drift's result for the manifest

It writes nothing. A problem is a validator FAIL, a drifted or duplicated generated
file, or a mixed-format opencode.json (a mixed file loses fields silently). Warnings
and notes are printed but do not fail the run, so a V1 config under OpenCode 2, which
still works, stays healthy.

Version resolution is the validator's: --opencode-version, then
.opencode-sync/config.json, then the manifest, then `opencode --version`, then 1.
Pass --no-binary to skip the probe (for CI or a machine without opencode).

Usage:
  python3 doctor.py [--config opencode.json] [--manifest .opencode-sync/manifest.json]
                    [--opencode-version 1|2] [--no-binary]

Exit codes: 0 healthy | 1 one or more problems | 2 bad version or unreadable manifest
"""

import argparse
import contextlib
import io
import json
import sys
from pathlib import Path

sys.path.insert(0, str(Path(__file__).resolve().parent))
import check_drift  # noqa: E402
import opencode_version  # noqa: E402
import validate_dual  # noqa: E402

GENERATED_KINDS = ("oc-agent", "oc-command")


def heading(title):
    print(f"\n== {title} ==")


def indented(text):
    return "".join(f"  {line}\n" if line.strip() else "\n" for line in text.splitlines())


def config_format_of(path):
    """(format, error). The format is v1, v2, mixed or empty, or 'unreadable' with the reason."""
    try:
        cfg = json.loads(Path(path).read_text(encoding="utf-8"))
    except (OSError, json.JSONDecodeError) as exc:
        return "unreadable", str(exc)
    if not isinstance(cfg, dict):
        return "unreadable", "the top level is not a JSON object"
    return validate_dual.config_format(cfg), None


def tracked_generated_files(manifest):
    """Generated agents and commands the manifest tracks that still exist, as (Path, kind)."""
    found = []
    for raw in sorted((manifest or {}).get("generated", {})):
        path = Path(raw)
        kind = validate_dual.classify(path) if path.is_file() else None
        if kind in GENERATED_KINDS:
            found.append((path, kind))
    return found


def main():
    ap = argparse.ArgumentParser(description=__doc__, formatter_class=argparse.RawDescriptionHelpFormatter)
    ap.add_argument("--config", help="opencode.json to check (default: ./opencode.json)")
    ap.add_argument("--manifest", default=".opencode-sync/manifest.json",
                    help="drift manifest (default: .opencode-sync/manifest.json)")
    ap.add_argument("--opencode-version", default=None,
                    help="OpenCode major version to check against: 1 or 2 (default: .opencode-sync/config.json, "
                         "then the manifest, then `opencode --version`, then 1)")
    ap.add_argument("--no-binary", action="store_true",
                    help="never run `opencode --version` to find the version")
    args = ap.parse_args()

    config_path = Path(args.config) if args.config else Path("opencode.json")
    manifest_path = Path(args.manifest)
    settings_path = manifest_path.parent / "config.json"

    try:
        chosen = opencode_version.resolve_version(
            flag=args.opencode_version, manifest_path=args.manifest,
            config_path=settings_path, use_binary=not args.no_binary,
        )
    except ValueError as exc:
        print(f"ERROR: {exc}", file=sys.stderr)
        return 2
    major = chosen.major
    problems = 0

    heading("Version")
    print(chosen.describe())
    for warning in chosen.warnings:
        print(f"WARN: {warning}")

    heading("Config")
    config_exists = config_path.is_file()
    if not config_exists:
        print(f"config: {config_path} not found (skipped)")
    else:
        fmt, reason = config_format_of(config_path)
        print(f"config: {config_path}")
        print(f"config format: {fmt}" + (f" ({reason})" if reason else ""))
        if fmt == "mixed":
            problems += 1
            print("PROBLEM: the file has both V1 and V2 fields, so one set is silently lost. "
                  "Fix it by hand so it is one format (see references/opencode-v2.md)")

    manifest = check_drift.load_manifest(manifest_path)

    heading("Validator")
    files = [(config_path, "config")] if config_exists else []
    files += tracked_generated_files(manifest)
    counts = {"FAIL": 0, "WARN": 0, "INFO": 0}
    for path, kind in files:
        findings = validate_dual.validate_file(path, kind, "opencode", major)
        if not findings:
            print(f"OK   {path}")
        for finding in sorted(findings, key=lambda x: {"FAIL": 0, "WARN": 1, "INFO": 2}[x.sev]):
            print(finding.as_row(str(path)))
            counts[finding.sev] += 1
    problems += counts["FAIL"]
    print(f"{len(files)} file(s): {counts['FAIL']} FAIL, {counts['WARN']} WARN, {counts['INFO']} INFO "
          f"(target: OpenCode {major})")

    heading("Drift")
    try:
        intended = check_drift.intended_version(args.opencode_version, settings_path)
    except ValueError as exc:
        print(f"ERROR: {exc}", file=sys.stderr)
        return 2
    captured = io.StringIO()
    with contextlib.redirect_stdout(captured):
        drift_status = check_drift.cmd_check(manifest, str(manifest_path), intended)
    report = captured.getvalue()
    print(indented(report), end="")
    if drift_status:
        # check_drift prints one "DRIFT <class> <file>" row per problem file and a "DRIFT: ..." summary.
        rows = [ln for ln in report.splitlines() if ln.startswith("DRIFT ")]
        problems += max(len(rows), 1)

    print()
    if problems:
        print(f"{problems} problem(s) found. Fix the lines marked FAIL, PROBLEM or DRIFT above.")
        return 1
    print("healthy: no problems found.")
    return 0


if __name__ == "__main__":
    sys.exit(main())
