# Young Leaders Tech Marketplace

A small, opinionated Claude Code plugin marketplace. Works with both Claude Code and [OpenCode](https://opencode.ai) (each plugin's skills are exposed via `opencode.json`, and `AGENTS.md` carries the cross-runtime resolution rules).

## What this is

A personal marketplace of plugins you can install one at a time. They cover three things:

- **Everyday tools** - a kitted macOS terminal in one shot, README refreshes, enablement material packed into one self-contained HTML file, a DIY build companion (with an opt-in SketchUp connector), a no-notes talk coach, and a prompt auditor.
- **Authoring tools** - writing and validating Claude Code skills and agents, and syncing Claude Code assets into OpenCode.
- **Mods** - the **Dashboard**, one pane beside the chat where any installed plugin can show its own panel, and **mod-kit**, the kit and the `mod-builder` skill for making your own mod, with a validator that checks it before you share it.

Each plugin is self-contained, with its own version, manifest and README. Add the marketplace once and Claude Code picks up everything in `plugins/`.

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

You don't have SSH auth set up for GitHub yet. The fix: run `gh auth login` once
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
| [terminal-setup-macos](./plugins/terminal-setup-macos/README.md) | 1.5.3 | Idempotent macOS terminal installer covering Ghostty, Oh My Zsh, Powerlevel10k, Glow and MesloLGS Nerd Font, plus optional markdown-preview and clickable-path extras. |
| [update-readme](./plugins/update-readme/README.md) | 1.2.1 | Type-driven README updater. Detects the repo family, confirms it with you, asks for style, audience and depth, then generates a matched README preview before writing. |
| [diy-build-companion](./plugins/diy-build-companion/README.md) | 2.1.1 | Plan and run DIY builds with energy-aware work blocks, enforced breaks and an inline child-safety veto gate. Project state lives in the build repo. |
| [opencode-sync](./plugins/opencode-sync/README.md) | 1.8.0 | Keep one agent ecosystem usable on both Claude Code and OpenCode: generate OpenCode agents, commands and MCP config from Claude sources, validate both runtimes' rules, and detect drift. |
| [enablement-html-renderer](./plugins/enablement-html-renderer/README.md) | 1.6.4 | Packages finished enablement material into one self-contained HTML file where the reader toggles the format: bullets, prose, diagram, comic or cheat sheet. |
| [prompt-auditor](./plugins/prompt-auditor/README.md) | 0.1.0 | Deterministic offline auditor for skills, agents and prompts. Runs static checks over a folder of `SKILL.md`, `AGENTS.md` or `CLAUDE.md` files and prints findings, critical first. |
| [no-notes-talk-coach](./plugins/no-notes-talk-coach/README.md) | 1.1.0 | Learn a talk off without notes: turns a deck or script into a rehearsal pack and an offline HTML coach with a chapter map, cue words, a timed drill, a self-quiz and a plan that counts back from talk day. Tailored for ADHD, useful for all. |
| [diy-sketchup-mcp](./plugins/diy-sketchup-mcp/README.md) | 0.1.0 | The opt-in SketchUp add-on for `diy-build-companion`. That plugin already carries the SketchUp tips and guidance; this one only registers the community SketchUp MCP server so Claude Code can drive SketchUp desktop. **Warning: it includes `eval_ruby`, which runs arbitrary Ruby, so enable it only when you want it.** Setup and trust guidance are in its [README](./plugins/diy-sketchup-mcp/README.md). |

## The Dashboard

Install `marketplace-dashboard` with `/plugin install marketplace-dashboard@young-leaders-tech-marketplace`. It needs `mod-kit`, which installs with it. When the session asks whether to turn mods on, answer "Turn them on". The **Dashboard** pane then opens beside the chat when a session starts in a wide enough terminal; otherwise run `/marketplace-dashboard:show-dashboard`. If the pane cannot be placed, the status line shows a `Dashboard: ...` summary and a pop-up message says why.

What is in it:

- **Session control** - every live Claude Code session on your machine, with its state, folder and where it runs. Press a session to send it a message, open its tab, or reload its plugins. Typing into another session is off until you turn it on.
- **Decision** - what you are being asked to judge, drawn while a question box is open.
- **Next steps** - the steps a marketplace lists in its own `.claude-plugin/next-steps.json`, each with a **Copy** button for the command.
- **Config** - the settings of every installed mod, grouped by plugin. A toggle or choice steps when pressed, a several-of-a-list setting is a column of ticks, and every row has an `i` that says what it does and when it takes effect. No setting is free text.
- **Guest panels** - any plugin can add its own panel (see below). A panel that fails its checks is greyed out under **Not shown** with the reason, and a panel you chose to hide has a **Show** button.
- **Pins and order** - pin the panels you want first; the rest follow the plugins you used most recently.

The Dashboard says plainly what it writes or sends: the README lists every file, command and setting, and how to turn each off. Redact mode replaces session names with `Session 2`, `Session 3` and so on if you are sharing your screen.

### Add a panel from your own plugin

A plugin ships a `panel.json` at its root and sends the Dashboard plain data (a title, rows, buttons, an optional tree) through mod-kit's `$.modKit.setPanel`. A plugin can also declare its own settings in `panel.json`; they appear in the Config panel under its name. The panel contract is versioned, and the Dashboard tells you when a panel needs a newer Dashboard. The step-by-step is in the [Dashboard README](./plugins/marketplace-dashboard/README.md), under "Add a panel from your plugin".

A guest panel can also draw a tree. A tree row can carry a small `#71 ↗` link to a pull request, a count such as `(done 2/2) ↗` that opens that row's children right under the tree, and an Open in terminal button. In Config, **Show panels from these marketplaces** has a tick per marketplace: every marketplace is shown by default, and an unticked one is listed under **Not shown** with how to bring it back.

## Building a mod with `/mod-kit:mod-builder`

A mod is a plugin with a hooks module that draws a pane beside the chat, a band above the prompt, a status line entry or a pop-up message. `mod-builder` is the one way to start or change a mod, so every change goes the same way. Install `mod-kit`, then say "build a mod" or run `/mod-kit:mod-builder`. It asks once whether this is a **new mod** or a **change to an existing one**, then runs eleven steps and keeps a task list so a build that pauses shows where it stopped:

0. **Triage** - find the mod, read its README and recent changelog, and write down what you asked for in your own words. It removes only what you named.
1. **Load the authoring reference** - Claude Code's built-in `plugin-authoring` skill, which holds the mod API and how to turn on hot reload.
2. **Check mods can run here** - the Mod check pane must be green before anything is built on it.
3. **Draw first, or test first** - a new mod starts with the smallest version that draws one line, and you confirm you can see it. A change starts with a test that fails for the right reason.
4. **Write the logic** - following the list of what real sessions have shown about mods.
5. **Test and check** - `claude plugin test`, `claude plugin validate`, `tsc`, and the mod validator (below).
6. **See it on screen** - the pane is rendered at 54, 67 and 90 columns, every sentence going into the README or changelog is checked against that render, and you load it and look.
7. **Docs and versions** - a README that is a full, coherent update, a changelog that tells the truth, and the version files.
8. **Ship** - the checks, a pull request, and a merge only after you say so in that session.
9. **Roll out** - update the marketplace, update the plugin and reload.
10. **Record what was learned** - added to the gotchas list and, where the mod's files can show it, as a new validator rule.

If nobody is at the screen (a headless run or another agent started it), `mod-builder` still builds and tests, opens the pull request, then stops and lists the checks that are waiting for a person. It never merges on its own.

Mods follow one pane design pattern so they all read the same way: headings at the left edge, content two columns in, no line wider than the pane, colour by role, and every empty or failed state says what to do next. Reusable pieces (colours, pane opening with a fallback, layout and width helpers, a tree list) are in the mod-kit README to copy into your mod.

## Validations

Checks you can run before you share anything. All of them are standard command-line tools or standard-library Python 3, and none needs another plugin.

| Check | What it does | How to run it |
|---|---|---|
| Mod validator | Reads a mod's files and checks them against the rules mod-kit has learned from real sessions: calls spelled the way the engine needs, no fixed widths over the pane, one `tool.call` hook, a state contract that is shaped correctly, guest panels that name their own marketplace, settings that are declared and read, no private names in a public copy. | `python3 plugins/mod-kit/validators/mod_validator.py plugins/<mod>`, or `/mod-kit:run-mod-validator` |
| `claude plugin validate` | Claude Code's own check of a plugin's manifest, hooks and state types. | `claude plugin validate plugins/<mod>` |
| `claude plugin test` | Runs the mod's tests with the engine stubbed, each over the `terminal` and `desktop` surfaces. | `claude plugin test plugins/<mod>` |
| `tsc` | Type-checks the mod's TypeScript. Compare the count with `origin/main`, so only errors your change added are yours. | `tsc -p plugins/<mod>/tsconfig.check.json` |
| Ship check | Runs the whole list above for one plugin in one command and prints each count against a checkout of `origin/main`. | `python3 plugins/mod-kit/scripts/mod_ship_check.py plugins/<mod> --base-dir <checkout of origin/main>` |
| Claim check | Reads the newest changelog entry and a text copy of the drawn pane, and fails when a label the changelog says was removed is still drawn, or one it says is now shown is not. | `python3 plugins/mod-kit/validators/claim_render.py plugins/<mod>/CHANGELOG.md <render.txt>` |

**Reading the validator's output.** Each line is `FAIL` or `WARN` with the rule, the file and the line. A `FAIL` must be fixed before the mod is shared; a `WARN` is fixed too, or the pull request says why it stays. A rule that did not apply to your mod is listed as **skipped**, and a skipped rule is not a pass. Exit code 0 means no `FAIL`, 1 means at least one, 2 means the folder is not a mod, and 3 means a check crashed so the run is incomplete.

For skills and agents, install `skills-toolkit`: its validator checks a `SKILL.md` or agent file the same way, with a real script rather than a score a model gives itself.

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
