# Changelog

All notable changes to the marketplace-dashboard plugin will be documented in this file.

The format is based on [Keep a Changelog](https://keepachangelog.com/en/1.0.0/),
and this project adheres to [Semantic Versioning](https://semver.org/spec/v2.0.0.html).

## [0.55.20] - 2026-12-17

### Changed

- AGENTS.md: says which README pictures are real screenshots and where they live, what to do when the pane changes those views, and that a real screenshot is published only once every name is replaced.
- README: the Message a session alt text describes what the screenshot shows (the prompt box filled with the message command and the notice to press Enter).

## [0.55.19] - 2026-12-17

### Changed

- README: the Session control, Message a session, Reload all and Next steps pictures are now real full-window screenshots, served from the Dashboard's tools page on tools.youngleaders.tech (a public mod plugin carries no binary files, so MOD-PUBLIC-002 can read every file it ships), with session names, folders and the chat swapped for made-up ones, in place of the drawn illustrations. Config, Not shown, the Reload all check and the narrow view stay illustrations, and the note under the first pictures says which is which. The README guide test now looks for those links.
- Instruction file: AGENTS.md is brought up to date in 0.55.20.

## [0.55.18] - 2026-12-16

### Fixed
- Fixes from the code review of 0.55.17, all in the generator and its tests, none in the pane. A new test holds the drawn screens to the generator's own list of tasks, so a change to `DONE` or `TASKS` that is not redrawn fails and says which screen to redraw. The generator now refuses a list with an open row ahead of an in-progress one, because an open row waits on the row above it. The task-list test says which screen is missing its header instead of stopping with a bare error. The screens carry 0.55.18.
- README: checked section by section against the pane, and nothing had drifted; only the version lines change.
- Instruction file: AGENTS.md says the drawings are checked against the generator's list and that in-progress rows stay ahead of open ones.

## [0.55.17] - 2026-12-16

### Fixed
- The README's eight illustrations drew a task list that disagreed with itself: the chat's header said "12 tasks (9 done, 1 in progress, 2 open)" over a list of eight completed, two in progress and two open, and the two open rows said "blocked by #3" and "blocked by #4", which named no row drawn. The header now reads "12 tasks (8 done, 2 in progress, 2 open)" and the open rows wait on #10 and #11, the rows above them. The generator now works the header, the "+8 completed" line and each blocker out from one list of rows, so they cannot drift apart again, and a new test (`test_every_illustration_task_list_adds_up_and_each_blocker_names_the_row_before_it`) holds all eight screens to it. Nothing about the pane changes; only the drawings and the generator. The screens carry 0.55.17.
- README: checked section by section against the pane, and nothing had drifted; only the version lines change.
- Instruction file: AGENTS.md says the task list in the chat is drawn from one list of rows.

## [0.55.16] - 2026-12-13

### Fixed
- Fixes from the code review of 0.55.15, all in the tests and the sync, none in the pane. The Next steps illustration test now chooses the step list by where it runs (the sync script is in the source repo only) and never by which file exists, so a renamed source file fails and does not read the wrong list. The sync checks the step list before it runs the copy's tests, so a bad step is reported as a bad step. The step list's name in the copy is one shared constant. New sync tests hold that a test in the copy finds the step list, that a bad step is not reported as a failing test, and that the laid-out copy holds that one file outside `plugins/`. The screens carry 0.55.16.
- README: checked section by section against the pane, and nothing had drifted; only the version lines change.
- Instruction file: AGENTS.md says how the test picks the step list.

## [0.55.15] - 2026-12-13

### Fixed
- The test that holds the Next steps illustration to the public step list failed in the public copy, which keeps that list as `.claude-plugin/next-steps.json` and not `next-steps.public.json`. It now reads whichever of the two exists. Found by the public sync's check mode; nothing the pane does changes. The screens carry 0.55.15.
- Instruction file: AGENTS.md says where that test reads the list from.

## [0.55.14] - 2026-12-13

### Fixed
- Fixes from the code review of 0.55.13. The Next steps illustration now draws the steps the public marketplace's own file lists (eight of nine ready, one not installed, under Everyday tools and Authors), with their titles, commands and groups; it had drawn invented titles, a step the file does not hold and one under the wrong group. The Not shown heading is drawn in the muted colour, as the pane draws it, and a test holds that. The wording test is stronger: it now covers the skip reasons, the tally, the buttons and the Show all line, each against the pane's own source, and a second test holds the Next steps steps to the public file. A renamed `RELOAD_TEXT` now fails with a message that says what to update. The screens carry 0.55.14.
- Instruction file: AGENTS.md says the Next steps steps come from the public file.

## [0.55.13] - 2026-12-13

### Added
- Five new illustrations in the README, each under the section that describes it: messaging a session, Reload all asking before it types, Reload all finished, Next steps, and the Not shown list. They are drawn with made-up names by `scripts/make_screenshots.py`, from the wording the pane says. A new test holds each fixed sentence they draw against the pane's own text.

### Fixed
- The existing illustrations now match the pane. Not shown was drawn as a ruled panel heading and is a plain heading with its button beside it (the narrow illustration now shows it minimised, `Not shown (1) [ Expand ]`). The button that opens a session's tab reads **Go to its tab**, the session table has its mark column and starts at column 4, and the help line under the heading carries the `↻N` note.
- Instruction file: AGENTS.md says the README now holds eight illustrations.

## [0.55.12] - 2026-12-13

### Fixed
- Fixes from the code review of 0.55.11. The held-back line, shown when the settings file cannot be read, is now drawn as a warning and not as a plain note. The filter that leaves unticked marketplaces out of Next steps is its own function (`withoutUnticked`) with a unit test, so the older `nextSteps` name stays covered. The held-back test now also checks that no `gh` run starts. The screens carry 0.55.12.
- Instruction file: AGENTS.md says where the filter lives and the level of each state.

## [0.55.11] - 2026-12-13

### Fixed
- Next steps now respects **Show panels from these marketplaces**. A marketplace you unticked was still read for Next steps, the one this Dashboard was installed from included, so its steps and its open pull requests were still drawn. Next steps now reads only the marketplaces that are not unticked. With every one of them unticked it says "Every marketplace this Dashboard reads is unticked", and with a settings file that cannot be read it is held back and says so, as the guest panels are. Three tests cover the first two cases and the held-back one; the older `nextSteps` name is filtered the same way but cannot be arranged in the wiring tests.

### Correction
- The Config row for Show panels from these marketplaces said "Next steps is not affected", and the 0.55.0 notes treated the two settings as separate. That was wrong for what you see: unticking a marketplace now also stops Next steps reading it. The row now says so, and so does the README.
- Instruction file: AGENTS.md has the 0.55.11 note and the corrected line about the two settings.

## [0.55.10] - 2026-12-13

### Fixed
- Fixes from the code review of 0.55.9. A saved fold could hide the only line that says every guest panel is held back when the Dashboard's settings file cannot be read. While that is so, the line is now always drawn and no button is offered. The Minimise press now reads the current state when it runs, so two quick presses toggle twice instead of once. Two tests cover both. The screens carry 0.55.10.
- Instruction file: AGENTS.md says where the fold does not apply.

## [0.55.9] - 2026-12-13

### Added
- **A Minimise button on the Not shown heading** (T-12-51). The heading now carries the count of held-back panels (with one panel it reads `Not shown (1)`) and a **Minimise** button. Pressed, the whole list of greyed-out panels and their reasons folds away, and the heading stays with its count and an **Expand** button, so the panels held back are still counted. The choice is kept, so it holds after a Refresh and in the next session. The reasons, their wording and their order are as they were, and a panel you chose to hide keeps its own **Show** button. The button says Minimise and Expand and never Show, because Show on a Not shown line brings a panel back.

### Fixed
- The Config illustration drew a **Show** button beside a marketplace that is unticked, but the real pane draws none there (the tick in the Config panel is the way back). It now draws what the pane draws, with the new heading. The 54-column illustration draws the new heading too. The screens carry 0.55.9.
- Instruction file: AGENTS.md says where the fold is kept.

## [0.55.8] - 2026-12-13

### Changed
- Fixes from the code review of 0.55.7, all in the README. The Next steps paragraph is three sentences instead of one run-on. The Status line and the Config bullet are split so each setting's clause is clear. "Pressing another session shows its buttons:" keeps its colon, because a real list follows. Four table cells (the settings.json row, the terminal-setup install row, the mod validator row and the load-time check row) lose their drum-roll colon; the 0.55.7 pass skipped table rows. No behaviour changed. The screens carry 0.55.8.
- Instruction file: no impact

## [0.55.7] - 2026-12-13

### Changed
- The README no longer uses the drum-roll colon, the mid-sentence "claim: the payoff" and "does more than that: a, b, c" shapes. About 30 sentences are reworded (for example "The Dashboard is the answer: one pane" is now "The Dashboard answers that with one pane", and "The steps are not in the Dashboard: it reads" is now "...Dashboard, which reads"). Label colons ("**Copy buttons**: ..."), colons before code or a quotation, and colons before a real list stay. No behaviour changed. The screens carry 0.55.7.
- Instruction file: no impact

## [0.55.6] - 2026-12-13

### Changed
- The README's three diagrams are in plain words and were edited for text and flow. 0.55.5 added labels such as "trust boundary", "entry", "contract" and "panel registry" that a reader should not need to know; each box now says what happens, for example "Does the panel follow the Dashboard's rules?" and "Install the new version". The shared theme line stays.
- Panel flow: five boxes, matching the intro (the box about mod-kit is gone, and the four built-in panels are named as four).
- Mod-builder walk: the eleven steps sit in the same four groups as the step list under it, and step 2 is named for what it checks, the Mod check pane.
- Validations: the four checks sit inside one box for the ship check, in the order of the table below, and the claim check shows what it compares.
- Each diagram was drawn in a browser and looked at. The screens carry 0.55.6.
- Instruction file: no impact.

## [0.55.5] - 2026-12-13

### Changed
- The README's three diagrams are written to one mermaid standard: the same theme line on each, the entry point drawn as a rounded node, and the first diagram wraps the plugin that ships a panel in a trust boundary, with a label on the edge that says only plain data crosses and a note that a marketplace you have not trusted asks you once before its panel shows. Each diagram was drawn in a browser and looked at. The screens carry 0.55.5.
- Instruction file: no impact.

## [0.55.4] - 2026-12-13

### Fixed
- Review of the pull request that carries 0.55.3 (not released). The README's Config illustration drew a setting that does not exist ("Terminal for Open in terminal", with an iTerm choice) and put two settings under the wrong plugin. It now draws "Terminal for new tabs" (`auto`, `ghostty`, `terminal`) and "Type into other sessions" under marketplace-dashboard, and "Open Mod check at session start" under mod-kit, as the real Config panel lists them. The screens carry 0.55.4.
- Tests: `validators/tests/test_readme_guide.py` now fails when the Config illustration draws a setting that `hooks/settings.ts` does not list under that plugin.
- Instruction file: no impact.

## [0.55.3] - 2026-12-13

### Changed
- README: the Dashboard README is now the guide. It opens with how the mods fit together (a diagram and four design commitments), then an install table that runs in order (the Dashboard, `mod-kit`, `terminal-setup-macos`) and takes more plugins as they join the toolchain. It also carries the `mod-builder` walk (steps 0 to 10, with a diagram), the validations (the mod validator, `claude plugin validate`, `claude plugin test`, `tsc`, the ship check and the claim check, with a diagram), two illustrated screens and a 54-column screen. The reference sections are unchanged.
- `docs/screenshots/` holds the three illustrations (made-up names, not captures) and `scripts/make_screenshots.py` redraws them.
- Tests: the README's section order, install table, links, images and diagrams are checked (`validators/tests/test_readme_guide.py`).

## [0.55.2] - 2026-12-12

### Fixed
- Review round 2 of the pull request that carries 0.55.0 (not released), from the evaluation committee. A link in a guest's tree must be a pull request address on https, spelled once (`PULL_LINK`, `pullLinkHost` in `hooks/tree-contract.ts`): the tree check and the opener both use it, and a link that breaks it is dropped from the tree with a toast that names the panel and the count, instead of one bad address taking the whole tree away. A link to a host you do not use is drawn as plain text with no arrow.
- The view under a count lists real children only: a fold row such as "3 done tasks" is no longer a line of its own and no longer uses up a slot of the cap.
- A line in a view is cut to the pane, so a long task title never runs past it.
- **Show panels from these marketplaces** fails closed: when the Dashboard's settings file cannot be read, every guest panel is held back and the Not shown line says so and what to do, instead of drawing a panel you may have unticked. The unticked line now says to tick the marketplace under Show panels from these marketplaces in the Config panel.
- The README says the link allowlist is by host (any owner and repository on a host you use opens).
- Instruction file: AGENTS.md updated

## [0.55.1] - 2026-12-12

### Fixed
- Review of the pull request that carries 0.55.0 (not released): pressing a line in a node's view selected that child but left the nodes above it closed, so a task under a closed phase had no detail or buttons drawn. The nodes above it are now opened (`revealNode` in `hooks/tree-host.ts`).
- Instruction file: AGENTS.md updated

## [0.55.0] - 2026-12-12

Panel contract 8 (T-12-49) and the marketplace tick list (T-12-44). A contract change: the host moves straight to 8 and an older guest still draws as before. The Plan panel's plugin, in the same pull request, is the first guest that sends the new keys; no other panel uses them yet.

### Added
- Panel contract 8. A tree node may carry `view` (its count in brackets is drawn as a link with an arrow, `(done 2/2) ↗`; pressing it opens the node's children one line each, then its buttons, under the tree, and pressing it again closes it) and up to three small `links` (`#71 ↗`, a pull request address: it opens only when it is a `https://host/owner/repo/pull/N` address on github.com or on a host of a marketplace added to Claude Code on this machine). An action may be `terminal`: it opens a new tab of the terminal chosen in Config, in that folder, through the launcher script's new `folder` mode.
- A setting, **Show panels from these marketplaces** (`hiddenMarketplaces`): every marketplace added to Claude Code is ticked until you untick it, and one you add later is ticked too. An unticked marketplace's panels do not show and do not ask, whatever was answered before and home marketplaces too. They are listed under "Not shown" with the reason, and the Config panel is where to tick it back.
- The tree limits gain `links` (3), `linkLabel` (24) and `url` (300), matching the panel contract.

### Changed
- `HOST_CONTRACT` is 8. `Marketplaces to read and trust` keeps its meaning (home and trust, and which files Next steps reads): the new setting is separate, so "show" and "trust" are not one tick.
- Instruction file: AGENTS.md updated

## [0.54.4] - 2026-12-12

Fixes from the fourth review of the pull request that carries 0.54.0 (not released): a folder opens only when its name has no extension of any kind (the rule had missed one-letter, digit and mixed extensions such as `Thing.a1`), and the claim about a link swapped in after the check is worded to what is covered: the real path of the file that was checked is what is opened, and a parent folder swapped in that moment is not covered.

- Instruction file: no impact

## [0.54.3] - 2026-12-12

Fixes from the third review of the pull request that carries 0.54.0 (not released): a folder opens only when its name has no extension (a folder such as `Update.pkg` or `X.docset` is refused, since macOS can open it as something other than a folder), and what is opened is the real path that was checked, so a file swapped for a link after the check cannot change it (a parent folder swapped in that moment is not covered). Both are tested.

- Instruction file: no impact

## [0.54.2] - 2026-12-11

Fixes from the second review of the pull request that carries 0.54.0 (not released): a refusal says why ("Not opened: only a document or a plain folder opens from here") and a path that cannot be read says "Could not open it", where both used to say "Could not open the file"; the open guard is tested on a folder, on a link to a script and on a missing path; the README says which files open.

- Instruction file: no impact

## [0.54.1] - 2026-12-11

Fixes from the review of the pull request that carries 0.54.0 (the changes are described under 0.54.0, which has not been released): the host opens only a document file or a folder that is not a bundle, because a plain `open` would launch an app or run a script, and says "Could not open the file" for anything else (tested on an app bundle, a `.command` script and a document); the README says so.

- Instruction file: no impact

## [0.54.0] - 2026-12-11

Panel contract 7 (T-12-43), released with mod-kit 1.18.0 and the plugin that ships the Plan panel. The contract is broken on purpose: no panel outside this marketplace uses a tree action yet, and no guest in it other than the Plan panel sends an `open` action.

### Changed
- An `open` action of a tree node now runs plain `open <path>`, so a file opens in the app the person has chosen for it (a plan in a Markdown editor, a `state.json` in a browser) and a folder opens in Finder. It used to run `open -t`, which forced the text editor.
- A plain `open` would launch an app or run a script, so the host first asks what the path really is (a link is followed) and opens only a document file (md, txt, json, yaml, csv, log, pdf and a few more) or a folder whose name has no extension. An app, a `.command` or `.sh` script, an installer or a link to one is refused with a toast that says why.
- A selected node's buttons are drawn first, above its detail text, so they are on screen without scrolling past a long preview.
- The Dashboard draws panels up to contract 7; a panel that names a later one still says it needs a newer Dashboard.

## [0.53.5] - 2026-12-11

Fixes from the review of the pull request that carries 0.53.4 (they are described under 0.53.4, which has not been released): the empty-list note is the generic "nothing to tick yet" (it is shared by every list setting, not only marketplaces); the sync's generated-types check matches only files inside the folder; the README says what the empty row shows.

- Instruction file: no impact

## [0.53.4] - 2026-12-11

### Changed

- **A list setting with nothing to tick says so.** Under Marketplaces to read and trust, with no marketplace added to Claude Code, the Config panel now shows "nothing to tick yet: none have been added" instead of an empty row (`emptyListNote` in `hooks/config-panel.ts`, with a test).
- **A wiring test for the marketplace list.** A marketplace added to Claude Code with nothing installed from it appears as a tick (host-wiring test, both surfaces; review note on 0.53.2).
- The public sync (`scripts/sync_public_marketplace.py`) leaves out `.claude-plugin/types`, the folder the engine writes in a live session, so it can no longer carry a private word into the copy or stop the sync (test in `tests/sync`). No change to what this plugin ships.

## [0.53.3] - 2026-12-11

Fixes from the review of the pull request that carries 0.53.2 (they are described under 0.53.2, which has not been released): a failed read of Claude Code's list of added marketplaces no longer stops the refresh, the installed marketplaces are still offered; AGENTS.md now says the list holds every added marketplace.

## [0.53.2] - 2026-12-11

### Fixed

- **Marketplaces to read and trust lists every marketplace on the machine.** It used to offer only marketplaces that an installed plugin with a panel came from, so a marketplace Claude Code had added but nothing was installed from could not be ticked, and on a new install the list was empty while Next steps said to tick one there. The list now also holds every name in Claude Code's own list of added marketplaces (`marketplaceChoices` in `hooks/next-steps.ts`, with tests). A name that is not a plain marketplace name is dropped, and an unreadable list gives the installed ones as before. Seen live: a clean config with nothing installed offered the one marketplace it knew.

## [0.53.1] - 2026-12-11

Fixes from the review of the pull request that carries 0.53.0 (they are described under 0.53.0, which has not been released).

### Fixed
- Next steps names the marketplace that supplied each step, also when the install marketplace has no file.
- The old Next steps marketplace is read for steps only and never becomes a home marketplace.
- One bad entry in a stored pick list is dropped on reading, not the whole list; a pin for the removed Mod check row is dropped.
- The **Open Mod check at session start** words no longer point at the removed row.

### Release
- Marketplace top: 2.34.889.

## [0.53.0] - 2026-12-11

**Every setting of the Dashboard is a tick or a pick, Next steps merges the ticked marketplaces, the Mod check row is gone and mod-kit's validator holds the rule.** Tests first.

### Changed
- **Pinned panels and Preferred panel order are ticks of the Dashboard's own panels.** They are ordered lists: the panels are kept in the order you tick them (the Config panel numbers the ticked ones), and you re-order by unticking and ticking again. A value an older version stored as comma text is read as the same list, and one bad entry in a stored list is dropped on reading, never the whole list (a write with a bad entry is refused). A pin for the removed Mod check row is dropped.
- **One setting for marketplaces: Marketplaces to read and trust (`marketplaces`).** It replaces Next steps marketplace (`nextSteps`) and More home marketplaces (`homeMarketplaces`). It is ticks of the marketplaces this session's plugins came from; none ticked is the marketplace the Dashboard was installed from, which is always read and always home. Next steps reads each ticked marketplace's next steps file and draws them together: a step is drawn once, from the first marketplace to name its id, and its install command and its "Not in <marketplace> yet" line name the marketplace it came from. The open-PR check is for the first marketplace with a file (normally the install marketplace). A panel from a ticked marketplace shows without asking. What an older install stored in `homeMarketplaces` is read as the ticks until you tick something, and stays in the file; what it stored in `nextSteps` is read for Next steps only, never trusted as a home marketplace, until you tick something.
- **No setting of the Dashboard is typed.** The Config panel no longer draws a field for any setting of this Dashboard or mod-kit; the only text settings left (`feed`, `one`) are the ones the pane writes itself. mod-kit's MOD-CONFIG-009 holds this as shipped.
- The Next steps "no marketplace" line says to tick one in the Config panel. The "setting is not a marketplace name" line is gone with the typing: a hand-edited value that is not a name is ignored.

### Fixed (pull request review)
- When the install marketplace has no next steps file and a ticked one has, the steps, their install commands and the "Not in <marketplace> yet" line name the marketplace that supplied them (every step now carries its marketplace).
- The **Open Mod check at session start** setting no longer tells you to press Open on a Mod check row.

### Removed
- **The Mod check row** (the owner's decision D-30, 2026-12-11): its panel, its **Details** button, its three read-only checks and the first-draw run that only fed them (`hooks/mod-check.ts`), its square and its help line. `mod-check` is no longer a built-in panel id. mod-kit's own Mod check pane stays and opens at session start with **Open Mod check at session start**; no command or button opens it on request.

### Release
- Marketplace top: 2.34.889.

## [0.52.0] - 2026-12-10

**A plugin that ships a mod declares its settings in panel.json, the Config panel shows them under the plugin with an `i` mark on every row, no setting is free text for a guest, and the all button flips.** Tests first.

### Added
- **Panel contract 6: guest settings.** A guest's `panel.json` may carry `settings` (key, title, type, choices or `choicesFrom`, default, description, `details`, `takesEffect`). The Dashboard keeps each value in its `settings.json` under `<plugin>.<key>`, lists them in the Config panel under the plugin and edits them there only. The guest reads its own through `$.modKit.settings({ plugin })` as plain data and lays them over its declared defaults, so with no Dashboard it runs on them. `hooks/guest-settings.ts` (the declaration check, rows, the set and the carry-over), `hooks/guest-store.ts` (the file) and `HOST_CONTRACT` 6.
- **No setting is free text.** A guest's setting is a tick (`boolean`), one pick from a list (`choice`) or several ticks from a list (`multichoice`, one tick a line). A number is a choice of steps. A list is fixed (`choices`) or filled by the Dashboard (`choicesFrom`: `installed-marketplaces` or `panels`). `string` and `number` are refused with a plain reason.
- **One-time carry-over.** The first time the Dashboard sees a guest that declares settings it copies the old `userConfig` values from Claude Code's settings into its file (the plugin is then listed under `_migrated`, so it is done once). A value that is not one of the choices (a typed path, say) is left out, the setting is on its default and a toast says so once.
- **The `i` info mark.** Every setting row has an `i` at column 2, with the label at column 4 as before. The engine documents no hover for a pane, so it is pressed: it opens a block under its row saying what the setting does and when a change takes effect (one open at a time, a second press closes it). A mod that gives no details shows its description, else a sentence made from its title, and says "not stated by the plugin" for when it takes effect.
- **Every setting here says what it does and when it takes effect** (`details`, `takesEffect` on all fourteen).

### Changed
- **The all button flips.** It reads `Turn all off` when every square is on and turns them all off; in any other state (none, some, one) it reads `Turn all on` and turns them all on. The rows are packed for the wider word whichever is drawn, so a press never moves a square. With every square off the squares are still drawn, so one can be ticked back.
- **A free-text or number setting of a mod this Dashboard does not own is read-only.** It shows its value and "set in Claude Code's own settings". Toggles and choices of those mods still change in place. This Dashboard's own free-text settings (`sticky`, `order`, `nextSteps`, `homeMarketplaces`) are unchanged and are the next pass.
- A panel that declares settings and cannot be drawn for want of a newer Dashboard or mod-kit says so in fixed words and adds "The plugin runs on its default settings until then."
- `schemas/mod-panel.schema.json` (and the panel contract original) gains `settings`; `RULES_FINGERPRINT` follows it.

## [0.51.0] - 2026-12-10

**The Config panel lists every installed mod's settings and edits all of them in place, and this Dashboard's own settings no longer appear on Claude Code's /config page.** Tests first.

### Changed
- **Every setting, edited in the panel.** The panel lists every installed mod, Claude Code's own built-in mods included, and no longer ends a group with "N more: change them in /config". A toggle or a choice steps on a press; a text or number setting is a field you type in and send with Enter (a number must be one, a word or a blank is refused with a toast and changes nothing). The engine's own rows, a secret-looking key or label and the pane's own view, feed and one-at-a-time keys are still left out.
- **One Pane colours.** It is a single setting, shown once, that colours the Dashboard and the Mod check pane: both read the one stored value, and mod-kit alone uses `claude-code`.
- **The settings live in `settings.json` in the Dashboard folder, not in plugin.json `userConfig`.** Claude Code lists every `userConfig` field on its own /config page and a mod cannot hide one (the plugin manifest reference has no flag for it), so the thirteen settings of this Dashboard moved to `hooks/settings.ts` (one table) and `hooks/settings-store.ts` (read and write). mod-kit's `openOnStart` moved the same way. The first time the file is missing, the values an older install kept in Claude Code's own settings (`pluginConfigs`) are carried over, so nobody loses a setting. A file that exists but cannot be read counts as unreadable, never as defaults, so Redact names still fails closed. Other plugins' settings stay in Claude Code and are edited from the panel through it.
- **Hints say "the Config panel".** The pins footer, the Use Config instead button and toast, and the typing-off messages no longer send you to /config.
- **A pin held by managed settings is gone.** Managed settings could lock only a `userConfig` field, so a pin lock no longer exists; the pure lock logic is kept for the pin helpers.

### Fixed
- **A leftover panel name drew a red row.** A plugin that renamed a panel (from `old-plan` to `plan`) still had its old copy in the plugin cache registering the old name in the same session, and /reload-plugins does not clear it, so "Not shown" listed it. A registration under an id its plugin no longer declares is now ignored. A panel registered by a plugin that declares nothing for it is still listed, in plain words: "a plugin registered this panel, but no installed plugin lists it, so it is not shown".

### Tests
- `settings`, `settings-store` and `config-panel` tests (the table, migration from the old install, unreadable file, two quick writes, one Pane colours, typed values); wiring tests for the panel (built-in mods listed, every kind editable, nothing cut, own settings never asked of Claude Code) and for the leftover panel name.

## [0.50.3] - 2026-12-10

**Redact leaks closed, Next steps easier to read and act on, rename files off unless asked for.** Final public-ready fix pass.

### Fixed
- **Redact: a reply's free text.** With redact on, a reply's `Doing` and `Needs` show as `details hidden` (they are another session's own words, which swapping known names cannot clean). A `Not sent` line no longer repeats the name or id you typed. "Opened ... in a new tab" and "No tab found for ..." mask a name no list holds. A folder called `app` no longer corrupts "Allow the app running Claude Code".
- **Redact numbering.** A session only the fresh read has is `a session`, never a number, so a toast cannot say a different `Session N` from the table.
- **Rename files.** They are for a plugin that suggests names and applies them, which the public marketplace lacks. The new **Rename suggestions from another plugin** setting (`renameSuggestions`) is off by default; off, the Dashboard writes nothing to the session-titles folder and reads nothing from it, and `titleSessions` no longer queues renames. The README and the manifest say it needs that plugin.
- **A read failure** (a `panel.json` that cannot be read) is said in fixed words with the fix, never as the engine's own `HooksError` text; the Next steps and Mod check failure messages no longer carry it either.
- **Next steps**: every group's titles start in one column, the command sits one step in under its title (muted, cut with an ellipsis when wider than the pane, and Copy still copies all of it), the summary ends "Copy a command, then paste it in the chat.", and `Core` is `Everyday tools`.
- **Words explained**: a line under the view buttons says what Feed and One at a time are, one under the session table says what `Id` and `Where` mean, and Mod check says what it checks. A pinned heading carries one bracketed note: `Session control (3, pinned)`.
- No compiled `.js` twins; `tsconfig.json` sets `noEmit`. The Dashboard passes mod-kit's validator, now with the private-word rule run on the public copy by the sync.

### Tests
- Redact tests for a reply, the typed name, the new masking and the stable numbering; wiring tests for the one label column, the cut command, the hint, rename files off by default and on; heading, read-failure and pinned-note tests.

## [0.50.2] - 2026-12-10

**Redact mode covers every line and every press still works; Next steps is one row and one Copy button a step.** Fixes from the second public-ready pass.

### Fixed
- **Redact and tab titles.** With redact on, tmux tabs were retitled `Session N`, so Open (which finds the tab by its name) found nothing. No tab title is set while redact is on; presses are unchanged.
- **Redact read a stale list and failed open.** Lines are now masked against the table's names and the fresh read of the press, an unreadable `/config` counts as redact on, and a name no list holds is masked by the shape of its line and any folder path. Swaps run on the raw text before it is cleaned, and short or digit-only names are left alone.
- **README** now says what redact masks and what stays real.
- **Next steps**: one row a step with its command and one Copy button beside it, one "N not installed" count, ready steps marked, no "open the Dashboard" step inside the Dashboard, a blank line above each group, `Authors: tools for building plugins`, shorter step titles. Install commands wrap after a hyphen or `@`.
- **Session control**: a `View:` label before Feed and One at a time, and the session table starts at column 4 (the reload mark is at most 3 columns, `+` for ten or more).
- The panel title is `Marketplace Dashboard`; private words are gone from the tests, fixtures and comments.

### Tests
- Redact tests for Message, Reload all, the typing-off copy, Open, a stale read and a failed read; new Next steps, layout and reload-mark tests.

## [0.50.1] - 2026-12-10

**Fixes from the design and mods evaluations of 0.50.0: redact mode now covers every line the Dashboard says, and a public install no longer shows a maintainer's queue.**

First, a check on the design evaluation's screenshots: they were taken on the owner's own configuration, so the install commands, the "installed but turned off" rows, the "0 of 14 steps ready" count and the list of eight panels "declared, not registered" came from that machine's installs and another marketplace's own steps file, not from a public install. The Next steps panel names the marketplace the Dashboard was installed from and reads that marketplace's file; a test now shows a marketplace whose file does not ask for pull requests draws no PR line, runs no `gh` and installs from its own name. What was genuine for a public reader is fixed below.

### Fixed
- **Redact mode: the Open press, Reload plugins, Message and Rename no longer say a real name.** Toasts, the result line under a row, the answer to `/message-session` and the rename lines all go through one helper, `redactText` in `hooks/redact.ts`. It swaps each session's label, name, folder, working folder and tmux name for the name the table draws, whole names only (a short label such as `dev` no longer cuts `device` or `dev-server`; the longest name goes first). The old scrub split and joined the text on each label. A rename suggestion draws as `Option N` and its toasts name nothing. Tab titles set on a tmux session carry the drawn name (`titleSessions` with redact on). What a press does is unchanged: the tab is still found by the real name.
- **A public install no longer shows the marketplace's pull requests.** The PR list, the "Help approve" rows and the `gh` runs now happen only when the marketplace's next-steps file says `"approvalPrs": true`. A marketplace that wants the list sets it; the public one does not.
- **Next steps draws an install command once.** A step whose plugin is not installed says `not installed: copy Install <plugin> below` and the command is in the Copy list; a command past the list's ten stays in its row. The headline now says what to do (`copy an Install line below`).
- **A panel that did not load says so in plain words**: `its panel did not load: reload plugins, or turn mods on`, not `declared, not registered`.
- The schema's `$id` names the public repository, not an internal host.

### Changed
- The Dashboard's tests and fixtures hold no session name from a real machine, and no plan, board or worker vocabulary; the test that called a deleted skill now calls `show-dashboard`. Comments no longer name the build plan.
- README: Open and a background session's new tab use the real name to find or title the tab (only what is said is masked).
- Instruction file: no impact

**The Dashboard is ready for the public marketplace: it holds nothing about plan, board or worker panels, and has a redact mode.**

### Removed
- The built-in plan, board and worker panels, the plan tree, Open in, PR state, the plan marker and the plan loader, and the plan skill. Those panels ship with the plugins they belong to, as ordinary guest panels.
- The plan-order and board-path settings, the sort button, the Dashboard's own `panel.json`, the list of plan plugins, the old home-marketplace seed and the handling of a prefixed copy of a plugin.
- Session control's plan line and the tool-call count line. Session control holds nothing about plans.

### Added
- **Redact names** (`redact`, off by default): Session control draws `This session` and `Session 2`, `Session 3` in place of each name, with no folder, so a screenshot is safe to share. Presses still act on the real sessions. `hooks/redact.ts`, with tests written first.

### Changed
- The sticky default is `sessions`. Message text says "the Dashboard" and "<what you need from the sender>" instead of a board's name. The session list atom is `sessionList` (its stored value resets once).
- README, AGENTS.md and the manifest description are rewritten for a reader who has only this plugin and `mod-kit`. Comments, tests and fixtures no longer carry words a public reader does not have, and the Dashboard passes `mod-kit`'s MOD-GATE and MOD-PUBLIC rules with nothing allow-listed.
- Kept, with the reason: the rename suggestion and tab titles still write the files another plugin's hook may apply (both off or silent without one), and the Decision panel still reads the file a question hook writes (it draws nothing without one).

## [0.49.1] - 2026-12-09

### Fixed
- The Mod check row could stick on "Checking"; it now always ends in a pass or a failure.

## Earlier versions (0.1.0 to 0.49.0)

The Dashboard grew from a plan pane into the host for any plugin's panel: the guest-panel contract (versions 1 to 5, including a second panel per plugin and trees), display consent, the panel order and pins, Session control with Message, Open, Reload plugins and Reload all, the Decision panel, Next steps, Mod check and Config. The full history of those versions is in this repository's git log; it is not repeated here because most of it describes panels that now ship with other plugins.
