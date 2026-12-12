import { expect, test } from 'claude-code/testing'

import { effectiveOrder, excludeText, overrideText, pinTarget, setPin, pinsFooter, parseList, parseOrderFile, parseOverride, sharedSettings, togglePin } from '../hooks/order-settings'
import { orderPanels } from '../hooks/host-logic'

// T-05b-04a (decision D-13): where the order is saved.
// - Activity updates one shared order on disk (order.json in the dashboard
//   folder), so it outlives --resume and forks.
// - The shared pinned list and preferred order are userConfig settings in
//   /config ("sticky", "order"); a value locked by managed settings is reported
//   as locked so the Dashboard shows it but offers no change.
// - A project override (.claude/marketplace-dashboard.json) holds only sticky
//   and order set by hand there, laid on top of the shared settings.
// - A malformed file is ignored with a warning, never a crash.

test('a list setting is comma or space separated panel keys, each once', () => {
  expect(parseList('plan, search  board-plugin,plan')).toEqual(['plan', 'search', 'board-plugin'])
  expect(parseList('')).toEqual([])
  expect(parseList('Bad Key, ../x, ok')).toEqual(['ok'])
  expect(parseList(undefined)).toEqual([])
  expect(parseList(Array.from({ length: 40 }, (_, i) => `p${i}`).join(','))).toHaveLength(30)
})

// Review fix: a guest named plan, mod-check or next-steps is pinned as guest:<name>, and must survive a round trip.
test('a guest: key is kept, and only before a plugin name', () => {
  expect(parseList('plan,guest:plan,guest:mod-check')).toEqual(['plan', 'guest:plan', 'guest:mod-check'])
  expect(parseList('guest:,x:plan,guest:Bad')).toEqual([])
  expect(parseOverride('{"sticky": ["guest:plan"]}')).toEqual({ ok: true, sticky: ['guest:plan'] })
})

test('the shared settings come from /config rows, with their locks', () => {
  const rows = [
    { key: 'marketplace-dashboard.sticky', value: 'plan,search', isLocked: false },
    { key: 'marketplace-dashboard.order', value: 'board-plugin', isLocked: true },
    { key: 'theme', value: 'dark', isLocked: false },
  ]
  expect(sharedSettings(rows)).toEqual({ sticky: ['plan', 'search'], order: ['board-plugin'], locked: { sticky: false, order: true } })
})

test('with no /config rows Session control is pinned and nothing is locked', () => {
  expect(sharedSettings([])).toEqual({ sticky: ['sessions'], order: [], locked: { sticky: false, order: false } })
})

test('an empty sticky setting unpins everything', () => {
  expect(sharedSettings([{ key: 'marketplace-dashboard.sticky', value: '', isLocked: false }]).sticky).toEqual([])
})

test('a project override holds only sticky and order', () => {
  expect(parseOverride('{"sticky": ["search"], "order": ["plan"]}')).toEqual({ ok: true, sticky: ['search'], order: ['plan'] })
  expect(parseOverride('{"sticky": []}')).toEqual({ ok: true, sticky: [] })
  expect(parseOverride('{}')).toEqual({ ok: true })
})

test('a malformed override is refused with a reason, never thrown', () => {
  expect(parseOverride('{not json')).toEqual({ ok: false, reason: '.claude/marketplace-dashboard.json is not valid JSON, so it is ignored' })
  expect(parseOverride('[1]')).toEqual({ ok: false, reason: '.claude/marketplace-dashboard.json must be an object with sticky and order, so it is ignored' })
  expect(parseOverride('{"sticky": "search"}')).toEqual({ ok: false, reason: '.claude/marketplace-dashboard.json: sticky must be a list of panel names, so the file is ignored' })
  expect(parseOverride('{"used": ["x"]}')).toEqual({ ok: false, reason: '.claude/marketplace-dashboard.json may hold only sticky and order (found used), so it is ignored' })
})

test('the override is laid on top of the shared settings, key by key', () => {
  const shared = { sticky: ['plan'], order: ['board-plugin'], locked: { sticky: false, order: false } }
  expect(effectiveOrder(shared, { ok: true, sticky: ['search'] })).toEqual({ sticky: ['search'], order: ['board-plugin'], from: { sticky: 'project', order: 'shared' } })
  expect(effectiveOrder(shared, undefined)).toEqual({ sticky: ['plan'], order: ['board-plugin'], from: { sticky: 'shared', order: 'shared' } })
  expect(effectiveOrder(shared, { ok: false, reason: 'x' })).toEqual({ sticky: ['plan'], order: ['board-plugin'], from: { sticky: 'shared', order: 'shared' } })
})

test('the shared order file holds the used list; anything else reads as empty', () => {
  expect(parseOrderFile('{"version": 1, "used": ["search", "mod-kit"]}')).toEqual(['search', 'mod-kit'])
  expect(parseOrderFile('{"version": 1, "used": ["search", "Bad Key"]}')).toEqual(['search'])
  // A file that cannot be read as version 1 is unknown, never an empty order:
  // writing [] back would wipe every session's history (eval ADV-002).
  expect(parseOrderFile(JSON.stringify({ version: 1, used: Array.from({ length: 60 }, (_, i) => `p${i}`) }))).toHaveLength(50)
  expect(parseOrderFile('garbage')).toBeUndefined()
  expect(parseOrderFile('{"version": 1, "used": "search"}')).toBeUndefined()
  expect(parseOrderFile('{"version": 2, "used": ["search"]}')).toBeUndefined()
  expect(parseOrderFile('{"used": ["search"]}')).toBeUndefined()
})

test('a preferred order places panels never used, before the alphabetical rest', () => {
  const s = (key: string, title: string) => ({ key, title, plugins: [key], state: 'pass' as const })
  const slots = [s('a', 'Alpha'), s('b', 'Beta'), s('c', 'Gamma'), s('d', 'Delta')]
  expect(orderPanels(slots, [], ['b'], ['c', 'd'])).toEqual(['b', 'c', 'd', 'a'])
})

// T-05b-05a: the Dashboard's controls change the pinned list.
test('pin adds to the end and unpin removes', () => {
  expect(togglePin(['plan'], 'search')).toEqual(['plan', 'search'])
  expect(togglePin(['plan', 'search'], 'plan')).toEqual(['search'])
})

test('a press says pin or unpin, so a list that changed meanwhile is never flipped', () => {
  expect(setPin(['plan', 'search'], 'search', true)).toEqual(['plan', 'search'])
  expect(setPin(['plan'], 'search', true)).toEqual(['plan', 'search'])
  expect(setPin(['plan'], 'search', false)).toEqual(['plan'])
  expect(setPin(['plan', 'search'], 'plan', false)).toEqual(['search'])
})

// D-14 polish: one footer line says where pins are kept, short enough never to be cut off.
test('the pins footer says where pins are kept', () => {
  const shared = { sticky: ['plan'], order: [], from: { sticky: 'shared' as const, order: 'shared' as const } }
  const project = { ...shared, from: { sticky: 'project' as const, order: 'shared' as const } }
  expect(pinsFooter(shared, { sticky: false, order: false })).toBe('Pins are kept in the Config panel (Pinned panels).')
  expect(pinsFooter(project, { sticky: false, order: false })).toBe('Pins are kept for this project (.claude/marketplace-dashboard.json).')
  expect(pinsFooter(shared, { sticky: true, order: false })).toBe('Pins are locked, so they cannot be changed here.')
  expect(pinsFooter(project, { sticky: true, order: false })).toBe('Pins are locked, so they cannot be changed here.')
})

// Eval SEC-010a: a project file comes from the repo, so a managed lock beats it.
test('a locked /config value beats the project file, key by key', () => {
  const locked = { sticky: ['plan'], order: ['a'], locked: { sticky: true, order: false } }
  expect(effectiveOrder(locked, { ok: true, sticky: ['search'], order: ['b'] })).toEqual({ sticky: ['plan'], order: ['b'], from: { sticky: 'shared', order: 'project' } })
  const both = { ...locked, locked: { sticky: true, order: true } }
  expect(effectiveOrder(both, { ok: true, sticky: ['search'], order: ['b'] }).from).toEqual({ sticky: 'shared', order: 'shared' })
})

// Eval SEC-010a, TECH-006: one rule for where a pin press writes.
test('a pin press writes where the pins in effect come from', () => {
  const shared = { sticky: ['plan'], order: [], from: { sticky: 'shared' as const, order: 'shared' as const } }
  const project = { ...shared, from: { sticky: 'project' as const, order: 'shared' as const } }
  const open = { sticky: false, order: false }
  expect(pinTarget(shared, { sticky: true, order: false }, 'project')).toBe('none')
  expect(pinTarget(project, open, 'everywhere')).toBe('project')
  expect(pinTarget(project, open, undefined)).toBe('project')
  expect(pinTarget(shared, open, 'everywhere')).toBe('everywhere')
  expect(pinTarget(shared, open, 'project')).toBe('project')
  expect(pinTarget(shared, open, undefined)).toBe('ask')
})

test('the project file keeps its order setting when pins change', () => {
  expect(JSON.parse(overrideText({ ok: true, order: ['board-plugin'] }, ['plan', 'search']))).toEqual({ sticky: ['plan', 'search'], order: ['board-plugin'] })
  expect(JSON.parse(overrideText(undefined, []))).toEqual({ sticky: [] })
  // Use /config instead: the file keeps its order and drops its pins.
  expect(JSON.parse(overrideText({ ok: true, sticky: ['a'], order: ['b'] }, undefined))).toEqual({ order: ['b'] })
})

test('the project file is added to .git/info/exclude once', () => {
  // Anchored to the folder the session started in (eval re-run TECH-002a): an
  // unanchored line only matches at the repo root.
  expect(excludeText('')).toBe('/.claude/marketplace-dashboard.json\n')
  expect(excludeText('# git ls-files\n*.log')).toBe('# git ls-files\n*.log\n/.claude/marketplace-dashboard.json\n')
  expect(excludeText('/.claude/marketplace-dashboard.json\n')).toBeUndefined()
  expect(excludeText('', 'sub/dir/')).toBe('/sub/dir/.claude/marketplace-dashboard.json\n')
  expect(excludeText('/sub/dir/.claude/marketplace-dashboard.json\n', 'sub/dir/')).toBeUndefined()
})
