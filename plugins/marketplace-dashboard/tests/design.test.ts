import { expect, test } from 'claude-code/testing'

import { PICKS_FOLD_BELOW, foldedToggleRows, picksLine, picksOrder, NEXT_STEPS_FAILED, SESSIONS_EMPTY, hugSelection, packButtons, toggleRows } from '../hooks/design'
import { cellWidth } from '../hooks/layout'
import { treeLabel } from '../hooks/tree-list'

// Design fixes (Noor Halden [Eval Design], 2026-12-04, handed to mod-builder by the owner).

// "Calm the top block ... fold the 12 toggles into one row": no brackets, so more fit, in rows that fit the pane.
test('toggles are packed into the fewest rows that fit, none wider than the room', () => {
  const labels = ['(•) Feed', '( ) One at a time', 'All', '■ Sessions', '■ Plan', '■ Board', '■ Workers', '■ Mod check', '■ Next steps', '■ Config']
  const wide = packButtons(labels, 108)
  expect(wide).toEqual([[0, 1, 2, 3, 4, 5, 6, 7, 8, 9]])
  for (const room of [58, 60, 78]) {
    const rows = packButtons(labels, room)
    // every toggle is in exactly one row, in order
    expect(rows.flat()).toEqual(labels.map((_, i) => i))
    for (const row of rows) expect(row.reduce((n, i) => n + cellWidth(labels[i] as string), row.length - 1)).toBeLessThanOrEqual(room)
  }
  expect(packButtons(labels, 58).length).toBeLessThanOrEqual(2)
  expect(packButtons(['x'.repeat(40)], 10)).toEqual([[0]])
  expect(packButtons([], 10)).toEqual([])
})

// "use '›▸' not '› ·'": the selection mark sits against the row's own glyph.
test('the selected row puts its mark against its own glyph, at the same column as an unselected one', () => {
  const row = (over: Record<string, unknown>) => ({ selected: false, depth: 1, expandable: true, expanded: false, label: 'Phase 2: Kit', badge: { text: '', level: 'info' as const }, ...over })
  const off = hugSelection(treeLabel(row({}), 80))
  const on = hugSelection(treeLabel(row({ selected: true }), 80))
  expect(off).toBe('    ▸ Phase 2: Kit')
  expect(on).toBe('   ›▸ Phase 2: Kit')
  expect(on.indexOf('▸')).toBe(off.indexOf('▸'))
  expect(hugSelection(treeLabel(row({ selected: true, expandable: false }), 80))).toBe('   ›· Phase 2: Kit')
  expect(hugSelection(treeLabel(row({ selected: true, depth: 0, expanded: true }), 80))).toBe(' ›▾ Phase 2: Kit')
})

// T-12-32 (decision 3): below 150 columns (a pane of 66 or fewer; the measured panes are 54, 67 and 90) the picks fold into
// one "Panels: N of M [ Choose ]" row, and Config comes first in the list that Choose opens.
test('the picks fold below a 67 column pane, into one count and a Choose button', () => {
  expect(PICKS_FOLD_BELOW).toBe(67)
  expect(picksLine(3, 7)).toBe('Panels: 3 of 7')
  expect(picksLine(0, 4)).toBe('Panels: 0 of 4')
})

test('the folded toggle rows hold the view toggles only, none wider than the room', () => {
  const modes = ['(•) Feed', '( ) One at a time']
  expect(foldedToggleRows(modes, 60)).toEqual([[0, 1]])
  expect(foldedToggleRows(modes, 20)).toEqual([[0], [1]])
})

test('Config comes first in the picks, the others keep their order', () => {
  expect(picksOrder(['sessions', 'plan', 'mod-check', 'config'])).toEqual(['config', 'sessions', 'plan', 'mod-check'])
  expect(picksOrder(['sessions', 'mod-check'])).toEqual(['sessions', 'mod-check'])
  expect(picksOrder([])).toEqual([])
})

test('the next steps failure and the empty session list say a state and what to do, in fixed words', () => {
  for (const words of [NEXT_STEPS_FAILED, SESSIONS_EMPTY]) {
    expect(words).toMatch(/^[A-Z]/)
    expect(words).not.toMatch(/\.json|\.py|exited|undefined/)
    expect(words).toMatch(/press|appears|appear|Refresh|update/)
    expect(words.length).toBeLessThanOrEqual(100)
  }
  expect(NEXT_STEPS_FAILED).toBe('The next steps could not be read: update the marketplace, then press Refresh')
})

// Faults 3 and 5 of the 2026-12-09 design evaluation: the view toggles and the panel squares were one run, with "All" drawn like a square.
test('the view toggles are a row of their own, the squares follow, and Turn all on is an action at the end, none wider than the room', () => {
  const modes = ['(\u2022) Feed', '( ) One at a time']
  const chips = ['\u25a0 Session control', '\u25a0 Plan', '\u25a0 Board', '\u25a0 Workers', '\u25a0 Mod check', '\u25a0 Next steps', '\u25a0 Config']
  for (const room of [40, 52, 60, 88, 108]) {
    const rows = toggleRows(modes, chips, 'Turn all on', room)
    expect(rows[0]!.map(i => i.kind)).toEqual(['mode', 'mode'])
    expect(rows.slice(1).flat().filter(i => i.kind !== 'chip').map(i => i.kind)).toEqual(['all'])
    expect(rows.flat().filter(i => i.kind === 'chip').map(i => i.index)).toEqual(chips.map((_, i) => i))
    expect(rows.at(-1)!.at(-1)!.kind).toBe('all')
    const labelOf = (i: { kind: string; index: number }) => (i.kind === 'mode' ? modes[i.index]! : i.kind === 'chip' ? chips[i.index]! : '[ Turn all on ]')
    for (const row of rows) expect(row.reduce((n, i) => n + cellWidth(labelOf(i)), row.length - 1)).toBeLessThanOrEqual(Math.max(room, ...row.map(i => cellWidth(labelOf(i)))))
  }
  // A narrow pane wraps the two view toggles instead of overflowing.
  const narrow = toggleRows(modes, chips, 'Turn all on', 20)
  expect(narrow[0]!.map(i => i.kind)).toEqual(['mode'])
  expect(narrow[1]!.map(i => i.kind)).toEqual(['mode'])
  // No squares at all: the modes and the action still draw.
  expect(toggleRows(modes, [], 'Turn all on', 60).flat().map(i => i.kind)).toEqual(['mode', 'mode', 'all'])
})
