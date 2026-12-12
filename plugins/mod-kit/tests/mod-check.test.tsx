import { expect, test } from 'claude-code/testing'
import type { On } from 'claude-code'

import { PALETTES } from '../hooks/theme'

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

// Nothing sits beneath the plugin: these hooks stand for the engine.
// git works, gh is not logged in, the plugin's own manifest reads. A test can
// change gh's state or whether the pane is placed between calls.
type GhState = 'loggedOut' | 'loggedIn' | 'missing' | 'slow' | 'held'

// `settings`: what the Dashboard's settings file holds; none is no Dashboard, so mod-kit runs on its defaults.
const SETTINGS_FILE = '/h/.claude/marketplace-dashboard/settings.json'
function engine(on: On, { isPlaced = true, settings }: { isPlaced?: boolean; settings?: Record<string, unknown> } = {}) {
  const gh = { state: 'loggedOut' as GhState, isHeld: false, release: (_exitCode = 0) => {} }
  const pane = { isPlaced }
  const clock = { now: 0 }
  const store = new Map<string, unknown>()
  const said = { status: [] as (string | undefined)[], toast: [] as string[], order: [] as string[] }

  on('session.start', (_, e) => ({ cwd: e.cwd }))
  on('ui.open', () => (said.order.push('open'), {
    value: pane.isPlaced ? { isPlaced: true } : { isPlaced: false, reason: 'terminal too narrow' },
  }))
  on('clock.now', () => ({ value: clock.now }))
  on('ui.status', (_, e) => {
    said.status.push(e.text)
    return { value: undefined }
  })
  on('ui.toast', (_, e) => {
    said.toast.push(e.text)
    return { value: undefined }
  })
  on('store.get', (_, e) => ({ value: store.get(e.key) }))
  on('store.set', (_, e) => {
    store.set(e.key, e.value)
    return { value: undefined }
  })
  const ran = { isStdoutTruncated: false, isStderrTruncated: false }
  on('process.run', (_, e) => {
    said.order.push(`run ${e.argv[0]}`)
    if (e.argv[0] === 'gh' && gh.state === 'missing') throw new Error('spawn gh ENOENT')
    if (e.argv[0] === 'gh' && gh.state === 'held') {
      // Answers only when the test releases it, so a test can look at the pane mid-check.
      gh.isHeld = true
      return new Promise(resolve => {
        gh.release = (exitCode = 0) => resolve({ value: { ...ran, exitCode, stdout: '', stderr: '' } })
      })
    }
    if (e.argv[0] === 'gh' && gh.state === 'slow') {
      clock.now += 5000
      throw new Error('still running at the timeout')
    }
    return {
      value:
        e.argv[0] === 'git' || gh.state === 'loggedIn'
          ? { ...ran, exitCode: 0, stdout: 'git version 2.47.0', stderr: '' }
          : { ...ran, exitCode: 1, stdout: '', stderr: 'You are not logged into any GitHub hosts.' },
    }
  })
  on('env.get', (_, e) => ({ value: e.name === 'HOME' ? '/h' : undefined }))
  on('fs.read', (_, e) => {
    if (e.path !== SETTINGS_FILE) return { value: '{"name":"mod-kit","version":"0.1.0"}' }
    if (!settings) throw new Error(`ENOENT: no such file ${e.path}`)
    return { value: JSON.stringify({ version: 1, values: settings }) }
  })
  on('tool.call', () => ({ result: {} }))
  on('prompt.submit', (_, e) => ({ text: e.text }))

  return Object.assign(said, { gh, pane })
}

for (const surface of SURFACES) {
  const START = { cwd: '/', surface, isInteractive: true } as const

  test(`Mod check shows only real checks as pass or fail, with info lines (${surface})`, async ($, on) => {
    engine(on, OPEN)
    await $.session.start(START)
    const ui = await $.ui.mount({ ...PANE, surface })

    expect((await ui.find({ type: 'Text', text: /loaded/ }))?.text).toBe('mod-kit 0.1.0 loaded')
    expect((await ui.find({ type: 'Text', text: /git/ }))?.text).toBe('  ✓ git')
    expect((await ui.find({ type: 'Text', text: /gh/ }))?.text).toBe('  ✗ gh (not logged in)')
    expect((await ui.find({ type: 'Text', text: /Can read files/ }))?.text).toBe('  ✓ Can read files')
    // M1: no jargon line about the pane width, and no debug counters unless the person asks for details.
    expect(await ui.find({ type: 'Text', text: /Pane width|columns for the pane/ })).toBeUndefined()
    expect(await ui.find({ type: 'Text', text: /Loads this session|Subagent tool calls/ })).toBeUndefined()
    // The pane design pattern: a failed row says what to do next, and nothing runs past the pane.
    expect((await ui.find({ type: 'Text', text: /Fix each/ }))?.text).toBe(
      '  Fix each ✗ row (see the mod-kit README, Mod check).',
    )
    const drawn = await ui.findAll({ type: 'Text' })
    expect(drawn.every(line => (line.text ?? '').length <= 60)).toBe(true)
    expect(drawn.every(line => /^(| {2}| {4})\S/.test(line.text ?? ''))).toBe(true)
    await ui.press({ key: 'details:toggle' })
    expect((await ui.find({ type: 'Text', text: /Loads this session/ }))?.text).toBe('  Loads this session: 1')
    expect(await ui.find({ type: 'Text', text: /Mod loaded|Pane placed/ })).toBeUndefined()
    await ui.unmount()
  })

  test(`at 62 columns, the owner's pane, no drawn line is wider than the pane (${surface})`, async ($, on) => {
    engine(on, OPEN)
    await $.session.start(START)
    const ui = await $.ui.mount({ ...PANE, props: { ...PANE.props, bodyColumns: 62 }, surface })
    const drawn = await ui.findAll({ type: 'Text' })
    expect(drawn.length).toBeGreaterThan(3)
    expect(drawn.every(line => (line.text ?? '').length <= 62)).toBe(true)
    await ui.unmount()
  })

  test(`when the pane is not placed, the summary and the engine's reason go to the status line and a toast (${surface})`, async ($, on) => {
    const said = engine(on, { ...OPEN, isPlaced: false })
    await $.session.start(START)

    expect(said.status.at(-1)).toBe('Mod check: 2 pass, 1 fail')
    expect(said.toast.at(-1)).toBe('Mod check: 2 pass, 1 fail. Pane could not be placed: terminal too narrow.')
  })

  test(`the pane opens before any check runs (${surface})`, async ($, on) => {
    const said = engine(on, OPEN)
    await $.session.start(START)

    expect(said.order[0]).toBe('open')
    expect(said.order.filter(step => step.startsWith('run'))).toEqual(['run git', 'run gh'])
  })

  test(`a second session.start also opens the pane before re-running the checks (${surface})`, async ($, on) => {
    const said = engine(on, OPEN)
    await $.session.start(START)
    said.order.length = 0

    await $.session.start(START)

    expect(said.order[0]).toBe('open')
  })

  test(`when the pane is not placed, the status line says checking first and the toast comes once, with the result (${surface})`, async ($, on) => {
    const said = engine(on, { ...OPEN, isPlaced: false })
    await $.session.start(START)

    expect(said.status[0]).toBe('Mod check: checking git, gh and file access')
    expect(said.status.at(-1)).toBe('Mod check: 2 pass, 1 fail')
    expect(said.toast).toEqual(['Mod check: 2 pass, 1 fail. Pane could not be placed: terminal too narrow.'])
  })

  test(`an open pane fills in when the checks finish (${surface})`, async ($, on) => {
    const said = engine(on, OPEN)
    await $.session.start(START)
    const ui = await $.ui.mount({ ...PANE, surface })
    expect(await ui.find({ type: 'Text', text: /checking/ })).toBeUndefined()
    said.gh.state = 'loggedIn'

    await $.session.start(START)

    expect((await ui.find({ type: 'Text', text: /gh/ }))?.text).toBe('  ✓ gh')
    expect(await ui.find({ type: 'Text', text: /checking/ })).toBeUndefined()
    await ui.unmount()
  })

  test(`while the checks run, the open pane says it is checking (${surface})`, async ($, on) => {
    const said = engine(on, OPEN)
    await $.session.start(START)
    const ui = await $.ui.mount({ ...PANE, surface })
    said.gh.state = 'held'

    const asked = $.session.start(START)
    // Mod types have no timers: yield until the run reaches the held gh, or give up.
    let line = await ui.find({ type: 'Text', text: /checking/ })
    for (let turn = 0; turn < 50 && !line; turn++) {
      await Promise.resolve()
      line = await ui.find({ type: 'Text', text: /checking/ })
    }
    expect(line?.text).toBe('  checking git, gh and file access…')
    expect((await ui.find({ type: 'Text', text: /loaded/ }))?.text).toBe('mod-kit 0.1.0 loaded')

    said.gh.release()
    await asked
    expect(await ui.find({ type: 'Text', text: /checking/ })).toBeUndefined()
    await ui.unmount()
  })

  test(`a fresh session's first frame names the version and says it is checking (${surface})`, async ($, on) => {
    const said = engine(on, OPEN)
    said.gh.state = 'held'

    const started = $.session.start(START)
    const ui = await $.ui.mount({ ...PANE, surface })
    let line = await ui.find({ type: 'Text', text: /checking/ })
    for (let turn = 0; turn < 50 && !line; turn++) {
      await Promise.resolve()
      line = await ui.find({ type: 'Text', text: /checking/ })
    }
    expect(line?.text).toBe('  checking git, gh and file access…')
    expect((await ui.find({ type: 'Text', text: /loaded/ }))?.text).toBe('mod-kit 0.1.0 loaded')

    said.gh.release()
    await started
    await ui.unmount()
  })

  test(`an older run that finishes last does not overwrite a newer result (${surface})`, async ($, on) => {
    const said = engine(on, OPEN)
    await $.session.start(START)
    said.gh.state = 'held'
    const older = $.session.start(START)
    for (let turn = 0; turn < 500 && !said.gh.isHeld; turn++) await Promise.resolve()
    expect(said.gh.isHeld).toBe(true)
    const releaseOlder = said.gh.release

    said.gh.state = 'loggedIn'
    await $.session.start(START)
    // The older run answers "not logged in" after the newer one passed.
    releaseOlder(1)
    await older

    const ui = await $.ui.mount({ ...PANE, surface })
    expect((await ui.find({ type: 'Text', text: /gh/ }))?.text).toBe('  ✓ gh')
    await ui.unmount()
  })

  test(`a reload counts up (${surface})`, async ($, on) => {
    engine(on, OPEN)
    await $.session.start(START)
    await $.session.start(START)

    const ui = await $.ui.mount({ ...PANE, surface })
    await ui.press({ key: 'details:toggle' })
    expect((await ui.find({ type: 'Text', text: /Loads this session/ }))?.text).toBe('  Loads this session: 2')
    await ui.unmount()
  })

  test(`after a fix, a second session.start runs the checks again (${surface})`, async ($, on) => {
    const said = engine(on, OPEN)
    await $.session.start(START)
    said.gh.state = 'loggedIn'

    await $.session.start(START)

    const ui = await $.ui.mount({ ...PANE, surface })
    expect((await ui.find({ type: 'Text', text: /gh/ }))?.text).toBe('  ✓ gh')
    await ui.press({ key: 'details:toggle' })
    expect((await ui.find({ type: 'Text', text: /Loads this session/ }))?.text).toBe('  Loads this session: 2')
    await ui.unmount()
  })

  test(`a gh that cannot start shows as not installed (${surface})`, async ($, on) => {
    const said = engine(on, OPEN)
    said.gh.state = 'missing'
    await $.session.start(START)

    const ui = await $.ui.mount({ ...PANE, surface })
    expect((await ui.find({ type: 'Text', text: /gh/ }))?.text).toBe('  ✗ gh (not installed)')
    await ui.unmount()
  })

  test(`a gh still running at the timeout shows as timed out, not missing (${surface})`, async ($, on) => {
    const said = engine(on, OPEN)
    said.gh.state = 'slow'
    await $.session.start(START)

    const ui = await $.ui.mount({ ...PANE, surface })
    expect((await ui.find({ type: 'Text', text: /gh/ }))?.text).toBe('  ✗ gh (timed out)')
    await ui.unmount()
  })

  test(`once the pane is placed, the status line no longer shows an old summary (${surface})`, async ($, on) => {
    const said = engine(on, { ...OPEN, isPlaced: false })
    await $.session.start(START)
    expect(said.status.at(-1)).toBe('Mod check: 2 pass, 1 fail')
    said.pane.isPlaced = true

    await $.session.start(START)

    expect(said.status.at(-1)).toBeUndefined()
  })
}

// 0.8.0 (the owner, 2026-11-18): Mod check no longer comes up by itself; openCheck still opens it.
for (const surface of SURFACES) {
  const START = { cwd: '/proj', surface, isInteractive: true } as const
  test(`by default a session starts with no Mod check pane and no checks run (${surface})`, async ($, on) => {
    const said = engine(on)
    await $.session.start(START)
    expect(said.order).toEqual([])
    expect(said.toast).toEqual([])
  })

  test(`with openOnStart on, the session start opens it as before (${surface})`, async ($, on) => {
    const said = engine(on, OPEN)
    await $.session.start(START)
    expect(said.order[0]).toBe('open')
  })

  test(`a settings file that cannot be read leaves mod-kit on its defaults: nothing opens by itself (${surface})`, async ($, on) => {
    const said = engine(on, { settings: undefined })
    await $.session.start(START)
    expect(said.order).toEqual([])
  })
}

// M1 (2026-12-10): the pane says where it will sit only when the terminal's width changes that, in plain words.
const lines = async (ui: { findAll: (q: { type: 'Text' }) => Promise<{ text?: string }[]> }) => (await ui.findAll({ type: 'Text' })).map(l => (l.text ?? '').trim()).join(' ')
for (const surface of SURFACES) {
  const START = { cwd: '/', surface, isInteractive: true } as const
  test(`a terminal under 110 columns says the Dashboard shows along the bottom and what width opens it at the side (${surface})`, async ($, on) => {
    engine(on, OPEN)
    await $.session.start(START)
    const ui = await $.ui.mount({ ...PANE, surface, viewport: { columns: 94, rows: 40 } })
    expect(await lines(ui)).toContain('Your terminal is 94 columns wide, so the Dashboard shows along the bottom. Make it at least 144 wide to have it open at the side.')
    expect(await lines(ui)).not.toMatch(/Pane width|unasked, 110/)
    await ui.unmount()
  })

  test(`a terminal of 110 to 143 columns says the pane opens at the side only when asked for (${surface})`, async ($, on) => {
    engine(on, OPEN)
    await $.session.start(START)
    const ui = await $.ui.mount({ ...PANE, surface, viewport: { columns: 120, rows: 40 } })
    expect(await lines(ui)).toContain('Your terminal is 120 columns wide, so the Dashboard opens at the side only when you ask for it. Make it at least 144 wide to have it open by itself.')
    await ui.unmount()
  })

  test(`a wide enough terminal, or one that does not say its width, gets no sentence about it (${surface})`, async ($, on) => {
    engine(on, OPEN)
    await $.session.start(START)
    const wide = await $.ui.mount({ ...PANE, surface, viewport: { columns: 160, rows: 40 } })
    expect(await lines(wide)).not.toMatch(/Your terminal is/)
    await wide.unmount()
    const unknown = await $.ui.mount({ ...PANE, surface })
    expect(await lines(unknown)).not.toMatch(/Your terminal is/)
    await unknown.unmount()
  })
}

// C2 / C4: the pane colours are the stored value in the Dashboard's settings file, and the default without a Dashboard.
for (const surface of SURFACES) {
  const START = { cwd: '/', surface, isInteractive: true } as const
  const colourOf = async (ui: { find: (q: { type: 'Text'; text: RegExp }) => Promise<{ props?: { color?: string } } | undefined> }) => (await ui.find({ type: 'Text', text: /loaded/ }))?.props?.color
  test(`the Mod check pane takes the Pane colours the Dashboard stored, and the default without it (${surface})`, async ($, on) => {
    engine(on, { settings: { theme: 'dracula' } })
    await $.session.start(START)
    const ui = await $.ui.mount({ ...PANE, surface })
    expect(await colourOf(ui as never)).toBe(PALETTES.dracula.heading)
    await ui.unmount()
  })

  test(`with no Dashboard settings the pane uses Claude Code's own theme colours (${surface})`, async ($, on) => {
    engine(on)
    await $.session.start(START)
    const ui = await $.ui.mount({ ...PANE, surface })
    expect(await colourOf(ui as never)).toBe(PALETTES['claude-code'].heading)
    await ui.unmount()
  })
}
