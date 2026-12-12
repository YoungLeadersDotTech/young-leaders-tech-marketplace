import { expect, test } from 'claude-code/testing'
import { listSettings, readHiddenMarketplaces, readStored, writeSetting } from '../hooks/settings-store'
import type { SettingsIO } from '../hooks/settings-store'

const HOME = '/h/.claude/marketplace-dashboard'
const FILE = `${HOME}/settings.json`
const OLD = JSON.stringify({ pluginConfigs: { 'marketplace-dashboard@x': { options: { theme: 'dracula', sticky: 'sessions,plan' } }, 'mod-kit@x': { options: { openOnStart: true } } } })

function fake(files: Record<string, string> = {}, opts: { home?: string; writeFails?: boolean } = {}) {
  const writes: string[] = []
  const dirs: string[] = []
  const io: SettingsIO = {
    home: async () => opts.home ?? HOME,
    claudeDir: async () => '/h/.claude',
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
    makeDir: async p => void dirs.push(p),
  }
  return { io, files, writes, dirs }
}

test('no file and nothing to migrate is the defaults, and writes nothing', async () => {
  const f = fake()
  const rows = await listSettings(f.io)
  expect(rows.find(r => r.key === 'marketplace-dashboard.sticky')?.value).toEqual(['sessions'])
  expect(rows.find(r => r.key === 'marketplace-dashboard.theme')?.value).toBe('claude-code')
  expect(f.writes).toEqual([])
})

test('no file but old userConfig values: they are carried over once and written out, so nobody loses a setting', async () => {
  const f = fake({ '/h/.claude/settings.json': OLD })
  const rows = await listSettings(f.io)
  expect(rows.find(r => r.key === 'marketplace-dashboard.theme')?.value).toBe('dracula')
  expect(rows.find(r => r.key === 'mod-kit.openOnStart')?.value).toBe(true)
  expect(f.writes).toEqual([FILE])
  expect(f.dirs).toEqual([HOME])
  // Read again: the file now holds them, and Claude Code's own settings are not read a second time.
  delete f.files['/h/.claude/settings.json']
  expect((await listSettings(f.io)).find(r => r.key === 'marketplace-dashboard.sticky')?.value).toEqual(['sessions', 'plan'])
  expect(f.writes).toEqual([FILE])
})

test('a file that exists but cannot be understood is an error, never "all defaults"', async () => {
  const f = fake({ [FILE]: 'not json' })
  await expect(readStored(f.io)).rejects.toThrow()
  expect(await writeSetting(f.io, 'marketplace-dashboard.redact', true)).toHaveProperty('deny')
  expect(f.files[FILE]).toBe('not json')
})

test('a write keeps what is stored, refuses a wrong value, and says why a folder-less session cannot save', async () => {
  const f = fake({ [FILE]: '{"version":1,"values":{"sticky":"a"}}' })
  expect(await writeSetting(f.io, 'marketplace-dashboard.redact', true)).toEqual({})
  expect(await readStored(f.io)).toEqual({ sticky: 'a', redact: true })
  expect(await writeSetting(f.io, 'marketplace-dashboard.theme', 'pink')).toHaveProperty('deny')
  expect(await writeSetting(fake({}, { home: '' }).io, 'marketplace-dashboard.redact', true)).toHaveProperty('deny')
  expect(await listSettings(fake({}, { home: '' }).io)).toHaveLength(14)
})

test('a failed write is a refusal that names the reason, and changes nothing', async () => {
  const f = fake({ [FILE]: '{"version":1,"values":{}}' }, { writeFails: true })
  expect(await writeSetting(f.io, 'marketplace-dashboard.redact', true)).toEqual({ deny: 'disk full' })
})

test('two quick writes both land', async () => {
  const f = fake({ [FILE]: '{"version":1,"values":{}}' })
  await Promise.all([writeSetting(f.io, 'marketplace-dashboard.redact', true), writeSetting(f.io, 'marketplace-dashboard.typeIntoSessions', true)])
  expect(await readStored(f.io)).toEqual({ redact: true, typeIntoSessions: true })
})

// T-12-44: the marketplaces whose panels show are ticks, stored as the ones left unticked, so a marketplace added later shows too.
test('unticking a marketplace stores it as hidden, and the unticked ones are read back', async () => {
  const f = fake({ [FILE]: '{"version":1,"values":{}}' })
  const sources = { 'installed-marketplaces': ['alpha', 'beta', 'gamma'] }
  expect(await writeSetting(f.io, 'marketplace-dashboard.hiddenMarketplaces', ['alpha', 'gamma'], sources)).toEqual({})
  expect(await readStored(f.io)).toEqual({ hiddenMarketplaces: ['beta'] })
  expect(await readHiddenMarketplaces(f.io)).toEqual(['beta'])
  const row = (await listSettings(f.io, sources)).find(r => r.key === 'marketplace-dashboard.hiddenMarketplaces')
  expect(row?.value).toEqual(['alpha', 'gamma'])
  expect(row?.options).toEqual(['alpha', 'beta', 'gamma'])
})

test('with no file and nothing stored no marketplace is hidden', async () => {
  const f = fake()
  expect(await readHiddenMarketplaces(f.io)).toEqual([])
  expect(f.writes).toEqual([])
})
