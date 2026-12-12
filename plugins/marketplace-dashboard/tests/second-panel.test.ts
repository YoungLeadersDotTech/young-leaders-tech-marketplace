import { expect, test } from 'claude-code/testing'

import { EXTRA_PANEL_CONTRACT, STRAY_PANEL_REASON, MAX_EXTRA_PANELS, checkPanelJson, oneCopyEach, orderPanels, panelKey, panelRows, slotKey } from '../hooks/host-logic'
import type { Check, PanelDecl } from '../hooks/host-logic'
import { consentKey } from '../hooks/consent'
import { READ_FAILED, READ_REFUSED, plainReadWhy, readPanelFiles } from '../hooks/panel-files'
import { parseOverride } from '../hooks/order-settings'
import { checkHash, cacheKey } from '../hooks/full-check'
import { checkPanelJsonV3, readDeclaredV3 } from './fixtures/contract-3-reader'

// T-13-21 (decision D-22): a plugin may ship more than one panel. The first is `panel.json`, unchanged;
// each extra one is `panels/<id>.json`, shaped exactly like it. A copy of a plugin is keyed by plugin
// name, a panel by plugin name and panel id. An older Dashboard never opens `panels/`.

const FIRST = { id: 'projects', title: 'Projects', contractVersion: 1, requiredState: [], sourceMarketplace: 'home-market' }
const MEETINGS = { id: 'meetings', title: 'Meetings', contractVersion: 4, requiredState: [], sourceMarketplace: 'home-market' }
const VIEW = (title: string) => ({ title, sections: [] })

// ---- the check of one declaration ----

test('an extra panel is accepted when it is shaped like panel.json and named 4 or more', () => {
  expect(checkPanelJson(MEETINGS, 'meetings')).toEqual({ ok: true, panel: MEETINGS })
})

test('an extra panel names the same contract rules as panel.json, with its own file in each reason', () => {
  const { requiredState: _gone, ...rest } = MEETINGS
  expect(checkPanelJson(rest, 'meetings')).toEqual({ ok: false, reason: 'panels/meetings.json is missing requiredState' })
  expect(checkPanelJson({ ...MEETINGS, render: 'x' }, 'meetings')).toEqual({ ok: false, reason: 'panels/meetings.json has an unknown key: render' })
  expect(checkPanelJson('nope', 'meetings')).toEqual({ ok: false, reason: 'panels/meetings.json is not a JSON object' })
  expect(checkPanelJson({ ...MEETINGS, title: '' }, 'meetings')).toEqual({ ok: false, reason: 'panels/meetings.json title must be 1 to 40 characters' })
})

test('an extra panel whose id is not its file name is refused', () => {
  expect(checkPanelJson({ ...MEETINGS, id: 'inbox' }, 'meetings')).toEqual({ ok: false, reason: 'panels/meetings.json id must be meetings, the same as its file name' })
})

test('an extra panel older than the contract that added extra panels is refused; the first panel keeps any version', () => {
  expect(EXTRA_PANEL_CONTRACT).toBe(4)
  for (const v of [1, 2, 3]) {
    expect(checkPanelJson({ ...MEETINGS, contractVersion: v }, 'meetings')).toEqual({ ok: false, reason: 'panels/meetings.json contractVersion must be 4 or more: extra panels came with panel contract 4' })
  }
  for (const v of [1, 2, 3, 4, 5]) expect(checkPanelJson({ ...FIRST, contractVersion: v }).ok).toBe(true)
})

test('the first panel is checked exactly as it was: same answers, same words', () => {
  const samples: unknown[] = [FIRST, { ...FIRST, id: 'Has Spaces' }, { ...FIRST, contractVersion: '1' }, { ...FIRST, render: 'x' }, 'nope', { id: 'x' }, { ...FIRST, paneId: 'P' }, { ...FIRST, requiredState: ['no-dot'] }]
  for (const raw of samples) expect(checkPanelJson(raw), JSON.stringify(raw)).toEqual(checkPanelJsonV3(raw))
})

// ---- the keys ----

test('a panel is keyed by plugin name and panel id; the first panel keeps the plugin name alone', () => {
  expect(panelKey('work')).toBe('work')
  expect(panelKey('work', 'meetings')).toBe('work/meetings')
  expect(slotKey({ id: 'projects', plugin: 'work' })).toBe('work')
  expect(slotKey({ id: 'meetings', plugin: 'work', extra: true })).toBe('work/meetings')
  // A plugin named like a built-in panel is still told apart, extra or not.
  expect(slotKey({ id: 'x', plugin: 'sessions', extra: true })).toBe('sessions/x')
  expect(slotKey({ id: 'sessions', plugin: 'sessions' })).toBe('guest:sessions')
})

test('two panels of one plugin are two slots, and pinning one does not pin the other', () => {
  const slots = [
    { key: 'work', title: 'Projects', plugins: ['work'], state: 'pass' as const },
    { key: 'work/meetings', title: 'Meetings', plugins: ['work'], state: 'pass' as const },
    { key: 'search', title: 'Search', plugins: ['search'], state: 'pass' as const },
  ]
  // Unpinned and unused panels follow alphabetically by title: Meetings, Projects, Search.
  expect(orderPanels(slots, [], [], [])).toEqual(['work/meetings', 'work', 'search'])
  expect(orderPanels(slots, ['work/meetings'], [], [])).toEqual(['work/meetings', 'work', 'search'])
  expect(orderPanels(slots, ['work'], [], [])).toEqual(['work', 'work/meetings', 'search'])
  expect(orderPanels(slots, ['search'], [], [])).toEqual(['search', 'work/meetings', 'work'])
  // Use of the plugin moves both of its panels up together, as it moves a plugin's one panel today.
  expect(orderPanels(slots, [], ['work'], [])).toEqual(['work/meetings', 'work', 'search'])
  expect(orderPanels(slots, [], ['search'], [])).toEqual(['search', 'work/meetings', 'work'])
})

test('display consent is asked and kept per panel, and the first panel keeps the key it always had', () => {
  expect(consentKey(panelKey('work'), 'elsewhere')).toBe('consent:work@elsewhere')
  expect(consentKey(panelKey('work', 'meetings'), 'elsewhere')).toBe('consent:work/meetings@elsewhere')
  expect(consentKey(panelKey('work', 'meetings'), undefined)).toBe('consent:work/meetings@local')
})

test('a pin for an extra panel is kept in the project file and the setting; a sloppy key is not', () => {
  expect(parseOverride(JSON.stringify({ sticky: ['plan', 'work/meetings'] }))).toMatchObject({ ok: true, sticky: ['plan', 'work/meetings'] })
  const bad = parseOverride(JSON.stringify({ sticky: ['work/', '/meetings', 'a/b/c', 'Work/Meetings', 'work/meet ings', '../x', 'work/../x', 'work//x', 'work:meetings'] }))
  expect(bad).toMatchObject({ ok: true, sticky: [] })
})

test('the background full check is cached per panel, and an extra file is not the same as panel.json with the same text', () => {
  expect(cacheKey('work', 'meetings')).toBe('full-check:work:meetings')
  const text = JSON.stringify(MEETINGS)
  expect(checkHash(text, 'home-market', undefined, true)).not.toBe(checkHash(text, 'home-market', undefined, false))
  // Unchanged for panel.json: the same hash as before the extra argument existed.
  expect(checkHash(text, 'home-market')).toBe(checkHash(text, 'home-market', undefined, false))
})

// ---- rows ----

const ok = (panel: Record<string, unknown>): Check<PanelDecl> => ({ ok: true, panel: panel as unknown as PanelDecl })
const decl = (plugin: string, panel: Record<string, unknown>, extra?: string, root?: string) => ({ plugin, ...(root ? { root } : {}), ...(extra ? { panel: extra } : {}), result: extra ? checkPanelJson(panel, extra) : ok(panel) })

test('a plugin with two panels is two rows, each matched to what was registered under its own id', () => {
  const reg = [
    { id: 'projects', plugin: 'work', view: VIEW('Projects') },
    { id: 'meetings', plugin: 'work', view: VIEW('Meetings') },
  ]
  const rows = panelRows([decl('work', FIRST), decl('work', MEETINGS, 'meetings')], reg, 4)
  expect(rows.map(r => [r.id, r.state, r.extra ?? false])).toEqual([['meetings', 'pass', true], ['projects', 'pass', false]])
})

test('a malformed extra panel fails only itself: the first panel and the other extras still pass', () => {
  const broken = { plugin: 'work', panel: 'meetings', result: { ok: false as const, reason: 'panels/meetings.json is not valid JSON' } }
  const reg = [{ id: 'projects', plugin: 'work', view: VIEW('Projects') }, { id: 'inbox', plugin: 'work', view: VIEW('Inbox') }]
  const rows = panelRows([decl('work', FIRST), broken, decl('work', { ...MEETINGS, id: 'inbox', title: 'Inbox' }, 'inbox')], reg, 4)
  const by = Object.fromEntries(rows.map(r => [r.id, r]))
  expect(by.projects).toMatchObject({ state: 'pass' })
  expect(by.inbox).toMatchObject({ state: 'pass' })
  expect(by.meetings).toMatchObject({ state: 'fail', reason: 'panels/meetings.json is not valid JSON', plugin: 'work', extra: true })
  expect(rows).toHaveLength(3)
})

test('a malformed first panel does not hide a good extra panel', () => {
  const broken = { plugin: 'work', result: { ok: false as const, reason: 'panel.json is not valid JSON' } }
  const rows = panelRows([broken, decl('work', MEETINGS, 'meetings')], [{ id: 'meetings', plugin: 'work', view: VIEW('Meetings') }], 4)
  expect(rows.find(r => r.id === 'meetings')).toMatchObject({ state: 'pass' })
  expect(rows.find(r => r.id === 'work')).toMatchObject({ state: 'fail', reason: 'panel.json is not valid JSON' })
})

test('an extra panel that nothing registered is declared, not registered; one registered but never declared is named', () => {
  const rows = panelRows([decl('work', FIRST), decl('work', MEETINGS, 'meetings')], [{ id: 'projects', plugin: 'work', view: VIEW('Projects') }, { id: 'stray', view: VIEW('Stray') }], 4)
  expect(rows.find(r => r.id === 'meetings')).toMatchObject({ state: 'declared-not-registered', extra: true })
  expect(rows.find(r => r.id === 'stray')).toMatchObject({ state: 'fail', reason: STRAY_PANEL_REASON })
})

test('a registration under an id the plugin no longer declares, in any of its files, is a leftover and draws no row', () => {
  const rows = panelRows([decl('work', FIRST), decl('work', MEETINGS, 'meetings')], [{ id: 'projects', plugin: 'work', view: VIEW('Projects') }, { id: 'renamed-away', plugin: 'work', view: VIEW('Old') }], 4)
  expect(rows.find(r => r.id === 'renamed-away')).toBeUndefined()
})

test('registering an extra panel is no longer a stray once its file declares it', () => {
  const rows = panelRows([decl('work', MEETINGS, 'meetings')], [{ id: 'meetings', plugin: 'work', view: VIEW('Meetings') }], 4)
  expect(rows.map(r => r.state)).toEqual(['pass'])
})

test('a broken extra panel explains a registration under its name, so no second "stray" row is added', () => {
  const broken = { plugin: 'work', panel: 'meetings', result: { ok: false as const, reason: 'panels/meetings.json id must be meetings, the same as its file name' } }
  const rows = panelRows([broken], [{ id: 'meetings', plugin: 'work', view: VIEW('Meetings') }], 4)
  expect(rows.map(r => r.state)).toEqual(['fail'])
})

test('a kit older than contract 4 refuses an extra panel, with the usual words, and still draws the first', () => {
  const reg = [{ id: 'projects', plugin: 'work', view: VIEW('Projects') }, { id: 'meetings', plugin: 'work', view: VIEW('Meetings') }]
  const rows = panelRows([decl('work', FIRST), decl('work', MEETINGS, 'meetings')], reg, 3)
  expect(rows.find(r => r.id === 'projects')).toMatchObject({ state: 'pass' })
  expect(rows.find(r => r.id === 'meetings')).toMatchObject({ state: 'fail', reason: 'needs panel contract 4, mod-kit has 3' })
})

test('another plugin reusing an extra panel id never takes it over', () => {
  const rows = panelRows([decl('work', MEETINGS, 'meetings', '/real')], [{ id: 'meetings', plugin: 'intruder', view: VIEW('Fake') }], 4)
  expect(rows.find(r => r.plugin === 'work')).toMatchObject({ state: 'fail', reason: 'registered by another plugin (intruder)' })
})

// ---- copies ----

test('copies fold per plugin name and panel id: a plugin installed twice gives one of each panel', () => {
  const list = [
    decl('work', FIRST), decl('work', FIRST),
    decl('work', MEETINGS, 'meetings'), decl('work', MEETINGS, 'meetings'),
  ]
  const r = oneCopyEach(list)
  expect(r.kept.map(d => `${d.plugin}/${d.panel ?? ''}`)).toEqual(['work/', 'work/meetings'])
})

test('a panel only one copy declares is kept, so a copy without panels/ never takes it away', () => {
  const list = [decl('work', FIRST), decl('work', FIRST), decl('work', MEETINGS, 'meetings')]
  const r = oneCopyEach(list)
  expect(r.kept.map(d => `${d.plugin}/${d.panel ?? ''}`)).toEqual(['work/', 'work/meetings'])
})

test('the copy that registered a panel wins for that panel, whatever the other panel did', () => {
  const at = (plugin: string, root: string, d: typeof FIRST, panel?: string) => ({ ...decl(plugin, d, panel), root })
  const list = [at('work', '/a', FIRST), at('work', '/b', FIRST), at('work', '/a', MEETINGS, 'meetings'), at('work', '/b', MEETINGS, 'meetings')]
  const r = oneCopyEach(list, new Set(['work\n/b']))
  expect(r.kept.map(d => `${d.root}${d.panel ? `/${d.panel}` : ''}`)).toEqual(['/b', '/b/meetings'])
})

test('identical copies fold per panel, and the count is kept for the panel that was folded', () => {
  const list = [decl('x', FIRST), decl('x', FIRST), decl('x', MEETINGS, 'meetings'), decl('x', MEETINGS, 'meetings'), decl('x', { ...MEETINGS, id: 'inbox' }, 'inbox')]
  const r = oneCopyEach(list)
  expect(r.kept.map(d => d.panel ?? '')).toEqual(['', 'meetings', 'inbox'])
  expect(r.copies).toEqual({ x: 2, 'x/meetings': 2 })
})

test('copies of a plugin without extra panels fold exactly as before', () => {
  const both = [{ plugin: 'eval' }, { plugin: 'eval' }, { plugin: 'search' }]
  const r = oneCopyEach(both)
  expect(r.kept.map(d => d.plugin)).toEqual(['eval', 'search'])
  expect(r.copies).toEqual({ eval: 2 })
})

// ---- reading the files ----

type Entry = { name: string; kind: 'file' | 'dir' | 'other'; isLink?: boolean }
function folder(files: Record<string, string>, extra: { entries?: Record<string, Entry[]>; listError?: string; readErrors?: string[] } = {}) {
  const reads: string[] = []
  const lists: string[] = []
  const fs = {
    read: async (path: string) => {
      reads.push(path)
      if (extra.readErrors?.includes(path)) throw new Error(`EACCES: permission denied, open '${path}'`)
      const text = files[path]
      if (text === undefined) throw new Error(`ENOENT: no such file or directory, open '${path}'`)
      return text
    },
    list: async (path: string) => {
      lists.push(path)
      if (extra.listError) throw new Error(extra.listError)
      const entries = extra.entries?.[path]
      if (entries) return entries.map(e => ({ size: 1, mtimeMs: 0, isLink: false, ...e }))
      const base = `${path}/`
      const names = new Set<string>()
      for (const p of Object.keys(files)) if (p.startsWith(base)) names.add(p.slice(base.length).split('/')[0] ?? '')
      if (names.size === 0) throw new Error(`ENOENT: no such file or directory, scandir '${path}'`)
      return [...names].map(name => ({ name, kind: Object.keys(files).includes(`${base}${name}`) ? 'file' as const : 'dir' as const, size: 1, mtimeMs: 0, isLink: false }))
    },
  }
  return { fs, reads, lists }
}
const R = '/cache/work/1.0.0'
const j = (x: unknown) => JSON.stringify(x)

test('panel.json and every panels/*.json are read, the first panel first, extras by file name', async () => {
  const { fs } = folder({ [`${R}/panel.json`]: j(FIRST), [`${R}/panels/meetings.json`]: j(MEETINGS), [`${R}/panels/inbox.json`]: j({ ...MEETINGS, id: 'inbox', title: 'Inbox' }) })
  const got = await readPanelFiles(fs, R)
  expect(got.files.map(f => [f.file, f.panel ?? null, f.result.ok])).toEqual([['panel.json', null, true], ['panels/inbox.json', 'inbox', true], ['panels/meetings.json', 'meetings', true]])
  expect(got.files.map(f => f.path)).toEqual([`${R}/panel.json`, `${R}/panels/inbox.json`, `${R}/panels/meetings.json`])
  expect(got.readErrors).toEqual([])
})

test('a plugin with no panels folder, an empty one, or no panel.json at all is normal and says nothing', async () => {
  const none = await readPanelFiles(folder({ [`${R}/panel.json`]: j(FIRST) }).fs, R)
  expect(none.files.map(f => f.file)).toEqual(['panel.json'])
  expect(none.readErrors).toEqual([])
  const empty = await readPanelFiles(folder({ [`${R}/panel.json`]: j(FIRST) }, { entries: { [`${R}/panels`]: [] } }).fs, R)
  expect(empty.files.map(f => f.file)).toEqual(['panel.json'])
  expect(empty.readErrors).toEqual([])
  const neither = await readPanelFiles(folder({}).fs, R)
  expect(neither).toEqual({ files: [], readErrors: [], skipped: [] })
  const onlyExtra = await readPanelFiles(folder({ [`${R}/panels/meetings.json`]: j(MEETINGS) }).fs, R)
  expect(onlyExtra.files.map(f => f.file)).toEqual(['panels/meetings.json'])
})

test('a malformed extra file spoils only itself, never the first panel or another extra', async () => {
  const { fs } = folder({
    [`${R}/panel.json`]: j(FIRST),
    [`${R}/panels/meetings.json`]: '{ not json',
    [`${R}/panels/inbox.json`]: j({ ...MEETINGS, id: 'inbox', title: 'Inbox' }),
    [`${R}/panels/wrong.json`]: j({ ...MEETINGS, id: 'other' }),
    [`${R}/panels/old.json`]: j({ ...MEETINGS, id: 'old', contractVersion: 3 }),
  })
  const got = await readPanelFiles(fs, R)
  const by = Object.fromEntries(got.files.map(f => [f.file, f.result]))
  expect(by['panel.json']).toEqual({ ok: true, panel: FIRST })
  expect(by['panels/inbox.json']?.ok).toBe(true)
  expect(by['panels/meetings.json']).toEqual({ ok: false, reason: 'panels/meetings.json is not valid JSON' })
  expect(by['panels/wrong.json']).toEqual({ ok: false, reason: 'panels/wrong.json id must be wrong, the same as its file name' })
  expect(by['panels/old.json']?.ok).toBe(false)
})

test('an extra file that reuses the first panel id fails, and the first panel stays', async () => {
  const { fs } = folder({ [`${R}/panel.json`]: j(FIRST), [`${R}/panels/projects.json`]: j({ ...FIRST, contractVersion: 4 }) })
  const got = await readPanelFiles(fs, R)
  expect(got.files.find(f => f.file === 'panel.json')?.result.ok).toBe(true)
  expect(got.files.find(f => f.file === 'panels/projects.json')?.result).toEqual({ ok: false, reason: 'panels/projects.json reuses the panel id projects, which panel.json already declares' })
})

test('only files named like a safe id are read: no path characters, dots, other kinds or links', async () => {
  const entries: Entry[] = [
    { name: 'meetings.json', kind: 'file' },
    { name: 'Bad.json', kind: 'file' },
    { name: '.hidden.json', kind: 'file' },
    { name: 'a.b.json', kind: 'file' },
    { name: '..json', kind: 'file' },
    { name: '../x.json', kind: 'file' },
    { name: 'a/b.json', kind: 'file' },
    { name: 'sub.json', kind: 'dir' },
    { name: 'linked.json', kind: 'other', isLink: true },
    { name: 'notes.txt', kind: 'file' },
    { name: `${'x'.repeat(64)}.json`, kind: 'file' },
  ]
  const { fs, reads } = folder({ [`${R}/panels/meetings.json`]: j(MEETINGS), [`${R}/panels/linked.json`]: j(MEETINGS) }, { entries: { [`${R}/panels`]: entries } })
  const got = await readPanelFiles(fs, R)
  expect(got.files.map(f => f.file)).toEqual(['panels/meetings.json'])
  // Nothing outside the plugin's own folder was ever opened, and no file the filter refused.
  expect(reads.every(p => p === `${R}/panel.json` || p === `${R}/panels/meetings.json`)).toBe(true)
  expect(got.skipped).toEqual(['Bad.json', '.hidden.json', 'a.b.json', '..json', '../x.json', 'a/b.json', 'sub.json', 'linked.json', `${'x'.repeat(64)}.json`])
})

test('at most eight extra panels are read; the rest fail by name and the first panel is untouched', async () => {
  expect(MAX_EXTRA_PANELS).toBe(8)
  const files: Record<string, string> = { [`${R}/panel.json`]: j(FIRST) }
  for (let i = 1; i <= 10; i++) files[`${R}/panels/p${String(i).padStart(2, '0')}.json`] = j({ ...MEETINGS, id: `p${String(i).padStart(2, '0')}`, title: `P${i}` })
  const got = await readPanelFiles(folder(files).fs, R)
  const extras = got.files.filter(f => f.panel !== undefined)
  // The eight are read; every file past them is one summary row, never one row each.
  expect(extras).toHaveLength(9)
  expect(extras.filter(f => f.result.ok).map(f => f.panel)).toEqual(['p01', 'p02', 'p03', 'p04', 'p05', 'p06', 'p07', 'p08'])
  expect(extras.find(f => f.panel === 'p09')?.result).toEqual({ ok: false, reason: 'panels/p09.json and 1 more not read: over the limit of 8 extra panels' })
  expect(extras.find(f => f.panel === 'p10')).toBeUndefined()
  expect(got.files.find(f => f.file === 'panel.json')?.result.ok).toBe(true)
})

test('a panels folder that cannot be listed is told, and panel.json is still read', async () => {
  const { fs } = folder({ [`${R}/panel.json`]: j(FIRST) }, { listError: "EACCES: permission denied, scandir '/x'" })
  const got = await readPanelFiles(fs, R)
  expect(got.files.map(f => f.file)).toEqual(['panel.json'])
  expect(got.readErrors).toEqual([{ file: 'panels/', why: expect.stringContaining('EACCES') }])
})

test('a panels folder that is a link or not a folder is not read, and says so', async () => {
  const base = folder({ [`${R}/panel.json`]: j(FIRST), [`${R}/panels/meetings.json`]: j(MEETINGS) })
  for (const st of [{ kind: 'dir', isLink: true }, { kind: 'file', isLink: false }]) {
    const got = await readPanelFiles({ ...base.fs, stat: async () => st }, R)
    expect(got.files.map(f => f.file)).toEqual(['panel.json'])
    expect(got.readErrors).toEqual([{ file: 'panels/', why: 'is a link or not a folder, so it is not read' }])
  }
  // A plain folder is read, and a stat that fails because nothing is there is silent.
  const plain = await readPanelFiles({ ...base.fs, stat: async () => ({ kind: 'dir', isLink: false }) }, R)
  expect(plain.files.map(f => f.file)).toEqual(['panel.json', 'panels/meetings.json'])
  const none = await readPanelFiles({ ...base.fs, stat: async () => { throw new Error('ENOENT') } }, R)
  expect(none.files.map(f => f.file)).toEqual(['panel.json'])
  expect(none.readErrors).toEqual([])
})

test('a guest that names itself with a slash cannot take the key of another plugin\'s extra panel', () => {
  expect(slotKey({ id: 'x', plugin: 'work/meetings' })).toBe('guest:work/meetings')
  expect(slotKey({ id: 'meetings', plugin: 'work', extra: true })).toBe('work/meetings')
  expect(panelKey('work/meetings')).toBe('guest:work/meetings')
  expect(consentKey(panelKey('work/meetings'), undefined)).not.toBe(consentKey(panelKey('work', 'meetings'), undefined))
})

test('a panels listing that fails for any other reason is silent: almost every plugin has no panels/ folder', async () => {
  for (const listError of ['ENOENT: no such file or directory, scandir', 'ENOTDIR: not a directory', 'something the engine words differently', 'Error: ']) {
    const got = await readPanelFiles(folder({ [`${R}/panel.json`]: j(FIRST) }, { listError }).fs, R)
    expect(got.files.map(f => f.file), listError).toEqual(['panel.json'])
    expect(got.readErrors, listError).toEqual([])
  }
})

test('a panels file that cannot be read is told, and nothing else is lost', async () => {
  const { fs } = folder({ [`${R}/panel.json`]: j(FIRST), [`${R}/panels/meetings.json`]: j(MEETINGS) }, { readErrors: [`${R}/panels/meetings.json`] })
  const got = await readPanelFiles(fs, R)
  expect(got.files.map(f => f.file)).toEqual(['panel.json'])
  expect(got.readErrors).toEqual([{ file: 'panels/meetings.json', why: expect.stringContaining('EACCES') }])
})

test('a plugin with a panel.json that cannot be read is told once, and its extras are still read', async () => {
  const { fs } = folder({ [`${R}/panels/meetings.json`]: j(MEETINGS) }, { readErrors: [`${R}/panel.json`] })
  const got = await readPanelFiles(fs, R)
  expect(got.files.map(f => f.file)).toEqual(['panels/meetings.json'])
  expect(got.readErrors).toEqual([{ file: 'panel.json', why: expect.stringContaining('EACCES') }])
})

// ---- the older Dashboard ----

test('an older Dashboard reads a plugin that has panels/ exactly as one that has none: only panel.json, and the first panel', async () => {
  const withExtras = folder({ [`${R}/panel.json`]: j(FIRST), [`${R}/panels/meetings.json`]: j(MEETINGS), [`${R}/panels/inbox.json`]: j({ ...MEETINGS, id: 'inbox' }) })
  const without = folder({ [`${R}/panel.json`]: j(FIRST) })
  const old = await readDeclaredV3(withExtras.fs, R)
  const oldWithout = await readDeclaredV3(without.fs, R)
  expect(old).toEqual(oldWithout)
  expect(old?.result).toEqual({ ok: true, panel: FIRST })
  // It opened panel.json and nothing else: no panels/ file, no listing.
  expect(withExtras.reads).toEqual([`${R}/panel.json`])
  expect(withExtras.lists).toEqual([])
})

test('an older Dashboard still draws the first panel when the extras are broken', async () => {
  const broken = folder({ [`${R}/panel.json`]: j(FIRST), [`${R}/panels/meetings.json`]: '{ nope' })
  expect((await readDeclaredV3(broken.fs, R))?.result).toEqual({ ok: true, panel: FIRST })
})

test('the newer Dashboard reads the first panel exactly as the older one does, with or without panels/', async () => {
  const cases: Record<string, string>[] = [
    { [`${R}/panel.json`]: j(FIRST) },
    { [`${R}/panel.json`]: j(FIRST), [`${R}/panels/meetings.json`]: j(MEETINGS) },
    { [`${R}/panel.json`]: '{ not json' },
    { [`${R}/panel.json`]: j({ ...FIRST, render: 'x' }) },
    { [`${R}/panel.json`]: j('nope') },
  ]
  for (const files of cases) {
    const f = folder(files)
    const old = await readDeclaredV3(f.fs, R)
    const now = (await readPanelFiles(folder(files).fs, R)).files.find(x => x.file === 'panel.json')
    expect({ path: now?.path, text: now?.text, result: now?.result }).toEqual(old)
  }
  const none = await readPanelFiles(folder({}).fs, R)
  expect(none.files).toEqual([])
  expect(await readDeclaredV3(folder({}).fs, R)).toBeUndefined()
})

// Final polish D5: a read failure is said in fixed words with the fix, never the engine's own text.
test('a read failure is said in fixed plain words with the fix, never as HooksError or the engine text', () => {
  const raw = ['HooksError: no implementation for fs.read', 'Error: boom', 'TypeError: x is not a function', 'EIO: i/o error, read']
  for (const why of raw) {
    expect(plainReadWhy(why)).toBe(READ_FAILED)
    expect(plainReadWhy(why)).not.toMatch(/HooksError|Error|fs\.read|EIO/)
  }
  expect(plainReadWhy("EACCES: permission denied, open '/x/panel.json'")).toBe(READ_REFUSED)
  expect(plainReadWhy('is a link or not a folder, so it is not read')).toBe('is a link or not a folder, so it is not read')
  expect(READ_FAILED).toContain('press Refresh')
  expect(READ_REFUSED).toContain('allow read access')
})
