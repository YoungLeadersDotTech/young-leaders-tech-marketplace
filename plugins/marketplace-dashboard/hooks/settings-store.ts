// Reading and writing the Dashboard's settings file (settings.ts), over plain functions so a test can drive it with a fake and
// the hooks module can build them from `$` (an env name must be spelled where it is read). Never reads another plugin's file.

import { applySet, hiddenMarketplaces, legacyNextSteps, migrated, parseSettingsFile, settingRows, settingsFileText, settingsPath } from './settings'
import type { SettingRow, SettingSources } from './settings'

export type SettingsIO = {
  // The Dashboard's home folder ('' when none can be found).
  home: () => Promise<string>
  // Claude Code's own settings folder, where an older install kept these values ('' when unknown).
  claudeDir: () => Promise<string>
  exists: (path: string) => Promise<boolean>
  read: (path: string) => Promise<string>
  // A whole-file write another session never sees half done, in a folder that exists.
  write: (path: string, text: string) => Promise<void>
  makeDir: (path: string) => Promise<void>
}

// One migration or write at a time, so two callers cannot each read the old file and overwrite the other.
let queue: Promise<unknown> = Promise.resolve()
export const serial = <T>(work: () => Promise<T>): Promise<T> => {
  const run = queue.then(work, work)
  queue = run.catch(() => undefined)
  return run
}

// The file's values, undefined when there is no file. A file that exists and cannot be read or understood throws: a read that
// fails must not look like "all defaults".
export async function load(io: SettingsIO, path: string): Promise<Record<string, unknown> | undefined> {
  if (!(await io.exists(path).catch(() => true))) return undefined
  const parsed = parseSettingsFile(await io.read(path))
  if (!parsed) throw new Error('settings.json is not readable')
  return parsed
}

// No file yet: the defaults, or the values an older install kept in Claude Code's own settings, written out once.
export async function migrate(io: SettingsIO, path: string): Promise<Record<string, unknown>> {
  const dir = await io.claudeDir()
  const old = dir ? migrated(await io.read(`${dir}/settings.json`).catch(() => '')) : {}
  if (Object.keys(old).length === 0) return {}
  try {
    await io.makeDir(path.slice(0, path.lastIndexOf('/')))
    await io.write(path, settingsFileText(old))
  } catch {
    // Not written: the values still count for this read, and the next read tries again.
  }
  return old
}

export async function readStored(io: SettingsIO): Promise<Record<string, unknown>> {
  const path = settingsPath(await io.home())
  if (!path) return {}
  return (await load(io, path)) ?? serial(async () => (await load(io, path)) ?? migrate(io, path))
}

export async function listSettings(io: SettingsIO, sources: SettingSources = {}): Promise<SettingRow[]> {
  return settingRows(await readStored(io), sources)
}

// Changes one setting. Returns why it was refused, if it was.
// `sources` are the lists a pick setting is offered from, so a list that keeps its unticked names knows the whole list (T-12-44).
export function writeSetting(io: SettingsIO, key: string, value: unknown, sources: SettingSources = {}): Promise<{ deny?: string }> {
  return serial(async () => {
    const path = settingsPath(await io.home())
    if (!path) return { deny: 'this session has no Dashboard folder to keep it in' }
    let stored: Record<string, unknown>
    try {
      stored = (await load(io, path)) ?? (await migrate(io, path))
    } catch {
      return { deny: 'the settings file cannot be read, so it was not changed' }
    }
    const next = applySet(stored, key, value, sources)
    if ('deny' in next) return { deny: next.deny }
    try {
      await io.makeDir(path.slice(0, path.lastIndexOf('/')))
      await io.write(path, settingsFileText(next.values))
    } catch (err) {
      return { deny: err instanceof Error ? err.message.slice(0, 120) : 'could not be saved' }
    }
    return {}
  })
}

// The marketplaces unticked in "Show panels from these marketplaces" (none when nothing is stored).
export async function readHiddenMarketplaces(io: SettingsIO): Promise<string[]> {
  return hiddenMarketplaces(await readStored(io))
}

// The marketplace an older install named under Next steps marketplace, for Next steps to read until the person ticks one (never trusted).
export async function readLegacyNextSteps(io: SettingsIO): Promise<string | undefined> {
  return legacyNextSteps(await readStored(io))
}
