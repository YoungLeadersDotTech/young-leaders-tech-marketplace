// The pane's one layout rule (user feedback 2026-11-12, "what's the consistency
// here?"): column 0 holds panel headings and pane-wide lines, column 2 every
// line inside a panel, column 4 the detail under one item. A line too long for
// the pane wraps at a space and its continuation hangs at the line's own indent
// (plus `extra`), never at column 0. Brackets are for actions only: a row you
// move through (a plan, a phase, an Open in target) is a plain Button.
// Widths are terminal columns, not characters: a CJK character or an emoji takes
// 2, a combining mark none (T-11-16 item 5), so a line is never drawn wider than
// the pane it was cut for.
// mod-kit's catalogue module, to copy (plugins cannot import one another); the
// full pattern is mod-kit's skills/mod-builder/references/pane-design.md.
// tree-list.ts imports the width helpers from here: copy both.

export const INDENT = { panel: 2, detail: 4 } as const
export const pad = (n: number) => ' '.repeat(Math.max(0, n))

// ---- terminal cell width ---------------------------------------------------

// Columns a character takes in a terminal: 0 for combining and zero-width marks, 2 for East Asian
// wide and fullwidth forms and emoji, else 1. A small table, not a full Unicode one.
const WIDE: readonly (readonly [number, number])[] = [
  [0x1100, 0x115f], [0x231a, 0x231b], [0x2329, 0x232a], [0x2705, 0x2705], [0x2728, 0x2728], [0x274c, 0x274c], [0x2b50, 0x2b50],
  [0x2e80, 0x303e], [0x3041, 0x33ff], [0x3400, 0x4dbf], [0x4e00, 0x9fff], [0xa000, 0xa4cf], [0xa960, 0xa97f], [0xac00, 0xd7a3],
  [0xf900, 0xfaff], [0xfe30, 0xfe6f], [0xff01, 0xff60], [0xffe0, 0xffe6], [0x1f300, 0x1f64f], [0x1f680, 0x1f6ff], [0x1f900, 0x1f9ff],
  [0x1fa70, 0x1faff], [0x20000, 0x3fffd],
]
const ZERO: readonly (readonly [number, number])[] = [[0x300, 0x36f], [0x483, 0x489], [0x591, 0x5bd], [0x200b, 0x200f], [0x20d0, 0x20ff], [0xfe00, 0xfe0f], [0xfe20, 0xfe2f], [0xe0100, 0xe01ef]]
const within = (table: readonly (readonly [number, number])[], cp: number) => table.some(([a, b]) => cp >= a && cp <= b)

export function charWidth(cp: number): number {
  if (cp < 32 || (cp >= 0x7f && cp < 0xa0)) return 0
  if (cp < 0x300) return 1
  if (within(ZERO, cp)) return 0
  return within(WIDE, cp) ? 2 : 1
}
const cpOf = (ch: string) => ch.codePointAt(0) ?? 0
export const cellWidth = (text: string) => {
  let n = 0
  for (const ch of text) n += charWidth(cpOf(ch))
  return n
}

// The UTF-16 index after the longest start of `text` that takes at most `cells` columns, never inside a surrogate pair.
function fitCells(text: string, cells: number): number {
  let used = 0
  let at = 0
  for (const ch of text) {
    const w = charWidth(cpOf(ch))
    if (used + w > cells) break
    used += w
    at += ch.length
  }
  return at
}

// At most `max` columns, ending in an ellipsis when it was cut.
export function clipCells(text: string, max: number): string {
  if (cellWidth(text) <= max) return text
  return `${text.slice(0, fitCells(text, Math.max(0, max - 1)))}…`
}

export function wrapHang(text: string, width: number, extra = 0): string[] {
  const w = Number.isFinite(width) ? Math.floor(width) : 0
  if (w <= 0 || cellWidth(text) <= w) return [text]
  const lead = /^ */.exec(text)?.[0].length ?? 0
  // A pane too narrow for the hang still gets 12 columns of text per line.
  const hang = pad(Math.min(lead + extra, Math.max(0, w - 12)))
  const out: string[] = []
  let body = text
  let first = true
  for (;;) {
    const prefix = first ? '' : hang
    const room = w - prefix.length
    if (cellWidth(body) <= room) {
      if (body !== '') out.push(prefix + body)
      return out
    }
    // Break at the last space that leaves some text on the line, else cut hard. A pane so narrow that not one
    // character fits still takes one, so the loop always moves on.
    const floor = first ? lead : 0
    const take = fitCells(body, room)
    const fit = take > 0 ? take : (body.codePointAt(0) ?? 0) > 0xffff ? 2 : 1
    let cut = body.lastIndexOf(' ', fit)
    if (cut <= floor) {
      cut = fit
      // One word longer than the line (an install command at a narrow pane): cut after a hyphen, @, slash or colon inside it when that
      // keeps at least a third of the line, so a name is not cut in the middle of a word. Else cut hard, so the line is used.
      const head = body.slice(0, fit)
      const edge = Math.max(head.lastIndexOf('-'), head.lastIndexOf('@'), head.lastIndexOf('/'), head.lastIndexOf(':')) + 1
      if (edge > floor && edge - floor >= Math.ceil(room / 3) && edge < body.length) cut = edge
    }
    // A pane no wider than the indent cuts inside it: push no blank line for that.
    const piece = body.slice(0, cut).trimEnd()
    if (piece !== '') out.push(prefix + piece)
    body = body.slice(cut).trimStart()
    first = false
  }
}

// The terminal draws an action Button as `[ label ]`: the columns it takes.
export function buttonWidth(label: string, hotkey?: string): number {
  return cellWidth(hotkey ? `${label} (${hotkey})` : label) + 4
}

// A view row as its screen lines: `  <mark><label>  <value>`. A value that is one
// unbreakable word (a PR link) and does not fit beside the label goes under it,
// indented to the label, so it stays next to what it belongs to. A terminal
// puts such a word at column 0 of the next line, apart from its label. Values
// with spaces wrap at words as before. `width` is the pane's columns.
export function rowLines(mark: string, label: string, value: string | undefined, width: number): string[] {
  const head = `  ${mark}${label}`
  if (!value) return [head]
  const one = `${head}  ${value}`
  if (!Number.isFinite(width) || cellWidth(one) <= width || /\s/.test(value)) return [one]
  // Lined up under the label when there is room, pulled back so the value ends
  // inside the pane (a value past the edge is hard-wrapped and its tail lands at
  // column 0), and never less than 2 columns.
  const indent = Math.max(2, Math.min(2 + cellWidth(mark) + 4, width - cellWidth(value)))
  return [head, `${' '.repeat(indent)}${value}`]
}
