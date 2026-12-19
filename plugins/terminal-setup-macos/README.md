# terminal-setup-macos

Current version: `1.5.5`

Idempotent installer for a kitted macOS terminal: Ghostty, Oh My Zsh, Powerlevel10k,
Glow, MesloLGS Nerd Font, plus an optional markdown-preview kit (MacDown 3000, grip,
entr, OSC 8 clickable paths).

The companion to the
[**"Print this PDF, drop it in Claude Code, get a fully kitted terminal"** blog post](https://www.youngleaders.tech/p/terminal-setup-pdf-meta-guide).

The blog post is the explainer with screenshots. This plugin is the executable. Both
end at the same place; pick whichever entry point suits.

## Install

In Claude Code, add the marketplace once (SSH form - see [root README](../../README.md#quick-install) for HTTPS and other options):

```text
/plugin marketplace add git@github.com:YoungLeadersDotTech/young-leaders-tech-marketplace.git
```

Then install this plugin:

```text
/plugin install terminal-setup-macos@young-leaders-tech-marketplace
```

Activate in the current session:

```text
/reload-plugins
```

Then run the installer slash command:

```text
/terminal-setup-install
```

## What it does

1. **Preflights.** Checks what's already installed. Won't reinstall things you already have.
2. **Backs up `~/.zshrc`** before Oh My Zsh rewrites it. Restores your existing PATH
   exports, aliases, and tool inits (SDKMAN stays at the very end as required).
3. **Installs the core stack** sequentially (parallel `brew install` calls hit a
   portable-Ruby lock; this skill avoids that pitfall).
4. **Configures Ghostty** at `~/.config/ghostty/config` with the dracula theme,
   MesloLGS NF font, and `shell-integration = zsh` (NOT `true` - that triggers a
   Configuration Errors dialog).
5. **Asks you about optional extras** via a multi-select picker. Each option's
   description includes a deep-link to the relevant screenshot in the blog post.
6. **Wires the markdown-preview kit** if you opted in: installs **MacDown 3000**
   (a notarised fork of MacDown that auto-refreshes the preview when the file is
   changed externally - the original MacDown requires close+reopen), registers it
   as the default `.md` handler using bundle ID `app.macdown.macdown3000`, adds
   `preview`, `mdwatch`, `mdls`, and `o` aliases.
7. **Asks about optional Ghostty config tweaks** via a second multi-select picker
   (Issue fixes / Appearance / Behaviour / Performance) - see "Ghostty config tweaks"
   below.
8. **Runs sanity tests** on the new shell config before declaring victory.

The plugin adds no Claude Code hooks. Up to 1.5.3 it shipped a Bash hook that rewrote
bare filenames in tool output as links; 1.5.4 removed it (see "Clickable file paths"
below).

## Optional extras - what each one installs

| Extra | What you get |
|-------|-------------|
| MacDown 3000 + .md handler | Native split-view markdown editor that auto-refreshes on external file edits; registered as default `.md` opener |
| grip - live browser preview | `preview` alias -> GitHub-flavoured localhost:6419 preview that reloads on save |
| mdwatch - live terminal re-render | `mdwatch` alias -> `entr` + `glow -p` re-renders the terminal preview on every save |
| Clickable file paths | `mdls` and `o` shell aliases that print OSC 8 hyperlinks to files in Ghostty and other modern terminals |

## Ghostty config tweaks - opt-in

A second multi-select picker offers config additions to `~/.config/ghostty/config`, sourced from
Phase 1 research on [the plugin's builder plan](https://github.com/YoungLeadersDotTech/ai-os-personal/tree/main/builder-plans/ghostty-terminal-improvements--2026-08-28)
and a community config survey. None of these are applied by default. Full detail:
[`skills/terminal-setup-install/references/ghostty-config-tweaks.md`](skills/terminal-setup-install/references/ghostty-config-tweaks.md).

| Category | What you get |
|-------|-------------|
| Issue fixes | Pane divider visibility + resize keybinds (`split-divider-color`, `unfocused-split-opacity`, `resize_split`/`equalize_splits`/`goto_split` keybinds); tmux-resurrect session persistence (Ghostty has no native split-layout restore) - the installer explains what tmux's "prefix" key is and offers to remap it from the default `Ctrl-b` to `Ctrl-a` |
| Appearance | Cursor (block, blinking) and Window chrome (hidden title bar, window theme follows the system), offered as two options. Theme, background and font are already set by the core install, so they are not offered again |
| Behaviour | Shell integration & cwd, mouse & selection, window/session behaviour, custom keybinds (comment-only: a heading for your own lines) |
| Performance | `window-vsync`, `resize-overlay` |

After writing the config, the installer runs Ghostty's own check (`ghostty +validate-config`), which must come back clean, so a bad line never reaches your next launch.

**Known limitations investigated, not fixable at config level**: Claude Code statusline
truncation on narrow terminals (confirmed Claude Code issue, closed "not planned" upstream - not
a Ghostty config fix), and the full-screen/mouse-click regression from a nightly Ghostty build
(ruled out within a timebox, no confirmed root cause). See the SKILL.md "Known limitations"
section for details and the best-guess workaround for the latter.

## Clickable file paths

Ghostty 1.1 and later makes web links and full file paths in terminal output
Cmd-clickable on its own, with no setup. Bare filenames (a name with no folder) are
left as plain text.

The Clickable file paths extra adds two shell aliases:
- `mdls [dir]` - list `.md` files in a directory as clickable terminal links
- `o <file>` - print a clickable link and open the file

Running these (or `preview`/`mdwatch`) from a raw terminal is just typing the command. Running
them from inside a Claude Code session needs a leading `!` (e.g. `!mdls docs/`) - without it, the
text is sent to Claude as a chat message instead of running as a shell command. `p10k configure`
and any other interactive wizard should always be run in a raw terminal, never through `!`.

Both aliases use the OSC 8 formatter at
`~/.claude/global-utils/clickable-paths/format-clickable-path.js` and work in Ghostty,
iTerm2, WezTerm, and VS Code's integrated terminal. A link whose display text wraps across a
terminal line break stays grouped as one link via an `id=` parameter on the OSC 8 sequence.
They fall back to plain text in unsupported terminals or when `FORCE_HYPERLINK` is not set.

The aliases pass the file path to `node` as an argument, never inside the JavaScript text,
so a filename with a quote in it cannot run code. Installs before 1.5.5 wrote versions that
put the path inside the `node -e` string: a crafted filename could run JavaScript when you
ran `mdls` or `o` on it. Re-run `/terminal-setup-install` and pick the Clickable file paths
extra, or replace the two functions in `~/.zshrc` with the ones in the skill.

**Removed in 1.5.4:** the Bash hook that rewrote bare filenames in Claude Code tool output
as OSC 8 links. Bare-filename links stopped opening reliably, Ghostty already links full
paths itself, the escape codes it left in tool output confused reviewers reading that
output, and it could walk folders on every Bash command. Updating the plugin removes it.
If you installed a version before 1.4.1, that version copied `post-bash-filename-links.py`
into `~/.claude/hooks/` and added a PostToolUse entry for it to `~/.claude/settings.json`;
you can delete both.

## Known gotchas the skill handles for you

- This plugin uses **MacDown 3000** (cask `macdown-3000`), not the original
  MacDown. The original does not auto-refresh on external file edits - close and
  reopen the file is required - which breaks the "watch your agent edit live"
  use case. MacDown 3000 is a notarised fork (MIT, by Schuyler Erle) that refreshes
  live.
- The MacDown 3000 bundle ID is `app.macdown.macdown3000`. The skill uses this and
  rebuilds LaunchServices if a phantom `com.uranusjr.macdown` or `io.macdown.MacDown`
  registration is cached from an older install.
- The `macdown` and `macdown-3000` casks conflict. If `macdown` is already
  installed, the skill uninstalls it first.
- Ghostty `shell-integration = true` triggers a Configuration Errors dialog. The
  skill writes `shell-integration = zsh` instead.
- SDKMAN must remain at the very end of `~/.zshrc`. The skill enforces this when
  restoring previous customisations.
- The Powerlevel10k wizard cannot run unattended; the skill installs the theme +
  plugin and instructs you to run `p10k configure` interactively in Ghostty after.
- Parallel `brew install` calls cause portable-Ruby lock conflicts. Installs run sequentially.
- `ghostty` is explicitly listed as a supported terminal in the OSC 8 formatter
  (v1.2.0+). Set `FORCE_HYPERLINK=1` before launching Claude Code to force OSC 8
  on any terminal.

## Troubleshooting

If something goes wrong, your original `~/.zshrc` is at `~/.zshrc.pre-oh-my-zsh`.
Restore with `mv ~/.zshrc.pre-oh-my-zsh ~/.zshrc && rm -rf ~/.oh-my-zsh`.

If `mdls` or `o` print plain paths instead of links, check that
`~/.claude/global-utils/clickable-paths/format-clickable-path.js` exists (installed by
picking the Clickable file paths extra); re-run `/terminal-setup-install` to repair it.

## Source material

- Blog post (with screenshots): [youngleaders.tech/p/terminal-setup-pdf-meta-guide](https://www.youngleaders.tech/p/terminal-setup-pdf-meta-guide)
- Original install guide PDF, FAQ PDF: see the blog post for credits.
