// Panel contract 5's tree, the host side. A guest panel sends PLAIN DATA, nodes with an id, a label, a badge, some detail lines and at
// most two kinds of action (copy some text, open a file). The host owns which nodes are expanded and which one is selected, and
// draws every guest's tree the same way, so it needs to know no plugin: `treeRowsOf` and `rowText` draw it, `checkTree` holds a
// guest's tree to `TREE_LIMITS`.

import { cellWidth } from './layout'
import { stripMarkdown, treeLabel } from './tree-list'
import type { Badge } from './tree-list'

// The only three things a button may ask the host to do. Anything else is refused by the host (T-12-26b; `terminal` is panel contract 8:
// a new tab of the person's terminal in that folder).
export type TreeAction = { label: string; kind: 'copy'; text: string } | { label: string; kind: 'open'; path: string } | { label: string; kind: 'terminal'; path: string }

// Panel contract 8: a small link drawn after a node's row as its label and an arrow. The host opens it only when it is a pull request address
// on a host the person already uses (tree-host.ts `linkArgv`).
export type TreeLink = { label: string; url: string }

// `lazy`: children exist but were not sent (a branch nobody has opened); the host has to ask for them (a finding, see the notes below).
// `hides`: sibling ids shown only while this node is expanded (a fold row such as "3 finished phases": the siblings keep their place).
export type TreeNode = {
  id: string
  label: string
  badge?: Badge
  mark?: string
  finished?: boolean
  lazy?: boolean
  // Opening this node closes its `exclusive` siblings (and what is open under them), so one is on screen at a time.
  exclusive?: boolean
  hides?: string[]
  // Panel contract 8: the node's count badge is a link that opens the node's view under the tree (its children, one line each, and its buttons).
  view?: boolean
  links?: TreeLink[]
  detail?: string[]
  actions?: TreeAction[]
  children?: TreeNode[]
}

const NO_BADGE: Badge = { text: '', level: 'info' }

// Rows the host draws, in order, each with its depth: a node's children follow it, one level deeper, while it is expanded; the siblings
// a fold node hides are skipped until it is expanded.
export type TreeRowOut = { node: TreeNode; depth: number; expandable: boolean; expanded: boolean; selected: boolean }
type Row = { node: TreeNode; depth: number }
function flatten(nodes: TreeNode[], expanded: ReadonlySet<string>, depth: number, out: Row[]): void {
  const hidden = new Set<string>()
  for (const n of nodes) if (n.hides && !expanded.has(n.id)) for (const h of n.hides) hidden.add(h)
  for (const n of nodes) {
    if (hidden.has(n.id)) continue
    out.push({ node: n, depth })
    if (n.children && expanded.has(n.id)) flatten(n.children, expanded, depth + 1, out)
  }
}

export function treeRowsOf(nodes: TreeNode[], expanded: ReadonlySet<string>, selected: string): TreeRowOut[] {
  const rows: Row[] = []
  flatten(nodes, expanded, 0, rows)
  return rows.map(({ node, depth }) => ({ node, depth, expandable: node.lazy === true || (node.children?.length ?? 0) > 0 || (node.hides?.length ?? 0) > 0, expanded: expanded.has(node.id), selected: selected === node.id }))
}

// One row as the line the pane draws (cut to the width; the same text treeRows plus treeLabel make for the Dashboard's own tree).
export const rowText = (r: TreeRowOut, width: number): string =>
  treeLabel({ selected: r.selected, depth: r.depth, expandable: r.expandable, expanded: r.expanded, label: r.node.label, badge: r.node.badge ?? NO_BADGE, ...(r.node.mark ? { mark: r.node.mark } : {}) }, width)

// A row with a view (panel contract 8) draws its count as a link after the row, so the row is cut to leave it room: `(done 2/2) ↗`, the
// whole bracket and an arrow. A row with no view, or no count, is the row as it always was, count and all.
export function splitRow(r: TreeRowOut, width: number): { row: string; badgeLink?: string } {
  const badge = r.node.badge
  if (!r.node.view || !badge || badge.text === '') return { row: rowText(r, width) }
  const badgeLink = `(${badge.text}) ↗`
  return { row: rowText({ ...r, node: { ...r.node, badge: NO_BADGE } }, Math.max(1, width - cellWidth(badgeLink) - 1)), badgeLink }
}

// The view of a node (panel contract 8): its children one line each (at most `cap`, the rest counted), and what to say when there are none.
export type NodeView = { heading: string; rows: { id: string; text: string; finished: boolean }[]; more: number; note?: string }
export function viewOf(nodes: TreeNode[], id: string, cap: number): NodeView | undefined {
  const n = find(nodes, id)
  if (!n || n.view !== true) return undefined
  // A fold row ("3 done tasks", a node that `hides` siblings) is not a child of its own: its siblings are listed, so the cap counts real rows.
  const kids = (n.children ?? []).filter(c => c.hides === undefined)
  const rows = kids.slice(0, Math.max(0, cap)).map(c => ({ id: c.id, text: `${c.mark ?? (c.finished ? '✓' : '·')} ${stripMarkdown(c.label)}`, finished: c.finished === true }))
  const heading = `${stripMarkdown(n.label)}${n.badge?.text ? ` (${n.badge.text})` : ''}`
  const note = kids.length === 0 ? (n.lazy ? 'Its children were not sent' : 'Nothing under it') : undefined
  return { heading, rows, more: Math.max(0, kids.length - rows.length), ...(note ? { note } : {}) }
}

export function drawNodes(nodes: TreeNode[], expanded: ReadonlySet<string>, selected: string, width: number): string[] {
  return treeRowsOf(nodes, expanded, selected).map(r => rowText(r, width))
}

export function visibleIds(nodes: TreeNode[], expanded: ReadonlySet<string>): string[] {
  const rows: Row[] = []
  flatten(nodes, expanded, 0, rows)
  return rows.map(r => r.node.id)
}

function find(nodes: TreeNode[], id: string): TreeNode | undefined {
  for (const n of nodes) {
    if (n.id === id) return n
    const hit = find(n.children ?? [], id)
    if (hit) return hit
  }
  return undefined
}

export const detailOf = (nodes: TreeNode[], id: string): string[] => find(nodes, id)?.detail ?? []
export const actionsOf = (nodes: TreeNode[], id: string): TreeAction[] => find(nodes, id)?.actions ?? []

// ---- the check the host holds a guest's tree to (T-12-26b) ----

// The limits of a tree in a view. A large tree is about 300 nodes and 200 KB, so these leave room and still
// bound what one guest can make the host hold and draw.
export const TREE_LIMITS = { nodes: 1500, bytes: 400_000, depth: 8, id: 160, label: 240, badge: 40, mark: 2, detail: 12, detailLine: 400, actions: 6, actionLabel: 60, copyText: 400, path: 1024, hides: 200, links: 3, linkLabel: 24, url: 300 }

type Verdict = { ok: true } | { ok: false; reason: string }
const isObj = (v: unknown): v is Record<string, unknown> => typeof v === 'object' && v !== null && !Array.isArray(v)
const isText = (v: unknown, max: number): v is string => typeof v === 'string' && v.length > 0 && v.length <= max
const NODE_KEYS = new Set(['id', 'label', 'badge', 'mark', 'finished', 'lazy', 'exclusive', 'hides', 'view', 'links', 'detail', 'actions', 'children'])
// A link's address, the one rule (eval of PR 800): a pull request address on https: a lower case host, an owner, a repository, /pull/ and a
// number, with no port, user, query or fragment. The host's check, its opener and the guests' own copies all use this one text, held
// equal by a parity test in the plugin that ships the Plan panel and by the schema's pattern. Whether it may be opened is still the host's own
// check when it is pressed (`linkArgv` in tree-host.ts), since that needs the hosts this machine knows.
export const PULL_LINK = /^https:\/\/([a-z0-9][a-z0-9.-]{0,60})\/([A-Za-z0-9][A-Za-z0-9._-]{0,98})\/([A-Za-z0-9][A-Za-z0-9._-]{0,98})\/pull\/([1-9][0-9]{0,8})$/
// The host of a link that follows the rule, else undefined.
export function pullLinkHost(url: unknown): string | undefined {
  if (typeof url !== 'string' || url.length === 0 || url.length > TREE_LIMITS.url) return undefined
  return PULL_LINK.exec(url)?.[1]
}

// A link whose address breaks the rule is dropped, not the whole tree: one bad address on a node must not take the guest's tree away.
// Returns the tree as it came when nothing was dropped, and how many links went. A tree that is not a list, or a node or link that is
// not shaped as one, is left for `checkTree` to refuse.
export function dropBadLinks(tree: unknown): { tree: unknown; dropped: number } {
  if (!Array.isArray(tree)) return { tree, dropped: 0 }
  let dropped = 0
  const clean = (nodes: unknown[]): unknown[] =>
    nodes.map(n => {
      if (!isObj(n)) return n
      let next: Record<string, unknown> = n
      if (Array.isArray(n.links)) {
        const kept = n.links.filter(l => !isObj(l) || typeof l.url !== 'string' || pullLinkHost(l.url) !== undefined)
        if (kept.length !== n.links.length) {
          dropped += n.links.length - kept.length
          const { links: _links, ...rest } = n
          next = kept.length > 0 ? { ...rest, links: kept } : rest
        }
      }
      if (Array.isArray(n.children)) {
        const kids = clean(n.children)
        if (kids.some((k, i) => k !== (n.children as unknown[])[i])) next = { ...next, children: kids }
      }
      return next
    })
  const out = clean(tree)
  return dropped === 0 ? { tree, dropped: 0 } : { tree: out, dropped }
}
const LEVEL = new Set(['ok', 'warn', 'fail', 'info'])
// eslint-disable-next-line no-control-regex
const BAD_PATH = /[\u0000-\u001f\u007f]/

function checkAction(a: unknown, where: string): string | undefined {
  if (!isObj(a)) return `${where} has an action that is not an object`
  if (!isText(a.label, TREE_LIMITS.actionLabel)) return `${where} has an action with no label`
  if (a.kind === 'copy') {
    if (!isText(a.text, TREE_LIMITS.copyText)) return `${where} has a copy action with no text`
    const extra = Object.keys(a).find(k => !['label', 'kind', 'text'].includes(k))
    return extra ? `${where} has a copy action with an unknown key: ${extra}` : undefined
  }
  if (a.kind === 'open' || a.kind === 'terminal') {
    if (!isText(a.path, TREE_LIMITS.path) || !a.path.startsWith('/') || BAD_PATH.test(a.path) || a.path.split('/').includes('..')) return `${where} has ${a.kind === 'open' ? 'an open' : 'a terminal'} action whose path is not an absolute path without ..`
    const extra = Object.keys(a).find(k => !['label', 'kind', 'path'].includes(k))
    return extra ? `${where} has ${a.kind === 'open' ? 'an open' : 'a terminal'} action with an unknown key: ${extra}` : undefined
  }
  return `${where} has an action of kind ${typeof a.kind === 'string' ? a.kind.slice(0, 20) : 'none'}: only copy, open and terminal are allowed`
}

export function checkTree(tree: unknown): Verdict {
  if (!Array.isArray(tree)) return { ok: false, reason: 'view tree must be a list of nodes' }
  let bytes = 0
  try {
    bytes = JSON.stringify(tree).length
  } catch {
    return { ok: false, reason: 'view tree cannot be read as data' }
  }
  if (bytes > TREE_LIMITS.bytes) return { ok: false, reason: `view tree is ${bytes} bytes, over the limit of ${TREE_LIMITS.bytes}` }
  const seen = new Set<string>()
  let count = 0
  let problem: string | undefined
  const walk = (nodes: unknown[], depth: number, trail: string): void => {
    if (problem) return
    if (depth > TREE_LIMITS.depth) {
      problem = `view tree is deeper than ${TREE_LIMITS.depth} levels`
      return
    }
    for (const [i, n] of nodes.entries()) {
      const where = `view tree node ${trail}${i + 1}`
      if (++count > TREE_LIMITS.nodes) {
        problem = `view tree has more than ${TREE_LIMITS.nodes} nodes`
        return
      }
      if (!isObj(n)) return void (problem = `${where} is not an object`)
      if (!isText(n.id, TREE_LIMITS.id)) return void (problem = `${where} has no id`)
      if (!isText(n.label, TREE_LIMITS.label)) return void (problem = `${where} has no label`)
      if (seen.has(n.id)) return void (problem = `view tree has the id ${n.id.slice(0, 60)} twice`)
      seen.add(n.id)
      const extra = Object.keys(n).find(k => !NODE_KEYS.has(k))
      if (extra) return void (problem = `${where} has an unknown key: ${extra.slice(0, 30)}`)
      if (n.badge !== undefined && (!isObj(n.badge) || typeof n.badge.text !== 'string' || n.badge.text.length > TREE_LIMITS.badge || !LEVEL.has(String(n.badge.level)))) return void (problem = `${where} has a bad badge`)
      if (n.mark !== undefined && (typeof n.mark !== 'string' || n.mark.length > TREE_LIMITS.mark)) return void (problem = `${where} has a bad mark`)
      for (const flag of ['finished', 'lazy', 'exclusive', 'view'] as const) if (n[flag] !== undefined && typeof n[flag] !== 'boolean') return void (problem = `${where} has a ${flag} that is not true or false`)
      if (n.links !== undefined) {
        if (!Array.isArray(n.links)) return void (problem = `${where} has links that are not a list`)
        if (n.links.length > TREE_LIMITS.links) return void (problem = `${where} has more than ${TREE_LIMITS.links} links`)
        for (const l of n.links) {
          if (!isObj(l) || !isText(l.label, TREE_LIMITS.linkLabel)) return void (problem = `${where} has a link with no label`)
          if (pullLinkHost(l.url) === undefined) return void (problem = `${where} has a link whose address is not a pull request address on https`)
          const extraKey = Object.keys(l).find(k => !['label', 'url'].includes(k))
          if (extraKey) return void (problem = `${where} has a link with an unknown key: ${extraKey.slice(0, 30)}`)
        }
      }
      if (n.hides !== undefined && (!Array.isArray(n.hides) || n.hides.length > TREE_LIMITS.hides || !n.hides.every(h => isText(h, TREE_LIMITS.id)))) return void (problem = `${where} has a bad hides list`)
      if (n.detail !== undefined && (!Array.isArray(n.detail) || n.detail.length > TREE_LIMITS.detail || !n.detail.every(d => typeof d === 'string' && d.length <= TREE_LIMITS.detailLine))) return void (problem = `${where} has detail that is too long or not text`)
      if (n.actions !== undefined) {
        if (!Array.isArray(n.actions) || n.actions.length > TREE_LIMITS.actions) return void (problem = `${where} has more than ${TREE_LIMITS.actions} actions`)
        for (const a of n.actions) {
          const bad = checkAction(a, where)
          if (bad) return void (problem = bad)
        }
      }
      if (n.children !== undefined) {
        if (!Array.isArray(n.children)) return void (problem = `${where} has children that are not a list`)
        walk(n.children, depth + 1, `${trail}${i + 1}.`)
        if (problem) return
      }
    }
  }
  walk(tree, 1, '')
  return problem ? { ok: false, reason: problem } : { ok: true }
}
