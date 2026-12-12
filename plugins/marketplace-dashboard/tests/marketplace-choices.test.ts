import { expect, test } from 'claude-code/testing'
import { emptyListNote } from '../hooks/config-panel'
import { marketplaceChoices } from '../hooks/next-steps'

// 2026-12-11: the "Marketplaces to read and trust" setting offered only marketplaces that already had an installed plugin
// with a panel, so a marketplace that was added to Claude Code but had nothing installed from it could not be ticked, and on a new
// install the list was empty. It now offers every marketplace Claude Code knows about on this machine.

const known = { 'shop-a': { source: { source: 'github', repo: 'o/a' } }, 'shop-b': { source: { source: 'github', repo: 'o/b' } } }

test('every marketplace Claude Code has added is offered, even one with no installed plugin', () => {
  expect(marketplaceChoices(known, [])).toEqual(['shop-a', 'shop-b'])
})

test('a marketplace an installed plugin or panel came from is offered too, once, sorted', () => {
  expect(marketplaceChoices(known, ['shop-c', 'shop-a', undefined, ''])).toEqual(['shop-a', 'shop-b', 'shop-c'])
})

test('a missing, unreadable or odd known-marketplaces file gives only the installed ones, and never throws', () => {
  expect(marketplaceChoices(undefined, ['shop-a'])).toEqual(['shop-a'])
  expect(marketplaceChoices(null, [])).toEqual([])
  expect(marketplaceChoices('nope', ['shop-a'])).toEqual(['shop-a'])
  expect(marketplaceChoices([1, 2], [])).toEqual([])
})

test('a name that is not a plain marketplace name is dropped, so nothing odd is drawn or stored', () => {
  expect(marketplaceChoices({ 'bad name': {}, '../x': {}, ok: {} }, ['also bad!'])).toEqual(['ok'])
})

test("a list setting with no choices gets a plain note, and one with choices gets none", () => {
  expect(emptyListNote([])).toBe("nothing to tick yet")
  expect(emptyListNote(undefined)).toBe("nothing to tick yet")
  expect(emptyListNote(["shop-a"])).toBeUndefined()
})
