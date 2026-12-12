import { expect, test } from 'claude-code/testing'

import { attentionLine, footerLine, sessionsHeading } from '../hooks/attention'

// T-12-18: one line at the top says what needs a look; the version and the key hint sit in a footer.
const s = (status: string, reload = '') => ({ status, reload })

test('the attention line names the plan, the sessions and what needs action, and leaves out zeros', () => {
  expect(attentionLine('marketplace-dashboard', [s('busy'), s('waiting'), s('idle', 'x')])).toBe('Plan marketplace-dashboard · 3 sessions · 1 waiting on you · 1 needs a reload')
  expect(attentionLine('p', [s('idle')])).toBe('Plan p · 1 session')
  expect(attentionLine(undefined, [s('idle', 'x'), s('idle', 'x'), s('busy')])).toBe('3 sessions · 2 need a reload')
  expect(attentionLine(undefined, [s('busy'), s('busy')])).toBe('2 sessions')
  expect(attentionLine(undefined, [])).toBe('')
  expect(attentionLine('p', [])).toBe('Plan p')
})

test('the Session control heading carries the counts that need a person, else the total as before', () => {
  // Review 2026-12-07: the heading says it counts every session, not only the rows shown under it.
  expect(sessionsHeading([s('waiting'), s('waiting'), s('busy'), s('idle')])).toBe('Session control (4): 2 waiting on you, 1 busy')
  expect(sessionsHeading([s('busy')])).toBe('Session control (1): 1 busy')
  // The short form a narrow heading falls back to.
  expect(sessionsHeading([s('waiting'), s('busy'), s('idle')], true, true)).toBe('Session control (3): 1 waiting, 1 busy')
  expect(sessionsHeading([s('idle'), s('idle')])).toBe('Session control (2)')
  expect(sessionsHeading([])).toBe('Session control')
  // Once the list has been read, an empty one says so.
  expect(sessionsHeading([], true)).toBe('Session control (0)')
})

test('the footer holds the versions and the key hint', () => {
  // T-11-16 (5): "open" means launching a file (Open in), so the tree's own press says expands or folds.
  expect(footerLine('marketplace-dashboard 0.21.0 · mod-kit 1.1.0')).toBe('marketplace-dashboard 0.21.0 · mod-kit 1.1.0 · ctrl+x Tab to focus; Tab or arrows move, Enter expands or folds')
  expect(footerLine('')).toBe('ctrl+x Tab to focus; Tab or arrows move, Enter expands or folds')
})

test('the heading counts a session running a shell command as busy', () => {
  const s = (status: string) => ({ status, reload: '' }) as never
  expect(sessionsHeading([s('shell'), s('idle')])).toBe('Session control (2): 1 busy')
})
