// What needs a plugin reload (T-12-03, T-12-10): which sessions run an older copy of an installed plugin than the one on disk,
// and the mark Session control draws for it. No engine here; register.tsx reads the files.
// A plugin installed or updated after a session last loaded its plugins: that
// session runs the old copy until a reload. `since` is the later of when it
// started and when its dashboard last ran session.start (a reload re-runs it).
// key: name@marketplace plus the project for a project-scoped install, so copies
// of one name from two marketplaces or scopes stay apart. A project-scoped copy
// only counts for a session working in that project.
export type InstalledCopy = { key: string; name: string; version: string; mtimeMs: number; projectPath?: string }
export function needsReload(since: number, installed: InstalledCopy[], cwd = ''): string[] {
  if (!since) return []
  const inProject = (p: string) => cwd === p || cwd.startsWith(`${p.replace(/\/+$/, '')}/`)
  return [...new Set(installed.filter(p => p.mtimeMs > since && (!p.projectPath || inProject(p.projectPath))).map(p => p.name))].sort()
}

// When each installed version was first seen: a copy rewritten in place with
// the same version (seen live: an update pass rewrote serena and context7)
// keeps its earlier time, so it never asks every session to reload. A new
// version takes its folder's time, which is when it was installed.
export type Seen = Record<string, { name: string; version: string; since: number; projectPath?: string }>
export function mergeSeen(prev: Seen, copies: InstalledCopy[]): Seen {
  const out: Seen = {}
  for (const c of copies) {
    const before = prev[c.key]
    out[c.key] = before && before.version === c.version ? before : { name: c.name, version: c.version, since: c.mtimeMs, ...(c.projectPath ? { projectPath: c.projectPath } : {}) }
  }
  return out
}
export function parseSeen(text: string): Seen {
  try {
    const raw = JSON.parse(text) as Record<string, unknown>
    const out: Seen = {}
    for (const [k, v] of Object.entries(raw ?? {})) {
      const e = v as { name?: unknown; version?: unknown; since?: unknown; projectPath?: unknown }
      if (typeof e?.version === 'string' && typeof e?.since === 'number') out[k] = { name: typeof e.name === 'string' ? e.name : (k.split('@')[0] ?? k), version: e.version, since: e.since, ...(typeof e.projectPath === 'string' ? { projectPath: e.projectPath } : {}) }
    }
    return out
  } catch {
    return {}
  }
}
export const seenCopies = (seen: Seen): InstalledCopy[] => Object.entries(seen).map(([key, v]) => ({ key, name: v.name, version: v.version, mtimeMs: v.since, ...(v.projectPath ? { projectPath: v.projectPath } : {}) }))

// The Session control mark (T-12-10): how many plugins have a newer copy than
// the session loaded, blank when it is current. Plugin MCP servers restart on
// a reload, so the count covers them too.
// A trailing ! when the Dashboard or mod-kit is among them, so the mark says it without colour (review 2026-12-07,
// accessibility); the amber colour stays as well. At most 3 columns (↻9!), so the table starts at column 4 with the other detail
// lines: ten or more behind is a + (the row's own line says which).
export function behindMark(names: string[]): string {
  return names.length === 0 ? '' : `↻${names.length > 9 ? '+' : names.length}${behindIsSelf(names) ? '!' : ''}`
}

// The copies being iterated on here: when one is behind, the row is amber.
const SELF = new Set(['marketplace-dashboard', 'mod-kit'])
export function behindIsSelf(names: string[]): boolean {
  return names.some(n => SELF.has(n))
}

export function reloadText(names: string[]): string {
  if (names.length === 0) return ''
  const shown = names.slice(0, 3).join(', ')
  return `needs a plugin reload (${shown}${names.length > 3 ? ` and ${names.length - 3} more` : ''} updated since it loaded)`
}

// The installed copies, from installed_plugins.json (version 2): name@marketplace -> [{ installPath, version }].
export function installedCopies(text: string): { key: string; name: string; version: string; path: string; projectPath?: string }[] {
  let raw: unknown
  try {
    raw = JSON.parse(text)
  } catch {
    return []
  }
  const plugins = (raw as { plugins?: unknown })?.plugins
  if (!plugins || typeof plugins !== 'object') return []
  const out: { key: string; name: string; version: string; path: string; projectPath?: string }[] = []
  for (const [key, list] of Object.entries(plugins as Record<string, unknown>)) {
    if (!Array.isArray(list)) continue
    for (const entry of list) {
      const e = entry as { installPath?: unknown; version?: unknown; scope?: unknown; projectPath?: unknown }
      if (typeof e.installPath !== 'string' || !e.installPath.startsWith('/')) continue
      const project = e.scope !== 'user' && typeof e.projectPath === 'string' && e.projectPath.startsWith('/') ? e.projectPath : undefined
      out.push({ key: project ? `${key}#${project}` : key, name: key.split('@')[0] ?? key, version: typeof e.version === 'string' ? e.version : '', path: e.installPath, ...(project ? { projectPath: project } : {}) })
    }
  }
  return out
}