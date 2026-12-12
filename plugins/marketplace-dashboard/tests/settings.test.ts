import { expect, test } from 'claude-code/testing'
import { TERMINALS } from '../hooks/terminals'
import { SETTINGS, applySet, hiddenMarketplaces, migrated, parseSettingsFile, settingRows, settingsFileText, settingsPath, sharedTheme } from '../hooks/settings'

// 2026-12-10: the Dashboard's settings live in a file of the Dashboard's own, so Claude Code's /config page never lists them.

test('every setting has a plugin, a key, a title, a kind and a default of that kind', () => {
  expect(SETTINGS.length).toBeGreaterThan(10)
  for (const s of SETTINGS) {
    expect(['marketplace-dashboard', 'mod-kit']).toContain(s.plugin)
    expect(s.title.length).toBeGreaterThan(0)
    if (s.kind === 'boolean') expect(typeof s.default).toBe('boolean')
    if (s.kind === 'choice') expect(s.options).toContain(s.default)
    if (s.kind === 'text') expect(typeof s.default).toBe('string')
  }
})

test('every setting says what it does at length and when a change takes effect, in plain words, and the rows carry both', () => {
  for (const s of SETTINGS) {
    expect(s.details.length, s.key).toBeGreaterThan(s.title.length)
    expect(s.details.length, s.key).toBeLessThanOrEqual(600)
    expect(s.takesEffect.length, s.key).toBeGreaterThan(0)
    expect(s.takesEffect.length, s.key).toBeLessThanOrEqual(80)
    expect(`${s.details} ${s.takesEffect}`, s.key).not.toMatch(/\u2014|\u2013/)
  }
  const row = settingRows(undefined).find(r => r.key === 'marketplace-dashboard.redact')
  expect(row?.details).toBe(SETTINGS.find(s => s.key === 'redact')?.details)
  expect(row?.takesEffect).toBe(SETTINGS.find(s => s.key === 'redact')?.takesEffect)
})

test('Pane colours is one setting, owned by the Dashboard, and mod-kit has no copy of it', () => {
  expect(SETTINGS.filter(s => s.key === 'theme')).toHaveLength(1)
  expect(SETTINGS.filter(s => s.title === 'Pane colours')).toHaveLength(1)
  expect(SETTINGS.find(s => s.key === 'theme')?.plugin).toBe('marketplace-dashboard')
})

test('no two settings share a key, and none looks like a secret', () => {
  const keys = SETTINGS.map(s => s.key)
  expect(new Set(keys).size).toBe(keys.length)
  for (const s of SETTINGS) expect(`${s.key} ${s.title}`).not.toMatch(/token|secret|password|passwd|api[-_ ]?key|credential/i)
})

test('rows of an empty store are the defaults, keyed plugin.key, for this Dashboard and mod-kit only', () => {
  const rows = settingRows({})
  expect(rows.map(r => r.key)).toContain('marketplace-dashboard.theme')
  expect(rows.map(r => r.key)).toContain('mod-kit.openOnStart')
  expect(rows.every(r => /^(marketplace-dashboard|mod-kit)\./.test(r.key))).toBe(true)
  expect(rows.find(r => r.key === 'marketplace-dashboard.sticky')?.value).toEqual(['sessions'])
  expect(rows.find(r => r.key === 'marketplace-dashboard.typeIntoSessions')?.value).toBe(false)
  expect(rows.find(r => r.key === 'marketplace-dashboard.theme')?.options).toEqual(['claude-code', 'dracula'])
  expect(rows.every(r => r.isLocked === false && r.provider?.plugin === r.key.split('.')[0])).toBe(true)
})

test('a stored value wins, a wrong kind falls back to the default, and the text "true" is a toggle that is on', () => {
  const rows = settingRows({ theme: 'dracula', typeIntoSessions: 'true', redact: 'yes', terminal: 'iterm', sticky: 5, marketplaces: ['acme'] })
  const at = (k: string) => rows.find(r => r.key === `marketplace-dashboard.${k}`)?.value
  expect(at('theme')).toBe('dracula')
  expect(at('typeIntoSessions')).toBe(true)
  expect(at('redact')).toBe(false)
  expect(at('terminal')).toBe('auto')
  expect(at('sticky')).toEqual(['sessions'])
  expect(at('marketplaces')).toEqual(['acme'])
})

test('the file is version 1 JSON; anything else is unknown, never empty', () => {
  expect(parseSettingsFile(settingsFileText({ theme: 'dracula' }))).toEqual({ theme: 'dracula' })
  expect(parseSettingsFile('not json')).toBeUndefined()
  expect(parseSettingsFile('[1]')).toBeUndefined()
  expect(parseSettingsFile('{"version":2,"values":{"theme":"dracula"}}')).toBeUndefined()
  expect(parseSettingsFile('{"version":1,"values":[]}')).toBeUndefined()
  expect(settingsFileText({ a: 1 })).not.toMatch(/\u2014/)
  expect(settingsFileText({ a: 1 }).endsWith('\n')).toBe(true)
})

test('a set is checked against the setting: a toggle is a toggle, a choice is an option, a text is text', () => {
  expect(applySet({}, 'marketplace-dashboard.redact', true)).toEqual({ values: { redact: true } })
  expect(applySet({ theme: 'dracula' }, 'marketplace-dashboard.theme', 'claude-code')).toEqual({ values: { theme: 'claude-code' } })
  expect(applySet({}, 'marketplace-dashboard.sticky', ['sessions', 'plan'])).toEqual({ values: { sticky: ['sessions', 'plan'] } })
  expect(applySet({}, 'mod-kit.openOnStart', true)).toEqual({ values: { openOnStart: true } })
  expect(applySet({}, 'marketplace-dashboard.redact', 'on')).toHaveProperty('deny')
  expect(applySet({}, 'marketplace-dashboard.theme', 'pink')).toHaveProperty('deny')
  expect(applySet({}, 'marketplace-dashboard.sticky', 3)).toHaveProperty('deny')
  expect(applySet({}, 'marketplace-dashboard.nope', 'x')).toHaveProperty('deny')
  expect(applySet({}, 'someone-else.theme', 'x')).toHaveProperty('deny')
})

test('a set keeps the values already stored, including ones this version does not know', () => {
  expect(applySet({ sticky: 'a', future: 'kept' }, 'marketplace-dashboard.order', ['b'])).toEqual({ values: { sticky: 'a', future: 'kept', order: ['b'] } })
})

test('the file lives in the Dashboard home folder', () => {
  expect(settingsPath('/h/.claude/marketplace-dashboard')).toBe('/h/.claude/marketplace-dashboard/settings.json')
  expect(settingsPath('')).toBe('')
})

test('an old install is migrated once from the userConfig values Claude Code kept, the install marketplace winning over the bare name', () => {
  const text = JSON.stringify({
    pluginConfigs: {
      'marketplace-dashboard': { options: { theme: 'dracula', sticky: 'sessions' } },
      'marketplace-dashboard@somewhere': { options: { sticky: 'sessions,plan', redact: true, view: 'one', feed: 'sessions', one: 'config', bogus: 1 } },
      'mod-kit': { options: { theme: 'claude-code', openOnStart: true } },
      'other-plugin@somewhere': { options: { theme: 'dracula', apiToken: 'x' } },
    },
  })
  expect(migrated(text)).toEqual({ theme: 'dracula', sticky: ['sessions', 'plan'], redact: true, view: 'one', feed: 'sessions', one: 'config', openOnStart: true })
})

test('nothing to migrate gives nothing, and a broken settings file is not migrated from', () => {
  expect(migrated('{}')).toEqual({})
  expect(migrated('nope')).toEqual({})
  expect(migrated(JSON.stringify({ pluginConfigs: { 'marketplace-dashboard': { options: { theme: 'pink', sticky: 7 } } } }))).toEqual({})
})

test('one shared Pane colours value: mod-kit reads the same stored key, with a default when it is absent', () => {
  expect(sharedTheme({ theme: 'dracula' })).toBe('dracula')
  expect(sharedTheme({})).toBe('claude-code')
  expect(sharedTheme(undefined)).toBe('claude-code')
  expect(sharedTheme({ theme: 'pink' })).toBe('claude-code')
})

test("mod-kit's two settings are owned by this table, so the Config panel can change them (the file's shape is checked against mod-kit's reader in a python test)", () => {
  expect(SETTINGS.filter(s => s.plugin === 'mod-kit').map(s => s.key)).toEqual(['openOnStart'])
  expect(SETTINGS.find(s => s.key === 'theme')?.plugin).toBe('marketplace-dashboard')
  expect(JSON.parse(settingsFileText({ theme: 'dracula' }))).toEqual({ version: 1, values: { theme: 'dracula' } })
})

test('the terminal choice is built from the terminal table, so a terminal added there is offered with no second list', () => {
  expect(SETTINGS.find(s => s.key === 'terminal')?.options).toEqual(['auto', ...TERMINALS.map(t => t.id)])
})

// T-12-44 (2026-12-12): "Show panels from these marketplaces". One tick per marketplace, all ticked until the person unticks one. The file
// keeps the unticked ones, so a marketplace added later is ticked too.
const SHOWN_KEY = 'marketplace-dashboard.hiddenMarketplaces'
const SEEN = { 'installed-marketplaces': ['alpha', 'beta', 'gamma'] }
const shownRow = (stored: Record<string, unknown> | undefined, sources = SEEN) => settingRows(stored, sources).find(r => r.key === SHOWN_KEY)

test('Show panels from these marketplaces is a tick list of the marketplaces on the machine, and "Marketplaces to read and trust" keeps its own meaning', () => {
  const s = SETTINGS.find(x => x.key === 'hiddenMarketplaces')
  expect(s?.title).toBe('Show panels from these marketplaces')
  expect(s?.kind).toBe('multichoice')
  expect(s?.from).toBe('installed-marketplaces')
  expect(SETTINGS.find(x => x.key === 'marketplaces')?.title).toBe('Marketplaces to read and trust')
})

test('nothing stored: every marketplace is ticked, so every marketplace shows', () => {
  expect(shownRow({})?.value).toEqual(['alpha', 'beta', 'gamma'])
  expect(shownRow(undefined)?.options).toEqual(['alpha', 'beta', 'gamma'])
})

test('a stored hidden marketplace is unticked, and one added later is ticked', () => {
  expect(shownRow({ hiddenMarketplaces: ['beta'] })?.value).toEqual(['alpha', 'gamma'])
  expect(shownRow({ hiddenMarketplaces: ['beta'] }, { 'installed-marketplaces': ['alpha', 'beta', 'gamma', 'delta'] })?.value).toEqual(['alpha', 'gamma', 'delta'])
})

test('a hidden marketplace the machine no longer lists is still offered, unticked, so it can be ticked again', () => {
  const row = shownRow({ hiddenMarketplaces: ['old-shop'] })
  expect(row?.options).toEqual(['alpha', 'beta', 'gamma', 'old-shop'])
  expect(row?.value).toEqual(['alpha', 'beta', 'gamma'])
})

test('saving the ticks keeps the unticked marketplaces, and ticking all clears the list', () => {
  expect(applySet({}, SHOWN_KEY, ['alpha', 'gamma'], SEEN)).toEqual({ values: { hiddenMarketplaces: ['beta'] } })
  expect(applySet({ hiddenMarketplaces: ['beta'] }, SHOWN_KEY, ['alpha', 'beta', 'gamma'], SEEN)).toEqual({ values: { hiddenMarketplaces: [] } })
  expect(applySet({}, SHOWN_KEY, [], SEEN)).toEqual({ values: { hiddenMarketplaces: ['alpha', 'beta', 'gamma'] } })
})

test('saving the ticks never forgets a hidden marketplace the machine no longer lists, and refuses anything that is not a name', () => {
  expect(applySet({ hiddenMarketplaces: ['old-shop'] }, SHOWN_KEY, ['alpha', 'beta', 'gamma'], SEEN)).toEqual({ values: { hiddenMarketplaces: ['old-shop'] } })
  expect(applySet({}, SHOWN_KEY, ['../etc'], SEEN)).toHaveProperty('deny')
  expect(applySet({}, SHOWN_KEY, 'alpha', SEEN)).toEqual({ values: { hiddenMarketplaces: ['beta', 'gamma'] } })
})

test('hiddenMarketplaces reads the stored names only, and a bad value is nothing hidden', () => {
  expect(hiddenMarketplaces({ hiddenMarketplaces: ['beta', '../x', 5] })).toEqual(['beta'])
  expect(hiddenMarketplaces({ hiddenMarketplaces: 'beta' })).toEqual(['beta'])
  expect(hiddenMarketplaces({})).toEqual([])
  expect(hiddenMarketplaces(undefined)).toEqual([])
})

test('every default of the table is itself a valid value', () => {
  for (const s of SETTINGS) expect('values' in applySet({}, `${s.plugin}.${s.key}`, s.default), s.key).toBe(true)
})
