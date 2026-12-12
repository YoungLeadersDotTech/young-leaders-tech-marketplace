// What the pane shows (the owner, 2026-11-28). Two views, picked from the top: a feed of the things
// switched on, most recently updated first, or a single select where one thing is on screen at a
// time. Every panel is a square at the top.
// Plain logic only: the pane draws the squares and the register hook stores the choice.

import type { Nav } from '../types'

export type { Nav, NavMode } from '../types'

// The squares that come first when they are there, in this order; guest panels follow, Config is last.
export const FIXED = ['sessions'] as const
const LAST = 'config'
const DECISION = 'decision'

// The first run (T-12-30, decision 2): every square there is, so every installed panel, Session control first; Config is a
// square but not ticked. 'installed' is worked out against the squares of each draw, so a panel installed later is ticked
// too until the person picks their own.
export const DEFAULT_NAV: Nav = { mode: 'feed', single: 'sessions', feed: 'installed' }

// Every square, from the panel slots the host knows. The decision is not one: it shows by itself while a question waits.
export function chipKeys(slotKeys: readonly string[]): string[] {
  const rest = slotKeys.filter(k => k !== DECISION && k !== LAST && !(FIXED as readonly string[]).includes(k))
  return [...FIXED.filter(k => slotKeys.includes(k)), ...rest, ...(slotKeys.includes(LAST) ? [LAST] : [])]
}

// The ticked squares, for a feed that is 'all' or 'installed' as a list.
function ticked(feed: Nav['feed'], all: readonly string[]): readonly string[] {
  if (feed === 'all') return all
  if (feed === 'installed') return all.filter(k => k !== LAST)
  return feed
}

// The one thing single select shows: the chosen square, else the first one that exists.
function resolvedSingle(nav: Nav, all: readonly string[]): string {
  return all.includes(nav.single) ? nav.single : (all[0] ?? nav.single)
}

export function isOn(nav: Nav, key: string, all: readonly string[]): boolean {
  if (nav.mode === 'single') return key === resolvedSingle(nav, all)
  return nav.feed === 'all' || nav.feed === 'installed' ? ticked(nav.feed, all).includes(key) : nav.feed.includes(key)
}

export function toggleChip(nav: Nav, key: string, all: readonly string[]): Nav {
  if (nav.mode === 'single') return { ...nav, single: key }
  const on = ticked(nav.feed, all)
  return { ...nav, feed: on.includes(key) ? on.filter(k => k !== key) : [...on, key] }
}

// All: every square on, in the feed.
export function showAll(nav: Nav, _all: readonly string[]): Nav {
  return { ...nav, mode: 'feed', feed: 'all' }
}

// The top block's one all-or-none button: Turn all off when every square is on, Turn all on in every other state (none, some, one).
export const ALL_ON_LABEL = 'Turn all on'
export const ALL_OFF_LABEL = 'Turn all off'
// The rows are packed for the wider word whichever one is drawn, so pressing the button never moves a square to another row.
export const ALL_LAYOUT_LABEL = ALL_OFF_LABEL

export function allOn(nav: Nav, all: readonly string[]): boolean {
  return all.length > 0 && all.every(k => isOn(nav, k, all))
}

export const allLabel = (nav: Nav, all: readonly string[]): string => (allOn(nav, all) ? ALL_OFF_LABEL : ALL_ON_LABEL)

// None: the feed with no square ticked. The top block with the squares is still drawn, so one can be ticked back.
export function hideAll(nav: Nav, _all: readonly string[]): Nav {
  return { ...nav, mode: 'feed', feed: [] }
}

export function setMode(nav: Nav, mode: Nav['mode'], all: readonly string[]): Nav {
  if (mode === nav.mode) return nav
  if (mode === 'feed') return { ...nav, mode: 'feed' }
  // To single select: keep the first thing the feed showed, in square order.
  const first = all.find(k => isOn(nav, k, all))
  return { ...nav, mode: 'single', single: first ?? nav.single }
}

// What is drawn, in the order the host gave. A waiting decision always leads: a question is never hidden.
export function visibleKeys(nav: Nav, ordered: readonly string[], all: readonly string[]): string[] {
  if (nav.mode === 'feed' && nav.feed === 'all') return [...ordered]
  const lead = ordered.filter(k => k === DECISION)
  if (nav.mode === 'single') {
    const one = resolvedSingle(nav, all)
    return [...lead, ...ordered.filter(k => k === one && k !== DECISION)]
  }
  const on = ticked(nav.feed, all)
  return ordered.filter(k => k === DECISION || on.includes(k))
}

// A saved choice, read defensively: each field that is the wrong shape takes its default.
export function normaliseNav(raw: unknown): Nav {
  if (typeof raw !== 'object' || raw === null) return DEFAULT_NAV
  const r = raw as Record<string, unknown>
  const mode = r.mode === 'feed' || r.mode === 'single' ? r.mode : DEFAULT_NAV.mode
  const single = typeof r.single === 'string' && r.single !== '' ? r.single : DEFAULT_NAV.single
  const feed = r.feed === 'all' || r.feed === 'installed' ? r.feed : Array.isArray(r.feed) ? [...new Set(r.feed.filter((k): k is string => typeof k === 'string'))] : DEFAULT_NAV.feed
  return { mode, single, feed }
}

// The choice kept in /config (0.38.0), so a new session opens as the last one left it: the ticked squares of the feed are not lost
// by a visit to One at a time, nor by a restart. `view` is feed or one, `feed` is `installed` (the first run), `all` or the ticked
// keys comma separated, `one` is the square shown One at a time. Keys are plugin names or `<plugin>/<panel id>`, so a comma never
// appears inside one.
export type NavConfig = { view: 'feed' | 'one'; feed: string; one: string }

export function navToConfig(n: Nav): NavConfig {
  return { view: n.mode === 'single' ? 'one' : 'feed', feed: n.feed === 'all' || n.feed === 'installed' ? n.feed : n.feed.join(','), one: n.single }
}

// Read defensively like a saved choice: a wrong-shaped value takes its default. Undefined when no value was saved at all.
export function navFromConfig(values: { view?: unknown; feed?: unknown; one?: unknown }): Nav | undefined {
  if (values.view === undefined && values.feed === undefined && values.one === undefined) return undefined
  const key = (k: string) => /^(?:guest:)?[a-z0-9][a-z0-9-]{0,62}(?:\/[a-z0-9][a-z0-9-]{0,62})?$/.test(k)
  const text = typeof values.feed === 'string' ? values.feed.trim() : ''
  const list = text !== 'all' && text !== 'installed' && text !== ''
    ? [...new Set(text.split(',').map(k => k.trim()).filter(key))]
    : undefined
  return {
    mode: values.view === 'one' ? 'single' : 'feed',
    single: typeof values.one === 'string' && key(values.one) ? values.one : DEFAULT_NAV.single,
    feed: list ?? (text === 'all' ? 'all' : 'installed'),
  }
}
