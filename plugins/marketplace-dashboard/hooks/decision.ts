// The Decision panel as plain data (no engine here). A session that asks the
// person something with AskUserQuestion has a decision file written for it by
// another plugin's hook (random-skills): the text the model printed before the
// question, and the question itself. This module reads that file's text and
// turns it into the same View shape every panel is drawn from. It is read-only:
// nothing here answers for the person, and nothing writes or deletes the file.
//
// File: <base>/decision/<file id>.json, with
//   { version: 1, session_id, tool_use_id, written_at (UTC ISO), content, questions }
// where <base> is MARKETPLACE_DASHBOARD_HOME (absolute only), else
// ~/.claude/marketplace-dashboard. The file id is the session id when it is
// [A-Za-z0-9_-]{1,128}, else "h-" plus the first 40 hex characters of the
// SHA-256 of its UTF-8 bytes (the writer's rule, random-skills hooks/askq_state.py).

import { rowLines } from './host-logic'
import type { View, ViewRow } from './host-logic'
import { cellWidth, charWidth, clipCells, wrapHang } from './layout'

export type DecisionOption = { label: string; description: string }
export type DecisionQuestion = { header: string; question: string; options: DecisionOption[]; multiSelect: boolean }
export type Decision = { toolUseId: string; writtenAt: number; content: string; questions: DecisionQuestion[] }

// Caps: a file is untrusted input (its text can come from a transcript).
export const CAPS = {
  content: 200_000,
  questions: 8,
  options: 6,
  header: 120,
  question: 1000,
  label: 120,
  description: 600,
  lines: 400,
  // A file longer than this (in characters) is not parsed at all.
  fileChars: 600_000,
  maxAgeMs: 30 * 60 * 1000,
  // A written_at further ahead than this is a bad clock or a bad file, not a fresh one.
  skewMs: 5 * 60 * 1000,
} as const

export const PANEL_TITLE = 'Decision'

// ---- file name -------------------------------------------------------------

// The writer's pattern is Python's, whose $ also matches before one trailing newline, so such an id is
// used as it is (its file is named "<id>\n.json"). JS's $ without the m flag matches only at the very end.
const SAFE_ID = /^[A-Za-z0-9_-]{1,128}\n?$/

// SHA-256 of a string's UTF-8 bytes, as hex. Plain code, since this module has
// no engine and must not depend on a runtime library. A lone surrogate becomes
// "?" as Python's encode(errors="replace") does, to match the writer.
function utf8(text: string): number[] {
  const out: number[] = []
  for (let i = 0; i < text.length; i++) {
    let c = text.charCodeAt(i)
    if (c >= 0xd800 && c <= 0xdbff && i + 1 < text.length) {
      const d = text.charCodeAt(i + 1)
      if (d >= 0xdc00 && d <= 0xdfff) {
        c = 0x10000 + ((c - 0xd800) << 10) + (d - 0xdc00)
        i++
      }
    }
    if (c >= 0xd800 && c <= 0xdfff) out.push(0x3f)
    else if (c < 0x80) out.push(c)
    else if (c < 0x800) out.push(0xc0 | (c >> 6), 0x80 | (c & 63))
    else if (c < 0x10000) out.push(0xe0 | (c >> 12), 0x80 | ((c >> 6) & 63), 0x80 | (c & 63))
    else out.push(0xf0 | (c >> 18), 0x80 | ((c >> 12) & 63), 0x80 | ((c >> 6) & 63), 0x80 | (c & 63))
  }
  return out
}

const K = [
  0x428a2f98, 0x71374491, 0xb5c0fbcf, 0xe9b5dba5, 0x3956c25b, 0x59f111f1, 0x923f82a4, 0xab1c5ed5, 0xd807aa98, 0x12835b01, 0x243185be, 0x550c7dc3, 0x72be5d74, 0x80deb1fe, 0x9bdc06a7, 0xc19bf174,
  0xe49b69c1, 0xefbe4786, 0x0fc19dc6, 0x240ca1cc, 0x2de92c6f, 0x4a7484aa, 0x5cb0a9dc, 0x76f988da, 0x983e5152, 0xa831c66d, 0xb00327c8, 0xbf597fc7, 0xc6e00bf3, 0xd5a79147, 0x06ca6351, 0x14292967,
  0x27b70a85, 0x2e1b2138, 0x4d2c6dfc, 0x53380d13, 0x650a7354, 0x766a0abb, 0x81c2c92e, 0x92722c85, 0xa2bfe8a1, 0xa81a664b, 0xc24b8b70, 0xc76c51a3, 0xd192e819, 0xd6990624, 0xf40e3585, 0x106aa070,
  0x19a4c116, 0x1e376c08, 0x2748774c, 0x34b0bcb5, 0x391c0cb3, 0x4ed8aa4a, 0x5b9cca4f, 0x682e6ff3, 0x748f82ee, 0x78a5636f, 0x84c87814, 0x8cc70208, 0x90befffa, 0xa4506ceb, 0xbef9a3f7, 0xc67178f2,
]

export function sha256Hex(text: string): string {
  const bytes = utf8(text)
  const bitLen = bytes.length * 8
  bytes.push(0x80)
  while (bytes.length % 64 !== 56) bytes.push(0)
  const hi = Math.floor(bitLen / 0x100000000)
  const lo = bitLen >>> 0
  for (const w of [hi, lo]) bytes.push((w >>> 24) & 255, (w >>> 16) & 255, (w >>> 8) & 255, w & 255)
  const h = [0x6a09e667, 0xbb67ae85, 0x3c6ef372, 0xa54ff53a, 0x510e527f, 0x9b05688c, 0x1f83d9ab, 0x5be0cd19]
  const w = new Array<number>(64)
  const rotr = (x: number, n: number) => (x >>> n) | (x << (32 - n))
  for (let at = 0; at < bytes.length; at += 64) {
    for (let t = 0; t < 16; t++) w[t] = ((bytes[at + t * 4] ?? 0) << 24) | ((bytes[at + t * 4 + 1] ?? 0) << 16) | ((bytes[at + t * 4 + 2] ?? 0) << 8) | (bytes[at + t * 4 + 3] ?? 0)
    for (let t = 16; t < 64; t++) {
      const a = w[t - 15] as number
      const b = w[t - 2] as number
      const s0 = rotr(a, 7) ^ rotr(a, 18) ^ (a >>> 3)
      const s1 = rotr(b, 17) ^ rotr(b, 19) ^ (b >>> 10)
      w[t] = ((w[t - 16] as number) + s0 + (w[t - 7] as number) + s1) | 0
    }
    let [a, b, c, d, e, f, g, hh] = h as [number, number, number, number, number, number, number, number]
    for (let t = 0; t < 64; t++) {
      const t1 = (hh + (rotr(e, 6) ^ rotr(e, 11) ^ rotr(e, 25)) + ((e & f) ^ (~e & g)) + (K[t] as number) + (w[t] as number)) | 0
      const t2 = ((rotr(a, 2) ^ rotr(a, 13) ^ rotr(a, 22)) + ((a & b) ^ (a & c) ^ (b & c))) | 0
      hh = g
      g = f
      f = e
      e = (d + t1) | 0
      d = c
      c = b
      b = a
      a = (t1 + t2) | 0
    }
    const add = [a, b, c, d, e, f, g, hh]
    for (let i = 0; i < 8; i++) h[i] = ((h[i] as number) + (add[i] as number)) | 0
  }
  return h.map(x => (x >>> 0).toString(16).padStart(8, '0')).join('')
}

// The writer's file id for a session id; '' for an empty id (no file to read).
export function decisionFileId(sessionId: string): string {
  if (!sessionId) return ''
  return SAFE_ID.test(sessionId) ? sessionId : `h-${sha256Hex(sessionId).slice(0, 40)}`
}

// <base>/decision/<id>.json, or '' without a base or an id. `base` is the
// dashboard home (dashboardHome in home.ts, with no CLAUDE_CONFIG_DIR step).
export function decisionPath(base: string, sessionId: string): string {
  const id = decisionFileId(sessionId)
  return base && id ? `${base.replace(/\/+$/, '')}/decision/${id}.json` : ''
}

// ---- cleaning --------------------------------------------------------------

// A prompt-injected transcript can carry terminal escape sequences; none may
// reach the pane. Whole sequences go first (CSI, OSC, DCS and the like, in both
// their 7-bit and 8-bit forms), then any control character that is left. No
// pattern may consume a newline, so a stray introducer cannot delete the lines after it.
/* eslint-disable no-control-regex */
const SEQUENCES = new RegExp(
  [
    '\\u001b\\][^\\u0007\\u001b\\n]*(?:\\u0007|\\u001b\\\\)?',
    '\\u001b\\[[0-?]*[ -/]*[@-~]?',
    '\\u001b[PX^_][^\\u001b\\n]*(?:\\u001b\\\\)?',
    '\\u001b[ -~]?',
    '\\u009d[^\\u0007\\u009c\\n]*(?:\\u0007|\\u009c)?',
    '\\u009b[0-?]*[ -/]*[@-~]?',
    '[\\u0090\\u0098\\u009e\\u009f][^\\u009c\\n]*\\u009c?',
  ].join('|'),
  'g',
)
// C0 and C1 controls (newline kept), zero-width and bidi controls, line and paragraph separators, BOM.
const CONTROLS = new RegExp('[\\u0000-\\u0009\\u000b-\\u001f\\u007f-\\u009f\\u061c\\u200b-\\u200f\\u2028\\u2029\\u202a-\\u202e\\u2066-\\u2069\\ufeff]', 'g')
/* eslint-enable no-control-regex */

// Newlines kept (content), or folded into spaces (a one-line field).
export function cleanText(value: unknown, keepNewlines = false): string {
  const text = typeof value === 'string' ? value : typeof value === 'number' || typeof value === 'boolean' ? String(value) : ''
  const plain = text.replace(/\r\n?/g, '\n').replace(/\t/g, '  ').replace(SEQUENCES, '').replace(CONTROLS, '')
  return keepNewlines ? plain : plain.replace(/\n+/g, ' ').trim()
}

// ---- terminal cell width ---------------------------------------------------

// The width helpers live in layout.ts (a mod-kit catalogue module, T-11-16 item 5); re-exported so callers keep one import.
export { cellWidth, charWidth, clipCells }
const cpOf = (ch: string) => ch.codePointAt(0) ?? 0

// The end index in `chars` (code points, so a surrogate pair is never split) after at most `cells` columns from `from`.
function takeCells(chars: string[], from: number, cells: number): number {
  let used = 0
  let i = from
  while (i < chars.length) {
    const w = charWidth(cpOf(chars[i] as string))
    if (used + w > cells) break
    used += w
    i++
  }
  return i
}

const clip = (text: string, max: number) => (text.length > max ? `${text.slice(0, max - 1)}…` : text)

// ---- parsing ---------------------------------------------------------------

const isObject = (v: unknown): v is Record<string, unknown> => typeof v === 'object' && v !== null && !Array.isArray(v)

function parseQuestion(raw: unknown): DecisionQuestion | undefined {
  if (!isObject(raw)) return undefined
  const header = clip(cleanText(raw.header), CAPS.header)
  const question = clip(cleanText(raw.question), CAPS.question)
  if (!header && !question) return undefined
  const options: DecisionOption[] = []
  for (const o of Array.isArray(raw.options) ? raw.options : []) {
    if (options.length >= CAPS.options) break
    if (!isObject(o)) continue
    const label = clip(cleanText(o.label), CAPS.label)
    if (!label) continue
    options.push({ label, description: clip(cleanText(o.description), CAPS.description) })
  }
  return { header, question, options, multiSelect: raw.multiSelect === true }
}

// The file's content as a typed decision, whatever its age: undefined when it is too big (over
// 600000 characters, so nothing large is parsed), not JSON, not version 1, another session's, or empty.
// Never throws. Pure in its text, so a caller may cache the result by text.
export function parseDecisionFile(text: string, sessionId: string): Decision | undefined {
  try {
    if (!sessionId || typeof text !== 'string' || text.length > CAPS.fileChars) return undefined
    const raw: unknown = JSON.parse(text)
    if (!isObject(raw) || raw.version !== 1 || raw.session_id !== sessionId) return undefined
    const writtenAt = typeof raw.written_at === 'string' ? Date.parse(raw.written_at) : NaN
    if (!Number.isFinite(writtenAt)) return undefined
    const content = dedupeLines(cleanText(typeof raw.content === 'string' ? raw.content.slice(0, CAPS.content) : '', true).trim())
    const questions: DecisionQuestion[] = []
    for (const q of Array.isArray(raw.questions) ? raw.questions : []) {
      if (questions.length >= CAPS.questions) break
      const parsed = parseQuestion(q)
      if (parsed) questions.push(parsed)
    }
    if (!content && questions.length === 0) return undefined
    return { toolUseId: clip(cleanText(raw.tool_use_id), 200), writtenAt, content, questions }
  } catch {
    return undefined
  }
}

// Fresh: written at most 30 minutes ago, and not dated more than 5 minutes ahead of the clock.
export function isFresh(d: Decision, nowMs: number): boolean {
  if (!Number.isFinite(nowMs)) return false
  const age = nowMs - d.writtenAt
  return age <= CAPS.maxAgeMs && age >= -CAPS.skewMs
}

// The file's text, or undefined when there is nothing to show (see parseDecisionFile, and stale).
export function parseDecision(text: string, nowMs: number, sessionId: string): Decision | undefined {
  const d = parseDecisionFile(text, sessionId)
  return d && isFresh(d, nowMs) ? d : undefined
}

// ---- view ------------------------------------------------------------------

const MARK = '»'

// A row that fits `width` columns is returned as it is, byte for byte, so a table keeps its columns. A
// wider one is cut at `width` columns, never inside a character, each cut line but the last ending in
// a visible » and each continuation keeping the row's leading spaces. At most `limit` rows come back.
export function wrapLine(line: string, width: number, limit = Infinity): string[] {
  if (cellWidth(line) <= width) return [line]
  const chars = Array.from(line)
  const lead = Math.min(/^ */.exec(line)?.[0].length ?? 0, 8, Math.floor(width / 4))
  const out: string[] = []
  let i = 0
  while (i < chars.length && out.length < limit) {
    const pad = out.length === 0 ? '' : ' '.repeat(lead)
    const avail = width - pad.length
    const whole = takeCells(chars, i, avail)
    if (whole >= chars.length) {
      out.push(pad + chars.slice(i).join(''))
      break
    }
    let end = takeCells(chars, i, avail - 1)
    if (end === i) {
      // Not even one character fits beside the marker (a wide one in a tiny pane): a stand-in keeps it moving.
      out.push(`${pad}·${MARK}`.slice(0, Math.max(1, avail)))
      i += 1
      continue
    }
    out.push(pad + chars.slice(i, end).join('') + MARK)
    i = end
  }
  return out
}

// The code fence open after this (trimmed) line, as its opening token ('' when none). A line starting with three or more backticks or
// tildes opens one (not a one-line ```x```); it closes only on a bare line of the same character at least as long, so a ```js line or a
// ~~~ line inside a longer fence stays code.
const fenceAfter = (key: string, open: string): string => {
  if (open === '') {
    const m = /^(`{3,}|~{3,})/.exec(key)
    return m && !key.slice(m[1]!.length).includes(m[1]!) ? m[1]! : ''
  }
  const m = /^(`{3,}|~{3,})\s*$/.exec(key)
  return m && m[1]![0] === open[0] && m[1]!.length >= open.length ? '' : open
}

// Whether a line is a table row or aligned columns, which keep their columns (hard cut) rather than wrap at spaces: a row that
// starts with a pipe or a box-drawing character, has two pipes, or has two gaps of two or more spaces between words (one
// gap is prose: a sentence break typed with two spaces).
export const isTableLike = (line: string): boolean => {
  const t = line.trim()
  return /^[|\u2502\u2503\u250c-\u257f]/.test(t) || (t.match(/\|/g)?.length ?? 0) >= 2 || /\S {2,}\S.*\S {2,}\S/.test(t.replace(/[.!?:;] {2,}(?=\S)/g, ' '))
}

// A line of prose wrapped at spaces to `width` columns, at most `limit` rows. The first row keeps the line's own indent; a
// continuation hangs under the text of a bullet or numbered item (`- `, `1. `) and otherwise keeps the indent, so a paragraph reads
// at columns 0, 2 and 4 and never starts a row at a stray column. A word wider than the room is cut with a visible » (nothing is lost at 4 columns or more; a smaller pane gets a stand-in for a wide character).
export function wrapProse(line: string, width: number, limit = Infinity): string[] {
  if (cellWidth(line) <= width) return [line]
  // The indent and hang stay under half the pane, so a row always has room for a piece of a word and the marker.
  const bound = Math.max(0, Math.floor((width - 2) / 2))
  const indent = Math.min(/^ */.exec(line)?.[0].length ?? 0, 8, Math.floor(width / 4), bound)
  const body = line.trimStart()
  const marker = /^(?:[-*+]|\d+[.)])\s+(\[[ xX]\]\s+)?/.exec(body)
  const bullet = marker ? (/^(?:[-*+]|\d+[.)])/.exec(body)?.[0].length ?? 0) + 1 + (marker[1] ? 4 : 0) : 0
  const rest = ' '.repeat(Math.min(indent + bullet, bound))
  const out: string[] = []
  let cur = ' '.repeat(indent)
  let hasWord = false
  const flush = () => {
    out.push(cur)
    cur = rest
    hasWord = false
  }
  for (const word of body.split(/\s+/).filter(Boolean)) {
    if (out.length >= limit) return out
    if (hasWord) {
      if (cellWidth(cur) + 1 + cellWidth(word) <= width) {
        cur += ` ${word}`
        continue
      }
      flush()
      if (out.length >= limit) return out
    }
    if (cellWidth(cur) + cellWidth(word) <= width) {
      cur += word
      hasWord = true
      continue
    }
    // A word too wide for a row: cut across rows, each cut row ending in the marker (nothing is lost).
    const chars = Array.from(word)
    let i = 0
    for (;;) {
      const avail = Math.max(1, width - cellWidth(cur))
      if (takeCells(chars, i, avail) >= chars.length) {
        cur += chars.slice(i).join('')
        hasWord = true
        break
      }
      const end = takeCells(chars, i, Math.max(1, avail - 1))
      if (end === i) {
        // Not even one character fits beside the marker (a wide one in a tiny pane): a stand-in keeps it moving.
        out.push(`${cur}·${MARK}`)
        i += 1
      } else {
        out.push(cur + chars.slice(i, end).join('') + MARK)
        i = end
      }
      cur = rest
      if (out.length >= limit) return out
    }
  }
  if (hasWord && out.length < limit) out.push(cur)
  return out
}

// A long line the message repeats is kept once (a status line often appears twice), when the file is read. Only a line of 30 or more
// characters counts; a list item, a quote, a table row and anything inside a code fence keep their repeats, since dropping those
// would change what the person decides on. The first copy stays where it was. (The "more lines" count then counts the lines kept.)
export function dedupeLines(text: string): string {
  const seen = new Set<string>()
  let fenced = ''
  return text
    .split('\n')
    .filter(line => {
      const key = line.trim()
      const wasFenced = fenced
      fenced = fenceAfter(key, fenced)
      // A line needs 20 word characters to count, so rules and box borders repeat; headings, list items, quotes and table rows repeat too.
      if (wasFenced || fenced || key.length < 30 || (key.match(/\w/g)?.length ?? 0) < 20 || /^(?:[-*+>]\s|\d+[.)]\s|#|\|)/.test(key)) return true
      if (seen.has(key)) return false
      seen.add(key)
      return true
    })
    .join('\n')
}

// Prose (a question) wrapped at words to `width` columns; a word wider than the pane is cut.
export function wordWrap(text: string, width: number): string[] {
  const out: string[] = []
  let cur = ''
  for (const word of text.split(/\s+/).filter(Boolean)) {
    let w = word
    while (cellWidth(w) > width) {
      if (cur) {
        out.push(cur)
        cur = ''
      }
      const chars = Array.from(w)
      const end = Math.max(1, takeCells(chars, 0, width))
      out.push(chars.slice(0, end).join(''))
      w = chars.slice(end).join('')
    }
    if (!cur) cur = w
    else if (cellWidth(cur) + 1 + cellWidth(w) <= width) cur += ` ${w}`
    else {
      out.push(cur)
      cur = w
    }
  }
  if (cur) out.push(cur)
  return out
}

// The content as rows of at most `width` columns, one blank row at most between paragraphs. Work stops
// at `cap` rows: `more` counts the source lines (what the chat shows) not drawn. `src` holds, for each
// row, the index of the source line it came from. `fullTo` is the first source line not wholly in `rows`
// (a line the cap stopped inside counts as cut), so `more` is the non-blank lines from `fullTo` on.
export function contentLines(content: string, width: number, cap = CAPS.lines): { rows: string[]; more: number; src: number[]; fullTo: number } {
  const rows: string[] = []
  const src: number[] = []
  const lines = content.split('\n')
  let fenced = ''
  let at = 0
  for (; at < lines.length && rows.length < cap; at++) {
    const line = lines[at] as string
    if (line.trim() === '') {
      if (rows.length > 0 && rows[rows.length - 1] !== '') {
        rows.push('')
        src.push(at)
      }
    } else {
      // A line in a code fence, or a fence line, keeps its spacing (hard cut), like a table row.
      const wasFenced = fenced
      fenced = fenceAfter(line.trim(), fenced)
      const made = (wasFenced || fenced !== '' || isTableLike(line) ? wrapLine : wrapProse)(line, width, cap - rows.length + 1)
      rows.push(...made)
      for (let i = 0; i < made.length; i++) src.push(at)
    }
  }
  // Trailing blank rows are no loss.
  while (rows.length > 0 && rows[rows.length - 1] === '') {
    rows.pop()
    src.pop()
  }
  // The cap stopped inside the last line drawn: that line is cut too.
  const inside = rows.length > cap
  let more = inside ? 1 : 0
  const fullTo = inside ? at - 1 : at
  if (inside) {
    rows.length = cap
    src.length = cap
  }
  for (; at < lines.length; at++) if ((lines[at] as string).trim() !== '') more++
  return { rows, more, src, fullTo }
}

// A row's label must not be empty (the view contract); a blank line is one space.
const BLANK = ' '

// The pane's rows are the budget. While a question box is open the dialog holds the keyboard, so the pane
// cannot be scrolled (and a plugin gets no keys then): anything past the pane's last row is out of reach.
// Given `rows`, the rows this view may take as the host draws them (the caller has already taken off the
// rows above the panel, its heading and the scroll notice), the view degrades in a fixed order and never
// exceeds `rows` when that is achievable:
// The panel is the question sections first, then the pasted content under a "Context" heading (one row of the budget), so the order the
// view degrades in is by cost, not by position:
//   1. content is cut (the START is kept, at source-line boundaries; at least 2 lines when there is room),
//   2. options are cut evenly (a row says how many are in the question box),
//   3. each question collapses to one row, `Q<n> <header>: <question> (<k> options in the question box)`,
//   4. as many of those rows as fit, then `(<m> more questions in the question box)`, always shown when a
//      question is dropped (it takes a row from the shown questions if it must).
// The status line, the Context heading and the more-lines row come first in priority. Every row, content included, is costed by
// the one function the host's drawing is modelled on (`rowCost`: the host's `rowLines`, then its `wrapHang`
// at the pane width with the hang of 2 `drawBody` gives, counted in terminal columns since layout.ts got cell widths, T-11-16 item 5), so the fit
// and the drawing cannot drift. The floor (`decisionFloor`) is the status line's rows, one question row, the
// more-lines row when content is cut and the more-questions row when there are several questions; a pane
// with less room than that overflows by the difference. Everything fits (all content, all options, no
// more-lines row) once `rows` is at least the status rows plus the content rows plus each question's rows: a
// question of one text row and two options whose label and description each fit on one row is 5 rows (header,
// text, choose line, two options); an option that wraps costs more. Without `rows` nothing is fitted and the
// 400-row cap is the only bound.
const MORE_LINES = 'in the chat above'
// The whole sentence when the pane is wide enough, else a shorter one that still says where the text is.
const moreRow = (n: number, width: number) => {
  const noun = n === 1 ? 'line' : 'lines'
  const full = `(${n} more ${noun} ${MORE_LINES} - the full text is there)`
  return cellWidth(full) <= width ? full : clipCells(`(${n} more ${noun} ${MORE_LINES})`, width)
}

// Rows the host draws for one panel row on a pane `paneWidth` wide: rowLines, then wrapHang with the hang
// of 2 that drawBody gives (register.tsx). Shared by the fit and by tests.
export function rowCost(label: string, value: string | undefined, paneWidth: number): number {
  return rowLines('', label, value, paneWidth).reduce((n, text) => n + wrapHang(text, paneWidth, 2).length, 0)
}
// A section's rows as drawn: its heading (one line at the panel column) and each row.
export function sectionCost(section: View['sections'][number], paneWidth: number): number {
  const head = section.heading ? wrapHang(`  ${section.heading}`, paneWidth, 0).length : 0
  return head + section.rows.reduce((n, r) => n + rowCost(r.label, r.value, paneWidth), 0)
}
// The whole view as drawn: its status line, then each section.
export function viewCost(view: View, paneWidth: number): number {
  const status = view.status ? wrapHang(`  ! ${view.status.text}`, paneWidth, 0).length : 0
  return status + view.sections.reduce((n, s) => n + sectionCost(s, paneWidth), 0)
}

const waitingText = (d: Decision) => (d.questions.length === 0 ? 'Waiting for your answer' : `Waiting for your answer (${d.questions.length} question${d.questions.length === 1 ? '' : 's'})`)
const paneOf = (bodyColumns: number) => (Number.isFinite(bodyColumns) ? Math.floor(bodyColumns) : 80)
const widthOf = (bodyColumns: number) => Math.max(2, Math.min(Number.isFinite(bodyColumns) ? Math.floor(bodyColumns) - 4 : 76, 116))
// One row a question: Q<n> <header>: <question> (<k> options in the question box), the question clipped to fit.
const collapsedRow = (q: DecisionQuestion, i: number, width: number): ViewRow => {
  const tail = ` (${q.options.length} option${q.options.length === 1 ? '' : 's'} in the question box)`
  const head = `Q${i + 1} ${q.header ? `${q.header}: ` : ''}${q.question}`.replace(/\s+/g, ' ').trim()
  if (cellWidth(head) + cellWidth(tail) <= width) return { label: head + tail }
  // A pane too narrow for the tail keeps the number and header instead: the tail is the first thing to go.
  return { label: width < cellWidth(tail) + 10 ? clipCells(head, width) : clipCells(head, width - cellWidth(tail)) + tail }
}
const questionsNotice = (left: number, width: number): ViewRow => ({ label: clipCells(`(${left} more question${left === 1 ? '' : 's'} in the question box)`, width), status: 'info' })

// The fewest rows the fitted panel can take (it is never drawn in less): the status line's rows, the first
// question as one row, the more-lines row when there is content, and the more-questions row when there are
// several questions. A pane with less room than this overflows by the difference.
export function decisionFloor(d: Decision, bodyColumns: number): number {
  const width = widthOf(bodyColumns)
  const pane = paneOf(bodyColumns)
  const status = wrapHang(`  ! ${waitingText(d)}`, pane, 0).length
  const first = d.questions[0] ? rowCost(collapsedRow(d.questions[0], 0, width).label, undefined, pane) : 0
  const content = contentLines(d.content, width)
  const more = content.rows.length > 0 ? 1 + rowCost(moreRow(Math.max(1, d.content.split('\n').filter(l => l.trim() !== '').length), width), undefined, pane) : 0
  const notice = d.questions.length > 1 ? rowCost(questionsNotice(d.questions.length - 1, width).label, undefined, pane) : 0
  return status + first + more + notice
}

export function decisionView(d: Decision, bodyColumns: number, rows?: number): View {
  // Rows are drawn two columns in, and a label is held to 120 characters by the contract; never wider than the pane.
  const width = widthOf(bodyColumns)
  const paneWidth = paneOf(bodyColumns)
  const budget = rows !== undefined && Number.isFinite(rows) ? Math.max(decisionFloor(d, bodyColumns), Math.floor(rows)) : undefined
  const many = d.questions.length > 1

  const waiting = waitingText(d)
  const status: View['status'] = { level: 'warn', text: waiting }
  const statusRows0 = wrapHang(`  ! ${waiting}`, paneWidth, 0).length

  // One question as a section, its options cut to `keep` (a note says how many are in the question box).
  const section = (q: DecisionQuestion, i: number, keep: number): View['sections'][number] => {
    // An assumption: the box asks them in order, so the first is the one open now (the file does not say).
    const mark = many ? `Question ${i + 1} of ${d.questions.length} (${i === 0 ? 'open now' : 'next'})` : 'Question (open now)'
    const out: ViewRow[] = (q.question ? wordWrap(q.question, width) : []).map(label => ({ label }))
    out.push({ label: clipCells(q.multiSelect ? 'Choose any number of these' : 'Choose one of these', width), status: 'info' })
    // One line a label, the description under it at the detail column (columns 2 and 4 in the pane).
    q.options.slice(0, keep).forEach((o, n) => {
      out.push({ label: clipCells(`${n + 1}. ${o.label}`, Math.min(120, width)) })
      // (A pane under 6 columns has no room for the indent.)
      const ind = width >= 6 ? '  ' : ''
      if (o.description) for (const l of wordWrap(o.description, Math.max(1, width - ind.length))) out.push({ label: `${ind}${l}` })
    })
    const cut = q.options.length - Math.min(keep, q.options.length)
    if (cut > 0) out.push({ label: clipCells(`(${cut} more option${cut === 1 ? '' : 's'} in the question box)`, width), status: 'info' })
    return { heading: clipCells(q.header ? `${mark}: ${q.header}` : mark, Math.min(80, width)), rows: out }
  }
  const full = (keep: number) => d.questions.map((q, i) => section(q, i, keep))
  const sectionsCost = (secs: View['sections']) => secs.reduce((n, sec) => n + sectionCost(sec, paneWidth), 0)
  // The pasted context sits under the question, headed "Context" (design evaluation of 2026-12-09).
  const contentSection = (rowsOut: ViewRow[]): View['sections'] => (rowsOut.length > 0 ? [{ heading: clipCells('Context', Math.min(80, width)), rows: rowsOut }] : [])
  const plain = (label: string): ViewRow => ({ label: label === '' ? BLANK : label })
  const cost1 = (r: ViewRow) => rowCost(r.label, r.value, paneWidth)

  const content = contentLines(d.content, width)
  const hasContent = content.rows.length > 0
  const srcLines = d.content.split('\n')
  // The Context heading is one more row whenever there is content to show.
  const statusRows = statusRows0 + (hasContent ? 1 : 0)
  const cutCount = (from: number) => srcLines.reduce((n, l, i) => (i >= from && l.trim() !== '' ? n + 1 : n), 0)

  if (budget === undefined) {
    const out = content.rows.map(plain)
    if (content.more > 0) out.push({ label: clipCells(`(${content.more} more lines in the chat)`, width), status: 'info' })
    return { title: PANEL_TITLE, status, sections: [...full(Infinity), ...contentSection(out)] }
  }

  // Each content row costed as the host draws it (in terminal columns, as layout.ts wraps).
  const crow = content.rows.map(plain)
  const ccost = crow.map(cost1)
  const csum = (k: number) => ccost.slice(0, k).reduce((n, c) => n + c, 0)
  const moreCost = hasContent ? rowCost(moreRow(Math.max(1, cutCount(0)), width), undefined, paneWidth) : 0
  const most = Math.max(0, ...d.questions.map(q => q.options.length))
  const moreOf = (from: number): ViewRow[] => {
    const n = cutCount(from)
    return n === 0 ? [] : [{ label: moreRow(n, width), status: 'info' }]
  }
  // The content rows to draw in `room` rows (after the more-lines row), cut at a source-line boundary where
  // there is one; one line taller than the room is cut inside, and the cut line counts as cut (the row says so).
  const fitContent = (room: number): ViewRow[] => {
    const greedy = () => {
      let k = 0
      while (k < crow.length && csum(k + 1) <= room) k++
      return k
    }
    let k = greedy()
    // Back to a source-line boundary where there is one.
    while (k > 0 && k < crow.length && content.src[k] === content.src[k - 1]) k--
    if (k === 0) k = greedy()
    // The line a cut falls inside counts as cut; a cut at a boundary starts at the next line.
    const inside = k > 0 && k < crow.length && content.src[k] === content.src[k - 1]
    const from = k >= crow.length ? content.fullTo : inside ? (content.src[k - 1] as number) : (content.src[k] as number)
    while (k > 0 && content.rows[k - 1] === '') k--
    return [...crow.slice(0, k), ...moreOf(from)]
  }
  const keepLines = (() => {
    let k = 0
    while (k < Math.min(2, crow.length)) k++
    return csum(k)
  })()
  const wholeContent = content.more === 0
  const done = (secs: View['sections'], contentRows: ViewRow[]): View => ({ title: PANEL_TITLE, status, sections: [...secs, ...contentSection(contentRows)] })

  // 1 and 2: content first, then options (most first, evenly).
  for (let keep = most; keep >= 0; keep--) {
    const secs = full(keep)
    const q = sectionsCost(secs)
    if (wholeContent && statusRows + csum(crow.length) + q <= budget) return done(secs, crow)
    if (statusRows + (hasContent ? moreCost + keepLines : 0) + q <= budget) return done(secs, hasContent ? fitContent(budget - statusRows - moreCost - q) : [])
  }
  // 3: every question one row.
  const rowsOnly = d.questions.map((q, i) => collapsedRow(q, i, width))
  const collapsed: View['sections'] = rowsOnly.length > 0 ? [{ rows: rowsOnly }] : []
  const cq = sectionsCost(collapsed)
  if (wholeContent && statusRows + csum(crow.length) + cq <= budget) return done(collapsed, crow)
  if (statusRows + (hasContent ? moreCost + keepLines : 0) + cq <= budget) return done(collapsed, hasContent ? fitContent(budget - statusRows - moreCost - cq) : [])
  // 4: as many question rows as fit (at least one), always with a row for the ones dropped; the more-lines row
  // stays and the content lines go.
  const avail = budget - statusRows - moreCost
  const costs = rowsOnly.map(cost1)
  let shown = 0
  let used = 0
  while (shown < rowsOnly.length && used + (costs[shown] as number) <= avail) used += costs[shown++] as number
  const list: ViewRow[] = []
  if (shown < rowsOnly.length) {
    // Questions are dropped: the notice row is kept, taking rows back from the shown questions if it must.
    const note = questionsNotice(rowsOnly.length - shown, width)
    const noteCost = cost1(note)
    while (shown > 1 && used + noteCost > avail) used -= costs[--shown] as number
    const dropped = rowsOnly.length - Math.max(1, shown)
    list.push(...rowsOnly.slice(0, Math.max(1, shown)), ...(dropped > 0 ? [questionsNotice(dropped, width)] : []))
  } else list.push(...rowsOnly)
  return done([{ rows: list }], hasContent ? moreOf(0) : [])
}
