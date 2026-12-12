// Session snapshots (T-04-06): <home>/sessions/<session-id>.json carries this
// session's per-agent tool-call counts (keyed by agentId, the main loop as "main"), so they survive --resume, where
// $.state starts empty, and (agent_types) which agent id is which type, and (loaded_at) when this session last loaded the
// Dashboard, which other sessions read to tell a session behind a plugin update from one that is not. `current` and
// `previous` stay in the file, always empty, so a reader of the older shape still finds them. Snapshots older than 14
// days are deleted at session start.

import { cleanText } from './decision'

export type Counts = Record<string, number>
// Which agent id is which type (`Explore`, `general-purpose`, ...), from `$.agent.list()` (T-11-21 b). Only the type
// name is ever kept: `AgentInfo` also carries the Agent call's `description` and a `name`, and neither is stored.
export type AgentTypes = Record<string, string>
// `version` rises only for a change a
// reader cannot ignore (a field renamed or its meaning changed); a field added alongside keeps the version. A file with
// no `version` was written before it existed and reads as version 1; a higher one is not read (it would be read wrong).
export const SNAPSHOT_VERSION = 1
// counting_since: when this session's tool calls started to be counted (ms), kept across writes and --resume, so the
// Sessions tab can say what period its counts cover.
// agent_types: the type of each agent id in tool_calls that is known (optional, so older snapshots stay valid).
export type Snapshot = { version: number; session_id: string; current: string; previous: string[]; tool_calls: Counts; written_at: number; loaded_at?: number; counting_since?: number; agent_types?: AgentTypes }

const SESSION_ID = /^[A-Za-z0-9][A-Za-z0-9_-]{0,127}$/
// The schema's rules for an agent id (the key) and a type name (the value), and how many are kept.
const AGENT_ID = /^[A-Za-z0-9][A-Za-z0-9_-]{0,63}$/
const AGENT_TYPE = /^[A-Za-z0-9][A-Za-z0-9_.:-]*$/
export const MAX_AGENT_TYPE_LENGTH = 64
export const MAX_AGENT_TYPES = 64

// A type name cleaned like the other text fields (escape sequences and control characters stripped), cut to 64
// characters, or '' when it is not a plain name. A type is `Explore` or `some-plugin:reviewer`; words with
// spaces are a prompt or a description, so none of them is kept.
export function cleanAgentType(value: unknown): string {
  if (typeof value !== 'string') return ''
  const plain = cleanText(value)
  return AGENT_TYPE.test(plain) ? plain.slice(0, MAX_AGENT_TYPE_LENGTH) : ''
}

// An own key only: an agent id may spell an Object.prototype name such as `constructor`.
const has = (o: object, k: string): boolean => Object.prototype.hasOwnProperty.call(o, k)

function addType(into: AgentTypes, id: unknown, type: unknown): void {
  if (typeof id !== 'string' || !AGENT_ID.test(id)) return
  const clean = cleanAgentType(type)
  if (clean && (has(into, id) || Object.keys(into).length < MAX_AGENT_TYPES)) into[id] = clean
}

// The types `$.agent.list()` gives, added to those already learned: one entry an agent, reading only `id` and `type`.
// An agent the engine has since dropped from its list keeps what was learned. Never throws on a bad list.
export function learnAgentTypes(known: AgentTypes, list: unknown): AgentTypes {
  const out: AgentTypes = { ...known }
  if (!Array.isArray(list)) return out
  for (const a of list) {
    if (typeof a !== 'object' || a === null) continue
    const info = a as { id?: unknown; type?: unknown }
    if (!(typeof info.id === 'string' && has(out, info.id))) addType(out, info.id, info.type)
  }
  return out
}

export const MAX_AGE_DAYS = 14
const DAY_MS = 24 * 60 * 60 * 1000

export function snapshotPath(home: string, sid: string): string {
  if (!home || !SESSION_ID.test(sid)) return ''
  return `${home}/sessions/${sid}.json`
}

export function countCall(c: Counts, agentId: string | undefined): Counts {
  const key = agentId ?? 'main'
  // An own count only: an agent id may spell an Object.prototype name such as `constructor`.
  return { ...c, [key]: (has(c, key) ? c[key]! : 0) + 1 }
}

// loaded_at: when this session's dashboard last ran session.start, which a
// plugin reload re-runs; the Workers tab reads it to tell a session that has
// reloaded since a plugin update from one that has not (T-12-03).
// types: written only for agent ids that are in `counts` (the main loop is never typed), so it never outgrows them.
export function makeSnapshot(sid: string, counts: Counts, now: number, loadedAt = 0, since = 0, types: AgentTypes = {}): Snapshot {
  const counted: AgentTypes = {}
  for (const [id, type] of Object.entries(types)) if (id !== 'main' && has(counts, id)) addType(counted, id, type)
  return { version: SNAPSHOT_VERSION, session_id: sid, current: '', previous: [], tool_calls: counts, written_at: now, ...(loadedAt ? { loaded_at: loadedAt } : {}), ...(since ? { counting_since: since } : {}), ...(Object.keys(counted).length ? { agent_types: counted } : {}) }
}

// Another session's snapshot, read for its loaded_at only; 0 when absent or bad.
export function loadedAtOf(text: string): number {
  try {
    const v = (JSON.parse(text) as { loaded_at?: unknown })?.loaded_at
    return typeof v === 'number' && Number.isFinite(v) && v > 0 ? v : 0
  } catch {
    return 0
  }
}

// Read back for this session only; any bad field reads as empty.
export function parseSnapshot(text: string, sid: string): { counts: Counts; since: number; types: AgentTypes } | undefined {
  let raw: unknown
  try {
    raw = JSON.parse(text)
  } catch {
    return undefined
  }
  if (typeof raw !== 'object' || raw === null) return undefined
  const r = raw as Record<string, unknown>
  if (r.session_id !== sid) return undefined
  if (r.version !== undefined && r.version !== SNAPSHOT_VERSION) return undefined
  const counts: Counts = {}
  if (typeof r.tool_calls === 'object' && r.tool_calls !== null) {
    for (const [k, v] of Object.entries(r.tool_calls as Record<string, unknown>)) {
      if (typeof v === 'number' && Number.isFinite(v) && v >= 0) counts[k] = v
    }
  }
  const since = typeof r.counting_since === 'number' && Number.isFinite(r.counting_since) && r.counting_since > 0 ? r.counting_since : 0
  // A bad type, or one for a bad id, reads as absent.
  const types: AgentTypes = {}
  if (typeof r.agent_types === 'object' && r.agent_types !== null && !Array.isArray(r.agent_types)) {
    for (const [k, v] of Object.entries(r.agent_types as Record<string, unknown>)) addType(types, k, v)
  }
  return { counts, since, types }
}

// What prune removes: `<session-id>.json` files last written more than 14 days
// ago (never `keep`, this session's own, so a session resumed after 14 days
// keeps its counts), and leftover `.tmp` files over an hour old (the Python writer's, and this mod's own temp-then-mv
// writes: `<session-id>.json.<time>-<n>.tmp`).
// Only names this mod and the writer make, so nothing else in the folder goes.
const TMP_MAX_AGE_MS = 60 * 60 * 1000
export function staleFiles(entries: { name: string; kind: string; mtimeMs: number }[], now: number, days = MAX_AGE_DAYS, keep = ''): string[] {
  const cutoff = now - days * DAY_MS
  return entries
    .filter(e => e.kind === 'file' && e.name !== keep)
    .filter(e =>
      e.name.endsWith('.json')
        ? SESSION_ID.test(e.name.slice(0, -'.json'.length)) && e.mtimeMs < cutoff
        : (/^tmp[A-Za-z0-9_]+\.tmp$/.test(e.name) || /^[A-Za-z0-9][A-Za-z0-9_-]{0,127}\.json\.[a-z0-9]+-\d+\.tmp$/.test(e.name)) && e.mtimeMs < now - TMP_MAX_AGE_MS,
    )
    .map(e => e.name)
}
