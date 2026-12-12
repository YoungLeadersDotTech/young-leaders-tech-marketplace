import { expect, test } from 'claude-code/testing'

for (const surface of ['terminal', 'desktop'] as const) {
  test(`mod-kit loads and a session starts with it (${surface})`, async ($, on) => {
    on('session.start', (_, e) => ({ cwd: e.cwd }))
    const started = await $.session.start({ cwd: '/', surface, isInteractive: true })
    expect(started.cwd).toBe('/')
  })
}
