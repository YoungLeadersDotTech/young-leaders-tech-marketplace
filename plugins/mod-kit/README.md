# mod-kit (v1.19.1)

Shared kit for Claude Code mods. A mod is a plugin with a hooks module that can draw a pane beside the chat, a band above the prompt or a status line entry.

**Status: 1.19.1.** The Mod check pane, the `mod-builder` skill, the mod validator, the **panel registry** (`$.modKit`) that lets any plugin add its own panel to the `marketplace-dashboard` pane (panel contract 8), the catalogue components to copy and the **pane design pattern** every mod here follows. Recent: 1.19.0 adds panel contract 8 (count links, small pull request links and Open in terminal in a tree). CHANGELOG.md has every version.

## Get started

Install with `/plugin install mod-kit@young-leaders-tech-marketplace`. When the session asks whether to turn mods on, answer "Turn them on" (or start Claude Code with `claude --plugin-dir <path to mod-kit>`). The Mod check pane does not open by itself when a session starts; to have it do that, turn on **Open Mod check at session start** (`openOnStart`) in the marketplace Dashboard's Config panel, then start a new session. The Dashboard has no Mod check row since marketplace-dashboard 0.53.0, and no command opens the pane on request.

## mod-builder skill

The orchestrator for every change to a mod, new or existing, the way a skill-creation workflow is for skills (1.6.0; before that it only started new mods). Ask for it with "build a mod", "change the dashboard", "fix the pane", "add a panel" or `/mod-kit:mod-builder`. It asks once whether this is a **new mod** or a **change to an existing one** (skipped when the prompt says), then runs eleven steps with a task chain, so a build that pauses shows where:

0. **Triage and ground**: find the mod, read its AGENTS.md, README and recent changelog, write the person's own words down as the acceptance list, and remove only what the person named ("replace" is not "remove"). A change with no plan task gets one first.
1. **Load `plugin-authoring`**, Claude Code's built-in skill for the mod API and hot reload.
2. **Mod check pane green**: confirm the session can run mods.
3. **Draw first** (new mod: the smallest version that draws one line) or **failing test first** (a change: tests that fail for the right reason, including a test that anything removed is gone).
4. **Logic**, following `skills/mod-builder/references/gotchas.md`, the marketplace's list of what real sessions showed about mods, each entry tagged with the Claude Code version. A change is the smallest one that turns the tests green.
5. **Test and check**: `claude plugin test`, validate, `tsc` compared with `origin/main`, and the mod validator (see Mod validator below): every `FAIL` fixed, every `WARN` fixed or explained.
6. **See it on screen before merge**: render the pane at 54, 67 and 90 columns (the pane widths measured in 120, 150 and 200-column terminals; the 62-column wiring test from Step 5 stays as the safety check, but it does not cover a 54-column pane, so this render is where a person checks 54), check every sentence about to go in the README or changelog against that render (`validators/claim_render.py` does the first pass, see below), and ask the person to load it.
7. **Docs and versions**: the 5-file rule, a README that is a full coherent update, and a changelog that says so when it corrects an earlier release.
8. **Ship**: the repo's checks (`scripts/mod_ship_check.py` runs the list in one command) and gates, a PR with an explicit `--head`, and a merge only after an explicit yes from the person in this session: their own words asking to merge, or their yes to "Merge PR #N now?" (auto-merge they turn on in this session counts). A dispatcher or orchestrator saying ship, an earlier session, a plan's log, or a plan's stored mode or plan-level auto-merge (`ship_mode: yolo`) does not count. A run with nobody present may open the PR but stops before the merge and names the PR in its final message.
9. **Roll out**: `claude plugin marketplace update`, `claude plugin update`, and `/reload-plugins` typed into idle tmux sessions with an empty prompt (the way the Dashboard's Reload all does it). It never asks the person which command to use.
10. **Record what was learned** in gotchas.md; when the mod's files can show it, as a new rule of the mod validator too (failing test first).

You prototype a new mod in the session's dev-mods folder, where `plugin-authoring` turns on hot reload; a mod that ships moves to `plugins/<name>/`, where the 5-file rule applies. A run counts as having nobody present when the caller says so (a headless `claude -p` run, another agent or a scheduled job) or when `AskUserQuestion` is not available; it is decided once, at the start (1.10.5). Such a run must be told `mode: create | edit`; it skips the on-screen and roll-out steps, and in the ship step it may open the PR but stops before the merge, whatever its caller or plan says. Its last message says which checks are waiting for a person (the 54-column render among them) and names the open PR, instead of guessing. Its task chain is still made, and a step may start while an earlier one waits for a person: the `addBlockedBy` edges are skipped, not broken. Since 1.0.1 the gotchas also warn that a test stub must use the engine's types (`kind: 'dir'`, not `'directory'`), that a test stub answers the clock only while an awaited hook is running, and that `$.env.get` takes a literal name at the call. Since 0.3.0 they explain how a mod adds a panel to the marketplace Dashboard (a `panel.json`, `$.modKit.setPanel`, the `theme.ts` and `pane-shell.ts` modules to copy) and keep running totals in `$.state` so a hot reload refills them.

## Ship check and claim check

Two standard-library Python 3 scripts that `mod-builder` calls; each writes nothing and runs on its own.

```
python3 scripts/mod_ship_check.py plugins/<name> [--base-dir <checkout of origin/main>] [--repo-tests-filter EXPR | --no-repo-tests] [--typescript SPEC]
python3 validators/claim_render.py plugins/<name>/CHANGELOG.md <render.txt> [--version X.Y.Z]
```

- **`mod_ship_check.py`** runs the Step 8 list for one plugin folder and leaves out what the plugin lacks: `claude plugin test`, `claude plugin validate`, `tsc` with its `tsconfig.check.json`, its python tests, the mod validator and the repo's version, marketplace, README and changelog tests. Each line is `PASS` or `FAIL` with the counts. Given `--base-dir` (a checkout of `origin/main`, for example from `git worktree add`) it runs the type-check and the two test suites there too and prints each count against the base, such as `type errors no change (3); 0 new` or `fail +2 (was 0)`, so a failure the base already has is not yours. Type errors are matched one by one (file, code and message, not line number), because a fresh base checkout lacks the engine-written types and has errors of its own that must not hide the ones the branch added. The mod validator line names every failing rule with its count (`MOD-PUBLIC-001 x15, MOD-SKILL-001 x1`), the same for any rule. The repo version tests use this marketplace's pytest filter by default; `--repo-tests-filter` changes it, `--no-repo-tests` drops the step, a filter that matches nothing passes with a note, and `--typescript` sets the package `npx` runs `tsc` from. Without `--base-dir` the counts say "no baseline run" and any non-zero exit fails. Exit 0 when every step passed, 1 otherwise, 2 for a folder with no `.claude-plugin/plugin.json`.
- **`claim_render.py`** reads the newest changelog entry (or `--version`) and a text file holding the drawn pane. A claim is a sentence that names something on screen (label, button, heading, row, line and the like) and puts a label in "double quotes" or `backticks` after a verb: "removed", "dropped" or "no longer shows" means the label must not be in the render; "added" or "now shows" means it must be. A label matches as a whole word, case-sensitive. A sentence with no such word ("removed `register.tsx` from the build") is not a claim, and a claim that quotes no label is not read, so a person still checks the rest. Exit 0 when every claim holds (or there was nothing to check, which it says), 1 when one does not, 2 when a file or the version is missing.

Both are tested in `tests/test_ship_check.py` and `tests/test_claim_render.py` (`python3 -m pytest plugins/mod-kit/tests -q`).

## Mod validator

A deterministic check of a mod's files, built so anyone can run it on its own. It is standard-library Python 3 with no other plugin, no PyYAML and no network, and it writes nothing. From a checkout, or from an installed `mod-kit`:

```
python3 validators/mod_validator.py plugins/<mod name>
```

The argument is the mod's plugin folder (the one with `.claude-plugin/plugin.json`). It prints one line per finding, `FAIL` or `WARN`, with the rule id, the file and the line, then lists any rule it skipped and why. `--json` prints one JSON object instead, and `--config <file.json>` lays other values over `validators/data/` for that run. Exit 0 means no `FAIL`, 1 at least one `FAIL`, 2 that the folder is not a mod (it has no `.claude-plugin/plugin.json`), 3 that no rule failed but a check crashed, so the run is incomplete (the crash is named in the skipped list). A skipped rule is not a pass. The `run-mod-validator` skill (`/mod-kit:run-mod-validator`) runs the same command, and `mod-builder` Step 5 runs it before every mod change merges. When the gate (`MOD-GATE-001` or `MOD-GATE-002`) flags a name or a path, change the mod, not the settings: another plugin's name or data path comes out of the mod's files, and the programs a mod supports go in one table file that every other file asks by id, listed under `host_files` in `validators/data/gate.json` (keyed by the mod's name, host names only). `allow_names` and `allow_phrases` are for a name the mod really depends on, never to quiet a finding.

Its layout follows the AIQA validators: the runner `validators/mod_validator.py`, the rule catalogue in `validators/rules/*.json` (id, claim, kill condition, severity, the check that implements it, and the gotcha it came from), the checks in `validators/checks/`, the settings in `validators/data/*.json`, and the tests in `validators/tests/` (`python3 -m pytest plugins/mod-kit/validators/tests -q`). Rules are JSON, not YAML, so the runner needs nothing installed.

What it checks:

- **The gate** (`MOD-GATE-001`, `MOD-GATE-002`, from plan task T-12-26h): a mod's hooks (`.ts`, `.tsx`) and `data/` (`.json`) name no other plugin, marketplace or host program, and read no path under another plugin's data (the folders listed as `coupling_paths` in `validators/data/gate.json`). The names to look for are found from the marketplace the mod sits in (its sibling plugins and `marketplace.json`) plus `host_names` in `validators/data/gate.json`, which a mod may use only in the files `host_files` lists for it, keyed by mod name (a mod's own table of the programs it supports, such as the Dashboard's `hooks/terminals.ts`: a host name in that file is not a finding, anywhere else it is, and a plugin name there still is); the allowlist (`allow_names`, `allow_phrases`) and the coupled paths are in the same file. The gate runs only for the mods named in `applies_to` in that file (the Dashboard today), so no rule's code holds a plugin name; for any other mod it reports itself skipped.
- **Gotchas decided by files alone**: a literal name at each `$.env.get` and `$.state` call, `kind: 'dir'` never `'directory'`, no `$.fs` delete, a not-placed `ui.open` stub with a `reason`, a `process.run` result stub with both truncation flags, no `ansi:` colour, no `e.viewport` sizing, no fixed width over 62, a 62-column test for a mod that draws a pane, no open-that-can-throw before a session.start hook's first open, one unmatched `tool.call` hook, no plugin noun read as a value, no `$.prompt.submit` of a `/` text, no `types` or default `skills` entry in `plugin.json`, and a state contract that starts with `export type`, ends with no `export {}` and imports nothing.

- **Guests, settings and the public copy** (1.12.0, fixed in 1.12.3), one table of every rule beyond the two groups above:

| Rule | Severity | Finds | Settings (`validators/data/`) |
|---|---|---|---|
| `MOD-GUEST-001` | FAIL | A hook reads a state atom (`{ plugin, key }`) or a literal `/config` row of another plugin around the mod (a file name such as `package.json` is not a row) | `guest.json`: `shared_state_plugins` (the kit registry) |
| `MOD-GUEST-002` | FAIL | A guest panel file (`panel.json`, `panels/<id>.json`) with no `sourceMarketplace` or one that is not the marketplace the plugin ships from, or a built-in id the host never yields (a yielded id is taken at any contract) | `guest.json`: `host_mods`, `yielded_builtin_ids`, `other_builtin_ids` (a test holds the yielded list equal to the Dashboard's `BUILTIN_PANEL_IDS`) |
| `MOD-CONFIG-001` | WARN | A `userConfig` key in `plugin.json` that no hook reads as a name or string (a method call such as `items.sort(` does not count) | none |
| `MOD-CONFIG-002` | FAIL | A setting a hook reads by a literal key (`options.<key>`, `'<plugin>.<key>'`) that `plugin.json` does not declare | none |
| `MOD-CONFIG-003` | FAIL | Text in a hook that says `/config` while `plugin.json` declares no `userConfig`: nothing of the mod's is on that page, so the hint is a dead end | none |
| `MOD-CONFIG-004` | FAIL | A plugin named under `own_store` (its settings live in the Dashboard's settings file) that still declares a `userConfig` key, which Claude Code would list on its own `/config` page | `config.json`: `own_store` |
| `MOD-CONFIG-005` | FAIL | A `userConfig` key also declared by another plugin that ships with it, so it shows twice in `/config` with two values | `config.json`: `ships_together` |
| `MOD-SKILL-001` | WARN | A skill that opens, focuses, reads, shows or switches to a panel or plugin that is neither the mod's own nor a declared dependency; one finding per plugin in each skill | `guest.json`: `open_verbs`, `panel_words` |
| `MOD-PUBLIC-001` | FAIL | In a mod listed under `public_mods`, a file the public copy ships (hooks, skills, scripts, data, panel files, README, the manifest description; internal-only blocks, tests, fixtures and the changelog left out, and an install line `/plugin install <plugin>@<source marketplace>` read as the public sync rewrites it) that holds `/<plugin>:<skill>`, `Skill("<plugin>:<skill>")`, a backticked `<plugin>:<skill>` in Markdown or `<plugin>@<marketplace>` for a plugin or marketplace outside the public list | `public.json`: `public_mods` (also the plugins `scripts/sync_public_marketplace.py` publishes), `public_plugins`, `public_marketplaces`, `placeholders`, `left_out_of_public_copy`, `never_read`, `not_advice` |
| `MOD-PUBLIC-002` | FAIL | In a mod listed under `private_term_mods`, a private word in any file a public reader sees, whatever the folder or suffix (only `never_read` is skipped, and the report says what it skipped), in a file's path and in the manifest `author`. Case does not matter; `-`, `_`, a space or a line break between the words, or none, is one word, and a name is a whole word (`fox tabs` is not a hit when the term is `fox-tab`). A name prefix such as `red-` is a hit wherever it is written, even on its own in a string or a pattern. Adjacent string literals are joined and `\u` escapes decoded first. A file it cannot read (a link, over 2 MB, a NUL byte, not UTF-8) is itself a finding. A word built at run time is not seen | `public.private.json` (not in the public copy): `private_terms`; `public.json`: `private_term_mods`, `left_out_of_public_copy`, `never_read`. With no term list in the copy, the rule skips and says so; the public sync hands the list to the copy's own validator and refuses on any hit |
| `MOD-BUILD-001` | FAIL | Any mod: a `.js` file that has a `.ts` or `.tsx` of the same name beside it (a `tsc` run without `noEmit` writes these; they go stale and ship). Each `tsconfig` of the mod sets `noEmit` | none |
| `MOD-PUBLIC-003` | FAIL | In a mod listed under `public_mods`, a file under `tests/` or `fixtures/` that calls a skill (`skill:`, `command:`, `Skill()`, the first argument of a call, or a typed `/plugin:skill`) of the mod or of a public plugin beside it, that the plugin no longer ships (`skills/<name>/SKILL.md` or `commands/<name>.md`) | `public.json`: `public_mods`, `public_plugins` |

  A rule skips itself (and says why) for a mod it does not apply to: no panel file for `MOD-GUEST-002`, a mod outside `public_mods` for `MOD-PUBLIC-001`. Panel ids and plugin names come from the files beside the mod, so no rule's code holds a plugin name.

It is a reader, not a TypeScript compiler: it blanks comments and string text, then looks at calls and braces, so a hit is evidence to read, and a mod it cannot read is reported rather than guessed at. Gotchas that need a running session (reload and fork behaviour, hook overlap, how a pane looks) stay in `skills/mod-builder/references/gotchas.md` and in `mod-builder` Step 6. A new rule starts as a failing test in `validators/tests/`; see `mod-builder` Step 10.

## Pane design pattern

How a mod looks, so every pane, band and Dashboard panel in this marketplace reads the same way: [skills/mod-builder/references/pane-design.md](skills/mod-builder/references/pane-design.md). In short: panel headings at column 0, every line inside a panel at 2, detail about one item at 4; no line wider than the pane (measured in terminal columns: a CJK character or an emoji is 2), and long lines wrap under their own start; a task row leads with its own mark (`✓` or `·`) and a finished one is dim; brackets only on actions, while rows you move through (lists, tasks, targets) are plain; only `✓ ! ✗` as marks, colours by role from `theme.ts` (cyan for headings and links only, yellow only for what needs action, every empty or waiting line muted at 4.5:1 or better); secondary buttons (Pin, Copy, Close) `dimColor`; no validator rule codes in a pane; a status already drawn is not drawn again; what the selected item holds under `Selected: <name>`; every empty, waiting and failed state says what to do next. It ends with a review checklist, and `mod-builder` points to it while building and testing. Its code is the `layout.ts`, `theme.ts`, `copy.ts`, `pane-shell.ts` and `tree-list.ts` catalogue modules.

## The `eval-design` evaluator

Noor Halden [Eval Design] is a designer evaluator for any visual artifact: a web page, an HTML tool, a slide, a mod pane or Dashboard panel, a status line or a terminal layout. Ask for it by name ("run eval-design on this pane", or `@mod-kit:eval-design`). It scores five criteria from 0 to 100, each with a line of evidence naming the file and line:

| Code | Criterion | What it looks for |
|---|---|---|
| DSGN-1 | Hierarchy | The eye lands on the most important thing first; one primary action per view |
| DSGN-2 | Layout and space | A few alignment lines or indent columns, a spacing scale, nothing wrapping by accident at the narrowest width |
| DSGN-3 | Type and colour by role | A short type scale, colour from the theme by role, 4.5:1 text contrast in every theme, colour never alone |
| DSGN-4 | Consistency and restraint | The same thing looks the same everywhere, and it reuses the system it belongs to |
| DSGN-5 | States and edges | Empty, waiting, failed, overflow and focus states are designed, not left to chance |

Before scoring it always reads [references/design/visual-design.md](references/design/visual-design.md) and section 8 of [references/design/terminal-and-dashboard-design.md](references/design/terminal-and-dashboard-design.md) (how to judge from code); for anything drawn in a terminal it reads all of the terminal reference, and for a mod pane the pane design pattern and its checklist as well. It reads code, not pixels, says which copy of each reference it read, and says when it used a screenshot or a test snapshot. It judges how a thing looks, not how a mod behaves.

## Mod check pane

Opens when a session starts with **Open Mod check at session start** on in the Dashboard's Config panel (a mod can also open it with a call to `$.modKit.openCheck()`; the Dashboard no longer has a button for it), before the git and gh checks run (the plugin's own file is read first, so the first line can name the version): it shows `checking git, gh and file access…` until they answer. The first line, at column 0, says which version loaded (`mod-kit 0.7.2 loaded`). Then one row per real check at column 2, `✓` or `✗` (laid out by the pane design pattern above); when a row fails, a line under the rows points to "Reading the Mod check pane" below. On a re-run the last rows stay, dimmed, until the new results replace them:

- **git**: `git --version` runs.
- **gh**: `gh auth status` succeeds (fails as "not logged in", "not installed" or "timed out", meaning no answer within 5 seconds; git can time out the same way).
- **Can read files**: the mod can read its own `plugin.json`.

Below the rows, one plain sentence appears only when your terminal's width changes where the Dashboard goes: under 110 columns it shows along the bottom ("Your terminal is 94 columns wide, so the Dashboard shows along the bottom. Make it at least 144 wide to have it open at the side."), from 110 to 143 it opens at the side only when you ask for it, and from 144 nothing is said. Under a **Details** heading, a **Show** button reveals **Loads this session**, which goes up each time an edit hot-reloads the mod, and **Subagent tool calls seen**, a count that never names an agent (a `/btw` fork, made by pressing `f` in the `/btw` panel, counts here too; a plain `/btw` has no tools). When the pane cannot be placed, the status line says `Mod check: checking git, gh and file access` while they run, then the summary and the engine's reason appear in the status line and a toast instead, for example `Mod check: 2 pass, 1 fail. Pane could not be placed: terminal too narrow.`

Whether the engine refused any of the mod's hooks is not something a mod can see from inside. Check it before loading with `claude plugin validate <path to mod-kit>` (`plugins/mod-kit` in a checkout of this repo), and in a session with the debug log (`claude --debug`).

Rows are painted by role (headings, `✓`, `✗`, notes) through `hooks/theme.ts`; see Pane colours below.

## Panel registry (`$.modKit`)

A plugin noun, so only plain data crosses it and each method takes one object. List `mod-kit` under `dependencies` and guard every call with a `try`, since a missing kit makes the call throw (a noun cannot be read as a value):

| Method | What it does |
|---|---|
| `contractVersion()` | The panel contract this kit implements (8 since 1.19.0, which added tree node `view` and `links` and the `terminal` action; 7 since 1.18.0, which made a tree node's `open` button a plain open and drew a selected node's buttons first; 6 since 1.16.0, which added guest settings; 5 since 1.7.0, which added a `tree` in a view and `suggestPinned` in a declaration; 4 since 1.5.0, which added more than one panel per plugin; 3 since 1.2.0, which added `planLoaded`; 2 since 0.6.0, which added `touch`); a `panel.json` or `panels/<id>.json` names the one it needs, and a panel written for 1 still runs. An extra panel (`panels/<id>.json`) names 4 or more, so the Dashboard says "needs panel contract 4, mod-kit has 3" for it on an older kit and still draws the plugin's first panel |
| `setPanel({ id, view, plugin, root })` | Set or replace a guest's view, plain data within the Dashboard's view limits (`hooks/view-limits.ts` in `marketplace-dashboard`). The same plugin and id replace, so a hot reload never registers twice, and another plugin reusing the id never overwrites it. A plugin with several panels calls it once per panel, each with its own `id` (the one in that panel's declaration): the registry key is plugin and id together, so the second panel never replaces the first |
| `registerPane({ id, paneId, plugin, root })` | Register a guest that draws its own pane |
| `listPanels()` | Every registered panel |
| `version()` | The kit's own version from its `plugin.json` (0.4.0 and later), so a host can show which kit loaded even from a `--plugin-dir` copy. Only a semver of at most 40 characters is returned (`kitVersion`, 0.5.0), else `''` |
| `planLoaded({ slug })` | "The host's plan state is read" (contract 3): the Dashboard calls it after a session start, `--resume` or a plan change; a plugin that already requires mod-kit hooks `on('modKit.planLoaded')` and refreshes; a guest that must work without mod-kit hooks the engine's `state.set` for `marketplace-dashboard.plan` instead. The kit stores nothing and checks the shape. See pane-design.md section 10 |
| `touch({ plugin, root })` | "This plugin was just used" (contract 2): the Dashboard moves the plugin's panel up (every panel the plugin has, since use is the plugin's; it takes no panel id), as it does for the plugin's skills, commands, agents and MCP tools. For anything Claude Code does not report to other plugins, such as a hook doing work. Counted only for an installed plugin from its own install folder. A shell hook cannot call it; it writes a stamp file instead (see the `marketplace-dashboard` README) |
| `installedPlugins()` | Installed plugins with their install paths, from `installed_plugins.json` (a user-scope install wins) plus the plugins `$.command.list()` names |

Guests pass `plugin: $.plugin.name` and `root: $.plugin.root`, so the dashboard can find their `panel.json`: `installed_plugins.json` does not list a `--plugin-dir` copy, and another plugin's `plugin.register` never reaches the kit's hooks. The registry is kept in `$.state`, so it survives a hot reload of the kit. A guest's `panel.json` follows `schemas/mod-panel.schema.json`; so does each extra `panels/<id>.json` (file name equal to its id, a safe name, at most 8 extras, `contractVersion` 4 or more; see `schemas/mod-panel-files.schema.json`). A Dashboard older than contract 4 never opens `panels/`, so it keeps drawing the first panel. See the `marketplace-dashboard` README for a worked example.

## Settings

mod-kit declares no settings in `plugin.json`, because Claude Code lists every `userConfig` field on its own `/config` page and a mod cannot hide one. Its two settings, **Pane colours** and **Open Mod check at session start**, are kept in `settings.json` in the Dashboard's folder and changed in the `marketplace-dashboard` Config panel. mod-kit works alone: with no Dashboard it uses the defaults (`claude-code` colours, Mod check opened only on request), and to change them you install the Dashboard. If you want to configure mods built with mod-kit, install the Dashboard.

## Pane colours

Set **Pane colours** (`theme`) in the Dashboard's Config panel; the Dashboard and the Mod check pane both use that one value, kept in the Dashboard's `settings.json`. Without the Dashboard mod-kit runs on the defaults: `claude-code` (the default) uses Claude Code's theme colours, which follow your `/theme` (an "ANSI colours only" theme there gives your terminal's own palette); `dracula` pins the Dracula colours of the Ghostty setup `terminal-setup-macos` installs, with muted text raised to `#9aa5ce` (5.86:1 on `#282a36`) from Dracula's own comment colour, which was 3.03:1. A pane cannot paint in the terminal's palette directly on Claude Code 2.1.319: a named colour is drawn as a fixed 256-colour value and an `ansi:` colour is refused.

## Reading the Mod check pane

Turn on **Open Mod check at session start** in the Dashboard's Config panel and start a new session to check it before building a mod. Each `✗` row is a setup problem to fix before building a mod:

- `git` or `gh (not installed)`: install it.
- `gh (timed out)`: gh is installed but did not answer within 5 seconds, often a slow or offline network. Start a new session to check again.
- `gh (not logged in)`: run `gh auth login`.
- `Can read files` failing: the mod cannot read its own plugin folder.

The checks run afresh each time it opens. The width sentence is a tip, not a failure: a terminal under 110 columns puts the Dashboard along the bottom. **Subagent tool calls seen** (under Details) counts the tool calls that reach the mod from subagents.

**If no pane appeared**, look at the status line and for a toast. A `Mod check: ...` summary there means the mod is loaded but the pane could not be placed; the toast gives the engine's reason. If there is no summary either, the mod is probably not loaded. Check, in order:

- The session was started with mods on: answer "Turn them on" when asked, or start it with `claude --plugin-dir <path to mod-kit>`, or install `mod-kit` from the marketplace.
- `claude plugin validate <path to mod-kit>` passes.
- Start Claude Code with `--debug` and look for lines naming `mod-kit`: a refused hook or a module that did not load is reported there.

## Component catalogue

| Component | What it does | Tested on |
|---|---|---|
| Mod check pane (`mod-check`) | Environment checks, pane width, reload counter, skill reach, subagent calls, status line and toast fallback | terminal, desktop |
| Draw-first run (`showChecks` pattern, to copy for slow work) | Open the pane, show a checking line, do the slow work, write the result to `$.state`, clear the line in a `finally`; the newest run wins | terminal, desktop |
| Panel registry (`$.modKit`, `hooks/registry.ts`) | The noun guests call to add a panel to the dashboard; kept in `$.state` | live in a tmux-driven session (`claude plugin test` cannot reach a noun) |
| Installed plugins (`hooks/installed.ts`) | Every installed plugin with its install path; a pure core (`installedPluginsFrom`) plus a thin `$` wrapper | unit tests with plain fakes; live |
| PaneShell (`hooks/pane-shell.ts`, to copy) | Open a pane (pass `focus: true` only when a person typed the command that opens it, never for a model's or subagent's Skill call (the composer is empty while the model works, so the grant gives no protection) and never while the pane holds a question; a focused pane takes the next keys, so give no letter hotkey to a button that answers a question or approves something. The status line and toast text go through `statusText`, which drops control, C1 and bidi characters and clips to 200); when it cannot be placed, a summary in the status line and a toast with the engine's reason, worded "could not be placed" | unit tests; live (marketplace-dashboard) |
| Theme (`hooks/theme.ts`, to copy) | Pane colours by role (`ok`, `warn`, `fail`, `info`, `heading`, `command`, `muted`, `text`) and one mark per level; `claude-code` theme keys or `dracula` (muted held to 4.5:1 on its background by a test) | unit tests; live |
| CopyButton (`hooks/copy.ts`, to copy, with `theme.ts`) | Draw a command as text with a Copy button beside it; the press calls `copyAndTell`, which puts the text on the clipboard of the surface pressed on (`$.ui.copy`) and toasts what was copied, or why not. The text stays on screen for a surface with no clipboard | unit tests; wiring tests (marketplace-dashboard) |
| Layout (`hooks/layout.ts`, to copy) | The pane design pattern's columns (`INDENT.panel` 2, `INDENT.detail` 4), `wrapHang` (wrap at a space under the line's own start, never at column 0; one word longer than the line is cut after a hyphen, `@`, slash or colon when that keeps a third of the line), `buttonWidth` (the 4 columns of `[ ]`), `rowLines` (a view row as its screen lines, a long unbreakable value such as a PR link under its label) and the width helpers `charWidth`, `cellWidth` and `clipCells`: widths are terminal columns, so a CJK character or an emoji is 2 and a combining mark 0 | unit tests; wiring test at 62 columns (marketplace-dashboard) |
| TreeList (`hooks/tree-list.ts`, to copy, with `layout.ts`, which it imports for the width helpers) | Rows you walk with Tab or the arrows: `treeLabel` (one row as one line within the width in columns, badge kept unless its text is empty, top-level labels cut in the middle with `clipMiddle`, an optional row `mark` such as a done task's `✓`), `selectedMove`, `stripMarkdown` (drops bold marks, keeps code as written) and `windowRows` (a window around the selection that counts what it left out) | unit tests; the Dashboard's tree rows |
| Guest helpers (`hooks/guest.ts`, to copy unchanged into a guest) | What every guest panel writes the same way: `unshape` (a value under a shape tag), `cleanText` (error text for a toast: ANSI sequences, control, invisible and bidi characters out), `lockHeld` (a task lock, with the clock-slack rule) and `kitProblem` (no kit says nothing, a kit too old is said). A guest copies the file and never imports mod-kit, so it loads with no kit installed | unit tests; live in the guest panels that copy it |
| StatusBadge (`hooks/copy.ts`) | One mark per level (`ok`, `warn`, `fail`, `info`) and the level as its colour role, control text removed | unit tests |

Plugins cannot import one another, so the "to copy" modules are copied into a mod (`marketplace-dashboard` carries copies).

## Changing this plugin

Every change updates all five: `CHANGELOG.md`, `VERSION`, `.claude-plugin/plugin.json`, this plugin's entry in `.claude-plugin/marketplace.json` (plus the top-level marketplace version), and this README.
