// The Config panel (T-12-12): the settings of every installed mod in one place on the Dashboard: the Dashboard's and
// mod-kit's own (kept in the Dashboard's settings file, settings.ts) and the rows /config draws for every other plugin's
// userConfig fields, Claude Code's built-in mods included. A toggle or a choice steps on a press; a text or number setting
// is a field the person types in and sends with Enter. Nothing is left to /config (2026-12-10). The engine's own
// rows (theme, verbose, ...) and anything that looks like a secret are left out.
export type CfgRow = {
  key: string
  label: string
  description?: string
  kind: 'boolean' | 'choice' | 'multichoice' | 'text' | 'number'
  value: unknown
  options?: readonly string[]
  // A several-of-a-list row whose order matters: ticking appends, so the list keeps the order it was ticked in.
  ordered?: boolean
  provider?: { plugin?: string }
  isLocked?: boolean
  // For the info mark: what the setting does at length, and when a change takes effect. A mod that does not say leaves them out.
  details?: string
  takesEffect?: string
}
export type CfgGroup = { plugin: string; rows: CfgRow[] }

const SECRET = /(token|secret|password|passwd|api[-_ ]?key|credential)/i

// Written by the pane's own buttons (the view, the ticked squares, the one-at-a-time pick) and read once at the start: a
// field here would show stale text and be written over by the next square press.
export const PANE_WRITTEN: ReadonlySet<string> = new Set(['marketplace-dashboard.view', 'marketplace-dashboard.feed', 'marketplace-dashboard.one'])

// Every mod's rows in plugin order. A key listed twice is kept once (the pane refuses two fields of one key), and the
// pane-written settings, secret-looking keys or labels and the engine's rows are left out.
export function configGroups(rows: readonly CfgRow[]): CfgGroup[] {
  const by = new Map<string, CfgRow[]>()
  const seen = new Set<string>()
  for (const r of rows) {
    const dot = r.key.indexOf('.')
    if (dot <= 0 || r.provider?.plugin === 'engine' || SECRET.test(r.key) || SECRET.test(r.label) || seen.has(r.key)) continue
    if (PANE_WRITTEN.has(r.key)) continue
    seen.add(r.key)
    const plugin = r.key.slice(0, dot)
    by.set(plugin, [...(by.get(plugin) ?? []), r])
  }
  return [...by].sort(([a], [b]) => a.localeCompare(b)).map(([plugin, list]) => ({ plugin, rows: list }))
}

// What a typed value becomes: text stays text; a number must be one (a blank or a word is refused, never turned into 0).
export function parseSetting(kind: CfgRow['kind'], typed: string): { ok: true; value: string | number } | { ok: false } {
  if (kind === 'text') return { ok: true, value: typed }
  if (kind !== 'number') return { ok: false }
  const t = typed.trim()
  // Plain decimals, with the exponent form a stored number can print as (1e+21); Number() alone would also take 0x10 and 0b11.
  return /^-?\d+(\.\d+)?([eE][+-]?\d+)?$/.test(t) ? { ok: true, value: Number(t) } : { ok: false }
}

// What a press sets the row to, or undefined when the row is not stepped here.
export function nextValue(r: CfgRow): boolean | string | undefined {
  if (r.isLocked) return undefined
  if (r.kind === 'boolean') return !(r.value === true)
  if (r.kind === 'choice' && r.options?.length) {
    const at = r.options.indexOf(String(r.value))
    return r.options[(at + 1) % r.options.length]
  }
  return undefined
}

// Whether the row steps on a press (a toggle, or a choice with something to step to); otherwise it is typed or only shown.
export function isStepped(r: CfgRow): boolean {
  return r.kind === 'boolean' || (r.kind === 'choice' && (r.options?.length ?? 0) > 0)
}

export function valueText(r: CfgRow): string {
  if (r.kind === 'boolean') return r.value === true ? 'on' : 'off'
  if (Array.isArray(r.value)) return r.value.join(', ') || '(empty)'
  const s = String(r.value ?? '')
  return s === '' ? '(empty)' : s
}

// The column the labels pad to: the longest label, at most 28.
export function labelPad(rows: readonly { label: string }[]): number {
  return Math.min(28, rows.reduce((n, r) => Math.max(n, r.label.length), 0))
}

// What the info mark opens under a setting (2026-12-10). The engine has no hover for a pane, so the mark is pressed, and it
// shows what the plugin said: its details, else its one-line description, else a sentence made from the title. The second line says when
// a change takes effect, and for a mod that does not say it says that, never a guess.
export const NOT_STATED = 'not stated by the plugin'
// A free-text setting of a mod this Dashboard does not own is shown read-only with this line: nobody should have to type into a config.
export const SET_ELSEWHERE = "set in Claude Code's own settings"
// Under a list setting with no choices yet (for instance no marketplace added to Claude Code), in place of the ticks.
export const NOTHING_TO_TICK = 'nothing to tick yet'
// The line to draw under a list setting: the note when it has no choices, nothing when it has some.
export const emptyListNote = (options: readonly string[] | undefined): string | undefined => ((options ?? []).length ? undefined : NOTHING_TO_TICK)

export function infoLines(r: Pick<CfgRow, 'label' | 'description' | 'details' | 'takesEffect'>, plugin: string): string[] {
  const what = r.details?.trim() || r.description?.trim() || `The ${r.label} setting of ${plugin}. It gives no further detail.`
  return [what, `When it takes effect: ${r.takesEffect?.trim() || NOT_STATED}`]
}
