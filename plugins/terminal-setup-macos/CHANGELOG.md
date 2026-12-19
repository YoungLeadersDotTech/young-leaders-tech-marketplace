# Changelog

All notable changes to `terminal-setup-macos` are documented here. Format follows [Keep a Changelog](https://keepachangelog.com/en/1.1.0/) and [Semantic Versioning](https://semver.org/spec/v2.0.0.html).

## [1.5.5] - 2026-12-19

### Fixed
- **`mdls` and `o` could run JavaScript from a filename.** Both shell functions built their `node -e` script by pasting the file path inside a quoted JavaScript string, so a filename containing `'` could close the string and run any code (for example one that ends the call and runs `child_process.execSync`). They now pass the formatter path and the file path to `node` as arguments and read them from `process.argv`, so no path is ever part of the script. Existing installs: replace the two functions in `~/.zshrc` with the ones in the skill, or re-run the installer and pick the Clickable file paths extra.

## [1.5.4] - 2026-12-19

### Removed
- **The Bash PostToolUse hook that turned bare filenames into links.** `hooks/hooks.json` and `scripts/post-bash-filename-links.py` are gone, so the plugin now adds no Claude Code hooks. The hook rewrote bare filenames in Bash tool output as OSC 8 links, but those links no longer opened reliably (only full links did), Ghostty 1.1 and later already makes web links and full file paths clickable on its own, the escape codes it left in tool output led to false review findings, and it could walk folders on every Bash command. Updating the plugin removes the hook; nothing else is needed. Installs from before 1.4.1 copied the script into `~/.claude/hooks/` and added a PostToolUse entry to `~/.claude/settings.json`; both can be deleted by hand.
- **`blog-update-clickable-paths.md`**, a draft blog edit for 1.2.0 that described only the removed hook.

### Changed
- **The "Clickable file paths" extra** now describes only what it installs: the `format-clickable-path.js` formatter and the `mdls` and `o` aliases. The step that said the hook needed no install, and the comparison of the hook with the aliases, are removed from the skill and the README.

## [1.5.3] - 2026-11-23

### Removed
- **`confirm-close-surface = false` is no longer written.** The Window/session behaviour bundle set it, so Ghostty closed any tab without asking, even one with Claude Code running in it. The bundle now writes only `quick-terminal-size`, and Ghostty's default applies: it asks before closing a tab with something running, and closes a tab at an empty prompt without asking.

## [1.5.2] - 2026-11-21

### Fixed
- **Placeholder values written into the Ghostty config.** The tweak bundles in `ghostty-config-tweaks.md` carried `split-divider-color = <hex-or-named-colour>`, `unfocused-split-fill = <hex>` and `theme = light:<light-theme>,dark:<dark-theme>` on active lines. Written as-is, Ghostty showed three errors in a "Configuration Errors" dialog on every launch. They now carry working values: `#6272a4` for the divider, `#141026` (the Step 6 background) for the unfocused fill. Verified with `ghostty +validate-config` on Ghostty 1.3.1.
- **Three Appearance bundles only repeated the base config, or quietly changed it.** In 1.5.1, Theme & colour overrides, Background effects and Font tuning re-wrote keys Step 6 already sets, and reset opacity to 0.85 and font size to 15. They are removed. Appearance now offers Cursor and Window chrome as two options (AskUserQuestion needs at least two), and no bundle repeats a key Step 6 writes. Window/session behaviour no longer promises a launch-into-tmux `command` it never wrote. Step 6b still asks the same four questions; the Appearance question now has two options that each change something, instead of four that mostly did not.
- **Performance bundle cut scrollback to a thousandth.** `scrollback-limit` is in bytes, so `10000` kept about 10 KB of history. The line is removed from the Performance bundle, so Ghostty's own 10 MB default applies. Performance now offers `window-vsync` and `resize-overlay`.
- **The config check found Ghostty only through a variable set in an earlier step.** Each Bash call starts a fresh shell, so the variable was empty by Step 10b, and on a fresh install it pointed at the wrong folder. Step 10b, Step 11 and the reference now use one self-contained line that finds Ghostty in `/Applications` or `~/Applications` and prints `ghostty MISSING` if it is in neither.
- **Custom keybinds bundle wrote nothing without saying so.** The question now marks it comment-only (no defaults ship, since a tmux-style prefix set in Ghostty never reaches tmux).
- **Existing installs (1.5.0 or 1.5.1 with any tweak bundle):** in `~/.config/ghostty/config`, below the Step 6 block:
  - replace `split-divider-color = <...>` with `#6272a4` and `unfocused-split-fill = <...>` with `#141026`;
  - delete the `theme = light:<...>` line;
  - delete the bundle copies of keys the Step 6 block already sets: `theme`, `background-opacity`, `background-blur`, `font-family`, `font-size` and `font-thicken` (keep the Step 6 lines at the top). This changes how the terminal looks: opacity goes back to 0.98 and the font to 16pt. If you liked the 1.5.1 look, change the values in the Step 6 lines instead (for example `background-opacity = 0.85`, `font-size = 15`) before deleting the copies;
  - delete the `scrollback-limit = 10000` line, so Ghostty's 10 MB default applies.
  Then run `G=/Applications/Ghostty.app/Contents/MacOS/ghostty; [ -x "$G" ] || G="$HOME/Applications/Ghostty.app/Contents/MacOS/ghostty"; [ -x "$G" ] || { echo "ghostty MISSING"; false; } && "$G" +validate-config`; it should print nothing.

### Added
- **Config check after writing.** Step 10b and the Step 11 sanity tests run `ghostty +validate-config`, which must print nothing, so a bad line is caught before the hand-off instead of on the user's next launch. The Step 11 line prints `ghostty MISSING` when the app is not in `/Applications` or `~/Applications`, and `ghostty config INVALID` when the check fails, like the other sanity checks.

## [1.5.1] - 2026-10-25

### Fixed
- **Invalid Ghostty key names in the split-navigation keybinds.** `ghostty-config-tweaks.md` wrote `super+ctrl+bracketright=goto_split:next` and `super+ctrl+bracketleft=goto_split:previous`, but Ghostty names those keys `right_bracket` and `left_bracket`. Every config built from the reference loaded with two `keybind: unknown error error.InvalidFormat` warnings and a "Configuration Errors" dialog on each launch, and the two split-navigation bindings never worked. Verified with `ghostty +validate-config` on Ghostty 1.3.1. Existing installs: change the two key names in `~/.config/ghostty/config`.

## [1.5.0] - 2026-09-16

### Added
- **tmux prefix explanation + remap offer.** Step 10's tmux-resurrect block now explains what
  tmux's "prefix" key is before using it (the two-key combo tmux commands are triggered by) and
  asks via `AskUserQuestion` whether to keep the default `Ctrl-b` or remap to `Ctrl-a`, writing
  the chosen remap into `~/.tmux.conf`. Reported after a user asked "what is prefix?" mid-install.
- **Dual-form command examples throughout the skill and README.** Every terminal command the
  install process tells the user to run now shows both a `Raw terminal:` form and a
  `Claude Code:` form (leading `!`), plus a note near the top of the skill explaining the
  distinction - `glow -p`/`mdwatch`, the `mdls`/`o` aliases, `grip`'s `preview` alias, and the
  Step 12 hand-off smoke tests. Interactive wizards (`p10k configure`, tmux itself) are flagged
  raw-terminal-only, since interactive prompts don't work through Claude Code's `!` passthrough.

### Fixed
- **`post-bash-filename-links.py` could link a filename to the wrong file.** A generic basename
  like `index.md` or `state.json` commonly exists under many unrelated directories in the same
  repo (one per `builder-plans/*` folder, for example). The resolver returned the first match
  `os.walk` happened to find, which silently linked to an arbitrary one of them - caught live
  while dogfooding this plugin's own hook, where `index.md` for one plan folder resolved to an
  unrelated plan folder's `index.md`. The resolver now collects every candidate across all search
  locations and only returns a match when exactly one distinct file exists; two or more matches is
  treated as ambiguous and yields no link (a wrong link is worse than no link, since it looks
  confidently correct). Walking stops as soon as ambiguity is confirmed, so this adds no
  measurable cost to the common single-match case.

## [1.4.1] - 2026-09-16

### Fixed
- **Step 1's preflight skip logic silently skipped Step 6b.** "If everything is already installed,
  skip to Step 8 (extras)" was wrong on two counts - Step 8 is `.zshrc` restore, not extras (Step 9
  is), and it swallowed Step 6b (the new Ghostty config tweaks menu) on every repeat install.
  Reported after the menu never appeared on a second machine with the core stack already present.
  Step 1 and the Task Tracking Protocol note now explicitly carve out Steps 6b and 9 as always-run
  `AskUserQuestion` prompts, independent of what else is skipped.
- **Clickable-paths hook was installed the wrong way.** The Bash PostToolUse hook (makes bare
  filenames in Bash output clickable) used to be copied to `~/.claude/hooks/` with a hand-patch of
  the user's global `~/.claude/settings.json` - if the plugin was later disabled, both the copied
  script and the settings.json entry stayed behind and kept running. Replaced with a plugin-native
  `hooks/hooks.json` manifest (`${CLAUDE_PLUGIN_ROOT}/scripts/post-bash-filename-links.py`), which
  Claude Code registers and deregisters automatically with the plugin's enabled state. Behaviour
  change: the hook is now always on while `terminal-setup-macos` is enabled, no longer gated behind
  the Step 9 "Clickable file paths" choice (that choice now only controls the manual `mdls`/`o`
  aliases).

## [1.4.0] - 2026-09-14

### Added
- **OSC 8 `id=` link grouping** in `format-clickable-path.js` and `post-bash-filename-links.py`. A
  clickable link's display text now keeps its logical grouping even when the terminal wraps it
  across a line break (previously investigated as a Ghostty-side gap; the fix belongs in these
  scripts, which weren't setting the `id=` parameter Ghostty groups on).
- **Step 6b - opt-in Ghostty config tweaks menu**. New `AskUserQuestion` (Issue fixes /
  Appearance / Behaviour / Performance) offering pane-divider visibility + resize keybinds,
  tmux-resurrect session persistence, and a curated set of community config tweaks (theme,
  background effects, font tuning, cursor/window chrome, mouse/selection behaviour,
  window/session behaviour, performance). Full reference: `references/ghostty-config-tweaks.md`.
- **tmux-resurrect extra** alongside grip/mdwatch/MacDown 3000 - installs tmux + tmux-resurrect +
  tmux-continuum when selected, since Ghostty has no native split-layout session restore.
- **Known limitations section** documenting two investigated-but-not-fixable issues: Claude Code
  statusline truncation on narrow terminals (confirmed Claude Code issue, not Ghostty), and the
  full-screen/mouse-click regression (ruled out within timebox, no confirmed root cause).
- **Task Tracking Protocol** section chaining all 14 install steps, with `TaskCreate`/
  `TaskUpdate`/`TaskGet`/`TaskList` added to `allowed-tools`.
- New `references/ghostty-config-tweaks.md` holding the full Step 6b/10b bundle detail, keeping
  the main SKILL.md body under the 500-line guideline.

## [1.3.1] - 2026-07-26

### Fixed
- `plugin.json` still declared a `commands` array pointing at `commands/terminal-setup-install.md`,
  which 1.3.0 removed - the manifest and the actual file layout diverged, causing "Path not found"
  on plugin load. Removed the stale `commands` entry; the plugin is skill-only via
  `skills/terminal-setup-install`.

## [1.3.0] - 2026-07-12

### Removed
- `commands/terminal-setup-install.md` - a redundant wrapper around `skills/terminal-setup-install/SKILL.md`, which already works via direct skill invocation. Flagged by the marketplace's `Q7-COMMAND-WRAPPER` check.

## [1.2.2] - 2026-06-19

### Changed
- Shortened the skill description to stay under the working 250-character cap.
- Added explicit OpenCode/Cowork AskUserQuestion fallback wording so the skill degrades cleanly
  outside Claude Code.

## [1.2.1] - 2026-06-19

### Changed
- Removed the remaining internal-guide reference from the public skill docs.
- Generalised one changelog example around clickable filename resolution so it no longer names a
  project-specific file.

## [1.2.0] - 2026-05-26

### Added
- **Automatic Claude Code hook for clickable filenames** (`scripts/post-bash-filename-links.py`). When the "Clickable file paths" extra is selected, the installer now also drops this PostToolUse hook into `~/.claude/hooks/` and patches `~/.claude/settings.json` to wire it up. The hook scans every Bash tool's stdout for bare filenames with known extensions, resolves them to absolute paths (cwd → work-registry → Projects → home, with a depth-5 fallback walk), and rewrites them as OSC 8 hyperlinks with the short filename as display text - so `project-notes.md` appears as a short clickable link rather than a full path.
- **`ghostty` added to `supportsClickablePaths()`** in `format-clickable-path.js`. Ghostty was previously only matched via the fallback `xterm-ghostty` → `includes('xterm')` check; it is now an explicit entry in the supported terminals list.
- **`FORCE_HYPERLINK=1` environment variable support** in `format-clickable-path.js`. Mirrors the official Claude Code `FORCE_HYPERLINK` override mechanism so the utility and Claude Code agree on whether OSC 8 is active.
- Bundled scripts now live under `scripts/` in the plugin:
  - `scripts/post-bash-filename-links.py` - the Claude Code PostToolUse hook
  - `scripts/global-utils/format-clickable-path.js` - updated OSC 8 formatter (installed to `~/.claude/global-utils/clickable-paths/` as before)

## [1.1.2] - 2026-05-13

### Fixed
- Preflight now explicitly checks for MacDown 3000 (`/Applications/MacDown 3000.app`)
  separately from the original MacDown. Previously the preflight had no MacDown check
  at all, causing the installer to miss the case where the original MacDown was present
  but MacDown 3000 was not.
- Added preflight report rules: original MacDown triggers a warning that it will be
  replaced; MacDown 3000 already installed skips cleanly; neither = not installed.
- Added explicit note that original MacDown (bundle ID com.uranusjr.macdown) is NOT
  equivalent to MacDown 3000 (bundle ID app.macdown.macdown3000).

## [1.1.1] - 2026-05-12

### Changed
- README.md install section rewritten to the canonical Claude Code plugin marketplace flow (`/plugin marketplace add` + `/plugin install terminal-setup-macos@young-leaders-tech-marketplace` + `/reload-plugins`). Removed the legacy `./install-plugin.sh terminal-setup-macos` builder-style invocation.

## [1.1.0] - 2026-05-11

### Added
- Initial plugin landed via PR with skill, slash command (`/terminal-setup-install`), README.

<!-- Older internal history pre-dates the CHANGELOG; this file starts at v1.1.0. -->
