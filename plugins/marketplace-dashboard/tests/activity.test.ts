import { expect, test } from 'claude-code/testing'

import { MAX_USED, creditCommand, creditTool, creditTouch, noteUse, pluginOfMcpTool, stampCredits } from '../hooks/activity'

// T-05b-01a (decision D-13): activity moves a plugin's panel up, so each piece
// of activity is credited to the plugin it came from, by name only:
//   a Skill call `<plugin>:<skill>`, a typed `/<plugin>:<command>`, an Agent
//   call whose subagent_type is `<plugin>:<agent>`, and an MCP tool call on a
//   plugin's own server (`mcp__plugin_<plugin>_<server>__<tool>`, the name a
//   server with source "plugin" gets).
// Built-in tools and names no installed plugin owns count for nobody. A
// panel's own setPanel refresh is not a tool call or a command, so nothing
// here can credit it.

const INSTALLED = new Set(['helper-plugin', 'mod-kit', 'search', 'context7', 'ext-slack'])

test('a Skill call is credited to the plugin before the colon', () => {
  expect(creditTool({ tool: 'Skill', skill: 'helper-plugin:continue-plan' }, INSTALLED)).toBe('helper-plugin')
  expect(creditTool({ tool: 'Skill', skill: 'ext-slack:slack-search' }, INSTALLED)).toBe('ext-slack')
  expect(creditTool({ tool: 'Skill', skill: 'mod-kit:mod-builder' }, INSTALLED)).toBe('mod-kit')
})

test('a built-in or unknown skill counts for nobody', () => {
  expect(creditTool({ tool: 'Skill', skill: 'init' }, INSTALLED)).toBeUndefined()
  expect(creditTool({ tool: 'Skill', skill: 'not-installed:thing' }, INSTALLED)).toBeUndefined()
  expect(creditTool({ tool: 'Skill' }, INSTALLED)).toBeUndefined()
})

test('an Agent call is credited by its subagent_type, under Agent or the older Task name', () => {
  expect(creditTool({ tool: 'Agent', subagent_type: 'search:search-doctor' }, INSTALLED)).toBe('search')
  expect(creditTool({ tool: 'Task', subagent_type: 'helper-plugin:plan-orchestrator' }, INSTALLED)).toBe('helper-plugin')
  expect(creditTool({ tool: 'Agent', subagent_type: 'general-purpose' }, INSTALLED)).toBeUndefined()
  expect(creditTool({ tool: 'Agent' }, INSTALLED)).toBeUndefined()
})

test('an MCP call on a plugin server is credited to that plugin; other servers count for nobody', () => {
  expect(pluginOfMcpTool('mcp__plugin_context7_context7__query-docs')).toBe('context7')
  expect(pluginOfMcpTool('mcp__plugin_ext-slack_slack__slack_send_message')).toBe('ext-slack')
  expect(pluginOfMcpTool('mcp__claude_ai_Gmail__search_threads')).toBeUndefined()
  expect(pluginOfMcpTool('mcp__context7__query-docs')).toBeUndefined()
  expect(creditTool({ tool: 'mcp__plugin_context7_context7__query-docs' }, INSTALLED)).toBe('context7')
  expect(creditTool({ tool: 'mcp__plugin_ghost_srv__x' }, INSTALLED)).toBeUndefined()
})

test('built-in tools count for nobody', () => {
  for (const tool of ['Bash', 'Read', 'Edit', 'Write', 'Grep', 'TaskCreate']) {
    expect(creditTool({ tool }, INSTALLED)).toBeUndefined()
  }
})

test('a typed command is credited like a Skill call', () => {
  expect(creditCommand('helper-plugin:continue-plan', INSTALLED)).toBe('helper-plugin')
  expect(creditCommand('mod-kit:mod-builder', INSTALLED)).toBe('mod-kit')
  expect(creditCommand('reload-plugins', INSTALLED)).toBeUndefined()
  expect(creditCommand('ghost:cmd', INSTALLED)).toBeUndefined()
  expect(creditCommand(undefined, INSTALLED)).toBeUndefined()
})

test('a use moves that plugin to the front and the one before it down one place', () => {
  expect(noteUse([], 'search')).toEqual(['search'])
  expect(noteUse(['search'], 'mod-kit')).toEqual(['mod-kit', 'search'])
  expect(noteUse(['mod-kit', 'search', 'helper-plugin'], 'helper-plugin')).toEqual(['helper-plugin', 'mod-kit', 'search'])
  expect(noteUse(['mod-kit'], undefined)).toEqual(['mod-kit'])
  const many = Array.from({ length: MAX_USED }, (_, i) => `p${i}`)
  expect(noteUse(many, 'new')).toHaveLength(MAX_USED)
  expect(noteUse(many, 'new')[0]).toBe('new')
})

// T-05b-02a: the opt-in "just used" signal. A guest's $.modKit.touch counts only
// for an installed plugin, and only from that plugin's own folder. A hook writes
// a stamp file instead: <dashboard home>/used/<plugin>, holding epoch ms. Each is
// credited only to the plugin it names, checked like any guest input.
const ROOTS = [{ name: 'search', root: '/inst/search' }, { name: 'mod-kit', root: '/inst/mod-kit' }, { name: 'no-root' }]

test('a touch counts for an installed plugin from its own folder', () => {
  expect(creditTouch({ plugin: 'search', root: '/inst/search' }, ROOTS)).toBe('search')
  // A --plugin-dir copy has no install record root, so only its name can be checked.
  expect(creditTouch({ plugin: 'no-root', root: '/dev/no-root' }, ROOTS)).toBe('no-root')
})

test('a touch from the copy the session loaded before an update still counts (code review B)', () => {
  const cache = '/u/.claude/plugins/cache/home-market/search'
  const installed = [{ name: 'search', root: `${cache}/0.11.1` }]
  expect(creditTouch({ plugin: 'search', root: `${cache}/0.11.0` }, installed)).toBe('search')
  expect(creditTouch({ plugin: 'search', root: '/u/.claude/plugins/cache/other/search/0.11.0' }, installed)).toBeUndefined()
  expect(creditTouch({ plugin: 'search', root: `${cache}/..` }, installed)).toBeUndefined()
})

test('a touch from another folder, for an unknown plugin or malformed, counts for nobody', () => {
  expect(creditTouch({ plugin: 'search', root: '/elsewhere' }, ROOTS)).toBeUndefined()
  expect(creditTouch({ plugin: 'search' }, ROOTS)).toBeUndefined()
  expect(creditTouch({ plugin: 'ghost', root: '/g' }, ROOTS)).toBeUndefined()
  expect(creditTouch('search', ROOTS)).toBeUndefined()
  expect(creditTouch(undefined, ROOTS)).toBeUndefined()
})

test('stamp files newer than the last seen are credited oldest first, each to the plugin it names', () => {
  const seen = { search: 1000 }
  const stamps = [
    { name: 'search', text: '2000\n' },
    { name: 'mod-kit', text: '1500' },
    { name: 'no-root', text: '900' },
  ]
  const out = stampCredits(stamps, seen, new Set(['search', 'mod-kit', 'no-root']), 3000)
  expect(out.plugins).toEqual(['no-root', 'mod-kit', 'search'])
  expect(out.seen).toEqual({ search: 2000, 'mod-kit': 1500, 'no-root': 900 })
  // Nothing new: nothing credited, seen unchanged.
  expect(stampCredits(stamps, out.seen, new Set(['search', 'mod-kit', 'no-root']), 3000).plugins).toEqual([])
})

test('a stamp with a bad name, an unknown plugin, odd content or a far-future time is ignored', () => {
  const installed = new Set(['search'])
  const bad = [
    { name: '../search', text: '2000' },
    { name: 'ghost', text: '2000' },
    { name: 'search', text: 'soon' },
    { name: 'search', text: '1'.repeat(30) },
    { name: 'search', text: String(10_000_000) },
  ]
  expect(stampCredits(bad, {}, installed, 3000).plugins).toEqual([])
})

test('a stamp older than the Dashboard load time is never just used', () => {
  const out = stampCredits([{ name: 'search', text: '500' }, { name: 'mod-kit', text: '2500' }], {}, new Set(['search', 'mod-kit']), 3000, 2000)
  expect(out.plugins).toEqual(['mod-kit'])
})

test('with two installs of one plugin, a touch from either folder counts', () => {
  const two = [{ name: 'search', root: '/user/search' }, { name: 'search', root: '/project/search' }]
  expect(creditTouch({ plugin: 'search', root: '/project/search' }, two)).toBe('search')
  expect(creditTouch({ plugin: 'search', root: '/user/search' }, two)).toBe('search')
  expect(creditTouch({ plugin: 'search', root: '/other' }, two)).toBeUndefined()
})
