import { expect, test } from 'claude-code/testing'
import { placementNote } from '../hooks/placement'

test('under 110 columns the Dashboard shows along the bottom, and the note says what width opens it at the side', () => {
  expect(placementNote(94)).toBe('Your terminal is 94 columns wide, so the Dashboard shows along the bottom. Make it at least 144 wide to have it open at the side.')
  expect(placementNote(109)).toContain('along the bottom')
})

test('from 110 to 143 columns it opens at the side only when asked for', () => {
  expect(placementNote(110)).toBe('Your terminal is 110 columns wide, so the Dashboard opens at the side only when you ask for it. Make it at least 144 wide to have it open by itself.')
  expect(placementNote(143)).toContain('only when you ask for it')
})

test('from 144 columns, or when the width is not known, there is nothing to say', () => {
  expect(placementNote(144)).toBeUndefined()
  expect(placementNote(300)).toBeUndefined()
  expect(placementNote(undefined)).toBeUndefined()
  expect(placementNote(0)).toBeUndefined()
  expect(placementNote(Number.NaN)).toBeUndefined()
})

test('the note is plain: no pane-width jargon, no em dash', () => {
  for (const n of [60, 120]) expect(placementNote(n)).not.toMatch(/pane width|unasked|\u2014/i)
})
