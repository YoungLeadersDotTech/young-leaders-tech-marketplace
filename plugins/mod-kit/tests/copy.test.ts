import { expect, test } from 'claude-code/testing'

import { copyMessage, statusBadge } from '../hooks/copy'

// T-05-KIT: CopyButton and StatusBadge, to copy into a mod (marketplace-dashboard
// carries a copy). The press itself is $.ui.copy; what the person is told is here.

test('a copy that took says what was copied', () => {
  expect(copyMessage('/flow-tools:continue-plan a', { isCopied: true })).toBe('Copied: /flow-tools:continue-plan a')
})

test('a copy that did not take says why, and still shows the text to copy by hand', () => {
  expect(copyMessage('/x', { isCopied: false, reason: 'no-clipboard' })).toBe('Could not copy (no-clipboard): /x')
})

test('a status badge is one mark per level and the level as its colour role', () => {
  expect(statusBadge('ok', 'done')).toEqual({ text: '✓ done', role: 'ok' })
  expect(statusBadge('fail', 'broken').role).toBe('fail')
  // The escape byte goes, so the rest prints as plain text.
  expect(statusBadge('warn', 'a\u001b[2Jb').text).toBe('! a[2Jb')
})
