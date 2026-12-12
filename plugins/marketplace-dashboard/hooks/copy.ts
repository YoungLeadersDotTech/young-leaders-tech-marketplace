import type { EngineInterface } from 'claude-code'

import { MARKS } from './theme'

// CopyButton and StatusBadge.
// Copy this file, with theme.ts, into a mod: plugins cannot import one another
// (each plugin that needs it carries its own copy). Draw the command as text and put a
// Copy button beside it whose onPress calls copyAndTell($, text, press.surface):
// the text stays on screen, so a surface with no clipboard can still be copied
// by hand.

type Level = keyof typeof MARKS
type CopyResult = { isCopied: true } | { isCopied: false; reason: string }
type Surface = Parameters<EngineInterface['ui']['copy']>[0]['surface']

// Control text and bidi overrides never reach the pane.
// eslint-disable-next-line no-control-regex
const clean = (t: string) => t.replace(/[\r\n\t]+/g, ' ').replace(/[\u0000-\u001f\u007f-\u009f‎‏‪-‮⁦-⁩]/g, '')

// What the person is told after a press.
export function copyMessage(text: string, result: CopyResult): string {
  return result.isCopied ? `Copied: ${clean(text)}` : `Could not copy (${result.reason}): ${clean(text)}`
}

// The press: the text on the clipboard of the surface pressed on, and a toast.
export async function copyAndTell($: EngineInterface, text: string, surface?: Surface): Promise<boolean> {
  const done = await $.ui.copy({ text, ...(surface ? { surface } : {}) })
  $.ui.toast(copyMessage(text, done))
  return done.isCopied
}

// One mark per level and the level as its palette role (theme.ts).
export function statusBadge(level: Level, text: string): { text: string; role: Level } {
  return { text: `${MARKS[level]} ${clean(text)}`, role: level }
}
