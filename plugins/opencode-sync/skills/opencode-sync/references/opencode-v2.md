# OpenCode 2 delta - what changed from v1

How OpenCode 2 differs from OpenCode 1 for the things opencode-sync generates and validates. Every row says where its claim comes from:

- **documented** - stated on https://opencode.ai/docs/migrate-v1/ (read 2026-12-03) and not yet seen running.
- **observed** - seen on a real OpenCode 2.4.4 on 2026-12-03 (the T-02 spike in the `opencode-sync-opencode-2-support` plan), with the evidence named.

Re-run the spike steps below before trusting a row after an OpenCode update. OpenCode releases roughly fortnightly.

## The short version

- v2 still reads V1 config and V1 agent files. Nothing in this plugin's v1 output is rejected or warned about by v2 (observed).
- v2 normalises V1 config in memory and writes nothing back (observed). Files on disk stay V1 until someone converts them.
- Never mix V1 and V2 fields in one agent file. v2 drops the V1 fields and only logs a warning (observed).
- Starting any v2 server against the real data folder migrates the shared `opencode.db` in place, and v1 may not read it afterwards (observed). Back up before the first v2 run, and test only with an isolated HOME.

## Config and agents

| Area | OpenCode 1 | OpenCode 2 | Status |
|---|---|---|---|
| Config file locations | `opencode.json(c)` at system, global, project | Same | documented |
| Config shape | V1 | V1 still read; native V2 optional; V1 and V2 fields may coexist at top level and a valid V2 value wins | documented |
| V1 config read by v2 | - | Read unchanged and normalised in memory, never rewritten (global, project and worktree files byte-identical after a run) | observed |
| Permissions | `permission` map by tool, for example `permission.skill` | Ordered `permissions` array of `{action, resource, effect}`, last matching rule wins | documented; normalisation observed: `permission.skill {"*": allow, "x": deny}` became `skill * allow` then `skill x deny`, applied to every agent |
| Skills config | `skills.paths`, `skills.urls` | One ordered `skills` array | documented; normalisation observed: `skills.paths` became a flat `skills` array |
| Agents in config | `agent` map, `prompt`, `disable`, `permission`, `maxSteps`, `variant` | `agents` map, `system`, `disabled`, `permissions`, `steps`, model written `provider/model#variant` | documented; normalisation of `agent` to `agents` observed |
| MCP | `mcp.<name>`, `enabled`, one `timeout` | `mcp.servers.<name>`, inverse `disabled`, `timeout.catalog` and `timeout.execution`, OAuth fields in snake case | documented; normalisation observed: `mcp.<name>` became `mcp.servers.<name>` and `enabled: false` became `disabled: true`. Server start not observed |
| Plugins | `plugin` key, tuples | `plugins` key, objects; V1 plugin code does not run; local paths must be directories | documented |

## Agent files

| Area | OpenCode 1 | OpenCode 2 | Status |
|---|---|---|---|
| Agent directory | `.opencode/agent/` (also `agents/`, `mode/`, `modes/`) | Preferred `.opencode/agents/<name>.md`; all four V1 directories still discovered | documented; the singular `.opencode/agent/` loading under v2 observed |
| Generated v1 agent (this plugin's output) | - | Loads with no error and no log warning. `model: anthropic/claude-sonnet-4-5` became `{providerID, id}`; the body became `system` (the GENERATED comment line included) | observed |
| Tool names in a `tools` map | `bash`, `task`, `apply_patch`, others | Become permission actions: `bash` to `shell`, `task` to `subagent`, `apply_patch` folded into `edit`; others keep their name | observed |
| `tools` map semantics | boolean map | Becomes ordered permissions; a later `skill: false` denies every skill for that agent | observed |
| Mixed-format file | - | A file using any of `permissions`, `request`, `system` or `disabled` is read as V2 and its V1 fields are ignored | documented; observed: with `tools:` plus `permissions:`, the `tools` map was dropped (so `edit: false` was lost and the agent could edit). v2 logs `level=WARN message="ignored unsupported agent fields" fields=["tools"]` to its log file only; `debug agents` shows nothing |
| Commands | `.opencode/command/`, `subtask`, separate `variant` | Preferred `.opencode/commands/<name>.md`, `subagent`, `model: provider/model#variant` | documented. Loading of a generated command is not observed (no `debug` view lists commands) |
| Skill loading from a `skills` folder | - | The folder is watched by the server | not fully observed: no `debug` view lists loaded skills |

## Install, data and upgrade

| Area | OpenCode 1 | OpenCode 2 | Status |
|---|---|---|---|
| Install | `curl -fsSL https://opencode.ai/install \| bash` (refuses 2.x) | `curl -fsSL https://opencode.ai/v2/install \| bash`, `npm install -g @opencode/cli`, or `opencode upgrade --major` | documented. The npm package was inspected, not the install script |
| npm package | - | `@opencode/cli@2.4.4`, maintainer thdxr, repo anomalyco/opencode, three files; `postinstall.mjs` only picks a platform binary and installs it with `--ignore-scripts`. Binaries: `opencode` and `opencode2` | observed |
| Data folder | `~/.local/share/opencode/opencode.db` | Same file, shared with v1 | observed |
| First v2 start | - | **Migrates the shared database in place**: gains `session_v2`, `kv`, `space`, `automation`, `blob_v2` and more, loses `data_migration`, `session_input`, `session_context_epoch`. A plain `debug config --standalone` triggers it | observed |
| Rollback | - | Restore `opencode.db`, `-wal` and `-shm` from a backup taken before the first v2 start, with no opencode process running; then confirm the v1 tables are back | observed (a restore from backup brought the v1 schema back and `integrity_check` passed) |
| Isolation for testing | - | `debug paths` shows the folders in use. With `HOME` and the four `XDG_*` variables pointing at a scratch folder, every path moved there and the real database was untouched | observed |
| Config sources view | - | `opencode debug config --standalone` lists each config document and directory with its normalised content | observed |
| Agent view | - | `opencode debug agents --standalone` lists built-in and custom agents with resolved permissions | observed |

## How to repeat the observation

1. Back up `~/.local/share/opencode`, `~/.config/opencode` and `~/.local/state/opencode` first.
2. Install v2 into a scratch prefix (`npm install --prefix <scratch> @opencode/cli@<version>`) and call it by full path. Never put it on `PATH` ahead of v1.
3. In your own terminal (not an agent session), set `HOME` and `XDG_CONFIG_HOME`, `XDG_DATA_HOME`, `XDG_CACHE_HOME` and `XDG_STATE_HOME` to a scratch folder, run `opencode debug paths`, and stop unless every path is inside it.
4. Run `opencode debug config --standalone` and `opencode debug agents --standalone` from a fixture project, then search the scratch log for `WARN`.

## What this means for opencode-sync

- Detection: the validator and drift manifest should record which OpenCode version a check ran against.
- Generation: v1 output is valid on both versions, so v2 emission is opt-in.
- Validation: flag any agent file that mixes V1 fields (`tools`, `permission`, `maxSteps`) with V2 fields (`permissions`, `request`, `system`, `disabled`), because the loss is only logged.
- Upgrades: the upgrade runbook must include the database backup and restore.
