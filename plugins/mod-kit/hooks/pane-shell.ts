import type { EngineInterface } from 'claude-code'

// PaneShell: every open goes
// through one helper. A placed pane clears the status line; one that cannot be
// placed carries a summary in the status line and a toast with the engine's
// reason, worded "could not be placed". Copy it into a mod; plugins cannot
// import one another.

export type Opened = { isPlaced: true } | { isPlaced: false; reason: string }

// Status line and toast text is drawn raw in the terminal, so control
// characters, C1 codes and bidi overrides are dropped and the text is clipped
// (eval SEC-501): a plan title or slug can carry an ESC byte.
export const STATUS_MAX = 200
export function statusText(text: string): string {
  // eslint-disable-next-line no-control-regex
  const clean = text.replace(/[\r\n\t]+/g, ' ').replace(/[\u0000-\u001f\u007f-\u009f\u200e\u200f\u202a-\u202e\u2066-\u2069]/g, '')
  const chars = [...clean]
  return chars.length > STATUS_MAX ? `${chars.slice(0, STATUS_MAX - 1).join('')}\u2026` : clean
}

// What to show around the pane, as plain data, so a test needs no engine.
export function fallback(opened: Opened, name: string, summary: string): { status: string | undefined; toast?: string } {
  if (opened.isPlaced) return { status: undefined }
  return { status: statusText(summary), toast: statusText(`${name} pane could not be placed: ${opened.reason}.`) }
}

export async function openPane($: EngineInterface, pane: { id: string; title: string; focus?: true }, summary: () => string | Promise<string>) {
  const opened = (await $.ui.open(pane)) as Opened
  const shown = fallback(opened, pane.title, opened.isPlaced ? '' : await summary())
  $.ui.status(shown.status)
  if (shown.toast) $.ui.toast(shown.toast)
  return opened
}
