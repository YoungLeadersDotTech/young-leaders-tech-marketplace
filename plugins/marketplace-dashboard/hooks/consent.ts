// Display consent: a
// panel from another marketplace is not drawn until the person says so in the
// pane. The answer is kept in $.store per plugin and marketplace, so the same
// plugin from a different marketplace asks again. Nobody to answer (no
// surface drawing the pane, as under claude -p) means it stays hidden.
//
// Home (T-12-37, decision 10): the marketplace this Dashboard was installed from (its install record, read as
// next-steps.ts reads it), plus every marketplace the person ticks in the marketplaces setting. A home panel
// never asks. No marketplace name is written here: a machine with a second marketplace of its own names it in
// the setting.

export type Answer = 'show' | 'hide'
// 'off' (T-12-44): the person unticked the panel's marketplace in "Show panels from these marketplaces"; nothing is asked or shown.
export type Decision = 'show' | 'hidden' | 'ask' | 'off'

// A marketplace name as Claude Code writes one: letters, digits, dot, dash and underscore.
const NAME = /^[A-Za-z0-9][A-Za-z0-9._-]{0,99}$/

// The marketplaces setting: the marketplaces ticked in the Config panel (a list), or the comma text an older version kept; anything that
// is not a name is dropped.
export function parseHomeSetting(value: unknown): string[] {
  const names = Array.isArray(value) ? value : typeof value === 'string' ? value.split(',') : []
  return [...new Set(names.filter((s): s is string => typeof s === 'string').map(s => s.trim()).filter(s => NAME.test(s)))]
}

// Every home marketplace: the install record's (none for a --plugin-dir copy) first, then the setting's.
export function homeMarketplaces(installedFrom: string | undefined, setting: unknown): string[] {
  const own = installedFrom && NAME.test(installedFrom) ? [installedFrom] : []
  return [...new Set([...own, ...parseHomeSetting(setting)])]
}

// The marketplace a plugin was installed from, read from Claude Code's install record (`installed_plugins.json`, keys
// `<name>@<marketplace>`): the entry whose install path is `root`, else the only marketplace that names the plugin.
// Undefined for anything else (no record, two candidates, a name that is not a marketplace name). Used where mod-kit,
// whose installedPlugins() says the same, is not loaded (code review of PR 712).
export function installMarketplace(text: string, name: string, root: string): string | undefined {
  let raw: unknown
  try {
    raw = JSON.parse(text)
  } catch {
    return undefined
  }
  const plugins = raw && typeof raw === 'object' ? (raw as { plugins?: unknown }).plugins : undefined
  if (!plugins || typeof plugins !== 'object') return undefined
  const found: { market: string; paths: string[] }[] = []
  for (const [key, entries] of Object.entries(plugins as Record<string, unknown>)) {
    const at = key.lastIndexOf('@')
    if (at <= 0 || key.slice(0, at) !== name) continue
    const market = key.slice(at + 1)
    if (!NAME.test(market)) continue
    const paths = Array.isArray(entries) ? entries.flatMap(e => (e && typeof e === 'object' && typeof (e as { installPath?: unknown }).installPath === 'string' ? [(e as { installPath: string }).installPath] : [])) : []
    found.push({ market, paths })
  }
  const byRoot = found.filter(f => f.paths.includes(root))
  if (byRoot.length === 1) return byRoot[0]?.market
  return found.length === 1 ? found[0]?.market : undefined
}

// A --plugin-dir copy has no install record, so no marketplace: it is local.
export const consentKey = (plugin: string, marketplace: string | undefined) => `consent:${plugin}@${marketplace ?? 'local'}`

export function decide(answer: unknown, marketplace: string | undefined, home: string | readonly string[], off: readonly string[] = []): Decision {
  // An unticked marketplace comes before home and before an earlier answer: one tick turns every panel of it off.
  if (marketplace !== undefined && off.includes(marketplace)) return 'off'
  if (marketplace !== undefined && (typeof home === 'string' ? marketplace === home : home.includes(marketplace))) return 'show'
  if (answer === 'show') return 'show'
  if (answer === 'hide') return 'hidden'
  return 'ask'
}

export const isShown = (d: Decision) => d === 'show'
