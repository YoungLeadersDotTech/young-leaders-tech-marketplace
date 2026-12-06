#!/usr/bin/env python3
"""opencode_version.py - decide which OpenCode major version a run targets.

Shared by sync_agents.py, sync_commands.py, ingest_source.py, validate_dual.py
and check_drift.py so no script carries its own copy of this logic.

Resolution order (first one that gives an answer wins):
  1. an explicit flag (--opencode-version 1|2)
  2. a repo-level setting in .opencode-sync/config.json (key "opencode_version")
  3. the version recorded in the manifest (key "opencode_version")
  4. the local binary (`opencode --version`) - skipped by the generators, see below
  5. v1

The setting outranks the manifest on purpose. The setting is something a person
wrote; the manifest only records what was last generated, and every generator run
writes it. With the manifest first, editing the setting would do nothing once a
repo had generated v1 files. (This reverses the first draft's order; decided at
the Phase 2 gate.) check_drift.py agrees: it compares the setting with the manifest
to report VERSION_CHANGED.

The generators (sync_agents.py, sync_commands.py, ingest_source.py) call
resolve_version(use_binary=False): they only write v2 when it is chosen on
purpose (steps 1 to 3), so installing OpenCode 2 never changes their output on
its own. The validator uses the full order. The drift check never probes the
binary either, and takes its intent only from steps 1 and 2.

A missing or unreadable binary is not an error: the run falls back to v1 and
carries one warning. A value that is not 1 or 2, or a file that is not valid
JSON, is an error, because guessing would write the wrong format.

Note on the binary probe: it runs `opencode --version` and nothing else. It was
only seen running on OpenCode 2 inside an isolated HOME (see
references/opencode-v2.md), so pass --opencode-version explicitly, or record the
version in the manifest or config, if you do not want a probe at all.
"""

import json
import re
import subprocess
from pathlib import Path

SUPPORTED = (1, 2)
MESSAGE_SUPPORTED = "OpenCode version must be 1 or 2"

_MAJOR_RE = re.compile(r"^v?(\d+)(?:\.\d+){0,2}$")
_VERSION_IN_OUTPUT_RE = re.compile(r"(\d+\.\d+\.\d+)")


def parse_major(value):
    """Return 1 or 2 from "1", "2", 2, "1.19.6", "v2.4.4". Raise ValueError otherwise."""
    if isinstance(value, bool) or value is None:
        raise ValueError(f"{MESSAGE_SUPPORTED}, got {value!r}")
    if isinstance(value, int):
        major = value
    else:
        match = _MAJOR_RE.match(str(value).strip())
        if not match:
            raise ValueError(f"{MESSAGE_SUPPORTED}, got {value!r}")
        major = int(match.group(1))
    if major not in SUPPORTED:
        raise ValueError(f"{MESSAGE_SUPPORTED}, got {value!r}")
    return major


def _default_runner(cmd):
    done = subprocess.run(cmd, capture_output=True, text=True, timeout=10, check=False)
    return done.stdout


def probe_binary(binary="opencode", runner=None):
    """Return the version string the binary prints, or None if it cannot be read."""
    run = runner or _default_runner
    try:
        output = run([binary, "--version"])
    except (OSError, subprocess.SubprocessError):
        return None
    match = _VERSION_IN_OUTPUT_RE.search(output or "")
    return match.group(1) if match else None


def _read_setting(path):
    """Return the "opencode_version" value from a JSON file, or None if absent."""
    if not path:
        return None
    p = Path(path)
    if not p.exists():
        return None
    try:
        data = json.loads(p.read_text(encoding="utf-8"))
    except (json.JSONDecodeError, OSError) as exc:
        raise ValueError(f"cannot read OpenCode version from {p}: {exc}") from exc
    if not isinstance(data, dict) or "opencode_version" not in data:
        return None
    try:
        return parse_major(data["opencode_version"])
    except ValueError as exc:
        raise ValueError(f"{exc} (in {p})") from exc


class VersionResult:
    """The chosen major version, where it came from, and any warnings."""

    def __init__(self, major, source, warnings=None):
        self.major = major
        self.source = source
        self.warnings = list(warnings or [])

    def describe(self):
        return f"OpenCode target: v{self.major} (from {self.source})"

    def __repr__(self):
        return f"VersionResult(major={self.major}, source={self.source!r}, warnings={self.warnings!r})"


def resolve_version(flag=None, manifest_path=None, config_path=None, runner=None, binary="opencode", use_binary=True):
    """Apply the resolution order above and return a VersionResult.

    use_binary=False skips step 4. The generators pass it so that v1 stays the
    output unless v2 is chosen on purpose (flag, manifest or config): a machine
    that merely has v2 installed must not change what gets written.
    """
    if flag is not None:
        return VersionResult(parse_major(flag), "flag")

    from_config = _read_setting(config_path)
    if from_config is not None:
        return VersionResult(from_config, "repo-setting")

    from_manifest = _read_setting(manifest_path)
    if from_manifest is not None:
        return VersionResult(from_manifest, "manifest")

    if not use_binary:
        return VersionResult(1, "default")

    probed = probe_binary(binary=binary, runner=runner)
    if probed is not None:
        try:
            return VersionResult(parse_major(probed), "binary")
        except ValueError:
            return VersionResult(
                1,
                "default",
                [f"{binary} reports version {probed}, which this plugin does not support - assuming v1"],
            )

    return VersionResult(
        1,
        "default",
        [f"could not read a version from `{binary} --version` - assuming v1 (pass --opencode-version to be explicit)"],
    )
