import { expect, test } from 'claude-code/testing'
import { NOT_STATED, PANE_WRITTEN, configGroups, infoLines, isStepped, labelPad, nextValue, parseSetting, valueText } from '../hooks/config-panel'

const row = (key: string, kind: 'boolean' | 'choice' | 'text' | 'number', value: unknown, extra: Record<string, unknown> = {}) =>
  ({ key, label: key.split('.')[1] ?? key, kind, value, provider: { plugin: key.split('.')[0] ?? 'engine' }, isLocked: false, ...extra })

test('groups every installed mod by plugin, Claude Code built-in mods too, and leaves out the engine panel and secret-looking fields', () => {
  const groups = configGroups([
    row('theme', 'choice', 'dark', { provider: { plugin: 'engine' } }),
    row('mod-kit.openOnStart', 'boolean', false),
    row('cc-plugin-agents-md.enabled', 'boolean', true, { label: 'Project instructions' }),
    row('cc-plugin-easel.charts', 'boolean', true, { label: 'Auto charts' }),
    row('jira.apiToken', 'text', 'abc'),
    row('marketplace-dashboard.sticky', 'text', 'sessions,plan'),
  ])
  expect(groups.map(g => g.plugin)).toEqual(['cc-plugin-agents-md', 'cc-plugin-easel', 'marketplace-dashboard', 'mod-kit'])
})

test('no plugin settings gives no groups', () => {
  expect(configGroups([row('theme', 'choice', 'dark', { provider: { plugin: 'engine' } })])).toEqual([])
})

test('a secret-looking label hides a setting even when its key is harmless', () => {
  const groups = configGroups([row('p.x', 'text', 'v', { label: 'Private API key file' }), row('p.y', 'text', 'v', { label: 'Pinned panels' })])
  expect(groups[0]?.rows.map(r => r.key)).toEqual(['p.y'])
})

// Review 2026-12-09: the view, the ticked squares and the one-at-a-time pick are written by the pane's own buttons and read once,
// so a field for them would show stale text and be overwritten by the next square press.
test("the settings the pane's own buttons write are not fields here", () => {
  const groups = configGroups([row('marketplace-dashboard.view', 'choice', 'feed'), row('marketplace-dashboard.feed', 'text', 'all'), row('marketplace-dashboard.one', 'text', 'plan'), row('marketplace-dashboard.terminal', 'choice', 'auto'), row('p.view', 'choice', 'x')])
  expect(groups.flatMap(g => g.rows.map(r => r.key))).toEqual(['marketplace-dashboard.terminal', 'p.view'])
  expect([...PANE_WRITTEN].sort()).toEqual(['marketplace-dashboard.feed', 'marketplace-dashboard.one', 'marketplace-dashboard.view'])
})

test('a key listed twice is kept once, the first', () => {
  const groups = configGroups([row('p.a', 'text', 'one'), row('p.b', 'boolean', true), row('p.a', 'boolean', false)])
  expect((groups[0]?.rows ?? []).map(r => [r.key, r.kind])).toEqual([['p.a', 'text'], ['p.b', 'boolean']])
})

// C3: text and number settings are typed in the panel; the typed text becomes the value, a number must be one.
test('a typed text stays text, a typed number must be a number, and a bad one is refused', () => {
  expect(parseSetting('text', 'sessions,plan')).toEqual({ ok: true, value: 'sessions,plan' })
  expect(parseSetting('text', '')).toEqual({ ok: true, value: '' })
  expect(parseSetting('number', ' 12 ')).toEqual({ ok: true, value: 12 })
  expect(parseSetting('number', '2.5')).toEqual({ ok: true, value: 2.5 })
  expect(parseSetting('number', 'twelve')).toEqual({ ok: false })
  expect(parseSetting('number', '')).toEqual({ ok: false })
  expect(parseSetting('number', 'Infinity')).toEqual({ ok: false })
  // Plain decimals, and the exponent form a stored number can print as (1e+21): no hex or binary, no commas.
  for (const t of ['0x10', '0b11', '1,5', '+5', '.5', '5.', 'e5', '1e']) expect(parseSetting('number', t), t).toEqual({ ok: false })
  expect(parseSetting('number', '1e3')).toEqual({ ok: true, value: 1000 })
  expect(parseSetting('number', String(1e21))).toEqual({ ok: true, value: 1e21 })
  expect(parseSetting('number', '-5')).toEqual({ ok: true, value: -5 })
  expect(parseSetting('boolean', 'on')).toEqual({ ok: false })
})

test('a toggle flips and a choice moves to the next option; text and number are typed, not stepped', () => {
  expect(nextValue(row('a.b', 'boolean', false))).toBe(true)
  expect(nextValue(row('a.b', 'choice', 'dracula', { options: ['claude-code', 'dracula'] }))).toBe('claude-code')
  expect(nextValue(row('a.b', 'choice', 'claude-code', { options: ['claude-code', 'dracula'] }))).toBe('dracula')
  expect(nextValue(row('a.b', 'text', 'x'))).toBeUndefined()
  expect(nextValue(row('a.b', 'number', 3))).toBeUndefined()
  expect(nextValue(row('a.b', 'boolean', true, { isLocked: true }))).toBeUndefined()
})

test('a row steps on a press only when it is a toggle or a choice with options', () => {
  expect(isStepped(row('a.b', 'boolean', true))).toBe(true)
  expect(isStepped(row('a.b', 'choice', 'x', { options: ['x', 'y'] }))).toBe(true)
  expect(isStepped(row('a.b', 'choice', 'x'))).toBe(false)
  expect(isStepped(row('a.b', 'text', 'x'))).toBe(false)
  expect(isStepped(row('a.b', 'number', 1))).toBe(false)
})

test('values read plainly', () => {
  expect(valueText(row('a.b', 'boolean', true))).toBe('on')
  expect(valueText(row('a.b', 'boolean', false))).toBe('off')
  expect(valueText(row('a.b', 'text', ''))).toBe('(empty)')
  expect(valueText(row('a.b', 'text', ['x', 'y']))).toBe('x, y')
})

test('labels pad to the longest in the group, capped so one long label cannot push the buttons off', () => {
  expect(labelPad([{ label: 'ab' }, { label: 'abcdef' }] as never)).toBe(6)
  expect(labelPad([{ label: 'x'.repeat(80) }] as never)).toBe(28)
  expect(labelPad([] as never)).toBe(0)
})

// The info mark: the engine has no hover for a pane, so a press opens a plain-words block under the row.
test('the info block gives the details and when it takes effect, as the plugin said them', () => {
  const r = { label: 'Live checks', description: 'One line.', details: 'Lets the panel ask git.', takesEffect: 'next turn' }
  expect(infoLines(r, 'demo')).toEqual(['Lets the panel ask git.', 'When it takes effect: next turn'])
})

test('a setting with no details falls back to its description, then to a sentence made from its title, and never invents when it takes effect', () => {
  expect(infoLines({ label: 'Site', description: 'The site name.' }, 'jira')).toEqual(['The site name.', `When it takes effect: ${NOT_STATED}`])
  expect(infoLines({ label: 'Auto charts' }, 'cc-plugin-easel')).toEqual(['The Auto charts setting of cc-plugin-easel. It gives no further detail.', 'When it takes effect: not stated by the plugin'])
  expect(infoLines({ label: 'x', takesEffect: '  ' }, 'p')[1]).toBe('When it takes effect: not stated by the plugin')
})
