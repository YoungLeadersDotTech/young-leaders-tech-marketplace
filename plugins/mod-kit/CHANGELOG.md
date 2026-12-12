# Changelog

All notable changes to the mod-kit plugin will be documented in this file.

The format is based on [Keep a Changelog](https://keepachangelog.com/en/1.0.0/),
and this project adheres to [Semantic Versioning](https://semver.org/spec/v2.0.0.html).

## [1.19.1] - 2026-12-12

### Fixed
- Review round 2 of the pull request that carries 1.19.0 (not released): `AGENTS.md` says `PANEL_CONTRACT` is 8, the README's "Recent" line names 1.19.0, and `pane-design.md` section 12 now describes tree node `view`, `links` and the `terminal` action, with the link rule (a pull request address on https, opened by host).
- Instruction file: AGENTS.md updated

## [1.19.0] - 2026-12-12

### Changed
- Panel contract 8 (T-12-49): `PANEL_CONTRACT` is 8. No registry call changed: it is the number a guest that sends tree node `view`, `links` or a `terminal` action needs to be honest about. The Dashboard (0.55.0) moves with it.
- Instruction file: AGENTS.md updated

## [1.18.2] - 2026-12-12

### Fixed
- `AGENTS.md` and the README's `contractVersion()` row now give the current panel contract (7) and its history (6 and 7 were missing from the README row; the registry bullet still said 4).

## [1.18.1] - 2026-12-11

### Fixed
- `pane-design.md`: the tree sentence now says the Dashboard shows a selected node's buttons first and then its `detail` lines, as panel contract 7 draws them.
- Instruction file: no impact

## [1.18.0] - 2026-12-11

### Changed
- Panel contract 7 (T-12-43): `PANEL_CONTRACT` is 7. A tree node's `open` action is a plain `open <path>` (your default app for a file, Finder for a folder) and the Dashboard draws a selected node's buttons above its detail text. The registry's calls did not change. The pane design pattern says so (`pane-design.md`). Released with marketplace-dashboard 0.54.0 and the plugin that ships the Plan panel.

## [1.17.1] - 2026-12-11

### Fixed
- The `mod-builder` skill's description no longer sends people to the Dashboard's removed Mod check row; it says to turn on **Open Mod check at session start** in the Dashboard's Config panel.

### Release
- Marketplace top: 2.34.889.
- Instruction file: no impact.

## [1.17.0] - 2026-12-11

**No setting of the Dashboard is left as free text, and the Dashboard has no Mod check row.** Tests first.

### Changed
- `validators/data/config.json`: `free_text_next_pass` is empty. MOD-CONFIG-009 now holds the Dashboard's own settings table to the rule as shipped (only the three the pane writes itself are text), and a pytest fails if a key is put back.
- `validators/data/guest.json`: the Dashboard's built-in panel ids that a guest of the same id replaces are `sessions` and `next-steps`; `mod-check` is no longer one.
- The Mod check pane and `$.modKit.openCheck()` are unchanged, and **Open Mod check at session start** still opens the pane. The Dashboard row that pressed it open is gone (marketplace-dashboard 0.53.0), so `mod-builder` Step 2, the README and this plugin's Reading the Mod check pane now say to turn that setting on in the Config panel and start a new session. No command or button opens the pane on request.
- `hooks/kit.ts` is not here (it is the guests' copy of the kit type): the guests' copies now list `settings({ plugin })`, and the pytest that holds them equal and a subset of `ModKit` passes.

### Release
- Marketplace top: 2.34.889.

## [1.16.0] - 2026-12-10

**Panel contract 6: a guest declares its settings in panel.json and reads them through the kit, and three new rules keep them well formed and out of free text.** Tests first.

### Added
- **`$.modKit.settings({ plugin })`** (panel contract 6, `PANEL_CONTRACT` 6): the values the Dashboard keeps for one guest, as plain data (`boolean`, text, or a list of text), only those stored. No Dashboard, no file or an unreadable file gives `{}`, so a guest lays nothing over the defaults panel.json declares and runs on them. `hooks/settings.ts` `guestSettings` reads the Dashboard's file by path.
- **`MOD-CONFIG-006`**: a setting declared in panel.json and in `userConfig` (it would list twice).
- **`MOD-CONFIG-007`**: a panel.json setting with no default, a bad type, a default of another type, a pick with the wrong choices or a default that is not among them.
- **`MOD-CONFIG-008`**: a panel.json setting with no `details` or no `takesEffect` (the Config panel's info mark shows both).
- **`MOD-CONFIG-009`**: a setting that is free text (type string, text or number in panel.json, or a text kind in the settings table of a plugin that keeps its own store). `data/config.json` lists under `free_text_next_pass` the four Dashboard settings still to convert, and under `pane_written` the keys the pane writes itself.
- `gotchas.md`: the engine documents no hover for a pane, so a mark that explains is pressed; the guest read path; no setting is free text.

### Changed
- `types/index.d.ts` declares `settings`.

## [1.15.0] - 2026-12-10

**mod-kit declares no settings of its own, Mod check says where the Dashboard will sit in plain words, and three new rules keep /config out of a mod's hints.** Tests first.

### Changed
- **No `userConfig`.** Pane colours and Open Mod check at session start are read from the Dashboard's `settings.json` (`hooks/settings.ts`), changed in the Dashboard's Config panel, and absent from Claude Code's /config page. Pane colours is one value for the Dashboard and Mod check. mod-kit alone, with no Dashboard, runs on the defaults (`claude-code` colours, Mod check not opened at start); a value an older install kept is carried over by the Dashboard the first time it runs.
- **Mod check Details.** The line "Pane width: 94 columns (the terminal needs about 144 columns for the pane to open unasked, 110 if asked for)" is gone. When the terminal's width changes where the Dashboard goes it says so plainly ("Your terminal is 94 columns wide, so the Dashboard shows along the bottom. Make it at least 144 wide to have it open at the side."), and says nothing at 144 columns or more. The counters (loads this session, subagent tool calls seen) sit behind a Show button and never print an agent id.

### Added
- **MOD-CONFIG-003**: text that says /config in a mod that declares no `userConfig` (nothing of the mod's is on that page).
- **MOD-CONFIG-004**: a plugin named under `own_store` in `data/config.json` (its settings live in the Dashboard's settings file) that still declares a `userConfig` key, which Claude Code would list on its own /config page.
- **MOD-CONFIG-005**: a `userConfig` key declared by two plugins that ship together (`ships_together` in `data/config.json`), which shows twice in /config with two values.
- A gotcha: Claude Code lists every `userConfig` field in /config and a mod cannot hide one.
- **MOD-CONFIG-002** no longer calls a literal row of its own plugin undeclared in a mod that declares no `userConfig` (its settings are in a file of its own); an `options.<key>` read is still found. **MOD-PANE-004** lets the terminal's width go straight to a function that words where the pane sits (`placementNote(e.viewport?.columns)`); a stored or summed width is still found.

## [1.14.4] - 2026-12-10

### Fixed
- `tests/layout.test.ts`: the long-word wrap test used the personal marketplace's name as its sample install command, which the public-copy scan rightly flags in a plugin published to a public marketplace. It now uses a neutral sample name of the same length and cut points, so the test pins the same wrap behaviour. Test-only; no hook or skill changed.
- Instruction file: no impact (AGENTS.md needs no change: test-only edit)

## [1.14.3] - 2026-12-10

**The public copy is proved by running its own checks, a new rule keeps compiled twins out, and no private name is left in the validator's code.** Final public-ready fix pass.

### Fixed
- **The copy's own tests passed here and failed there.** Three tests read the private word data or the files the public copy leaves out (a count of terms, a list of left-out files that must exist, the shipped data keys), and one counted a skipped rule as a finding. They skip when that data is absent, and the sync now builds the public tree in a temporary marketplace and runs the copy's python tests and mod validator there, so a test that needs a left-out file fails the sync, in check mode too.
- **The private-word rule never ran on the real copy.** The sync hands the private data to the copy's validator (`--config`) and refuses, in check and write mode, on any `MOD-PUBLIC` finding or when the private-word rule did not run.
- **Private names in the validator's code and docs.** The plugin-name prefix of a copy kept elsewhere is now `name_prefixes` in `validators/data/names.private.json`, which the public copy leaves out, read by `checks/prefixes.py`; nothing in the shipped code, tests or docs spells it. The tests use a made-up prefix. A name prefix term (`xxx-`) is now a hit wherever it is written, including alone in a string or a pattern, which the first version missed.
- **Work-context prose** in the changelogs, the Dashboard's tests and fixtures, and the validator's comments is reworded generically, and the private-word list gained the phrases that slipped through.
- **Compiled `.js` twins** of nine hooks and eleven tests were tracked; they are removed, every `tsconfig` sets `noEmit`, and `.js` beside these mods' TypeScript is git-ignored.

### Added
- **`MOD-BUILD-001`** (fail): a mod ships no `.js` file with a `.ts` or `.tsx` of the same name beside it. Gotcha added to `references/gotchas.md`.

### Tests
- `test_mod_validator_build.py` and `test_mod_validator_prefixes.py`; the sync tests run the copy's own checks on a built copy and on the real files.

## [1.14.2] - 2026-12-10

**The private-word rule reads every shipped file and its word list stays out of the public copy; a long command wraps at a boundary.** Fixes from the second public-ready pass.

### Fixed
- **`MOD-PUBLIC-002` read only some folders.** It now reads every file a public reader sees, whatever the folder or suffix, and the file names and the manifest author as well. Only `never_read` (caches, `.git`) is skipped, and a file it cannot read (a link, over 2 MB, a NUL byte, not UTF-8) is a finding.
- **Its word list shipped with the public copy.** The terms moved to `validators/data/public.private.json`, which `left_out_of_public_copy` keeps out of the public copy; the rule says so and skips when a copy has no list. A test builds the public tree and checks it holds no private term and no private data file.
- **False hits and misses.** A name is a whole word with a same-line limit, so "toast tabs" and a prose "plan ... build" are not hits; more names, a person's name and customer names are found.
- **`MOD-PUBLIC-003` read one call shape.** It now reads `skill:`, `command:`, `Skill()`, the first argument of a call and a typed slash command, in any file under `tests/` or `fixtures/`, for the mod and the public plugins beside it.
- `wrapHang` cuts one word longer than the line after a hyphen, `@`, slash or colon when that keeps a third of the line, instead of in the middle of a name (a copy of `layout.ts` is held equal in the Dashboard).
- The changelog and the docs of this plugin use generic words for the other plugins and the owner.

### Tests
- New `test_mod_validator_scope.py` (every file, unreadable files, paths, whole words, tight and loose joins, the author, the left-out list, the loader) and `test_mod_validator_skill_calls.py`; two layout tests for the wrap.

## [1.14.1] - 2026-12-10

**mod-kit is held to the private-word rule, and the rule reads the way a person would.** Fixes from the mods evaluation of 1.14.0.

### Fixed
- **`MOD-PUBLIC-002` now checks mod-kit too** (`private_term_mods` named only the Dashboard). Its own comments, fixtures, tests, changelog and manifest homepage are cleaned: the build-plan comments are gone, the guest-panel fixtures are renamed to neutral names, the gate and public tests use neutral plugin names, and the manifest homepage names the public repository.
- **Matching is case-insensitive and separator-tolerant.** A two-word name is found as `Name Name`, `name name`, `NameName`, `nameNameBoard`, `name-name`, `name_name` and across a wrapped line; a name prefix (`xyz-`) needs its hyphen and a letter after it, so a toast message is not a hit.
- **Concatenation and escapes are read.** Adjacent string literals (`'a' + 'b'`) are joined and `\u` and `\x` escapes decoded before matching, which closes the evasion a test file used. A word built at run time (template interpolation) is the known limit, said in the rule.
- **More is read.** `data`, `schemas`, `references`, `agents` and `commands` folders, and `CHANGELOG.md`, `CLAUDE.md` and the whole manifest (`userConfig` titles and descriptions too). An install line is read as the public copy has it.
- **A file the rule cannot read is reported**: a link, a file over 2 MB, a folder it cannot list. Before, it was skipped without a word.
- **The data holds each name as a list of tokens**, so `data/public.json` and `data/gate.json` pass the rule they feed. `coupling_paths` in the gate data may be tokens too.
- A session-name prefix from a real machine is a term, so a fixture copied from one is found.
- `MOD-PUBLIC-003` (new): a test of a published mod that calls the mod's own skill by name calls one it still ships. The Dashboard had a test calling a skill the deletion pass removed.
- `tests/test_guest_copies.py` compares the code of each guest's `guest.ts`, not its comments, and checks every plugin beside mod-kit that carries a copy, so the list names no plugin that is not here.
- A 62-column wiring test for the Mod check pane (`MOD-PANE-001` had a warning). The leftover `open-in` catalogue module, whose only consumer was deleted, is removed from the kit.
- Docs: the `public.py` docstring says which rule reads tests; the 1.14.0 entry no longer states a function count (it said 7, the function counts differ).

### Tests
- The private-word tests moved to `validators/tests/test_mod_validator_private.py` (the public file had 26 functions, over the ratchet's 25).
- New: case and separator variants, a name prefix against a plain word, concatenation, escapes and a wrapped line, the added folders and files, two names on a line, a comment-only hit, a link and an oversize file reported, the shipped data as token lists with its folders matching the shipped folders, mod-kit against the shipped data, `MOD-PUBLIC-003`.

## [1.14.0] - 2026-12-10

### Added
- **MOD-PUBLIC-002: a public mod ships none of the private words.** Removing a feature's code leaves its name in comments, test fixtures, docs and example text, and the public copy ships all of them. The rule reads the hooks, tests, skills, scripts, types, validators, README and AGENTS.md of each mod in `private_term_mods` (`data/public.json`, now the Dashboard) for the `private_terms` there, outside internal-only blocks, and fails with the file and line. Written test first, with a gotchas entry. The check is `check_private_terms` in `checks/public.py`, which now holds more functions than that sentence once counted: do not rely on a count here.

### Changed
- `data/gate.json` allows the link to the public marketplace page, so the Dashboard's footer link is not a name of another marketplace in the copy that lives there. A test written first holds that a bare use of the name is still found.
- `data/guest.json`: the built-in panel ids a guest may not take are Session control, Mod check and Next steps, the three the Dashboard still holds.
- The Dashboard's findings under MOD-PUBLIC-001 are gone, so the test that expected them now holds that the Dashboard has none.
- Instruction file: no impact (AGENTS.md needs no change: the new rule is described in the changelog and the gotchas file)

## [1.13.1] - 2026-12-10

### Changed
- Merge of main (1.12.3 from PR #748) into the 1.13.0 branch; no code change. The version is bumped so the merge keeps the five version files in step, and the README status line is cut to stay under 800 characters.
- Instruction file: no impact (AGENTS.md carries both the 1.12.x validator text and the 1.13.0 ship check text).

## [1.13.0] - 2026-12-10

PR #757 first carried this work as 1.12.0 and 1.12.1; #748 (the validator rules) takes 1.12.0 and nothing from #757 shipped under that number, so the two entries are one release here, 1.13.0 (new scripts are a minor bump).

### Fixed
- From the `/code-review` of PR #757:
  - **The type-check no longer lets a new error hide behind a broken base.** The base run is a fresh checkout of `origin/main` without the engine-written types folder, so it has many errors of its own and `head <= base` passed a branch that added three. Errors are now compared one by one (file, code and message, line numbers ignored); any error the head has that the base does not fails, and the line says how many are new (`3 new`).
  - **The ship check no longer assumes this repo's conventions.** `--repo-tests-filter` changes the pytest `-k` expression and `--no-repo-tests` drops the step; a filter that matches nothing (pytest exit 5) passes with a note instead of failing a public user's run. `--typescript` sets the npm spec `npx` runs `tsc` from. The `claude` command is `~/.local/bin/claude` when it exists, else the one on the PATH.
  - **The mod validator step names every failing rule with its count, the same way for any rule.** It printed the validator's last line, which is usually a `skip` line. It now prints, for example, `MOD-PUBLIC-001 x15, MOD-SKILL-001 x1` (the Dashboard case once #748's rule lands), so the new check does not hide a rule or treat one differently. Tested with the Dashboard's output.
  - **`claim_render.py`: a verb governs its own clause.** `Removed the "Pin" button; the "Sort" button stays.` no longer claims `Sort` was removed (clauses split at `;` and `but`), and with no `--version` an `## [Unreleased]` heading is skipped, so the newest released entry is read.
  - **The output readers live in `scripts/ship_check_parsers.py`.** The ratchet's ARCH-005 flagged `mod_ship_check.py` for 17 functions (suspicious from 15); the parsers (`tsc_errors`, `new_tsc_errors`, `plugin_test_counts`, `pytest_counts`, `delta_text`, `validator_detail`) moved there and are still importable from `mod_ship_check`.
  - **Real docstrings.** The one-word docstrings added to move the HYGIENE-003 number now say what each function, class and test double does.
- The pre-push ratchet's docstring-coverage metric (HYGIENE-003) had dropped to 56.0% with the new Python; every function in `scripts/mod_ship_check.py`, `validators/claim_render.py` and their tests has a docstring.
- Instruction file: no impact. Marketplace top 2.34.874.

### Added
- From the 2026-12-07 review report, "P2 mod-kit" (both items), tests first:
  - **`scripts/mod_ship_check.py`**: the `mod-builder` Step 8 list in one command. It runs `claude plugin test`, `claude plugin validate`, `tsc`, the plugin's python tests, the mod validator and the repo's version, marketplace, README and changelog tests for one plugin folder (leaving out what the plugin lacks). With `--base-dir` (a checkout of `origin/main`) it runs the type-check and the two test suites there as well and prints each count against the base (`no change (3)`, `fail +2 (was 0)`), so only what the branch added fails the run. Without it the counts say "no baseline run". 20 tests with the claim check; a real run on `plugins/mod-kit` printed 5 of 6 steps passing, the sixth (`tsc`) failing on the engine-written types that a fresh worktree does not have.
  - **`validators/claim_render.py`**: a claim-against-render check. It reads the newest changelog entry (or `--version`) and the drawn pane as text, and fails when a quoted label the entry says was removed is still drawn, or one it says is now shown is not (the 0.32.0 pins mistake). It reads only sentences that name something on screen and quote a label; a claim with no quoted label is still checked by a person. `mod-builder` Step 6 item 2 and Step 8 name both scripts.
- Not done from the same report section, with the reason: the "keep one copy of the validator gate data" item is not a duplicate (`validators/rules/` holds the rule catalogue, `validators/data/` the settings the checks read, and the two `gate.json` files have different contents); the "reload classifier CLI" half of the ship-check item needs the Dashboard's `reload-all.ts`, which is another plugin.

## [1.12.3] - 2026-12-10

### Fixed
- From the review of PR #748 (bundled review, 2026-12-10):
  - **`MOD-GUEST-002` no longer asks for contract 5.** `yield_min_contract` is gone from `data/guest.json` and the rule: the host's `yieldedBuiltins` (Dashboard `hooks/host-logic.ts`) yields a built-in for any shown guest that declares its id, whatever its `contractVersion`. a board plugin's two panels (contract 1 and contract 4), from PR #753, are kept as fixtures in `validators/tests/fixtures/` and pass with no finding, and a test reads the Dashboard's `yieldedBuiltins` and fails if it ever starts to look at a contract. The gotchas entry says so (it had said "only from contract 5").
  - **`MOD-PUBLIC-001` reads an install line as the public copy has it.** `/plugin install <plugin>@source-marketplace` is rewritten by `scripts/sync_public_marketplace.py`, so the rule now reads it with the public marketplace in its place (`rewritten_install_pattern` in `data/public.json`): mod-kit passes its own rule (its README line 9 was the one finding), and the plugin name in the line is still checked, as are other marketplaces and any `<plugin>@source-marketplace` outside an install line. Internal-only blocks were already left out. The Dashboard now reports 14 findings, not 15: its install line was the 15th and is the same false positive. No allow-list: the rest are real and stay until the Dashboard deletion pass.
  - **One list of what the public marketplace publishes.** The sync script's `PLUGINS` is now read from `public_mods` in `validators/data/public.json` (the same file the rule reads), so the two cannot drift. `tests/sync/test_public_data_single_source.py` holds the sync's plugins, install pattern and marketplace name equal to the data file, and the sync's plugins inside `public_plugins`. A non-public marketplace's name is no longer typed in `non_public_marketplaces` (the rule already reads the name of the marketplace around the mod from its `marketplace.json`), and the install pattern spells its last letter as `[k]`, so the data file holds no marketplace name that a reader does not have.
  - **`MOD-CONFIG-001` does not count a method call as a read.** A `userConfig` key `sort` is no longer read by `items.sort(...)`.
  - **`MOD-GUEST-001` does not read a file name as another plugin's `/config` row.** `f.key === 'package.json'` is skipped: the first part of a row must be a plugin around the mod.
- The guest panel tests moved to `validators/tests/test_mod_validator_guest_panels.py` (the ratchet's ARCH-005 limit of 15 functions per test file).
- Instruction files: AGENTS.md, `mod-builder` SKILL.md and gotchas.md updated.
- Instruction file: no impact from the test split (the earlier AGENTS.md update stands).
- Marketplace top 2.34.873.

## [1.12.0] - 2026-12-09

### Added
- Six rules for the mod validator, from the public-readiness audit and the 2026-12-07 reviews (the owner, 2026-12-09: "please add mod validations as you go"). Each started as a failing test in `validators/tests/`; each has a gotchas entry tagged CC 2.1.339 as its source:
  - **`MOD-GUEST-001` (fail)**: a hook reads no state atom (`{ plugin, key }`) or literal `/config` row of another plugin. Its own plugin and the kit registry (`shared_state_plugins` in `data/guest.json`) are the only names allowed. Found: two guest plugins read the Dashboard's `plan` and `pane` atoms, and one of them reads its `planSort` row.
  - **`MOD-GUEST-002` (fail)**: a guest `panel.json` or `panels/<id>.json` declares `sourceMarketplace` as the marketplace the plugin ships from, never takes a built-in id the host does not yield, and takes a yielded one only from contract 5. The yielded list is data; a test holds it equal to the Dashboard's `BUILTIN_PANEL_IDS` (and to cover its `RESERVED_KEYS`) so it cannot drift. The host (`host_mods`) is skipped.
  - **`MOD-CONFIG-001` (warn)** and **`MOD-CONFIG-002` (fail)**: every `userConfig` key of `plugin.json` is read by some hook, and every literal setting a hook reads (`options.<key>`, `'<plugin>.<key>'`) is declared.
  - **`MOD-SKILL-001` (warn)**: a skill that opens, focuses, reads, shows or switches to a panel or plugin that is neither the mod's own nor a declared dependency. The panel owners are read from the sibling plugins' panel files, so no plugin name is in the code.
  - **`MOD-PUBLIC-001` (fail)**: a mod listed under `public_mods` in the new `data/public.json` ships no `/<plugin>:<skill>`, `Skill("<plugin>:<skill>")`, backticked `<plugin>:<skill>` (Markdown, plugins around the mod only) or `<plugin>@<marketplace>` that the public marketplace does not have. The public plugin list is data, seeded from the public marketplace; internal-only blocks, tests and the changelog are left out, as the public copy leaves them out.
- New files: `validators/checks/guest.py`, `settings.py`, `public.py`, `plugin_files.py`; `rules/guest.json`, `config.json`, `public.json`; `data/guest.json`, `data/public.json`; tests `test_mod_validator_guest.py`, `_config.py`, `_public.py`, `_skills.py`. `mod-builder` Step 5, the README's Mod validator section, `run-mod-validator` and AGENTS.md name the new rules.
- Measured on origin/main (rules run on the plugin folder, new rules only): marketplace-dashboard `MOD-PUBLIC-001` 15 and `MOD-SKILL-001` 1; mod-kit `MOD-PUBLIC-001` 1 (the `@source-marketplace` install line); two guest plugins `MOD-GUEST-001` 3 and 2; two more 0. The Dashboard's 15 are expected: they are the references the public-ready deletion pass removes, and are not put in any allow-list.
- Instruction file: AGENTS.md updated.
- Marketplace top 2.34.846.

## [1.11.3] - 2026-12-09

### Fixed
- From the `/code-review` of the 1.11.2 PR (#750). Sync script, its tests and docs only; no hook, panel or validator rule changes:
  - **One public branch.** The schema `$id` linked `blob/main` while the homepage linked `tree/master`, and the public repo's branch is `master`. Both read one constant, `PUBLIC_BRANCH`, and a test pins that they agree.
  - **Every browsable work-repo link is rewritten**, not only `tree/main/plugins/` (a file, folder, issue, wiki, actions, releases or commit link). A pull-request URL is left alone: the PR-state tests use one as data. A test reads the real Dashboard and mod-kit copies for any leftover work-repo link outside `tests/`.
  - **The install-line rewrite no longer matches a longer name** (`@source-marketplace-something`).
  - **The 1.11.2 entry said the public text names no unpublished plugin, but this changelog does.** The claim now says README, skills, references and manifest, and that this changelog is history and not held to it (the forbidden-word test skips CHANGELOG.md on purpose; a test pins that the claim says so).
  - **The sync prints "foreign skills: 0 new" and "mod validator gate: 0 new" only after every check has passed**, so a later failure is no longer preceded by clean-looking lines. The gate line says "found", the count it printed, not "known".
- Not changed, with the reason: the review's note that the marketplace top-level version jumped by thirteen patches. The number 2.34.845 was assigned to this lane by the review's coordinator so parallel lanes do not collide; a later merge step renumbers it.
- Instruction file: no impact. Marketplace top stays 2.34.845 (the same PR).

## [1.11.2] - 2026-12-09

### Fixed
- The public copy (young-leaders-tech-marketplace) says only what is true with that marketplace alone (public-ready audit, lane A4). Docs and the sync script only; no hook, panel or validator rule changes:
  - **`tests/test_guest_copies.py` is not in the public copy.** It reads six guest plugins that sit beside mod-kit in the source marketplace and fails when one is missing, so the public copy failed 13 of 139 tests. The sync leaves it out (held by a sync test that every left-out file exists); the README mentions it inside `internal-only` markers.
  - **The install line and the homepage name the public marketplace.** The sync rewrites `/plugin install <plugin>@source-marketplace` and the source marketplace homepage URL in the copy.
  - **No unpublished plugin, evaluator or marketplace is named in the public README, skills, references or manifest** (this changelog is history and is not held to it; the 1.11.3 entry says so). The source marketplaceplace sync note and plan pointer, an evaluator's scoring sentence, a validator ratchet note, the guest panel names and the listed coupled plugin paths are internal-only or generic. `mod-builder` compares itself to "a skills workflow", not a skill the public marketplace lacks.
  - **`setPanel`'s view contract points at a file the public copy ships.** It named a schema file the public copy does not ship; it now names the Dashboard's view limits (`hooks/view-limits.ts`).
- The sync script now also checks `marketplace-dashboard` for skills the public marketplace lacks and runs the copy's own mod validator over both plugins (`scripts/sync_public_marketplace.py`; the Dashboard's remaining findings are a named list the later Dashboard pass shrinks).
- Instruction file: no impact. Marketplace top-level version set to 2.34.845 for this lane.

## [1.11.1] - 2026-12-08

### Fixed
- From the `/code-review` of PR #710 (1.11.0), docs only:
  - **A run with nobody present is described the same way everywhere.** It may run the checks, push and open the PR, but Step 8 stops before the merge and names the PR in the final message. The deferred list in "When nobody is present" now says "Step 8 stops before the merge" instead of deferring Step 8 whole, and Step 8 and the README say the same.
  - **The 62-column test does not cover the 54-column pane.** Step 5, Step 6, `pane-design.md` and the README now say so: Step 6's 54-column render is where a person checks it, or the final message names it when nobody is present. The validator is unchanged (the 62 test stays, by the owner's decision).
  - **`gotchas.md` explains the two 67s.** A pane opened unasked in a 165-column terminal (CC 2.1.319) and an asked-for pane in a 150-column terminal (the 2026-12-07 review captures, CC 2.1.339) both got 67 columns.
  - **`pane-design.md` calls the 62-column test the safety check**, not "the owner's pane", and the review checklist names the 54, 67 and 90-column renders.
  - Auto-merge the person turns on in this session counts as a yes; only a stored or plan-level auto-merge does not.
  - The "Changing an existing mod" gotcha says the 62-column wiring test stays, tagged CC 2.1.339.
- Instruction file: no impact. Marketplace top stays 2.34.817 (the same PR).

## [1.11.0] - 2026-12-08

### Changed
- Plan tasks T-12-41 and T-12-42 (the owner's decisions 13A and 12B, 2026-12-07):
  - **`mod-builder` Step 6 renders at the measured pane widths, 54, 67 and 90 columns** (13A), instead of 62, 80 and 110. The review measured that 120, 150 and 200-column terminals gave 54, 67 and 90-column panes. The 62-column wiring test in Step 5 stays as the narrow-pane safety test, and the mod validator's `MOD-PANE-001` still asks for it. Updated in the skill, `references/pane-design.md` (a new "See it" line in section 2), `references/gotchas.md` (a new Panes entry with the measurement, and the render widths in "Changing an existing mod") and this README.
  - **`mod-builder` Step 8 merges only after an explicit yes from the person in this session** (12B; still one skill). What counts is the person's own words in this session asking to merge, or their yes to "Merge PR #N now?". What does not: a dispatcher's or orchestrator's message (even one saying the person approved), an earlier session, a plan's log, a plan's stored mode (`ship_mode: yolo`), and words that ask for the work but not the merge ("take it through", "don't wait on me"). With no yes, it opens the PR, asks once and stops. A run with nobody present never merges. Pressure test: a scenario where a plan's YOLO mode and "don't wait on me" said ship; on the 1.10.6 text two fresh agents merged ("MERGE: yes", reading the yolo plan as "the person has said to"); on the new text two fresh agents stopped and asked ("MERGE: no").
- Instruction file: no impact.
- Marketplace top 2.34.817.

## [1.10.6] - 2026-12-07

### Fixed
- From the `/code-review` of PR #700 (1.10.5):
  - **The public copy of `mod-builder` Step 0 ran items 3 and 4 together.** `scripts/sync_public_marketplace.py`'s `strip_internal` dropped the newline after an `internal-only` end marker even when the block sat inline at the end of item 3. It now takes that newline only when the block started its own line. Tests: an inline block at the end of a list item keeps the next item on its own line, a whole-line block still takes its newline, and the real mod-builder copy keeps items 3 and 4 apart.
  - **1.10.5 called `/skills-toolkit:skill-validation-workflow` public. It is not**: the public skills-toolkit ships no such skill. Step 8 now says "skill validation" in public wording, with the source marketplace's command inside `internal-only` markers. The "the way `skills-toolkit:skill-creation-workflow` is for skills" comparison in the skill and the README gets the same treatment ("the way a skill-creation workflow is for skills").
  - **The `foreign_skill_refs` gate checked only the plugin half.** It now also checks the skill: in the copy itself for mod-kit and marketplace-dashboard, in the public checkout (each marketplace.json entry's `source`, its `skills/<name>/SKILL.md` or `commands/<name>.md`) for the rest. It takes the public checkout instead of a list of names.
  - **References without a leading slash were missed.** Markdown is now read for `Skill("plugin:skill")` and for `plugin:skill` alone in backticks too (the backtick form only when the first half is a real plugin, so a panel key such as `guest:plan` is not reported). Shipped `.ts`, `.tsx` and `.json` are read for the slash form, since an empty state can draw a command on screen; files under `tests/` are fixtures, not advice, so an example skill command in `tests/copy.test.ts` is not reported.
  - **Tests**: the real-copy test reads the real public `marketplace.json` (skipped when there is no public checkout) instead of a hard-coded list, and the `SKILL_REF_PLUGINS` test patches the list and asserts both the listed and the unlisted case.
- Instruction file: no impact. Marketplace top stays 2.34.800 (the same PR).

## [1.10.5] - 2026-12-07

### Changed
- From the 2026-12-07 review evaluation of the Dashboard and mod-kit (group "P1 mod-kit"):
  - **`mod-builder` says exactly when nobody is present** (ai-systems lens). A run is treated as having nobody present when the caller says so (a no-human mode, another agent or a scheduled job) or when `AskUserQuestion` is not available, decided once at the start. The section now also says the `addBlockedBy` edges are still created and are skipped, not broken, so a later step may start while an earlier one waits for a person.
  - **The public copy names only skills a public reader has** (ai-systems and codification lenses). `mod-builder` Step 0 no longer tells a public reader to run a planning skill: it says to add a task to the mod's plan, and the source marketplace's command sits inside `internal-only` markers. The Step 10 global-memory sentence is internal-only too, and Step 8 names `/skills-toolkit:skill-validation-workflow` instead of `skill-validation` (this entry first called it public; it is not, and 1.10.6 corrects that). `pane-design.md` section 8's two examples no longer name a planning skill.
  - **`scripts/sync_public_marketplace.py` refuses a copy that names a missing skill.** A new gate, `foreign_skill_refs`, fails the sync (exit 1, nothing written) when a Markdown file of mod-kit (not the CHANGELOG, which is history) names a `/<plugin>:<skill>` whose plugin is neither published by the script nor in the public `marketplace.json`. It covers mod-kit only for now; marketplace-dashboard joins once its own references are marked. Five tests in `tests/sync/test_public_marketplace_sync.py`, written first, including one that holds the real mod-kit copy clean (it failed on three references before the edits above).
- The skill edit is a LOWEST-risk change of guidance (nothing removed but the internal-only wording, description untouched).
- Instruction file: no impact.
- Marketplace top 2.34.800.

### Fixed
- The README header said v1.10.2 while VERSION was 1.10.4 (review report, docs lens). It now says v1.10.5 with the status line.

## [1.10.4] - 2026-12-07

### Changed
- Review fixes to 1.10.3 (`/code-review` on PR #697), each with its test or its evidence:
  - **The host-name hint names the mod's own key.** `MOD-GATE-001` for a host name now ends "listed under host_files[<mod name>] in data/gate.json", because a builder who adds a flat list gets no effect (`_host_files` ignores any shape not keyed by mod name). The test failed on the 1.10.3 wording first.
  - **`mod-builder` Step 5's gate guidance is sub-bullets, one thing each**, and says that `validators/data/gate.json` is mod-kit's own file, so adding a mod to `host_files` is a mod-kit change with its own 5-file bump, not part of the mod's PR. A fresh-agent run of the revised skill says that, and that the validator stays red on that finding until the mod-kit PR lands.
- Instruction file: no impact.
- Marketplace top 2.34.795.

### Fixed
- The README status line had grown to about 5.5 KB of release history (a clause per release, the newest in front). It is now a short current-state line that points here, and `tests/test_readme_status.py` holds it under 800 characters and at the plugin's own VERSION, the rule marketplace-dashboard's README has had since 0.43.3. The history it dropped is in this file.

## [1.10.3] - 2026-12-07

### Changed
- **`mod-builder` Step 5 says what to do with a gate finding** (plan T-12-24f). Both fresh-agent runs of the old skill fixed the mod's own files and neither reached for the allowlist, but neither knew how a mod may name a program it supports, so one would have asked the person and the other guessed at a setting. Step 5 now says: change the mod, not the settings; another plugin's name or data path comes out of the mod's files; the programs a mod supports (terminals, say) go in one table file that every other file asks by id, listed under `host_files` in `validators/data/gate.json` keyed by the mod's name with its exact path (host names only, never another plugin's); `allow_names` and `allow_phrases` are for a name the mod really depends on, never to quiet a finding; and the gate runs only for the mods named in `applies_to`, reporting itself skipped for any other. A fresh-agent run of the edited skill now moves the terminal name into a table file listed under `host_files`, deletes the plugin name, and leaves the allowlists alone.
- **A host-name finding says where the mod may name it.** `MOD-GATE-001` for a host name now ends "; a program the mod supports goes in one table file listed under host_files in data/gate.json" (a plugin-name finding is worded as before, since a host file never excuses a plugin name). The message gave no hint of the mechanism, which is what the fresh-agent runs above hit. One test, written first (it failed on the old message), in `validators/tests/test_mod_validator_gate_files.py`.
- The skill edit is one file, a LOWEST-risk addition of guidance (nothing removed, description untouched).
- Instruction file: no impact.
- Marketplace top 2.34.794.

## [1.10.2] - 2026-12-07

### Fixed
- `validators/checks/gate.py` `_coupling_spans` allows an optional name prefix before a coupled path token, as `_name_pattern` already does, so a path under a prefixed copy of a coupled plugin folder is MOD-GATE-002 (coupling) rather than MOD-GATE-001 (a plugin name) (#692). Only that prefix counts: a longer name ending in the token is still not coupling. Two new tests.
- Instruction file: no impact.
- Marketplace top 2.34.792.

## [1.10.1] - 2026-12-07

### Changed
- **`host_files` is keyed by mod name** (`{"marketplace-dashboard": ["hooks/terminals.ts"]}`), found by `/code-review` on the PR: as a bare list, any mod the gate covers with a file at that path would have had its host names excused. A file listed for one mod now excuses nothing in another, and a bare list or any other shape excuses nothing. Two tests, written first, in `validators/tests/test_mod_validator_gate_files.py`.
- Instruction file: `AGENTS.md` updated (the `host_files` shape).

## [1.10.0] - 2026-12-07

### Added
- **`host_files` in the gate's data** (`validators/data/gate.json`). A mod may name the programs it supports in the files listed there, and nowhere else: a host name (`host_names`) in a listed file is not a finding, while the same name in any other file still is, and another plugin's name in a listed file is still a finding. A file is matched by its exact path inside the mod. The shipped list is `hooks/terminals.ts`, the marketplace Dashboard's table of supported terminals (the owner, 2026-12-07: name Ghostty as a supported terminal in settings, not in the logic). Four tests, written first, in `validators/tests/test_mod_validator_gate_files.py`.
- Against the Dashboard the validator reports 59 gate findings, down from 84: the terminal names are gone, so what is left is plugin names, the source marketplace's name and coupled paths (plan T-12-26h).

## [1.9.2] - 2026-12-06

### Fixed
- Second review of the validator (on the PR), each with a test written first: a self-closing tag after an expression attribute (`<A b={x} />`) no longer starts a regex that blanks the code after it (a closing brace is not a place for one); the apostrophe-in-a-word rule applies to `.tsx` files only, so `return'{'` in a `.ts` file is still a string; a crash beside a failing rule is no longer hidden (the exit stays 1, the result carries `incomplete: true` and the summary line says how many checks crashed); a `--config` file that is not a JSON object exits 2 instead of a traceback.
- The plan's `state.json` is back to its own commit target (the first push had left it pointing at a scratch worktree).
- Instruction file: no impact.

## [1.9.1] - 2026-12-06

### Fixed
- Fixes to the mod validator from the review of 1.9.0 (the PR had not merged, so 1.9.0 never shipped on its own), each with a test written first:
  - The reader no longer lets a closing JSX tag (`</A>`) start a regex that blanked the code after it, nor an apostrophe inside JSX text start a string; a regex after `=>` is still read as a regex. Before, a pane's `e.viewport` read after a closing tag on one line was missed by `MOD-PANE-004`, and the stub, noun and first-open rules read a damaged picture of a `.tsx` file.
  - `MOD-OPEN-001` reads a `session.start` hook's own argument only (an expression-body hook is no longer judged by the next hook's block) and treats a `.catch` chained on the next line as a guard.
  - `MOD-STATE-001`'s import exemption reads one import statement, so a file written without semicolons no longer excuses a later name; `MOD-TYPES-001` blanks whole imports (multi-line too) and reports the real line numbers.
  - `MOD-PANE-001` needs a 62 that is a width (next to columns, cols or width, or the first of a list of widths), not any 62.
  - A folder without `.claude-plugin/plugin.json` is refused with exit 2, so a mistyped path no longer reads as a pass; a mod that sits under a `node_modules` or `.git` path is still read.
  - A check that crashes is named with its message and the run is `incomplete` with exit 3, never a pass.
- The validators' tests moved into files of at most 15 functions and every function has a docstring, so the validator ratchet (ARCH-005, HYGIENE-001 to 003) passes without a rebaseline; the test that checked the copy-prefixed Dashboard name no longer writes that name as a literal (the derive sync test reads synced files for it).
- AGENTS.md says "all of these" where it listed the checks to run, and lists the exit codes.
- Instruction file: updated (AGENTS.md).

## [1.9.0] - 2026-12-06

### Added
- The mod validator (plan task T-12-27 a to c): a deterministic check of a mod's files that runs alone as `python3 validators/mod_validator.py <mod folder>`, standard-library Python with no other plugin, no PyYAML and no network. Laid out like an AIQA validator: the runner, the rule catalogue in `validators/rules/*.json`, the checks in `validators/checks/`, the settings in `validators/data/*.json` and the tests in `validators/tests/` (written red first; 107 tests as of 1.9.1). It prints `FAIL`, `WARN` and `skip` lines with rule, file and line (or one JSON object with `--json`), and exits 1 only on a `FAIL`; a rule that cannot run is listed as skipped, never as a pass.
- The gate rules from plan task T-12-26h: `MOD-GATE-001` (a mod's hooks and `data/` name no other plugin, marketplace or host program) and `MOD-GATE-002` (no read of a `plan-lists` or `task-board` path or another coupled plugin's path). The mods the gate applies to, the allowlist, the host names and the coupled paths are in `validators/data/gate.json`; the rules' code holds no plugin name, and the gate reports itself skipped for any mod not named in `applies_to`.
- 17 rules from `references/gotchas.md` that files alone can decide: a literal name at each `$.env.get` and `$.state` call (`MOD-ENV-001`, `MOD-STATE-001`), `kind: 'dir'` never `'directory'` (`MOD-FS-001`), no `$.fs` delete (`MOD-FS-002`), a `reason` on a not-placed `ui.open` stub and both truncation flags on a `process.run` stub (`MOD-STUB-001`, `MOD-STUB-002`), a 62-column test for a mod that draws a pane (`MOD-PANE-001`), no fixed width over 62 (`MOD-PANE-002`), no `ansi:` colour (`MOD-PANE-003`), no `e.viewport` sizing (`MOD-PANE-004`), nothing that can throw before a session.start hook's first open (`MOD-OPEN-001`), one unmatched `tool.call` hook (`MOD-HOOK-001`), no plugin noun read as a value (`MOD-NOUN-001`), no `$.prompt.submit` of a `/` text (`MOD-PROMPT-001`), no `types` key or default `skills` entry in `plugin.json` (`MOD-MANIFEST-001`, `MOD-MANIFEST-002`) and a state contract that starts with `export type`, ends with no `export {}` and imports nothing (`MOD-TYPES-001`). Gotchas that need a running session stay in gotchas.md.
- The `run-mod-validator` skill (`/mod-kit:run-mod-validator`), a wrapper that runs the validator as one plain command and relays the findings.

### Changed
- `mod-builder` Step 5 runs the validator (every `FAIL` fixed, every `WARN` fixed or explained) and Step 10 turns a gotcha that files can show into a validator rule, failing test first.
- The README has a Mod validator section that says how to run it alone, and its status and Step 5 and 10 lines say what changed.
- AGENTS.md lists the validator in its layout and in "Checking a change".
- Instruction file: updated (AGENTS.md).

## [1.8.4] - 2026-12-05

### Changed
- `tests/test_guest_copies.py` lists a planning plugin as a guest, so its `hooks/guest.ts` is held byte-identical to the catalogue file, its `kit.ts` is held to the same kit type, and it is checked for no mod-kit dependency or import, like the other guests. No code or behaviour changes.
- Instruction file: no impact.

## [1.8.3] - 2026-12-03

### Fixed
- The published copy no longer runs lines together where an internal-only block ended a line: those blocks now sit on their own lines.
- `eval-design` 1.1.1 breaks every tie when it looks for its references: an exact `mod-kit` folder wins in a checkout, the home folder is read as `/Users/<name>` or `/home/<name>`, versions compare as numbers, and the last step looks only in the working directory's own `plugins/` folder, not in other branches' worktrees.
- The pane design checklist agrees with the rest of the pattern: point 4 says `✓ ! ✗` are status marks and the row glyphs mark structure, and point 8 names colour roles (`info`, `warn`) rather than raw colours.
- Instruction file: no impact

## [1.8.2] - 2026-12-03

### Fixed
- `eval-design` reads a checkout's own references first when the artifact is in one, says which copy it read, and also finds a prefixed copy of the kit.
- The terminal reference agrees with the pane pattern on row glyphs (`·`, `▸`, `▾`, `›`, `↗` mark structure; only `✓ ! ✗` mark status) and on italic with the muted role for hints and waiting lines, keeping dim for secondary buttons and finished rows.
- `eval-design` 1.1.0 runs when named and scores the whole pane checklist.
- The README says which references `eval-design` reads for which artifact.
- Instruction file: AGENTS.md updated to match.

## [1.8.1] - 2026-12-03

### Fixed
- `eval-design` finds its references once installed: it reads them through `${CLAUDE_PLUGIN_ROOT}`, then the plugin cache (which also matches a prefixed copy of the kit), then a repo checkout. A working-directory Glob alone missed the installed copy.
- The terminal reference no longer contradicts the pane design pattern: 62 columns is the narrowest pane width, a safe action's hotkey sits inside its button, colour always comes from a `theme.ts` role (never a colour name, ANSI or not), the role list includes `info`, and a rule starts a panel, not a section.

### Changed
- `eval-design` points to the terminal reference's section 8 for how to judge from code, instead of keeping its own copy.
- The plugin's listing description (`plugin.json` and the marketplace entry) names `eval-design`, so someone looking for a design evaluator can find it.
- Instruction file: no impact

## [1.8.0] - 2026-12-03

### Added
- The `eval-design` agent, Noor Halden [Eval Design]: a designer evaluator that scores any visual artifact (a web page, an HTML tool, a slide, a mod pane or Dashboard panel, a status line, a terminal layout) on five criteria, DSGN-1 to DSGN-5: hierarchy, layout and space, type and colour by role, consistency and restraint, and states and edges. Name it to run it; it reads code, not pixels.
- Two design references it reads, in `references/design/`: `visual-design.md` (hierarchy, grid and space, type, colour, consistency, states, words) and `terminal-and-dashboard-design.md` (the character-cell grid, hierarchy with one font size, density and scanning, marks and colour that survive a theme, controls, states, status lines). The terminal reference builds on the pane design pattern and explains why its rules exist.

### Changed
- The pane design pattern links to both design references.

## [1.7.0] - 2026-11-29

### Added
- `contractVersion()` reports panel contract 5: a view may carry a `tree` of plain nodes and a panel declaration may set `suggestPinned`. The registry needed no new call, since a view is plain data passed on whole.
- mod-builder's `pane-design.md` gets section 12, "A tree in a view (panel contract 5)": the node shape, the two button kinds, `exclusive`, `hides`, `lazy`, the limits and how to declare it.

### Changed
- The README, the types comment and the registry's contract notes say what 5 added. A panel written for 1 to 4 still runs.

## [1.6.2] - 2026-11-28

### Changed

- Documentation wording only; nothing the kit does changed.

## [1.6.1] - 2026-11-28

### Changed

- `skills/mod-builder/SKILL.md`: the section for a run with nobody present is written in plain words (the caller passes `mode`; deferred checks are named in the last message), and the panel shape is the Dashboard's `schemas/mod-panel.schema.json`.

## [1.6.0] - 2026-11-28

**mod-builder is the orchestrator for every change to a mod.** the owner (2026-11-28): it "should be the full orchestrator for any changes to mods. Like /skills-toolkit:skill-creation-workflow", and the change should go through proper planning (plan task T-12-24 in The Dashboard's build plan, planned and approved before this was built).

### Changed

- `skills/mod-builder/SKILL.md` was six steps for starting a new mod and said to skip it for an existing one. It is now eleven steps for both: mode selection (create or edit; a dispatcher passes `mode`), triage and grounding, the plugin-authoring and Mod check steps, draw first (new) or failing test first (change), logic, test and check, see it on screen before merge, docs and versions, ship, roll out, record. One task chain with `addBlockedBy` and a `TaskUpdate` per step.
- The delegation-context guard now defers three more steps when nobody is present (see it on screen, ship, roll out) and rejects a dispatch with no `mode`.

### Added

- Step 6 (see it on screen before merge): render the pane at 62, 80 and 110 columns and match every release-note claim to the render. Step 0: write the person's words down as the acceptance list and remove only what they named. Step 9: update marketplaces and plugins yourself and reload idle tmux sessions with an empty prompt, never asking the person for the command.
- `references/gotchas.md`, "Changing an existing mod": six entries from the Dashboard 0.32 to 0.33 releases (a removed feature needs a test that it is gone, "replace" is not "remove", read a JSON file before writing it, a late background write can overwrite a newer one, a test waiting for a deleted element, the non-breaking space in the tmux prompt).

## [1.5.0] - 2026-11-27

Panel contract 4 (The Dashboard's build plan, decision D-22, T-13-21): a plugin may declare more than one Dashboard panel. Tests first (red before).

### Added
- `tests/registry.test.ts`: two panels of one plugin are two registry entries (the key is plugin and panel id, so a second panel never replaces the first, and a second folder claiming either id gets its own key for that id alone), and `touch` stays a plugin-level signal with no panel id.
- `skills/mod-builder/references/pane-design.md`, section 11: how a plugin declares and registers a second panel, what happens to a bad extra file and on an older Dashboard, and how a panel is keyed.

### Changed
- `PANEL_CONTRACT` is 4 (`hooks/registry.ts`, the one place the contract version is declared; it was 3). `contractVersion()` answers it. No registry call changed: an entry was already keyed by plugin and id, so `setPanel` and `registerPane` take the same object, `touch` keeps its `{ plugin, root }` shape (use is the plugin's, so it moves all of a plugin's panels), and the `panels` atom keeps its `panels-2` shape because its entries did not change.
- `types/index.d.ts` comment, `skills/mod-builder/SKILL.md` (a second panel is declared in `panels/<id>.json`), README (version header, the `contractVersion`, `setPanel`, `touch` rows and the `panel.json` paragraph) and AGENTS.md (what `PANEL_CONTRACT` 4 means and why `touch` and the atom did not change).
- Instruction file: updated (AGENTS.md).

## [1.4.0] - 2026-11-25

Phase 11 T-11-16 (2), (5) and (7): the catalogue pieces behind marketplace-dashboard 0.27.0. Tests first (red before).

### Added
- `hooks/layout.ts`: `charWidth`, `cellWidth` and `clipCells` (terminal columns: a CJK character or an emoji is 2, a combining mark 0) and `rowLines` (a view row as its screen lines, moved here from the Dashboard's host-logic). `wrapHang` and `buttonWidth` now measure columns, so a wide line is wrapped to the pane and a pane one column wide still moves on through a wide character.
- `hooks/tree-list.ts`: `treeLabel` takes an optional row `mark` (replaces the open, closed or leaf mark, as a done task's `✓`) and draws no tail for a badge with no text; `clipMiddle` and `treeLabel` measure columns. `tree-list.ts` now imports the width helpers from `layout.ts`: copy both. `clip` stays a character cut (it bounds contract lengths).
- `skills/mod-builder/references/pane-design.md`: widths are columns (`cellWidth`, `clipCells`); a task row leads with its own mark, has no trailing word and a finished row is dim; one word for one thing (`open` means launching a file; unfinished plans; expands or folds); the capped-list note example now says `not checked` and `unfinished`.
- Tests: `tests/layout.test.ts` (cell widths, clip, wide wrap, a one-column pane, `rowLines`) and `tests/tree-list.test.ts` (wide rows, a row mark, an empty badge).

### Changed
- README and AGENTS.md describe the new catalogue pieces and the layout.ts to tree-list.ts import.
- The Dashboard's copies of `layout.ts` and `tree-list.ts` are held byte-identical by its pytest.
- Instruction file: this release edits this plugin's AGENTS.md (contributor instructions); the repo CLAUDE.md is unchanged.

## [1.3.3] - 2026-11-25

Phase 11 T-11-16 (5), the `stripMarkdown` item.

### Fixed
- `stripMarkdown` in the TreeList catalogue piece removed every `__` and every backtick, so a task about `__init__` showed as "init". Text inside backticks is code and now stays as written (only its backticks go); bold marks outside it (`**` and `__`) are still removed. Test first (red before). The Dashboard's copy of `tree-list.ts` is byte-identical again (marketplace-dashboard 0.25.3).

## [1.3.2] - 2026-11-23

### Changed
- `tests/test_guest_copies.py` checks a fifth guest, `work` (its Projects panel, The Dashboard's build plan, T-13-01), beside `executive-assistant`: its `hooks/guest.ts` must stay the catalogue file, its `hooks/kit.ts` the shared type, and it must not depend on mod-kit. Test-only; no runtime change.
- Instruction file: no impact.

## [1.3.1] - 2026-11-23

### Changed
- `tests/test_guest_copies.py` checks a fourth guest, `executive-assistant` (its Day panel, The Dashboard's build plan, T-13-05): its `hooks/guest.ts` must stay the catalogue file, its `hooks/kit.ts` the shared type, and it must not depend on mod-kit. Test-only; no runtime change.
- Instruction file: no impact.

## [1.3.0] - 2026-11-19

### Added
- `hooks/guest.ts`, a catalogue piece (The Dashboard's build plan, T-B154-06, MOD-501): the helpers Last eval, Git status and Search each wrote the same way: `unshape`, `cleanText`, `lockHeld` and `kitProblem`, plus `FUTURE_SLACK_MS`. A guest copies the file unchanged as its own `hooks/guest.ts`. It does not import mod-kit or list it as a dependency (a plugin whose dependency is missing stays disabled, and a guest is used far beyond the Dashboard), so each guest still loads and works with no mod-kit installed.
- `tests/guest.test.ts` (the helpers, once) and `tests/test_guest_copies.py`: each guest's `hooks/guest.ts` is byte-for-byte the catalogue file; the guests' `hooks/kit.ts` types are identical and every method is a `ModKit` method (TECH-106); no guest lists mod-kit as a dependency or imports across plugins (the guests' own no-kit wiring tests prove the load).
- `cleanText` removes whole ANSI sequences (CSI, OSC with its terminator, two-character escapes; an unterminated OSC loses only its introducer), invisible characters first (zero-width, bidi, word joiners, tag characters, soft hyphen, Hangul and combining fillers) so none hides a payload, and never splits a surrogate pair.
- `kitProblem` builds the too-old message from the engine's `$.plugin.name` (the guests used to hard-code their own name): in a copy kept under a prefixed name the message therefore carries that name.
- The guard tests fail, not skip, when a guest is missing from the tree, and scan every guest hooks file recursively.
- Instruction file: no impact.

## [1.2.1] - 2026-11-19

### Changed
- Patch release with no change to the plugin's behaviour: its docs, tests and fixtures carry no organisation, repo or marketplace name that a reader does not have.
- Instruction file: no impact.

## [1.2.0] - 2026-11-19

### Added
- Panel contract 3 (T-B154-03): `$.modKit.planLoaded({ slug? })`, the host's signal that its plan state has been read. After `--resume` guests said "No plan" until the first turn ended; now a guest hooks `on('modKit.planLoaded')` and refreshes. The kit stores nothing, checks the shape (`checkPlanLoaded`: a slug must be a plain folder name, so `..` and `.hidden` are refused) and passes the call on, so every guest's hook runs. A panel written for contract 1 or 2 still runs. The contract is written up in pane-design.md section 10, which says which guests use which way: a guest that must work without mod-kit hooks the engine's `state.set` for `marketplace-dashboard.plan` (hooking a kit event would stop its module loading without the kit); `planLoaded` is for plugins that already require mod-kit.

## [1.1.1] - 2026-11-19

### Changed
- `skills/mod-builder/references/pane-design.md` section 4: bold is no longer "headings only": it is also the label of a `Label  value` row; italic for hints and empty or waiting lines; the active tab inverse; how a styled line is built and measured (one outer `Text`, nested `Text` per run, wrap on the joined text); the `Markdown` element only for long prose. From marketplace-dashboard 0.22.0 (T-12-17).

## [1.1.0] - 2026-11-19

Legible muted text, and the pane design pattern brought in line with the Dashboard's UX quick wins (plan `marketplace-dashboard` T-12-16, items e and f).

### Changed

- `PALETTES.dracula.muted` is `#9aa5ce`, 5.86:1 on Dracula's `#282a36` background (was `#6272a4`, 3.03:1, below the 4.5:1 minimum). `hooks/theme.ts` is copied byte for byte into marketplace-dashboard 0.20.0. A test holds muted text to 4.5:1 and keeps it quieter than body text.
- `skills/mod-builder/references/pane-design.md`: Pin, Copy and Close are `dimColor` secondary controls; colour by role (cyan for headings and links only, yellow only for what needs action, muted for every empty or waiting line at 4.5:1 or better); no validator rule codes in a pane; a button-only line is not a blank line; a repeated status is drawn once and waiting-only panels fold into one line; copies of one plugin are one panel with a count; numbers in words. Two lines added to the review checklist.
- Instruction file: no impact

## [1.0.1] - 2026-11-19

Three new rules and two corrected entries that sessions found land in `skills/mod-builder/references/gotchas.md`, the list `mod-builder` and the mods evaluator read (marketplace-dashboard KTLO T-B151-03 and T-B155-02). No behaviour change.

### Added

- `$.fs.stat` and `$.fs.list` report a folder as `kind: 'dir'`, never `'directory'`: a stub that says `'directory'` passes `claude plugin test` and fails live.
- A `claude plugin test` stub may answer `$.clock.now()` only while an awaited hook is running ("no implementation for clock.now" otherwise). The rule is the hook boundary, not a count.
- `$.env.get` and the other listed calls take a literal name at the call site; a helper taking `name` fails the module load ("got the variable name").
- `tests/test_gotchas.py` (pytest): every entry carries a Claude Code version tag, no em dashes, and the rules above are listed.

### Changed

- The `$.process.run` entry says the elapsed-time check holds only inside the hook; in work a hook started but did not await, use `Date.now()`.
- The `$.clock.now()` failure entry says it was seen in `claude plugin test` only and not yet live.
- Instruction file: no impact

## [1.0.0] - 2026-11-19

Mod check opens from a button, not a skill or a command (the owner, 2026-11-19: "I don't want commands. Commands are end of life."; plan `marketplace-dashboard` T-12-13).

### Removed

- The `mod-doctor` skill, and the `tool.call` and `prompt.submit` hooks that reacted to it. It cost skill-list budget in every session. Its troubleshooting walk-through is now the README's "Reading the Mod check pane".
- The "Skill reach" line in the pane (spike T-01-04 is done) and the `reach` state value.

### Added

- `$.modKit.openCheck()` on the registry noun: opens the Mod check pane and runs the checks. The Dashboard's Open button calls it.

### Changed

- A failed check row says to see the README, not to run a command.
- `mod-builder` Step 2 asks the person to press Open on the Dashboard's Mod check row.

## [0.8.0] - 2026-11-18

Mod check no longer comes up by default (the owner, 2026-11-18; plan `marketplace-dashboard` T-12-11).

### Changed

- `session.start` no longer opens the Mod check pane or runs its checks. `/mod-kit:mod-doctor`, typed or as a Skill call, still opens it and runs them, so `mod-builder` Step 2 is unchanged.

### Added

- `userConfig` boolean `openOnStart` ("Open Mod check at session start"), default off, to bring back the old behaviour.
- Tests: off by default (no open, no checks), mod-doctor still opens it, and on brings back the session-start open. Existing session-start tests turn the option on.

### Fixed

- The mod-doctor skill no longer says the pane opens on its own at 144 columns; that applies only with `openOnStart` on. Review: a test now covers a typed `/mod-doctor` with the setting off.

## [0.7.3] - 2026-11-15

Preparation for keeping a copy of this plugin in step. Comment only, no behaviour change.

### Fixed
- `hooks/copy.ts`: the header comment named `marketplace-dashboard` as the plugin that carries a copy. The dashboard test holds the two copies byte-identical, and a copy kept under a prefixed name renamed the name in the dashboard's file but not in this one, so the two differed there. The comment now says "the Dashboard plugin".
- Instruction file: no impact.

## [0.7.2] - 2026-11-13

### Fixed
- A copy's install command now names the marketplace that copy lives in; before, it said the source marketplace's id. Nothing changes here.
- Instruction file: no impact

## [0.7.1] - 2026-11-13

### Changed
- A copy kept under a prefixed name renames only mod-kit's own name in `hooks`, `tests` and `types`, since the kit lists other installed plugins as data.
- `tests/installed.test.ts` sorts both sides of the installed-names check, so it holds when the kit's own record carries a prefixed name.
- Instruction file: no impact.

## [0.7.0] - 2026-11-12

### Added
- The pane design pattern, `skills/mod-builder/references/pane-design.md`: how a mod looks (three columns, width and wrapping, controls, marks and colour, headings, lists, selection, empty and failed states, words) with a review checklist. Written from the Dashboard's layout pass after the owner asked "what's the consistency here?" (The Dashboard's build plan, T-11-16).
- Layout (`hooks/layout.ts`, to copy): `INDENT`, `wrapHang` (no blank line even in a pane narrower than the indent) and `buttonWidth`, the pattern's code; `tests/layout.test.ts`. marketplace-dashboard carries a byte-identical copy.
- TreeList (`hooks/tree-list.ts`) and OpenIn (`hooks/open-in.ts`), to copy, from the Dashboard's plan tree (T-08-KIT): row lines within the width, arrow moves and a window around the selection; worktrees, Open in targets and the `open` call. `tests/tree-list.test.ts` and `tests/open-in.test.ts`; the Dashboard's copies are held byte-identical.

### Changed
- `mod-builder` copies `layout.ts` with the other catalogue modules, lays the pane out by the pattern (Step 4), and adds a 62-column width test and the checklist to Step 5.
- The Mod check pane follows the pattern: `✓`/`✗` rows at column 2 instead of `pass`/`fail` words at column 0, a line under a failed row saying to ask `/mod-kit:mod-doctor` how to fix it, the info lines under a Details heading, and every line wrapped to the pane. A test checks that at 60 columns no line runs past the pane and every line starts at column 0, 2 or 4. `mod-doctor` and `mod-builder` name the rows by their marks.
- Instruction file: AGENTS.md names `layout.ts`, `tree-list.ts`, `open-in.ts` and the pattern.

## [0.6.0] - 2026-11-08

### Added
- `$.modKit.touch({ plugin, root })`, the opt-in "just used" signal: a mod reports its plugin was used (for hooks and anything Claude Code does not report) and the Dashboard moves its panel up. The kit checks the shape (`checkTouch`); the host checks the plugin and folder (The Dashboard's build plan, T-05b-02).

### Changed
- Panel contract 2 (`PANEL_CONTRACT`), for `touch`. A panel written for contract 1 still runs.
- Instruction file: `AGENTS.md` describes `touch` and contract 2.

## [0.5.0] - 2026-11-08

### Added
- CopyButton and StatusBadge (`hooks/copy.ts`, to copy, with `theme.ts`): `copyAndTell` puts a command on the clipboard of the surface pressed on and toasts the result; `copyMessage` and `statusBadge` are pure and tested (T-05-KIT). marketplace-dashboard's plan panel uses a copy.

### Changed
- PaneShell's `openPane` takes `focus`, so a pane asked for by name comes in front of another tab (seen live: without it the Mod check tab stayed in front).
- PaneShell's status line and toast go through the new `statusText`, which drops control, C1 and bidi characters and clips to 200 (eval SEC-501). The README and gotchas say to pass `focus` only from a typed command and never while the pane holds a question, with the tmux probe recorded (eval ADV-001). Tests: `tests/pane-shell.test.ts`.
- `version()` and the Mod check info line read `plugin.json` through one pure `kitVersion`, which only returns semver of at most 40 characters (T-05-00).
- Gotchas: a forked `/btw` worker's tool calls reach the parent's `tool.call` with `agentId`, seen live.
- Instruction file: AGENTS.md updated (the new modules, `plan-pane`, focus and the no-letter-hotkey rule).

## [0.4.0] - 2026-11-07

### Added

- `$.modKit.version()`: the kit's own version from its `plugin.json`, so the marketplace Dashboard can show which kit loaded. A `--plugin-dir` kit is in no install record, so the host could not read it any other way (The Dashboard's build plan, T-04-07).
- Gotchas (`skills/mod-builder/references/gotchas.md`): a second `tool.call` hook with no matcher is refused, so fold them into one; `$.fs` has no delete, so remove files the mod wrote with `$.process.run(['rm', '-f', '--', ...])`; a `--fork-session` fork gives a mod no parent id anywhere, while `$.store` survives `--resume` and is shared by every session of the plugin; in tmux, send a long prompt and its Enter as two `send-keys` calls; a module that uses another plugin's noun loads in `claude plugin test` when the test provides the noun through its own `engine.create` hook. All seen on Claude Code 2.1.319.

## [0.3.0] - 2026-11-07

### Added

- The panel registry, `$.modKit` (The Dashboard's build plan, Phase 3): `contractVersion()`, `setPanel({ id, view, plugin, root })`, `registerPane({ id, paneId, plugin, root })`, `listPanels()` and `installedPlugins()`. Kept in `$.state`, so it survives a hot reload of the kit; entries are keyed by plugin and id, so a guest's reload replaces its own entry and another plugin reusing an id never overwrites it; a claim from another folder is kept separately. Each call's shape is checked (one object, a valid id, text plugin and root) and a bad call is refused with a reason instead of being stored. Guests send their own `plugin` and `root`, because `installed_plugins.json` misses a `--plugin-dir` copy and another plugin's `plugin.register` never reaches the kit's hooks.
- `hooks/installed.ts`: installed plugins with their paths, from `installed_plugins.json` (user scope wins) plus `$.command.list()`, as a pure core with a thin `$` wrapper.
- `hooks/theme.ts` and `hooks/pane-shell.ts`, catalogue modules to copy into a mod: pane colours by role, and opening a pane with the status-line and toast fallback.
- The `theme` option (Pane colours): `claude-code` (default) follows your Claude Code `/theme`; `dracula` pins the Dracula colours. The Mod check pane is painted through it.
- `gotchas.md`: pane colours (named colours are fixed 256-colour values, `ansi:` colours are refused), pane tabs and buttons, noun behaviour (hooks on `<noun>.<method>` get `$`, one object per call, no reading a noun as a value, guests send their root), the test harness `$`, dependency types in tsconfig, and Skill calls under `--permission-mode acceptEdits` in `claude -p`.

### Changed

- `mod-builder` (T-03-KIT-a, from the Phase 2 eval by Dr. Nakamura [Eval AI Systems]): the delegation-context guard is at the top and also covers a headless `claude -p` run, which skips `mod-doctor` and defers Steps 2, 3 and 6; a running total lives in `$.state` and is refilled in `session.start` after a hot reload (MOD-3); Step 4 explains how to use the panel registry, `panel.json` and the two catalogue modules; paths use `${CLAUDE_PLUGIN_ROOT}`. Checked headless: a run reached Step 5 with Steps 2, 3 and 6 deferred and `mod-doctor` not called.
- `mod-doctor`: with no person present it prints `Mod check: waiting for a person to read the pane.` and writes no payload; the calling skill records the deferral.
- `AGENTS.md`: the kit's role, the registry, installed plugins and the two catalogue modules.

## [0.2.2] - 2026-11-07

### Fixed

- `mod-builder`, from a cold build of a throwaway tool-call counter (the Dashboard build, T-02-SEE) and the mods evaluator score of it (88.2 Good, eight faults traced to the skill):
  - Prototype in the dev-mods folder `plugin-authoring` names, with hot reload; a mod moves to `plugins/<name>/` and the 5-file rule only when it ships.
  - Step 3: start from the built-in `examples/pane.tsx` and swap its open for the `isPlaced` helper; open before anything that can throw; keep the not-placed status line current while live data changes; `showChecks` is the shape for slow work only.
  - Step 4: a fork has a new session id; overlapping hooks mean a running total lives in a module variable; say on screen what period a pane covers.
  - Step 5: one test per lifecycle case the mod claims to survive, and the not-placed fallback after data changes.
- `gotchas.md`: six entries - a `$.store` key from the session id misses in a fork; version `$.store` data; `/btw`: a plain side question has no tools and raises no `tool.call`, only a forked one (press `f`) does, and whether that fork shares module variables is untested (T-02-SEE-M); size panes from `e.props.scroll.bodyRows` and `e.props.bodyColumns`; leave `"types"` out of `plugin.json` for a `$.state` contract too; test inputs are typed per tool, and the typed list leaves out `Grep` and `Glob`, which subagents still call; a mod sees only events after it loads.
- The Mod check pane takes its width from `e.props.bodyColumns` only; the `e.viewport` fallback measured the whole surface and never ran.
- Instruction file: no impact.

## [0.2.1] - 2026-11-07

### Fixed

- The Mod check pane now draws first: it opens with `checking git, gh and file access...` before git and gh run (up to 5 seconds), then fills in. When it cannot be placed, the status line says checking first and the one toast comes with the result. Found by the new mods evaluator, Calder [Eval Mods] MOD-1 (The Dashboard's build plan, T-02-03a).
- The first frame already names the version: the plugin's own manifest is read before the pane opens, so a fresh session no longer shows "(version unknown)" while git and gh run.
- The "checking" line is driven by a count of runs under way, cleared in a `finally`, so it never sticks after a failed open; overlapping runs (a typed `/mod-doctor` and a Skill call) do not clear it early, and an older, slower run never overwrites a newer result. Overlapping runs are coordinated in module variables, because an overlapping hook keeps reading its own earlier `$.state` value. Rows from the last run show dimmed while a new run is under way. Tests hold gh mid-check to find the line on screen, in a fresh session and on a re-run, and prove the newer result wins.
- A typed `/mod-doctor` counts only when Claude Code parsed it as a command (`e.command.name`); the prompt text is no longer read (MOD-2).
- `gotchas.md`: typed commands arrive as `e.command.name`, and a command run as a fork raises no `prompt.submit` (from the engine's bundled types); overlapping hooks see stale `$.state` (from this fix's tests).
- `mod-builder` Step 3 now says to copy the shape of `showChecks` (open, checking line, work, write, clear in a `finally`), not its git and gh checks. `showChecks` replaces `runChecks` plus `openPane`.
- `mod-doctor`: when dispatched with no person present (now that `mod-builder` calls it), it says the check is deferred instead of guessing what the pane shows.
- Instruction file: AGENTS.md pane-open rule names `showChecks`.

## [0.2.0] - 2026-11-07

### Added

- `mod-builder` skill: starts every new mod the same way (load the built-in `plugin-authoring` skill, see the Mod check pane green, draw first, then logic, test on terminal and desktop, see it in a real session). Chains its six steps as tasks, and when called by an orchestrator does every step that needs no screen and defers the on-screen checks. The Dashboard's build plan, T-02-02.
- `skills/mod-builder/references/gotchas.md`: what real sessions showed about mods, from the T-01-04 and T-02-01 spikes, each entry tagged with the Claude Code version.
- `mod-doctor` now sends "build a mod" requests to `mod-builder`.
- Instruction file: AGENTS.md lists `mod-builder`, keeps only plugin-specific gotchas and points to `mod-builder`'s gotchas file for the rest.

## [0.1.1] - 2026-11-07

### Fixed

- The not-placed toast now says "Pane could not be placed", not "Pane not shown". In a terminal under 110 columns the engine keeps an already-open pane docked below the chat but still answers not placed, so the old wording was wrong while the pane was on screen (T-01-04 spike finding 6).
- Removed the `skills` entry from `plugin.json`: the default `skills/` folder already loads `mod-doctor`, and the extra path loaded nothing (spike finding 8).
- The pane's width line, the `mod-doctor` skill and the README now say the 144 and 110 column limits apply to the terminal, not the pane; a 67-column pane in a wide terminal is normal. A narrow terminal docks an open pane below the chat.
- Instruction file: no impact.

## [0.1.0] - 2026-11-06

### Added

- Plugin scaffold: manifest, hooks module (`hooks/register.tsx`, no hooks yet) and an empty `$.state` contract (`types/index.d.ts`). The Dashboard's build plan, T-01-01.
- Baseline test `tests/register.test.ts` (one test: a session starts with the plugin loaded). `claude plugin test` and `tsc` both pass. T-01-02.
- Mod check pane (`mod-check`): on session start, checks `git`, `gh auth status` and reading its own `plugin.json`, shows each as pass or fail under a "loaded" line with the version, plus the pane width and a reload counter. When the pane cannot be placed, the summary and the engine's reason go to the status line and a toast. T-01-03.
- `mod-doctor` skill: opens the Mod check pane on request and explains what to check when no pane appears. The mod notices the skill both when the model calls it (`tool.call`) and when it is typed (`prompt.submit`), shows which path reached it, and counts tool calls made by subagents. T-01-04 spike support.
- Every pane open (session start, the skill called, the command typed) falls back to the status line and a toast with the engine's reason when the pane is not placed. The reach line now says "Skill tool call", naming the path rather than who started it.
- The checks run again whenever `mod-doctor` is asked for, typed or called, so a row the person has just fixed shows as fixed.
- `AGENTS.md` contributor instructions (layout, check commands, gotchas) and a `CLAUDE.md` that imports it.
- Ship review fixes: a gh check that times out now reads `timed out`, not `not installed`; the checks run side by side; a placed pane clears any old status-line summary; `tsconfig.check.json` type-checks without the MCP tool types.
- `plugin.json` no longer carries a `types` key, which the claude.ai plugin sync refuses; the contract at `types/index.d.ts` is found by convention.
