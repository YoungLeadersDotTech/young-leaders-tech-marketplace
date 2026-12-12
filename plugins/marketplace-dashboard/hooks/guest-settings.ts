// A guest's settings (panel contract 6). Plain logic, no engine.
//
// A guest that ships a mod declares its settings in panel.json (`settings`: key, title, type, choices, default, description, details,
// takesEffect). The Dashboard keeps each value in its settings file (settings.ts) under `<plugin>.<key>`, shows them in the Config panel
// under the plugin, and writes them there only. The guest reads its own through the kit (`$.modKit.settings({ plugin })`) as plain data
// and lays them over the defaults it declared, so a guest with no Dashboard runs on its defaults. A guest on an older contract keeps
// declaring userConfig and is shown from Claude Code's rows as before.
//
// No setting is free text (2026-12-10): nobody should have to type into a config and be wrong. A setting is a tick (boolean), one pick from
// a list (choice) or several ticks from a list (multichoice). A number is a choice from a list of steps. The list is fixed in the
// declaration (`choices`) or named (`choicesFrom`) for the Dashboard to fill.

import type { CfgRow } from './config-panel'

export const GUEST_SETTINGS_CONTRACT = 6
export const MAX_GUEST_SETTINGS = 20
const KEY = /^[A-Za-z][A-Za-z0-9]{0,39}$/
const TYPES = ['boolean', 'choice', 'multichoice'] as const
// The lists the Dashboard fills for a guest (a name here, the list in register.tsx): the marketplaces it knows and its own panels.
export const SOURCES = ['installed-marketplaces', 'panels'] as const
export type SourceName = (typeof SOURCES)[number]
export type Sources = Partial<Record<SourceName, readonly string[]>>
const FIELDS = new Set(['key', 'title', 'type', 'choices', 'choicesFrom', 'default', 'description', 'details', 'takesEffect'])
// The longer text the info mark shows, and the one line saying when a change counts.
export const DETAILS_MAX = 600
export const TAKES_EFFECT_MAX = 80
const CHOICE_MAX = 40

export type GuestValue = boolean | string | string[]
export type GuestSetting = {
  key: string
  title: string
  type: (typeof TYPES)[number]
  choices?: string[]
  choicesFrom?: SourceName
  default: GuestValue
  description?: string
  // What it does in plain words, longer than the title, and when a change takes effect (immediately, next session, after /reload-plugins, or
  // up to 80 characters of free text). Optional for the host, which draws a fallback; the mod validator asks for both.
  details?: string
  takesEffect?: string
}
export type GuestDecl = { plugin: string; settings: readonly GuestSetting[] }
export type GuestRow = CfgRow & { provider: { plugin: string } }

// The key under which a guest's setting is kept: the plugin name and the key, as the Config panel and the kit both name it.
export const storedKey = (plugin: string, key: string): string => `${plugin}.${key}`

// Which plugins' settings have already been carried over from Claude Code's userConfig, so it is done once.
export const MIGRATED_KEY = '_migrated'

const isObject = (x: unknown): x is Record<string, unknown> => typeof x === 'object' && x !== null && !Array.isArray(x)
const isText = (x: unknown, max: number): x is string => typeof x === 'string' && x.length > 0 && x.length <= max

type Verdict = { ok: true; settings: GuestSetting[] } | { ok: false; reason: string }

// The list a pick setting offers: its fixed choices, else the named source's list as the Dashboard filled it.
export const optionsOf = (s: GuestSetting, sources: Sources = {}): readonly string[] => s.choices ?? (s.choicesFrom ? (sources[s.choicesFrom] ?? []) : [])

// The choices and the default of one setting, said in plain words when they do not fit its type. Undefined when they do.
function problemWithDefault(s: Record<string, unknown>, say: string): string | undefined {
  const type = s.type as GuestSetting['type']
  if (type === 'boolean') {
    if (s.choices !== undefined || s.choicesFrom !== undefined) return `${say} has choices but is not a choice`
    return s.default === undefined ? `${say} has no default` : typeof s.default === 'boolean' ? undefined : `${say} default must be true or false`
  }
  const c = s.choices
  if ((c === undefined) === (s.choicesFrom === undefined)) return `${say} needs its choices, or the name of a list to fill them from, and not both`
  if (s.choicesFrom !== undefined && !SOURCES.includes(s.choicesFrom as SourceName)) return `${say} choicesFrom must be one of ${SOURCES.join(', ')}`
  if (c !== undefined) {
    if (!Array.isArray(c) || c.length < 2 || c.length > 12) return `${say} needs 2 to 12 choices`
    if (!c.every(x => isText(x, CHOICE_MAX))) return `${say} choices must each be text of 1 to ${CHOICE_MAX} characters`
    if (new Set(c).size !== c.length) return `${say} choices must not repeat`
  }
  if (s.default === undefined) return `${say} has no default`
  const list = Array.isArray(c) ? (c as string[]) : undefined
  if (type === 'choice') {
    if (typeof s.default !== 'string') return `${say} default must be one of its choices`
    return list && !list.includes(s.default) ? `${say} default must be one of its choices` : undefined
  }
  if (!Array.isArray(s.default) || !s.default.every(x => typeof x === 'string') || new Set(s.default).size !== s.default.length) return `${say} default must be a list of its choices`
  return list && !s.default.every(x => list.includes(x as string)) ? `${say} default must be a list of its choices` : undefined
}

// panel.json's `settings`, checked in the host's load-time style: a refusal says which setting and what is wrong.
export function checkGuestSettings(raw: unknown, file: string): Verdict {
  if (!Array.isArray(raw)) return { ok: false, reason: `${file} settings must be a list` }
  if (raw.length > MAX_GUEST_SETTINGS) return { ok: false, reason: `${file} settings lists more than ${MAX_GUEST_SETTINGS} settings` }
  const seen = new Set<string>()
  for (const item of raw) {
    if (!isObject(item)) return { ok: false, reason: `${file} settings must each be an object` }
    if (typeof item.key !== 'string' || !KEY.test(item.key)) return { ok: false, reason: `${file} setting key must be letters and digits, starting with a letter` }
    const say = `${file} setting ${item.key}`
    if (seen.has(item.key)) return { ok: false, reason: `${file} settings name ${item.key} twice` }
    seen.add(item.key)
    const unknown = Object.keys(item).find(k => !FIELDS.has(k))
    if (unknown) return { ok: false, reason: `${say} has an unknown key: ${unknown}` }
    if (!isText(item.title, 60)) return { ok: false, reason: `${say} title must be 1 to 60 characters` }
    if (!TYPES.includes(item.type as never)) return { ok: false, reason: `${say} has a type that is not boolean, choice or multichoice: no setting is free text, so make it a tick or a pick from a list` }
    if (item.description !== undefined && !(typeof item.description === 'string' && item.description.length <= 400)) return { ok: false, reason: `${say} description must be at most 400 characters` }
    if (item.details !== undefined && !isText(item.details, DETAILS_MAX)) return { ok: false, reason: `${say} details must be 1 to ${DETAILS_MAX} characters` }
    if (item.takesEffect !== undefined && !isText(item.takesEffect, TAKES_EFFECT_MAX)) return { ok: false, reason: `${say} takesEffect must be 1 to ${TAKES_EFFECT_MAX} characters` }
    const why = problemWithDefault(item, say)
    if (why) return { ok: false, reason: why }
  }
  return { ok: true, settings: raw as GuestSetting[] }
}

// A raw value as the setting's type, or undefined when it is not one. A hand edit of the file, and a value an older userConfig kept as
// text, may spell a toggle as true, false, on or off, and a list as comma separated words, so those count. A pick must be one of the list.
function coerce(s: GuestSetting, raw: unknown, sources: Sources): GuestValue | undefined {
  if (s.type === 'boolean') {
    if (raw === true || raw === 'true' || raw === 'on') return true
    return raw === false || raw === 'false' || raw === 'off' ? false : undefined
  }
  const options = optionsOf(s, sources)
  if (s.type === 'choice') return typeof raw === 'string' && options.includes(raw) ? raw : undefined
  const list = Array.isArray(raw) ? raw : typeof raw === 'string' ? raw.split(',').map(x => x.trim()).filter(x => x !== '') : undefined
  if (!list || !list.every(x => typeof x === 'string' && options.includes(x))) return undefined
  // In the list's own order, each once, so two ways of writing the same ticks are one value.
  return options.filter(o => list.includes(o))
}

// Every setting a guest declares as the Config panel's rows: key `<plugin>.<key>`, the stored value where it is valid, else the default.
export function guestRows(plugin: string, settings: readonly GuestSetting[], stored: Record<string, unknown> | undefined, sources: Sources = {}): GuestRow[] {
  return settings.map(s => ({
    key: storedKey(plugin, s.key),
    label: s.title,
    ...(s.description ? { description: s.description } : {}),
    ...(s.details ? { details: s.details } : {}),
    ...(s.takesEffect ? { takesEffect: s.takesEffect } : {}),
    kind: s.type,
    value: coerce(s, stored?.[storedKey(plugin, s.key)], sources) ?? s.default,
    ...(s.type === 'boolean' ? {} : { options: [...optionsOf(s, sources)] }),
    provider: { plugin },
    isLocked: false,
  }))
}

// Every key the guests declare, as `<plugin>.<key>`.
export function guestKeys(decls: readonly GuestDecl[]): Set<string> {
  return new Set(decls.flatMap(d => d.settings.map(s => storedKey(d.plugin, s.key))))
}

// The stored values with one guest setting changed, or why it was refused. Values this version does not know are kept.
export function applyGuestSet(stored: Record<string, unknown>, decls: readonly GuestDecl[], key: string, value: unknown, sources: Sources = {}): { values: Record<string, unknown> } | { deny: string } {
  const found = decls.flatMap(d => d.settings.map(s => ({ d, s }))).find(x => storedKey(x.d.plugin, x.s.key) === key)
  if (!found) return { deny: 'not a setting of that plugin' }
  const v = coerce(found.s, value, sources)
  if (v !== undefined) return { values: { ...stored, [key]: v } }
  const { type } = found.s
  return { deny: type === 'boolean' ? 'use on or off' : `use ${type === 'choice' ? 'one of' : 'some of'} ${optionsOf(found.s, sources).join(', ')}` }
}

const shortText = (x: unknown): string => String(x).replace(/[^\x20-\x7e]/g, '').slice(0, 40)

// What an install from before contract 6 kept for this guest in userConfig, read from Claude Code's settings.json (pluginConfigs): the
// install marketplace's entry over the bare one, each value checked against the declaration. An empty value was "automatic" and is the
// default. A value that is not one of the choices (a path typed in once, say) is left out, the setting is on its default, and `notes` says
// so in plain words, once, since the carrying over is done once.
export function migratedGuest(settingsJson: string, plugin: string, settings: readonly GuestSetting[], sources: Sources = {}): { values: Record<string, unknown>; notes: string[] } {
  let configs: Record<string, { options?: Record<string, unknown> }> = {}
  try {
    const parsed = JSON.parse(settingsJson) as { pluginConfigs?: unknown }
    if (isObject(parsed?.pluginConfigs)) configs = parsed.pluginConfigs as typeof configs
  } catch {
    return { values: {}, notes: [] }
  }
  const values: Record<string, unknown> = {}
  const dropped = new Map<string, unknown>()
  const names = Object.keys(configs).filter(n => n === plugin || n.startsWith(`${plugin}@`)).sort((a, b) => a.length - b.length)
  for (const name of names) {
    const options = configs[name]?.options
    if (!isObject(options)) continue
    for (const s of settings) {
      const raw = options[s.key]
      if (raw === undefined || raw === null || raw === '') continue
      const v = coerce(s, raw, sources)
      if (v !== undefined) {
        values[storedKey(plugin, s.key)] = v
        dropped.delete(s.key)
      } else {
        dropped.set(s.key, raw)
      }
    }
  }
  const notes = settings
    .filter(s => dropped.has(s.key) && values[storedKey(plugin, s.key)] === undefined)
    .map(s => `${plugin}: the old ${s.title} value "${shortText(dropped.get(s.key))}" is not one of the choices, so it is set to ${Array.isArray(s.default) ? (s.default.join(', ') || 'none') : String(s.default)}`)
  return { values, notes }
}

// The guests whose settings the Config panel shows and the kit hands back: a plugin's first panel that declares some, once per plugin,
// under a plain plugin name, when the kit and this Dashboard both reach contract 6. A kit that cannot hand a guest its values, or a panel
// past this Dashboard, is shown in the panel list instead (host-logic.ts) and the plugin runs on its defaults.
type Declaration = { plugin: string; panel?: string; result: { ok: true; panel: { contractVersion: number; settings?: readonly GuestSetting[] } } | { ok: false } }
const PLUGIN_NAME = /^[a-z0-9][a-z0-9-]{0,62}$/

export function guestDeclsOf(declared: readonly Declaration[], kitContract: number, hostContract: number): GuestDecl[] {
  if (kitContract < GUEST_SETTINGS_CONTRACT || hostContract < GUEST_SETTINGS_CONTRACT) return []
  const out = new Map<string, GuestDecl>()
  for (const d of declared) {
    if (d.panel !== undefined || !d.result.ok || !PLUGIN_NAME.test(d.plugin) || out.has(d.plugin)) continue
    const { contractVersion, settings } = d.result.panel
    if (contractVersion > hostContract || !settings?.length) continue
    out.set(d.plugin, { plugin: d.plugin, settings })
  }
  return [...out.values()]
}
