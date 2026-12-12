import type { EngineInterface } from 'claude-code'

// installedPlugins(): every installed plugin with its install path, for the
// marketplace-dashboard host to find each plugin's panel.json.
//
// The engine has no plugin-list call on 2.1.319. installed_plugins.json
// (version 2: "<name>@<marketplace>" -> install records) holds the paths; it
// lives under the Claude Code config folder, found from the kit's own install
// path (".../plugins/cache/...") or, for a kit run from --plugin-dir, from
// CLAUDE_CONFIG_DIR or HOME. $.command.list() adds a plugin the file lacks
// (a --plugin-dir copy), with no known path. Never throws: a missing or broken
// file gives what the commands alone show.

export type InstalledPlugin = {
  name: string
  marketplace: string | undefined
  root: string | undefined
  version: string | undefined
}

type InstallRecord = { scope?: string; installPath?: string; version?: string }

// What the core needs from the outside world, as plain functions, so tests
// can drive it without an engine ($ in claude plugin test is the harness, not
// the interface a hook gets).
export type InstalledSources = {
  root: string
  readText: (path: string) => Promise<string>
  env: (name: string) => Promise<string>
  commandPlugins: () => Promise<string[]>
}

const CACHE_MARK = '/plugins/cache/'
const RUN = { timeoutMs: 2000 }

async function configDir(src: InstalledSources): Promise<string | undefined> {
  const at = src.root.indexOf(CACHE_MARK)
  if (at > 0) return src.root.slice(0, at)
  const set = await src.env('CLAUDE_CONFIG_DIR').catch(() => '')
  if (set) return set
  const home = await src.env('HOME').catch(() => '')
  return home ? `${home}/.claude` : undefined
}

// A plugin can be installed at more than one scope; the user-scope install
// is the one a session loads everywhere, so it wins.
function pick(records: InstallRecord[]): InstallRecord | undefined {
  return records.find(r => r.scope === 'user') ?? records[0]
}

async function fromFile(src: InstalledSources): Promise<InstalledPlugin[]> {
  const dir = await configDir(src)
  if (!dir) return []
  try {
    const parsed = JSON.parse(await src.readText(`${dir}/plugins/installed_plugins.json`)) as {
      plugins?: Record<string, InstallRecord[]>
    }
    return Object.entries(parsed.plugins ?? {}).flatMap(([key, records]) => {
      const at = key.lastIndexOf('@')
      const record = Array.isArray(records) ? pick(records) : undefined
      if (at <= 0 || !record) return []
      return [{ name: key.slice(0, at), marketplace: key.slice(at + 1), root: record.installPath, version: record.version }]
    })
  } catch {
    return []
  }
}

export async function installedPluginsFrom(src: InstalledSources): Promise<InstalledPlugin[]> {
  const [listed, named] = await Promise.all([fromFile(src), src.commandPlugins().catch(() => [] as string[])])
  const known = new Set(listed.map(p => p.name))
  const extra = [...new Set(named)]
    .filter(name => !known.has(name))
    .map(name => ({ name, marketplace: undefined, root: undefined, version: undefined }))
  return [...listed, ...extra]
}

export function installedPlugins($: EngineInterface, { root = $.plugin.root }: { root?: string } = {}) {
  return installedPluginsFrom({
    root,
    readText: async path => String(await $.fs.read(path)),
    env: async name => {
      const { exitCode, stdout } = await $.process.run(['printenv', name], RUN)
      return exitCode === 0 ? String(stdout).trim() : ''
    },
    commandPlugins: async () =>
      (await $.command.list()).map(c => c.plugin).filter((p): p is string => Boolean(p)),
  })
}
