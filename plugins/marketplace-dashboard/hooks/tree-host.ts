// The generic HOST half of panel contract 5's tree: a guest sends nodes as
// plain data, the host keeps which are open and which is selected, and draws every guest's tree the same way. Nothing here knows
// what a node is (the plan tree is one use). The nodes' shape is in tree-contract.ts; this file is the press and open rules.

import { pullLinkHost } from './tree-contract'
import type { TreeNode } from './tree-contract'

// `view` (panel contract 8): the node whose view is open under the tree; it is always the selected node, or there is none.
export type TreeState = { expanded: string[]; selected: string; view?: string }

// The key a panel's tree state is kept under: the panel key as the host built it, with anything a terminal could act on removed.
// eslint-disable-next-line no-control-regex
export const treeKeyOf = (panelKey: string): string => panelKey.replace(/[\u0000-\u001f\u007f-\u009f\u001b]/g, '').slice(0, 120)

type Found = { node: TreeNode; siblings: TreeNode[] }
function find(nodes: TreeNode[], id: string): Found | undefined {
  for (const n of nodes) {
    if (n.id === id) return { node: n, siblings: nodes }
    const hit = find(n.children ?? [], id)
    if (hit) return hit
  }
  return undefined
}

// A node and everything under it, by id.
function idsUnder(n: TreeNode): string[] {
  return [n.id, ...(n.children ?? []).flatMap(idsUnder)]
}

const expandable = (n: TreeNode): boolean => n.lazy === true || (n.children?.length ?? 0) > 0 || (n.hides?.length ?? 0) > 0

// A node was pressed: it is selected, and opened or closed when it can be. Closing closes what is open under it. Opening an
// `exclusive` node closes its exclusive siblings and what is open under them, so only one is on screen. An id the guest no longer
// sends changes nothing.
export function pressTreeNode(nodes: TreeNode[], state: TreeState, id: string): TreeState {
  const hit = find(nodes, id)
  if (!hit) return state
  // A node's view stays while the same node is pressed (it is open or closed under it); selecting any other node closes it.
  const view = state.view === id ? { view: id } : {}
  if (!expandable(hit.node)) return { expanded: state.expanded, selected: id, ...view }
  const open = state.expanded.includes(id)
  if (open) {
    const gone = new Set(idsUnder(hit.node))
    return { expanded: state.expanded.filter(k => !gone.has(k)), selected: id, ...view }
  }
  const gone = new Set<string>()
  if (hit.node.exclusive) for (const s of hit.siblings) if (s.exclusive && s.id !== id) for (const k of idsUnder(s)) gone.add(k)
  return { expanded: [...state.expanded.filter(k => !gone.has(k)), id], selected: id, ...view }
}

// A line in a node's view was pressed (panel contract 8): that child is selected and every node above it is opened, so it is among the
// visible rows and its detail and buttons are drawn; the view closes (it belonged to the node that was selected before).
export function revealNode(nodes: TreeNode[], state: TreeState, id: string): TreeState {
  const path = (list: TreeNode[]): string[] | undefined => {
    for (const n of list) {
      if (n.id === id) return []
      const under = path(n.children ?? [])
      if (under) return [n.id, ...under]
    }
    return undefined
  }
  const above = path(nodes)
  if (!above) return state
  return { expanded: [...state.expanded, ...above.filter(k => !state.expanded.includes(k))], selected: id }
}

// A node's count was pressed (panel contract 8): the node is selected and its view is opened under the tree, or closed when it was open.
// The tree's own open and closed nodes stay as they were. A node with no view, or an id the guest no longer sends, changes nothing.
export function openView(nodes: TreeNode[], state: TreeState, id: string): TreeState {
  const hit = find(nodes, id)
  if (!hit || hit.node.view !== true) return state
  return state.view === id ? { expanded: state.expanded, selected: id } : { expanded: state.expanded, selected: id, view: id }
}

// `open <https address>` for a link a guest's node names (panel contract 8), nothing else: a pull request address (https, a host, an owner, a
// repository, /pull/ and a number, no port, no user, no query, no fragment) on a host the person already uses (the hosts of the marketplaces
// added on this machine, and github.com). The guest never opens anything; the host asks the system to open the address in the person's browser.
// The shape is the one rule of tree-contract.ts (`pullLinkHost`), which the tree check uses too, so an address the check accepts is one this
// opens when its host is known. The allowlist is host-wide: any owner and repository on a host the person uses opens (it says so in the schema).
export function linkArgv(url: string, hosts: readonly string[]): string[] {
  const host = pullLinkHost(url)
  if (host === undefined || !hosts.includes(host)) return []
  return ['open', url]
}

// `open <file>` for a file a guest's node names, nothing else: an absolute path with no "..", no control characters, no leading
// dash and at most 1,024 characters. The host runs this itself; a guest never runs anything.
// eslint-disable-next-line no-control-regex
const BAD_PATH = /[\u0000-\u001f\u007f]/
// What a plain `open` may be given (panel contract 7): `open` would launch an app bundle, run a script or start an installer, so a file
// must be a document by its extension and a folder must have no extension in its name at all (any bundle kind has one). The host
// checks this on the real path, after asking what it is.
const DOCUMENT_EXT = new Set(['md', 'markdown', 'txt', 'json', 'jsonl', 'yaml', 'yml', 'csv', 'tsv', 'log', 'pdf', 'rst', 'toml', 'xml'])
const FOLDER_WITH_EXT = /^.+\.[^.]+$/
export function openAllowed(path: string, isDir: boolean): boolean {
  const name = path.replace(/\/+$/, '').split('/').pop() ?? ''
  if (isDir) return !FOLDER_WITH_EXT.test(name)
  const ext = /^.+\.([A-Za-z0-9]+)$/.exec(name)?.[1]?.toLowerCase()
  return ext !== undefined && DOCUMENT_EXT.has(ext)
}

export function openActionArgv(path: string): string[] {
  if (typeof path !== 'string' || path.length === 0 || path.length > 1024) return []
  if (!path.startsWith('/') || BAD_PATH.test(path) || path.split('/').includes('..')) return []
  // Plain `open` (panel contract 7): the person's own default app for a file, Finder for a folder. `-t` forced the text editor.
  return ['open', path]
}
