import { expect, test } from 'claude-code/testing'

import { HOST_CONTRACT, checkPanelJson, panelRows } from '../hooks/host-logic'
import { PULL_LINK, TREE_LIMITS, checkTree, dropBadLinks, pullLinkHost, splitRow, treeRowsOf, viewOf } from '../hooks/tree-contract'
import type { TreeNode } from '../hooks/tree-contract'
import { linkArgv, openView, pressTreeNode, revealNode } from '../hooks/tree-host'
import { cellWidth } from '../hooks/layout'

// Panel contract 8 (T-12-49, 2026-12-12): small `#71 ↗` pull request links, a count in
// brackets that is itself a link with an arrow and opens the node's view under the tree, a terminal button, and a tree trimmed from
// its last plan back. The host knows no plugin: a node has links and a view, or it has not.

const node = (extra: Partial<TreeNode> = {}): TreeNode => ({ id: 'p:one', label: 'one', ...extra })
const PR = 'https://github.com/acme/repo/pull/71'

test('this Dashboard draws up to contract 8, which includes every earlier one', () => {
  expect(HOST_CONTRACT).toBe(8)
  const declared = [{ plugin: 'helper-plugin', root: '/r', result: checkPanelJson({ id: 'plan', title: 'Plan', contractVersion: 9, requiredState: [], sourceMarketplace: 'home-market' }) }]
  expect(panelRows(declared, [{ id: 'plan', view: { title: 'Plan', sections: [] }, plugin: 'helper-plugin', root: '/r' }], 9)[0]?.reason).toBe('needs a newer Dashboard: this panel is for panel contract 9, this Dashboard draws up to 8')
})

// ---- what a guest may send ----

test('a node may carry a view flag, up to three small links and a terminal button', () => {
  const ok = node({ view: true, links: [{ label: '#71', url: PR }], actions: [{ label: 'Open in terminal', kind: 'terminal', path: '/plans/one' }, { label: 'Open folder in Finder', kind: 'open', path: '/plans/one' }] })
  expect(checkTree([ok])).toEqual({ ok: true })
  expect(TREE_LIMITS.links).toBe(3)
  expect(TREE_LIMITS.linkLabel).toBe(24)
  expect(TREE_LIMITS.url).toBe(300)
})

test('a bad view flag, link or terminal button is refused with the reason', () => {
  const bad = (n: unknown) => checkTree([n])
  expect(bad({ ...node(), view: 'yes' })).toEqual({ ok: false, reason: 'view tree node 1 has a view that is not true or false' })
  const link = (extra: Record<string, unknown> = {}) => ({ label: '#1', url: PR, ...extra })
  expect(bad({ ...node(), links: [link(), link(), link(), link()] })).toEqual({ ok: false, reason: 'view tree node 1 has more than 3 links' })
  expect(bad({ ...node(), links: [link({ label: '' })] })).toEqual({ ok: false, reason: 'view tree node 1 has a link with no label' })
  expect(bad({ ...node(), links: [link({ label: 'x'.repeat(25) })] })).toEqual({ ok: false, reason: 'view tree node 1 has a link with no label' })
  expect(bad({ ...node(), links: [link({ url: 'http://github.com/acme/repo/pull/1' })] })).toEqual({ ok: false, reason: 'view tree node 1 has a link whose address is not a pull request address on https' })
  expect(bad({ ...node(), links: [link({ url: 'https://a b' })] })).toEqual({ ok: false, reason: 'view tree node 1 has a link whose address is not a pull request address on https' })
  expect(bad({ ...node(), links: [link({ url: `https://github.com/${'a'.repeat(300)}` })] })).toEqual({ ok: false, reason: 'view tree node 1 has a link whose address is not a pull request address on https' })
  expect(bad({ ...node(), links: [link({ extra: 1 })] })).toEqual({ ok: false, reason: 'view tree node 1 has a link with an unknown key: extra' })
  expect(bad({ ...node(), links: 'https://x' })).toEqual({ ok: false, reason: 'view tree node 1 has links that are not a list' })
  expect(bad({ ...node(), actions: [{ label: 'T', kind: 'terminal', path: 'relative' }] })).toEqual({ ok: false, reason: 'view tree node 1 has a terminal action whose path is not an absolute path without ..' })
  expect(bad({ ...node(), actions: [{ label: 'T', kind: 'terminal', path: '/a/../b' }] })).toEqual({ ok: false, reason: 'view tree node 1 has a terminal action whose path is not an absolute path without ..' })
  expect(bad({ ...node(), actions: [{ label: 'T', kind: 'terminal', path: '/a', text: 'x' }] })).toEqual({ ok: false, reason: 'view tree node 1 has a terminal action with an unknown key: text' })
  expect(bad({ ...node(), actions: [{ label: 'T', kind: 'run', path: '/a' }] })).toEqual({ ok: false, reason: 'view tree node 1 has an action of kind run: only copy, open and terminal are allowed' })
})

// ---- the link is opened by the host, behind an allowlist ----

test('a pull request link opens as a plain open of its address, and only a pull request address on a host the person already uses', () => {
  expect(linkArgv(PR, ['github.com'])).toEqual(['open', PR])
  expect(linkArgv('https://git.example.com/org/proj/pull/9', ['github.com', 'git.example.com'])).toEqual(['open', 'https://git.example.com/org/proj/pull/9'])
  for (const bad of [
    'http://github.com/acme/repo/pull/71',
    'https://evil.example/acme/repo/pull/71',
    'https://github.com/acme/repo/pull/71?x=1',
    'https://github.com/acme/repo/pull/71#files',
    'https://github.com/acme/repo/pull/0',
    'https://github.com/acme/repo/issues/71',
    'https://github.com/acme/repo/pull/71/files',
    'https://user@github.com/acme/repo/pull/71',
    'https://github.com:8080/acme/repo/pull/71',
    'https://github.com/acme/../repo/pull/71',
    'https://github.com/acme/repo/pull/71\n',
    'file:///etc/passwd',
    '-a /Applications/Calculator.app',
    '',
  ]) expect(linkArgv(bad, ['github.com']), bad).toEqual([])
  // No host known: nothing opens.
  expect(linkArgv(PR, [])).toEqual([])
})

// ---- the view of a node, opened from its count ----

const tree = (): TreeNode[] => [node({ id: 'p:a', label: 'plan a', badge: { text: '3/5', level: 'info' }, view: true, children: [
  { id: 'p:a/ph:1', label: 'Phase 1 done', badge: { text: 'done 2/2', level: 'ok' }, view: true, children: [{ id: 'p:a/ph:1/t:1', label: 'T-1 first', mark: '✓', finished: true }, { id: 'p:a/ph:1/t:2', label: 'T-2 second', mark: '·' }] },
  { id: 'p:a/ph:2', label: 'Phase 2', children: [{ id: 'p:a/ph:2/t:3', label: 'T-3 third' }] },
] }), { id: 'p:b', label: 'plan b' }]

test('pressing a count selects the node and opens its view; pressing it again closes the view and keeps the node selected', () => {
  const opened = openView(tree(), { expanded: ['p:a'], selected: '' }, 'p:a/ph:1')
  expect(opened).toEqual({ expanded: ['p:a'], selected: 'p:a/ph:1', view: 'p:a/ph:1' })
  expect(openView(tree(), opened, 'p:a/ph:1')).toEqual({ expanded: ['p:a'], selected: 'p:a/ph:1' })
})

test('a node with no view, or one the guest no longer sends, opens no view', () => {
  const before = { expanded: ['p:a'], selected: 'p:a' }
  expect(openView(tree(), before, 'p:a/ph:2')).toEqual(before)
  expect(openView(tree(), before, 'p:b')).toEqual(before)
  expect(openView(tree(), before, 'nope')).toEqual(before)
})

test('the view belongs to its node: selecting another node closes it, and pressing the same node keeps it', () => {
  const state = { expanded: ['p:a'], selected: 'p:a/ph:1', view: 'p:a/ph:1' }
  expect(pressTreeNode(tree(), state, 'p:b').view).toBeUndefined()
  expect(pressTreeNode(tree(), state, 'p:a/ph:2').view).toBeUndefined()
  expect(pressTreeNode(tree(), state, 'p:a/ph:1').view).toBe('p:a/ph:1')
})

// Code review of PR 800: a line in a view selects that child; the child may sit under a closed node, so its way down is opened, or
// its detail and buttons would have nothing to be drawn under.
test('pressing a line in a view selects the child and opens the nodes above it, so its detail is shown', () => {
  const state = { expanded: [] as string[], selected: 'p:a', view: 'p:a' }
  expect(revealNode(tree(), state, 'p:a/ph:1/t:2')).toEqual({ expanded: ['p:a', 'p:a/ph:1'], selected: 'p:a/ph:1/t:2' })
  // Already open nodes are not listed twice, and a top-level node needs nothing opened.
  expect(revealNode(tree(), { expanded: ['p:a'], selected: 'p:a', view: 'p:a' }, 'p:a/ph:1').expanded).toEqual(['p:a'])
  expect(revealNode(tree(), state, 'p:b')).toEqual({ expanded: [], selected: 'p:b' })
  // An id the guest no longer sends changes nothing.
  expect(revealNode(tree(), state, 'nope')).toEqual(state)
})

test('the view lists the node\'s children one line each, finished ones marked, and says how many more there are', () => {
  const v = viewOf(tree(), 'p:a/ph:1', 10)
  expect(v?.heading).toBe('Phase 1 done (done 2/2)')
  expect(v?.rows.map(r => [r.id, r.text, r.finished])).toEqual([['p:a/ph:1/t:1', '✓ T-1 first', true], ['p:a/ph:1/t:2', '· T-2 second', false]])
  expect(v?.more).toBe(0)
  const plan = viewOf(tree(), 'p:a', 1)
  expect(plan?.rows.map(r => r.id)).toEqual(['p:a/ph:1'])
  expect(plan?.more).toBe(1)
  expect(viewOf(tree(), 'p:b', 10)).toBeUndefined()
  expect(viewOf(tree(), 'nope', 10)).toBeUndefined()
})

test('a node whose children were not sent says so instead of an empty list', () => {
  const lazy = [node({ id: 'p:z', label: 'z', view: true, lazy: true, badge: { text: '1/9', level: 'info' } })]
  expect(viewOf(lazy, 'p:z', 10)?.rows).toEqual([])
  expect(viewOf(lazy, 'p:z', 10)?.note).toBe('Its children were not sent')
  const none = [node({ id: 'p:y', label: 'y', view: true, badge: { text: '0/0', level: 'info' } })]
  expect(viewOf(none, 'p:y', 10)?.note).toBe('Nothing under it')
})

// ---- the count is a link, drawn after the row ----

test('a node with a view draws its count as a link with an arrow after the row, and the row gives it the room', () => {
  const rows = treeRowsOf(tree(), new Set(['p:a']), '')
  const phase = rows.find(r => r.node.id === 'p:a/ph:1')
  if (!phase) throw new Error('row missing')
  for (const width of [54, 67, 90]) {
    const { row, badgeLink } = splitRow(phase, width)
    expect(badgeLink).toBe('(done 2/2) ↗')
    expect(row).not.toContain('(done 2/2)')
    // The row and its link share one line of the pane.
    expect(cellWidth(row) + 1 + cellWidth(badgeLink ?? '')).toBeLessThanOrEqual(width)
  }
})

test('a node with no view, or with no count, is drawn as it always was: the count stays in its brackets in the row', () => {
  const rows = treeRowsOf([node({ id: 'q', label: 'q', badge: { text: 'done 1/2', level: 'ok' } }), node({ id: 'v', label: 'v', view: true })], new Set(), '')
  const plain = splitRow(rows[0] as (typeof rows)[number], 60)
  expect(plain.badgeLink).toBeUndefined()
  expect(plain.row).toContain('(done 1/2)')
  const empty = splitRow(rows[1] as (typeof rows)[number], 60)
  expect(empty.badgeLink).toBeUndefined()
})

// ---- one rule for a link (eval of PR 800, Must Fix 1 and 2) ----

const GOOD_LINKS = ['https://github.com/acme/repo/pull/71', 'https://git.example.com/org/proj/pull/9']
const BAD_LINKS = ["https://github.com/o/r/pull/1'x", 'https://GitHub.com/acme/repo/pull/71', 'https://github.com:8080/acme/repo/pull/71', 'https://github.com/acme/repo/issues/71', 'https://github.com/acme/repo/pull/71?x=1', 'https://user@github.com/acme/repo/pull/71', 'https://evil.example/anything', 'http://github.com/acme/repo/pull/71']
const hostOf = (url: string) => url.split('/')[2] as string

test('one rule says what a link address may be: the check, the opener and the host name all ask it', () => {
  for (const url of GOOD_LINKS) {
    expect(pullLinkHost(url)).toBe(hostOf(url))
    expect(checkTree([node({ links: [{ label: '#1', url }] })])).toEqual({ ok: true })
    // Every address the check accepts is one the opener opens on its own host, so a link that passes is never a dead one for that reason.
    expect(linkArgv(url, [hostOf(url)])).toEqual(['open', url])
  }
  for (const url of BAD_LINKS) {
    expect(pullLinkHost(url), url).toBeUndefined()
    expect(checkTree([node({ links: [{ label: '#1', url }] })]).ok, url).toBe(false)
    expect(linkArgv(url, ['github.com', 'evil.example']), url).toEqual([])
  }
  expect(PULL_LINK.test(GOOD_LINKS[0] as string)).toBe(true)
})

test('a link that is not a pull request address is dropped with a count, and the rest of the tree is kept', () => {
  const t = [
    node({ id: 'a', links: [{ label: '#1', url: PR }, { label: '#2', url: "https://github.com/o/r/pull/1'x" }], children: [node({ id: 'a/b', links: [{ label: '#3', url: 'https://github.com/o/r/issues/3' }] })] }),
    node({ id: 'c' }),
  ]
  // Raw, one bad link blanks the whole tree; cleaned first, only the link goes.
  expect(checkTree(t).ok).toBe(false)
  const out = dropBadLinks(t)
  expect(out.dropped).toBe(2)
  expect(checkTree(out.tree)).toEqual({ ok: true })
  expect((out.tree as TreeNode[])[0]?.links).toEqual([{ label: '#1', url: PR }])
  expect((out.tree as TreeNode[])[0]?.children?.[0]?.links).toBeUndefined()
  // Nothing to drop: the same tree comes back, and something that is not a list is left for the check to refuse.
  const clean = [node()]
  expect(dropBadLinks(clean).tree).toBe(clean)
  expect(dropBadLinks(clean).dropped).toBe(0)
  expect(dropBadLinks('nope')).toEqual({ tree: 'nope', dropped: 0 })
})

test('a panel whose tree has one bad link still shows: the link is dropped and the row says how many', () => {
  const view = { title: 'Plan', sections: [], tree: [node({ links: [{ label: '#1', url: PR }, { label: '#2', url: "https://github.com/o/r/pull/1'x" }] })] }
  const declared = [{ plugin: 'helper-plugin', root: '/r', result: checkPanelJson({ id: 'plan', title: 'Plan', contractVersion: 8, requiredState: [], sourceMarketplace: 'home-market' }) }]
  const row = panelRows(declared, [{ id: 'plan', view: view as never, plugin: 'helper-plugin', root: '/r' }], 8)[0]
  expect(row?.state).toBe('pass')
  expect(row?.droppedLinks).toBe(1)
  expect(((row?.view as unknown as { tree: TreeNode[] }).tree[0] as TreeNode).links).toEqual([{ label: '#1', url: PR }])
})

test('the view lists real children only: a fold row that hides siblings is not a line of its own, and the cap counts real rows', () => {
  const t = [node({ id: 'ph', label: 'Phase', view: true, badge: { text: '1/3', level: 'info' }, children: [
    { id: 'ph/done', label: '2 done tasks', finished: true, hides: ['ph/t1', 'ph/t2'] },
    { id: 'ph/t1', label: 'T-1', mark: '✓', finished: true },
    { id: 'ph/t2', label: 'T-2', mark: '✓', finished: true },
    { id: 'ph/t3', label: 'T-3' },
  ] })]
  const all = viewOf(t, 'ph', 10)
  expect(all?.rows.map(r => r.id)).toEqual(['ph/t1', 'ph/t2', 'ph/t3'])
  expect(all?.more).toBe(0)
  const some = viewOf(t, 'ph', 2)
  expect(some?.rows.map(r => r.id)).toEqual(['ph/t1', 'ph/t2'])
  expect(some?.more).toBe(1)
})
