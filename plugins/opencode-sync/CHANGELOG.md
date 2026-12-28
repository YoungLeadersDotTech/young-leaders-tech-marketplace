# Changelog

All notable changes to the opencode-sync skill.

## [1.8.3] - 2026-12-28

### Fixed

- The validator (CC-02) no longer reports current Claude Code tools, such as `Monitor`, `Workflow` and `EnterWorktree`, as unknown.

## [1.8.2] - 2026-12-26

### Fixed
- Scanning a repo or plugin no longer picks up files under `tests/fixtures` as real skills, agents, commands or MCP servers (`validate_dual.py`, `ingest_source.py`, and `sync_agents.py` and `sync_commands.py` when given a folder). A folder or file that is itself inside `tests/fixtures` is still read.

### Changed
- `SKILL.md` says where the drift manifest goes by default: `.opencode-sync/manifest.json` under the folder the script is run from.

## [1.8.1] - 2026-12-13

Wording only, no behaviour change. The one-line description (manifest, marketplace entry and README) used a vague phrase for what it keeps usable; it now says "set of agents".

## [1.8.0] - 2026-12-04

OpenCode 2 support, alongside v1. v1 stays the default and v2 is opt-in. v1 output is frozen by golden tests, with one deliberate addition: a generated compatibility note is now added to an agent or command whose body names a Claude tool (see below), and `--no-compat-note` turns it off.

### Added
- **Version resolution** (`opencode_version.py`): `--opencode-version 1|2`, then `opencode_version` in `.opencode-sync/config.json`, then the manifest, then (validator and doctor only) `opencode --version`, then v1. Every script prints the target and its source.
- **v2 output** in `sync_agents.py`, `sync_commands.py` and `ingest_source.py`: `.opencode/agents/` with an ordered `permissions` array, `.opencode/commands/` with `subagent` and `model#variant`, and `opencode.json` with a `skills` array, `permissions` and `mcp.servers`. One format per file; a write that would mix V1 and V2 is refused.
- `ingest_source.py --convert-config` (V1 to V2, with a `<name>.v1-backup-<UTC time>` copy first) and `--revert-config` (restores the newest copy).
- `doctor.py` and Mode F: one read-only report of version, config format, validator findings and drift. Exit 1 on a FAIL, drift, or a mixed-format config.
- Validator: `--opencode-version`, OpenCode config rules OC-10 to OC-14, V2 agent rules OC-07 to OC-09, and OC-15 for a hand-edited OpenCode agent whose `tools` is not an object or whose `color` is not valid. 15 OC rules, 29 automated in total.
- Drift: the manifest records `opencode_version`, `source_sha256` and `generated_sha256`; new drift classes DUPLICATE_ID and VERSION_CHANGED.
- A generated compatibility note (`compat_note.py`) in agents and commands whose body names a Claude tool, mapping it to OpenCode's. Inside the hashed text, so it is never drift. `--no-compat-note` omits it. The validator counts its markers as declared mitigation for OC-05.
- `sync_commands.py --skill-commands`: one thin command per skill so skills appear in the slash menu. Off by default; kebab-case ids, plugin prefix for single words, clashes refused.
- `references/opencode-v2.md`: what changed in OpenCode 2, each row marked documented, observed or reported, with the upgrade and rollback runbook.
- 345 tests, including golden tests for v1 output.

### Fixed (found in pre-release review)
- `--convert-config` no longer leaves a mixed file: a V1 `permission` that is a plain string (such as `"allow"`) is refused with a message to convert it by hand, instead of being copied next to the new `permissions` array.
- V1 to V2 permission conversion never widens access: when `edit`, `write`, `patch` or `apply_patch` fold into the one V2 `edit` action with different effects, the stricter effect is kept (deny over ask over allow). It was the later rule, which could turn a deny into an allow.
- The converter now reports what it drops: a non-object `mcp` entry, and unknown keys inside a V1 `skills` object.
- `ingest_source.py` exits 2 with a message when an existing `opencode.json` is valid JSON but not an object, instead of a traceback.
- `sync_commands.py --skill-commands` treats the same skill reached by two inputs (a plugin folder and one of its skills) as one skill, not a clash.

### Changed
- `SKILL.md`: new "OpenCode versions (1 and 2)" section, six modes, `opencode_version` in the preference file, and notes on prompt weight and on what OpenCode lacks (`allowed-tools`, a skill tool in delegated subagents).
- `references/field-mapping.md` and `references/validator-rules.md` describe the v2 forms and the full rule inventory.
- The duplicate-agent and duplicate-command warnings now cover both the singular and plural OpenCode folders.

## [1.7.2] - 2026-10-05

### Changed
- `references/memory-wiring.md`: the example init command now reads `/memory-os:init-memory` (the name used in this marketplace) instead of the internal `toast-` prefixed name. No behaviour change.

## [1.7.1] - 2026-07-12

### Fixed
- `skills/opencode-sync/SKILL.md`: trimmed `description` from 270 to under the 250-char cap. Flagged by the marketplace's `Q1-DESC-CAP` check.

## [1.7.0] - 2026-07-08

### Added
- Improved OpenCode memory wiring: `--wire-memory` now prefers a repo-root `MEMORY.md` when
  present, then `AGENTS.md`, then the global memory index, so project memory loads first on OpenCode.

### Fixed
- Removed a duplicate `filter_units_by_enablement` definition in `ingest_source.py` introduced
  during a conflict resolution, which had caused non-disabled sibling plugins to be filtered out.

### Changed
- Refreshed the plugin README to document the memory-wiring behaviour and scrubbed internal
  references from the public docs.

### Note
- Retroactive version bump: the above shipped in marketplace PR #31 without a version bump. This
  entry brings VERSION, plugin.json, the marketplace entry, and the top-level version back in sync
  under the 5-file rule.

## [1.6.5] - 2026-06-27

### Added
- `scripts/sync_commands.py` to generate OpenCode command wrappers from canonical Claude-side
  `commands/*.md` files, preserving command templates and argument placeholders.
- `ingest_source.py` now generates OpenCode command files during `--apply`, using
  `~/.config/opencode/command` for global sync targets and `.opencode/command` for project-local
  sync targets.
- Regression coverage for the new command-wrapper generation path.

### Changed
- Refreshed the plugin README and workflow docs to describe the new OpenCode-first command layer,
  generated command output paths, and the expanded ingest behaviour.

## [1.6.4] - 2026-06-26

### Changed
- Refreshed `README.md` to match the current plugin workflow more accurately: corrected the
  marketplace-repo script paths, clarified what is included, and aligned the public docs with the
  shipped ingest verification, MCP routing, and hook-boundary behaviour.

## [1.6.3] - 2026-06-25

### Fixed
- `ingest_source.py --respect-claude-settings` no longer treats Claude's explicit enabled plugin
  list as a hard allow-list. Non-disabled sibling plugins now remain available, which restores
  discovery and generation of assets such as `skills-toolkit` agents during marketplace ingests.

### Added
- Catalogue-style verification inside `ingest_source.py`: the ingest preview now compares expected
  versus discovered skills, agents, commands, and hooks using the same location rules as
  `catalogue-tools`.
- Regression coverage for the plugin-retention bug, catalogue-style verification, and repo-scoped
  Claude MCP routing.

### Changed
- Claude MCP routing is now split by scope: user `mcpServers` stay global, while repo
  `.claude/settings.json` and `.claude/settings.local.json` `mcpServers` route to the project
  `opencode.json` fragment.
- Hooks are now an explicit verification-only surface. Ingest reports them, but does not try to
  materialise them into OpenCode config.


## [1.6.2] - 2026-06-19

### Changed
- `--wire-memory` now includes repo-root `MEMORY.md` ahead of `AGENTS.md` and the global memory
  index when the source repo tracks a project memory file, bringing OpenCode closer to the
  memory-os project-memory-first read order without hardcoding user-specific scratch paths.
- Added `references/memory-wiring.md` documenting exactly what memory-os injects today, what
  `--wire-memory` reproduces on OpenCode, and what still remains outside opencode-sync.

## [1.6.1] - 2026-06-19

### Fixed
- Synced the post-1.6.0 ingest fixes from the standalone `opencode-sync` repo:
  marketplace ingests now respect the enabled plugin allow-list, prune stale `skills.paths`
  entries on re-run, keep discovered agents and MCP scoped to the enabled plugin roots, and
  read both `{"mcpServers": {...}}` and direct plugin-cache `.mcp.json` shapes.
- Generated agents now default to `~/.config/opencode/agent` whenever any global config target
  is involved, matching the documented global-visibility behaviour.

### Changed
- Synced the canonical `SKILL.md`, ingest implementation, and regression coverage from the
  standalone Claude-side repo. Kept the marketplace `README.md` public-safe instead of copying
  over product-specific narrative verbatim.
- Added `tests/test_ingest_source.py` to lock the ingest behaviour that drifted after the
  marketplace migration.

## [1.6.0] - 2026-06-18

### Changed
- Repo restructured into a proper Claude Code plugin. The skill content (`SKILL.md`,
  `scripts/`, `references/`) moved down a level into `skills/opencode-sync/`, and the repo
  root now carries `.claude-plugin/plugin.json` (lists `./skills/opencode-sync`) plus
  `.claude-plugin/marketplace.json`, so the repo installs directly with
  `claude plugin marketplace add YoungLeadersDotTech/opencode-sync`.
- `skills/opencode-sync/` is self-contained, so it still works as a standalone skill: drop it
  into `.claude/skills/`, point OpenCode `skills.paths` at it, or zip it for a Cowork upload.
- CI (`.github/workflows/ci.yml`) updated to the new `skills/opencode-sync/scripts/` and
  `skills/opencode-sync/SKILL.md` paths; the drift manifest stays at repo root.
- Added a root `VERSION` file (1.6.0) and the local build directory to `.gitignore`.

### Notes
- No skill logic changed. This is a packaging change (plugin wrapper added), so the skill body,
  scripts, and validator rules are byte-identical aside from the version bump.

## [1.5.0] - 2026-06-16

### Added
- `references/capability-preamble.md` strengthened (WS3a): on OpenCode every phase AND every task
  becomes its own `todowrite` item (visible in the TUI sidebar), mirroring the Claude task list
  one-to-one. Added an explicit "Degrade, never abort" rule - the absence of `TaskCreate` is not a
  stop condition; a skill that halts or "surfaces and stops" when Task* is unavailable is broken on
  OpenCode.
- `scripts/validate_dual.py` OC-06 rule (WS3c): flags a skill that stops/aborts when Task* is
  unavailable (instead of degrading to a todowrite checklist) as OpenCode-hostile, with a
  forward-order match so a skill that merely embeds the capability preamble is not false-flagged.
  Rule inventory updated (OC family 5 -> 6, automated total 19 -> 20, OpenCode-facing 15 -> 16).
- `docs/work-pc-runbook.md` (WS6): a plain-markdown, Chat-drivable work-PC install guide - clone
  root-opencode into `~/.config/opencode`, `opencode auth login`, then `ingest_source.py` per repo
  with `--respect-claude-settings --wire-memory --apply`.

## [1.4.0] - 2026-06-15

### Added
- `ingest_source.py --respect-claude-settings` (WS1): mirrors Claude's enablement - reads
  `~/.claude/settings.json` plus the repo's `.claude/settings.json` / `.local.json`, exposes only
  enabled plugins, denies the disabled ones, and emits user-scope MCP servers. OpenCode inherits
  exactly what Claude Code has enabled on the machine instead of an enable-everything default.
- `ingest_source.py --wire-memory` (WS2): adds an `instructions` array
  (`["AGENTS.md", "~/.claude/memory/memory.md"]`) so OpenCode auto-loads memory at session start,
  replacing the Claude Code SessionStart hook OpenCode cannot run. `merge_opencode` now unions
  `instructions` across runs.
- Mode E enablement question reworked: the config-target step now leads with **Respect Claude
  settings (recommended)** (`--respect-claude-settings`), with **Per-repo** (global / project /
  both / per-plugin) and **Enable-all override** (`--no-deny`) as the alternatives, and surfaces
  `--wire-memory`.

### Changed
- User-scope MCP routing tightened: MCP servers from `~/.claude/settings.json` are a per-user
  concern and now route to the GLOBAL `opencode.json` only, never duplicated into each project's
  config (a project-scoped run emits a global fragment for them). Matches the WS1 scope table
  (user -> global, project -> project).

## [1.3.0] - 2026-06-14

### Added
- Per-plugin config routing in `ingest_source.py`: `--global-plugins` / `--project-plugins`
  route individual plugins to the global or project config, and `--config-target both`
  sends every plugin to both. One ingest can now populate both config files.
- `--no-deny` enables every skill (skips the reference-only deny-list) for an enable-all,
  prune-later workflow.
- Global writes degrade gracefully: if the global config path is not writable, the fragment
  is printed for manual application instead of failing.
- Mode E config-target question expanded to All global / All project / Both / Per-plugin.

## [1.2.1] - 2026-06-14

### Added
- Mode E now offers to add the AGENTS.md resolution block when the source has none.
  `ingest_source.py --add-resolution-block` appends to AGENTS.md (or CLAUDE.md so it is
  not shadowed), or creates AGENTS.md if neither exists; the preview reports rules-file state.

## [1.2.0] - 2026-06-13

### Added
- Mode E (Ingest): onboard a marketplace, plugin, or repo (local path or git URL) and
  emit the OpenCode config that exposes its skills/agents/commands/MCP.
- `scripts/ingest_source.py` - resolves the source (reuse-local-clone-if-current, or
  clone on confirmation), auto-detects marketplace / plugin / repo, discovers and
  classifies, and emits `skills.paths` + `permission.skill` deny-list + `mcp` blocks
  (preview-first, `--apply` writes and delegates agents to sync_agents.py).
- `references/skill-exposure.md` - how plugin skills reach OpenCode via `skills.paths`
  and `permission.skill`, why symlinks are unreliable, and the AGENTS.md resolution block.

### Changed
- Corrected field-mapping: plugin skills need EXPOSURE (skills.paths), not just
  single-source discovery - they live outside OpenCode's native skill paths.
- Hide rule refined: a skill is hidden only when `disable-model-invocation: true` AND
  `user-invocable: false`; anything a user can still invoke stays exposed.

## [1.1.1] - 2026-06-13

### Changed
- CC-03 recalibrated to match the marketplace skill-validator ground truth: `TodoWrite` in
  allowed-tools is FAIL (use Task* variants), generic `Task` is now WARN not FAIL
  (Task / Agent is a valid subagent-dispatch tool). Added `Agent` to known tools.

## [1.1.0] - 2026-06-13

### Added
- `validate_dual.py` discovery layer: point it at a file, plugin, repo or `.claude`
  tree and it finds every assessable tool by location (SKILL.md, `agents/*.md`,
  `commands/*.md`), skipping docs and READMEs. Mirrors the catalogue-tools convention.
- `--depth` flag (shallow / standard / deep) controlling how far discovery walks
  and whether hidden dirs and `.claude` caches are included.
- `--list` preview mode, `--verbose` per-finding output, and an automatic aggregate
  report (counts by rule, FAIL file list, tally by kind) for scans over 15 files.
- Command files are now assessed as a distinct kind.
- SKILL.md Mode C now opens with a "how deep to scan" AskUserQuestion mapped to `--depth`.

## [1.0.0] - 2026-06-13

### Added
- Initial release. Keeps one canonical source of truth usable on both Claude Code
  and OpenCode.
- `SKILL.md` with four modes: Setup, Sync, Validate, Drift status, plus dual-runtime
  capability detection and a consultation / happy-path split.
- `scripts/sync_agents.py` - generates OpenCode agent files from canonical Claude Code
  agents (config-driven or direct), with tool-name translation, model mapping, drift
  manifest output, and graceful degradation warnings.
- `scripts/validate_dual.py` - dual-runtime validator implementing 19 mechanical rules
  across four families (SH / CC / OC / TR), selectable per target, non-zero exit on FAIL.
- `scripts/check_drift.py` - manifest-based drift detection (--check / --update) for CI.
- `references/field-mapping.md` - frontmatter, model, command, MCP and rules-file maps.
- `references/tool-translation.md` - tool inventory, mapping, degradation recipes,
  portable-authoring rules.
- `references/validator-rules.md` - the full rule inventory with counts and severities.
- `references/capability-preamble.md` - copy-paste runtime-compatibility block.
- `.github/workflows/ci.yml` - runs validate_dual.py (and check_drift.py when a
  manifest exists) on every push and pull request.
