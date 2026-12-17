# marketplace-dashboard (v0.55.20)

One pane beside the chat where any installed plugin's panel appears, checked against the mod panel contract. Its built-in panels are Session control, Decision, Next steps and Config; every other panel is a guest's, drawn from the plain data a plugin sends.

**Status: 0.55.20.** Built and in use. Panel contract 8 lets a guest's tree node show its count as a link that opens its view under the tree, carry small pull request links (`#71 ↗`) and offer an Open in terminal button. **Show panels from these marketplaces** (Config) hides every panel of a marketplace you untick. Plugins add their own panels as ordinary guest panels and may declare settings in `panel.json` (panel contract 6; none is free text). This Dashboard's, mod-kit's and those guests' settings live in the Dashboard's own file, so Claude Code's `/config` page does not list them. CHANGELOG.md says what changed in each version; AGENTS.md says why.

## How the mods fit together

A mod is a plugin that draws on Claude Code's own screen, as a pane beside the chat, a band above the prompt, a line in the status bar or a pop-up message. One mod fits easily. With a second and a third, each wants its own strip of terminal, and you end up choosing which plugin gets to be seen.

The Dashboard answers that with one pane, and plugins take turns in it. Install it and a single pane opens beside the chat. Any plugin that has something to show hands it a small file called `panel.json` and some plain data, and its panel appears next to the others. The Dashboard brings four panels of its own, so on its first day it already has something to say about which sessions are running, what you are being asked to decide, what to do next, and how every mod is set up.

[mod-kit](../mod-kit/README.md) is for building your own. `mod-builder` walks you through a mod one step at a time, and a validator checks the finished mod against the mistakes other mods have already made.

```mermaid
%%{init: {'theme': 'base', 'themeVariables': {'primaryColor': '#eef2f7'}, 'flowchart': {'rankSpacing': 45}}}%%
flowchart LR
    A(["Your plugin hands over a small panel.json file and some plain data"]) --> B[The Dashboard reads it]
    B --> C{Does the panel follow the Dashboard's rules?}
    C -->|yes| D[The panel appears in the Dashboard, next to the others]
    C -->|no| E[The panel is greyed out under Not shown, with the reason]
    F(["The Dashboard's own four panels (Session control, Decision, Next steps, Config)"]) --> D
```

What the design commits to:

- **One pane, plugins take turns.** No plugin needs its own strip of terminal.
- **Plain data only.** Data crosses between plugins and functions do not.
- **A failing panel explains itself.** A panel that breaks the contract is greyed out under **Not shown** with the reason next to it.
- **Checked, not trusted.** Links and buttons that open things go through an allowlist, and every setting is a tick or a pick, never free text.

Read on for [the toolchain](#install-the-toolchain), [what the pane shows](#what-the-pane-shows), [adding a panel from your plugin](#add-a-panel-from-your-plugin), [building a mod](#building-a-mod-with-mod-kitmod-builder) and [the validations](#validations).

## Install the toolchain

Add the marketplace once. Use the SSH form, because the plugin marketplace install path requires SSH auth even if HTTPS works for everything else.

```text
/plugin marketplace add git@github.com:YoungLeadersDotTech/young-leaders-tech-marketplace.git
```

Then install in this order, and run `/reload-plugins` when you are done.

| Step | Plugin | Install | What you get |
|---|---|---|---|
| 1 | marketplace-dashboard | `/plugin install marketplace-dashboard@young-leaders-tech-marketplace` | The Dashboard pane and its built-in panels. It needs `mod-kit`, which installs with it. |
| 2 | mod-kit | `/plugin install mod-kit@young-leaders-tech-marketplace` | The `mod-builder` skill, the mod validator, the panel registry the Dashboard reads and copyable pane components. Already there after step 1; this is the line for installing it alone. |
| 3 | terminal-setup-macos | `/plugin install terminal-setup-macos@young-leaders-tech-marketplace` | On a Mac, a terminal set up for the Dashboard with Ghostty, Oh My Zsh, Powerlevel10k, Glow and a Nerd Font, plus optional markdown-preview and clickable-path extras. Run its `terminal-setup-install` skill. |

More plugins are added to this table as they join the toolchain.

## Get started

1. Install it as in the toolchain above: `/plugin install marketplace-dashboard@young-leaders-tech-marketplace`. It needs `mod-kit`, which installs with it.
2. When the session asks whether to turn mods on, answer "Turn them on".
3. The **Dashboard** pane opens when a session starts in a wide enough terminal. Otherwise run `/marketplace-dashboard:show-dashboard`. If the pane cannot be placed, the status line shows a `Dashboard: ...` summary and a toast gives the reason.

## What the pane shows

- **Top line**: the title `Marketplace Dashboard` and its version, then **Refresh (f)**, which reads every panel and version again, and **Reload plugins (u)**, which puts `/reload-plugins` in your prompt box so one Enter loads new plugin code (a plugin cannot run that command itself). Focus the pane first with `ctrl+x Tab`. The pane's own close mark closes it.
- **Views and squares**: a `View:` label, then `(•) Feed`, which shows the squares you ticked together; `( ) One at a time` shows one square at a time. A muted line under them says so. Each panel has a square. In a narrow pane the squares fold behind a **Panels: N of M** row with a **Choose** button. The choices are kept in the Config panel's settings. **Turn all on** turns every square on; when every square is on it reads **Turn all off** and turns them all off (the squares stay drawn, so you can tick one back).
- **Panel headings**: each panel starts with a ruled heading and one **Pin** or **Unpin** button. A last line says where pins are kept. See "Panel order".
- **Copy buttons**: every command line in a panel has a **Copy** button, which puts the command on the clipboard of the screen you pressed it on.
- **Session control**: every live Claude Code session on this machine. See "Session control".
- **Decision**: what you are being asked to judge, drawn while a question box is open. See "Decision panel".
- **Next steps**: "N of M steps ready" and what to do with the rows (copy a command, then paste it in the chat), read from a marketplace's own `.claude-plugin/next-steps.json`, one row and one **Copy** button a step. See "Next steps".
- **Config**: the settings of every installed mod, grouped by plugin (this Dashboard's, mod-kit's, Claude Code's own built-in mods and any plugin that ships a mod). Every setting is here and changed here. A toggle or a choice steps when pressed, and a several-of-a-list setting is a column of ticks. A plugin that declares its settings in `panel.json` (panel contract 6) has them listed under its name; none of those is free text. Each row starts with an `i`. Press it and a block opens under the row saying what the setting does and when a change takes effect (press it again, or another row's `i`, to close it). A free-text setting of a mod this Dashboard does not own is shown, never typed into, with "set in Claude Code's own settings"; none of this Dashboard's own settings is typed. Pinned panels and Preferred panel order are ticks of its panels (kept in the order you tick them, and numbered). Show panels from these marketplaces and Marketplaces to read and trust are ticks of every marketplace added to Claude Code on this machine (the first is every one ticked until you untick it), whether or not anything is installed from it yet (with none added, the row says "nothing to tick yet"). Pane colours is one setting, shown once, for the Dashboard and the Mod check pane. This Dashboard's and mod-kit's settings are kept in `settings.json` in the Dashboard folder and appear nowhere on Claude Code's `/config` page; another plugin's settings stay in Claude Code and are edited from here too. A setting that looks like a secret is not listed. An older install's values are carried over the first time.
- **Each guest's panel**: drawn from the plain data a plugin sends. One panel per plugin and panel id, however many copies are installed. Panels with a problem are greyed out under **Not shown** with the reason, and panels you chose to hide have a **Show** button. The Not shown heading carries a count, for example `Not shown (7)`, and a **Minimise** button that folds the list to that one line; **Expand** opens it again. The choice is kept for the next session. While the Dashboard's settings file cannot be read, the warning that says so is always shown and the button is not offered.
- **Panel notes**: the full check's warnings are one muted `Panel notes (N)` line with a **Show** button, in plain words with no rule code.
- **Footer**: two links, `Website` and `Marketplace`.

Layout follows mod-kit's pane design pattern, with headings at the left edge, content two columns in, detail four in, and a long line wrapping at a space and never past the pane.

![The Dashboard beside a chat, showing Session control: one row per open session, and one waiting on you with the plugins updated since it loaded](https://tools.youngleaders.tech/prototypes/session-plugin-dashboard-mod/session-control.png)

Config is where every mod's settings live, and every one is a tick or a pick:

![The Config panel with a tick per marketplace and a Not shown list](./docs/screenshots/config.svg)

Panels the Dashboard holds back are listed under **Not shown** with the reason, and **Minimise** folds the list to its heading (**Expand** opens it again):

![The Not shown list open, with a panel that needs a newer Dashboard, two unticked marketplaces and a panel you hid](./docs/screenshots/not-shown.svg)

*The Session control, Message, Reload all and Next steps pictures are real screenshots, with session names, folders and the chat swapped for made-up ones. Config, Not shown, the Reload all check and the narrow view are illustrations with made-up names, redrawn for each release by `scripts/make_screenshots.py`; their layout and wording follow the real pane.*

## Session control

Every live session on this machine, as a table with a muted header: `Session`, `Folder` (when there is room), `Id` (the start of the session id), `State` and `Where` (the tab or tmux session it runs in). A muted line under the table says what `Id` and `Where` mean.

- The heading counts every live session, for example `Session control (17): 1 waiting on you, 1 busy`, with one bracketed note when it is pinned: `Session control (17, pinned)`. In a narrow pane it never wraps.
- This session's row shows its real state and ends with `(you)`.
- Every name is different at every width, because a folder is cut in the middle, two cut names that would read the same keep the end that differs, and two that are still the same get their 8-character id.
- Order: this session, then any waiting on you, then busy, then the rest, newest first. **Show all** lists the rest of a long list.
- The table starts at column 4, like the other detail lines. The reload mark before a name is at most 3 columns: `↻2`, `↻2!`, and `↻+` for ten or more.
- A session marked `↻N` loaded its plugins before N plugins were updated. The mark is amber with a trailing `!` when `marketplace-dashboard` or `mod-kit` is among them.
- Pressing another session shows its buttons: **Message**, one that opens its tab, and **Reload plugins** when it needs one. Press the row again to hide them.

### Redact mode

Set **Redact names** (`redact`) in the Config panel to on, and Session control draws `This session` and `Session 2`, `Session 3` and so on in place of each name, with no folder, in the list and in the lines under it (a reload result, an Open answer, a reply). Ids and states stay, because two sessions need telling apart. Presses still act on the real sessions. It is off by default, and settings that cannot be read count as on.

It covers the table and every line the Dashboard says about a session, from the toasts and result lines of Message, Open, Reload plugins and Reload all (the confirm, the skipped lines and the done lines), and rename suggestions, which draw as `Option 1`, `Option 2` and name nothing in their toasts. A line is read against the names in the table and in the sessions the press just read, so a session renamed or started since the table was drawn is covered too; a session the table does not hold is called `a session`, never a number the table could later give to another. A name no list holds is masked by the shape of its line (the word after "Sent to", "Cannot open", "Opened" or "found for", and any folder path). A reply's `Doing` and `Needs` are another session's free text, so they show as `details hidden`, and a `Not sent` line does not repeat the name or id you typed.

What stays real is ids and states, plugin names, and the text a guest panel sends, which is the guest's own. What a press does is not masked. Open finds the tab by the real name, so with redact on the Dashboard sets no tmux tab titles at all (a placeholder title would hide the tab from Open), and a background session's new tab is titled with its real name.

## What the Dashboard changes on your machine

Most of what the Dashboard does is reading. This is everything it writes, sends or changes, and how to turn each off. Settings are in the Config panel, kept in `settings.json` in the folder below.

| What | When | Off switch |
|---|---|---|
| Types `/reload-plugins` and Enter into another session's prompt box (tmux, Terminal, Ghostty), after reading that box. In Ghostty a read borrows your clipboard and puts your text back | Only on **Type it** under **Reload plugins** or **Reload all** | **Type into other sessions** (`typeIntoSessions`), off by default. Off, the press copies the command and brings the tab forward instead |
| Writes a one-off title to a Ghostty session's tty, then writes the old title back | The same presses, typing on, Ghostty only | The same setting |
| Turns tmux `set-titles` on for another session's tmux session and sets `set-titles-string` to its name. Nothing puts them back. Not done while **Redact names** is on | When the sessions are read | **Tab titles for other sessions** (`titleSessions`), off by default |
| Queues a rename file for a session whose name still ends in `(Recommended)` | When the sessions are read, with **Tab titles for other sessions** on | **Rename suggestions from another plugin** (`renameSuggestions`), off by default |
| Sends a message to another session (`/message-session`) | Only when you send one | Do not send one |
| Writes `<titles>/sidebar/<this session id>`, and a pending rename when you pick a suggested one | Session start and hourly, and on your press, only with **Rename suggestions from another plugin** on | `renameSuggestions`, off by default. Off, nothing is written to or read from the titles folder |
| Writes its own files under `~/.claude/marketplace-dashboard` (or `MARKETPLACE_DASHBOARD_HOME`): session snapshots, `reloads-sent.json`, `installed-seen.json`, `order.json`, `screen-read.lock`, and deletes its own snapshots older than 14 days | Session start, each turn, presses | None |
| Writes `.claude/marketplace-dashboard.json` in the project, and its path into git's exclude file | Only when you answer **Just this project** to a pin | Answer **Everywhere** |
| Writes `settings.json` in its folder, holding the settings you change in the Config panel and the view and ticked squares (`view`, `feed`, `one`) | When you change a setting, or press a square or a view | None |
| Changes another plugin's setting | Only when you press it in the Config panel | Do not press it |
| Runs `open <file or folder>` (your default app, or Finder), `osascript` (go to a tab), `gh` (Next steps PRs, only when the marketplace's file asks), `git` and `tmux` reads | On a press, or while the pane is open | None (they read or open; they change nothing) |

`<titles>` is `~/.claude/session-titles`, or `$SESSION_TITLES_DIR`.

## Message a session

Press a session in Session control, then **Message**. The prompt box is filled with `/message-session sid:<first 8> `; type the message after it and press Enter. A draft already in the prompt box is never replaced.

![A session pressed in Session control, with the prompt box filled with the message command and a notice to type the message and press Enter](https://tools.youngleaders.tech/prototypes/session-plugin-dashboard-mod/message-a-session.png)

- The message is sent in the background with Claude Code's own session-to-session messaging, to a live session on this machine only. It never goes to this session, and a message over 4,000 characters is not sent.
- The other session reads it at its next step. A session in a different permission mode holds it until its person accepts it, so a sent message is not yet a read one.
- The message asks for a reply in a fixed shape (`Reply from`, `Status`, `Doing`, `Needs`, `Reload needed`). The reply shows under the session. Until then the row says `sent HH:MM, waiting for a reply`.
- **Replies are not authenticated.** A reply is only shown, never acted on, and its fields are cleaned to one line with no control or bidi characters and cut in length. It is shown only under a session this one has messaged.

## Reload another session's plugins

Press a session marked `↻N`, then **Reload plugins**, then **Type it**. The Dashboard types `/reload-plugins` and Enter into that session.

Typing into another session is off by default. With it off, **Reload plugins** copies `/reload-plugins` to your clipboard and brings that session's tab to the front, so you paste it and press Enter yourself, and **Reload all** types nothing and says how to turn typing on. To turn it on, open the Config panel and set **Type into other sessions**.

- Only an idle session is typed into. A busy one would queue the text behind its work and a waiting one could have its question answered by it.
- The box is read first. The Dashboard types only when it is empty or holds only a grey suggestion, and otherwise types nothing and says why: `Not typed into <name>: <reason>`.
- **tmux**: the keys go to the session's own pane. **Terminal**: `do script` into the tab with the session's device. **Ghostty**: the terminal is found by a one-off title marker written to the session's tty and then named by its id. A background session has no terminal, so it has no button.
- The text is fixed in the scripts and never comes from a session's record. The time of each send is kept in `reloads-sent.json`, so that session's mark goes.

### Reload all

**Reload all** is under the sessions list while a session other than this one is behind. Its first step types nothing. It reads each behind session's screen and lists who will be typed into and who is skipped, with the reason. Only **Type it into N** types, one session at a time, with the screen read again right before the keys. It needs **Type into other sessions** on.

![Reload all asking before it types: who will be typed into, who is skipped and why](./docs/screenshots/reload-all-confirm.svg)

When it has typed, each session has a line saying what came of it:

![Reload all finished: 12 reloaded, 3 skipped, one line for each session](https://tools.youngleaders.tech/prototypes/session-plugin-dashboard-mod/reload-all.png)

A session is skipped when its box holds real typing, a question or permission box is open, a working line is on screen, it is not idle, it is a background session, or it runs in an app this cannot drive. The checks cannot be perfect, because Claude Code can change how it draws its prompt box, and a session can change between the last read and the keys.

## Open a session's tab

Press a session in Session control, then the second button under it. What it does depends on where the session lives:

- **Go to its tab**: brings that tab and its window to the front.
- **Open in a new tab** (a background session): opens a new tab running `claude attach` for it.
- **Open its tmux tab**: goes to the tab attached to that tmux session, selecting its own window and pane, or opens a new tab that attaches to it.

macOS only, in Ghostty (1.3 or later) or Terminal. A session in iTerm2, an editor's terminal or an ssh login shows that app's name and has no Open button. The first press makes macOS ask whether the app running Claude Code may control the terminal app; allow it in System Settings, Privacy & Security, Automation. The **Terminal for new tabs** setting (`terminal`) says which terminal a new tab opens in. What a press came to stays under the row with its time.

## Rename suggestion

This needs a plugin that suggests session names and applies them; this marketplace has none, so **Rename suggestions from another plugin** (`renameSuggestions`) is off by default and the Dashboard then writes and reads nothing in the titles folder. With it on, such a plugin can write a suggestion for this session. It waits in the pane as **Rename this session?**, with a button for each suggested name and **Not now**. A press on a name writes a pending rename for that plugin to apply on your next prompt. A suggested name is shown only when it is one token of letters, digits, `.`, `_` and `-`.

## Panel order

Panels are drawn in this order. This orders panels inside the pane only.

1. **The Decision panel**, while a valid decision file exists for this session (it is not pinnable).
2. **Pinned panels**, in the order you pinned them. A plugin's second panel is pinned on its own, as `<plugin>/<panel id>`. Using a plugin never moves them. Session control starts pinned.
3. **Panels of plugins you used**, most recent first. A use is any of the plugin's skills, agents or MCP tools; a plugin reports its hooks itself (step 4 of "Add a panel from your plugin").
4. **Panels never used**: your preferred order first, then alphabetically.

Panels that fail their checks or are not registered stay below, under **Not shown**. The order of uses is shared by every session in `~/.claude/marketplace-dashboard/order.json`, written through a temporary file and `mv`.

**Pin and Unpin**: focus the pane (`ctrl+x Tab`), Tab to a button and press Enter; it has no letter hotkey. The first pin asks **Everywhere** or **Just this project**, naming the panel.

- **Everywhere** saves to the Config panel's settings: **Pinned panels** (`sticky`, default `sessions`; tick the panels in the order you want them, and a plugin named like a built-in panel is `guest:<name>`) and **Preferred panel order** (`order`).
- **Just this project** saves to `.claude/marketplace-dashboard.json` in the folder the session started in, `{ "sticky": [...], "order": [...] }`, and adds that path to git's exclude file. A project file holds only those two keys, is read up to 16 KB, and a locked `/config` setting beats it.

## Decision panel

The panel reads one file per session and never writes or deletes it. Some other tool must write the file before the question box opens and remove it when the question is answered; with no writer, the panel is simply not drawn.

| Item | Value |
|---|---|
| Path | `<base>/decision/<file id>.json`. `<base>` is `MARKETPLACE_DASHBOARD_HOME` when set (an absolute path only), else `~/.claude/marketplace-dashboard`. |
| File id | The session id when it matches `[A-Za-z0-9_-]{1,128}`, else `h-` plus the first 40 hex characters of the SHA-256 of its UTF-8 bytes. |
| Shape | `{ "version": 1, "session_id": "...", "tool_use_id": "...", "written_at": "<UTC ISO>", "content": "<the text before the question, markdown, up to 200000 characters, may be empty>", "questions": [{ "header", "question", "options": [{ "label", "description" }], "multiSelect": false }] }` |
| Shown only when | the file is valid JSON, `version` is 1, `session_id` is this session's, and `written_at` is at most 30 minutes old. Anything else shows nothing; a failed read never stops the pane drawing. |
| Caps | 200000 characters of content, 400 drawn lines, 8 questions, 6 options each. Terminal escape sequences and control characters are stripped from every string. |

The panel shows the question and its options first, then the text under a `Context` heading, fitted to the pane's rows because the pane cannot be scrolled while the question box is open. Known limits: the 30-minute age is the only liveness signal; "open now" is an assumption (the first question); and nothing redraws on its own when the file goes, so the panel can stay until the next draw.

## Next steps

A built-in panel with one summary line, "N of M steps ready; K not installed. Copy a command, then paste it in the chat." The steps are not built into the Dashboard. It reads `.claude-plugin/next-steps.json` beside the manifest of the marketplace it was installed from (found in Claude Code's own record of where each marketplace is kept) and of each marketplace you tick under **Marketplaces to read and trust** (`marketplaces`), leaving out any you untick under **Show panels from these marketplaces** (the install marketplace too). With every one of them unticked it says so, and with an unreadable settings file it is held back and says that. A step is drawn once, from the first marketplace to name it, and its install command names that marketplace. The open-PR check is for the first marketplace with a file, normally the install marketplace. Each step names the skill it runs and the plugin that holds it.

![Next steps with eight of nine steps ready and one not installed, each with a Copy button](https://tools.youngleaders.tech/prototypes/session-plugin-dashboard-mod/next-steps.png)

Each step is one row holding its title and the command that does it, with one **Copy** button beside it. A step that is ready shows a `✓` and its skill command, so you can see which are ready; a step whose plugin is not installed shows the install command for that marketplace. Nothing is drawn twice and no command sits in a block of its own. A step to open the Dashboard itself is never drawn, since the panel is only seen inside it. Steps sit under `Everyday tools`, `Discovery and PM` and `Authors: tools for building plugins`, with a blank line above each, and every title starts in one column whatever its group. When the title and command do not fit on one line, **Copy** stays on the title's line and the command sits muted under it, one step in, cut with an ellipsis when it is wider than the pane (Copy still copies all of it).

A marketplace that reviews plugins before listing them can put `"approvalPrs": true` in its file, and then, where its repository can be read with `gh`, a step whose plugin waits on an open pull request says `Help approve` with its number. Without that line, which is every marketplace but one that asks for it, the panel lists no pull request and runs no `gh`. With no marketplace or no file, the panel says so in plain words and asks nothing.

## Add a panel from your plugin

1. Put a `panel.json` at your plugin root, following `schemas/mod-panel.schema.json`:

   ```json
   { "id": "status", "title": "My status", "contractVersion": 1, "requiredState": ["my-plugin.status"], "sourceMarketplace": "my-marketplace" }
   ```

2. List `mod-kit` under `dependencies` in your `plugin.json` only if the panel is all your plugin does. A plugin whose dependency is missing stays disabled, so a plugin with other work leaves it out and guards the call instead.
3. In your hooks module's `session.start`, send the view as plain data. Guard the call, since `mod-kit` may be missing:

   ```ts
   try {
     await $.modKit.setPanel({ id: 'status', view: { title: 'My status', sections: [{ rows: [{ label: 'T-01', value: 'done', status: 'ok' }] }] }, plugin: $.plugin.name, root: $.plugin.root })
   } catch {
     // No mod-kit means no Dashboard (it needs mod-kit), so there is no panel to miss.
   }
   ```

   Send the view again whenever it may have changed (every turn is fine), because the Dashboard compares it with the view it holds and does a full refresh only when it differs.

   **A second panel (contract 4).** Keep `panel.json` for the first and declare each extra one in `panels/<id>.json`, shaped like `panel.json` with `contractVersion` 4. The file name is the panel id plus `.json`; an id is lowercase letters, digits and hyphens; at most 8 extra panels are read; an extra panel may not reuse the first panel's id. Then call `$.modKit.setPanel` once per panel. A bad extra file greys out only its own panel.

   **A tree (contract 5).** A view may carry `tree`, a list of nodes `{ id, label, badge?, mark?, finished?, detail?, actions?, children?, lazy?, exclusive?, hides? }` instead of a long list of rows. The Dashboard draws one line a node, keeps which nodes are open and which is selected, and shows the selected node's action buttons and then its detail (`open` runs plain `open <path>`, so a file opens in the person's default app and a folder in Finder; `copy` copies text). The contract is 7 since 0.54.0; an older Dashboard ran `open -t`. **Contract 8 (0.55.0)** adds three optional keys. `view: true` makes the node's count a link with an arrow after its row (`(done 2/2) ↗`), and pressing it selects the node and opens a block under the tree with the node's children one line each (a finished one marked), then the node's buttons and its detail; pressing a line in the block selects that child and opens the nodes above it, so its detail shows; pressing the count again closes the block. `links` is up to three `{ label, url }` (label up to 24 characters, url an https address up to 300), and each is drawn as a small `label ↗` after the row and is opened with a plain `open` only when it is a pull request address (`https://host/owner/repo/pull/N`, no query or fragment) on github.com or on a host of a marketplace added to Claude Code on this machine; anything else is refused with a toast. The allowlist is by host. Any owner and repository on such a host opens, so a hostile `state.json` could point a link at someone else's pull request page on github.com, and it would open there (only in your browser, and only when you press it). A link whose address is not a pull request address on https is dropped from the tree, and a toast names the panel and how many went, so one bad address never takes a guest's tree away; a link to a host you do not use is drawn as plain text with no arrow. An action `{ label, kind: 'terminal', path }` opens a new tab of the terminal chosen in Config, in that folder, and says so; a folder a command cannot carry is refused with the reason. The host opens only a document file (md, markdown, txt, json, jsonl, yaml, yml, csv, tsv, log, pdf, rst, toml or xml, judged by the real name behind a link) or a folder whose name has no extension of any kind (so `my.project` is refused too), and says "Not opened" for anything else; a web page, an image or a file with no extension is not opened from here.

4. Optional: say when your plugin was just used, so its panel moves up. The Dashboard already counts your skills, typed commands, agents and MCP tools. For hooks, call `$.modKit.touch({ plugin: $.plugin.name, root: $.plugin.root })` from a mod, or from a shell hook write the time in milliseconds to `~/.claude/marketplace-dashboard/used/<your plugin>`.
5. Optional: read what the Dashboard knows with `$.state.get`, and list it in `requiredState`. The one value of another plugin the panel check allows without a warning is `marketplace-dashboard.pane`, and its `value.open` says whether the Dashboard pane is open and placed, read again when it opens and at each turn's end. A guest whose refresh is slow can refresh only while the pane is open.

![The Dashboard in Feed view at 54 columns: a plan with count links, a PR link and an Open in terminal button](./docs/screenshots/dashboard-narrow.svg)

*The same layout at 54 columns, the narrowest pane the Dashboard is checked at.*

## Building a mod with `/mod-kit:mod-builder`

Building a mod by hand goes wrong in quiet ways. You change a pane and it looks fine in your terminal, then it spills over the edge in a narrower one. You fix one thing and an earlier feature disappears with it. A mod that counts something shows a number that looks wrong, because it could not see what happened before it loaded, and nothing on screen says where it started counting. `mod-builder` exists so each of those is met on purpose, at the step where it can be caught.

Install `mod-kit`, then say "build a mod" or run `/mod-kit:mod-builder`. It asks once whether this is a **new mod** or a **change to an existing one**, then walks you through eleven steps and keeps a task list, so a build that pauses shows where it stopped. Here is the toolchain at a glance, then the walk in the order you take it.

| Stage | Tool | Where it comes from | What you get |
|---|---|---|---|
| Start | `/mod-kit:mod-builder` | mod-kit | An eleven-step walk with a task list |
| Environment | Mod check pane | mod-kit, turned on in the Dashboard's Config | Green rows, or a named fix |
| Authoring | `plugin-authoring` | Built into Claude Code | The mod API and hot reload |
| Check | Mod validator | mod-kit | `FAIL` or `WARN` with rule, file and line |
| Check | `claude plugin validate`, `claude plugin test`, `tsc` | Claude Code and TypeScript | Manifest, tests and type results |
| Check | Ship check | mod-kit | The four checks above in one command |
| Prove | Claim check | mod-kit | A failure when the changelog and the drawn pane disagree |
| See | Render at 54, 67 and 90 columns | mod-builder step 6 | A look at the real pane before merge |

```mermaid
%%{init: {'theme': 'base', 'themeVariables': {'primaryColor': '#eef2f7'}, 'flowchart': {'rankSpacing': 45}}}%%
flowchart TD
    S(["You say: build me a mod"]) --> G1
    subgraph G1 ["Get your bearings"]
        TR[0 Work out what you want, in your own words] --> LR[1 Read up on how mods work] --> MC[2 Check the Mod check pane is green]
    end
    G1 --> G2
    subgraph G2 ["Make something small and real"]
        M{A new mod or a change?}
        M -->|new| N[3 Draw one line in the pane]
        M -->|change| T[3 Write a test that fails first]
        N --> L[4 Write the code]
        T --> L
    end
    G2 --> G3
    subgraph G3 ["Prove it"]
        C[5 Run the checks] --> V[6 Look at the pane at three widths]
    end
    G3 --> G4
    subgraph G4 ["Let it go and remember what you learned"]
        D[7 Update the docs and version numbers] --> P[8 Open a pull request, which merges only when you say yes] --> R[9 Install the new version] --> LN[10 Write down what you learned, for the next build]
    end
```

**First, get your bearings (steps 0 to 2).**

0. **Triage** - it finds the mod, reads its README and recent changelog, and writes down what you asked for in your own words. It removes only what you named. A change that said "replace" has been mistaken for "delete the old feature" before, and this step is there so it is not mistaken again.
1. **Load the authoring reference** - Claude Code's built-in `plugin-authoring` skill, which holds the mod API and how to turn on hot reload.
2. **Check mods can run here** - the Mod check pane must be green before anything is built on it, because a broken environment makes every later result a guess.

**Then, make something small and real (steps 3 and 4).**

3. **Draw first, or test first** - a new mod starts as the smallest version that draws one line, and you confirm you can see it before any logic exists. A change starts with a test that fails for the right reason, so you know the test can fail.
4. **Write the logic** - following the list of what real sessions have taught about mods, such as a skill arriving by two different hooks, state being empty after a resume and a hot reload restarting the module's own variables. Each entry is a mistake a real session has already hit.

**Then, prove it (steps 5 and 6).**

5. **Test and check** - `claude plugin test`, `claude plugin validate`, `tsc`, and the mod validator (below).
6. **See it on screen** - the pane is rendered at 54, 67 and 90 columns, every sentence going into the README or changelog is checked against that render, and you load it and look.

**Finally, let it go and remember what you learned (steps 7 to 10).**

7. **Docs and versions** - a README that is a full, coherent update, a changelog that tells the truth, and the version files.
8. **Ship** - the checks, a pull request, and a merge only after you say so in that session.
9. **Roll out** - update the marketplace, update the plugin and reload.
10. **Record what was learned** - added to the gotchas list and, where the mod's files can show it, as a new validator rule. This is how the next builder skips your mistake.

If nobody is at the screen (a headless run or another agent started it), `mod-builder` still builds and tests, opens the pull request, then stops and lists the checks that are waiting for a person. It never merges on its own.

**Making it look like it belongs.** Mods follow one pane design pattern so they all read the same way, with headings at the left edge, content two columns in, no line wider than the pane, colour by role, and every empty or failed state saying what to do next. An empty pane that says nothing is ruled out. Reusable pieces (colours, pane opening with a fallback, layout and width helpers, a tree list) are in the mod-kit README to copy into your mod.

## Validations

It works on your machine and you are about to hand it to someone else. These checks are for that moment. Some catch a mistake in the mod itself. Some catch something that would only show once the mod is public, such as a stray private name in a copy meant for everyone. The scripts are standard-library Python 3 and ship in mod-kit's `validators` and `scripts` folders, the Claude Code checks need only Claude Code, and `tsc` needs TypeScript. Paths below are relative to a clone of this repo; in an installed copy the same folders sit inside mod-kit's plugin folder.

```mermaid
%%{init: {'theme': 'base', 'themeVariables': {'primaryColor': '#eef2f7'}, 'flowchart': {'rankSpacing': 45}}}%%
flowchart LR
    F(["Your mod's files"]) --> SC
    subgraph SC ["Ship check: runs all four in one command"]
        V1[Mod validator: checks for mistakes other mods have made]
        V2[claude plugin validate: checks the plugin's setup files]
        V3[claude plugin test: runs the mod's tests]
        V4[tsc: checks your TypeScript code for errors]
    end
    CL(["What the newest changelog entry promises"]) --> CC[Claim check: compares the changelog with the pane]
    PR(["What the pane draws, as a text copy"]) --> CC
    SC -->|all four pass| OK[Ready to hand over]
    CC -->|passes| OK
```

The ship check runs the first four together. The claim check stands apart, comparing what the changelog promises with what the pane draws.

| Check | What it does | How to run it |
|---|---|---|
| Mod validator | Reads a mod's files and checks them against the rules mod-kit has learned from real sessions, such as calls spelled the way the engine needs, no fixed widths over the pane, one `tool.call` hook, a state contract that is shaped correctly, guest panels that name their own marketplace, settings that are declared and read, no private names in a public copy. | `python3 plugins/mod-kit/validators/mod_validator.py plugins/<mod>`, or `/mod-kit:run-mod-validator` |
| `claude plugin validate` | Claude Code's own check of a plugin's manifest, hooks and state types. | `claude plugin validate plugins/<mod>` |
| `claude plugin test` | Runs the mod's tests with the engine stubbed, each over the `terminal` and `desktop` surfaces. | `claude plugin test plugins/<mod>` |
| `tsc` | Type-checks the mod's TypeScript. Compare the count with your repo's main branch, so only errors your change added are yours. | `tsc -p plugins/<mod>/tsconfig.check.json` |
| Ship check | Runs the whole list above for one plugin in one command and prints each count against a checkout of your repo's main branch. | `python3 plugins/mod-kit/scripts/mod_ship_check.py plugins/<mod> --base-dir <checkout of main>` |
| Claim check | Reads the newest changelog entry and a text copy of the drawn pane, and fails when a label the changelog says was removed is still drawn, or one it says is now shown is not. | `python3 plugins/mod-kit/validators/claim_render.py plugins/<mod>/CHANGELOG.md <render.txt>` |

**Reading the validator's output.** Each line is `FAIL` or `WARN` with the rule, the file and the line. A `FAIL` must be fixed before the mod is shared; a `WARN` is fixed too, or the pull request says why it stays. A rule that did not apply to your mod is listed as **skipped**, and a skipped rule is not a pass. Exit code 0 means no `FAIL`, 1 means at least one, 2 means the folder is not a mod, and 3 means a check crashed so the run is incomplete.

For skills and agents, install `skills-toolkit`, whose validator checks a `SKILL.md` or agent file the same way, with a real script rather than a score a model gives itself.

## How panels are checked

| Check | When | What it covers |
|---|---|---|
| Load-time check | Every refresh, in TypeScript, never waits on another process | Required keys, id shape, contract version against `mod-kit`'s, and the view (title, status level and text, row labels and values, section headings and commands) |
| Full check | In the background after the pane draws, in Python (`validators/panel_check.py`) | The JSON schema, then the rules in `validators/rules/panel/`: PNL-001 (the `sourceMarketplace` matches the marketplace the plugin was installed from), PNL-002 (`requiredState` names another plugin's value, other than the Dashboard's `pane`) and PNL-003 (an information line for a guest from another marketplace reading the Dashboard's `pane`) |

The full check is cached by the panel file's text, the marketplace the plugin was installed from, the marketplace the Dashboard was installed from, the rules and the runner version. Without Python 3, PyYAML or jsonschema it says "not checked" with the reason and checks again on the next refresh.

## Display consent

Panels from a home marketplace always show. Home is the marketplace this Dashboard was installed from, read from Claude Code's install record, plus every marketplace you tick under **Marketplaces to read and trust** (`marketplaces`), which lists every marketplace added to Claude Code on this machine. Under **Show panels from these marketplaces** (`hiddenMarketplaces`, 0.55.0) every marketplace added to Claude Code is ticked until you untick it, a marketplace added later is ticked too, and an unticked marketplace's panels do not show and do not ask, whatever you answered before and even if it is a home marketplace; they are listed under "Not shown" with the reason, and Next steps does not read its steps file either. A panel from any other marketplace, or a local `--plugin-dir` copy, asks once: "Show panel from <plugin>?", answered with **Show** or **Hide** while the pane has focus. The answer is kept per plugin, marketplace and panel.

### What the checks can and cannot trust

A panel only matches the plugin that declared it, so another plugin that registers the same id gets a "registered by another plugin" row instead of replacing the view. But a guest names its own plugin and folder, because Claude Code tells a plugin noun nothing about which plugin called it. A guest that claims an installed plugin's name from a different folder is shown as unverified. One that copies an installed plugin's real folder path cannot be told apart. Treat the checks as a guard against mistakes, not against a hostile plugin.

## Pane colours

Set **Pane colours** (`theme`) in the Config panel; the Mod check pane uses the same value (mod-kit alone uses `claude-code`): `claude-code` (the default) follows your `/theme`, light or dark; `dracula` pins the Dracula colours. Colours go by role, with cyan for headings and links only, an ordinary status or row in plain text, an empty or waiting line muted, and yellow only for what needs you to act. Pin, Unpin, Copy and Reload plugins are dim at rest.

## Skills

| Skill | What it does |
|---|---|
| `show-dashboard` | Reopens the Dashboard pane and checks every installed plugin for a `panel.json` and any `panels/<id>.json` |

## Development

- `claude plugin test plugins/marketplace-dashboard` runs the TypeScript tests (host logic, panel order, second panels, activity credit, saved order and pin settings, the full-check cache, consent, theme, sessions, messages, reload and Reload all against recorded screens, redact mode, and the whole host wired against a stand-in for `mod-kit`).
- `python3 -m pytest plugins/marketplace-dashboard/validators/tests` runs the full-check tests, the docs checks and the public-install checks.
- `python3 plugins/mod-kit/validators/mod_validator.py plugins/marketplace-dashboard` runs mod-kit's mod validator. A read failure is said in fixed words with the fix, never as the engine's own error text.
- `claude plugin validate plugins/marketplace-dashboard` and `tsc -p plugins/marketplace-dashboard`.

## Changing this plugin

Every change updates all five: `CHANGELOG.md`, `VERSION`, `.claude-plugin/plugin.json`, this plugin's entry in `.claude-plugin/marketplace.json` (plus the top-level marketplace version), and this README.
