# opencode-sync

**Version**: 1.8.0
**Author**: Young Leaders Tech
**License**: MIT

## Overview

`opencode-sync` keeps one canonical agent ecosystem usable across Claude Code and OpenCode.
Skills and rules stay single-source where possible, while agents, MCP config, and discovery wiring
 are translated or exposed in the places OpenCode actually reads.

The plugin is built around a single skill, `opencode-sync`, which covers setup, sync, validation,
 drift detection, a read-only doctor report, and marketplace or repo ingest. It works for
 **OpenCode 1 and OpenCode 2**: v1 stays the default and v2 output is opt-in (see
 [OpenCode 1 and 2](#opencode-1-and-2)).

## What is included

- **1 skill** - `skills/opencode-sync/SKILL.md`, with six modes: Ingest, Sync, Validate, Drift, Setup and Doctor
- **8 scripts** - `sync_agents.py`, `sync_commands.py`, `validate_dual.py`, `check_drift.py`,
  `ingest_source.py`, `doctor.py`, plus the shared `opencode_version.py` and `compat_note.py`
- **Reference docs** - field mapping, tool translation, validator rules (15 OpenCode rules),
  memory wiring, skill exposure, capability guidance, and `opencode-v2.md` (what changed in
  OpenCode 2, each row marked documented or observed)
- **Regression tests** - 345 tests under `plugins/opencode-sync/tests/`, including golden tests that
  freeze the v1 output byte for byte

## OpenCode 1 and 2

OpenCode 2 still reads V1 config and V1 agent files, so nothing you generated for v1 breaks. Choose
v2 only when you want native V2 files:

```bash
# Generate v2 agents and commands (.opencode/agents/, .opencode/commands/)
python3 plugins/opencode-sync/skills/opencode-sync/scripts/sync_agents.py --config .opencode-sync/config.json --opencode-version 2

# Convert an existing V1 opencode.json to V2 (a .v1-backup-<time> copy is made first)
python3 plugins/opencode-sync/skills/opencode-sync/scripts/ingest_source.py plugins --opencode-version 2 --convert-config --apply

# Put the newest backup back
python3 plugins/opencode-sync/skills/opencode-sync/scripts/ingest_source.py --revert-config --opencode-json opencode.json --apply

# One report: version, config format, validator findings, drift
python3 plugins/opencode-sync/skills/opencode-sync/scripts/doctor.py
```

- **Which version is used**, first match wins: `--opencode-version`, then `opencode_version` in
  `.opencode-sync/config.json`, then the manifest, then (validator and doctor only) `opencode --version`,
  then v1. Having v2 installed never switches generation on by itself.
- **One format per file.** A write that would mix V1 and V2 fields is refused, because OpenCode 2 reads
  a mixed agent file as V2 and drops the V1 fields with only a log line.
- **Back up before the first v2 start on a machine.** v2 migrates the shared `opencode.db` in place and v1
  may not read it afterwards. The upgrade and rollback steps are in `references/opencode-v2.md`.
- **Tool names in generated bodies.** When a generated agent or command names a Claude tool such as
  `AskUserQuestion` or `TaskCreate`, a marked compatibility note maps it to OpenCode's equivalent.
  `--no-compat-note` leaves it out.

## Install

Add the marketplace once:

```text
/plugin marketplace add git@github.com:YoungLeadersDotTech/young-leaders-tech-marketplace.git
```

Install this plugin:

```text
/plugin install opencode-sync@young-leaders-tech-marketplace
```

Activate it in the current session:

```text
/reload-plugins
```

**As a standalone skill folder.** `skills/opencode-sync/` is self-contained, so you can also
use it without the plugin wrapper:

- **Claude Code / OpenCode**: drop `skills/opencode-sync/` into `.claude/skills/` (or
  `~/.claude/skills/`), or point OpenCode `skills.paths` at it. Both runtimes discover it
  natively.
- **Cowork**: zip the folder (root must be `opencode-sync/` with `SKILL.md` inside) and upload
  it under Customize -> Skills.

No PyYAML required - the scripts are stdlib Python 3 with a graceful fallback parser.

Run the scripts from the marketplace repo root:

```bash
# Validate one skill or agent for both runtimes
python3 plugins/opencode-sync/skills/opencode-sync/scripts/validate_dual.py --target both path/to/SKILL.md

# Preview discovery across a repo or plugin tree
python3 plugins/opencode-sync/skills/opencode-sync/scripts/validate_dual.py --list --depth standard ~/Projects/my-repo

# Run full validation
python3 plugins/opencode-sync/skills/opencode-sync/scripts/validate_dual.py --target both --depth standard ~/Projects/my-repo

# Generate OpenCode agents from canonical Claude agents
python3 plugins/opencode-sync/skills/opencode-sync/scripts/sync_agents.py --config .opencode-sync/config.json

# Generate OpenCode command wrappers from canonical Claude commands
python3 plugins/opencode-sync/skills/opencode-sync/scripts/sync_commands.py plugins/skills-toolkit/commands

# Check drift
python3 plugins/opencode-sync/skills/opencode-sync/scripts/check_drift.py --check
```

If you use the skill standalone outside the plugin wrapper, the same scripts live under
`skills/opencode-sync/scripts/` relative to that standalone skill folder.

## Source Strategy

When deciding what path to ingest, use this precedence:

1. **Local development clone under `~/Projects/`** - use this when you are actively editing the plugin or marketplace. OpenCode should mirror the working tree you are changing, not a cached install snapshot.
2. **Claude plugin cache under `~/.claude/plugins/cache/...`** - use this when you want exact parity with what Claude Code currently has installed. This is especially important for version-pinned installs and MCP-only plugins that do not have a normal marketplace checkout.
3. **Fresh clone** - use this when you do not already have the source locally. Prefer a normal repo checkout (`~/Projects` or `~/.opencode-sources`) over editing the cache directly.

Practical rule:

- **Installed plugin parity** -> ingest from the Claude cache snapshot.
- **Local development** -> ingest from the repo clone.

The cache is the right source of truth for "what Claude has installed right now". A repo clone is the right source of truth for "what I am developing locally".

## Ingest behaviour

`ingest_source.py` is the main runtime bridge for marketplaces, plugins, and repos.

It now does five important things:

1. keeps non-disabled sibling plugins available when `--respect-claude-settings` is used
2. exposes plugin skills through `skills.paths`
3. generates OpenCode agents into the correct discovery directory
4. generates OpenCode command wrappers from canonical `commands/*.md` files
5. prints a verification summary that checks expected versus discovered coverage

## Command wrappers

`opencode-sync` now generates an OpenCode-first command layer from canonical `commands/*.md` files.

These generated command wrappers:

- preserve the command body template, including `$ARGUMENTS`, `$1`, `$2`, and similar placeholders
- drop Claude-only frontmatter such as `argument-hint`
- write to `~/.config/opencode/command` for global sync targets
- write to `.opencode/command` for project-local sync targets (`commands` instead of `command` on v2)
- share the same drift manifest model as generated agents

This gives OpenCode a first-class command surface for explicit `/name` workflows without forcing the
canonical source to become OpenCode-only.

To put **skills** in the slash menu too, add `--skill-commands`:

```bash
python3 plugins/opencode-sync/skills/opencode-sync/scripts/sync_commands.py --skill-commands plugins/my-plugin
```

It writes one thin command per skill that loads the skill by name. It is off by default. Ids are
kebab-case (`ef:init` becomes `ef-init`; a single-word `init` gets its plugin as a prefix), skills marked
`user-invocable: false` are skipped, and a name that clashes with an existing command, a command from a
different source, or another skill is refused instead of overwritten.

## Verification coverage

The ingest preview uses the same location rules as the `catalogue-tools` scanner to compare what a
 repo appears to contain versus what ingest actually discovered:

- `skills/*/SKILL.md`
- `agents/*.md`
- `commands/*.md`
- `hooks/*`

Skills, agents, and commands are expected to match after filtering. Hooks are reported, but remain
 verification-only because this plugin does not materialise a hook surface into OpenCode config.

## MCP routing

`opencode-sync` now separates Claude MCP sources by scope:

- user-scope `~/.claude/settings.json` `mcpServers` -> global OpenCode config
- repo `.claude/settings.json` `mcpServers` -> project `opencode.json`
- repo `.claude/settings.local.json` `mcpServers` -> project `opencode.json`
- plugin `.mcp.json` files -> whichever config target the ingest run is writing

That keeps machine-wide auth and personal tools global, while preserving repo-specific MCP wiring
 in the checkout that actually depends on it.

## Visibility rules

OpenCode has three separate discovery surfaces:

- **Skills** come from `skills.paths` in `opencode.json`
- **Agents** come from generated files under an OpenCode agent directory
- **Commands** come from generated files under an OpenCode command directory

Default agent output:

- `--config-target global` -> `~/.config/opencode/agent`
- `--config-target project` -> `.opencode/agent`
- `--opencode-agent-dir` overrides both

Default command output:

- `--config-target global` -> `~/.config/opencode/command`
- `--config-target project` -> `.opencode/command`
- `--opencode-command-dir` overrides both

If skills are visible but agents or commands are missing, check where the sync wrote the generated
agent and command files first.

## Memory wiring

`--wire-memory` is the OpenCode-side replacement for the read half of memory-os.

Read order:

1. repo-root `MEMORY.md` when present
2. `AGENTS.md`
3. `~/.claude/memory/memory.md`

This gets OpenCode closer to the project-memory-first behaviour of memory-os, but it does not
 recreate Claude's hooks in full. The exact boundary is documented in
 `references/memory-wiring.md`.

## Prompt box autocomplete

OpenCode treats skills and commands differently:

- skills appear under `/skills`
- skills do not automatically get the same prompt-box autocomplete behaviour as commands

That is why `opencode-sync` ships a command-wrapper layer for canonical `commands/*.md` files, and
`--skill-commands` for skills you want in the slash menu, while still keeping skills single-source.
Every skill you register adds its name and description to every OpenCode prompt, so register only the
ones OpenCode needs.

## Requirements

Python 3.8+ with no required third-party dependencies.

## Maintainer

Young Leaders Tech &middot; <https://youngleaders.tech>

## License

MIT
