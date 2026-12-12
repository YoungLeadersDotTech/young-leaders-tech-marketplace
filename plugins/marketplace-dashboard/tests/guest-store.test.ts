import { expect, test } from 'claude-code/testing'
import { migrateGuests, readGuestRows, writeGuestSetting } from '../hooks/guest-store'
import type { GuestDecl } from '../hooks/guest-settings'
import { readStored } from '../hooks/settings-store'
import type { SettingsIO } from '../hooks/settings-store'

const HOME = '/h/.claude/marketplace-dashboard'
const FILE = `${HOME}/settings.json`
const CLAUDE = '/h/.claude/settings.json'
const DECLS: GuestDecl[] = [
  { plugin: 'demo', settings: [
    { key: 'liveChecks', title: 'Live checks', type: 'boolean', default: true },
    { key: 'planSort', title: 'Order', type: 'choice', choices: ['created', 'edited'], default: 'created' },
  ] },
  { plugin: 'solo', settings: [{ key: 'board', title: 'Board', type: 'choice', choices: ['newest', 'this-repo'], default: 'newest' }] },
]
const OLD = JSON.stringify({ pluginConfigs: { 'demo@mkt': { options: { liveChecks: 'off', planSort: 'edited' } }, 'solo@mkt': { options: { board: 'this-repo' } }, 'marketplace-dashboard@x': { options: { theme: 'dracula' } } } })

function fake(files: Record<string, string> = {}, opts: { home?: string; claude?: string; writeFails?: boolean } = {}) {
  const writes: string[] = []
  const io: SettingsIO = {
    home: async () => opts.home ?? HOME,
    claudeDir: async () => opts.claude ?? '/h/.claude',
    exists: async p => p in files,
    read: async p => {
      const t = files[p]
      if (t === undefined) throw new Error(`ENOENT ${p}`)
      return t
    },
    write: async (p, t) => {
      if (opts.writeFails) throw new Error('disk full')
      writes.push(p)
      files[p] = t
    },
    makeDir: async () => undefined,
  }
  return { io, files, writes }
}

test('with no file the rows are the declared defaults, and nothing is written', async () => {
  const f = fake()
  const rows = await readGuestRows(f.io, DECLS)
  expect(rows.map(r => [r.key, r.value])).toEqual([['demo.liveChecks', true], ['demo.planSort', 'created'], ['solo.board', 'newest']])
  expect(f.writes).toEqual([])
})

test('a stored value shows, and a write keeps every other stored value, including the Dashboard\'s own', async () => {
  const f = fake({ [FILE]: '{"version":1,"values":{"sticky":"a","demo.liveChecks":true}}' })
  expect(await writeGuestSetting(f.io, DECLS, 'demo.liveChecks', false)).toEqual({})
  expect(await writeGuestSetting(f.io, DECLS, 'solo.board', 'this-repo')).toEqual({})
  expect(await readStored(f.io)).toEqual({ sticky: 'a', 'demo.liveChecks': false, 'solo.board': 'this-repo' })
  expect((await readGuestRows(f.io, DECLS)).map(r => r.value)).toEqual([false, 'created', 'this-repo'])
})

test('a wrong value, an undeclared key and a folder-less session are refused with a reason, and change nothing', async () => {
  const f = fake({ [FILE]: '{"version":1,"values":{}}' })
  expect(await writeGuestSetting(f.io, DECLS, 'demo.planSort', 'oldest')).toEqual({ deny: 'use one of created, edited' })
  expect(await writeGuestSetting(f.io, DECLS, 'demo.nothing', 'x')).toEqual({ deny: 'not a setting of that plugin' })
  expect(await writeGuestSetting(fake({}, { home: '' }).io, DECLS, 'demo.liveChecks', false)).toHaveProperty('deny')
  expect(f.writes).toEqual([])
})

test('a file that cannot be understood is an error for a read and a refusal for a write, never "all defaults"', async () => {
  const f = fake({ [FILE]: 'not json' })
  await expect(readGuestRows(f.io, DECLS)).rejects.toThrow()
  expect(await writeGuestSetting(f.io, DECLS, 'demo.liveChecks', false)).toHaveProperty('deny')
  expect(f.files[FILE]).toBe('not json')
})

test('a failed write is a refusal that names the reason', async () => {
  const f = fake({ [FILE]: '{"version":1,"values":{}}' }, { writeFails: true })
  expect(await writeGuestSetting(f.io, DECLS, 'demo.liveChecks', false)).toEqual({ deny: 'disk full' })
})

test('the old userConfig values are carried over once, kept beside what is stored, and the plugins are marked done', async () => {
  const f = fake({ [FILE]: '{"version":1,"values":{"sticky":"a","solo.board":"newest"}}', [CLAUDE]: OLD })
  expect((await migrateGuests(f.io, DECLS)).wrote).toBe(true)
  expect(await readStored(f.io)).toEqual({ sticky: 'a', 'solo.board': 'newest', 'demo.liveChecks': false, 'demo.planSort': 'edited', _migrated: ['demo', 'solo'] })
  // Run again, even with new old values: nothing is carried a second time.
  f.files[CLAUDE] = JSON.stringify({ pluginConfigs: { demo: { options: { planSort: 'created' } } } })
  expect((await migrateGuests(f.io, DECLS)).wrote).toBe(false)
  expect((await readStored(f.io))['demo.planSort']).toBe('edited')
  expect(f.writes).toEqual([FILE])
})

test('an old value that is not one of the choices is left out, and the note says so once, in plain words', async () => {
  const typed = JSON.stringify({ pluginConfigs: { 'solo@mkt': { options: { board: '~/Projects/x/task-board.md' } } } })
  const f = fake({ [FILE]: '{"version":1,"values":{}}', [CLAUDE]: typed })
  const first = await migrateGuests(f.io, DECLS)
  expect(first.notes).toEqual(['solo: the old Board value "~/Projects/x/task-board.md" is not one of the choices, so it is set to newest'])
  expect((await readStored(f.io))['solo.board']).toBeUndefined()
  expect((await readGuestRows(f.io, DECLS)).map(r => r.value)).toEqual([true, 'created', 'newest'])
  expect((await migrateGuests(f.io, DECLS)).notes).toEqual([])
})

test('a guest whose plugin has no old values is marked done and given its defaults', async () => {
  const f = fake({ [FILE]: '{"version":1,"values":{}}', [CLAUDE]: '{}' })
  expect((await migrateGuests(f.io, DECLS)).wrote).toBe(true)
  expect(await readStored(f.io)).toEqual({ _migrated: ['demo', 'solo'] })
  expect((await readGuestRows(f.io, DECLS)).map(r => r.value)).toEqual([true, 'created', 'newest'])
})

test('a guest added later is carried over on its own, and an earlier one is left alone', async () => {
  const f = fake({ [FILE]: '{"version":1,"values":{"_migrated":["demo"]}}', [CLAUDE]: OLD })
  expect((await migrateGuests(f.io, DECLS)).wrote).toBe(true)
  const stored = await readStored(f.io)
  expect(stored['solo.board']).toBe('this-repo')
  expect(stored['demo.liveChecks']).toBeUndefined()
  expect(stored._migrated).toEqual(['demo', 'solo'])
})

test('with no file the Dashboard\'s own old values are carried over first, then the guests\'', async () => {
  const f = fake({ [CLAUDE]: OLD })
  expect((await migrateGuests(f.io, DECLS)).wrote).toBe(true)
  expect(await readStored(f.io)).toEqual({ theme: 'dracula', 'demo.liveChecks': false, 'demo.planSort': 'edited', 'solo.board': 'this-repo', _migrated: ['demo', 'solo'] })
})

test('no Dashboard folder, no Claude Code folder, no guests or an unwritable file carry nothing and say so', async () => {
  expect((await migrateGuests(fake({ [CLAUDE]: OLD }, { home: '' }).io, DECLS)).wrote).toBe(false)
  expect((await migrateGuests(fake({ [FILE]: '{"version":1,"values":{}}', [CLAUDE]: OLD }, { claude: '' }).io, DECLS)).wrote).toBe(false)
  expect((await migrateGuests(fake({ [FILE]: '{"version":1,"values":{}}' }).io, [])).wrote).toBe(false)
  const failing = fake({ [FILE]: '{"version":1,"values":{}}', [CLAUDE]: OLD }, { writeFails: true })
  expect((await migrateGuests(failing.io, DECLS)).wrote).toBe(false)
  expect(failing.files[FILE]).toBe('{"version":1,"values":{}}')
  expect((await migrateGuests(fake({ [FILE]: 'not json', [CLAUDE]: OLD }).io, DECLS)).wrote).toBe(false)
})
