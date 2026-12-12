// Where the panel order is saved (T-05b-04, decision D-13). Plain logic, no engine.
//
// - order.json in the dashboard folder: the shared "used" order, newest first,
//   updated by activity in every session, so it outlives --resume and forks.
// - the Config panel (settings.json in the dashboard folder): "sticky", the pinned panels in order
//   (default "plan"), and "order", a preferred order for panels never used.
//   A value locked by managed settings is reported, so the Dashboard can show
//   it and offer no change.
// - .claude/marketplace-dashboard.json in the project: only sticky and order,
//   set by hand there, laid on top of the shared settings key by key.

import { DEFAULT_STICKY } from './host-logic'

// A plugin name, guest:<name> for a guest named plan, mod-check or next-steps, or <plugin>/<panel id> for a plugin's
// extra panel (slotKey, panel contract 4). A Dashboard older than contract 4 does not know the slash form and drops it
// from a list, which leaves that panel unpinned there, and if that older Dashboard saves pins it writes back its filtered
// list, which loses the pin for the newer one too (the pin is the one thing the two share).
const KEY = /^(?:guest:)?[a-z0-9][a-z0-9-]{0,62}(?:\/[a-z0-9][a-z0-9-]{0,62})?$/
const MAX_KEYS = 30
const OVERRIDE = '.claude/marketplace-dashboard.json'
export const OVERRIDE_PATH = OVERRIDE
export const PLUGIN = 'marketplace-dashboard'

function keys(items: readonly unknown[], max = MAX_KEYS): string[] {
  const out: string[] = []
  for (const item of items) {
    if (typeof item === 'string' && KEY.test(item) && !out.includes(item)) out.push(item)
    if (out.length === max) break
  }
  return out
}

// A pick list (the Config panel keeps one) or the comma text an older version kept.
export function parseList(text: unknown): string[] {
  if (Array.isArray(text)) return keys(text)
  return typeof text === 'string' ? keys(text.split(/[\s,]+/).filter(Boolean)) : []
}

export type Shared = { sticky: string[]; order: string[]; locked: { sticky: boolean; order: boolean } }

export function sharedSettings(rows: readonly { key: string; value: unknown; isLocked: boolean }[]): Shared {
  const row = (field: string) => rows.find(r => r.key === `${PLUGIN}.${field}`)
  const sticky = row('sticky')
  const order = row('order')
  return {
    sticky: sticky ? parseList(sticky.value) : [...DEFAULT_STICKY],
    order: order ? parseList(order.value) : [],
    locked: { sticky: Boolean(sticky?.isLocked), order: Boolean(order?.isLocked) },
  }
}

export type Override = { ok: true; sticky?: string[]; order?: string[] } | { ok: false; reason: string }

export function parseOverride(text: string): Override {
  let raw: unknown
  try {
    raw = JSON.parse(text)
  } catch {
    return { ok: false, reason: `${OVERRIDE} is not valid JSON, so it is ignored` }
  }
  if (typeof raw !== 'object' || raw === null || Array.isArray(raw)) {
    return { ok: false, reason: `${OVERRIDE} must be an object with sticky and order, so it is ignored` }
  }
  const obj = raw as Record<string, unknown>
  const extra = Object.keys(obj).filter(k => k !== 'sticky' && k !== 'order')
  if (extra.length) return { ok: false, reason: `${OVERRIDE} may hold only sticky and order (found ${extra.slice(0, 3).join(', ')}), so it is ignored` }
  const out: { ok: true; sticky?: string[]; order?: string[] } = { ok: true }
  for (const field of ['sticky', 'order'] as const) {
    if (!(field in obj)) continue
    const value = obj[field]
    if (!Array.isArray(value)) return { ok: false, reason: `${OVERRIDE}: ${field} must be a list of panel names, so the file is ignored` }
    out[field] = keys(value)
  }
  return out
}

export type Effective = { sticky: string[]; order: string[]; from: { sticky: 'shared' | 'project'; order: 'shared' | 'project' } }

// The project file comes from the repo, so a value locked by managed settings
// beats it (eval SEC-010a): lock, then project file, then /config, then the default.
export function effectiveOrder(shared: Shared, override: Override | undefined): Effective {
  const usable = override?.ok ? override : undefined
  const sticky = shared.locked.sticky ? undefined : usable?.sticky
  const order = shared.locked.order ? undefined : usable?.order
  return {
    sticky: sticky ?? shared.sticky,
    order: order ?? shared.order,
    from: { sticky: sticky ? 'project' : 'shared', order: order ? 'project' : 'shared' },
  }
}

// Where a pin press writes (eval SEC-010a, TECH-006): nowhere while locked; the
// project file while it holds the pins in effect; else the saved answer, or ask.
export type PinTarget = 'none' | 'everywhere' | 'project' | 'ask'

export function pinTarget(e: Effective, locked: Shared['locked'], scope: 'everywhere' | 'project' | undefined): PinTarget {
  if (locked.sticky) return 'none'
  if (e.from.sticky === 'project') return 'project'
  return scope ?? 'ask'
}

// undefined when the file is not a version 1 order: unknown, never empty, so a
// half-written or broken file cannot wipe every session's history (eval ADV-002).
export function parseOrderFile(text: string): string[] | undefined {
  try {
    const raw = JSON.parse(text) as { version?: unknown; used?: unknown }
    return raw?.version === 1 && Array.isArray(raw.used) ? keys(raw.used, 50) : undefined
  } catch {
    return undefined
  }
}

export function orderFileText(used: readonly string[]): string {
  return `${JSON.stringify({ version: 1, used }, null, 2)}\n`
}

// The Dashboard's controls (T-05b-05).
export function togglePin(sticky: readonly string[], key: string): string[] {
  return sticky.includes(key) ? sticky.filter(k => k !== key) : [...sticky, key]
}

// What a press asked for, applied to the list as it is now (third review ADV-004):
// a Pin never unpins a panel a hand edit already pinned, and an Unpin never pins.
export function setPin(sticky: readonly string[], key: string, pinned: boolean): string[] {
  const rest = sticky.filter(k => k !== key)
  return pinned ? (sticky.includes(key) ? [...sticky] : [...rest, key]) : rest
}

// The project file after a pin change: its order setting, if any, is kept.
// No sticky (Use /config instead) drops the file's pins and keeps its order.
export function overrideText(existing: Override | undefined, sticky: readonly string[] | undefined): string {
  const order = existing?.ok ? existing.order : undefined
  return `${JSON.stringify({ sticky, ...(order ? { order } : {}) }, null, 2)}\n`
}

// The exclude file with the project file added, or undefined when it is there.
// The line is anchored to the folder the session started in (`prefix`, from
// git rev-parse --show-prefix), since an unanchored path matches only at the root.
export function excludeText(current: string, prefix = ''): string | undefined {
  const line = `/${prefix}${OVERRIDE}`
  if (current.split('\n').some(l => l.trim() === line)) return undefined
  const base = current === '' || current.endsWith('\n') ? current : `${current}\n`
  return `${base}${line}\n`
}

// One short footer line (D-14 polish): where the pins are kept, or who sets them.
export function pinsFooter(e: Effective, locked: Shared['locked']): string {
  if (locked.sticky) return 'Pins are locked, so they cannot be changed here.'
  if (e.from.sticky === 'project') return `Pins are kept for this project (${OVERRIDE}).`
  return 'Pins are kept in the Config panel (Pinned panels).'
}
