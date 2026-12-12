import { expect, test } from 'claude-code/testing'

import { SNAPSHOT_VERSION, cleanAgentType, countCall, learnAgentTypes, makeSnapshot, parseSnapshot, snapshotPath, staleFiles } from '../hooks/snapshot'

// T-04-06a: sessions/<session-id>.json is written on each change and carries
// per-agent tool-call counts keyed by agentId (finding 5), so they and the
// previous plans survive --resume; snapshots and markers older than 14 days
// are deleted at session start.

const SID = '5884e6d5-aa30-4e30-b645-e7503575ab3c'
const DAY = 24 * 60 * 60 * 1000

test('the snapshot path is keyed by session id, and a bad id has none', () => {
  expect(snapshotPath('/h/dash', SID)).toBe(`/h/dash/sessions/${SID}.json`)
  expect(snapshotPath('/h/dash', '../x')).toBe('')
  expect(snapshotPath('', SID)).toBe('')
})

test('tool calls are counted per agent, the main loop as main', () => {
  let c = countCall({}, undefined)
  c = countCall(c, undefined)
  c = countCall(c, 'a-1')
  expect(c).toEqual({ main: 2, 'a-1': 1 })
})

test('a snapshot round-trips for its own session only', () => {
  const snap = makeSnapshot(SID, { main: 3 }, 1000)
  expect(snap).toEqual({ version: 1, session_id: SID, current: '', previous: [], tool_calls: { main: 3 }, written_at: 1000 })
  expect(parseSnapshot(JSON.stringify(snap), SID)).toEqual({ counts: { main: 3 }, since: 0, types: {} })
  expect(parseSnapshot(JSON.stringify(snap), 'other')).toBeUndefined()
  expect(parseSnapshot('nope', SID)).toBeUndefined()
})

test('a snapshot with bad fields reads back as empty, never throws', () => {
  const bad = JSON.stringify({ session_id: SID, previous: 'x', tool_calls: { main: 'many', 'a-1': 2 } })
  expect(parseSnapshot(bad, SID)).toEqual({ counts: { 'a-1': 2 }, since: 0, types: {} })
})

test('only json files older than 14 days are stale', () => {
  const now = 100 * DAY
  const entries = [
    { name: 'old.json', kind: 'file', mtimeMs: now - 15 * DAY },
    { name: 'new.json', kind: 'file', mtimeMs: now - 1 * DAY },
    { name: 'old.txt', kind: 'file', mtimeMs: now - 30 * DAY },
    { name: 'dir.json', kind: 'dir', mtimeMs: 0 },
    { name: 'x.tmp', kind: 'file', mtimeMs: now - 30 * DAY },
  ]
  expect(staleFiles(entries, now)).toEqual(['old.json'])
})

test('a resumed session never prunes its own marker or snapshot (review QUAL-PRUNE)', () => {
  const now = 100 * DAY
  const entries = [
    { name: `${SID}.json`, kind: 'file', mtimeMs: now - 20 * DAY },
    { name: 'other.json', kind: 'file', mtimeMs: now - 20 * DAY },
  ]
  expect(staleFiles(entries, now, 14, `${SID}.json`)).toEqual(['other.json'])
})

// T-05-00 (eval SEC-002): only names this mod writes are pruned, plus old temp files.
test('prune removes only session-id json files and temp files over an hour old', () => {
  const now = 100 * DAY
  const entries = [
    { name: '-rf.json', kind: 'file', mtimeMs: now - 20 * DAY },
    { name: 'notes.backup.json', kind: 'file', mtimeMs: now - 20 * DAY },
    { name: 'abc-1.json', kind: 'file', mtimeMs: now - 20 * DAY },
    { name: 'tmpx1.tmp', kind: 'file', mtimeMs: now - 2 * 60 * 60 * 1000 },
    { name: 'tmpx2.tmp', kind: 'file', mtimeMs: now - 10 * 60 * 1000 },
  ]
  expect(staleFiles(entries, now)).toEqual(['abc-1.json', 'tmpx1.tmp'])
})

test('the 14-day cutoff holds at its edge', () => {
  const now = 100 * DAY
  const at = (days: number) => ({ name: 'a1.json', kind: 'file', mtimeMs: now - days * DAY })
  expect(staleFiles([at(13.9)], now)).toEqual([])
  expect(staleFiles([at(14.1)], now)).toEqual(['a1.json'])
})

// T-11-09: the snapshot carries its version and when its counts began; a reader of a version it does not know says nothing.
test('a snapshot carries its version, and counting_since when it has one', () => {
  expect(SNAPSHOT_VERSION).toBe(1)
  const plain = makeSnapshot(SID, { main: 1 }, 5000)
  expect(plain.version).toBe(1)
  expect('counting_since' in plain).toBe(false)
  const counted = makeSnapshot(SID, { main: 1 }, 5000, 0, 4000)
  expect(counted.counting_since).toBe(4000)
  expect(parseSnapshot(JSON.stringify(counted), SID)?.since).toBe(4000)
})

test('a snapshot with no version reads as version 1; a version this code does not know is not read', () => {
  const body = { session_id: SID, current: 'p', previous: [], tool_calls: { main: 2 }, written_at: 1 }
  expect(parseSnapshot(JSON.stringify(body), SID)?.counts).toEqual({ main: 2 })
  expect(parseSnapshot(JSON.stringify({ ...body, version: 1 }), SID)?.counts).toEqual({ main: 2 })
  expect(parseSnapshot(JSON.stringify({ ...body, version: 2 }), SID)).toBeUndefined()
  expect(parseSnapshot(JSON.stringify({ ...body, version: 'one' }), SID)).toBeUndefined()
  // A bad counting_since reads as none.
  expect(parseSnapshot(JSON.stringify({ ...body, counting_since: -4 }), SID)?.since).toBe(0)
})

test('prune also removes this mod\'s own leftover temp files over an hour old, and nothing else like them', () => {
  const now = 1_700_000_000_000
  const old = now - 2 * 60 * 60 * 1000
  const entries = [
    { name: `${SID}.json.lq3x-4.tmp`, kind: 'file', mtimeMs: old },
    { name: `${SID}.json.lq3x-5.tmp`, kind: 'file', mtimeMs: now - 1000 },
    { name: 'notes.json.x-1.tmp', kind: 'file', mtimeMs: old },
    { name: 'order.json.lq3x-4.tmp', kind: 'file', mtimeMs: old },
  ]
  // A name that fits the session-id pattern is ours (the order file, in another folder, is never listed here).
  expect(staleFiles(entries, now)).toEqual([`${SID}.json.lq3x-4.tmp`, 'notes.json.x-1.tmp', 'order.json.lq3x-4.tmp'])
})

// T-11-21 (b): which agent id is which type. Only the type name is kept, never a prompt or a description.
test('an agent type is a cleaned, length-capped name, and anything else is dropped', () => {
  expect(cleanAgentType('Explore')).toBe('Explore')
  expect(cleanAgentType('  general-purpose ')).toBe('general-purpose')
  expect(cleanAgentType('ext-developer:code-reviewer')).toBe('ext-developer:code-reviewer')
  expect(cleanAgentType('x'.repeat(200))).toBe('x'.repeat(64))
  // Escape sequences and control characters are stripped, as in the other text fields.
  expect(cleanAgentType('Exp\u001b[31mlore\u0007')).toBe('Explore')
  // A sentence is a prompt or a description, not a type name: nothing of it is kept.
  expect(cleanAgentType('Read the whole repo and summarise it')).toBe('')
  expect(cleanAgentType('line one\nline two')).toBe('')
  expect(cleanAgentType('')).toBe('')
  expect(cleanAgentType(undefined)).toBe('')
  expect(cleanAgentType(42)).toBe('')
})

test('agent types are learned from $.agent.list() by id, keeping only the id and the type', () => {
  const list = [
    { id: 'sub-1', type: 'Explore', description: 'Find the secret plan text', status: 'running', name: 'finder', spawnedBy: 'p' },
    { id: 'sub-2', type: 'general-purpose', description: 'x', status: 'idle' },
    { id: '../bad', type: 'Explore' },
    { id: 'sub-3', type: 'a sentence with spaces' },
    { id: 'sub-4' },
    null,
    'nope',
  ]
  expect(learnAgentTypes({}, list)).toEqual({ 'sub-1': 'Explore', 'sub-2': 'general-purpose' })
  // A type already learned stays when the engine has dropped the agent from its list.
  expect(learnAgentTypes({ 'sub-9': 'Plan' }, [list[0]])).toEqual({ 'sub-9': 'Plan', 'sub-1': 'Explore' })
  expect(learnAgentTypes({}, undefined)).toEqual({})
  expect(learnAgentTypes({}, { not: 'a list' })).toEqual({})
  // Capped: the first 64 stay.
  const many = Array.from({ length: 80 }, (_, i) => ({ id: `a${i}`, type: 'Explore' }))
  expect(Object.keys(learnAgentTypes({}, many)).length).toBe(64)
})

test('a snapshot carries agent_types only for agents it counted, and none when there are none', () => {
  const plain = makeSnapshot(SID, { main: 2, 'sub-1': 3 }, 5000)
  expect('agent_types' in plain).toBe(false)
  const typed = makeSnapshot(SID, { main: 2, 'sub-1': 3 }, 5000, 0, 0, { 'sub-1': 'Explore', 'sub-gone': 'Plan', main: 'Explore' })
  expect(typed.agent_types).toEqual({ 'sub-1': 'Explore' })
  const none = makeSnapshot(SID, { main: 2 }, 5000, 0, 0, { 'sub-gone': 'Plan' })
  expect('agent_types' in none).toBe(false)
})

test('agent_types reads back for its own session, and a bad entry reads as absent, never throws', () => {
  const body = { session_id: SID, current: 'p', previous: [], tool_calls: { main: 2, 'sub-1': 1 }, written_at: 1 }
  expect(parseSnapshot(JSON.stringify({ ...body, agent_types: { 'sub-1': 'Explore' } }), SID)?.types).toEqual({ 'sub-1': 'Explore' })
  // A snapshot from before agent_types reads as no types.
  expect(parseSnapshot(JSON.stringify(body), SID)?.types).toEqual({})
  const bad = { 'sub-1': 'Explore', 'sub-2': 7, 'sub-3': 'a long sentence of words', '../x': 'Plan' }
  expect(parseSnapshot(JSON.stringify({ ...body, agent_types: bad }), SID)?.types).toEqual({ 'sub-1': 'Explore' })
  expect(parseSnapshot(JSON.stringify({ ...body, agent_types: 'Explore' }), SID)?.types).toEqual({})
  expect(parseSnapshot(JSON.stringify({ ...body, agent_types: ['Explore'] }), SID)?.types).toEqual({})
})

// An agent id that spells an Object.prototype name is an ordinary id: counted, typed and read back as one.
test('an agent id such as constructor is counted and typed like any other, and __proto__ is no id', () => {
  expect(countCall(countCall({}, 'constructor'), 'constructor')).toEqual({ constructor: 2 })
  expect(learnAgentTypes({}, [{ id: 'constructor', type: 'Explore' }, { id: '__proto__', type: 'Plan' }])).toEqual({ constructor: 'Explore' })
  const snap = makeSnapshot(SID, { main: 1, constructor: 2 }, 5000, 0, 0, { constructor: 'Explore' })
  expect(snap.agent_types).toEqual({ constructor: 'Explore' })
  expect(parseSnapshot(JSON.stringify(snap), SID)?.types).toEqual({ constructor: 'Explore' })
})
