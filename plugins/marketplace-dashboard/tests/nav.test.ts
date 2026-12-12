import { expect, test } from 'claude-code/testing'

import { ALL_LAYOUT_LABEL, ALL_OFF_LABEL, ALL_ON_LABEL, DEFAULT_NAV, allLabel, allOn, chipKeys, hideAll, isOn, normaliseNav, setMode, showAll, toggleChip, visibleKeys } from '../hooks/nav'

// the owner, 2026-11-28: two views. A feed of the chosen things, most recently updated first, and a single
// select where one thing is on screen at a time. Every panel is a square at the top; Sessions is its own
// thing and the Plan carries no sessions.
const ALL = ['sessions', 'alpha', 'beta', 'gamma', 'next-steps', 'config']

test('the squares are Session control first, then each guest panel, then Config; the decision is never a square', () => {
  expect(chipKeys(['decision', 'alpha', 'sessions', 'next-steps', 'config', 'beta', 'gamma'])).toEqual(['sessions', 'alpha', 'next-steps', 'beta', 'gamma', 'config'])
  expect(chipKeys(['sessions', 'alpha', 'review-board', 'mod-check', 'config'])).toEqual(['sessions', 'alpha', 'review-board', 'mod-check', 'config'])
})

// T-12-30 (the owner, 2026-12-07: "there shouldn't be more than sessions really for public non work yet"): a built-in panel
// whose plugin is missing is not in the pane's slots, so it has no square at all.
test('a fixed panel that is not among the slots (its plugin is missing) has no square', () => {
  expect(chipKeys(['sessions', 'mod-check', 'next-steps', 'config'])).toEqual(['sessions', 'mod-check', 'next-steps', 'config'])
})

const SP = { mode: 'feed' as const, single: 'sessions', feed: ['sessions', 'alpha'] }

// T-12-30 (decision 2): on first run tick only the panels whose plugin is installed, Session control first; Config is a
// square, not ticked. With only the Dashboard and mod-kit that is Session control, Mod check and Next steps.
test('it opens on a feed of every installed panel, Config left unticked', () => {
  expect(DEFAULT_NAV).toEqual({ mode: 'feed', single: 'sessions', feed: 'installed' })
  const PUBLIC = ['sessions', 'mod-check', 'next-steps', 'config']
  expect(PUBLIC.filter(k => isOn(DEFAULT_NAV, k, PUBLIC))).toEqual(['sessions', 'mod-check', 'next-steps'])
  expect(visibleKeys(DEFAULT_NAV, ['sessions', 'mod-check', 'next-steps', 'config'], PUBLIC)).toEqual(['sessions', 'mod-check', 'next-steps'])
  expect(isOn(SP, 'sessions', ALL)).toBe(true)
  expect(isOn(SP, 'gamma', ALL)).toBe(false)
})

test('from the first-run feed a square toggles against what was ticked, and Config can be ticked', () => {
  const PUBLIC = ['sessions', 'mod-check', 'next-steps', 'config']
  expect(toggleChip(DEFAULT_NAV, 'config', PUBLIC).feed).toEqual(['sessions', 'mod-check', 'next-steps', 'config'])
  expect(toggleChip(DEFAULT_NAV, 'mod-check', PUBLIC).feed).toEqual(['sessions', 'next-steps'])
  expect(setMode(DEFAULT_NAV, 'single', PUBLIC).single).toBe('sessions')
})

test('in the feed a square toggles and any number can be on', () => {
  let n = toggleChip(SP, 'gamma', ALL)
  expect(n.feed).toEqual(['sessions', 'alpha', 'gamma'])
  n = toggleChip(n, 'sessions', ALL)
  expect(n.feed).toEqual(['alpha', 'gamma'])
  expect(n.mode).toBe('feed')
})

test('All turns every square on, and one press of a square after that turns just it off', () => {
  const all = showAll({ mode: 'single', single: 'alpha', feed: ['alpha'] }, ALL)
  expect(all.mode).toBe('feed')
  expect(all.feed).toBe('all')
  expect(ALL.every(k => isOn(all, k, ALL))).toBe(true)
  const off = toggleChip(all, 'config', ALL)
  expect(off.feed).toEqual(['sessions', 'alpha', 'beta', 'gamma', 'next-steps'])
  expect(isOn(off, 'config', ALL)).toBe(false)
})

test('in single select a square picks the one thing shown, and pressing it again keeps it', () => {
  const one = { mode: 'single' as const, single: 'sessions', feed: ['sessions', 'alpha'] }
  const n = toggleChip(one, 'alpha', ALL)
  expect(n).toEqual({ mode: 'single', single: 'alpha', feed: ['sessions', 'alpha'] })
  expect(toggleChip(n, 'alpha', ALL).single).toBe('alpha')
  expect(isOn(n, 'alpha', ALL)).toBe(true)
  expect(isOn(n, 'sessions', ALL)).toBe(false)
})

test('switching to single select keeps the first thing the feed showed; switching back brings the feed back', () => {
  const single = setMode(SP, 'single', ALL)
  expect(single).toEqual({ mode: 'single', single: 'sessions', feed: ['sessions', 'alpha'] })
  expect(setMode({ mode: 'feed', single: 'sessions', feed: ['gamma', 'alpha'] }, 'single', ALL).single).toBe('alpha')
  expect(setMode({ mode: 'feed', single: 'sessions', feed: 'all' }, 'single', ALL).single).toBe('sessions')
  expect(setMode(single, 'feed', ALL)).toEqual(SP)
})

test('what is drawn: the feed keeps the order it is given, single select draws one, a waiting decision always leads', () => {
  const ordered = ['decision', 'alpha', 'sessions', 'gamma', 'next-steps', 'config']
  expect(visibleKeys(SP, ordered, ALL)).toEqual(['decision', 'alpha', 'sessions'])
  expect(visibleKeys({ mode: 'feed', single: 'sessions', feed: 'all' }, ordered, ALL)).toEqual(ordered)
  expect(visibleKeys({ mode: 'single', single: 'gamma', feed: [] }, ordered, ALL)).toEqual(['decision', 'gamma'])
  expect(visibleKeys({ mode: 'feed', single: 'sessions', feed: [] }, ordered, ALL)).toEqual(['decision'])
  // No decision waiting, nothing chosen: nothing drawn (the pane says to press a square).
  expect(visibleKeys({ mode: 'feed', single: 'sessions', feed: [] }, ['alpha', 'sessions'], ALL)).toEqual([])
})

test('a single square that no longer exists falls back to the first one', () => {
  const gone = { mode: 'single' as const, single: 'old-guest', feed: [] }
  expect(isOn(gone, 'sessions', ALL)).toBe(true)
  expect(visibleKeys(gone, ['sessions', 'alpha'], ALL)).toEqual(['sessions'])
})

test('a saved choice is read defensively: wrong shapes give the default, unknown keys are dropped', () => {
  expect(normaliseNav(undefined)).toEqual(DEFAULT_NAV)
  expect(normaliseNav('feed')).toEqual(DEFAULT_NAV)
  expect(normaliseNav({ mode: 'weird', single: 4, feed: 'x' })).toEqual(DEFAULT_NAV)
  expect(normaliseNav({ mode: 'single', single: 'alpha', feed: ['alpha', 3, 'sessions', 'sessions'] })).toEqual({ mode: 'single', single: 'alpha', feed: ['alpha', 'sessions'] })
  expect(normaliseNav({ mode: 'feed', single: 'sessions', feed: 'all' })).toEqual({ mode: 'feed', single: 'sessions', feed: 'all' })
  expect(normaliseNav({ mode: 'single', single: 'alpha', feed: 'x' })).toEqual({ mode: 'single', single: 'alpha', feed: 'installed' })
  expect(normaliseNav({ mode: 'feed', single: 'sessions', feed: 'installed' })).toEqual(DEFAULT_NAV)
})

// The top block's one all-or-none button: it reads Turn all off only when every square is on, and a press does what it says.
test('the all button reads Turn all off when every square is on, and Turn all on in every other state', () => {
  const none = { mode: 'feed' as const, single: 'sessions', feed: [] as string[] }
  const one = { mode: 'single' as const, single: 'alpha', feed: ['alpha'] }
  const some = { mode: 'feed' as const, single: 'sessions', feed: ['sessions', 'alpha'] }
  const everyOne = { mode: 'feed' as const, single: 'sessions', feed: [...ALL] }
  expect(allOn(showAll(some, ALL), ALL)).toBe(true)
  expect(allOn(everyOne, ALL)).toBe(true)
  expect(allOn(some, ALL)).toBe(false)
  expect(allOn(none, ALL)).toBe(false)
  expect(allOn(one, ALL)).toBe(false)
  expect(allOn(DEFAULT_NAV, ALL)).toBe(false)
  expect(allOn(showAll(some, []), [])).toBe(false)
  expect(allLabel(showAll(some, ALL), ALL)).toBe('Turn all off')
  for (const n of [some, none, one]) expect(allLabel(n, ALL)).toBe('Turn all on')
})

test('turning all off leaves the feed with no square ticked, and one square can be ticked back', () => {
  const off = hideAll(showAll(DEFAULT_NAV, ALL), ALL)
  expect(off).toEqual({ mode: 'feed', single: 'sessions', feed: [] })
  expect(ALL.some(k => isOn(off, k, ALL))).toBe(false)
  expect(allLabel(off, ALL)).toBe('Turn all on')
  const back = toggleChip(off, 'alpha', ALL)
  expect(back.feed).toEqual(['alpha'])
  expect(isOn(back, 'alpha', ALL)).toBe(true)
  expect(hideAll({ mode: 'single', single: 'alpha', feed: ['alpha'] }, ALL).mode).toBe('feed')
  expect(allLabel(showAll(off, ALL), ALL)).toBe('Turn all off')
})

test('the two labels are fixed words and the layout always reserves the wider one, so the rows never wrap differently', () => {
  expect([ALL_ON_LABEL, ALL_OFF_LABEL]).toEqual(['Turn all on', 'Turn all off'])
  expect(ALL_LAYOUT_LABEL).toBe(ALL_OFF_LABEL)
  expect(ALL_LAYOUT_LABEL.length).toBeGreaterThanOrEqual(ALL_ON_LABEL.length)
})
