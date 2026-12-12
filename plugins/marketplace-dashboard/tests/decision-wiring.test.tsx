import { expect, test } from 'claude-code/testing'
import type { On } from 'claude-code'

// The Decision panel through the whole host (register.tsx), with the engine
// stubbed as tests/plan-wiring.test.tsx does: the row shows while a valid
// decision file exists for this session and goes when the file does, never for
// another session, and the pane still draws when the read fails. The pure
// parsing and view have their own tests in decision.test.ts.

const SID = '5884e6d5-aa30-4e30-b645-e7503575ab3c'
const HOME = '/h'
const DASH = `${HOME}/.claude/marketplace-dashboard`
const FILE = `${DASH}/decision/${SID}.json`
const PANE = {
  plugin: 'marketplace-dashboard',
  component: 'Pane',
  requestId: 'marketplace-dashboard',
  props: { title: 'Dashboard', isFocused: false, bodyColumns: 80, placement: 'dock', scroll: { offset: 0, bodyRows: 80 }, view: {} },
} as const
const SURFACES = ['terminal', 'desktop'] as const

const QUESTION = { header: 'Pick', question: 'Which draft should go out?', options: [{ label: 'Short', description: 'two lines' }, { label: 'Long', description: 'the full page' }], multiSelect: false }
const decision = (over: Record<string, unknown> = {}) =>
  JSON.stringify({ version: 1, session_id: SID, tool_use_id: 'toolu_1', written_at: new Date(Date.now() - 60_000).toISOString(), content: 'Draft one is a table.\n\n| a | b |\n|---|---|\n| 1 | 2 |', questions: [QUESTION], ...over })

function engine(on: On, opts: { env?: Record<string, string>; update?: boolean } = {}) {
  const files = new Map<string, string>()
  const unreadable = new Set<string>()
  const ran: string[][] = []
  on('engine.create', async (_$, e, next) => {
    const built = await next(e)
    const modKit = { contractVersion: async () => 1, setPanel: async () => 0, registerPane: async () => 0, listPanels: async () => [], installedPlugins: async () => [], version: async () => '0.4.0', touch: async () => 0, openCheck: async () => 0, planLoaded: async () => 0 }
    return { ...built, modKit }
  })
  on('modKit.contractVersion', () => ({ value: 1 }))
  // With `update`, an installed copy of this plugin newer than the running one: a notice row above the panels.
  on('modKit.installedPlugins', () => ({ value: opts.update ? [{ name: 'marketplace-dashboard', marketplace: 'm', version: '9.9.9', root: '/newer' }] : [] }))
  on('modKit.listPanels', () => ({ value: [] }))
  on('modKit.version', () => ({ value: '0.4.0' }))
  on('session.start', (_, e) => ({ cwd: e.cwd }))
  on('session.id', () => ({ value: SID }))
  on('env.get', (_, e) => ({ value: e.name === 'HOME' ? HOME : opts.env?.[e.name] }))
  on('clock.now', () => ({ value: 0 }))
  const panes = new Map<string, boolean>()
  on('ui.open', (_, e) => (panes.set(e.id, true), { value: { isPlaced: true as const } }))
  on('turn.complete', () => ({ text: '' }))
  on('ui.close', (_, e) => (panes.delete(e.id), { value: undefined }))
  on('ui.panes', () => ({ value: [...panes].map(([id, isPlaced]) => ({ id, title: id, isShown: isPlaced, isFocused: false, isPlaced })) }))
  on('ui.status', () => ({ value: undefined }))
  const store = new Map<string, unknown>()
  on('store.get', (_, e) => ({ value: store.get(e.key) }))
  on('store.set', (_, e) => (store.set(e.key, e.value), { value: undefined }))
  on('fs.read', (_, e) => {
    if (unreadable.has(e.path)) throw new Error(`EACCES: ${e.path}`)
    if (opts.update && e.path.endsWith('/.claude-plugin/plugin.json')) return { value: JSON.stringify({ name: 'marketplace-dashboard', version: e.path.startsWith('/newer/') ? '9.9.9' : '0.1.0' }) }
    const text = files.get(e.path)
    if (text === undefined) throw new Error(`ENOENT: no such file ${e.path}`)
    return { value: text }
  })
  on('fs.write', (_, e) => (files.set(e.path, e.text), { value: undefined }))
  on('fs.list', () => ({ value: [] }))
  on('fs.exists', (_, e) => ({ value: files.has(e.path) }))
  on('fs.stat', (_, e) => {
    if (files.has(e.path)) return { value: { kind: 'file', size: 1, mtimeMs: 0, isLink: false, realPath: e.path } }
    throw new Error('ENOENT')
  })
  on('process.run', (_, e) => {
    ran.push([...e.argv])
    return { value: { exitCode: 1, stdout: '', stderr: '', isStdoutTruncated: false, isStderrTruncated: false } }
  })
  on('command.register', (_, e) => ({ value: { command: e.name } }))
  on('session.receive', (_, e) => ({ text: e.text }))
  on('ui.toast', () => ({ value: undefined }))
  on('tool.call', () => ({ result: {} }))
  on('prompt.submit', (_, e) => ({ text: e.text }))
  on('config.list', () => ({ value: [{ key: 'marketplace-dashboard.sticky', label: 'sticky', kind: 'text', value: 'plan', provider: { plugin: 'marketplace-dashboard', tier: 'user' }, isLocked: false }, { key: 'marketplace-dashboard.order', label: 'order', kind: 'text', value: '', provider: { plugin: 'marketplace-dashboard', tier: 'user' }, isLocked: false }] }))
  return { files, unreadable, ran }
}

async function joined(ui: { findAll: (q: { type: 'Text' }) => Promise<{ text?: string }[]> }) {
  return (await ui.findAll({ type: 'Text' })).map(t => t.text ?? '').join('\n').replace(/\n +/g, ' ')
}

async function settle(find: () => Promise<unknown>) {
  for (let turn = 0; turn < 500 && !(await find()); turn++) await Promise.resolve()
}
// The other way: wait until a thing is gone.
async function settleGone(find: () => Promise<unknown>) {
  for (let turn = 0; turn < 500 && (await find()); turn++) await Promise.resolve()
}

// Anything that makes the host read the decision file again: a question box opening, which is also
// where it is read once more when answered.
const ask = ($: { tool: { call: (e: never) => Promise<unknown> } }) => $.tool.call({ tool: 'AskUserQuestion', questions: [QUESTION] } as never)

for (const surface of SURFACES) {
  const START = { cwd: '/', surface, isInteractive: true } as const

  test(`the Decision row shows the content and the question while the file exists, first of the panels (${surface})`, async ($, on) => {
    const eng = engine(on)
    eng.files.set(FILE, decision())
    await $.session.start(START)
    const ui = await $.ui.mount({ ...PANE, surface })
    await settle(() => ui.find({ type: 'Text', text: /Waiting for your answer/ }))
    const text = await joined(ui)
    expect(text).toContain('Waiting for your answer (1 question)')
    expect(text).toContain('Draft one is a table.')
    expect(text).toContain('| a | b |')
    expect(text).toContain('Question (open now): Pick')
    expect(text).toContain('Which draft should go out?')
    expect(text).toContain('1. Short')
    expect(text).toContain('two lines')
    expect(text).toContain('Choose one of these')
    // First: before Session control and the other panels (no plan panel here: no plan plugin is installed, T-12-30).
    const at = (s: string) => text.indexOf(s)
    expect(at('── Decision')).toBeGreaterThanOrEqual(0)
    expect(at('── Decision')).toBeLessThan(at('── Session control'))
    expect(at('── Decision')).toBeLessThan(at('── Next steps'))
    expect(at('── Plan')).toBe(-1)
    // No pin toggle: it is not the person's to pin.
    expect(text.slice(at('── Decision'), at('── Decision') + 40)).not.toContain('(pinned)')
    await ui.unmount()
  })

  test(`the row goes when the file is removed, on the next time the host reads it (${surface})`, async ($, on) => {
    const eng = engine(on)
    eng.files.set(FILE, decision())
    await $.session.start(START)
    const ui = await $.ui.mount({ ...PANE, surface })
    await settle(() => ui.find({ type: 'Text', text: /Waiting for your answer/ }))
    expect(await ui.find({ type: 'Text', text: /Waiting for your answer/ })).toBeDefined()
    eng.files.delete(FILE)
    await ask($)
    await settleGone(() => ui.find({ type: 'Text', text: /Waiting for your answer/ }))
    expect(await ui.find({ type: 'Text', text: /Waiting for your answer/ })).toBeUndefined()
    expect(await joined(ui)).not.toContain('── Decision')
    // And it comes back when a new file is written and a question is asked.
    eng.files.set(FILE, decision({ content: 'A second table.' }))
    await ask($)
    await settle(() => ui.find({ type: 'Text', text: /A second table/ }))
    expect(await ui.find({ type: 'Text', text: /A second table/ })).toBeDefined()
    // Reading never writes, moves or deletes anything.
    expect(eng.ran.some(argv => argv.some(a => a.includes('/decision/')))).toBe(false)
    expect(eng.files.get(FILE)).toContain('A second table.')
    await ui.unmount()
  })

  test(`a file for another session, a stale file and a wrong version never draw the row (${surface})`, async ($, on) => {
    const eng = engine(on)
    // Another session's own file sits in the folder, and this session's file names another session.
    eng.files.set(`${DASH}/decision/other-session.json`, decision({ session_id: 'other-session' }))
    eng.files.set(FILE, decision({ session_id: 'other-session' }))
    await $.session.start(START)
    const ui = await $.ui.mount({ ...PANE, surface })
    await settle(() => ui.find({ type: 'Text', text: /Waiting for your answer/ }))
    expect(await ui.find({ type: 'Text', text: /Waiting for your answer/ })).toBeUndefined()
    eng.files.set(FILE, decision({ written_at: new Date(Date.now() - 31 * 60_000).toISOString() }))
    await ask($)
    eng.files.set(FILE, decision({ version: 2 }))
    await ask($)
    eng.files.set(FILE, '{not json')
    await ask($)
    await settle(() => ui.find({ type: 'Text', text: /Waiting for your answer/ }))
    expect(await joined(ui)).not.toContain('── Decision')
    expect(await joined(ui)).toContain('Session control')
    await ui.unmount()
  })

  test(`the pane still draws when the file read throws (${surface})`, async ($, on) => {
    const eng = engine(on)
    eng.files.set(FILE, decision())
    eng.unreadable.add(FILE)
    await $.session.start(START)
    const ui = await $.ui.mount({ ...PANE, surface })
    await settle(() => ui.find({ type: 'Text', text: /Session control/ }))
    await ask($)
    const text = await joined(ui)
    expect(text).toContain('Session control')
    expect((await ui.find({ type: 'Button', key: 'nav:feed' }))?.text).toBe('(\u2022) Feed')
    expect(text).not.toContain('Waiting for your answer')
    await ui.unmount()
  })

  test(`MARKETPLACE_DASHBOARD_HOME moves the base when absolute, and a relative one is ignored (${surface})`, async ($, on) => {
    const eng = engine(on, { env: { MARKETPLACE_DASHBOARD_HOME: '/elsewhere/dash' } })
    eng.files.set(`/elsewhere/dash/decision/${SID}.json`, decision({ content: 'From the override.' }))
    eng.files.set(FILE, decision({ content: 'From the default.' }))
    await $.session.start(START)
    const ui = await $.ui.mount({ ...PANE, surface })
    await settle(() => ui.find({ type: 'Text', text: /From the/ }))
    expect(await joined(ui)).toContain('From the override.')
    expect(await joined(ui)).not.toContain('From the default.')
    await ui.unmount()
  })

  test(`a relative override is ignored and the default base is read (${surface})`, async ($, on) => {
    const eng = engine(on, { env: { MARKETPLACE_DASHBOARD_HOME: 'relative/dash' } })
    eng.files.set(`relative/dash/decision/${SID}.json`, decision({ content: 'From the relative.' }))
    eng.files.set(FILE, decision({ content: 'From the default.' }))
    await $.session.start(START)
    const ui = await $.ui.mount({ ...PANE, surface })
    await settle(() => ui.find({ type: 'Text', text: /From the/ }))
    expect(await joined(ui)).toContain('From the default.')
    expect(await joined(ui)).not.toContain('From the relative.')
    await ui.unmount()
  })

  // The rows from the top of the pane to the end of the Decision panel, counted from what is drawn: every
  // Text up to the next panel heading is one row, plus the Refresh row (buttons only, no Text), plus a row
  // for any line whose buttons the host put on their own line because text and buttons did not fit.
  async function rowsThroughDecision(ui: Parameters<typeof joined>[0] & { findAll: (q: { type: 'Button' }) => Promise<{ text?: string }[]> }, cols: number) {
    // A styled line is an outer Text plus nested Texts that findAll lists right after it: one line (T-12-17).
    const texts: string[] = []
    let nested = 0
    for (const t of (await ui.findAll({ type: 'Text' })) as { text?: string; children?: unknown[] }[]) {
      if (nested > 0) {
        nested--
        continue
      }
      texts.push(t.text ?? '')
      nested = (t.children ?? []).filter(k => typeof k === 'object' && k !== null).length
    }
    const start = texts.findIndex(t => t.includes('── Decision'))
    expect(start).toBeGreaterThan(0)
    let end = texts.findIndex((t, i) => i > start && t.startsWith('── '))
    if (end < 0) end = texts.length
    // The blank gap before the next panel is not the Decision panel's.
    while (end > start + 1 && (texts[end - 1] ?? '').trim() === '') end--
    const buttons = (await ui.findAll({ type: 'Button' })).map(b => b.text ?? '')
    const tabs = buttons.filter(b => ['Dashboard', 'Board', 'Plan', 'Workers'].includes(b))
    const own = texts[0]!.length + tabs.reduce((n, b) => n + 5 + b.length, 0) > cols ? 1 : 0
    return { through: end + 1 + own, decision: end - start, texts: texts.slice(start, end) }
  }

  for (const [bodyRows, cols, update] of [[20, 80, false], [30, 80, false], [60, 80, false], [20, 60, false], [30, 60, true], [20, 80, true]] as const) {
    test(`the Decision rows end within the pane's ${bodyRows} body rows at ${cols} columns${update ? ', under an update notice' : ''} (${surface})`, async ($, on) => {
      const eng = engine(on, update ? { update: true } : {})
      const content = Array.from({ length: 120 }, (_, i) => `row ${i}`).join('\n')
      eng.files.set(FILE, decision({ content }))
      await $.session.start(START)
      const ui = await $.ui.mount({ ...PANE, props: { ...PANE.props, bodyColumns: cols, scroll: { offset: 0, bodyRows } }, surface })
      await settle(() => ui.find({ type: 'Text', text: /Waiting for your answer/ }))
      if (update) await settle(() => ui.find({ type: 'Text', text: /is installed, this session runs/ }))
      const text = await joined(ui)
      if (update) expect(text).toContain('is installed, this session runs')
      const { through, texts } = await rowsThroughDecision(ui, cols)
      expect(through).toBeLessThanOrEqual(bodyRows)
      expect(text).toContain('row 0')
      expect(texts.join('\n')).toMatch(/Question|Q1/)
      expect(text).toMatch(/\(\d+ more lines in the chat above/)
      await ui.unmount()
    })
  }

  test(`a roomy pane shows all of a short content and no more-lines row (${surface})`, async ($, on) => {
    const eng = engine(on)
    eng.files.set(FILE, decision({ content: Array.from({ length: 12 }, (_, i) => `row ${i}`).join('\n') }))
    await $.session.start(START)
    const ui = await $.ui.mount({ ...PANE, props: { ...PANE.props, scroll: { offset: 0, bodyRows: 200 } }, surface })
    await settle(() => ui.find({ type: 'Text', text: /Waiting for your answer/ }))
    const text = await joined(ui)
    expect((text.match(/row \d+/g) ?? []).length).toBe(12)
    expect(text).not.toContain('more lines in the chat above')
    await ui.unmount()
  })
}
