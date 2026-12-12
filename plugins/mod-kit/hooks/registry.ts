import { atom, read, update } from 'claude-code'
import type { On } from 'claude-code'

import type { ModKit, ModKitPanelEntry } from '../types'
import { installedPlugins } from './installed'
import { guestSettings, kitHome, kitSettingsPath } from './settings'

// The kit noun, $.modKit.
//
// engine.create gets no engine interface, so the methods built there are only
// defaults. Each method is also the event `modKit.<method>`, and the hooks on
// those events get the full $: they keep the registry in $.state, which a kit
// hot reload keeps (T-03-00, seen live). A module variable would be lost.

// 2 (T-05b-02, D-13): adds touch(), the opt-in "just used" signal. A panel
// written for contract 1 still runs on a contract 2 kit.
// 3 (T-B154-03): adds planLoaded(), the host's "my plan state is read" signal that guests refresh on.
// 4 (T-13-21, D-22): a plugin may declare more than one panel, the extra ones in panels/<id>.json beside panel.json (a
// Dashboard older than 4 ignores them). The registry needed no new call: an entry was already keyed by plugin and panel
// id, so a second panel is a second setPanel with its own id. An extra panel's declaration names 4 or more.
// 5 (T-12-26b, D-21): a view may carry `tree`, a list of plain nodes the Dashboard draws and keeps open and selected state for,
// and a panel declaration may set `suggestPinned`. Like 4, the registry needed no new call: the view is plain data and the kit
// passes it on whole, so a guest that sends a tree needs only this number to be honest about what it needs.
// 6 (guest settings): a guest declares settings in panel.json (`settings`), the Dashboard keeps and edits them in its own file, and the
// guest reads its own through settings({ plugin }) as plain data. The registry's panel entries did not change; the call is new.
// 7 (T-12-43): a tree node's `open` action is a plain `open <path>` (the person's default app for a file, Finder for a folder),
// not the text editor, and the Dashboard draws a selected node's buttons above its detail text. The registry did not change.
// 8 (T-12-49): a tree node may carry small links (`#71 ↗`, a pull request address), a view (its count is a link that opens its children and
// buttons under the tree) and an Open in terminal button (`terminal` action). The registry did not change.
export const PANEL_CONTRACT = 8

const panels = atom({ plugin: 'mod-kit', key: 'panels' } as const, {} as Record<string, ModKitPanelEntry>, {
  shape: 'panels-2',
})

// An entry already held for the same plugin and id from a different folder is
// never overwritten: the newcomer is kept under its own key, so the host sees
// two claims instead of one silent takeover. Plugin nouns carry no caller
// identity on 2.1.319, so the plugin name is the guest's own word.
const PANEL_ID = /^[a-z0-9][a-z0-9-]{0,62}$/

// The shape every setPanel and registerPane call must have. A call that fails
// is refused with a thrown reason (the guest's try sees it), never stored:
// a stored bad entry would break the host for the whole session (eval ADV-001).
export function checkCall(e: unknown): string | undefined {
  if (typeof e !== 'object' || e === null || Array.isArray(e)) return 'mod-kit: setPanel takes one object, { id, view, plugin, root }'
  const c = e as Record<string, unknown>
  if (typeof c.id !== 'string' || !PANEL_ID.test(c.id)) return 'mod-kit: panel id must be lowercase letters, digits and hyphens'
  for (const k of ['plugin', 'root']) {
    if (c[k] !== undefined && typeof c[k] !== 'string') return 'mod-kit: plugin and root must be text when given'
  }
  return undefined
}

// touch({ plugin, root }): "my plugin was just used", for hooks and anything
// Claude Code does not report (T-05b-02). The kit only checks the shape; the
// Dashboard decides whether the plugin and folder match an install.
const PLUGIN_NAME = /^[a-z0-9][a-z0-9-]{0,62}$/

export function checkTouch(e: unknown): string | undefined {
  if (typeof e !== 'object' || e === null || Array.isArray(e)) return 'mod-kit: touch takes one object, { plugin, root }'
  const c = e as Record<string, unknown>
  if (typeof c.plugin !== 'string' || !PLUGIN_NAME.test(c.plugin)) return 'mod-kit: touch needs the plugin name, lowercase letters, digits and hyphens'
  if (c.root !== undefined && typeof c.root !== 'string') return 'mod-kit: root must be text when given'
  return undefined
}

// planLoaded({ slug }): the host says its plan state has been read (after a session start or --resume),
// so a guest that shows plan-dependent content can refresh instead of waiting for the first turn's end.
// The slug is only a hint (a plan folder name); a guest reads its own plan data. The kit stores nothing.
export function checkPlanLoaded(e: unknown): string | undefined {
  if (typeof e !== 'object' || e === null || Array.isArray(e)) return 'mod-kit: planLoaded takes one object, { slug }'
  const slug = (e as Record<string, unknown>).slug
  if (slug === undefined) return undefined
  if (typeof slug !== 'string') return 'mod-kit: planLoaded slug must be text when given'
  if (slug.length > 120) return 'mod-kit: planLoaded slug is too long'
  if (slug !== '' && !/^[A-Za-z0-9][A-Za-z0-9._-]*$/.test(slug)) return 'mod-kit: planLoaded slug is not a plain folder name'
  return undefined
}

// settings({ plugin }): the values the Dashboard keeps for one guest, as plain data (contract 6). The kit only checks the shape.
export function checkSettingsCall(e: unknown): string | undefined {
  if (typeof e !== 'object' || e === null || Array.isArray(e)) return 'mod-kit: settings takes one object, { plugin }'
  const plugin = (e as Record<string, unknown>).plugin
  if (typeof plugin !== 'string' || !PLUGIN_NAME.test(plugin)) return 'mod-kit: settings needs the plugin name, lowercase letters, digits and hyphens'
  return undefined
}

export function keyFor(all: Record<string, ModKitPanelEntry>, e: { id: string; plugin?: string; root?: string }) {
  const key = `${e.plugin ?? ''}:${e.id}`
  const held = all[key]
  return held && held.root !== e.root ? `${e.plugin ?? ''}@${e.root ?? ''}:${e.id}` : key
}

// The version in plugin.json text, drawn only when it looks like semver (at
// most 40 characters), so no control text reaches a pane. Empty otherwise.
export function kitVersion(text: string): string {
  try {
    const parsed = JSON.parse(text) as unknown
    const v = typeof parsed === 'object' && parsed !== null ? (parsed as { version?: unknown }).version : undefined
    return typeof v === 'string' && v.length <= 40 && /^\d+\.\d+\.\d+(?:-[0-9A-Za-z.-]+)?$/.test(v) ? v : ''
  } catch {
    return ''
  }
}

export function registerKitNoun(on: On) {
  on('engine.create', async (_$, e, next) => {
    const built = await next(e)
    const modKit: ModKit = {
      contractVersion: async () => PANEL_CONTRACT,
      setPanel: async () => 0,
      registerPane: async () => 0,
      listPanels: async () => [],
      installedPlugins: async () => [],
      version: async () => '',
      openCheck: async () => 0,
      touch: async () => 0,
      planLoaded: async () => 0,
      settings: async () => ({}),
    }
    return { ...built, modKit }
  })

  on('modKit.contractVersion', async () => ({ value: PANEL_CONTRACT }))

  // The kit's own version, from its plugin.json, so the Dashboard can show it
  // (T-04-07). A --plugin-dir kit is in no install record, so nobody else can
  // read it. Empty when the file cannot be read.
  on('modKit.version', async $ => {
    try {
      return { value: kitVersion(String(await $.fs.read(`${$.plugin.root}/.claude-plugin/plugin.json`))) }
    } catch {
      return { value: '' }
    }
  })

  // Keyed by plugin and id together: the same guest's hot reload replaces its
  // own entry, and another plugin reusing an id never overwrites it.
  on('modKit.setPanel', async ($, e) => {
    const bad = checkCall(e)
    if (bad) throw new Error(bad)
    await update($, panels, all => ({ ...all, [keyFor(all, e)]: { id: e.id, view: e.view, plugin: e.plugin, root: e.root } }))
    return { value: Object.keys(await read($, panels)).length }
  })

  on('modKit.registerPane', async ($, e) => {
    const bad = checkCall(e)
    if (bad) throw new Error(bad)
    await update($, panels, all => ({ ...all, [keyFor(all, e)]: { id: e.id, paneId: e.paneId, plugin: e.plugin, root: e.root } }))
    return { value: Object.keys(await read($, panels)).length }
  })

  // Stores nothing: guests listening on modKit.planLoaded get the call, the kit only checks its shape (contract 3).
  // It passes the call on (next), so every guest's hook runs and the noun's own method answers 0.
  on('modKit.planLoaded', async (_$, e, next) => {
    const bad = checkPlanLoaded(e)
    if (bad) throw new Error(bad)
    return next(e)
  })

  // Stores nothing: a host listening on modKit.touch (the Dashboard) gets the call.
  on('modKit.touch', async (_$, e) => {
    const bad = checkTouch(e)
    if (bad) throw new Error(bad)
    return { value: 0 }
  })

  // A guest's own settings from the Dashboard's file (contract 6): a guest sends its plugin name and gets plain data back. No file or
  // no Dashboard gives {}, so the guest lays nothing over its declared defaults. The env names are spelled where they are read.
  on('modKit.settings', async ($, e) => {
    const bad = checkSettingsCall(e)
    if (bad) throw new Error(bad)
    try {
      const home = kitHome({ override: await $.env.get('MARKETPLACE_DASHBOARD_HOME'), configDir: await $.env.get('CLAUDE_CONFIG_DIR'), home: await $.env.get('HOME') })
      const path = kitSettingsPath(home)
      return { value: guestSettings(path ? String(await $.fs.read(path)) : undefined, e.plugin) }
    } catch {
      return { value: {} }
    }
  })

  on('modKit.listPanels', async $ => ({ value: Object.values(await read($, panels)) }))

  on('modKit.installedPlugins', async $ => ({ value: await installedPlugins($) }))
}
