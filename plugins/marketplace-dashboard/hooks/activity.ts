import { sameCacheFolder } from './host-logic'

// Which plugin a piece of activity belongs to (T-05b-01, decision D-13), so the
// Dashboard can move that plugin's panel up. Plain logic, no engine.
//
// Credit is by name only, and only to an installed plugin:
//   - a Skill call or a typed command `<plugin>:<name>`
//   - an Agent (or older Task) call whose subagent_type is `<plugin>:<agent>`
//   - an MCP tool on a plugin's own server: Claude Code names those
//     `mcp__plugin_<plugin>_<server>__<tool>` (a server with source "plugin").
// Built-in tools, built-in skills and names no installed plugin owns count for
// nobody. Hooks are not seen at all: a plugin reports those itself (T-05b-02).

// Plugin names are lowercase letters, digits and hyphens, never underscores,
// so the first underscore after `plugin_` ends the plugin's name.
const MCP_PLUGIN_TOOL = /^mcp__plugin_([a-z0-9][a-z0-9-]*)_[^_].*__.+$/
const QUALIFIED = /^([a-z0-9][a-z0-9-]*):[A-Za-z0-9][\w.-]*$/

function owner(name: unknown, installed: ReadonlySet<string>): string | undefined {
  if (typeof name !== 'string') return undefined
  const plugin = QUALIFIED.exec(name.trim())?.[1]
  return plugin && installed.has(plugin) ? plugin : undefined
}

export function pluginOfMcpTool(tool: string): string | undefined {
  return MCP_PLUGIN_TOOL.exec(tool)?.[1]
}

export type ToolActivity = { tool: string; skill?: unknown; subagent_type?: unknown }

export function creditTool(e: ToolActivity, installed: ReadonlySet<string>): string | undefined {
  if (e.tool === 'Skill') return owner(e.skill, installed)
  if (e.tool === 'Agent' || e.tool === 'Task') return owner(e.subagent_type, installed)
  const mcp = pluginOfMcpTool(e.tool)
  return mcp && installed.has(mcp) ? mcp : undefined
}

export function creditCommand(name: string | undefined, installed: ReadonlySet<string>): string | undefined {
  return owner(name, installed)
}

// The plugins used most recently, newest first, each once (at most MAX_USED).
// A newly used plugin goes to the front, so the one before it moves down one place.
export const MAX_USED = 50

export function noteUse(order: readonly string[], plugin: string | undefined): string[] {
  if (!plugin) return [...order]
  return [plugin, ...order.filter(p => p !== plugin)].slice(0, MAX_USED)
}

// $.modKit.touch({ plugin, root }) from a guest (T-05b-02): credited only to an
// installed plugin, and only from its install folder when the record has one.
// A --plugin-dir copy has no install root, so only its name is checked: the same
// limit guest panels have (verifyGuests in host-logic.ts).
const NAME = /^[a-z0-9][a-z0-9-]{0,62}$/

export function creditTouch(e: unknown, installed: readonly { name: string; root?: string }[]): string | undefined {
  if (typeof e !== 'object' || e === null) return undefined
  const { plugin, root } = e as { plugin?: unknown; root?: unknown }
  if (typeof plugin !== 'string' || !NAME.test(plugin)) return undefined
  // Two installs can share a name (user and project scope): either folder counts.
  const records = installed.filter(p => p.name === plugin)
  if (records.length === 0) return undefined
  const roots = records.flatMap(p => (p.root ? [p.root] : []))
  // After an update the session still runs the copy it loaded: another version folder of the same plugin counts.
  return roots.length === 0 || roots.some(r => r === root || (typeof root === 'string' && sameCacheFolder(root, r))) ? plugin : undefined
}

// A hook cannot call $.modKit, so it writes a stamp file instead:
// <dashboard home>/used/<plugin>, holding the time in epoch milliseconds
// (date +%s000 is fine). Only a stamp newer than the last one seen counts, for
// an installed plugin, with digits only and no more than a minute ahead.
// Anything that can write the folder can write any plugin's stamp, as with the
// active-plan marker: the folder must stay writable by the user alone.
const STAMP = /^\d{1,15}$/
const FUTURE_SLACK_MS = 60_000

export function stampCredits(
  stamps: readonly { name: string; text: string }[],
  seen: Readonly<Record<string, number>>,
  installed: ReadonlySet<string>,
  now: number,
  notBefore = 0,
): { plugins: string[]; seen: Record<string, number> } {
  const fresh: { plugin: string; at: number }[] = []
  for (const { name, text } of stamps) {
    if (!NAME.test(name) || !installed.has(name)) continue
    const value = text.trim()
    if (!STAMP.test(value)) continue
    const at = Number(value)
    // notBefore: the Dashboard's load time, so a stamp from before this session or
    // a hot reload is never "just used" (eval review of T-05b-02).
    if (at > now + FUTURE_SLACK_MS || at < notBefore || at <= (seen[name] ?? 0)) continue
    fresh.push({ plugin: name, at })
  }
  fresh.sort((x, y) => x.at - y.at)
  const next = { ...seen }
  for (const f of fresh) next[f.plugin] = f.at
  return { plugins: fresh.map(f => f.plugin), seen: next }
}
