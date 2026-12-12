import { expect, test } from 'claude-code/testing'

import { DEFAULT_NAV, navFromConfig, navToConfig, setMode, toggleChip } from '../hooks/nav'

const ALL = ['sessions', 'sessions-b', 'extra-a', 'extra-b', 'config']

test('the choice round trips through /config', () => {
  for (const nav of [DEFAULT_NAV, { mode: 'single' as const, single: 'extra-a', feed: ['sessions', 'work/meetings'] }]) {
    expect(navFromConfig(navToConfig(nav))).toEqual(nav)
  }
})

test('a partly ticked feed survives a visit to One at a time, a restart and back', () => {
  const partly = toggleChip(DEFAULT_NAV, 'extra-b', ALL)
  const visit = setMode(partly, 'single', ALL)
  const reopened = navFromConfig(navToConfig(visit)) as typeof DEFAULT_NAV
  const back = setMode(reopened, 'feed', ALL)
  expect(back.feed).toEqual(partly.feed)
  expect(back.mode).toBe('feed')
})

test('nothing saved gives nothing, a bad value takes its default', () => {
  expect(navFromConfig({})).toBeUndefined()
  expect(navFromConfig({ view: 'sideways', feed: '../x,extra-a', one: 'Bad Key' })).toEqual({ mode: 'feed', single: DEFAULT_NAV.single, feed: ['extra-a'] })
})

// T-12-30: the first-run feed is kept as `installed` (every installed panel, Config left off), and an empty value is the
// same; `all` stays what the All button sets.
test('installed and empty read as the first-run feed, all stays all', () => {
  expect(navToConfig(DEFAULT_NAV).feed).toBe('installed')
  expect(navFromConfig({ view: 'feed', feed: 'installed', one: 'sessions' })?.feed).toBe('installed')
  expect(navFromConfig({ view: 'feed', feed: '', one: 'sessions' })?.feed).toBe('installed')
  expect(navFromConfig({ view: 'feed', feed: 'all', one: 'sessions' })?.feed).toBe('all')
})
