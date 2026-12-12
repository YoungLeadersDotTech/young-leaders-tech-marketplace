import { expect, test } from 'claude-code/testing'

import { CAPPED_LISTS, capControl, treeWindowSize } from '../hooks/list-cap'

// T-11-16 (4): the plan tree's window is sized from the pane's rows, not a fixed 12. It leaves room under it for the
// Preview's first lines, never goes under 6 rows or over 30, and keeps 12 when the pane's height is unknown.
test('the tree window takes the rows left in the pane, less room for the Preview', () => {
  expect(treeWindowSize(undefined, 14)).toBe(12)
  expect(treeWindowSize(Number.NaN, 14)).toBe(12)
  expect(treeWindowSize(40, 18)).toBe(13)
  expect(treeWindowSize(60, 14)).toBe(30)
  expect(treeWindowSize(24, 18)).toBe(6)
  expect(treeWindowSize(40, 100)).toBe(6)
  expect(treeWindowSize(40.7, 18.2)).toBe(13)
})

test('a taller pane never gives a smaller window, and more rows above never give a bigger one', () => {
  let last = 0
  for (let rows = 10; rows <= 90; rows += 4) {
    const size = treeWindowSize(rows, 16)
    expect(size).toBeGreaterThanOrEqual(last)
    last = size
  }
  for (let above = 4; above < 50; above++) expect(treeWindowSize(50, above + 1)).toBeLessThanOrEqual(treeWindowSize(50, above))
})

// One rule for every capped list in the pane: a list with more items than its cap
// shows a control, in both states (capped and open), whatever row is expanded or picked.
test('a list at or under its cap has no control; one over it has one in both states', () => {
  expect(capControl('sessions', 12, 12, false)).toBeUndefined()
  expect(capControl('sessions', 3, 12, true)).toBeUndefined()
  expect(capControl('sessions', 16, 12, false)).toEqual({ key: 'sessions:all', label: 'Show all 16', hidden: 4 })
  expect(capControl('sessions', 16, 12, true)).toEqual({ key: 'sessions:all', label: 'Show fewer', hidden: 0 })
})

test('the control does not depend on which row is expanded: only the count and the cap decide it', () => {
  // The same total gives the same control however many rows an expanded item added to the list.
  for (const list of CAPPED_LISTS) {
    expect(capControl(list, 40, 12, false)?.key).toBeTruthy()
    expect(capControl(list, 40, 12, true)?.key).toBe(capControl(list, 40, 12, false)?.key)
  }
})

test('every list has its own control key, and none can be read as a tree row', () => {
  const keys = CAPPED_LISTS.map(l => capControl(l, 99, 12, false)?.key)
  expect(new Set(keys).size).toBe(CAPPED_LISTS.length)
  for (const k of keys) expect(k?.startsWith('tree:')).toBe(false)
})
