# Pane design pattern

How a mod's pane, band or Dashboard panel looks, so every mod in this marketplace reads the same way. [gotchas.md](gotchas.md) covers how mods behave; this file covers how they look. Started 2026-11-12 from the Dashboard (marketplace-dashboard 0.7.3), after the owner's question: "there's indented, there's bullets, there's boxes, what's the consistency here?"

Why these rules exist, and the general design principles behind them, are in the kit's design references: [terminal-and-dashboard-design.md](../../../references/design/terminal-and-dashboard-design.md) for terminal layouts and dashboards, and [visual-design.md](../../../references/design/visual-design.md) for any visual artifact. The `eval-design` evaluator reads all three.

The code for the rules below is in the kit's catalogue modules: `hooks/layout.ts` (columns, wrapping, button width), `hooks/theme.ts` (colour roles and marks), `hooks/copy.ts` (Copy button, status badge) and `hooks/pane-shell.ts` (opening the pane, the fallback status line). Copy them; plugins cannot import one another.

A guest panel on the Dashboard sends plain data and the host draws it, so the host applies this pattern for it. A guest still chooses its words, its row statuses and how long its labels are: the rules under **Marks**, **Lists** and **Words** apply to guests too.

## 1. Three columns

| Column | What sits there |
|---|---|
| 0 | Panel headings (a rule filled to the pane width, with its Pin toggle), pane-wide questions and warnings, the pane's own top lines (version, Refresh) |
| 2 (`INDENT.panel`) | Every line inside a panel: its status line, section headings, rows, commands, group labels, list rows, help lines, counts |
| 4 (`INDENT.detail`) | Detail about one item: the selected node's facts, its PR, where its file can be opened, a command too long for its own line |

Nothing else. No 1, 3, 6 or 8 column starts, and no indent made of a bullet.

## 2. Width and wrapping

- No drawn line is wider than `bodyColumns`. A line the terminal wraps for you lands at column 0 and breaks the columns above. Width is terminal columns, not characters: a CJK character or an emoji takes 2, a combining mark none, so measure with `cellWidth` and cut with `clipCells` (`layout.ts`), never `.length`.
- Prose wraps with `wrapHang` at a space, and carries on under its own start (a row in a list 2 further in, so one item never reads as the next). A column 0 question carries on at column 2.
- A list row stays on one line and is cut with `…`. A plan slug or anything ending in a date is cut in the middle (`clipMiddle`), so its date stays.
- A word longer than the line (a URL) goes on the line under its label, indented only as far as it still fits, then cut hard.
- Test it: a wiring test at 62 columns (the safety check) checks that no Text is wider than the pane. It does not cover the narrowest measured pane, 54 columns.
- See it: before merge, mod-builder Step 6 renders the drawn lines at 54, 67 and 90 columns, the pane widths measured in 120, 150 and 200-column terminals, and checks each claim in the notes against that render. The 54-column render is the only check at that width: a person looks at it, or a run with nobody present names it in its final message.

## 3. Controls

- **Brackets mean an action.** `[ Refresh (f) ]`, `[ Copy (c) ]`, `[ Pin ]`, `[ Show ]`, `[ Run it ]`, `[ Close (x) ]`. The terminal draws a Button as `[ label ]`, 4 columns; `buttonWidth` gives that.
- **A row you move through is a plain Button** (`plain: true`, placed with a Box `marginLeft`): a plan, a phase, a task, an Open in target. The focus highlights it; it never gets brackets. An expandable row starts with `▸` or `▾`, a leaf with `·`, an Open in target with `↗`, and the selected row with `›`. A task row leads with its own mark (`✓` done, `·` not done: `treeLabel`'s `mark`) and has no trailing word (an empty badge draws no tail); a finished row is dim (`dim: true`, full strength under the focus), so a long task list reads as what is left.
- **One main action per question** gets `variant: 'primary'`.
- **Secondary controls are quiet.** Pin, Copy and Close are drawn with `dimColor` (dim at rest, full strength under the focus or pointer), so the main actions (Open, Refresh, Show, Run it) are what the eye finds. A button is secondary when pressing it is never the reason the person looked at the panel.
- **Letter hotkeys only on safe actions** (copy, refresh, reload, close). A button that answers a question or approves something never has one: the next letter typed would press it. Say how to move around in one muted line under the list (`ctrl+x Tab to focus; Tab or arrows move, Enter expands or folds`).
- A command is drawn as `Label: command [ Copy ]` when that fits, else `Label: [ Copy ]` with the command on the line under it at column 4. The command text is always on screen.

## 4. Marks and colour

- Colour comes from a role in `theme.ts` (`ok`, `warn`, `fail`, `info`, `heading`, `command`, `muted`, `text`), never a hex value in a mod, so `/theme` changes it everywhere.
- Only three marks: `✓` (ok), `!` (warn), `✗` (fail). An info line has no mark: a dot in front of plain text is a stray bullet.
- In a section where any row has a mark, plain rows keep the mark column (2 spaces) so the text lines up; where none does, rows start at column 2.
- **Colour by role, not by line.** `info` (cyan in Dracula) is for headings and links only; an ordinary status line or row is `text`. `warn` (yellow) is only for what needs the person to act (an update to load, a question to answer), never for a note or a count. `ok` and `fail` keep their marks.
- Muted is for help, counts, "N more" lines and every empty or waiting line (`No plan in this session yet...`, `Checking...`, `no tasks`). Muted text must read: Dracula's `muted` is `#9aa5ce`, 5.86:1 on its `#282a36` background (Dracula's own comment colour `#6272a4` is 3.03:1 and failed the 4.5:1 minimum). Any new palette entry for muted text is held to 4.5:1 on its background.
- Bold is for headings and for the label of a `Label  value` row (the value stays plain). Italic is for hints and every empty or waiting line. The active tab is drawn inverse. A styled line is one outer `Text` with a nested `Text` per run: measure and wrap the joined text, so a styled line wraps where the plain one would, and give a piece nothing is styled in plain text again. Do not use the `Markdown` element for pane chrome (no role colours, it cannot sit in a button row and it reports no height); it is for long prose only, where a line's height need not be known. Emoji only when the data carries one (a plan's status emoji).
- Validator rule codes (`PNL-002`) are not drawn in a pane. Say the sentence in plain words, and when there are several count them in one muted line (`Panel notes (2)`) with the detail one press away.

## 5. Headings

- A panel heading is a rule at column 0 (`── Title ──── [ Pin ]`), drawn by `panelHeading`. No version on it; versions sit on the pane's top line.
- A section heading inside a panel is bold, info colour, at column 2 (`Plans`). A group label under it is muted, at column 2 (`This session`, `Other unfinished plans`).
- One blank line before each panel and before each section, never two. A line that is only buttons (`[ Open ]`) is not a blank line, so the next heading still gets its own.

## 6. Lists

- One line per item. A long list shows a window around the selection with `N more above` and `N more below`.
- A capped list says what it left out and why: `86 more plan folders not checked (only the 12 newest unfinished plans are listed)`. Say "checked" for what was never looked at, not "not shown" for what may be finished.
- Fold a run of finished items into one row that opens (`5 finished phases (done 56/56)`, `21 done tasks`), so what is still open is what you see first.
- A status badge goes at the end in brackets: `(in progress 21/22)`.

## 7. Selection and detail

- What the selected item holds sits under one heading that names it, `Selected: <name>`, at column 2, with each fact at column 4: status, counts, file, PR, Open in.
- Do not repeat what is already on screen: no line that only repeats the heading's name, and no title or status the panel above already gives.

## 8. Empty, waiting and failed states

- Empty: say what is missing and the one thing to do next, in plain words (`Not checked yet. Run /mod-kit:run-mod-validator to check this mod.`).
- Waiting: draw first with a checking line, then fill in (the draw-first pattern in the README); keep the last result, dimmed, until the new one arrives.
- Failed: `✗` and fixed words that say what failed and how to fix it (`gh is not logged in: run gh auth login`), never a tool's own output.
- A status that says the same thing as one already drawn in the pane is drawn once. When several panels have nothing to show except that they wait for the same thing, fold them into one muted line that names them (`Search and Git status wait for a plan`, followed by the one command that starts a plan) with its Copy button. A panel with content or a command of its own keeps its panel.
- Several identical copies of one plugin (the same panel installed from two marketplaces, or twice) are one panel whose heading says how many (`Git status (3 copies)`).
- Numbers in words: `Tool calls: 1,454 (1,303 here, 151 in 3 subagents)`, not agent ids and bare counts.

## 9. Words

- British English, plain words, sentence case. No em dashes: use ` - `.
- Short labels: a row label should fit the narrowest pane with its value.
- Name things the way the person does (a plan's name, a phase's title), not an internal key.
- One word for one thing. "Open" means launching a file (`Open in`, the `↗` buttons). A plan that is not finished is unfinished, a tree row you press expands or folds, and a task not done shows `·` with no word. The same word for two of these made evaluators ask which one a row meant (T-11-16).

## 10. Refreshing a guest when the host has its plan (panel contract 3)

A guest whose panel depends on the plan (a Git status or Search panel, say) used to say "No plan" after `--resume` until the first turn ended, because only the host knows when it has read its plan state. Two ways to hear it, by whether the guest can require mod-kit:

- **A guest that works without mod-kit (most of them): hook the engine's `state.set` for the Dashboard's plan atom.** `on('state.set', async ($, e, next) => { const out = await next(e); if (e.plugin === 'marketplace-dashboard' && e.key === 'plan') { ...refresh when the plan's slug changed... } return out })`. Spell the plugin and key as literals in the hook (a module constant read there fails the hooks module's load check), read the slug from `e.value` as plain data, and refresh only when it changed, so the host's several writes in one load draw once. This needs no kit and no contract: the guest still loads, and still works, when mod-kit or the Dashboard is absent.
- **Do not hook `modKit.planLoaded` in a guest that must work without mod-kit.** Hooking a noun's event makes the hooks module fail to load when that noun's plugin is not loaded ("registered modKit.planLoaded, but no loaded plugin provides $.modKit"). Use it only in a plugin that already requires mod-kit: `on('modKit.planLoaded', async ($, e, next) => { await refreshMyPanel($); return next(e) })`.
- **The host's side of that event**: after its plan is read (a session start, `--resume`, a plan change) the Dashboard calls `await $.modKit.planLoaded({ slug })`, once per plan and only to a kit of contract 3 or later. `slug` is optional, a plain folder name (starts with a letter or digit; letters, digits, `.`, `_`, `-`; at most 120). The kit stores nothing, checks the shape (a bad call throws a one-line reason), passes the call on and answers 0.
- A panel written for contract 1 or 2 still runs. A guest that needs the kit event names `contractVersion: 3` in its `panel.json`.

## 11. More than one panel in a plugin (panel contract 4)

A plugin may ship more than one Dashboard panel (the work plugin's Projects and Meetings). Contract 4 adds how a second one is declared; nothing about how a panel looks changes, so sections 1 to 9 apply to each panel alone.

- **The first panel stays `panel.json`.** Each extra panel is `panels/<id>.json` at the plugin root, shaped exactly like `panel.json` (the Dashboard's `schemas/mod-panel.schema.json`). The file name is the id plus `.json`, so the `id` inside must equal it; an id is lowercase letters, digits and hyphens (no dot, no path character); at most 8 extra panels; the declaration names `contractVersion` 4 or more.
- **Each panel is one `setPanel` with its own `id`.** The registry keys an entry by plugin and id, so the second never replaces the first. `touch` and use credit the plugin, so they move every panel it has.
- **A bad extra file spoils only itself.** The Dashboard greys out that panel with the reason and still draws the others; a Dashboard older than contract 4 never opens `panels/` and draws the first panel only, so a plugin's first panel is the one that has to make sense alone. An older Dashboard still sees an extra panel's `setPanel` call and lists it under Not shown as "registered, but no installed plugin declares it", so call `setPanel` for an extra panel only when `await $.modKit.contractVersion()` is 4 or more.
- **Keys.** A copy of a plugin is keyed by plugin name; a panel by plugin name and panel id. Pin, display consent and the one-copy-each collapse work per panel; the first panel keeps its plugin-name key, so pins and answers saved before contract 4 still apply to it.

## 12. A tree in a view (panel contract 5)

A view may carry `tree` instead of a long list of rows. The Dashboard draws one line a node, keeps which nodes are open and which is selected (the guest sends nodes, never state), and under the selected node shows its buttons first and then its `detail` lines.

- **A node** is `{ id, label, badge?, mark?, finished?, lazy?, exclusive?, hides?, view?, links?, detail?, actions?, children? }`. Ids are unique across the whole tree, since the Dashboard keeps open and selected state by id. Any other key is refused, so a new field is a contract change, not an accident.
- **Buttons are `copy`, `open` or `terminal`, and nothing else** (`terminal`, contract 8, opens a new terminal tab in a folder). `{ label, kind: 'copy', text }` copies text; `{ label, kind: 'open', path }` opens an absolute path (no `..`) with plain `open`: the person's default app for a file, Finder for a folder (panel contract 7). A selected node's buttons are drawn first, above its detail. The Dashboard runs them. A guest never runs a command.
- **`view` and `links` (contract 8).** `view: true` makes the node's count, the whole bracket with an arrow (`(done 2/2) ↗`), a link: pressing it opens the node's children, one line each (a fold row that `hides` siblings is not a line), and its buttons under the tree; each line is cut to the pane. `links` is up to three `{ label, url }`, drawn after the row as `#71 ↗`. A url must be a pull request address on https (a lower case host, owner, repository, `/pull/` and a number, no port, user, query or fragment; the schema pattern says exactly), and it opens only on github.com or a host a marketplace on this machine was added from, by host, so any owner and repository there opens. A link that breaks the rule is dropped with a toast, and a link to a host the person does not use is drawn as plain text.
- **`exclusive`** closes the other exclusive siblings (and what is open under them) when one opens. **`hides`** lists sibling ids a fold row keeps out of sight until it opens. **`lazy`** marks a node whose children were not sent.
- **Limits:** 1,500 nodes, 400,000 bytes, 8 levels. A tree over a limit is refused with the reason, and the rest of the view is not drawn.
- **Declare it.** A panel that sends a tree names `contractVersion: 5`. A Dashboard that draws only up to 4 greys the panel out with "needs a newer Dashboard", which is a different message from a missing plugin. `suggestPinned: true` in the declaration (also contract 5) asks to be pinned until the person sets their own pins.

## Review checklist

Use it when building or reviewing a mod (mod-builder Step 5, or an evaluator pass):

1. Every line starts at column 0, 2 or 4, for the reason in section 1.
2. At 62 columns (the wiring test) and in the 54, 67 and 90-column renders, no line runs past the pane, and nothing wraps back to column 0.
3. Brackets only on actions; list rows are plain.
4. Only `✓ ! ✗` as status marks (row glyphs `·`, `▸`, `▾`, `›` and `↗` mark structure, as in section 3); colours by role.
5. The selected item's detail sits under `Selected: <name>`, nothing repeated.
6. Every empty, waiting and failed state says what to do next.
7. No letter hotkey on a button that answers or approves anything.
8. The `info` role (cyan in Dracula) only on headings and links, `warn` (yellow in Dracula) only on what needs action, and every muted colour at 4.5:1 or better on its background.
9. Pin, Copy and Close are `dimColor`; a repeated status is drawn once; no rule code in the pane.
