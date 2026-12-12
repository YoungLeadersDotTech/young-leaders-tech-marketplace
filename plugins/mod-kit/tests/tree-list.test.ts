import { expect, test } from 'claude-code/testing'

import { cellWidth } from '../hooks/layout'
import { clipMiddle, selectedMove, stripMarkdown, treeLabel, windowRows } from '../hooks/tree-list'

// The tree-list catalogue module (from the Dashboard's plan tree, T-08-KIT):
// one line per row within the pane, a window around the selection.

const row = { selected: false, depth: 0, expandable: true, expanded: false, label: 'plan-name--2026-11-06', badge: { text: 'open', level: 'info' as const } }

test('a row fits the width, keeps its badge and cuts a top-level label in the middle', () => {
  const line = treeLabel(row, 24)
  expect(line.length).toBeLessThanOrEqual(24)
  expect(line.endsWith(' (open)')).toBe(true)
  expect(line).toContain('…')
  expect(treeLabel({ ...row, selected: true, expanded: true }, 80)).toBe('› ▾ plan-name--2026-11-06 (open)')
  expect(treeLabel({ ...row, expandable: false, depth: 1 }, 80)).toBe('    · plan-name--2026-11-06 (open)')
})

test('clipMiddle keeps the end of a name, and markdown marks are dropped', () => {
  expect(clipMiddle('abcdefghij--2026-11-06', 16)).toBe('abcdefg…26-11-06')
  expect(clipMiddle('a-long-plan-name--2026-11-06', 26)).toBe('a-long-plan-n…--2026-11-06')
  expect(clipMiddle('short', 16)).toBe('short')
  expect(stripMarkdown('**See it**  `now`')).toBe('See it now')
})

test('the arrows move one row and stop at the ends; an unknown selection goes to the first', () => {
  const rows = [{ key: 'a' }, { key: 'b' }, { key: 'c' }]
  expect(selectedMove(rows, 'a', 1)).toBe('b')
  expect(selectedMove(rows, 'c', 1)).toBe('c')
  expect(selectedMove(rows, 'a', -1)).toBe('a')
  expect(selectedMove(rows, 'gone', 1)).toBe('a')
})

test('a long list shows a window around the selection and counts what it left out', () => {
  const rows = Array.from({ length: 10 }, (_, i) => ({ key: `k${i}` }))
  const w = windowRows(rows, 'k5', 4)
  expect(w.rows.map(r => r.key)).toEqual(['k3', 'k4', 'k5', 'k6'])
  expect([w.before, w.after]).toEqual([3, 3])
  expect(windowRows(rows.slice(0, 3), 'k1', 4)).toEqual({ rows: rows.slice(0, 3), before: 0, after: 0 })
})

// T-11-16 (5), stripMarkdown over-stripping: a name inside backticks is code and stays as written.
test('stripMarkdown keeps code as written and strips bold marks outside it', () => {
  expect(stripMarkdown('fix `__init__` first')).toBe('fix __init__ first')
  expect(stripMarkdown('call `**kwargs**` and **bold** and __also bold__')).toBe('call **kwargs** and bold and also bold')
  expect(stripMarkdown('an `unclosed tick')).toBe('an unclosed tick')
  expect(stripMarkdown('snake_case and __dunder')).toBe('snake_case and dunder')
})

// T-11-16 (5), wide-character widths: a row of CJK or emoji counted one column a character, so it ran past the pane.
test('a tree row of wide characters never runs past the width, in columns', () => {
  const wide = { ...row, label: '日本語の計画名前を長くする'.repeat(3), badge: { text: 'open', level: 'info' as const } }
  for (const width of [30, 40, 62]) expect(cellWidth(treeLabel(wide, width))).toBeLessThanOrEqual(width)
  expect(treeLabel(wide, 40).endsWith(' (open)')).toBe(true)
  expect(treeLabel({ ...wide, depth: 2, expandable: false }, 40)).toContain('…')
  expect(cellWidth(clipMiddle('日本語の計画名前を長くする--2026-11-06', 20))).toBeLessThanOrEqual(20)
  expect(clipMiddle('日本語の計画名前を長くする--2026-11-06', 20).endsWith('2026-11-06')).toBe(true)
})

// T-11-16 (2), task rows: a leading mark instead of a trailing word, and an empty badge draws no tail.
test('a row can carry its own leading mark, and an empty badge draws no tail', () => {
  const task = { selected: false, depth: 2, expandable: false, expanded: false, label: 'T-01 Build it', badge: { text: '', level: 'ok' as const } }
  expect(treeLabel({ ...task, mark: '✓' }, 80)).toBe('      ✓ T-01 Build it')
  expect(treeLabel({ ...task, selected: true }, 80)).toBe('›     · T-01 Build it')
  // The label is cut to the room that is left, with no tail to keep.
  expect(treeLabel({ ...task, mark: '✓', label: 'T-01 a task title that is long' }, 30)).toBe('      ✓ T-01 a task title tha…')
  // The default marks are unchanged when no mark is given.
  expect(treeLabel(row, 80)).toBe('  ▸ plan-name--2026-11-06 (open)')
})
