#!/usr/bin/env python3
"""check_drift.py - detect drift between canonical sources and generated OpenCode files.

Part of the opencode-sync skill. Reads the manifest written by sync_agents.py
(default .opencode-sync/manifest.json), which records, per generated file, the
sha256 of both its canonical source and the generated output at sync time.

Modes:
  --check    Compare current on-disk hashes against the manifest and report drift.
             Exit 0 if everything is in sync, 1 if any drift is found (CI gate).
  --update   Re-baseline: recompute and store current hashes for every tracked
             file. Use after an intentional manual change you want to bless, or
             to bootstrap a manifest from already-generated files.

Drift classes (per file):
  OK                 source and generated both match the manifest
  CANONICAL_CHANGED  the source .md changed since the last sync - regenerate
  GENERATED_EDITED   the generated file was hand-edited - canonical wins;
                     regenerate, or back-port the edit into the source first (E8)
  MISSING            the generated file is gone - regenerate
  SOURCE_MISSING     the canonical source is gone - stale manifest entry
  VERSION_CHANGED    the manifest was written for one OpenCode version and the
                     target is now the other - regenerate every file. Outranks
                     CANONICAL_CHANGED and GENERATED_EDITED (regenerating fixes
                     them all); the hint says if the file was also hand-edited
  DUPLICATE_ID       the same file name sits in both agent/ and agents/ (or
                     command/ and commands/). OpenCode scans both and loads both,
                     so remove the stale copy. Reported once per pair

OpenCode version: the manifest records the version its files were generated for
(`opencode_version`; a manifest from before versions were recorded is assumed v1).
The version you now intend comes only from an explicit statement: --opencode-version,
then "opencode_version" in .opencode-sync/config.json. With neither, the recorded
version stands. The binary is never probed: having OpenCode 2 installed is not a
decision to move a repo to it. --update never changes the recorded version.

First-run behaviour (E7): if the manifest does not exist, --check prints a
first-run note and exits 0 (nothing has been synced yet, so nothing can drift).

Usage:
  python3 check_drift.py --check  [--manifest .opencode-sync/manifest.json] [--opencode-version 1|2]
  python3 check_drift.py --update [--manifest .opencode-sync/manifest.json]

Exit codes: 0 in sync (or first run) | 1 drift found | 2 bad manifest / bad args
"""

import argparse
import hashlib
import json
import sys
from pathlib import Path

sys.path.insert(0, str(Path(__file__).resolve().parent))
import opencode_version  # noqa: E402

# Sibling folders OpenCode scans for the same kind of file. The older name is V1's,
# the plural one is V2's, and a file in both is loaded twice.
FOLDER_PAIRS = (("agent", "agents"), ("command", "commands"))


def sha256_file(path):
    return hashlib.sha256(Path(path).read_bytes()).hexdigest()


def load_manifest(path):
    p = Path(path)
    if not p.exists():
        return None
    try:
        return json.loads(p.read_text())
    except json.JSONDecodeError:
        print(f"ERROR: manifest {p} is not valid JSON", file=sys.stderr)
        sys.exit(2)


def classify(generated_path, entry, version_changed=False):
    """Return a drift class string for one manifest entry.

    version_changed says the manifest's recorded OpenCode version is not the one
    now intended. It outranks the hash classes (regenerating fixes all of them) but
    not MISSING or SOURCE_MISSING, which regenerating cannot fix.
    """
    gen = Path(generated_path)
    src = Path(entry.get("source", ""))
    if not gen.exists():
        return "MISSING"
    if not src.exists():
        return "SOURCE_MISSING"
    if version_changed:
        return "VERSION_CHANGED"
    if sha256_file(gen) != entry.get("generated_sha256"):
        return "GENERATED_EDITED"
    if sha256_file(src) != entry.get("source_sha256"):
        return "CANONICAL_CHANGED"
    return "OK"


HINTS = {
    "CANONICAL_CHANGED": "source edited - re-run sync_agents.py for this file",
    "GENERATED_EDITED": "hand-edited output - canonical wins; regenerate or back-port first (E8)",
    "MISSING": "generated file deleted - regenerate",
    "SOURCE_MISSING": "canonical source gone - stale entry; remove from manifest or restore source",
}


def recorded_version(manifest, manifest_path):
    """The OpenCode major version the manifest was written for, or None if it records none."""
    if "opencode_version" not in manifest:
        return None
    try:
        return opencode_version.parse_major(manifest["opencode_version"])
    except ValueError as exc:
        print(f"ERROR: {exc} (in {manifest_path})", file=sys.stderr)
        sys.exit(2)


def intended_version(flag, config_path):
    """(major, source) when a version was stated outright (flag or repo setting), else None.

    The manifest is deliberately not consulted - it is what the intent is compared
    against - and neither is the binary.
    """
    stated = opencode_version.resolve_version(
        flag=flag, manifest_path=None, config_path=config_path, use_binary=False
    )
    if stated.source in ("flag", "repo-setting"):
        return stated.major, stated.source
    return None


def duplicate_pairs(paths):
    """Pairs (path, other) where the same file name is in both folders of a FOLDER_PAIRS entry.

    Each pair is reported once, even when both files are tracked.
    """
    seen, found = set(), []
    for raw in sorted(paths):
        p = Path(raw)
        for older, newer in FOLDER_PAIRS:
            if p.parent.name not in (older, newer):
                continue
            other_name = newer if p.parent.name == older else older
            other = p.parent.parent / other_name / p.name
            if not other.exists():
                continue
            key = tuple(sorted((p.as_posix(), other.as_posix())))
            if key in seen:
                continue
            seen.add(key)
            found.append((p.as_posix(), other.as_posix()))
    return found


def cmd_check(manifest, manifest_path, intended=None):
    if manifest is None:
        print(f"first run: no manifest at {manifest_path} - nothing synced yet, no drift possible (E7)")
        return 0
    recorded = recorded_version(manifest, manifest_path)
    was = recorded if recorded is not None else 1
    version_changed = intended is not None and intended[0] != was
    if version_changed:
        assumed = "" if recorded is not None else " (assumed: it records no version)"
        print(f"OpenCode target: v{intended[0]} (from {intended[1]}); manifest was written for v{was}{assumed}")
    elif recorded is not None:
        print(f"OpenCode version: v{recorded} (recorded in manifest)")
    else:
        print("OpenCode version: v1 (manifest records no version, assumed v1)")

    generated = manifest.get("generated", {})
    if not generated:
        print("manifest has no tracked files - nothing to check")
        return 0
    drift = []
    for gen_path, entry in sorted(generated.items()):
        cls = classify(gen_path, entry, version_changed)
        flag = "OK  " if cls == "OK" else "DRIFT"
        print(f"{flag} {cls:18} {gen_path}")
        if cls != "OK":
            if cls == "VERSION_CHANGED":
                hint = (f"generated for OpenCode {was}, target is {intended[0]} - regenerate with "
                        f"--opencode-version {intended[0]}")
                if sha256_file(gen_path) != entry.get("generated_sha256"):
                    hint += ("; also hand-edited - back-port the edit into the source first, "
                             "regenerating overwrites it (E8)")
                print(f"      -> {hint}")
            else:
                print(f"      -> {HINTS.get(cls, '')}")
            drift.append((gen_path, cls))

    duplicates = duplicate_pairs(generated.keys())
    for path, other in duplicates:
        print(f"DRIFT {'DUPLICATE_ID':18} {path}")
        print(f"      -> also at {other} - OpenCode scans both folders and loads both; "
              "remove the stale copy")
    print()
    if drift:
        print(f"DRIFT: {len(drift)} of {len(generated)} tracked file(s) out of sync")
    if duplicates:
        print(f"DRIFT: {len(duplicates)} duplicate id(s) across agent/agents or command/commands")
    if drift or duplicates:
        return 1
    print(f"in sync: {len(generated)} tracked file(s)")
    return 0


def cmd_update(manifest, manifest_path):
    if manifest is None:
        print(f"ERROR: no manifest at {manifest_path} - run sync_agents.py first to create one", file=sys.stderr)
        return 2
    generated = manifest.get("generated", {})
    rebased, dropped = 0, 0
    for gen_path, entry in sorted(generated.items()):
        gen, src = Path(gen_path), Path(entry.get("source", ""))
        if not gen.exists() or not src.exists():
            print(f"drop {gen_path} (missing file) - leaving entry, fix manually")
            dropped += 1
            continue
        entry["source_sha256"] = sha256_file(src)
        entry["generated_sha256"] = sha256_file(gen)
        rebased += 1
        print(f"rebaselined {gen_path}")
    Path(manifest_path).write_text(json.dumps(manifest, indent=2) + "\n", encoding="utf-8")
    print(f"\nmanifest updated: {rebased} rebaselined, {dropped} need attention")
    return 0


def main():
    ap = argparse.ArgumentParser(description=__doc__, formatter_class=argparse.RawDescriptionHelpFormatter)
    g = ap.add_mutually_exclusive_group(required=True)
    g.add_argument("--check", action="store_true", help="report drift, exit 1 if any found")
    g.add_argument("--update", action="store_true", help="re-baseline current hashes into the manifest")
    ap.add_argument("--manifest", default=".opencode-sync/manifest.json")
    ap.add_argument("--opencode-version", default=None,
                    help="the OpenCode major version you intend (1 or 2); --check reports a version "
                         "mismatch against the manifest. Default: the repo setting in "
                         ".opencode-sync/config.json, else the version the manifest recorded")
    args = ap.parse_args()

    if args.update and args.opencode_version is not None:
        print("ERROR: --opencode-version applies to --check. --update only re-baselines hashes and never "
              "changes the recorded version; regenerate with sync_agents.py, sync_commands.py or "
              "ingest_source.py to change it.", file=sys.stderr)
        return 2

    manifest = load_manifest(args.manifest)
    if args.check:
        try:
            intended = intended_version(args.opencode_version, Path(args.manifest).parent / "config.json")
        except ValueError as exc:
            print(f"ERROR: {exc}", file=sys.stderr)
            return 2
        return cmd_check(manifest, args.manifest, intended)
    return cmd_update(manifest, args.manifest)


if __name__ == "__main__":
    sys.exit(main())
