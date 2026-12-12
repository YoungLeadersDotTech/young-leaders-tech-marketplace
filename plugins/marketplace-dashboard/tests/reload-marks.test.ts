import { expect, test } from 'claude-code/testing'

import { INDENT } from '../hooks/layout'
import { behindIsSelf, behindMark, installedCopies, mergeSeen, needsReload, parseSeen, reloadText, seenCopies } from '../hooks/reload-marks'
import { MARK_W } from '../hooks/sessions'

// Which sessions need a plugin reload (T-12-03), and the mark Session control draws for it.

test('a plugin copy newer than when the session loaded means it needs a reload', () => {
  const copies = [{ key: 'search@home-market', name: 'search', version: '0.11.6', mtimeMs: 200 }, { key: 'mod-kit@home-market', name: 'mod-kit', version: '0.7.2', mtimeMs: 50 }]
  expect(needsReload(100, copies)).toEqual(['search'])
  expect(needsReload(300, copies)).toEqual([])
  expect(needsReload(0, copies)).toEqual([])
  expect(reloadText(['a', 'b', 'c', 'd'])).toBe('needs a plugin reload (a, b, c and 1 more updated since it loaded)')
  expect(reloadText([])).toBe('')
})

test('installed copies come from installed_plugins.json, absolute paths only', () => {
  const text = JSON.stringify({ version: 2, plugins: { 'search@home-market': [{ installPath: '/c/search/0.11.6', version: '0.11.6' }], 'bad@x': [{ installPath: 'relative', version: '1' }], 'odd@x': 'nope' } })
  expect(installedCopies(text)).toEqual([{ key: 'search@home-market', name: 'search', version: '0.11.6', path: '/c/search/0.11.6' }])
  expect(installedCopies('not json')).toEqual([])
})

test('a copy rewritten with the same version keeps when it was first seen; a new version takes its folder time', () => {
  const prev = { 'serena@o': { name: 'serena', version: 'b5b0', since: 10 }, 'search@w': { name: 'search', version: '0.11.5', since: 10 } }
  const seen = mergeSeen(prev, [{ key: 'serena@o', name: 'serena', version: 'b5b0', mtimeMs: 900 }, { key: 'search@w', name: 'search', version: '0.11.6', mtimeMs: 800 }, { key: 'new@w', name: 'new', version: '1', mtimeMs: 700 }])
  expect(seen).toEqual({ 'serena@o': { name: 'serena', version: 'b5b0', since: 10 }, 'search@w': { name: 'search', version: '0.11.6', since: 800 }, 'new@w': { name: 'new', version: '1', since: 700 } })
  expect(needsReload(500, seenCopies(seen))).toEqual(['new', 'search'])
  expect(parseSeen(JSON.stringify(seen))).toEqual(seen)
  expect(parseSeen('nope')).toEqual({})
})

test('copies of one name from two marketplaces stay apart, and a project-scoped copy counts only in its project', () => {
  const text = JSON.stringify({ version: 2, plugins: {
    'foo@a': [{ scope: 'user', installPath: '/c/a/foo/1', version: '1' }],
    'foo@b': [{ scope: 'project', projectPath: '/p/repo-b', installPath: '/c/b/foo/2', version: '2' }],
  } })
  const copies = installedCopies(text)
  expect(copies.map(c => c.key)).toEqual(['foo@a', 'foo@b#/p/repo-b'])
  const seen = mergeSeen({}, copies.map(c => ({ ...c, mtimeMs: c.version === '2' ? 900 : 10 })))
  expect(Object.keys(seen)).toEqual(['foo@a', 'foo@b#/p/repo-b'])
  // The project copy changed after both sessions started: only the one in repo-b needs a reload.
  expect(needsReload(500, seenCopies(seen), '/p/repo-b/src')).toEqual(['foo'])
  expect(needsReload(500, seenCopies(seen), '/p/repo-a')).toEqual([])
  expect(needsReload(500, seenCopies(seen), '/p/repo-bb')).toEqual([])
})

test('the behind mark counts the plugins with a newer copy, blank when current', () => {
  expect(behindMark([])).toBe('')
  expect(behindMark(['search'])).toBe('↻1')
  expect(behindMark(Array.from({ length: 12 }, (_, i) => `p${i}`))).toBe('↻+')
  expect(behindMark(Array.from({ length: 120 }, (_, i) => `p${i}`))).toBe('↻+')
  // Review 2026-12-07 (accessibility): amber alone said the Dashboard or mod-kit was behind; a ! says it without colour.
  expect(behindMark(['search', 'mod-kit'])).toBe('↻2!')
  expect(behindMark(Array.from({ length: 120 }, (_, i) => (i === 0 ? 'marketplace-dashboard' : `p${i}`)))).toBe('↻+!')
})

test('the row is amber when marketplace-dashboard or mod-kit is among them', () => {
  expect(behindIsSelf(['search', 'marketplace-dashboard'])).toBe(true)
  expect(behindIsSelf(['mod-kit'])).toBe(true)
  expect(behindIsSelf(['search', 'serena'])).toBe(false)
  expect(behindIsSelf([])).toBe(false)
})

test('a behind mark never takes more than the mark column, so the session table starts at column 4 like the other detail lines', () => {
  const marks = [['a'], ['a', 'mod-kit'], Array.from({ length: 9 }, (_, i) => `p${i}`), Array.from({ length: 120 }, (_, i) => (i === 0 ? 'marketplace-dashboard' : `p${i}`))].map(behindMark)
  expect(Math.max(...marks.map(m => m.length))).toBeLessThanOrEqual(MARK_W)
  expect(MARK_W + 1).toBe(INDENT.detail)
})
