import { expect, test } from 'claude-code/testing'

import { consentKey, decide, homeMarketplaces, installMarketplace, isShown, parseHomeSetting } from '../hooks/consent'

test('the install marketplace comes from the install record: the entry at this root, else the only one', () => {
  const rec = (o: Record<string, { installPath: string }[]>) => JSON.stringify({ version: 2, plugins: o })
  expect(installMarketplace(rec({ 'dash@shop': [{ installPath: '/c/shop/dash/1' }], 'other@shop': [] }), 'dash', '/anywhere')).toBe('shop')
  expect(installMarketplace(rec({ 'dash@a': [{ installPath: '/c/a' }], 'dash@b': [{ installPath: '/c/b' }] }), 'dash', '/c/b')).toBe('b')
  expect(installMarketplace(rec({ 'dash@a': [{ installPath: '/c/a' }], 'dash@b': [{ installPath: '/c/b' }] }), 'dash', '/c/z')).toBeUndefined()
  expect(installMarketplace(rec({ 'dash@../x': [] }), 'dash', '/c')).toBeUndefined()
  expect(installMarketplace('not json', 'dash', '/c')).toBeUndefined()
  expect(installMarketplace(rec({}), 'dash', '/c')).toBeUndefined()
})

// T-03-05a: display consent. A third-party panel asks "Show panel from
// <plugin>?" once; the answer is stored per plugin and marketplace and asked
// again if the marketplace changes; with nobody to answer, it is hidden.
// T-12-37 (decision 10): home is the marketplace the Dashboard was installed from (its install record), plus any
// marketplace named in the homeMarketplaces setting. No marketplace name is written in the Dashboard.
const HOME = 'made-up-home'

test('a panel from the dashboard\'s own marketplace shows without asking', () => {
  expect(decide(undefined, HOME, HOME)).toBe('show')
  expect(decide(undefined, HOME, [HOME])).toBe('show')
})

test('home is the install record\'s marketplace plus the setting\'s, and nothing else', () => {
  expect(homeMarketplaces(HOME, '')).toEqual([HOME])
  expect(homeMarketplaces(HOME, 'second-shop')).toEqual([HOME, 'second-shop'])
  expect(homeMarketplaces(HOME, ' second-shop , third ,second-shop')).toEqual([HOME, 'second-shop', 'third'])
  // A --plugin-dir copy has no install record: only the setting counts.
  expect(homeMarketplaces(undefined, 'second-shop')).toEqual(['second-shop'])
  expect(homeMarketplaces(undefined, '')).toEqual([])
})

test('a machine with two marketplaces adds the second in the setting, and its panels then show without asking', () => {
  const homes = homeMarketplaces(HOME, 'second-shop')
  expect(decide(undefined, 'second-shop', homes)).toBe('show')
  expect(decide('hide', 'second-shop', homes)).toBe('show')
  expect(decide(undefined, 'someone-else', homes)).toBe('ask')
  // Without the setting the same panel asks.
  expect(decide(undefined, 'second-shop', homeMarketplaces(HOME, ''))).toBe('ask')
})

test('the setting takes only marketplace names: anything else is dropped', () => {
  expect(parseHomeSetting('a-b, ../x, , bad name, ok_1, x@y')).toEqual(['a-b', 'ok_1'])
  expect(parseHomeSetting(undefined)).toEqual([])
  expect(parseHomeSetting(7)).toEqual([])
})

test('a third-party panel with no answer yet asks, and is not shown while it asks', () => {
  expect(decide(undefined, 'someone-else', HOME)).toBe('ask')
  expect(isShown('ask')).toBe(false)
})

test('once answered, the answer stands and nothing is asked again', () => {
  expect(decide('show', 'someone-else', HOME)).toBe('show')
  expect(decide('hide', 'someone-else', HOME)).toBe('hidden')
  expect(isShown('hidden')).toBe(false)
})

test('the answer is kept per plugin and marketplace, so a new marketplace asks again', () => {
  expect(consentKey('sample-panel', 'someone-else')).toBe('consent:sample-panel@someone-else')
  expect(consentKey('sample-panel', 'another')).not.toBe(consentKey('sample-panel', 'someone-else'))
  expect(consentKey('other-panel', 'someone-else')).not.toBe(consentKey('sample-panel', 'someone-else'))
})

test('a plugin with no known marketplace (a --plugin-dir copy) counts as local, a third party', () => {
  expect(consentKey('good-guest', undefined)).toBe('consent:good-guest@local')
  expect(decide(undefined, undefined, HOME)).toBe('ask')
  expect(decide(undefined, undefined, [])).toBe('ask')
})

test('a stored value that is not an answer counts as no answer', () => {
  expect(decide('maybe', 'someone-else', HOME)).toBe('ask')
})

// T-12-44 (2026-12-12): "Show panels from these marketplaces". A marketplace unticked there has its panels not shown at all:
// no question, whatever the person answered before, and home marketplaces too.
test('a panel from an unticked marketplace is off: it does not ask, and an earlier Show or home does not bring it back', () => {
  expect(decide(undefined, 'someone-else', HOME, ['someone-else'])).toBe('off')
  expect(decide('show', 'someone-else', HOME, ['someone-else'])).toBe('off')
  expect(decide('hide', 'someone-else', HOME, ['someone-else'])).toBe('off')
  expect(decide(undefined, HOME, HOME, [HOME])).toBe('off')
  expect(isShown('off')).toBe(false)
})

test('a marketplace that is not unticked behaves as before, and no list at all changes nothing', () => {
  expect(decide(undefined, HOME, HOME, ['someone-else'])).toBe('show')
  expect(decide(undefined, 'third', HOME, ['someone-else'])).toBe('ask')
  expect(decide('show', 'third', HOME, [])).toBe('show')
  expect(decide('hide', 'third', HOME)).toBe('hidden')
  // A panel with no marketplace (a --plugin-dir copy) is not any marketplace's, so no marketplace tick can turn it off.
  expect(decide(undefined, undefined, HOME, ['someone-else'])).toBe('ask')
})
