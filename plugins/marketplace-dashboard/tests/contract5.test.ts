import { expect, test } from 'claude-code/testing'

import { HOST_CONTRACT, checkPanelJson, panelRows } from '../hooks/host-logic'

// T-12-26b slice 2: panel contract 5's handshake and suggestPinned.
const decl = (extra: Record<string, unknown> = {}) => ({ id: 'plan', title: 'Plan', contractVersion: 5, requiredState: [], sourceMarketplace: 'home-market', ...extra })
const declared = (d: Record<string, unknown>) => [{ plugin: 'helper-plugin', root: '/r', result: checkPanelJson(d) }]
const view = { title: 'Plan', sections: [] }
const registered = [{ id: 'plan', view, plugin: 'helper-plugin', root: '/r' }]

test('this Dashboard draws up to contract 8, which includes contract 5', () => {
  expect(HOST_CONTRACT).toBe(8)
})

test('a panel for a newer contract than this Dashboard says it needs a newer Dashboard, not that a plugin is missing', () => {
  const rows = panelRows(declared(decl({ contractVersion: 9 })), registered, 9)
  expect(rows).toHaveLength(1)
  expect(rows[0]?.state).toBe('fail')
  expect(rows[0]?.needsNewerDashboard).toBe(true)
  expect(rows[0]?.reason).toBe('needs a newer Dashboard: this panel is for panel contract 9, this Dashboard draws up to 8')
})

test('a panel for contract 5 on a kit that reports 4 still says the kit is behind', () => {
  const rows = panelRows(declared(decl()), registered, 4)
  expect(rows[0]?.reason).toBe('needs panel contract 5, mod-kit has 4')
  expect(rows[0]?.needsNewerDashboard).toBeUndefined()
})

test('a contract 5 panel on a contract 5 kit passes', () => {
  expect(panelRows(declared(decl()), registered, 5)[0]?.state).toBe('pass')
})

test('an installed plugin that never registered is still told apart: declared, not registered', () => {
  const rows = panelRows(declared(decl()), [], 5)
  expect(rows[0]?.state).toBe('declared-not-registered')
  expect(rows[0]?.needsNewerDashboard).toBeUndefined()
})

test('suggestPinned is a true or false, and came with contract 5', () => {
  expect(checkPanelJson(decl({ suggestPinned: true })).ok).toBe(true)
  const bad = checkPanelJson(decl({ suggestPinned: 'yes' }))
  expect(bad).toEqual({ ok: false, reason: 'panel.json suggestPinned must be true or false' })
  const old = checkPanelJson(decl({ contractVersion: 4, suggestPinned: true }))
  expect(old).toEqual({ ok: false, reason: 'panel.json suggestPinned came with panel contract 5: contractVersion must be 5 or more' })
})

test('a passing row carries suggestPinned, ready for the pane to honour', () => {
  expect(panelRows(declared(decl({ suggestPinned: true })), registered, 5)[0]?.suggestPinned).toBe(true)
  expect(panelRows(declared(decl()), registered, 5)[0]?.suggestPinned).toBeUndefined()
})

import { BUILTIN_PANEL_IDS, yieldedBuiltins } from '../hooks/host-logic'

const row = (id: string, extra: Record<string, unknown> = {}) => ({ id, builtin: undefined as true | undefined, ...extra })

test('a built-in panel yields when a shown guest declares its id', () => {
  expect([...yieldedBuiltins([row('sessions'), row('mod-check', { builtin: true })])]).toEqual(['sessions'])
  expect(yieldedBuiltins([row('mod-check', { builtin: true })]).size).toBe(0)
})

test('only the Dashboard\'s own panel ids can yield, and a guest of another id changes nothing', () => {
  expect(yieldedBuiltins([row('my-status'), row('other')]).size).toBe(0)
  expect([...BUILTIN_PANEL_IDS].sort()).toEqual(['next-steps', 'sessions'])
})

test('a built-in row never yields to another built-in row', () => {
  expect(yieldedBuiltins([row('sessions', { builtin: true })]).size).toBe(0)
})
