// Pane colours by role, so every row is painted the same way and a palette
// swap is one place. Copy this
// file into a mod (plugins cannot import one another): marketplace-dashboard
// carries the same copy.
//
// 'claude-code' (the default) uses Claude Code's theme keys, so the pane
// follows each person's /theme; an "ANSI colours only" theme there paints it
// in the terminal's own palette. 'dracula' pins Dracula's hex values, matching
// the Ghostty setup terminal-setup-macos installs.
//
// A pane cannot ask for the terminal's palette itself: on 2.1.319 a named
// colour ('green') is drawn as a fixed 256-colour value, and an 'ansi:'
// colour is refused (the ui.render hook is skipped). Seen live, 2026-11-07.

export type Role = 'ok' | 'warn' | 'fail' | 'info' | 'heading' | 'command' | 'muted' | 'text'
export type ThemeName = 'claude-code' | 'dracula'
export type Palette = Record<Role, string>

export const PALETTES: Record<ThemeName, Palette> = {
  dracula: {
    ok: '#50fa7b',
    warn: '#f1fa8c',
    fail: '#ff5555',
    info: '#8be9fd',
    heading: '#bd93f9',
    command: '#ff79c6',
    // 5.86:1 on Dracula's #282a36 background; Dracula's own comment colour #6272a4 was 3.03:1 (T-12-16 e).
    muted: '#9aa5ce',
    text: '#f8f8f2',
  },
  'claude-code': {
    ok: 'success',
    warn: 'warning',
    fail: 'error',
    info: 'suggestion',
    heading: 'claude',
    command: 'permission',
    muted: 'subtle',
    text: 'text',
  },
}

export function palette(name: unknown): Palette {
  return PALETTES[name as ThemeName] ?? PALETTES['claude-code']
}

// One glyph per level. Plain Unicode, so a terminal without a Nerd Font
// still draws them.
export const MARKS: Record<'ok' | 'warn' | 'fail' | 'info', string> = { ok: '✓', warn: '!', fail: '✗', info: '·' }
