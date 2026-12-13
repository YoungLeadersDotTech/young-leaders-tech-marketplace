// The Dashboard's own settings, and mod-kit's. Plain logic, no engine.
//
// They are kept in settings.json in the Dashboard's home folder (home.ts), not in plugin.json userConfig: Claude Code lists every
// userConfig field on its own /config page and a mod cannot hide one, and the person changes these in the Config panel only
// (2026-12-10). mod-kit reads the same file by path (it keeps its own small reader), so Pane colours is one value both
// read, and mod-kit alone runs on the defaults here.

import type { CfgRow } from './config-panel'
import { TERMINALS } from './terminals'

// auto, then every terminal the table in terminals.ts names: that table is the one place a terminal program is spelled.
const TERMINAL_OPTIONS: readonly string[] = ['auto', ...TERMINALS.map(t => t.id)]

// The lists the Dashboard fills for a pick setting: its own panels, and the marketplaces this session's plugins came from.
export type SettingSource = 'installed-marketplaces' | 'panels'
export type SettingSources = Partial<Record<SettingSource, readonly string[]>>

export type Setting = {
  plugin: 'marketplace-dashboard' | 'mod-kit'
  key: string
  title: string
  description: string
  // multichoice is several ticks from a list (`from`, filled by the Dashboard). `ordered` keeps the order they were ticked in.
  kind: 'boolean' | 'choice' | 'multichoice' | 'text'
  options?: readonly string[]
  from?: SettingSource
  ordered?: boolean
  // A pick list whose file keeps the names NOT ticked (T-12-44): every name is ticked until it is unticked, so a marketplace added
  // later is ticked too. The row's value is the ticked names; `default` is what the file holds when nothing is unticked.
  inverted?: boolean
  default: boolean | string | string[]
  // For the Config panel's info mark: what the setting does at length, and when a change takes effect.
  details: string
  takesEffect: string
}

export const SETTINGS: readonly Setting[] = [
  { plugin: 'marketplace-dashboard', key: 'theme', title: 'Pane colours', kind: 'choice', options: ['claude-code', 'dracula'], default: 'claude-code', description: "claude-code follows your Claude Code /theme (pick an ANSI theme there to use your terminal's own colours); dracula pins the Dracula colours. The Dashboard and the Mod check pane both use it.", details: "Chooses the colours the Dashboard and the Mod check pane draw in. claude-code follows the theme you picked in Claude Code, so an ANSI theme there gives your terminal's own colours. dracula pins the Dracula colours whatever Claude Code uses.", takesEffect: "immediately, on the next draw" },
  { plugin: 'marketplace-dashboard', key: 'sticky', title: 'Pinned panels', kind: 'multichoice', from: 'panels', ordered: true, default: ['sessions'], description: "Dashboard panels kept at the top, in the order you tick them (sessions is Session control). Use never moves them. Tick none to unpin all. A project's .claude/marketplace-dashboard.json can override this.", details: "Ticks the panels kept at the top of the Dashboard, in the order you tick them. Session control is called sessions. Tick none to unpin everything. A project's own file can override it for that project only.", takesEffect: "immediately" },
  { plugin: 'marketplace-dashboard', key: 'order', title: 'Preferred panel order', kind: 'multichoice', from: 'panels', ordered: true, default: [], description: 'Panels not pinned and not used yet, in the order you tick them; the rest follow alphabetically. Activity still moves a used panel up.', details: "Sets the order of the panels that are not pinned and not used yet. The panels you tick come first, in the order you ticked them, and the rest follow alphabetically. A panel you use still moves up.", takesEffect: "immediately" },
  { plugin: 'marketplace-dashboard', key: 'terminal', title: 'Terminal for new tabs', kind: 'choice', options: TERMINAL_OPTIONS, default: 'auto', description: 'The terminal the Open button opens a session in when it has no tab to go to. auto uses the first supported terminal that is running.', details: "Picks the terminal program the Open button uses when it has no tab to go to. auto uses the first supported terminal that is running.", takesEffect: "the next time you press Open" },
  { plugin: 'marketplace-dashboard', key: 'typeIntoSessions', title: 'Type into other sessions', kind: 'boolean', default: false, description: 'On: Reload plugins and Reload all type /reload-plugins and Enter into other idle sessions, only after reading each prompt box. Off (the default): nothing is typed into another session.', details: "Lets Reload plugins and Reload all type /reload-plugins and Enter into other sessions that are idle. It reads each prompt box first and never types over a draft. Off means nothing is ever typed into another session.", takesEffect: "the next time you press Reload plugins or Reload all" },
  { plugin: 'marketplace-dashboard', key: 'titleSessions', title: 'Tab titles for other sessions', kind: 'boolean', default: false, description: "On: the Dashboard turns tmux titles on for each other session in tmux and titles it with the session's name. Off (the default): no other session's tmux title is changed.", details: "Turns on tmux titles for your other sessions and gives each the name of its session, so you can tell them apart in the tab bar. Off means no other session's title is changed.", takesEffect: "the next time the sessions are read, within about ten seconds" },
  { plugin: 'marketplace-dashboard', key: 'renameSuggestions', title: 'Rename suggestions from another plugin', kind: 'boolean', default: false, description: 'Needs a plugin that suggests session names and applies them. Off (the default): nothing is written to or read from the session-titles folder.', details: "Lets the Dashboard read and write the session titles folder, so a plugin that suggests session names can have them applied. It needs such a plugin. Off means that folder is never touched.", takesEffect: "the next time the sessions are read, within about ten seconds" },
  { plugin: 'marketplace-dashboard', key: 'redact', title: 'Redact names', kind: 'boolean', default: false, description: "On: Session control draws This session and Session 2, 3 and so on in place of each session's name, and no folder, so a screenshot is safe to share. Off (the default): names and folders are drawn.", details: "Replaces each session's name and folder with a plain label such as This session or Session 2, so a screenshot of the Dashboard is safe to share. Off draws the real names and folders.", takesEffect: "immediately" },
  { plugin: 'marketplace-dashboard', key: 'marketplaces', title: 'Marketplaces to read and trust', kind: 'multichoice', from: 'installed-marketplaces', default: [], description: "Tick the marketplaces whose Next steps are read and whose panels show without asking, besides the one this Dashboard was installed from (included unless you untick it under Show panels from these marketplaces). None ticked is that one only.", details: "Next steps reads the steps of each marketplace you tick, together with the one this Dashboard was installed from, leaving out any you unticked under Show panels from these marketplaces. A panel from a ticked marketplace shows without asking you first. Tick only marketplaces you trust. A panel from any other marketplace asks once before it is shown.", takesEffect: "after you press Refresh" },
  { plugin: 'marketplace-dashboard', key: 'hiddenMarketplaces', title: 'Show panels from these marketplaces', kind: 'multichoice', from: 'installed-marketplaces', inverted: true, default: [], description: "Untick a marketplace to stop showing its panels. Every marketplace is ticked until you untick it, and one you add later is ticked too. An unticked marketplace's panels do not show and do not ask.", details: "Every marketplace added to Claude Code on this machine is listed, ticked. Unticking one hides all the panels that come from it, without asking, even ones you answered Show for before. A ticked marketplace still follows Marketplaces to read and trust: its panels ask once unless it is trusted there. Next steps does not read an unticked marketplace either.", takesEffect: "after you press Refresh" },
  { plugin: 'marketplace-dashboard', key: 'view', title: 'Pane view', kind: 'choice', options: ['feed', 'one'], default: 'feed', description: 'feed shows the squares you have ticked together; one shows a single square at a time. Set by the buttons in the pane.', details: "Remembers whether the Dashboard shows its panels together in a feed or one at a time. The Feed and One at a time buttons in the pane set it for you.", takesEffect: "immediately" },
  { plugin: 'marketplace-dashboard', key: 'feed', title: 'Ticked squares in the feed', kind: 'text', default: 'installed', description: 'installed, all, or the squares ticked in the feed as panel keys, comma separated. Set by ticking squares in the pane.', details: "Remembers which panels are ticked in the feed. Ticking and unticking squares in the pane sets it, and Turn all on and Turn all off set it for every square.", takesEffect: "immediately" },
  { plugin: 'marketplace-dashboard', key: 'one', title: 'Square shown one at a time', kind: 'text', default: 'sessions', description: 'The square One at a time shows. Set by pressing a square in One at a time.', details: "Remembers which panel One at a time shows. Pressing a square in One at a time sets it.", takesEffect: "immediately" },
  { plugin: 'mod-kit', key: 'openOnStart', title: 'Open Mod check at session start', kind: 'boolean', default: false, description: "Open the Mod check pane and run its checks when every session starts. Off: it does not open by itself, and no button or command opens it on request.", details: "Opens the Mod check pane and runs its checks as each session starts. Off means it does not open by itself, and no button or command opens it on request.", takesEffect: "next session" },
]

const TEXT_MAX = 2000
const FILE = 'settings.json'
// One pick in a list: a plugin name, guest:<name>, <plugin>/<panel id> or a marketplace name. Never a path or a sentence.
const PICK = /^[A-Za-z0-9][A-Za-z0-9._:/-]{0,99}$/
const MAX_PICKS = 50
const NAME = /^[A-Za-z0-9][A-Za-z0-9._-]{0,99}$/
// Panels the Dashboard no longer has: a stored pick for one is dropped on reading, so it is neither kept nor offered.
const REMOVED_PANELS: ReadonlySet<string> = new Set(['mod-check'])

export const settingsPath = (home: string): string => (home ? `${home}/${FILE}` : '')

const find = (key: string): Setting | undefined => {
  const dot = key.indexOf('.')
  return dot > 0 ? SETTINGS.find(s => s.plugin === key.slice(0, dot) && s.key === key.slice(dot + 1)) : undefined
}

// Whether a row key is one of these settings (kept in the file), as against another plugin's row (kept by Claude Code).
export const isOwnKey = (key: string): boolean => find(key) !== undefined

// A raw value as the setting's kind, or undefined when it is not one. The text "true" and "false" are toggles, since a hand edit
// of the file is as likely to write them as a boolean.
// `strict` (a write) refuses a list with any bad entry; a read keeps the good entries, so one bad entry never costs the person the rest.
function coerce(s: Setting, raw: unknown, strict = false): boolean | string | string[] | undefined {
  if (s.kind === 'boolean') return raw === true || raw === 'true' ? true : raw === false || raw === 'false' ? false : undefined
  if (s.kind === 'multichoice') {
    // A list, or the comma and space separated text an older version kept. Each pick must be a plain name, so no path or sentence gets in.
    const list = Array.isArray(raw) ? raw : typeof raw === 'string' && raw.length <= TEXT_MAX ? raw.split(/[\s,]+/).filter(x => x !== '') : undefined
    if (!list) return undefined
    const good = list.filter((x): x is string => typeof x === 'string' && PICK.test(x) && !(s.from === 'panels' && REMOVED_PANELS.has(x)))
    if (strict && (list.length > MAX_PICKS || good.length !== list.length)) return undefined
    return [...new Set(good)].slice(0, MAX_PICKS)
  }
  if (typeof raw !== 'string' || raw.length > TEXT_MAX) return undefined
  if (s.kind === 'choice') return s.options?.includes(raw) ? raw : undefined
  return raw
}

export type SettingRow = CfgRow & { provider: { plugin: string } }

// The home marketplaces an older version kept as text (More home marketplaces), as a list, or undefined when it kept none. Read when the
// person has not ticked any yet, so nothing they typed is lost; the text stays in the file. The old Next steps marketplace is not here: it
// was only ever read for steps, never trusted, so it must not become a home marketplace (see legacyNextSteps).
export function legacyMarketplaces(stored: Record<string, unknown> | undefined): string[] | undefined {
  const names = (typeof stored?.homeMarketplaces === 'string' ? stored.homeMarketplaces.split(/[\s,]+/) : []).filter(n => NAME.test(n))
  return names.length ? [...new Set(names)] : undefined
}

// The marketplace the older Next steps marketplace setting named, for reading Next steps from only, until the person ticks anything.
export function legacyNextSteps(stored: Record<string, unknown> | undefined): string | undefined {
  if (stored?.marketplaces !== undefined) return undefined
  const named = typeof stored?.nextSteps === 'string' ? stored.nextSteps.trim() : ''
  return named !== '' && named.toLowerCase() !== 'auto' && NAME.test(named) ? named : undefined
}

// Every setting as the Config panel's rows, key `<plugin>.<key>`, a stored value where it is valid and the default elsewhere. A pick list
// offers what the Dashboard knows (`sources`), then any stored pick that is not in it, so it can still be unticked.
export function settingRows(stored: Record<string, unknown> | undefined, sources: SettingSources = {}): SettingRow[] {
  return SETTINGS.map(s => {
    const kept = coerce(s, stored?.[s.key]) ?? (s.key === 'marketplaces' ? legacyMarketplaces(stored) : undefined) ?? s.default
    const offered = s.from ? [...(sources[s.from] ?? [])] : [...(s.options ?? [])]
    // An inverted list keeps the unticked names: every name offered is ticked, but those.
    const listed = s.inverted && Array.isArray(kept) ? [...new Set([...offered, ...kept])] : undefined
    const value = listed && Array.isArray(kept) ? listed.filter(n => !kept.includes(n)) : kept
    const options = listed ?? (s.kind === 'multichoice' && Array.isArray(value) ? [...new Set([...offered, ...value])] : offered)
    return {
      key: `${s.plugin}.${s.key}`,
      label: s.title,
      description: s.description,
      details: s.details,
      takesEffect: s.takesEffect,
      kind: s.kind,
      value,
      ...(s.options || s.from ? { options } : {}),
      ...(s.ordered ? { ordered: true } : {}),
      provider: { plugin: s.plugin },
      isLocked: false,
    }
  })
}

// undefined when the text is not a version 1 settings file: unknown, never empty, so a half-written file cannot reset the person's settings.
export function parseSettingsFile(text: string): Record<string, unknown> | undefined {
  try {
    const raw = JSON.parse(text) as { version?: unknown; values?: unknown }
    const values = raw?.values
    return raw?.version === 1 && typeof values === 'object' && values !== null && !Array.isArray(values) ? (values as Record<string, unknown>) : undefined
  } catch {
    return undefined
  }
}

export const settingsFileText = (values: Record<string, unknown>): string => `${JSON.stringify({ version: 1, values }, null, 2)}\n`

// The stored values with one setting changed, or why it was refused. Values this version does not know are kept.
export function applySet(stored: Record<string, unknown>, key: string, value: unknown, sources: SettingSources = {}): { values: Record<string, unknown> } | { deny: string } {
  const s = find(key)
  if (!s) return { deny: 'not a setting of the Dashboard or mod-kit' }
  const v = coerce(s, value, true)
  if (v === undefined) return { deny: s.kind === 'choice' ? `use one of ${s.options?.join(', ')}` : s.kind === 'boolean' ? 'use on or off' : s.kind === 'multichoice' ? 'use plain names from the list' : 'use text' }
  if (s.inverted && Array.isArray(v)) {
    // The value is the ticked names; the file keeps every other name the person could see: the machine's list, what was unticked
    // before (a marketplace removed since stays unticked, so it is not forgotten) and nothing else.
    const everyone = [...new Set([...(s.from ? sources[s.from] ?? [] : []), ...hiddenOf(stored, s), ...v])]
    return { values: { ...stored, [s.key]: everyone.filter(n => !v.includes(n)) } }
  }
  return { values: { ...stored, [s.key]: v } }
}

// The names a list with an inverted store keeps in the file (the unticked ones); a bad entry is dropped, never the rest.
function hiddenOf(stored: Record<string, unknown> | undefined, s: Setting): string[] {
  const kept = coerce(s, stored?.[s.key])
  return Array.isArray(kept) ? kept : []
}

// The marketplaces unticked in "Show panels from these marketplaces", whose panels are not shown (T-12-44).
export function hiddenMarketplaces(stored: Record<string, unknown> | undefined): string[] {
  const s = SETTINGS.find(x => x.key === 'hiddenMarketplaces')
  return s ? hiddenOf(stored, s) : []
}

// What an install from before the file kept in userConfig, read from Claude Code's settings.json (pluginConfigs): the Dashboard's
// values and mod-kit's, the install marketplace's entry over the bare one, the Dashboard's Pane colours over mod-kit's. A value that
// is not valid for its setting is left out, and so is every other plugin.
export function migrated(settingsJson: string): Record<string, unknown> {
  let configs: Record<string, { options?: Record<string, unknown> }> = {}
  try {
    const parsed = JSON.parse(settingsJson) as { pluginConfigs?: unknown }
    if (typeof parsed?.pluginConfigs === 'object' && parsed.pluginConfigs !== null) configs = parsed.pluginConfigs as typeof configs
  } catch {
    return {}
  }
  const out: Record<string, unknown> = {}
  for (const plugin of ['mod-kit', 'marketplace-dashboard'] as const) {
    const names = Object.keys(configs).filter(n => n === plugin || n.startsWith(`${plugin}@`)).sort((a, b) => a.length - b.length)
    for (const name of names) {
      const options = configs[name]?.options
      if (typeof options !== 'object' || options === null) continue
      for (const s of SETTINGS.filter(x => x.plugin === plugin)) {
        const v = coerce(s, options[s.key])
        if (v !== undefined) out[s.key] = v
      }
      // The two typed marketplace settings an older install kept: carried as they were, and read as picks (legacyMarketplaces).
      if (plugin === 'marketplace-dashboard') {
        for (const k of ['nextSteps', 'homeMarketplaces']) if (typeof options[k] === 'string' && (options[k] as string).length <= TEXT_MAX) out[k] = options[k]
      }
    }
  }
  return out
}

// Pane colours as every pane reads it: the stored value, else claude-code.
export function sharedTheme(stored: Record<string, unknown> | undefined): string {
  const s = SETTINGS.find(x => x.key === 'theme')
  return (s && (coerce(s, stored?.theme) as string | undefined)) ?? 'claude-code'
}
