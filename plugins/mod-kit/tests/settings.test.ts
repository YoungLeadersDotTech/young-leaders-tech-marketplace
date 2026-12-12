import { expect, test } from 'claude-code/testing'
import { KIT_DEFAULTS, guestSettings, kitHome, kitSettings, kitSettingsPath } from '../hooks/settings'

// 2026-12-10: mod-kit declares no userConfig. Its two settings (Pane colours, Open Mod check at session start) are kept in the
// Dashboard's settings file, which the Dashboard's Config panel edits; mod-kit alone runs on the defaults.

const file = (values: Record<string, unknown>) => `${JSON.stringify({ version: 1, values })}\n`

test('with no Dashboard, no file, or a file it cannot read, mod-kit runs on its defaults', () => {
  expect(KIT_DEFAULTS).toEqual({ theme: 'claude-code', openOnStart: false })
  expect(kitSettings(undefined)).toEqual(KIT_DEFAULTS)
  expect(kitSettings('not json')).toEqual(KIT_DEFAULTS)
  expect(kitSettings('{"version":2,"values":{"theme":"dracula"}}')).toEqual(KIT_DEFAULTS)
  expect(kitSettings('[]')).toEqual(KIT_DEFAULTS)
})

test('it reads Pane colours and Open Mod check at session start from the Dashboard file', () => {
  expect(kitSettings(file({ theme: 'dracula', openOnStart: true }))).toEqual({ theme: 'dracula', openOnStart: true })
  expect(kitSettings(file({ theme: 'claude-code', openOnStart: false }))).toEqual(KIT_DEFAULTS)
})

test('a hand-written "true" counts, and a value of the wrong kind falls back to the default', () => {
  expect(kitSettings(file({ openOnStart: 'true' })).openOnStart).toBe(true)
  expect(kitSettings(file({ openOnStart: 'yes', theme: 'pink' }))).toEqual(KIT_DEFAULTS)
  expect(kitSettings(file({ theme: 3, openOnStart: 1 }))).toEqual(KIT_DEFAULTS)
})

test("other settings in the file are none of mod-kit's business", () => {
  expect(kitSettings(file({ sticky: 'sessions', redact: true, theme: 'dracula' }))).toEqual({ theme: 'dracula', openOnStart: false })
})

test("the file is found where the Dashboard keeps it: its override, else the config folder's, else the home folder's", () => {
  expect(kitHome({ override: '/o', configDir: '/c', home: '/h' })).toBe('/o')
  expect(kitHome({ override: 'relative', configDir: '/c', home: '/h' })).toBe('/c/marketplace-dashboard')
  expect(kitHome({ home: '/h' })).toBe('/h/.claude/marketplace-dashboard')
  expect(kitHome({})).toBe('')
  expect(kitSettingsPath('/h/.claude/marketplace-dashboard')).toBe('/h/.claude/marketplace-dashboard/settings.json')
  expect(kitSettingsPath('')).toBe('')
})

// Panel contract 6: a guest's settings are kept in the same file, one value per `<plugin>.<key>`, and the guest reads its own
// through the kit as plain data. The kit hands back what is stored and nothing else: the guest lays that over its declared defaults.
test("a guest's stored values are read from the Dashboard file by plugin name", () => {
  const text = file({ theme: 'dracula', 'demo.liveChecks': false, 'demo.board': 'newest', 'demo.lanes': ['a', 'b'], 'other.board': 'no' })
  expect(guestSettings(text, 'demo')).toEqual({ liveChecks: false, board: 'newest', lanes: ['a', 'b'] })
  expect(guestSettings(text, 'other')).toEqual({ board: 'no' })
})

test('no file, a file that cannot be read, or a plugin with nothing stored gives no values, so the guest runs on its defaults', () => {
  expect(guestSettings(undefined, 'demo')).toEqual({})
  expect(guestSettings('not json', 'demo')).toEqual({})
  expect(guestSettings('{"version":2,"values":{"demo.a":"x"}}', 'demo')).toEqual({})
  expect(guestSettings(file({ theme: 'dracula' }), 'demo')).toEqual({})
})

test('only on-off, text and lists of text come back, never a number or an object, and a plugin name that is not plain gets nothing', () => {
  const text = file({ 'demo.a': { x: 1 }, 'demo.b': [1], 'demo.n': 4, 'demo.c': null, 'demo.mixed': ['a', 2], 'demo.d': 'ok', 'demo.e': 'x'.repeat(2001), 'demo.f.g': 'deep', 'demo.1bad': 'no' })
  expect(guestSettings(text, 'demo')).toEqual({ d: 'ok' })
  expect(guestSettings(text, 'demo.f')).toEqual({})
  expect(guestSettings(text, '')).toEqual({})
})
