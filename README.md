# Young Leaders Tech Marketplace

A small, opinionated Claude Code plugin marketplace. Works with both Claude Code and [OpenCode](https://opencode.ai) (each plugin's skills are exposed via `opencode.json`, and `AGENTS.md` carries the cross-runtime resolution rules).

## What this is

Most of what a Claude Code plugin does happens out of sight. A skill runs, a hook fires, a file changes. This marketplace is a set of plugins that try to make that work easier to live with, and one of them, the Dashboard, gives it somewhere to be seen.

You install them one at a time, and each has its own version, manifest and README. They fall into three groups:

- **Everyday tools** - a kitted macOS terminal in one shot, README refreshes, enablement material packed into one self-contained HTML file, a DIY build companion (with an opt-in SketchUp connector), and a no-notes talk coach.
- **Authoring tools** - writing and validating Claude Code skills and agents, auditing prompts, and syncing Claude Code assets into OpenCode.
- **Mods** - the **Dashboard**, one pane beside the chat where any installed plugin can show its own panel, and **mod-kit**, the kit and the `mod-builder` skill for making your own mod, with a validator that checks it before you share it.

If you only want to install, jump to [Quick install](#quick-install). Add the marketplace once, then install the plugins you want. The mods have their own guide in the [Dashboard README](./plugins/marketplace-dashboard/README.md).

## Mods

A mod is a plugin that draws on Claude Code's own screen, as a pane beside the chat, a band above the prompt, a status line entry or a pop-up message. Two plugins here make mods work together:

- **[marketplace-dashboard](./plugins/marketplace-dashboard/README.md)** is one pane where every installed plugin's panel appears.
- **[mod-kit](./plugins/mod-kit/README.md)** is the toolchain for building your own mod, made of the `mod-builder` skill, the mod validator and the panel registry the Dashboard reads.

The full guide is the [Dashboard README](./plugins/marketplace-dashboard/README.md), which covers how the mods fit together, the install order, building a mod and the validations.

## Quick install

In Claude Code, add this marketplace once. **Use the SSH form** - the plugin
marketplace install path requires SSH auth even if HTTPS works for everything else:

```text
/plugin marketplace add git@github.com:YoungLeadersDotTech/young-leaders-tech-marketplace.git
```

Then install whichever plugins you want by name:

```text
/plugin install marketplace-dashboard@young-leaders-tech-marketplace
/plugin install skills-toolkit@young-leaders-tech-marketplace
/plugin install terminal-setup-macos@young-leaders-tech-marketplace
/plugin install update-readme@young-leaders-tech-marketplace
```

Or browse interactively:

```text
/plugin
```

After installing, run `/reload-plugins` to activate them in the current session.

### "Permission denied (publickey)" when adding the marketplace?

You don't have SSH auth set up for GitHub yet. The fix is to run `gh auth login` once
for HTTPS and once for SSH (pick the SSH protocol on the second run, accept the
default key). HTTPS handles regular Git operations; SSH is what
`/plugin marketplace add git@github...` actually uses.

> HTTPS is used for regular Git operations. SSH is required for the plugin
> marketplace install command (`/plugin marketplace add git@github...`). If you
> skip SSH auth, you'll see "Permission denied (publickey)" when trying to
> install plugins.

### Other ways to add the marketplace

| Form | Command | When |
|---|---|---|
| SSH (recommended above) | `/plugin marketplace add git@github.com:YoungLeadersDotTech/young-leaders-tech-marketplace.git` | Works once SSH auth is set up |
| HTTPS git URL | `/plugin marketplace add https://github.com/YoungLeadersDotTech/young-leaders-tech-marketplace.git` | If you only have HTTPS auth and the marketplace download path doesn't trip on it |
| GitHub shorthand | `/plugin marketplace add YoungLeadersDotTech/young-leaders-tech-marketplace` | Works when `gh` is authenticated |
| Local path | `/plugin marketplace add ./local-clone-path` | For local development |
| Direct JSON URL | `/plugin marketplace add https://github.com/YoungLeadersDotTech/young-leaders-tech-marketplace/raw/master/.claude-plugin/marketplace.json` | Fallback only |

Verify with `/plugin marketplace list`.

## Available plugins

| Plugin | Version | What it does |
|---|---|---|
| [marketplace-dashboard](./plugins/marketplace-dashboard/README.md) | 0.55.2 | One pane beside the chat where any installed plugin's panel appears. Built-in panels: Session control, Decision, Next steps and Config. Needs `mod-kit`, which installs with it. |
| [mod-kit](./plugins/mod-kit/README.md) | 1.19.1 | The kit for Claude Code mods: the Mod check pane, the `mod-builder` skill, the mod validator, the panel registry the Dashboard reads, copyable pane components and the pane design pattern. |
| [skills-toolkit](./plugins/skills-toolkit/README.md) | 3.1.1 | Authoring and validating Claude Code skills and agents with a real script-backed check (description cap, PII, em dash, task completeness, vague ask-user prose), not a self-scored rubric. |
| [terminal-setup-macos](./plugins/terminal-setup-macos/README.md) | 1.5.5 | Idempotent macOS terminal installer covering Ghostty, Oh My Zsh, Powerlevel10k, Glow and MesloLGS Nerd Font, plus optional markdown-preview and clickable-path extras. |
| [update-readme](./plugins/update-readme/README.md) | 1.2.1 | Type-driven README updater. Detects the repo family, confirms it with you, asks for style, audience and depth, then generates a matched README preview before writing. |
| [diy-build-companion](./plugins/diy-build-companion/README.md) | 2.1.1 | Plan and run DIY builds with energy-aware work blocks, enforced breaks and an inline child-safety veto gate. Project state lives in the build repo. |
| [opencode-sync](./plugins/opencode-sync/README.md) | 1.8.1 | Keep one set of agents usable on both Claude Code and OpenCode: generate OpenCode agents, commands and MCP config from Claude sources, validate both runtimes' rules, and detect drift. |
| [enablement-html-renderer](./plugins/enablement-html-renderer/README.md) | 1.6.4 | Packages finished enablement material into one self-contained HTML file where the reader toggles the format: bullets, prose, diagram, comic or cheat sheet. |
| [prompt-auditor](./plugins/prompt-auditor/README.md) | 0.1.0 | Deterministic offline auditor for skills, agents and prompts. Runs static checks over a folder of `SKILL.md`, `AGENTS.md` or `CLAUDE.md` files and prints findings, critical first. |
| [no-notes-talk-coach](./plugins/no-notes-talk-coach/README.md) | 1.1.0 | Learn a talk off without notes: turns a deck or script into a rehearsal pack and an offline HTML coach with a chapter map, cue words, a timed drill, a self-quiz and a plan that counts back from talk day. Tailored for ADHD, useful for all. |
| [diy-sketchup-mcp](./plugins/diy-sketchup-mcp/README.md) | 0.1.0 | The opt-in SketchUp add-on for `diy-build-companion`. That plugin already carries the SketchUp tips and guidance; this one only registers the community SketchUp MCP server so Claude Code can drive SketchUp desktop. **Warning: it includes `eval_ruby`, which runs arbitrary Ruby, so enable it only when you want it.** Setup and trust guidance are in its [README](./plugins/diy-sketchup-mcp/README.md). |

## The Dashboard

Think of the Dashboard as the front desk of your Claude Code session. One pane opens beside the chat, and any installed plugin can show a panel in it. Install it with `/plugin install marketplace-dashboard@young-leaders-tech-marketplace`; it needs `mod-kit`, which installs with it. Here is who you meet when you walk in:

- **Session control** - every live Claude Code session on your machine, with its state, folder and where it runs.
- **Decision** - what you are being asked to judge, drawn while a question box is open.
- **Next steps** - the steps a marketplace lists in its own `.claude-plugin/next-steps.json`, each with a **Copy** button.
- **Config** - the settings of every installed mod. Every setting is a tick or a pick, never free text.
- **Guest panels** - any plugin can add its own. One that fails its checks is greyed out with the reason.

![The Dashboard beside a chat, one panel at a time: Session control with its sessions](./plugins/marketplace-dashboard/docs/screenshots/dashboard-feed.svg)

*An illustration with made-up project names. The layout and wording follow the real pane.*

On a Mac, install `terminal-setup-macos` first (`/plugin install terminal-setup-macos@young-leaders-tech-marketplace`, then run its `terminal-setup-install` skill) for a terminal set up for the Dashboard.

For full details about the Dashboard, go to the [Dashboard README](./plugins/marketplace-dashboard/README.md), which covers the install order, how the mods fit together, what every panel does, adding a panel from your own plugin, [building a mod with `/mod-kit:mod-builder`](./plugins/marketplace-dashboard/README.md#building-a-mod-with-mod-kitmod-builder) and [the validations](./plugins/marketplace-dashboard/README.md#validations).

## Local development helper

If you've cloned this marketplace and want to install a plugin straight from disk
(useful while authoring), the bundled helper script wraps each plugin's own
`install.sh`:

```bash
./install-plugin.sh list
./install-plugin.sh install skills-toolkit
```

Each plugin's `install.sh` runs in `--global` mode by default. This path is for
local development; published consumers should use `/plugin marketplace add`
above instead.

## Adding a plugin

1. Create a new directory under `plugins/<name>/` with this layout:
   ```text
   plugins/<name>/
   ├── .claude-plugin/
   │   └── plugin.json
   ├── commands/         # optional
   ├── agents/           # optional
   ├── skills/           # optional
   ├── README.md
   └── VERSION
   ```

2. `plugin.json` requires the standard fields plus arrays for whichever artefact
   types you ship:
   ```json
   {
     "name": "your-plugin-name",
     "description": "Clear description front-loading auto-invoke triggers. Max 250 chars. No em dashes. No forward slashes in description.",
     "author": {
       "name": "Young Leaders Tech",
       "url": "https://youngleaders.tech"
     },
     "homepage": "https://github.com/YoungLeadersDotTech/young-leaders-tech-marketplace",
     "version": "1.0.0",
     "commands": ["./commands/your-command.md"],
     "agents": ["./agents/your-agent.md"],
     "skills": ["./skills/your-skill"]
   }
   ```

3. Skills live directly under `plugins/<name>/skills/<skill>/` (flat layout).

4. Register the plugin in `.claude-plugin/marketplace.json` at the repo root.

5. Open a PR. Once merged, run `/reload-plugins` to pick up the changes.

A plugin that ships a mod also lists `mod-kit` under `dependencies` in its `plugin.json`. For the full authoring and validation workflow with description quality scoring and PII checks, install `skills-toolkit`; for a mod, use `/mod-kit:mod-builder`.

## Marketplace structure

```text
.claude-plugin/marketplace.json     # registry (semver, plugin entries)
install-plugin.sh                   # browse + install helper
plugins/
├── marketplace-dashboard/          # the Dashboard pane
├── mod-kit/                        # mod kit, mod-builder, mod validator
├── skills-toolkit/
├── terminal-setup-macos/
├── update-readme/
├── diy-build-companion/
├── diy-sketchup-mcp/
├── opencode-sync/
├── enablement-html-renderer/
├── prompt-auditor/
└── no-notes-talk-coach/
README.md                           # this file
```

## License

MIT - see [LICENSE](./LICENSE). You are free to use, modify, and distribute these plugins; attribution appreciated.

## Maintainer

Young Leaders Tech &middot; <https://youngleaders.tech>

<!-- Last verified: 2026-12-12 -->
