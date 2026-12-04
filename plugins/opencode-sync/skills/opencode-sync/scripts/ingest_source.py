#!/usr/bin/env python3
"""ingest_source.py - onboard a marketplace, plugin, or repo into OpenCode.

Part of the opencode-sync skill. Given one source (a local path or a git URL),
this resolves it to a local checkout, detects whether it is a Claude Code
marketplace, a single plugin, or a plain repo, discovers every assessable tool
(skills, agents, commands, MCP servers), and emits the OpenCode config that makes
them work: skills.paths for discovery, a permission.skill deny-list for the
reference-only skills, MCP blocks, and a resolution note for AGENTS.md. Agent
generation is delegated to sync_agents.py.

The script is non-interactive on purpose so it runs identically on Claude Code and
OpenCode. The SKILL.md Mode E flow drives the questions (config target, clone
location) and re-invokes with the chosen flags.

Config routing:
  --config-target global|project|both   default target for unlisted plugins
  --global-plugins NAME...               route these plugins to the global config
  --project-plugins NAME...              route these plugins to the project config
  --no-deny                              enable all skills (skip the deny-list)
  --respect-claude-settings              mirror ~/.claude enablement: expose only enabled
                                         plugins, deny disabled ones, emit user-scope MCP (global)
  --wire-memory                          add an `instructions` array so OpenCode auto-loads memory
  --opencode-json PATH                   explicit single config file

OpenCode version (--opencode-version 1|2):
  v1 (the default) writes the V1 config: skills.paths, permission.skill, flat mcp.
  v2 writes the V2 config instead: a flat `skills` array, an ordered `permissions`
  array (the deny after the allow-all) and mcp.servers with `disabled`. One run
  writes one format, and a config file never ends up with both: a write that would
  mix V1 and V2 fields is refused before anything is written. To move an existing
  V1 file to V2, pass --convert-config with --opencode-version 2: the original is first
  copied beside it as <name>.v1-backup-<UTC time>, and `--revert-config --opencode-json
  PATH --apply` puts the newest copy back (generated agents and commands are not
  reverted; re-run with --opencode-version 1 for those). The version is
  passed on to sync_agents.py and sync_commands.py, so agents and commands match.
  v2 is only used when chosen (flag, manifest, or .opencode-sync/config.json);
  having v2 installed does not switch it on.

Exit: 0 ok | 2 bad args / nothing found / refused to mix formats | 3 url not found locally (caller should ask)
"""

import argparse
import copy
import json
import os
import re
import shutil
import subprocess
import sys
from datetime import datetime, timezone
from pathlib import Path

# Reuse the validated discovery + classification from validate_dual.py.
sys.path.insert(0, str(Path(__file__).resolve().parent))
import opencode_version  # noqa: E402

try:
    from validate_dual import discover, split_frontmatter, fm_get
except Exception as e:  # pragma: no cover - import guard
    print(f"ERROR: cannot import validate_dual helpers: {e}", file=sys.stderr)
    sys.exit(2)

URL_RE = re.compile(r"^(https?://|git@|ssh://|git://)")


def repo_name_from_url(url):
    name = url.rstrip("/").split("/")[-1]
    return name[:-4] if name.endswith(".git") else name


def git(args, cwd):
    try:
        out = subprocess.run(["git", *args], cwd=cwd, capture_output=True, text=True, timeout=60)
        return out.returncode, out.stdout.strip(), out.stderr.strip()
    except Exception as e:
        return 1, "", str(e)


def find_local_clone(name, search_roots):
    for root in search_roots:
        cand = Path(root).expanduser() / name
        if (cand / ".git").exists():
            return cand
    return None


def currency_report(repo, do_fetch):
    """Report dirty / ahead / behind so the caller can confirm the clone is current."""
    notes = []
    rc, dirty, _ = git(["status", "--porcelain"], repo)
    if dirty:
        notes.append(f"{len(dirty.splitlines())} uncommitted change(s)")
    if do_fetch:
        git(["fetch", "--quiet"], repo)
    rc, ahead, _ = git(["rev-list", "--count", "@{u}..HEAD"], repo)
    rc2, behind, _ = git(["rev-list", "--count", "HEAD..@{u}"], repo)
    if rc == 0 and ahead.isdigit() and int(ahead) > 0:
        notes.append(f"{ahead} commit(s) ahead of upstream")
    if rc2 == 0 and behind.isdigit() and int(behind) > 0:
        notes.append(f"{behind} commit(s) behind upstream (run git pull)" if not do_fetch
                     else f"{behind} behind after fetch (run git pull)")
    return notes or ["clean and current" if do_fetch else "clean (no fetch; pass --fetch to compare upstream)"]


def resolve_source(args):
    """Return (local_path, note) or exits with a status the caller can act on."""
    if args.local_path:
        p = Path(args.local_path).expanduser()
        if not p.is_dir():
            print(f"ERROR: --local-path {p} is not a directory", file=sys.stderr)
            sys.exit(2)
        return p, "using provided local path"

    src = args.source
    if not URL_RE.match(src):
        p = Path(src).expanduser()
        if p.is_dir():
            return p, "using local directory"
        print(f"ERROR: {src} is neither a URL nor an existing directory", file=sys.stderr)
        sys.exit(2)

    name = repo_name_from_url(src)
    if args.clone_into:
        dest = Path(args.clone_into).expanduser() / name
        if dest.exists():
            return dest, f"clone target {dest} already exists - reusing"
        dest.parent.mkdir(parents=True, exist_ok=True)
        print(f"cloning {src} -> {dest} (shallow)")
        rc, _, err = git(["clone", "--depth", "1", src, str(dest)], dest.parent)
        if rc != 0:
            print(f"ERROR: clone failed: {err}", file=sys.stderr)
            sys.exit(2)
        return dest, "freshly cloned"

    found = find_local_clone(name, args.search_roots)
    if found:
        notes = currency_report(found, args.fetch)
        return found, "found local clone: " + "; ".join(notes)

    print(f"URL_NOT_FOUND_LOCALLY name={name}", file=sys.stderr)
    print(f"No local clone of '{name}' under {', '.join(args.search_roots)}.", file=sys.stderr)
    print("Re-run with --local-path <dir> if you have it elsewhere, "
          "or --clone-into <dir> to clone it.", file=sys.stderr)
    sys.exit(3)


def detect_type(root):
    if (root / ".claude-plugin" / "marketplace.json").exists():
        return "marketplace"
    if (root / ".claude-plugin" / "plugin.json").exists():
        return "plugin"
    return "repo"


def marketplace_plugin_dirs(root):
    """Return plugin dirs listed in marketplace.json (local sources only)."""
    mp = json.loads((root / ".claude-plugin" / "marketplace.json").read_text())
    dirs = []
    for p in mp.get("plugins", []):
        src = p.get("source", "")
        if isinstance(src, str) and src.startswith("./"):
            d = root / src[2:]
            if d.is_dir():
                dirs.append(d)
    return dirs


def classify_skill(skill_path):
    """invocable vs hide, using disable-model-invocation + user-invocable."""
    fm, _body, _ = split_frontmatter(Path(skill_path).read_text(encoding="utf-8", errors="replace"))
    if fm is None:
        return "invocable"  # malformed; expose so it is visible and gets validated
    dmi = bool(re.search(r"^disable-model-invocation:\s*true", fm, re.MULTILINE))
    uinv = fm_get(fm, "user-invocable")
    user_off = (uinv is not None and str(uinv).lower() == "false")
    return "hide" if (dmi and user_off) else "invocable"


def find_mcp_servers(root, scan_dirs=None):
    """Collect mcpServers from any .mcp.json in the source or selected subdirs."""
    servers = {}
    files = []
    if scan_dirs:
        for d in scan_dirs:
            files.extend(list(Path(d).rglob(".mcp.json")))
            files.extend(list(Path(d).glob(".mcp.json")))
    else:
        files = list(root.rglob(".mcp.json")) + list(root.glob(".mcp.json"))
    for f in files:
        try:
            data = json.loads(f.read_text())
            if isinstance(data.get("mcpServers"), dict):
                servers.update(data["mcpServers"])
            elif isinstance(data, dict):
                # Official Claude plugin cache entries often use the simpler
                # {"name": {command/url...}} shape directly in .mcp.json.
                servers.update({k: v for k, v in data.items() if isinstance(v, dict)})
        except Exception:
            continue
    return servers


def catalogue_style_assets(scan_dirs):
    """Enumerate assets using the same location rules as catalogue-tools."""
    assets = {"skills": [], "agents": [], "commands": [], "hooks": []}
    for base in scan_dirs:
        base = Path(base)
        for subdir, bucket in (("agents", "agents"), ("commands", "commands")):
            d = base / subdir
            if d.is_dir():
                for f in sorted(d.glob("*.md")):
                    if not f.name.startswith(".") and not f.name.endswith(".zip"):
                        assets[bucket].append(str(f.resolve()))

        skills_dir = base / "skills"
        if skills_dir.is_dir():
            for sd in sorted(skills_dir.iterdir()):
                if not sd.is_dir() or sd.name.startswith("."):
                    continue
                sf = sd / "SKILL.md"
                if sf.exists():
                    assets["skills"].append(str(sf.resolve()))

        hooks_dir = base / "hooks"
        if hooks_dir.is_dir():
            for f in sorted(hooks_dir.iterdir()):
                if f.is_file() and not f.name.startswith(".") and not f.name.endswith(".zip"):
                    assets["hooks"].append(str(f.resolve()))

    for key in assets:
        assets[key] = sorted(set(assets[key]))
    return assets


def verification_scan_dirs(root, kind, allowed_units):
    if kind != "marketplace":
        return [root]
    dirs = []
    for _name, sk in allowed_units:
        dirs.append((sk.parent if sk.name == "skills" else sk).resolve())
    return sorted(set(dirs))


def claude_mcp_sources(root):
    user = _load_json(Path.home() / ".claude" / "settings.json")
    proj = _load_json(root / ".claude" / "settings.json")
    local = _load_json(root / ".claude" / "settings.local.json")
    return {
        "user": user.get("mcpServers") or {},
        "project": proj.get("mcpServers") or {},
        "local": local.get("mcpServers") or {},
    }


def merge_claude_mcp_sources(root):
    sources = claude_mcp_sources(root)
    repo_mcp = {}
    repo_mcp.update(sources["project"])
    repo_mcp.update(sources["local"])
    return sources["user"], repo_mcp, sources


def verify_capture(root, kind, allowed_units, disc):
    scan_dirs = verification_scan_dirs(root, kind, allowed_units)
    expected = catalogue_style_assets(scan_dirs)
    actual = {
        "skills": sorted({str(Path(p).resolve()) for p in disc["skills"]}),
        "agents": sorted({str(Path(p).resolve()) for p in disc["agents"]}),
        "commands": sorted({str(Path(p).resolve()) for p in disc["commands"]}),
    }
    missing = {
        key: sorted(set(expected[key]) - set(actual[key]))
        for key in ("skills", "agents", "commands")
    }
    return {
        "scan_dirs": [str(p) for p in scan_dirs],
        "expected": expected,
        "missing": missing,
        "claude_mcp": claude_mcp_sources(root),
        "plugin_file_mcp": sorted(disc["mcp"].keys()),
    }


def print_verification(verification):
    expected = verification["expected"]
    missing = verification["missing"]
    print(
        "verification: expected "
        f"{len(expected['skills'])} skills, {len(expected['agents'])} agents, "
        f"{len(expected['commands'])} commands, {len(expected['hooks'])} hooks"
    )
    for key in ("skills", "agents", "commands"):
        if missing[key]:
            print(
                f"verification: missing {key} after discovery ({len(missing[key])}) - "
                + ", ".join(Path(p).name for p in missing[key][:5])
                + (" ..." if len(missing[key]) > 5 else "")
            )
    if expected["hooks"]:
        print(
            f"verification: hooks present but not managed by ingest ({len(expected['hooks'])}) - "
            + ", ".join(Path(p).name for p in expected["hooks"][:5])
            + (" ..." if len(expected["hooks"]) > 5 else "")
        )

    mcp = verification["claude_mcp"]
    print(
        "verification: Claude MCP sources - "
        f"plugin-file={len(verification['plugin_file_mcp'])}, "
        f"user={len(mcp['user'])}, project={len(mcp['project'])}, local={len(mcp['local'])}"
    )
    if mcp["project"] or mcp["local"]:
        names = sorted(set(mcp["project"].keys()) | set(mcp["local"].keys()))
        print(
            "verification: project/local Claude mcpServers need explicit routing if you want them "
            "materialised in OpenCode - "
            + ", ".join(names)
        )


def discover_source(root, kind):
    skills, agents, commands = [], [], []
    if kind == "marketplace":
        scan_dirs = marketplace_plugin_dirs(root) or [root]
    else:
        scan_dirs = [root]
    for d in scan_dirs:
        for path, k in discover(str(d), "deep"):
            if k == "skill":
                skills.append(path)
            elif k == "agent":
                agents.append(path)
            elif k == "command":
                commands.append(path)
    skills = sorted(set(skills))
    hide = [s for s in skills if classify_skill(s) == "hide"]
    return {
        "skills": skills,
        "hide": hide,
        "agents": sorted(set(agents)),
        "commands": sorted(set(commands)),
        "mcp": find_mcp_servers(root),
    }


def filter_discovery_to_units(root, kind, disc, allowed_units):
    if kind != "marketplace":
        return disc
    allowed_dirs = []
    for _name, sk in allowed_units:
        base = sk.parent if sk.name == "skills" else sk
        allowed_dirs.append(base.resolve())

    def under_allowed(path):
        rp = Path(path).resolve()
        return any(base == rp or base in rp.parents for base in allowed_dirs)

    return {
        "skills": [p for p in disc["skills"] if under_allowed(p)],
        "hide": [p for p in disc["hide"] if under_allowed(p)],
        "agents": [p for p in disc["agents"] if under_allowed(p)],
        "commands": [p for p in disc["commands"] if under_allowed(p)],
        "mcp": find_mcp_servers(root, scan_dirs=allowed_dirs),
    }


def to_opencode_mcp(servers):
    out = {}
    for name, cfg in servers.items():
        if cfg.get("url"):
            out[name] = {"type": "remote", "url": cfg["url"], "enabled": True}
        else:
            cmd = [cfg["command"]] + cfg.get("args", []) if cfg.get("command") else cfg.get("command", [])
            out[name] = {"type": "local", "command": cmd, "enabled": True}
    return out


# ---------------------------------------------------------------------------
# OpenCode 2 config. Fragments are built V1-shaped and converted here, so v1
# output cannot change by accident. See references/opencode-v2.md.
# ---------------------------------------------------------------------------

_OAUTH_V1_TO_V2 = {
    "clientId": "client_id",
    "clientSecret": "client_secret",
    "callbackPort": "callback_port",
    "redirectUri": "redirect_uri",
}

# V1 permission keys that V2 renames or folds into another action.
_PERMISSION_ACTIONS = {
    "bash": "shell",
    "task": "subagent",
    "write": "edit",
    "patch": "edit",
    "apply_patch": "edit",
}

# How strict an effect is, so a conversion never widens access: deny beats ask beats allow.
_STRICTNESS = {"allow": 1, "ask": 2, "deny": 3}

# Top-level V1 keys config_to_v2 does not convert (it only touches skills,
# permission and mcp). They are kept as they are and reported.
_V1_KEYS_LEFT_ALONE = ("agent", "mode", "command", "plugin", "tools")

# Keys that mark mcp as V2 (anything else under mcp is a V1 server name).
_V2_MCP_KEYS = ("servers", "timeout")


def server_to_v2(server):
    """One V1 mcp server entry -> V2: `enabled` becomes the inverse `disabled`, a
    single `timeout` splits into `catalog` and `execution`, OAuth fields go snake case."""
    out = {}
    for key, value in server.items():
        if key == "enabled":
            continue
        if key == "timeout" and isinstance(value, int) and not isinstance(value, bool):
            out["timeout"] = {"catalog": value, "execution": value}
        elif key == "oauth" and isinstance(value, dict):
            out["oauth"] = {_OAUTH_V1_TO_V2.get(k, k): v for k, v in value.items()}
        else:
            out[key] = copy.deepcopy(value)
    if "enabled" in server:
        out["disabled"] = not server["enabled"]
    return out


def permission_to_rules(permission):
    """V1 `permission` map -> (ordered V2 rules, notes)."""
    rules, notes, seen = [], [], {}
    for tool, value in permission.items():
        action = _PERMISSION_ACTIONS.get(tool, tool)
        if isinstance(value, str):
            entries = [("*", value)]
        elif isinstance(value, dict):
            entries = list(value.items())
        else:
            notes.append(f"permission.{tool} has a value this converter does not understand - left out")
            continue
        for resource, effect in entries:
            previous = seen.get((action, resource))
            if previous and previous[1] != effect:
                notes.append(
                    f"{tool} and {previous[0]} both become the V2 {action} action with different "
                    f"effects - the stricter one is kept"
                )
                # Rules are last-match-wins, so a looser rule arriving later would widen access. Keep the
                # stricter of the two; a stricter later rule wins by coming last.
                if _STRICTNESS.get(effect, 0) < _STRICTNESS.get(previous[1], 0):
                    continue
            seen[(action, resource)] = (tool, effect)
            rules.append({"action": action, "resource": resource, "effect": effect})
    return rules, notes


def config_to_v2(cfg):
    """Convert the parts of a V1 config this plugin writes (skills, permission, mcp)
    to V2. Everything else is copied as it is. Returns (converted, notes). Input
    that is already V2 comes back unchanged."""
    out, notes = {}, []
    for key, value in cfg.items():
        if key == "skills" and isinstance(value, dict):
            out["skills"] = list(value.get("paths") or []) + list(value.get("urls") or [])
            for extra in value:
                if extra not in ("paths", "urls"):
                    notes.append(f"skills.{extra} has no V2 form - dropped")
        elif key == "permission" and isinstance(value, dict):
            rules, rule_notes = permission_to_rules(value)
            out["permissions"] = rules
            notes.extend(rule_notes)
        elif key == "permission":
            # A bare string such as "allow" has no safe V2 form here. Leaving it would mix the formats.
            notes.append(f"permission is {value!r}, which this converter cannot express as V2 rules - "
                         "dropped, set `permissions` by hand")
        elif key == "mcp" and isinstance(value, dict) and any(k not in _V2_MCP_KEYS for k in value):
            out["mcp"] = {
                "servers": {n: server_to_v2(s) for n, s in value.items() if isinstance(s, dict)}
            }
            for name, server in value.items():
                if not isinstance(server, dict):
                    notes.append(f"mcp.{name} is not a server object - dropped")
        else:
            out[key] = copy.deepcopy(value)
    left = [k for k in _V1_KEYS_LEFT_ALONE if k in cfg]
    if left:
        notes.append(
            "left as V1 (convert by hand, see references/opencode-v2.md): " + ", ".join(left)
        )
    return out, notes


def config_format(cfg):
    """Which format the fields this plugin writes are in: v1, v2, mixed or empty."""
    v1 = v2 = False
    skills = cfg.get("skills")
    if isinstance(skills, dict):
        v1 = True
    elif isinstance(skills, list):
        v2 = True
    if "permission" in cfg:
        v1 = True
    if "permissions" in cfg:
        v2 = True
    mcp = cfg.get("mcp")
    if isinstance(mcp, dict):
        if any(k not in _V2_MCP_KEYS for k in mcp):
            v1 = True
        if any(k in _V2_MCP_KEYS for k in mcp):
            v2 = True
    if v1 and v2:
        return "mixed"
    return "v1" if v1 else "v2" if v2 else "empty"


def check_write(existing, major, convert):
    """Decide whether this run may write into an existing config.

    Returns (action, message): action is ok, convert or refuse. A file must stay
    in one format, so a write that would mix V1 and V2 fields is refused.
    """
    fmt = config_format(existing)
    if fmt in ("empty", f"v{major}"):
        return "ok", ""
    if fmt == "mixed":
        return "refuse", ("is a mixed config: it has both V1 and V2 fields. Fix it by hand first so it is "
                          "one format (see references/opencode-v2.md)")
    if major == 2:
        if convert and "permission" in existing and not isinstance(existing["permission"], dict):
            return "refuse", (f"has `permission` set to {existing['permission']!r}, which cannot be converted "
                              "safely. Rewrite it as a map (for example {\"skill\": {\"*\": \"allow\"}}) or set "
                              "`permissions` by hand, then re-run")
        if convert:
            return "convert", "is a V1 config - converting its skills, permission and mcp to V2 first"
        return "refuse", ("is a V1 config, and writing V2 into it would mix the two formats. "
                          "Re-run with --convert-config to convert it, or with --opencode-version 1")
    return "refuse", ("is a V2 config, and writing V1 into it would mix the two formats. "
                      "Re-run with --opencode-version 2")


BACKUP_LABEL = "v1-backup"
PRE_REVERT_LABEL = "pre-revert"


def backup_path(config, now=None, label=BACKUP_LABEL):
    """A new file name beside `config` for a copy of it: <name>.<label>-<UTC time>. If that name is taken
    (two runs in one second) a -1, -2 ... suffix is added, so an earlier copy is never overwritten."""
    now = now or datetime.now(timezone.utc)
    base = f"{config.name}.{label}-{now.strftime('%Y%m%dT%H%M%SZ')}"
    candidate, n = config.with_name(base), 0
    while candidate.exists():
        n += 1
        candidate = config.with_name(f"{base}-{n}")
    return candidate


def newest_backup(config):
    """The most recent <name>.v1-backup-* file beside `config`, or None. Copies of other files are ignored."""
    pattern = re.compile(re.escape(f"{config.name}.{BACKUP_LABEL}-") + r"(\d{8}T\d{6}Z)(?:-(\d+))?$")
    found = []
    if config.parent.is_dir():
        for path in config.parent.iterdir():
            match = pattern.match(path.name)
            if match and path.is_file():
                found.append(((match.group(1), int(match.group(2) or 0)), path))
    return max(found)[1] if found else None


def revert_config(args):
    """--revert-config: put the newest backup made by --convert-config back. Previews unless --apply, and
    saves the file being replaced first. Generated agents and commands are not touched."""
    if not args.opencode_json:
        print("ERROR: --revert-config needs --opencode-json PATH, the config file to restore", file=sys.stderr)
        return 2
    target = Path(args.opencode_json).expanduser()
    backup = newest_backup(target)
    if backup is None:
        print(f"ERROR: no backup of {target.name} found beside it (looked for {target.name}.{BACKUP_LABEL}-*). "
              f"A backup is only made when --convert-config converts a V1 file.", file=sys.stderr)
        return 2
    if not args.apply:
        print(f"would restore {target} from {backup.name} (the current file is saved first as "
              f"{target.name}.{PRE_REVERT_LABEL}-<time>)")
        print("\n[dry-run] nothing written. Re-run with --apply to restore it.")
        return 0
    try:
        saved = None
        if target.exists():
            saved = backup_path(target, label=PRE_REVERT_LABEL)
            shutil.copy2(target, saved)
        shutil.copy2(backup, target)
    except OSError as exc:
        print(f"ERROR: could not restore {target} from {backup.name} ({exc})", file=sys.stderr)
        return 2
    print(f"restored {target} from {backup.name}")
    if saved:
        print(f"saved the replaced file as {saved.name}")
    print("note: generated agents and commands are not reverted. Re-run with --opencode-version 1 "
          "to regenerate them in the V1 layout.")
    return 0


def skill_name(skill_path):
    return Path(skill_path).parent.name


AGENTS_RESOLUTION_BLOCK = """
## OpenCode cross-runtime resolution (added by opencode-sync)

When you encounter these Claude Code tokens, resolve them yourself - OpenCode does
not expand them automatically:

- `${CLAUDE_PLUGIN_ROOT}` means `plugins/<that-plugin>/` from the repo root.
- A `plugin:skill` reference (for example in a `Skill(\"plugin:skill\")` call) resolves
  to `plugins/<plugin>/skills/<skill>/SKILL.md`. Load it with the Read tool on a
  need-to-know basis, or invoke the discovered skill by its bare name via the skill tool.
- Reference-only skills (denied in permission.skill) are not in the skill list; load
  them by reading their SKILL.md path directly when a body references them.
"""


def rules_file_state(root):
    """Return (Path of the rules file OpenCode reads, block_present) or (None, False)."""
    for name in ("AGENTS.md", "CLAUDE.md"):
        p = root / name
        if p.exists():
            present = "OpenCode cross-runtime resolution" in p.read_text(encoding="utf-8", errors="replace")
            return p, present
    return None, False


def ensure_resolution_block(root, apply):
    """Place the resolution block without shadowing an existing CLAUDE.md.

    AGENTS.md exists -> append to it. Only CLAUDE.md exists -> append to it (creating a
    new AGENTS.md would make OpenCode ignore CLAUDE.md). Neither -> create AGENTS.md.
    """
    target, present = rules_file_state(root)
    if target and present:
        return f"resolution block already in {target.name}"
    if target is None:
        target = root / "AGENTS.md"
        body = (f"# {root.name} - Instructions\n\n"
                f"Rules file, read by Claude Code and OpenCode.\n{AGENTS_RESOLUTION_BLOCK}")
        action = f"create {target.name} with the resolution block"
    else:
        body = target.read_text(encoding="utf-8").rstrip() + "\n" + AGENTS_RESOLUTION_BLOCK
        action = f"append the resolution block to {target.name}"
    if apply:
        target.write_text(body, encoding="utf-8")
    return ("" if apply else "would ") + action


def plugin_units(root, kind):
    """Return [(plugin_name, skills_dir)] for routing. Marketplace -> each plugin's
    skills dir; plugin/repo -> the source root as a single unit."""
    units = []
    if kind == "marketplace":
        for d in (marketplace_plugin_dirs(root) or [root]):
            sk = d / "skills"
            units.append((d.name, sk if sk.is_dir() else d))
    else:
        units.append((root.name, root))
    return units


def route(plugin_name, args):
    """Which config targets a plugin goes to: a subset of {global, project}."""
    if args.global_plugins and plugin_name in args.global_plugins:
        return {"global"}
    if args.project_plugins and plugin_name in args.project_plugins:
        return {"project"}
    if args.config_target == "both":
        return {"global", "project"}
    return {args.config_target}


def _merge_v2(existing, cfg):
    """Merge a V2-shaped fragment into a V2 (or empty) config dict."""
    existing.setdefault("$schema", "https://opencode.ai/config.json")
    if "skills" in cfg:
        current = existing.get("skills")
        current = current if isinstance(current, list) else []
        existing["skills"] = list(dict.fromkeys([*current, *cfg["skills"]]))
    if "instructions" in cfg:
        existing["instructions"] = list(dict.fromkeys([*(existing.get("instructions") or []), *cfg["instructions"]]))
    if "permissions" in cfg:
        ours = cfg["permissions"]
        ours_keys = {(r["action"], r["resource"]) for r in ours}
        kept = [r for r in (existing.get("permissions") or [])
                if (r.get("action"), r.get("resource")) not in ours_keys]
        allow_all = [r for r in ours if r["resource"] == "*"]
        specific = [r for r in ours if r["resource"] != "*"]
        # Last matching rule wins. Our allow-all goes before every existing skill
        # rule so it cannot override a deny someone else wrote; our denies go last.
        at = next((i for i, r in enumerate(kept) if r.get("action") == "skill"), len(kept))
        kept[at:at] = allow_all
        kept.extend(specific)
        existing["permissions"] = kept
    if "mcp" in cfg:
        mcp = existing.setdefault("mcp", {})
        servers = mcp.setdefault("servers", {})
        for name, server in (cfg["mcp"].get("servers") or {}).items():
            servers.setdefault(name, server)
    return existing


def merge_opencode(existing, cfg, major=1):
    """Merge a V1-shaped config fragment into an opencode.json dict.

    v1 (default): union skills.paths, merge permission.skill (deny wins), add new
    mcp entries. v2: the fragment is converted with config_to_v2 and merged into
    a V2 file: flat skills array, ordered permissions, mcp.servers. The caller
    must not pass a file in the other format (see check_write)."""
    if major == 2:
        converted, _notes = config_to_v2(cfg)
        return _merge_v2(existing, converted)
    existing.setdefault("$schema", "https://opencode.ai/config.json")
    if "skills" in cfg:
        sk = existing.setdefault("skills", {})
        sk["paths"] = list(dict.fromkeys([*(sk.get("paths") or []), *cfg["skills"]["paths"]]))
    if "instructions" in cfg:
        existing["instructions"] = list(dict.fromkeys([*(existing.get("instructions") or []), *cfg["instructions"]]))
    if "permission" in cfg:
        existing.setdefault("permission", {}).setdefault("skill", {}).update(cfg["permission"]["skill"])
    if "mcp" in cfg:
        mcp = existing.setdefault("mcp", {})
        for k, v in cfg["mcp"].items():
            mcp.setdefault(k, v)
    return existing


def _norm(p):
    return os.path.normpath(str(p))


def prune_source_entries(existing, target_kind, target_path, source_root, all_units, source_skill_names):
    """Remove stale entries for this source before merging fresh config.

    `merge_opencode()` is additive by design, which is fine for combining marketplaces,
    but wrong for re-running ingest on the same source with a stricter Claude enablement
    filter. In that case, paths for previously enabled plugins would linger forever.
    """
    managed = {_norm(sk) for _name, sk in all_units}

    def is_managed(raw):
        resolved = Path(raw)
        if not resolved.is_absolute():
            resolved = (target_path.parent / resolved).resolve()
        return _norm(resolved) in managed

    if isinstance(existing.get("skills"), list):
        # V2: one flat array. URLs never match a managed folder, so they stay.
        existing["skills"] = [s for s in existing["skills"] if not (isinstance(s, str) and is_managed(s))]
    else:
        skills = existing.get("skills") or {}
        old_paths = list(skills.get("paths") or [])
        if old_paths:
            skills["paths"] = [raw for raw in old_paths if not is_managed(raw)]

    perm = ((existing.get("permission") or {}).get("skill") or {})
    for name in source_skill_names:
        if name != "*":
            perm.pop(name, None)

    if isinstance(existing.get("permissions"), list):
        names = {n for n in source_skill_names if n != "*"}
        existing["permissions"] = [
            r for r in existing["permissions"]
            if not (r.get("action") == "skill" and r.get("resource") in names)
        ]


def _load_json(path):
    try:
        return json.loads(Path(path).expanduser().read_text())
    except Exception:
        return {}


def marketplace_name(root):
    mp = root / ".claude-plugin" / "marketplace.json"
    if mp.exists():
        try:
            return json.loads(mp.read_text()).get("name") or root.name
        except Exception:
            pass
    return root.name


def claude_enablement(root):
    """Read Claude settings -> (enabled, disabled, user_mcp, repo_mcp).

    enabledPlugins keys are 'plugin@marketplace'; only entries for this source's marketplace count.
    user_mcp is the user-scope mcpServers from ~/.claude/settings.json - a per-user concern that
    belongs in the global OpenCode config. repo_mcp merges project + local mcpServers and belongs
    in the project OpenCode config.
    """
    mkt = marketplace_name(root)
    user = _load_json(Path.home() / ".claude" / "settings.json")
    proj = _load_json(root / ".claude" / "settings.json")
    local = _load_json(root / ".claude" / "settings.local.json")
    enabled, disabled = set(), set()
    for src in (user, proj, local):
        for key, on in (src.get("enabledPlugins") or {}).items():
            name, _, m = key.partition("@")
            if m and m != mkt:
                continue
            (enabled if on else disabled).add(name)
    user_mcp, repo_mcp, _sources = merge_claude_mcp_sources(root)
    return enabled, disabled, user_mcp, repo_mcp


def filter_units_by_enablement(units, enabled, disabled):
    # Claude's enabledPlugins reflects what is currently installed or toggled on,
    # not a complete marketplace allow-list. Only explicit disables should remove
    # a plugin from an ingest; otherwise sibling skills and agents disappear.
    if disabled:
        return [(n, sk) for (n, sk) in units if n not in disabled]
    return list(units)


def default_agent_out_dir(target_keys, explicit_out_dir, major=1):
    if explicit_out_dir:
        return explicit_out_dir
    name = "agents" if major == 2 else "agent"
    if "global" in target_keys:
        return str(Path.home() / ".config" / "opencode" / name)
    return f".opencode/{name}"


def default_command_out_dir(target_keys, explicit_out_dir, major=1):
    if explicit_out_dir:
        return explicit_out_dir
    name = "commands" if major == 2 else "command"
    if "global" in target_keys:
        return str(Path.home() / ".config" / "opencode" / name)
    return f".opencode/{name}"


def _manifest_args(args):
    """Pass --manifest on to the generators only when it is not the shared default."""
    default = ".opencode-sync/manifest.json"
    return [] if args.manifest == default else ["--manifest", args.manifest]


def wire_memory_instructions(root):
    instructions = []
    if (root / "MEMORY.md").exists():
        instructions.append("MEMORY.md")
    instructions.extend(["AGENTS.md", "~/.claude/memory/memory.md"])
    return instructions


def main():
    ap = argparse.ArgumentParser(description=__doc__, formatter_class=argparse.RawDescriptionHelpFormatter)
    ap.add_argument("source", nargs="?", help="local path or git URL of the marketplace/plugin/repo")
    ap.add_argument("--local-path", help="use this existing checkout (I already have it)")
    ap.add_argument("--search-roots", nargs="+", default=[str(Path.home() / "Projects")],
                    help="dirs to search for an existing clone (default: ~/Projects)")
    ap.add_argument("--clone-into", help="clone the URL into this dir and use it")
    ap.add_argument("--fetch", action="store_true", help="git fetch before the currency check")
    ap.add_argument("--config-target", choices=["global", "project", "both"], default="project",
                    help="where unlisted plugins go; 'both' routes every plugin to global AND project")
    ap.add_argument("--global-plugins", nargs="*", default=[], help="plugin names to route to the global config")
    ap.add_argument("--project-plugins", nargs="*", default=[], help="plugin names to route to the project config")
    ap.add_argument("--no-deny", action="store_true", help="enable all skills (skip the reference-only deny-list)")
    ap.add_argument("--respect-claude-settings", action="store_true",
                    help="mirror Claude's enabledPlugins + mcpServers from ~/.claude/settings.json and the "
                         "repo's .claude/settings(.local).json: expose only enabled plugins, deny disabled ones, "
                         "and emit user-scope MCP servers to the global config")
    ap.add_argument("--wire-memory", action="store_true",
                    help="add an `instructions` array so OpenCode auto-loads memory at session start "
                         "(AGENTS.md + ~/.claude/memory/memory.md), replacing the Claude SessionStart hook")
    ap.add_argument("--opencode-json", help="explicit single config file (use with --config-target global or project)")
    ap.add_argument("--opencode-agent-dir",
                    help="output directory for generated agents (default: ~/.config/opencode/agent when any global target is used, otherwise .opencode/agent; agents instead of agent on v2)")
    ap.add_argument("--opencode-command-dir",
                    help="output directory for generated commands (default: ~/.config/opencode/command when any global target is used, otherwise .opencode/command; commands instead of command on v2)")
    ap.add_argument("--opencode-version", default=None,
                    help="OpenCode major version to write for: 1 or 2 (default: "
                         ".opencode-sync/config.json, then the manifest, then 1)")
    ap.add_argument("--convert-config", action="store_true",
                    help="with --opencode-version 2: convert an existing V1 config file to V2 before merging "
                         "(without it, a V1 file is refused rather than mixed)")
    ap.add_argument("--revert-config", action="store_true",
                    help="restore the newest backup that --convert-config made beside --opencode-json "
                         "(previews unless --apply; needs no source)")
    ap.add_argument("--manifest", default=".opencode-sync/manifest.json",
                    help="drift manifest, read for the recorded OpenCode version and passed to the generators")
    ap.add_argument("--apply", action="store_true", help="write the config and generate agents")
    ap.add_argument("--add-resolution-block", action="store_true",
                    help="add the ${CLAUDE_PLUGIN_ROOT}/plugin:skill resolution block to the rules file "
                         "(AGENTS.md, or CLAUDE.md, or a new AGENTS.md if neither exists)")
    ap.add_argument("--dry-run", action="store_true", help="preview only (default)")
    args = ap.parse_args()
    if args.revert_config:
        return revert_config(args)
    if not args.source and not args.local_path:
        ap.error("provide a source path/URL or --local-path")

    try:
        chosen = opencode_version.resolve_version(
            flag=args.opencode_version,
            manifest_path=args.manifest,
            config_path=Path(args.manifest).parent / "config.json",
            use_binary=False,
        )
    except ValueError as exc:
        print(f"ERROR: {exc}", file=sys.stderr)
        return 2
    major = chosen.major
    print(chosen.describe(), file=sys.stderr)

    root, note = resolve_source(args)
    kind = detect_type(root)
    disc = discover_source(root, kind)

    # Resolve the two possible target files.
    explicit = Path(args.opencode_json).expanduser() if args.opencode_json else None
    target_paths = {
        "global": (explicit if (explicit and args.config_target == "global")
                   else Path.home() / ".config" / "opencode" / "opencode.json"),
        "project": (explicit if (explicit and args.config_target == "project")
                    else root / "opencode.json"),
    }

    # Route each plugin to global / project, building skills.paths per target.
    all_units = plugin_units(root, kind)
    units = list(all_units)
    user_mcp = {}
    repo_mcp = {}
    if args.respect_claude_settings:
        enabled, disabled, user_mcp, repo_mcp = claude_enablement(root)
        if enabled or disabled:
            units = filter_units_by_enablement(units, enabled, disabled)
            print(f"respect-claude-settings: {len(disabled)} plugin(s) explicitly disabled in Claude settings "
                  f"({', '.join(sorted(disabled)) or 'none'})")
            if enabled:
                print(f"respect-claude-settings: {len(enabled)} plugin(s) explicitly enabled in Claude settings "
                      f"({', '.join(sorted(enabled))})")
    disc = filter_discovery_to_units(root, kind, disc, units)
    verification = verify_capture(root, kind, units, disc)
    routed = {}
    target_keys = set()
    for pname, sk in units:
        for tk in route(pname, args):
            target_keys.add(tk)
            if not disc["skills"]:
                continue
            if tk == "project":
                try:
                    p = os.path.relpath(sk, target_paths["project"].parent)
                except ValueError:
                    p = str(sk)
            else:
                p = str(sk)
            routed.setdefault(tk, []).append(p)

    deny = [] if args.no_deny else sorted({skill_name(s) for s in disc["hide"]})
    source_skill_names = sorted({skill_name(s) for s in disc["skills"]})
    fragments = {}
    for tk in sorted(target_keys):
        cfg = {}
        paths = list(dict.fromkeys(routed.get(tk, [])))
        if paths:
            cfg["skills"] = {"paths": paths}
        if args.wire_memory:
            cfg["instructions"] = wire_memory_instructions(root)
        if deny:
            cfg["permission"] = {"skill": {"*": "allow", **{d: "deny" for d in deny}}}
        if disc["mcp"]:
            cfg["mcp"] = to_opencode_mcp(disc["mcp"])
        if cfg:
            fragments[tk] = cfg

    # User-scope MCP (from ~/.claude/settings.json) is a per-user concern, not a
    # per-project one: it belongs in the user's global OpenCode config and must not
    # be duplicated into every repo's opencode.json. Route it to the global target
    # only, creating a global fragment if this run is otherwise project-scoped.
    if user_mcp:
        gfrag = fragments.setdefault("global", {})
        gmcp = gfrag.setdefault("mcp", {})
        for mname, mcfg in to_opencode_mcp(user_mcp).items():
            gmcp.setdefault(mname, mcfg)
        print(f"respect-claude-settings: {len(user_mcp)} user-scope MCP server(s) -> global only "
              f"({', '.join(sorted(user_mcp))})")
    if repo_mcp:
        pfrag = fragments.setdefault("project", {})
        pmcp = pfrag.setdefault("mcp", {})
        for mname, mcfg in to_opencode_mcp(repo_mcp).items():
            pmcp.setdefault(mname, mcfg)
        print(f"respect-claude-settings: {len(repo_mcp)} repo-scope MCP server(s) -> project only "
              f"({', '.join(sorted(repo_mcp))})")

    agent_out_dir = default_agent_out_dir(target_keys or {args.config_target}, args.opencode_agent_dir, major)
    command_out_dir = default_command_out_dir(target_keys or {args.config_target}, args.opencode_command_dir, major)

    print(f"source: {root}  ({kind})")
    print(f"resolve: {note}")
    print(f"discovered: {len(disc['skills'])} skills ({len(disc['hide'])} reference-only), "
          f"{len(disc['agents'])} agents, {len(disc['commands'])} commands, {len(disc['mcp'])} MCP server(s)")
    print_verification(verification)
    routing = f"config-target={args.config_target}"
    if args.global_plugins:
        routing += f", global={args.global_plugins}"
    if args.project_plugins:
        routing += f", project={args.project_plugins}"
    print(f"plugins: {len(units)}  routing: {routing}")
    if deny:
        print("  deny (reference-only): " + ", ".join(deny))
    elif args.no_deny and disc["hide"]:
        print(f"  --no-deny: all {len(disc['hide'])} reference-only skills left enabled")
    rf, rf_present = rules_file_state(root)
    print("rules file: " + (f"{rf.name} ({'has block' if rf_present else 'no block'})" if rf
                            else "none - would create AGENTS.md"))
    if args.add_resolution_block:
        print("  resolution block: " + ensure_resolution_block(root, False))
    elif not (rf and rf_present):
        print("  resolution block: ABSENT - pass --add-resolution-block to add it")
    for tk, cfg in fragments.items():
        print(f"\n--- {tk} config -> {target_paths[tk]} ---")
        print(json.dumps(config_to_v2(cfg)[0] if major == 2 else cfg, indent=2))

    # Read each existing config once and decide, before anything is written, whether
    # this run may write into it. A file must stay in one format.
    existing_configs, actions = {}, {}
    for tk in fragments:
        target = target_paths[tk]
        existing = {}
        if target.exists():
            try:
                existing = json.loads(target.read_text())
            except json.JSONDecodeError:
                print(f"WARN: {target} is not valid JSON - writing a fresh file", file=sys.stderr)
            if not isinstance(existing, dict):
                print(f"ERROR: {target} is valid JSON but its top level is not an object - fix it by hand. "
                      "Nothing was written.", file=sys.stderr)
                return 2
        existing_configs[tk] = existing
        actions[tk] = check_write(existing, major, args.convert_config)

    if not args.apply:
        for tk, (action, message) in actions.items():
            if action != "ok":
                verb = "would convert" if action == "convert" else "would refuse"
                print(f"\nconfig check: {verb} - {target_paths[tk]} {message}")
        print("\n[dry-run] nothing written. Re-run with --apply to write the config(s) and generate agents.")
        return 0

    refused = [(tk, message) for tk, (action, message) in actions.items() if action == "refuse"]
    if refused:
        for tk, message in refused:
            print(f"ERROR: {target_paths[tk]} {message}", file=sys.stderr)
        print("Nothing was written.", file=sys.stderr)
        return 2

    # Keep the original of every file about to be converted, before anything is written. If a copy cannot
    # be made, nothing is converted.
    backups = {}
    for tk, (action, _message) in actions.items():
        if action != "convert":
            continue
        try:
            backups[tk] = backup_path(target_paths[tk])
            shutil.copy2(target_paths[tk], backups[tk])
        except OSError as exc:
            print(f"ERROR: could not write a backup of {target_paths[tk]} ({exc}). Nothing was converted.",
                  file=sys.stderr)
            return 2

    for tk, cfg in fragments.items():
        target = target_paths[tk]
        existing = existing_configs[tk]
        if actions[tk][0] == "convert":
            existing, convert_notes = config_to_v2(existing)
            print(f"convert-config: {target} {actions[tk][1]}")
            print(f"  backup: {backups[tk]}  (restore with --revert-config --opencode-json {target} --apply)")
            for n in convert_notes:
                print(f"  - {n}")
        prune_source_entries(existing, tk, target, root, all_units, source_skill_names)
        merge_opencode(existing, cfg, major)
        try:
            target.parent.mkdir(parents=True, exist_ok=True)
            target.write_text(json.dumps(existing, indent=2) + "\n", encoding="utf-8")
            print(f"wrote {tk} config: {target}")
        except OSError as e:
            print(f"WARN: could not write {target} ({e}). The {tk} fragment is printed above - apply it manually.",
                  file=sys.stderr)

    if args.add_resolution_block:
        print(ensure_resolution_block(root, True))

    if disc["agents"]:
        agent_dirs = sorted({str(Path(a).parent) for a in disc["agents"]})
        cmd = [sys.executable, str(Path(__file__).resolve().parent / "sync_agents.py"),
               *agent_dirs, "--out-dir", agent_out_dir, "--opencode-version", str(major),
               *_manifest_args(args)]
        print("generating agents: " + " ".join(cmd))
        subprocess.run(cmd)

    if disc["commands"]:
        command_dirs = sorted({str(Path(c).parent) for c in disc["commands"]})
        cmd = [sys.executable, str(Path(__file__).resolve().parent / "sync_commands.py"),
               *command_dirs, "--out-dir", command_out_dir, "--opencode-version", str(major),
               *_manifest_args(args)]
        print("generating commands: " + " ".join(cmd))
        subprocess.run(cmd)

    print("\nNext: open OpenCode and run /skills to verify exposure.")
    return 0


if __name__ == "__main__":
    sys.exit(main())
