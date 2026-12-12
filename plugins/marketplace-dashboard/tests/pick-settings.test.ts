import { expect, test } from 'claude-code/testing'
import { homeMarketplaces } from '../hooks/consent'
import { chooseMarketplaces, installCommand, nextStepsView, parseStepsCounted } from '../hooks/next-steps'
import { sharedSettings } from '../hooks/order-settings'
import { SETTINGS, applySet, legacyMarketplaces, legacyNextSteps, migrated, settingRows } from '../hooks/settings'

// 2026-12-10: no setting is free text. Pinned panels, Preferred panel order and the marketplaces are ticks from a list the Dashboard
// fills, so nobody types a name and gets it wrong. A value an older version stored as text is still read, and never lost.

const row = (rows: ReturnType<typeof settingRows>, key: string) => rows.find(r => r.key === `marketplace-dashboard.${key}`)

test('the only text settings left are the three the pane writes itself, and they are not listed in the Config panel', () => {
  expect(SETTINGS.filter(s => s.kind === 'text').map(s => s.key).sort()).toEqual(['feed', 'one'])
})

test('Pinned panels and Preferred panel order are ticks of the Dashboard panels, and the marketplaces are ticks of the installed ones', () => {
  const by = (key: string) => SETTINGS.find(s => s.key === key)
  expect(by('sticky')).toMatchObject({ kind: 'multichoice', from: 'panels', ordered: true, default: ['sessions'] })
  expect(by('order')).toMatchObject({ kind: 'multichoice', from: 'panels', ordered: true, default: [] })
  expect(by('marketplaces')).toMatchObject({ kind: 'multichoice', from: 'installed-marketplaces', default: [] })
  expect(by('nextSteps')).toBeUndefined()
  expect(by('homeMarketplaces')).toBeUndefined()
})

test('the rows offer the panels the Dashboard has, and keep a stored pick that is not among them so it can be unticked', () => {
  const rows = settingRows({ sticky: 'sessions,gone-plugin', order: ['plan', 'sessions'] }, { panels: ['sessions', 'plan'], 'installed-marketplaces': ['shop'] })
  expect(row(rows, 'sticky')).toMatchObject({ kind: 'multichoice', value: ['sessions', 'gone-plugin'], ordered: true })
  expect(row(rows, 'sticky')?.options).toEqual(['sessions', 'plan', 'gone-plugin'])
  expect(row(rows, 'order')?.value).toEqual(['plan', 'sessions'])
  expect(row(rows, 'marketplaces')).toMatchObject({ value: [], options: ['shop'] })
})

test('with no list yet (before the first refresh) a stored pick is still a value and the defaults hold', () => {
  const rows = settingRows(undefined)
  expect(row(rows, 'sticky')?.value).toEqual(['sessions'])
  expect(row(rows, 'order')?.value).toEqual([])
  expect(row(settingRows({ sticky: 'plan' }), 'sticky')?.value).toEqual(['plan'])
})

test('a pick list of several ticks is stored as a list, kept in the order given, each once', () => {
  const next = applySet({}, 'marketplace-dashboard.sticky', ['plan', 'sessions', 'plan'])
  expect(next).toEqual({ values: { sticky: ['plan', 'sessions'] } })
  expect(applySet({}, 'marketplace-dashboard.order', 'plan, sessions')).toEqual({ values: { order: ['plan', 'sessions'] } })
  expect(applySet({}, 'marketplace-dashboard.sticky', [])).toEqual({ values: { sticky: [] } })
})

test('a pick that is not a plain name is refused, so a hand edit cannot put a path or a sentence in a list', () => {
  expect('deny' in applySet({}, 'marketplace-dashboard.sticky', ['a b'])).toBe(true)
  expect('deny' in applySet({}, 'marketplace-dashboard.marketplaces', ['../up'])).toBe(true)
  expect('deny' in applySet({}, 'marketplace-dashboard.order', 'x'.repeat(200))).toBe(true)
  expect('deny' in applySet({}, 'marketplace-dashboard.sticky', 'on')).toBe(false)
})

test('the home marketplaces an older version kept as text become the ticked ones, nothing lost; the old Next steps marketplace is read but never trusted', () => {
  expect(legacyMarketplaces({ homeMarketplaces: 'second-shop, third', nextSteps: 'shop' })).toEqual(['second-shop', 'third'])
  expect(legacyMarketplaces({ nextSteps: 'shop', homeMarketplaces: '' })).toBeUndefined()
  expect(legacyMarketplaces({ homeMarketplaces: '../etc' })).toBeUndefined()
  // The old Next steps marketplace is for reading steps only: it is not folded into the ticks that make a marketplace home.
  expect(legacyNextSteps({ nextSteps: 'shop' })).toBe('shop')
  expect(legacyNextSteps({ nextSteps: 'auto' })).toBeUndefined()
  expect(legacyNextSteps({ nextSteps: '' })).toBeUndefined()
  expect(legacyNextSteps({ nextSteps: '../etc' })).toBeUndefined()
  // Once the person ticks anything, the old text is no longer read for Next steps.
  expect(legacyNextSteps({ nextSteps: 'shop', marketplaces: ['other'] })).toBeUndefined()
  const rows = settingRows({ homeMarketplaces: 'second-shop', nextSteps: 'shop' }, { 'installed-marketplaces': ['shop'] })
  expect(row(rows, 'marketplaces')?.value).toEqual(['second-shop'])
  // Once the person ticks, the new value wins over the old text, which stays in the file.
  const ticked = applySet({ homeMarketplaces: 'second-shop' }, 'marketplace-dashboard.marketplaces', ['shop'])
  expect('values' in ticked && ticked.values).toEqual({ homeMarketplaces: 'second-shop', marketplaces: ['shop'] })
  expect(row(settingRows('values' in ticked ? ticked.values : {}), 'marketplaces')?.value).toEqual(['shop'])
})

test('an old install keeps its typed pins, order and marketplaces: userConfig text becomes the picks', () => {
  const json = JSON.stringify({ pluginConfigs: { 'marketplace-dashboard@shop': { options: { sticky: 'sessions,plan', order: 'plan', nextSteps: 'shop', homeMarketplaces: 'second-shop' } } } })
  const out = migrated(json)
  expect(out.sticky).toEqual(['sessions', 'plan'])
  expect(out.order).toEqual(['plan'])
  expect(legacyMarketplaces(out)).toEqual(['second-shop'])
  expect(legacyNextSteps(out)).toBe('shop')
})

test('the pins and the order are read from a list as from the older comma text', () => {
  const rows = (sticky: unknown, order: unknown) => [
    { key: 'marketplace-dashboard.sticky', value: sticky, isLocked: false },
    { key: 'marketplace-dashboard.order', value: order, isLocked: false },
  ]
  expect(sharedSettings(rows(['sessions', 'plan'], ['a', 'b']))).toMatchObject({ sticky: ['sessions', 'plan'], order: ['a', 'b'] })
  expect(sharedSettings(rows('sessions, plan', 'a b'))).toMatchObject({ sticky: ['sessions', 'plan'], order: ['a', 'b'] })
  expect(sharedSettings(rows([], []))).toMatchObject({ sticky: [], order: [] })
})

test('home marketplaces: the install marketplace, then the ticked ones, from a list or the older text', () => {
  expect(homeMarketplaces('home', ['second-shop', 'home'])).toEqual(['home', 'second-shop'])
  expect(homeMarketplaces('home', [])).toEqual(['home'])
  expect(homeMarketplaces(undefined, ['second-shop'])).toEqual(['second-shop'])
  expect(homeMarketplaces('home', 'a, b')).toEqual(['home', 'a', 'b'])
})

test('Next steps reads the install marketplace first, then each ticked one, each once, and drops a name that is not a name', () => {
  expect(chooseMarketplaces(['second-shop'], 'home')).toEqual(['home', 'second-shop'])
  expect(chooseMarketplaces(['home', 'second-shop'], 'home')).toEqual(['home', 'second-shop'])
  expect(chooseMarketplaces([], 'home')).toEqual(['home'])
  expect(chooseMarketplaces(['../x', 'ok'], undefined)).toEqual(['ok'])
  expect(chooseMarketplaces([], undefined)).toEqual([])
})

const FILE = JSON.stringify({ version: 1, steps: [{ id: 'a', title: 'Do A', skill: 'alpha:go', plugin: 'alpha', group: 'core' }, { id: 'b', title: 'Do B', skill: 'beta:go', plugin: 'beta', group: 'core' }] })

test("a step carries the marketplace it came from, so its install command and its 'not in' line name that one", () => {
  const steps = parseStepsCounted(FILE).steps
  const merged = [...steps.slice(0, 1).map(s => ({ ...s, marketplace: 'home' })), ...steps.slice(1).map(s => ({ ...s, marketplace: 'second-shop' }))]
  const view = nextStepsView({ steps: merged, marketplace: 'home', installed: new Set(), listed: new Set(['alpha']), listedBy: new Map([['home', new Set(['alpha'])], ['second-shop', new Set(['beta'])]]), pending: new Map(), prCheck: 'off' })
  const rows = view.sections.flatMap(s => s.rows)
  expect(rows.find(r => r.label === 'Do A')?.command).toBe(installCommand('alpha', 'home'))
  expect(rows.find(r => r.label === 'Do B')?.command).toBe(installCommand('beta', 'second-shop'))
  // The same plugin not listed by the marketplace the step came from is "Not in <that marketplace> yet".
  const unlisted = nextStepsView({ steps: merged, marketplace: 'home', installed: new Set(), listed: new Set(['alpha']), listedBy: new Map([['home', new Set(['alpha'])], ['second-shop', new Set<string>()]]), pending: new Map(), prCheck: 'off' })
  expect(unlisted.sections.flatMap(s => s.rows).find(r => r.label === 'Do B')?.value).toContain('second-shop')
})

test('one bad entry in a stored list is dropped on reading, never the whole list, but a write with a bad entry is refused', () => {
  const rows = settingRows({ sticky: ['sessions', 'my plan', 'plan'], order: 'a b?  c' })
  expect(row(rows, 'sticky')?.value).toEqual(['sessions', 'plan'])
  expect(row(rows, 'order')?.value).toEqual(['a', 'c'])
  expect(row(settingRows({ sticky: Array.from({ length: 60 }, (_, i) => `p${i}`) }), 'sticky')?.value).toHaveLength(50)
  expect('deny' in applySet({}, 'marketplace-dashboard.sticky', ['sessions', 'my plan'])).toBe(true)
})

test('a pin or order for the Mod check row, which is gone, is not kept or offered', () => {
  const rows = settingRows({ sticky: 'sessions,mod-check', order: ['mod-check', 'plan'] }, { panels: ['sessions', 'plan'] })
  expect(row(rows, 'sticky')?.value).toEqual(['sessions'])
  expect(row(rows, 'sticky')?.options).toEqual(['sessions', 'plan'])
  expect(row(rows, 'order')?.value).toEqual(['plan'])
})
