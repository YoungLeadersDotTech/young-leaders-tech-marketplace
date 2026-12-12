import { expect, test } from 'claude-code/testing'

import { openActionArgv, openAllowed, pressTreeNode, treeKeyOf } from '../hooks/tree-host'

// T-12-26b step 1: the generic host half of contract 5's tree. It knows no plugin: ids, children, `exclusive` and `hides` only.
test('a node with no children is selected and nothing opens', () => {
  const nodes = [{ id: 'a', label: 'A', children: [{ id: 'a/b', label: 'B' }] }]
  expect(pressTreeNode(nodes, { expanded: [], selected: '' }, 'a/b')).toEqual({ expanded: [], selected: 'a/b' })
})

test('an unknown id changes nothing: a stale press cannot invent state', () => {
  const nodes = [{ id: 'a', label: 'A', children: [{ id: 'a/b', label: 'B' }] }]
  const before = { expanded: ['a'], selected: 'a' }
  expect(pressTreeNode(nodes, before, 'zzz')).toEqual(before)
})

test('exclusive: opening one sibling closes the others and what is open under them', () => {
  const nodes = [{ id: 'p', label: 'P', children: [
    { id: 'p/1', label: '1', exclusive: true, children: [{ id: 'p/1/x', label: 'x' }] },
    { id: 'p/2', label: '2', exclusive: true, children: [{ id: 'p/2/y', label: 'y' }] },
  ] }]
  const a = pressTreeNode(nodes, { expanded: ['p'], selected: 'p' }, 'p/1')
  expect(a.expanded.sort()).toEqual(['p', 'p/1'])
  const b = pressTreeNode(nodes, a, 'p/2')
  expect(b.expanded.sort()).toEqual(['p', 'p/2'])
})

test('a lazy node is expandable though it has no children, and its press is recorded so the guest can send them', () => {
  const nodes = [{ id: 'q', label: 'Q', lazy: true }]
  const r = pressTreeNode(nodes, { expanded: [], selected: '' }, 'q')
  expect(r.expanded).toEqual(['q'])
})

test('the key the host keeps a panel tree under is the panel key, never a guest-chosen string with control characters', () => {
  expect(treeKeyOf('some-plugin/panel')).toBe('some-plugin/panel')
  expect(treeKeyOf('bad\u001b[31m')).toBe('bad[31m')
})

// Panel contract 7 (T-12-43): an open action is plain `open <path>`, so a file opens in the person's own default app (a plan in
// MacDown, a state.json in a browser) and a folder opens in Finder. It used to force the text editor with `open -t`.
test('an open action runs only for an absolute path with no .., no control characters and no leading dash', () => {
  expect(openActionArgv('/Users/x/p/index.md')).toEqual(['open', '/Users/x/p/index.md'])
  expect(openActionArgv('/Users/x/p')).toEqual(['open', '/Users/x/p'])
  expect(openActionArgv('relative/file.md')).toEqual([])
  expect(openActionArgv('/a/../etc/passwd')).toEqual([])
  expect(openActionArgv('/a/b\u0000c')).toEqual([])
  expect(openActionArgv('-t /etc/passwd')).toEqual([])
  expect(openActionArgv('/' + 'a'.repeat(2000))).toEqual([])
  expect(openActionArgv('')).toEqual([])
})

// A plain `open` would launch an app bundle or run a .command script, so the host opens only a document file by its extension or
// a folder that is not a bundle (code review of the contract 7 change). A guest cannot get past this by naming a different path.
test('open runs only for a document file or a plain folder, never an app, a script or an installer', () => {
  for (const ok of ['/p/index.md', '/p/state.json', '/p/a.YAML', '/p/notes.txt', '/p/report.pdf', '/p/data.csv']) expect(openAllowed(ok, false)).toBe(true)
  for (const bad of ['/p/run.command', '/p/install.sh', '/p/Setup.dmg', '/p/x.pkg', '/p/link.webloc', '/p/tool', '/p/script.scpt', '/p/Evil.app', '/p/noext.', '/p/.md']) expect(openAllowed(bad, false)).toBe(false)
  // A folder is open to Finder only when its name carries no extension at all: a folder with one (Foo.pkg, X.mpkg, Y.docset,
  // Z.xcodeproj, any bundle kind) can be opened by macOS as something other than a folder.
  for (const ok of ['/p', '/p/plans/a--2026-11-06', '/Users/x/.claude/worktrees/w1', '/p/.claude']) expect(openAllowed(ok, true)).toBe(true)
  for (const bad of ['/Applications/Foo.app', '/p/Thing.workflow', '/p/X.bundle', '/p/Y.framework', '/p/Z.command', '/Applications/Foo.APP/', '/tmp/Update.pkg', '/tmp/Update.mpkg', '/p/Y.docset', '/p/Z.xcodeproj', '/p/Q.systemextension', '/p/notes.md', '/x/Thing.a1', '/x/Thing.a', '/x/Thing.x86', '/p/v1.2']) expect(openAllowed(bad, true)).toBe(false)
})

// ---- the view check for a tree (T-12-26b) ----
import { checkView } from '../hooks/host-logic'
import { TREE_LIMITS, checkTree } from '../hooks/tree-contract'

const ok = (tree: unknown) => checkTree(tree)
const node = (id: string, extra: Record<string, unknown> = {}) => ({ id, label: id, ...extra })

test('a tree of plain nodes passes', () => {
  expect(ok([node('a', { children: [node('a/b')] })])).toEqual({ ok: true })
})

test('a tree must be a list, and its nodes need an id and a label', () => {
  expect(ok({})).toEqual({ ok: false, reason: 'view tree must be a list of nodes' })
  expect(ok([{ label: 'x' }]).ok).toBe(false)
  expect(ok([{ id: 'x' }]).ok).toBe(false)
  expect((ok([{ id: 'x' }]) as { reason: string }).reason).toContain('node 1')
})

test('ids are unique across the whole tree, since the host keeps state by id', () => {
  const r = ok([node('a', { children: [node('b')] }), node('b')])
  expect(r).toEqual({ ok: false, reason: 'view tree has the id b twice' })
})

test('only copy and open actions exist; anything else is refused by name', () => {
  expect(ok([node('a', { actions: [{ label: 'Copy', kind: 'copy', text: 'x' }, { label: 'Open', kind: 'open', path: '/a/b' }] })])).toEqual({ ok: true })
  const r = ok([node('a', { actions: [{ label: 'Run', kind: 'run', command: 'rm -rf /' }] })])
  expect(r.ok).toBe(false)
  expect((r as { reason: string }).reason).toContain('run')
  expect(ok([node('a', { actions: [{ label: 'Open', kind: 'open', path: 'relative' }] })]).ok).toBe(false)
  expect(ok([node('a', { actions: [{ label: 'Open', kind: 'open', path: '/a/../b' }] })]).ok).toBe(false)
})

test('limits: nodes, depth, bytes and text lengths', () => {
  const many = Array.from({ length: TREE_LIMITS.nodes + 1 }, (_, i) => node(`n${i}`))
  expect(ok(many).ok).toBe(false)
  let deep: Record<string, unknown> = node('leaf')
  for (let i = 0; i < TREE_LIMITS.depth + 1; i++) deep = node(`d${i}`, { children: [deep] })
  expect(ok([deep]).ok).toBe(false)
  expect(ok([node('a', { label: 'x'.repeat(TREE_LIMITS.label + 1) })]).ok).toBe(false)
  expect(ok([node('a', { detail: Array.from({ length: TREE_LIMITS.detail + 1 }, () => 'l') })]).ok).toBe(false)
  const fat = Array.from({ length: 1100 }, (_, i) => node(`f${i}`, { detail: ['y'.repeat(TREE_LIMITS.detailLine)] }))
  expect(ok(fat).ok).toBe(false)
})

test('an unknown key on a node is refused, so a new field is a contract change, not an accident', () => {
  const r = ok([node('a', { script: 'x' })])
  expect(r.ok).toBe(false)
  expect((r as { reason: string }).reason).toContain('script')
})

test('the view check accepts a tree and refuses a bad one', () => {
  const base = { title: 'Plan', sections: [] }
  expect(checkView({ ...base, tree: [node('a')] })).toEqual({ ok: true })
  expect(checkView({ ...base, tree: 'nope' }).ok).toBe(false)
})
