// Reading, writing and carrying over guests' settings (panel contract 6), in the Dashboard's settings file. It shares the file, the
// one-at-a-time queue and the read rules of settings-store.ts: a file that cannot be read is an error, never "all defaults", and a
// write keeps every value it does not know. Plain functions over SettingsIO, so a test drives them with a fake.

import { applyGuestSet, guestRows, MIGRATED_KEY, migratedGuest } from './guest-settings'
import type { GuestDecl, GuestRow, Sources } from './guest-settings'
import { settingsFileText, settingsPath } from './settings'
import { load, migrate, readStored, serial } from './settings-store'
import type { SettingsIO } from './settings-store'

// Every declared setting of every guest as the Config panel's rows. Throws when the file cannot be read.
export async function readGuestRows(io: SettingsIO, decls: readonly GuestDecl[], sources: Sources = {}): Promise<GuestRow[]> {
  const stored = await readStored(io)
  return decls.flatMap(d => guestRows(d.plugin, d.settings, stored, sources))
}

const folderOf = (path: string): string => path.slice(0, path.lastIndexOf('/'))

async function save(io: SettingsIO, path: string, values: Record<string, unknown>): Promise<void> {
  await io.makeDir(folderOf(path))
  await io.write(path, settingsFileText(values))
}

// Changes one guest setting. Returns why it was refused, if it was.
export function writeGuestSetting(io: SettingsIO, decls: readonly GuestDecl[], key: string, value: unknown, sources: Sources = {}): Promise<{ deny?: string }> {
  return serial(async () => {
    const path = settingsPath(await io.home())
    if (!path) return { deny: 'this session has no Dashboard folder to keep it in' }
    let stored: Record<string, unknown>
    try {
      stored = (await load(io, path)) ?? (await migrate(io, path))
    } catch {
      return { deny: 'the settings file cannot be read, so it was not changed' }
    }
    const next = applyGuestSet(stored, decls, key, value, sources)
    if ('deny' in next) return { deny: next.deny }
    try {
      await save(io, path, next.values)
    } catch (err) {
      return { deny: err instanceof Error ? err.message.slice(0, 120) : 'could not be saved' }
    }
    return {}
  })
}

// Carries each guest's old userConfig values over, once per plugin (the file's `_migrated` list says which are done): a value already
// stored is never replaced. Returns whether anything was written, and plain-words notes for old values that were not one of the choices (said once,
// since the carrying over is done once). Nothing is read or written when there is no Dashboard folder or no
// Claude Code folder to read the old values from, so the next call tries again.
export type Migrated = { wrote: boolean; notes: string[] }
const NOTHING: Migrated = { wrote: false, notes: [] }

export function migrateGuests(io: SettingsIO, decls: readonly GuestDecl[], sources: Sources = {}): Promise<Migrated> {
  if (decls.length === 0) return Promise.resolve(NOTHING)
  return serial(async () => {
    const path = settingsPath(await io.home())
    const dir = await io.claudeDir()
    if (!path || !dir) return NOTHING
    try {
      const stored = (await load(io, path)) ?? (await migrate(io, path))
      const done = Array.isArray(stored[MIGRATED_KEY]) ? (stored[MIGRATED_KEY] as unknown[]).filter((x): x is string => typeof x === 'string') : []
      const todo = decls.filter(d => !done.includes(d.plugin))
      if (todo.length === 0) return NOTHING
      const old = await io.read(`${dir}/settings.json`).catch(() => '')
      const added: Record<string, unknown> = {}
      const notes: string[] = []
      for (const d of todo) {
        const got = migratedGuest(old, d.plugin, d.settings, sources)
        for (const [key, value] of Object.entries(got.values)) if (!(key in stored)) added[key] = value
        notes.push(...got.notes)
      }
      await save(io, path, { ...stored, ...added, [MIGRATED_KEY]: [...done, ...todo.map(d => d.plugin)] })
      return { wrote: true, notes }
    } catch {
      return NOTHING
    }
  })
}
