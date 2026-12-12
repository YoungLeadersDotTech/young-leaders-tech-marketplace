import { expect, test } from 'claude-code/testing'

import { RUNS_ON_DEFAULTS, checkPanelJson, panelRows } from '../hooks/host-logic'

// Panel contract 6: a guest declares settings in panel.json. A Dashboard or a kit that cannot carry them says so in fixed words,
// and says the plugin runs on its defaults, because nothing can keep or hand it a value.
const SETTINGS = [{ key: 'liveChecks', title: 'Live checks', type: 'boolean', default: true }]
const decl = (extra: Record<string, unknown> = {}) => ({ id: 'demo', title: 'Demo', contractVersion: 6, requiredState: [], sourceMarketplace: 'home-market', settings: SETTINGS, ...extra })
const declared = (d: Record<string, unknown>) => [{ plugin: 'helper-plugin', root: '/r', result: checkPanelJson(d) }]
const registered = [{ id: 'demo', view: { title: 'Demo', sections: [] }, plugin: 'helper-plugin', root: '/r' }]

test('a contract 6 panel with settings passes on a contract 6 kit', () => {
  expect(panelRows(declared(decl()), registered, 6)[0]?.state).toBe('pass')
})

test('a kit behind the panel says so, and says the plugin runs on its defaults when the panel declares settings', () => {
  expect(panelRows(declared(decl()), registered, 5)[0]?.reason).toBe(`needs panel contract 6, mod-kit has 5${RUNS_ON_DEFAULTS}`)
  expect(RUNS_ON_DEFAULTS).toBe('. The plugin runs on its default settings until then.')
})

test('a panel for a contract past this Dashboard says it needs a newer Dashboard, with the defaults sentence only when it has settings', () => {
  const withSettings = panelRows(declared(decl({ contractVersion: 9 })), registered, 9)[0]
  expect(withSettings?.reason).toBe('needs a newer Dashboard: this panel is for panel contract 9, this Dashboard draws up to 8. The plugin runs on its default settings until then.')
  const without = panelRows(declared(decl({ contractVersion: 9, settings: undefined })), registered, 9)[0]
  expect(without?.reason).toBe('needs a newer Dashboard: this panel is for panel contract 9, this Dashboard draws up to 8')
})

test('a guest on contract 5 with no settings is unchanged: it passes and keeps its own userConfig', () => {
  const old = decl({ contractVersion: 5, settings: undefined })
  expect(checkPanelJson(old).ok).toBe(true)
  expect(panelRows(declared(old), registered, 5)[0]?.state).toBe('pass')
})
