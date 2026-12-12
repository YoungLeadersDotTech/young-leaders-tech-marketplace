// One rule for every capped list in the pane: a list with more items than its cap always has a control, in both states (capped,
// open), whatever row is expanded or picked: only the count and the cap decide it. register.tsx draws each list's control from this,
// and a test holds every capped list in the file to it.

// The capped lists the pane draws. A new capped list is added here and drawn through capControl, or the pytest over register.tsx
// fails.
export const CAPPED_LISTS = ['sessions'] as const
export type CappedList = (typeof CAPPED_LISTS)[number]

const KEY: Record<CappedList, string> = { sessions: 'sessions:all' }
// What the open state's label names, so the person knows which list "fewer" is for.
const FEWER: Record<CappedList, string> = { sessions: 'Show fewer' }
const ALL: Record<CappedList, (total: number) => string> = { sessions: n => `Show all ${n}` }

// A guest tree's window (T-11-16 item 4): the pane's rows less the rows already laid out above the tree and the rows the
// selected node's detail needs under it, within 6 to 30. It was a fixed 12, so a short pane pushed the Preview off the screen and a tall one
// left rows unused. A pane that does not say its height keeps 12. The engine owns the scrolling past that.
export const TREE_WINDOW = { fallback: 12, floor: 6, ceiling: 30, reserve: 9 } as const
export function treeWindowSize(bodyRows: number | undefined, above: number): number {
  if (bodyRows === undefined || !Number.isFinite(bodyRows)) return TREE_WINDOW.fallback
  const room = Math.floor(bodyRows) - Math.max(0, Math.floor(Number.isFinite(above) ? above : 0)) - TREE_WINDOW.reserve
  return Math.min(TREE_WINDOW.ceiling, Math.max(TREE_WINDOW.floor, room))
}

export type CapControl = { key: string; label: string; hidden: number }

// total: how many items the list has; cap: how many it shows capped; open: the list is showing them all.
export function capControl(list: CappedList, total: number, cap: number, open: boolean): CapControl | undefined {
  if (!Number.isFinite(total) || total <= cap) return undefined
  return { key: KEY[list], label: open ? FEWER[list] : ALL[list](total), hidden: open ? 0 : total - cap }
}
