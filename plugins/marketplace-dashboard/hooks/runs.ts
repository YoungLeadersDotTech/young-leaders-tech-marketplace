import { INDENT } from './layout'

// Styled text for the pane (T-12-17). A line may carry `runs`: pieces of text with their own bold,
// italic, dim or colour. Width and wrapping are always measured on the joined text, so a styled line
// wraps exactly where the plain one did and the 62-column tests hold.

export type Run = { text: string; bold?: boolean; italic?: boolean; dim?: boolean; inverse?: boolean; color?: string }

// A run that is styled at all: a piece with no styled run is drawn as plain text again.
export const isStyled = (r: Run): boolean => Boolean(r.bold || r.italic || r.dim || r.inverse || r.color)

export const runsText = (runs: readonly Run[]): string => runs.map(r => r.text).join('')

// A label row: the label bold, the mark, the indent and the value plain. `text` is a line as rowLines
// drew it: two spaces, the mark, then the label. Any other line (a wrapped value) stays one plain run.
export function labelRuns(text: string, mark: string, label: string): Run[] {
  const at = INDENT.panel + mark.length
  if (label === '' || !text.startsWith(' '.repeat(INDENT.panel) + mark + label)) return [{ text }]
  const rest = text.slice(at + label.length)
  return [{ text: text.slice(0, at) }, { text: label, bold: true }, ...(rest ? [{ text: rest }] : [])]
}

// The runs that fall inside each wrapped piece of their joined text. A piece is found in order, so text
// the wrap trimmed (a space at a break) or added (a hanging indent) is not carried across. A piece that
// cannot be found falls back to plain text.
export function splitRuns(pieces: readonly string[], runs: readonly Run[]): Run[][] {
  const joined = runsText(runs)
  // Where each run starts in the joined text.
  const starts: number[] = []
  let n = 0
  for (const r of runs) {
    starts.push(n)
    n += r.text.length
  }
  let cursor = 0
  return pieces.map(piece => {
    const body = piece.trimStart()
    const lead = piece.slice(0, piece.length - body.length)
    const at = body === '' ? -1 : joined.indexOf(body, cursor)
    if (at < 0) return [{ text: piece }]
    cursor = at + body.length
    const out: Run[] = lead ? [{ text: lead }] : []
    runs.forEach((r, i) => {
      const from = Math.max(at, starts[i] as number)
      const to = Math.min(at + body.length, (starts[i] as number) + r.text.length)
      if (to > from) {
        const { text: _t, ...style } = r
        out.push({ text: joined.slice(from, to), ...style })
      }
    })
    return out
  })
}
