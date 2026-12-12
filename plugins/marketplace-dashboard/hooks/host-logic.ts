// The host's checks as plain logic. No engine here, so claude plugin test can
// drive it directly; register.tsx feeds it from $.modKit and the file system.
//
// Load-time check only: required keys, id shape and contract version, done in
// TypeScript with no process started. The full schema plus AIQA check runs in
// the background (T-03-04). The shapes mirror the mod panel
// schema and the mod view schema.

import { LIMITS } from './view-limits'
import { GUEST_SETTINGS_CONTRACT, checkGuestSettings } from './guest-settings'
import type { GuestSetting } from './guest-settings'
import { checkTree, dropBadLinks } from './tree-contract'
import type { TreeNode } from './tree-contract'

// `rowLines` (a view row as its screen lines) is a mod-kit catalogue piece, in layout.ts (T-11-16 item 7); re-exported so callers keep one import.
export { rowLines } from './layout'
import { cellWidth, clipCells } from './layout'

export type PanelDecl = {
  id: string
  title: string
  contractVersion: number
  requiredState: string[]
  sourceMarketplace: string
  paneId?: string
  description?: string
  // Panel contract 5: the plugin asks to be pinned until the person sets their own pins.
  suggestPinned?: boolean
  // Panel contract 6: the settings the guest keeps in the Dashboard's settings file (guest-settings.ts). panel.json only.
  settings?: GuestSetting[]
}

export type ViewLevel = 'ok' | 'warn' | 'fail' | 'info'
// `command`: set only by the host's own Next steps rows, which the host draws as a title, the command and one Copy button. The guest
// contract has no such field, so the host reads it from a built-in's row only.
export type ViewRow = { label: string; value?: string; status?: ViewLevel; command?: string }
export type View = {
  title: string
  status?: { level: ViewLevel; text: string }
  sections: { heading?: string; rows: ViewRow[] }[]
  commands?: { label: string; command: string }[]
  // Panel contract 5: a selectable tree the host draws (tree-contract.ts).
  tree?: TreeNode[]
}

export type Check<T = undefined> = T extends undefined ? { ok: true } | { ok: false; reason: string } : { ok: true; panel: T } | { ok: false; reason: string }

export type Registered = { id: string; view?: unknown; paneId?: string; plugin?: string; root?: string }

// True when the registry already holds exactly this view for this guest (same plugin, id and
// folder), so a setPanel that repeats it is not a change and the host need not refresh
// (KTLO B-154, MOD-202). The registry is the source of truth, not a copy the guest keeps: a
// guest's own "unchanged" cache would outlive a reloaded host. A registered pane, a call with
// no view, and a view that cannot be compared (a loop, or a registry that is not a list) all
// count as a change.
export function viewUnchanged(held: readonly Registered[], call: Registered): boolean {
  if (!Array.isArray(held) || call.view === undefined) return false
  const same = held.find(h => h && h.id === call.id && h.plugin === call.plugin && h.root === call.root)
  if (!same || same.view === undefined || same.paneId !== undefined) return false
  try {
    return JSON.stringify(same.view) === JSON.stringify(call.view)
  } catch {
    return false
  }
}

export type PanelState = 'pass' | 'fail' | 'declared-not-registered'

export type PanelRow = {
  id: string
  title: string
  plugin: string | undefined
  state: PanelState
  reason?: string
  view?: View
  paneId?: string
  // From `panels/<id>.json` rather than `panel.json` (panel contract 4, D-22): its key adds the panel id.
  extra?: true
  // The panel is for a newer contract than this Dashboard draws (contract 5 handshake): the fix is a newer Dashboard.
  needsNewerDashboard?: true
  // From the panel's declaration (contract 5).
  suggestPinned?: true
  // Pull request links the guest sent that were dropped because the address is not a pull request address on https (contract 8).
  droppedLinks?: number
}

// A guest's view with the links that break the one link rule taken out of its tree; the view as it came when nothing was dropped.
function withoutBadLinks(view: unknown): { view: unknown; dropped: number } {
  if (!isObject(view) || view.tree === undefined) return { view, dropped: 0 }
  const out = dropBadLinks(view.tree)
  return out.dropped === 0 ? { view, dropped: 0 } : { view: { ...view, tree: out.tree }, dropped: out.dropped }
}

const ID = /^[a-z0-9][a-z0-9-]{0,62}$/
const STATE_KEY = /^[a-z0-9-]+\.[A-Za-z0-9_.-]+$/
const PANEL_REQUIRED = ['id', 'title', 'contractVersion', 'requiredState', 'sourceMarketplace'] as const
const PANEL_KEYS = new Set<string>([...PANEL_REQUIRED, 'paneId', 'description', 'suggestPinned', 'settings'])
const LEVELS = new Set(['ok', 'warn', 'fail', 'info'])

// Guest text is drawn in the person's terminal: drop control characters
// (escape sequences, bell) and bidi overrides, and fold newlines into spaces
// (eval SEC-004).
export function safeText(text: unknown): string {
  return String(text ?? '')
    .replace(/[\r\n\t]+/g, ' ')
    // eslint-disable-next-line no-control-regex
    .replace(/[\u0000-\u001f\u007f-\u009f\u200e\u200f\u202a-\u202e\u2066-\u2069]/g, '')
}

const isObject = (x: unknown): x is Record<string, unknown> => typeof x === 'object' && x !== null && !Array.isArray(x)
const isText = (x: unknown, max: number) => typeof x === 'string' && x.length > 0 && x.length <= max

// Extra panels (panel contract 4, plan decision D-22, T-13-21): a plugin may declare more than one panel. The first
// is `panel.json`, as ever. Each other one is `panels/<id>.json` at the plugin root, shaped exactly like it, and a
// Dashboard older than contract 4 never opens that folder, so it keeps drawing the first panel. The file name is the
// panel id, which is why an id is a safe name (no dot, no path character) and why the id inside must equal it.
export const EXTRA_PANEL_CONTRACT = 4
export const MAX_EXTRA_PANELS = 8
// The newest panel contract this Dashboard draws (T-12-26b, D-21). 5 adds the tree in a view and `suggestPinned`; 6 adds `settings`
// (guest-settings.ts). A panel declared for a newer contract is not drawn and says so: it is a Dashboard to update, not a plugin to install.
export const HOST_CONTRACT = 8
// `suggestPinned` came with contract 5.
export const SUGGEST_PINNED_CONTRACT = 5
// A file in panels/ is read only when its name is a safe id plus `.json`.
export const PANEL_FILE = /^([a-z0-9][a-z0-9-]{0,62})\.json$/

// A panel's key: the plugin name for the first panel, so every setting kept before extra panels (a pin, a consent
// answer) still applies to it, and `<plugin>/<panel id>` for an extra one. A copy of a plugin is keyed by plugin name,
// a panel by plugin name and panel id.
// A guest names its own plugin, so a name that holds a slash (which no installed plugin's does) is kept apart as
// `guest:<name>`, and can never take the key of another plugin's extra panel.
export const panelKey = (plugin: string, panel?: string): string => (panel === undefined ? (plugin.includes('/') ? `guest:${plugin}` : plugin) : `${plugin}/${panel}`)

// `extra` is the file name without `.json` when the declaration is a `panels/<id>.json`, else undefined (panel.json).
export function checkPanelJson(raw: unknown, extra?: string): Check<PanelDecl> {
  const file = extra === undefined ? 'panel.json' : `panels/${extra}.json`
  if (!isObject(raw)) return { ok: false, reason: `${file} is not a JSON object` }
  for (const key of PANEL_REQUIRED) {
    if (!(key in raw)) return { ok: false, reason: `${file} is missing ${key}` }
  }
  const unknown = Object.keys(raw).find(k => !PANEL_KEYS.has(k))
  if (unknown) return { ok: false, reason: `${file} has an unknown key: ${unknown}` }
  if (typeof raw.id !== 'string' || !ID.test(raw.id)) return { ok: false, reason: `${file} id must be lowercase letters, digits and hyphens` }
  if (extra !== undefined && raw.id !== extra) return { ok: false, reason: `${file} id must be ${extra}, the same as its file name` }
  if (!isText(raw.title, 40)) return { ok: false, reason: `${file} title must be 1 to 40 characters` }
  if (typeof raw.contractVersion !== 'number' || !Number.isInteger(raw.contractVersion) || raw.contractVersion < 1) {
    return { ok: false, reason: `${file} contractVersion must be a whole number of 1 or more` }
  }
  if (extra !== undefined && raw.contractVersion < EXTRA_PANEL_CONTRACT) {
    return { ok: false, reason: `${file} contractVersion must be ${EXTRA_PANEL_CONTRACT} or more: extra panels came with panel contract ${EXTRA_PANEL_CONTRACT}` }
  }
  if (!Array.isArray(raw.requiredState) || !raw.requiredState.every(k => typeof k === 'string' && STATE_KEY.test(k))) {
    return { ok: false, reason: `${file} requiredState must list state as <plugin>.<key>` }
  }
  if (!isText(raw.sourceMarketplace, 200)) return { ok: false, reason: `${file} sourceMarketplace must be a marketplace name` }
  if (raw.paneId !== undefined && (typeof raw.paneId !== 'string' || !ID.test(raw.paneId))) {
    return { ok: false, reason: `${file} paneId must be lowercase letters, digits and hyphens` }
  }
  if (raw.suggestPinned !== undefined) {
    if (typeof raw.suggestPinned !== 'boolean') return { ok: false, reason: `${file} suggestPinned must be true or false` }
    if (raw.contractVersion < SUGGEST_PINNED_CONTRACT) {
      return { ok: false, reason: `${file} suggestPinned came with panel contract ${SUGGEST_PINNED_CONTRACT}: contractVersion must be ${SUGGEST_PINNED_CONTRACT} or more` }
    }
  }
  if (raw.settings !== undefined) {
    if (extra !== undefined) return { ok: false, reason: `${file} settings belong in panel.json, the first panel` }
    if (raw.contractVersion < GUEST_SETTINGS_CONTRACT) {
      return { ok: false, reason: `${file} settings came with panel contract ${GUEST_SETTINGS_CONTRACT}: contractVersion must be ${GUEST_SETTINGS_CONTRACT} or more` }
    }
    const settings = checkGuestSettings(raw.settings, file)
    if (!settings.ok) return settings
  }
  return { ok: true, panel: raw as PanelDecl }
}

// Said after a panel that declares settings cannot be drawn for want of a newer Dashboard or kit: the guest still runs, on the
// defaults it declared, because nothing here can keep or hand it a value (panel contract 6).
export const RUNS_ON_DEFAULTS = '. The plugin runs on its default settings until then.'

export function checkView(view: unknown): Check {
  if (!isObject(view)) return { ok: false, reason: 'view is not an object' }
  if (!('title' in view)) return { ok: false, reason: 'view is missing title' }
  if (!isText(view.title, LIMITS.title)) return { ok: false, reason: 'view title must be 1 to 80 characters' }
  if (!Array.isArray(view.sections)) return { ok: false, reason: 'view is missing sections' }
  if (view.status !== undefined) {
    if (!isObject(view.status) || !LEVELS.has(String(view.status.level))) {
      return { ok: false, reason: 'view status level must be ok, warn, fail or info' }
    }
    if (!isText(view.status.text, LIMITS.status)) return { ok: false, reason: 'view status needs text' }
  }
  for (const [s, section] of view.sections.entries()) {
    if (!isObject(section) || !Array.isArray(section.rows)) return { ok: false, reason: `view section ${s + 1} has no rows` }
    if (section.heading !== undefined && !isText(section.heading, LIMITS.heading)) {
      return { ok: false, reason: `view section ${s + 1} has a heading that is not text` }
    }
    for (const [r, row] of section.rows.entries()) {
      if (!isObject(row) || !isText(row.label, LIMITS.label)) return { ok: false, reason: `view row ${r + 1} in section ${s + 1} has no label` }
      if (row.value !== undefined && typeof row.value !== 'string') {
        return { ok: false, reason: `view row ${r + 1} in section ${s + 1} has a value that is not text` }
      }
      if (row.status !== undefined && !LEVELS.has(String(row.status))) {
        return { ok: false, reason: `view row ${r + 1} in section ${s + 1} has an unknown status` }
      }
    }
  }
  if (view.commands !== undefined) {
    if (!Array.isArray(view.commands) || !view.commands.every(c => isObject(c) && isText(c.label, LIMITS.commandLabel) && isText(c.command, LIMITS.command))) {
      return { ok: false, reason: 'view commands each need a label and a command' }
    }
  }
  if (view.tree !== undefined) {
    const t = checkTree(view.tree)
    if (!t.ok) return t
  }
  const extra = Object.keys(view).find(k => !['title', 'status', 'sections', 'commands', 'tree'].includes(k))
  if (extra) return { ok: false, reason: `view has an unknown key: ${extra}` }
  return { ok: true }
}

// A guest names its own plugin and root (noun events carry no caller identity
// on 2.1.319). A claim to an installed plugin's name from another folder is
// relabelled, so it can never match that plugin's panel.json (review finding 1).
// A guest that sends the real plugin's folder is not caught: that limit is
// stated in the README.
// Another version folder of the same installed plugin in the plugin cache
// (`.../plugins/cache/<marketplace>/<plugin>/<version>`): the session still runs
// the copy it loaded before an update. That is a version gap, not an impostor
// (user report 2026-11-12: search 0.11.0 running, 0.11.1 installed, asked as if
// from another marketplace). It is read as the installed copy until the session
// reloads, so the version line shows the installed version, not the running one.
// The last folder must look like a version (starts with a letter or digit), so `.` and `..` never match.
const CACHE_VERSION = /^(\/.+\/plugins\/cache\/[^/]+\/[^/]+)\/[A-Za-z0-9][A-Za-z0-9._+-]*\/?$/
export function sameCacheFolder(root: string | undefined, real: string): boolean {
  const a = root ? CACHE_VERSION.exec(root)?.[1] : undefined
  return !!a && a === CACHE_VERSION.exec(real)?.[1]
}

export function verifyGuests(registered: Registered[], installed: { name: string; root?: string }[]): Registered[] {
  const rootOf = new Map(installed.filter(p => p.root).map(p => [p.name, p.root as string]))
  return registered.map(r => {
    const real = r.plugin ? rootOf.get(r.plugin) : undefined
    // A version gap is read as the installed copy, so the rest of the refresh sees one
    // plugin from one folder (code review: keeping the old root declared it twice, with
    // no marketplace, and the consent question came back under the plain name).
    if (real && r.root !== real && sameCacheFolder(r.root, real)) return { ...r, root: real }
    if (real && r.root !== real) return { ...r, plugin: `${r.plugin} (unverified: ${r.root ?? 'no root'})` }
    return r
  })
}

// The row for a panel registered with the kit that no installed plugin lists, in plain words (no file names).
export const STRAY_PANEL_REASON = 'a plugin registered this panel, but no installed plugin lists it, so it is not shown'

// One row per panel the host knows about, from what installed plugins declare
// in panel.json and what guests have registered with the kit.
export function panelRows(
  declared: { plugin: string; root?: string; panel?: string; result: Check<PanelDecl> }[],
  registered: Registered[],
  kitContract: number,
): PanelRow[] {
  // Panels match on plugin and id together: another plugin reusing an id never
  // takes over a declared panel (review finding 1).
  const byId = new Map<string, Registered[]>()
  for (const r of registered) byId.set(r.id, [...(byId.get(r.id) ?? []), r])
  const rows: PanelRow[] = []
  const declaredIds = new Set<string>()
  // The ids each plugin's own panel files declare now, so a registration under any other id from that plugin is a leftover.
  const declaredByPlugin = new Map<string, Set<string>>()
  // A broken panel.json explains every registration its plugin made; a broken panels/<id>.json only the one under its own
  // name, so a good panel beside it is judged on its own (D-22).
  const brokenPlugins = new Set<string>()
  const brokenPanels = new Set<string>()

  for (const { plugin, root, panel: extra, result } of declared) {
    if (!result.ok) {
      if (extra === undefined) {
        brokenPlugins.add(plugin)
        rows.push({ id: plugin, title: plugin, plugin, state: 'fail', reason: result.reason })
      } else {
        brokenPanels.add(`${plugin}\n${extra}`)
        rows.push({ id: extra, title: extra, plugin, state: 'fail', reason: result.reason, extra: true })
      }
      continue
    }
    const { id, title, contractVersion, paneId, suggestPinned, settings } = result.panel
    const onDefaults = settings?.length ? RUNS_ON_DEFAULTS : ''
    declaredIds.add(id)
    declaredByPlugin.set(plugin, (declaredByPlugin.get(plugin) ?? new Set<string>()).add(id))
    const base = { id, title, plugin, ...(extra === undefined ? {} : { extra: true as const }), ...(suggestPinned ? { suggestPinned: true as const } : {}) }
    if (contractVersion > HOST_CONTRACT) {
      rows.push({ ...base, state: 'fail', needsNewerDashboard: true, reason: `needs a newer Dashboard: this panel is for panel contract ${contractVersion}, this Dashboard draws up to ${HOST_CONTRACT}${onDefaults}` })
      continue
    }
    if (contractVersion > kitContract) {
      rows.push({ ...base, state: 'fail', reason: `needs panel contract ${contractVersion}, mod-kit has ${kitContract}${onDefaults}` })
      continue
    }
    const claims = byId.get(id) ?? []
    // The entry from the folder this panel.json was read from wins, whatever
    // order the guests registered in.
    const fromHere = (r: Registered) => r.plugin === plugin && (!root || !r.root || r.root === root)
    const entry = claims.find(fromHere)
    if (!entry && claims.length > 0) {
      const who = claims.map(c => (c.plugin === plugin && c.root ? `${c.plugin} from ${c.root}` : c.plugin ?? 'unnamed'))
      rows.push({ ...base, state: 'fail', reason: `registered by another plugin (${who.join(', ')})` })
    } else if (!entry) {
      rows.push({ ...base, state: 'declared-not-registered', reason: 'its panel did not load: reload plugins, or turn mods on' })
    } else if (paneId || entry.paneId) {
      rows.push({ ...base, state: 'pass', paneId: entry.paneId ?? paneId })
    } else {
      // A link that is not a pull request address is dropped (and counted), so one bad address never takes the guest's tree away.
      const cleaned = withoutBadLinks(entry.view)
      const check = checkView(cleaned.view)
      rows.push(check.ok ? { ...base, state: 'pass', view: cleaned.view as View, ...(cleaned.dropped > 0 ? { droppedLinks: cleaned.dropped } : {}) } : { ...base, state: 'fail', reason: check.reason })
    }
  }

  for (const entry of registered) {
    if (typeof entry.id !== 'string') {
      rows.push({ id: `unnamed-${rows.length}`, title: entry.plugin ?? 'unnamed', plugin: entry.plugin, state: 'fail', reason: 'registered without a panel id' })
      continue
    }
    // A guest whose own panel.json is broken already has its row, with the reason; so has one whose panels/<id>.json is.
    const explained = !!entry.plugin && (brokenPlugins.has(entry.plugin) || brokenPanels.has(`${entry.plugin}\n${entry.id}`))
    // A plugin that declares panels and registered another id is an older copy still loaded in this session (a panel renamed
    // since: a reload does not clear it, a restart does): nothing is wrong now, so no row (S1).
    const leftover = !!entry.plugin && declaredByPlugin.has(entry.plugin) && !declaredByPlugin.get(entry.plugin)?.has(entry.id)
    if (!declaredIds.has(entry.id) && !explained && !leftover) {
      rows.push({ id: entry.id, title: entry.id, plugin: undefined, state: 'fail', reason: STRAY_PANEL_REASON })
    }
  }

  const rank = (r: PanelRow) => (r.state === 'pass' ? 0 : r.state === 'declared-not-registered' ? 1 : 2)
  return rows.sort((a, b) => rank(a) - rank(b) || String(a.title).localeCompare(String(b.title)))
}

// One panel per plugin, not one per copy (T-12-14, T-12-16 a). Identical copies (the same plugin name more than once, from one
// marketplace or two) are folded to one: the one whose folder registered with the kit (`registeredRoots`, `<plugin>\n<root>`), else
// the first. A same-named copy would match the same registered panel and draw twice. The kept copy's marketplace is the one consent
// is asked about. `copies` says how many were declared for a kept plugin, when several were folded into it: the heading shows it.
//
// D-22 (extra panels): the fold is per plugin name AND panel id. `panel` is the extra panel's id (the first panel, panel.json, has
// none). `copies` is keyed by `panelKey` (the plugin name for the first panel, `<plugin>/<id>` for an extra one).
export function oneCopyEach<T extends { plugin: string; root?: string; panel?: string }>(
  declared: T[],
  registeredRoots: ReadonlySet<string> = new Set(),
): { kept: T[]; dropped: string[]; copies: Record<string, number> } {
  const groups = new Map<string, T[]>()
  const groupOf = (d: T) => `${d.plugin}\n${d.panel ?? ''}`
  for (const d of declared) groups.set(groupOf(d), [...(groups.get(groupOf(d)) ?? []), d])
  const dropped = new Set<T>()
  const copies: Record<string, number> = {}
  for (const list of groups.values()) {
    const isRegistered = (d: T) => d.root !== undefined && registeredRoots.has(`${d.plugin}\n${d.root}`)
    let keep = list[0] as T
    for (const d of list.slice(1)) {
      if (isRegistered(d) && !isRegistered(keep)) {
        dropped.add(keep)
        keep = d
      } else dropped.add(d)
    }
    if (list.length > 1) copies[panelKey(keep.plugin, keep.panel)] = list.length
  }
  return { kept: declared.filter(d => !dropped.has(d)), dropped: [...dropped].map(d => d.plugin), copies }
}

// A line is blank when it has no text and no buttons. A button-only line (`[ Open ]`) has no text but is
// not a gap: treating it as one left the next heading flush under it (T-12-16 b).
export function isBlankLine(l: { text: string; buttons?: readonly unknown[]; indent?: number } | undefined): boolean {
  return l !== undefined && l.text === '' && !(l.buttons && l.buttons.length > 0)
}

// A guest's rule note without its code ("PNL-002: ..."): the pane says the sentence, the validator keeps the code (T-12-16 c).
export function plainNote(line: string): string {
  return line.replace(/^[A-Z]{2,5}-\d{1,4}:\s*/, '')
}

// A status that says the pane is empty or waiting, so it is drawn muted rather than as information (T-12-16 e).
// Statuses are the Dashboard's and the guests' own short lines; a clipped real line ending in an ellipsis is not one.
export function isIdleText(text: string): boolean {
  return /^\(?\d* ?(no|nothing|not yet|waiting|checking|searching|reading|loading|more)\b/i.test(text.trim()) || /\b(yet|needs a plan)\b/i.test(text)
}

// A row label that says there is nothing: "no tasks", "(3 more options in the question box)". Stricter than a status:
// a real row such as "Reading list review" or a task that starts "No em dashes" is not one.
export function isIdleRow(label: string): boolean {
  const t = label.trim()
  return /^\(\d+ more\b/.test(t) || (/^(no|nothing)\b/i.test(t) && t.split(/\s+/).length <= 3)
}

// A panel's title with the number of identical copies folded into it, when there were several.
export function copiesNote(title: string, copies: number | undefined): string {
  return copies && copies > 1 ? `${title} (${copies} copies)` : title
}

// The Dashboard declares no panel of its own through panel.json: its panels are drawn by the host. A copy of it that shows up
// among the declared panels (this running copy's folder, or any other copy under its own name) is never a guest.
const HOST_NAME = /^marketplace-dashboard$/
export function withoutHostPanels<T extends { plugin: string; root?: string }>(declared: T[], selfRoot: string): T[] {
  return declared.filter(d => !HOST_NAME.test(d.plugin) && !(d.root && selfRoot && d.root.replace(/\/+$/, '') === selfRoot.replace(/\/+$/, '')))
}

// Panel order (T-05b-03, decision D-13). Each slot is one panel the pane draws:
// Session control ('sessions'), Mod check, or a guest (keyed by its plugin). `plugins`
// are the names whose activity moves it (the `used` order, newest first).
//   1. pinned panels, in the order pinned (`sticky`); use never moves them
//   2. moving panels, most recently used first
//   3. panels never used: those in `preferred` in that order, then the rest
//      alphabetically by title
// Only working ('pass') panels take part: not-registered panels follow,
// then failing ones, each alphabetically, as before.
export type Slot = { key: string; title: string; plugins: string[]; state: PanelState }

// A row's key in the order: a guest is its plugin name.
// 'next-steps', 'sessions', 'decision' and 'config' are the built-in panels' keys, so a guest
// plugin with any of those names is keyed 'guest:<name>' and can never stand in
// for one (eval review; next-steps added with the Next steps panel, TECH-001; sessions with Session control, 0.12.0; decision with the Decision panel, 0.13.0).
const RESERVED_KEYS = new Set(['next-steps', 'sessions', 'decision', 'config'])

//
// An extra panel (panels/<id>.json, D-22) is keyed `<plugin>/<id>`: the key holds a slash, which no built-in key and no
// plugin name does (a guest that names itself with a slash is keyed `guest:<name>`, see `panelKey`), so it can never stand
// in for one, and the plugin's first panel keeps the plugin name it always had.
export function slotKey(row: { builtin?: true; id: string; plugin?: string; extra?: true }): string {
  if (row.builtin) return row.id
  const name = row.plugin ?? row.id
  if (row.extra) return panelKey(name, row.id)
  return RESERVED_KEYS.has(name) ? `guest:${name}` : panelKey(name)
}

// Panels the Dashboard draws itself, by the id a guest would declare to take one over (T-12-26b, D-21). A plugin that is installed and
// shown and declares one of these ids replaces the built-in, so the person never sees two. Absent or hidden (consent) means the
// built-in stays.
export const BUILTIN_PANEL_IDS: readonly string[] = ['sessions', 'next-steps']
export function yieldedBuiltins(shownRows: readonly { id: string; builtin?: true }[]): Set<string> {
  const out = new Set<string>()
  for (const r of shownRows) if (!r.builtin && BUILTIN_PANEL_IDS.includes(r.id)) out.add(r.id)
  return out
}

// The hang of a row that wraps (2026-12-09 design evaluation, fault 5): a row with no value that is one of the pane's own idle messages
// ("Not checked yet: press Open ...") carries on under its own start. Every other row, including a
// real item that happens to say "yet", continues 2 further in, so one item never reads as the next. The messages are named exactly, never matched by a word.
export const rowHang = (label: string, value: string | undefined, idle: readonly string[]): number => (!value && idle.includes(label) ? 0 : 2)

// Session control starts pinned (0.12.0); a person can unpin it.
export const DEFAULT_STICKY: readonly string[] = ['sessions']

// Put a freshly drawn built-in row in place of the one with its id, leaving every other row the same
// object. No such row: the very same list comes back, so the caller knows to draw in full (T-B155-04).
export function swapRow<T extends { builtin?: true; id: string }>(rows: readonly T[], row: T): readonly T[] {
  if (!rows.some(r => r.builtin && r.id === row.id)) return rows
  return rows.map(r => (r.builtin && r.id === row.id ? row : r))
}

export function orderPanels(slots: readonly Slot[], sticky: readonly string[], used: readonly string[], preferred: readonly string[] = []): string[] {
  const pinAt = (s: Slot) => sticky.indexOf(s.key)
  const usedAt = (s: Slot) => {
    const hits = s.plugins.map(p => used.indexOf(p)).filter(i => i >= 0)
    return hits.length ? Math.min(...hits) : -1
  }
  const byTitle = (a: Slot, b: Slot) => a.title.localeCompare(b.title) || a.key.localeCompare(b.key)
  const prefAt = (s: Slot) => {
    const i = preferred.indexOf(s.key)
    return i < 0 ? Number.MAX_SAFE_INTEGER : i
  }
  // The Tools band closes the screen (T-12-18): Next steps, then Config, after every panel with content.
  const toolsAt = (s: Slot) => ({ 'next-steps': 1, config: 2 })[s.key as 'config'] ?? 0
  const tier = (s: Slot) => (s.state !== 'pass' ? 3 : pinAt(s) >= 0 ? 0 : usedAt(s) >= 0 ? 1 : 2)
  const group = (s: Slot) => (s.state === 'pass' ? 0 : s.state === 'declared-not-registered' ? 1 : 2)
  const seen = new Set<string>()
  const unique = slots.filter(s => !seen.has(s.key) && seen.add(s.key))
  return unique
    .sort((a, b) => {
      const ga = group(a), gb = group(b)
      if (ga !== gb) return ga - gb
      const ta = tier(a), tb = tier(b)
      if (ta !== tb) return ta - tb
      if (ta === 0) return pinAt(a) - pinAt(b)
      if (ta === 1) return usedAt(a) - usedAt(b) || byTitle(a, b)
      if (ta === 2) return prefAt(a) - prefAt(b) || toolsAt(a) - toolsAt(b) || byTitle(a, b)
      return byTitle(a, b)
    })
    .map(s => s.key)
}

// A panel heading (D-14 polish): a rule line, "── Title (pinned) ─────", filled
// to the pane width less the toggle button beside it, at least two rules long.
// The title, a rule of at least 2 and the button always fit on one line (review 2026-12-07: at 120 columns the rule
// and [ Unpin ] wrapped onto two more lines). When the full title does not fit, (pinned) goes first, then each
// shorter title in `shorter`, then the last one is cut with an ellipsis. Measured in screen columns.
// "Session control (3)" is "Session control (3, pinned)": one bracketed note, never two. Any other title takes "(pinned)".
export const pinnedTitle = (title: string): string => (/ \(\d+\)/.test(title) ? title.replace(/ \((\d+)\)/, ' ($1, pinned)') : `${title} (pinned)`)
export function panelHeading(title: string, pinned: boolean, width: number, buttonWidth: number, shorter: string[] = []): string {
  const room = width - buttonWidth - (buttonWidth ? 1 : 0)
  // Under 7 columns even '── … ──' does not fit, so the title goes and the heading is a rule of the room it has
  // (code review, PR 704: at 14 columns with [ Unpin ] the heading wrapped).
  if (room < 7) return '─'.repeat(Math.max(0, room))
  const make = (t: string) => `── ${t} `
  const tries = [...(pinned ? [pinnedTitle(title)] : []), title, ...shorter]
  const fits = tries.find(t => cellWidth(make(t)) + 2 <= room)
  const text = fits !== undefined ? make(fits) : make(clipCells(tries[tries.length - 1] ?? title, Math.max(1, room - 6)))
  return text + '─'.repeat(Math.max(2, room - cellWidth(text)))
}

// The line the pane adds under its Refresh row when its body is taller than the pane (register.tsx `finish`).
// One function, so the Decision panel reserves exactly the text the pane draws.
export const scrollNotice = (lines: number | string) => `${lines} lines: scroll with the wheel, or PgUp and PgDn while the pane is focused`
