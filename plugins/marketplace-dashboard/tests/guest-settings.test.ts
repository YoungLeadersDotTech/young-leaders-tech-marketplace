import { expect, test } from 'claude-code/testing'
import { applyGuestSet, checkGuestSettings, guestDeclsOf, guestKeys, guestRows, migratedGuest, optionsOf } from '../hooks/guest-settings'
import type { GuestSetting } from '../hooks/guest-settings'
import { checkPanelJson } from '../hooks/host-logic'

// Panel contract 6: a guest declares its settings in panel.json (`settings`), the Dashboard keeps them in its settings file under
// `<plugin>.<key>` and edits them in the Config panel, and the guest reads its own value through the kit. No setting is free text:
// each is a tick (boolean), one pick from a list (choice) or several ticks from a list (multichoice); a number is a choice of steps.

const LIVE: GuestSetting = { key: 'liveChecks', title: 'Live checks', type: 'boolean', default: true, description: 'Run git and gh.' }
const SORT: GuestSetting = { key: 'planSort', title: 'Order', type: 'choice', choices: ['created', 'edited'], default: 'created' }
const BOARD: GuestSetting = { key: 'board', title: 'Board', type: 'choice', choices: ['newest', 'this-repo'], default: 'newest' }
const LIMIT: GuestSetting = { key: 'limit', title: 'Limit', type: 'choice', choices: ['4', '8', '16'], default: '8' }
const MULTI: GuestSetting = { key: 'lanes', title: 'Lanes', type: 'multichoice', choices: ['a', 'b', 'c'], default: ['a'] }
const FROM: GuestSetting = { key: 'market', title: 'Marketplace', type: 'choice', choicesFrom: 'installed-marketplaces', default: 'auto' }
const ALL = [LIVE, SORT, BOARD, LIMIT, MULTI]

const ok = (raw: unknown) => checkGuestSettings(raw, 'panel.json')

test('a well-formed settings list passes and comes back as the declarations', () => {
  expect(ok(ALL)).toEqual({ ok: true, settings: ALL })
  expect(ok([FROM])).toEqual({ ok: true, settings: [FROM] })
  expect(ok([])).toEqual({ ok: true, settings: [] })
})

test('a settings list that is not a list, or is over 20, is refused in plain words', () => {
  expect(ok({})).toEqual({ ok: false, reason: 'panel.json settings must be a list' })
  const many = Array.from({ length: 21 }, (_, i) => ({ key: `k${i}`, title: 't', type: 'boolean', default: false }))
  expect(ok(many)).toEqual({ ok: false, reason: 'panel.json settings lists more than 20 settings' })
})

test('free text and typed numbers are refused: a setting is a tick or a pick from a list', () => {
  const why = 'has a type that is not boolean, choice or multichoice: no setting is free text, so make it a tick or a pick from a list'
  expect(ok([{ key: 'board', title: 'Board', type: 'string', default: '' }])).toEqual({ ok: false, reason: `panel.json setting board ${why}` })
  expect(ok([{ key: 'limit', title: 'Limit', type: 'number', default: 8 }])).toEqual({ ok: false, reason: `panel.json setting limit ${why}` })
  expect(ok([{ ...LIVE, type: undefined }])).toMatchObject({ ok: false })
})

test('a setting with no default is refused, naming it', () => {
  const { default: _gone, ...rest } = LIVE
  expect(ok([rest])).toEqual({ ok: false, reason: 'panel.json setting liveChecks has no default' })
  const { default: _none, ...pick } = SORT
  expect(ok([pick])).toEqual({ ok: false, reason: 'panel.json setting planSort has no default' })
})

test('a default of the wrong kind, or one that is not among the choices, is refused', () => {
  expect(ok([{ ...LIVE, default: 'on' }])).toEqual({ ok: false, reason: 'panel.json setting liveChecks default must be true or false' })
  expect(ok([{ ...SORT, default: 'oldest' }])).toEqual({ ok: false, reason: 'panel.json setting planSort default must be one of its choices' })
  expect(ok([{ ...SORT, default: 3 }])).toEqual({ ok: false, reason: 'panel.json setting planSort default must be one of its choices' })
  expect(ok([{ ...MULTI, default: 'a' }])).toEqual({ ok: false, reason: 'panel.json setting lanes default must be a list of its choices' })
  expect(ok([{ ...MULTI, default: ['z'] }])).toEqual({ ok: false, reason: 'panel.json setting lanes default must be a list of its choices' })
  expect(ok([{ ...MULTI, default: ['a', 'a'] }])).toMatchObject({ ok: false })
})

test('a pick needs two or more choices, each plain text, or the name of a list to fill them from; a tick takes none', () => {
  expect(ok([{ ...SORT, choices: undefined }])).toEqual({ ok: false, reason: 'panel.json setting planSort needs its choices, or the name of a list to fill them from, and not both' })
  expect(ok([{ ...SORT, choicesFrom: 'panels' }])).toMatchObject({ ok: false })
  expect(ok([{ ...SORT, choices: ['created'] }])).toEqual({ ok: false, reason: 'panel.json setting planSort needs 2 to 12 choices' })
  expect(ok([{ ...SORT, choices: ['created', 3] }])).toEqual({ ok: false, reason: 'panel.json setting planSort choices must each be text of 1 to 40 characters' })
  expect(ok([{ ...SORT, choices: ['created', 'created'] }])).toEqual({ ok: false, reason: 'panel.json setting planSort choices must not repeat' })
  expect(ok([{ ...FROM, choicesFrom: 'anything' }])).toEqual({ ok: false, reason: 'panel.json setting market choicesFrom must be one of installed-marketplaces, panels' })
  expect(ok([{ ...LIVE, choices: ['a', 'b'] }])).toEqual({ ok: false, reason: 'panel.json setting liveChecks has choices but is not a choice' })
})

test('a key must be plain and used once, a title is 1 to 60 characters, and no other field is allowed', () => {
  expect(ok([{ ...LIVE, key: 'live checks' }])).toEqual({ ok: false, reason: 'panel.json setting key must be letters and digits, starting with a letter' })
  expect(ok([{ ...LIVE, key: 'a.b' }])).toMatchObject({ ok: false })
  expect(ok([LIVE, LIVE])).toEqual({ ok: false, reason: 'panel.json settings name liveChecks twice' })
  expect(ok([{ ...LIVE, title: '' }])).toEqual({ ok: false, reason: 'panel.json setting liveChecks title must be 1 to 60 characters' })
  expect(ok([{ ...LIVE, description: 'x'.repeat(401) }])).toEqual({ ok: false, reason: 'panel.json setting liveChecks description must be at most 400 characters' })
  expect(ok([{ ...LIVE, sticky: true }])).toEqual({ ok: false, reason: 'panel.json setting liveChecks has an unknown key: sticky' })
  expect(ok(['liveChecks'])).toEqual({ ok: false, reason: 'panel.json settings must each be an object' })
})

test('panel.json takes settings from contract 6, never in an extra panel, and says why when it does not', () => {
  const base = { id: 'p', title: 'P', contractVersion: 6, requiredState: [], sourceMarketplace: 'm', settings: ALL }
  expect(checkPanelJson(base)).toEqual({ ok: true, panel: base })
  expect(checkPanelJson({ ...base, contractVersion: 5 })).toEqual({ ok: false, reason: 'panel.json settings came with panel contract 6: contractVersion must be 6 or more' })
  expect(checkPanelJson({ ...base, contractVersion: 6 }, 'p')).toEqual({ ok: false, reason: 'panels/p.json settings belong in panel.json, the first panel' })
  expect(checkPanelJson({ ...base, settings: [{ ...LIVE, default: undefined }] })).toEqual({ ok: false, reason: 'panel.json setting liveChecks has no default' })
})

test('the rows are the declarations under the plugin, with the stored value where it is valid and the default elsewhere', () => {
  const rows = guestRows('demo', ALL, { 'demo.liveChecks': false, 'demo.planSort': 'oldest', 'demo.board': 'this-repo', 'demo.limit': '16', 'demo.lanes': ['b', 'c'], 'other.board': 'no' })
  expect(rows.map(r => [r.key, r.kind, r.value])).toEqual([
    ['demo.liveChecks', 'boolean', false],
    ['demo.planSort', 'choice', 'created'],
    ['demo.board', 'choice', 'this-repo'],
    ['demo.limit', 'choice', '16'],
    ['demo.lanes', 'multichoice', ['b', 'c']],
  ])
  expect(rows[0]).toMatchObject({ label: 'Live checks', description: 'Run git and gh.', provider: { plugin: 'demo' }, isLocked: false })
  expect(rows[1]?.options).toEqual(['created', 'edited'])
  expect(rows[4]?.options).toEqual(['a', 'b', 'c'])
  expect(rows[0]).not.toHaveProperty('options')
  expect(guestRows('demo', ALL, undefined).map(r => r.value)).toEqual([true, 'created', 'newest', '8', ['a']])
})

test('a stored list in the wrong shape, order or length is read in the list order, or falls back to the default', () => {
  const one = (stored: unknown) => guestRows('demo', [MULTI], { 'demo.lanes': stored })[0]?.value
  expect(one(['c', 'a'])).toEqual(['a', 'c'])
  expect(one('b, c')).toEqual(['b', 'c'])
  expect(one([])).toEqual([])
  expect(one(['z'])).toEqual(['a'])
  expect(one(7)).toEqual(['a'])
})

test('a list named for the Dashboard to fill is filled from what it knows, and a stored value that is not in it falls back', () => {
  const sources = { 'installed-marketplaces': ['alpha', 'beta'], panels: ['sessions'] }
  expect(optionsOf(FROM, sources)).toEqual(['alpha', 'beta'])
  expect(optionsOf(FROM)).toEqual([])
  expect(optionsOf(BOARD, sources)).toEqual(['newest', 'this-repo'])
  const row = guestRows('demo', [FROM], { 'demo.market': 'beta' }, sources)[0]
  expect(row).toMatchObject({ value: 'beta', options: ['alpha', 'beta'] })
  expect(guestRows('demo', [FROM], { 'demo.market': 'gone' }, sources)[0]?.value).toBe('auto')
})

test('details and takesEffect are optional text, kept on the rows for the info mark, and held to their limits', () => {
  const full = { ...LIVE, details: 'Lets the plan panel ask git and gh.', takesEffect: 'next turn' }
  expect(ok([full])).toEqual({ ok: true, settings: [full] })
  expect(guestRows('demo', [full], undefined)[0]).toMatchObject({ details: 'Lets the plan panel ask git and gh.', takesEffect: 'next turn' })
  expect(guestRows('demo', [LIVE], undefined)[0]).not.toHaveProperty('details')
  expect(ok([{ ...LIVE, details: '' }])).toEqual({ ok: false, reason: 'panel.json setting liveChecks details must be 1 to 600 characters' })
  expect(ok([{ ...LIVE, details: 'x'.repeat(601) }])).toMatchObject({ ok: false })
  expect(ok([{ ...LIVE, takesEffect: 'y'.repeat(81) }])).toEqual({ ok: false, reason: 'panel.json setting liveChecks takesEffect must be 1 to 80 characters' })
  expect(ok([{ ...LIVE, takesEffect: 5 }])).toMatchObject({ ok: false })
})

test('guestKeys lists every key a guest declares as <plugin>.<key>', () => {
  expect([...guestKeys([{ plugin: 'demo', settings: [LIVE, BOARD] }, { plugin: 'two', settings: [LIMIT] }])].sort()).toEqual(['demo.board', 'demo.liveChecks', 'two.limit'])
})

test('a set keeps what is stored, checks the value against the declaration, and refuses what is not declared', () => {
  const decls = [{ plugin: 'demo', settings: ALL }]
  expect(applyGuestSet({ keep: 1 }, decls, 'demo.liveChecks', false)).toEqual({ values: { keep: 1, 'demo.liveChecks': false } })
  expect(applyGuestSet({}, decls, 'demo.planSort', 'edited')).toEqual({ values: { 'demo.planSort': 'edited' } })
  expect(applyGuestSet({}, decls, 'demo.limit', '16')).toEqual({ values: { 'demo.limit': '16' } })
  expect(applyGuestSet({}, decls, 'demo.lanes', ['c', 'a'])).toEqual({ values: { 'demo.lanes': ['a', 'c'] } })
  expect(applyGuestSet({}, decls, 'demo.planSort', 'oldest')).toEqual({ deny: 'use one of created, edited' })
  expect(applyGuestSet({}, decls, 'demo.liveChecks', 'maybe')).toEqual({ deny: 'use on or off' })
  expect(applyGuestSet({}, decls, 'demo.limit', 'lots')).toEqual({ deny: 'use one of 4, 8, 16' })
  expect(applyGuestSet({}, decls, 'demo.board', '~/typed/path')).toEqual({ deny: 'use one of newest, this-repo' })
  expect(applyGuestSet({}, decls, 'demo.lanes', ['z'])).toEqual({ deny: 'use some of a, b, c' })
  expect(applyGuestSet({}, decls, 'demo.nothing', 'x')).toEqual({ deny: 'not a setting of that plugin' })
  expect(applyGuestSet({}, decls, 'ghost.liveChecks', true)).toEqual({ deny: 'not a setting of that plugin' })
})

const OLD = JSON.stringify({ pluginConfigs: { 'demo@mkt': { options: { liveChecks: 'off', planSort: 'edited', board: '', limit: '16' } }, demo: { options: { board: 'this-repo' } }, other: { options: { board: 'no' } } } })

test('the old userConfig values are carried over once: the install marketplace over the bare entry, each checked, on and off turned into a toggle, an empty one left as the default', () => {
  expect(migratedGuest(OLD, 'demo', ALL)).toEqual({ values: { 'demo.liveChecks': false, 'demo.planSort': 'edited', 'demo.board': 'this-repo', 'demo.limit': '16' }, notes: [] })
})

test('an old value that is not one of the choices falls back to the default and says so in plain words', () => {
  const typed = JSON.stringify({ pluginConfigs: { demo: { options: { board: '~/Projects/x/board.md', planSort: 'oldest', liveChecks: 'maybe' } } } })
  const got = migratedGuest(typed, 'demo', ALL)
  expect(got.values).toEqual({})
  expect(got.notes).toEqual([
    'demo: the old Live checks value "maybe" is not one of the choices, so it is set to true',
    'demo: the old Order value "oldest" is not one of the choices, so it is set to created',
    'demo: the old Board value "~/Projects/x/board.md" is not one of the choices, so it is set to newest',
  ])
})

test('no old settings, or a plugin that has none, is nothing', () => {
  expect(migratedGuest('not json', 'demo', ALL)).toEqual({ values: {}, notes: [] })
  expect(migratedGuest('{}', 'demo', ALL)).toEqual({ values: {}, notes: [] })
  expect(migratedGuest(OLD, 'absent', ALL)).toEqual({ values: {}, notes: [] })
})

const decl = (plugin: string, extra: Record<string, unknown> = {}, panel?: string) => ({
  plugin,
  ...(panel === undefined ? {} : { panel }),
  result: { ok: true as const, panel: { contractVersion: 6, settings: [LIVE], ...extra } },
})

test('only a first panel that declares settings, on a kit and a Dashboard that can carry them, has settings shown', () => {
  expect(guestDeclsOf([decl('demo'), decl('two', { settings: [BOARD] })], 6, 6)).toEqual([{ plugin: 'demo', settings: [LIVE] }, { plugin: 'two', settings: [BOARD] }])
  expect(guestDeclsOf([decl('demo', { settings: undefined }), decl('empty', { settings: [] }), decl('extra', {}, 'second'), { plugin: 'bad', result: { ok: false as const } }], 6, 6)).toEqual([])
  expect(guestDeclsOf([decl('demo')], 5, 6)).toEqual([])
  expect(guestDeclsOf([decl('demo', { contractVersion: 7 })], 7, 6)).toEqual([])
})

test('a plugin name that is not a plain installed name, or a plugin declared twice, gets one set of settings at most', () => {
  expect(guestDeclsOf([decl('demo (unverified: /x)'), decl('a/b')], 6, 6)).toEqual([])
  expect(guestDeclsOf([decl('demo'), decl('demo')], 6, 6)).toEqual([{ plugin: 'demo', settings: [LIVE] }])
})
