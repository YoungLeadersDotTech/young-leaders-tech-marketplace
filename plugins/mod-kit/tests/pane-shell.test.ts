import { expect, test } from 'claude-code/testing'

import { fallback, statusText } from '../hooks/pane-shell'

test('a placed pane clears the status line and raises no toast', () => {
  expect(fallback({ isPlaced: true }, 'Dashboard', 'x')).toEqual({ status: undefined })
})

test('a pane that could not be placed carries the summary and the engine\'s reason', () => {
  expect(fallback({ isPlaced: false, reason: 'terminal too narrow' }, 'Dashboard', 'Dashboard: 2 panels shown')).toEqual({
    status: 'Dashboard: 2 panels shown',
    toast: 'Dashboard pane could not be placed: terminal too narrow.',
  })
})

// Eval SEC-501: the status line is drawn raw, so text from a plan or a guest is cleaned and clipped.
for (const surface of ['terminal', 'desktop'] as const) {
  test(`status text loses control, C1 and bidi characters and is clipped to 200 (${surface})`, () => {
    expect(statusText('Plan: a\u001b[2Jb\u0007c‮d\u009be\nf')).toBe('Plan: a[2Jbcde f')
    const long = statusText('x'.repeat(500))
    expect([...long].length).toBe(200)
    expect(long.endsWith('…')).toBe(true)
    const fell = fallback({ isPlaced: false, reason: 'narrow\u001b]0;evil\u0007' }, 'Plan', 'Plan: \u001bslug')
    expect(fell).toEqual({ status: 'Plan: slug', toast: 'Plan pane could not be placed: narrow]0;evil.' })
  })
}
