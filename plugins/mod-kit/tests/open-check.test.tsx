import { expect, test } from 'claude-code/testing'
import type { On } from 'claude-code'

const PANE = {
  plugin: 'mod-kit',
  component: 'Pane',
  requestId: 'mod-check',
  props: {
    title: 'Mod check',
    isFocused: false,
    bodyColumns: 60,
    placement: 'dock',
    scroll: { offset: 0, bodyRows: 20 },
    view: {},
  },
} as const

const SURFACES = ['terminal', 'desktop'] as const
// Mod check opens at session start only when openOnStart is on (0.8.0, off by default); these tests turn it on in the Dashboard's settings file.
const OPEN = { settings: { openOnStart: true } }

// Stand-ins for the engine; counts every $.ui.open so a test can see the
// skill open the pane.
const SETTINGS_FILE = '/h/.claude/marketplace-dashboard/settings.json'
function engine(on: On, { isPlaced = true, settings }: { isPlaced?: boolean; settings?: Record<string, unknown> } = {}) {
  const opened: string[] = []
  const said = { status: [] as (string | undefined)[], toast: [] as string[] }
  const ran = { isStdoutTruncated: false, isStderrTruncated: false }

  on('session.start', (_, e) => ({ cwd: e.cwd }))
  on('ui.open', (_, e) => {
    opened.push(e.id)
    return {
      value: isPlaced ? { isPlaced: true } : { isPlaced: false, reason: 'terminal too narrow' },
    }
  })
  on('ui.status', (_, e) => {
    said.status.push(e.text)
    return { value: undefined }
  })
  on('ui.toast', (_, e) => {
    said.toast.push(e.text)
    return { value: undefined }
  })
  on('clock.now', () => ({ value: 0 }))
  on('process.run', () => ({ value: { ...ran, exitCode: 0, stdout: '', stderr: '' } }))
  on('env.get', (_, e) => ({ value: e.name === 'HOME' ? '/h' : undefined }))
  on('fs.read', (_, e) => {
    if (e.path !== SETTINGS_FILE) return { value: '{"name":"mod-kit","version":"0.1.0"}' }
    if (!settings) throw new Error(`ENOENT: no such file ${e.path}`)
    return { value: JSON.stringify({ version: 1, values: settings }) }
  })
  on('tool.call', () => ({ result: {} }))
  on('prompt.submit', (_, e) => ({ text: e.text }))

  return Object.assign(opened, { said })
}

for (const surface of SURFACES) {
  const START = { cwd: '/', surface, isInteractive: true } as const

  // M1 (2026-12-10): the counters are for a person who asks for details, and never show an agent id.
  test(`subagent tool calls are counted, shown only on request, and never with an agent id (${surface})`, async ($, on) => {
    engine(on, OPEN)
    await $.session.start(START)

    await $.tool.call({ tool: 'Bash', command: 'ls' })
    await $.tool.call({ tool: 'Bash', command: 'ls', agentId: 'a1' })

    const ui = await $.ui.mount({ ...PANE, surface })
    expect(await ui.find({ type: 'Text', text: /Subagent tool calls/ })).toBeUndefined()
    await ui.press({ key: 'details:toggle' })
    expect((await ui.find({ type: 'Text', text: /Subagent tool calls/ }))?.text).toBe('  Subagent tool calls seen: 1')
    expect(await ui.find({ type: 'Text', text: /a1|last agent/ })).toBeUndefined()
    await ui.press({ key: 'details:toggle' })
    expect(await ui.find({ type: 'Text', text: /Subagent tool calls/ })).toBeUndefined()
    await ui.unmount()
  })

  test(`the pane never names a removed command (${surface})`, async ($, on) => {
    engine(on, OPEN)
    await $.session.start(START)
    const ui = await $.ui.mount({ ...PANE, surface })
    expect(await ui.find({ type: 'Text', text: /mod-doctor/ })).toBeUndefined()
    await ui.unmount()
  })

  test(`a too-narrow terminal still says so in the status line and a toast (${surface})`, async ($, on) => {
    const opened = engine(on, { ...OPEN, isPlaced: false })
    await $.session.start(START)
    expect(opened.said.status.at(-1)).toBe('Mod check: 3 pass, 0 fail')
    expect(opened.said.toast.at(-1)).toBe('Mod check: 3 pass, 0 fail. Pane could not be placed: terminal too narrow.')
  })
}
