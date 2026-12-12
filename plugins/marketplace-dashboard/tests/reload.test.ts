import { expect, test } from 'claude-code/testing'

import { canReload, parsePaneIds, reloadPlan, reloadResult, tmuxReloadArgvs } from '../hooks/open-session'

// Reload plugins (0.12.0): which runs a press makes, and what it says after.
const base = { kind: 'interactive', where: 'tab', tmux: '', tty: 'ttys200', name: 'checkout-health · 822bc062', label: 'checkout-health', cwd: '/r', jobId: '', app: 'ghostty', status: 'idle' }

test('only an idle session is typed into; busy, waiting and an unknown state are refused', () => {
  expect(reloadPlan(base, {}).kind).toBe('id')
  expect(reloadPlan({ ...base, status: 'busy' }, {})).toEqual({ kind: 'none', why: 'it is busy. Press again when it is idle' })
  expect(reloadPlan({ ...base, status: 'waiting' }, {}).kind).toBe('none')
  expect(reloadPlan({ ...base, status: '' }, {})).toEqual({ kind: 'none', why: 'its state is not known, so it may not be ready for typing' })
})

test('Ghostty is found by the tty, never by a name, label or folder (0.46.0), so a short or missing name no longer matters', () => {
  expect(reloadPlan(base, {})).toEqual({ kind: 'id', app: 'ghostty', tty: 'ttys200', say: 'checkout-health' })
  expect(reloadPlan({ ...base, name: '' }, {}).kind).toBe('id')
  expect(reloadPlan({ ...base, name: '42' }, {}).kind).toBe('id')
  expect(reloadPlan({ ...base, tty: '' }, {}).kind).toBe('none')
})

test('tmux types to the pane found by tty, held to %N; no pane is refused', () => {
  const t = { ...base, where: 'tmux', tmux: 'sat-d2', tty: 'ttys023' }
  expect(reloadPlan(t, parsePaneIds('/dev/ttys023 %12\n'))).toEqual({ kind: 'tmux', say: 'tmux session sat-d2', argvs: tmuxReloadArgvs('%12') })
  expect(reloadPlan(t, {}).kind).toBe('none')
  expect(parsePaneIds('/dev/ttys023 12\n/dev/ttys024 %3;rm\n')).toEqual({})
  expect(tmuxReloadArgvs('%1 -x')).toEqual([])
})

test('Terminal by device, a background session and another app are refused, and only tab and tmux get the button', () => {
  const p = reloadPlan({ ...base, app: 'terminal' }, {})
  expect(p.kind === 'osa' && p.argv.slice(-3)).toEqual(['--', '/dev/ttys200', 'reload'])
  expect(reloadPlan({ ...base, where: 'bg', tty: '' }, {}).kind).toBe('none')
  expect(reloadPlan({ ...base, app: 'iTerm' }, {}).kind).toBe('none')
  expect([canReload('tab'), canReload('tmux'), canReload('bg'), canReload('')]).toEqual([true, true, false, false])
})

test('the result: ok says typed, none types nothing, and a refusal points to Automation', () => {
  const osa = { kind: 'osa' as const, say: 'w', app: 'terminal' as const }
  expect(reloadResult(osa, { exitCode: 0, stdout: 'ok\n', stderr: '' })).toEqual({ ok: true, text: 'Typed /reload-plugins into w' })
  expect(reloadResult(osa, { exitCode: 0, stdout: 'none\n', stderr: '' }).text).toContain('No Terminal tab found for w')
  const byId = { kind: 'id' as const, say: 'w', app: 'ghostty' as const }
  expect(reloadResult(byId, { exitCode: 0, stdout: 'ok\n', stderr: '' })).toEqual({ ok: true, text: 'Typed /reload-plugins into w' })
  expect(reloadResult(byId, { exitCode: 0, stdout: 'none\n', stderr: '' }).text).toBe('Its Ghostty tab closed before /reload-plugins could be typed into w')
  expect(reloadResult(osa, { exitCode: 1, stdout: '', stderr: 'Not authorized (-1743)' }).text).toContain('Automation')
  expect(reloadResult({ kind: 'tmux', say: 't' }, 'nostart').ok).toBe(false)
})
