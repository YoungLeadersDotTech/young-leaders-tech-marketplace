// Where the pane goes for a terminal of a given width, said in plain words, and only when the width changes it. Plain logic.
//
// Seen live (gotchas.md, Panes): a pane opens unasked only in a terminal of about 144 columns or more, opens at the side when
// asked for from about 110, and below that sits in a dock along the bottom. These are terminal widths, not the pane's own.

export const SIDE_UNASKED = 144
export const SIDE_ASKED = 110

// undefined when the width is unknown or wide enough that nothing changes.
export function placementNote(columns: number | undefined): string | undefined {
  if (columns === undefined || !Number.isFinite(columns) || columns <= 0) return undefined
  if (columns < SIDE_ASKED) return `Your terminal is ${columns} columns wide, so the Dashboard shows along the bottom. Make it at least ${SIDE_UNASKED} wide to have it open at the side.`
  if (columns < SIDE_UNASKED) return `Your terminal is ${columns} columns wide, so the Dashboard opens at the side only when you ask for it. Make it at least ${SIDE_UNASKED} wide to have it open by itself.`
  return undefined
}
