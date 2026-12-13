// Design fixes from the Noor Halden [Eval Design] review of the Dashboard pane (2026-12-04): the words a failure is
// drawn with, and how a run of toggles is laid out. Plain logic, no engine.

import { cellWidth } from './layout'

// A failure is drawn as a mark and fixed words that say what failed and what to do, never a tool's own output
// (pane-design.md section 8).
// 0.41.0 (design re-run): a failure or an empty state names the state and the one thing to do, in fixed words.
export const NEXT_STEPS_FAILED = 'The next steps could not be read: update the marketplace, then press Refresh'
// 0.44.0: the steps come from the marketplace's own file, so a marketplace without one is a plain state, not a failure.
export const NEXT_STEPS_NO_SOURCE = 'This Dashboard was not installed from a marketplace: tick one in the Config panel (Marketplaces to read and trust)'
// 0.55.11: Next steps reads only the marketplaces that are ticked in "Show panels from these marketplaces", and fails closed like the guest panels.
export const NEXT_STEPS_ALL_UNTICKED = 'Every marketplace this Dashboard reads is unticked: tick one under Show panels from these marketplaces in the Config panel'
export const NEXT_STEPS_UNREADABLE = "Next steps is held back: the Dashboard's settings file could not be read. Fix it and press Refresh"
export const nextStepsNone = (marketplace: string) => `${marketplace} has no next steps: nothing to suggest from it`
// Final polish D3, D4: the pane says what its words mean, in a muted line each, so nobody has to guess.
export const NEXT_STEPS_HINT = 'Copy a command, then paste it in the chat.'
export const VIEW_HELP = 'Feed shows every panel in one list. One at a time shows one panel.'
export const SESSIONS_TABLE_HELP = 'Id is the start of the session id. Where is the tab or tmux session it runs in.'
export const SESSIONS_EMPTY = 'No sessions recorded yet: each one appears here after its first turn'

// A row of toggles drawn without brackets (a toggle is a state, not an action): the terminal gives a plain Button no
// chrome, so each takes its label's width and one column between them. Cut into rows that fit `room` columns,
// in order; a label wider than the room still gets a row of its own, never dropped.
export function packButtons(labels: readonly string[], room: number, gap = 1): number[][] {
  const rows: number[][] = []
  let row: number[] = []
  let used = 0
  labels.forEach((label, i) => {
    const w = cellWidth(label)
    const next = row.length === 0 ? w : used + gap + w
    if (row.length > 0 && next > room) {
      rows.push(row)
      row = []
      used = 0
    }
    row.push(i)
    used = row.length === 1 ? w : used + gap + w
  })
  if (row.length > 0) rows.push(row)
  return rows
}

// The toggle rows (2026-12-09 design evaluation, fault 3): the view toggles (radio marks) in a row of their own, then the panel squares,
// then "Turn all on", an action drawn with brackets like Refresh, so it never reads as one more square. Each row fits `room` columns.
export type ToggleSlot = { kind: 'mode' | 'chip' | 'all'; index: number }
export function toggleRows(modes: readonly string[], chips: readonly string[], all: string, room: number): ToggleSlot[][] {
  const rows: ToggleSlot[][] = []
  // The view toggles fit the room too: a narrow pane wraps them rather than letting the terminal cut a label.
  for (const row of packButtons(modes, room)) rows.push(row.map(index => ({ kind: 'mode' as const, index })))
  // "Turn all on" is packed as the bracketed button it is drawn as, after the squares.
  const packed = packButtons([...chips, `[ ${all} ]`], room)
  for (const row of packed) rows.push(row.map(i => (i < chips.length ? { kind: 'chip' as const, index: i } : { kind: 'all' as const, index: 0 })))
  return rows
}

// T-12-32 (the owner's review decision 3): below 150 terminal columns the panel picks fold into one "Panels: N of M [ Choose ]" row,
// and Config comes first in the list Choose opens. The pane is told its own width, not the terminal's; the measured panes are
// 54, 67 and 90 columns for terminals of 120, 150 and 200, so 150 is a pane of 67 and a narrower pane folds.
export const PICKS_FOLD_BELOW = 67
export const picksLine = (on: number, total: number): string => `Panels: ${on} of ${total}`
// The view toggles alone, in rows that fit (the folded form of toggleRows, which also lays out the picks).
export const foldedToggleRows = (modes: readonly string[], room: number): number[][] => packButtons(modes, room)
// Config first, the others in the order they were given.
export const picksOrder = (keys: readonly string[]): string[] => [...keys.filter(k => k === 'config'), ...keys.filter(k => k !== 'config')]

// The selection mark against its row's own glyph (`›▸`, not `› ▸`): the shared tree label leads with the mark and then the
// row's indent, so the mark moves to the end of the indent. The line keeps its width and the glyph keeps its column whether or
// not the row is selected. (The shared catalogue module stays as mod-kit has it; this is the Dashboard's own drawing.)
export function hugSelection(label: string): string {
  return label.replace(/^(\u203a)( +)/, '$2$1')
}
