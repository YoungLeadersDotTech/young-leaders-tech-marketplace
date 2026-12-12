// A tree list as plain logic: rows you walk with Tab or the arrows, drawn one
// line each at most the pane's width, with a window around the selection when
// the list is long. Nothing here knows what the rows are (the Dashboard's plan
// tree is one use). mod-kit's catalogue module, to copy (plugins cannot import
// one another); the pane design pattern is mod-kit's
// skills/mod-builder/references/pane-design.md. It imports the column-width
// helpers from layout.ts: copy both.

import { cellWidth, clipCells } from './layout'

export type Level = 'ok' | 'warn' | 'fail' | 'info'
export type Badge = { text: string; level: Level }
// `mark` replaces the default open, closed or leaf mark (a done task's ✓); an empty badge text draws no tail.
export type ListRow = { key: string; depth: number; label: string; badge: Badge; expandable: boolean; expanded: boolean; selected: boolean; mark?: string }

export const clip = (t: string, n: number) => (t.length > n ? `${t.slice(0, n - 1)}…` : t)

// Markdown marks mean nothing in a terminal row: `**See it**` or backticks only add noise.
// Code stays as written: only its backticks go, so `__init__` is still `__init__` (T-11-16 item 5).
export function stripMarkdown(t: string): string {
  return t.replace(/`([^`]*)`|\*\*|__/g, (_m, code?: string) => code ?? '').replace(/`/g, '').replace(/\s+/g, ' ').trim()
}

// Cut in the middle, so the end of a name (a date such as `--2026-11-06`) survives. `n` is columns: a wide
// character takes 2 (T-11-16 item 5).
export function clipMiddle(t: string, n: number): string {
  if (cellWidth(t) <= n) return t
  const end = Math.min(12, Math.floor(n / 2))
  // The tail is the last `end` columns, taken whole characters at a time.
  const chars = Array.from(t)
  let tail = ''
  let used = 0
  for (let i = chars.length - 1; i >= 0; i--) {
    const w = cellWidth(chars[i] as string)
    if (used + w > end) break
    tail = `${chars[i]}${tail}`
    used += w
  }
  return `${clipCells(t, n - used)}${tail}`
}

// One row as one line of at most `width` columns: selection mark, indent, open
// or closed mark, the label cut with an ellipsis to fit, then the badge, which
// is never cut. A line longer than the pane wraps to column 0 and nothing lines
// up (user feedback 2026-11-12). A pane too narrow for even a short label still
// gets 12 columns of it. Top-level labels are cut in the middle. Widths are
// terminal columns (a CJK character or an emoji takes 2). A row's own `mark`
// replaces the default one, and a badge with no text draws no tail: a task
// says done or open by its leading ✓ or ·, not by a trailing word.
export function treeLabel(r: Pick<ListRow, 'selected' | 'depth' | 'expandable' | 'expanded' | 'label' | 'badge'> & { mark?: string }, width: number): string {
  const mark = r.mark ?? (!r.expandable ? '·' : r.expanded ? '▾' : '▸')
  const head = `${r.selected ? '›' : ' '} ${'  '.repeat(r.depth)}${mark} `
  const tail = r.badge.text ? ` (${r.badge.text})` : ''
  const w = Number.isFinite(width) ? Math.floor(width) : 80
  const room = Math.max(12, w - cellWidth(head) - cellWidth(tail))
  const label = stripMarkdown(r.label)
  return `${head}${r.depth === 0 ? clipMiddle(label, room) : clipCells(label, room)}${tail}`
}

// Arrow keys: the next or previous row; an unknown selection goes to the first.
export function selectedMove<R extends { key: string }>(rows: R[], selected: string, by: 1 | -1): string {
  const at = rows.findIndex(r => r.key === selected)
  if (at < 0) return rows[0]?.key ?? ''
  return rows[Math.min(rows.length - 1, Math.max(0, at + by))]?.key ?? selected
}

// At most `max` rows around the selection, and how many are left out each side
// (the pane says so: a capped list names what it left out).
export function windowRows<R extends { key: string }>(rows: R[], selected: string, max: number): { rows: R[]; before: number; after: number } {
  if (rows.length <= max) return { rows, before: 0, after: 0 }
  const at = Math.max(0, rows.findIndex(r => r.key === selected))
  const start = Math.min(rows.length - max, Math.max(0, at - Math.floor(max / 2)))
  return { rows: rows.slice(start, start + max), before: start, after: rows.length - start - max }
}
