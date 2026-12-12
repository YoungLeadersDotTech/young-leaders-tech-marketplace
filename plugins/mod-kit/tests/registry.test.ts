import { expect, test } from 'claude-code/testing'

import { PANEL_CONTRACT, checkCall, checkPlanLoaded, checkSettingsCall, checkTouch, keyFor, kitVersion } from '../hooks/registry'

// Eval ADV-001 / MOD-1-001: the kit checks each call's shape before storing
// it, so a malformed or two-argument call can never freeze the host.

test('a well-formed setPanel call passes', () => {
  expect(checkCall({ id: 'hello', view: {}, plugin: 'good-guest', root: '/a' })).toBeUndefined()
})

test('a call that is not one object, or has a bad id, plugin or root, is refused with a reason', () => {
  expect(checkCall('hello')).toBe('mod-kit: setPanel takes one object, { id, view, plugin, root }')
  expect(checkCall({ view: {} })).toBe('mod-kit: panel id must be lowercase letters, digits and hyphens')
  expect(checkCall({ id: 'Bad Id' })).toBe('mod-kit: panel id must be lowercase letters, digits and hyphens')
  expect(checkCall({ id: 'ok', plugin: 3 })).toBe('mod-kit: plugin and root must be text when given')
})

test('the registry key is plugin and id; a second folder claiming them gets its own key', () => {
  expect(keyFor({}, { id: 'hello', plugin: 'good-guest', root: '/a' })).toBe('good-guest:hello')
  const held = { 'good-guest:hello': { id: 'hello', plugin: 'good-guest', root: '/a' } }
  expect(keyFor(held, { id: 'hello', plugin: 'good-guest', root: '/b' })).toBe('good-guest@/b:hello')
})

// T-05-00 (eval Should Fix): the kit's version comes from one pure function,
// so the version noun and the Mod check info line read plugin.json the same way.
test('kitVersion gives a semver version from plugin.json text, or empty', () => {
  expect(kitVersion('{"name":"mod-kit","version":"0.3.0"}')).toBe('0.3.0')
  expect(kitVersion('{"version":"1.2.3-beta.1"}')).toBe('1.2.3-beta.1')
  expect(kitVersion('{"version":"0.3.0\\u001b[2J"}')).toBe('')
  expect(kitVersion('{"version":3}')).toBe('')
  expect(kitVersion('{"version":"' + '1'.repeat(41) + '.0.0"}')).toBe('')
  expect(kitVersion('not json')).toBe('')
  expect(kitVersion('[]')).toBe('')
  expect(kitVersion('null')).toBe('')
})

// T-05b-02a (D-13): a guest says "just used" with $.modKit.touch({ plugin, root }),
// for hooks and anything Claude Code does not report. It is panel contract 2.
test('the panel contract is 8 now that a node can carry small links, a view and an Open in terminal button', () => {
  expect(PANEL_CONTRACT).toBe(8)
})

// Contract 6: a guest declares its settings in panel.json, the Dashboard keeps and edits them, and the guest reads its own
// through $.modKit.settings({ plugin }) as plain data. The kit only checks the shape of the call.
test('a settings call is one object naming the plugin; anything else is refused with a reason', () => {
  expect(checkSettingsCall({ plugin: 'good-guest' })).toBeUndefined()
  expect(checkSettingsCall('good-guest')).toBe('mod-kit: settings takes one object, { plugin }')
  expect(checkSettingsCall(undefined)).toBe('mod-kit: settings takes one object, { plugin }')
  expect(checkSettingsCall({})).toBe('mod-kit: settings needs the plugin name, lowercase letters, digits and hyphens')
  expect(checkSettingsCall({ plugin: 'Bad Name' })).toBe('mod-kit: settings needs the plugin name, lowercase letters, digits and hyphens')
  expect(checkSettingsCall({ plugin: 'a.b' })).toBe('mod-kit: settings needs the plugin name, lowercase letters, digits and hyphens')
})

// T-13-21 (contract 4, plan decision D-22): a plugin may ship more than one panel, each declared in its own
// panels/<id>.json beside panel.json. The registry already keys an entry by plugin AND panel id, so a second panel of
// one plugin needs no new call: it is a second setPanel with its own id. touch() credits the plugin, as it always has,
// so it moves every panel the plugin has and takes no panel id.
test('two panels of one plugin are two entries, each keyed by plugin and its own id', () => {
  expect(keyFor({}, { id: 'projects', plugin: 'work', root: '/a' })).toBe('work:projects')
  const held = { 'work:projects': { id: 'projects', plugin: 'work', root: '/a' } }
  // A second panel of the same plugin from the same folder is its own entry, never a replacement of the first.
  expect(keyFor(held, { id: 'meetings', plugin: 'work', root: '/a' })).toBe('work:meetings')
  // And a second folder claiming either id gets a key of its own for that id alone.
  expect(keyFor(held, { id: 'projects', plugin: 'work', root: '/b' })).toBe('work@/b:projects')
  expect(keyFor({ ...held, 'work:meetings': { id: 'meetings', plugin: 'work', root: '/a' } }, { id: 'meetings', plugin: 'work', root: '/b' })).toBe('work@/b:meetings')
})

test('touch stays a plugin-level signal: its shape is unchanged, and a panel id is not part of it', () => {
  expect(checkTouch({ plugin: 'work', root: '/a' })).toBeUndefined()
  expect(checkTouch({ plugin: 'work' })).toBeUndefined()
  expect(checkTouch({ plugin: 'work/meetings' })).toBe('mod-kit: touch needs the plugin name, lowercase letters, digits and hyphens')
})

test('a touch names its plugin and may name its root; anything else is refused with a reason', () => {
  expect(checkTouch({ plugin: 'good-guest', root: '/a' })).toBeUndefined()
  expect(checkTouch({ plugin: 'good-guest' })).toBeUndefined()
  expect(checkTouch('good-guest')).toBe('mod-kit: touch takes one object, { plugin, root }')
  expect(checkTouch({ root: '/a' })).toBe('mod-kit: touch needs the plugin name, lowercase letters, digits and hyphens')
  expect(checkTouch({ plugin: 'Bad Name' })).toBe('mod-kit: touch needs the plugin name, lowercase letters, digits and hyphens')
  expect(checkTouch({ plugin: 'ok', root: 4 })).toBe('mod-kit: root must be text when given')
})

// T-B154-03 (panel contract 3): after --resume a guest says "No plan" until the first turn ends, because only
// the host knows when it has read the plan. The host says so with $.modKit.planLoaded({ slug }) once it has,
// and a guest that shows plan-dependent content hooks on('modKit.planLoaded') and refreshes. The kit stores
// nothing and only checks the shape; a guest written for contract 1 or 2 never sees the event and still runs.
test('a planLoaded call is one object that may name the plan; anything else is refused with a reason', () => {
  expect(checkPlanLoaded({})).toBeUndefined()
  expect(checkPlanLoaded({ slug: 'marketplace-dashboard--2026-11-06' })).toBeUndefined()
  expect(checkPlanLoaded({ slug: '' })).toBeUndefined()
  expect(checkPlanLoaded('a-plan')).toBe('mod-kit: planLoaded takes one object, { slug }')
  expect(checkPlanLoaded(undefined)).toBe('mod-kit: planLoaded takes one object, { slug }')
  expect(checkPlanLoaded({ slug: 5 })).toBe('mod-kit: planLoaded slug must be text when given')
  expect(checkPlanLoaded({ slug: 'x'.repeat(200) })).toBe('mod-kit: planLoaded slug is too long')
  expect(checkPlanLoaded({ slug: 'a\nb' })).toBe('mod-kit: planLoaded slug is not a plain folder name')
  // A slug that is a path step is refused: a guest may build a path from it.
  expect(checkPlanLoaded({ slug: '..' })).toBe('mod-kit: planLoaded slug is not a plain folder name')
  expect(checkPlanLoaded({ slug: '.' })).toBe('mod-kit: planLoaded slug is not a plain folder name')
  expect(checkPlanLoaded({ slug: '.hidden' })).toBe('mod-kit: planLoaded slug is not a plain folder name')
})
