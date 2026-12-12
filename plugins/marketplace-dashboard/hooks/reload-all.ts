import { RELOAD_TEXT, reloadPlan, terminalReadArgv, tmuxCaptureArgv, tmuxModeArgv } from './open-session'
import { appName, terminalOf, unreadableWhy } from './terminals'
import { cellWidth } from './layout'
import type { ReloadTarget } from './open-session'
import type { Terminal } from './terminals'

// Reload all (T-12-20): reload every session that is behind, but never type into one with anything on its screen
// that typing could change. No engine here: register.tsx runs the reads and the typing, this file decides.
//
// The rule: only a session whose prompt box is confirmed empty, or holds nothing but a dim prompt suggestion (0.29.1),
// gets /reload-plugins. A busy session, a REAL question or permission box that is open (0.29.2: told by its own shape,
// a selector row and a footer hint; a numbered list in a reply is ordinary text and does not skip) and ANY other text in
// the box (typing, or text a capture cannot tell from a suggestion) all mean skip. Unknown means skip too: a screen that
// could not be read, a box that could not be found, a colour code or a cursor that could not be read. Nothing here
// ever builds a key, an erase or a clear: a read is `tmux display-message` and `capture-pane`, an AppleScript that
// returns text, or (Ghostty, 0.46.0) an AppleScript that has Ghostty write the screen to a file the Dashboard reads.
// A Ghostty screen file has colour codes but no cursor, so there a suggestion is told by colour alone (`colourOnly`).
//
// A suggestion is told from typing by two facts of the capture (`tmux capture-pane -e` plus the cursor, probed
// read-only on Claude Code 2.1.325): its text is drawn dim (SGR 2) and the terminal cursor sits on its first
// character, two columns in, right after the prompt mark and its space. Real typing is not dim and the cursor ends
// it. Only the whole of those facts counts: every text character dim, the cursor on the first one, one row of input.
// Enter on a box showing a suggestion could submit the suggestion, so the typing for such a box is a separate step:
// the text goes without Enter, the box is read again, and Enter goes only when the box holds exactly the text
// (`boxHoldsExactly`).

export type ScreenKind = 'empty' | 'suggestion' | 'text' | 'dialog' | 'busy' | 'unknown'
export type Screen = { kind: ScreenKind; reason: string }
// The terminal cursor in cells, from the top left of the visible rows: tmux's #{cursor_x} and #{cursor_y}.
export type Cursor = { x: number; y: number }

// Fixed words: a reason never carries a line of the screen, which can hold anything.
export const REASON = {
  empty: 'its prompt box is empty',
  suggestion: 'its prompt box holds only a suggestion',
  text: 'its prompt box has text in it (typing or a suggestion), which sending would run with the reload',
  dialog: 'a question or a permission dialog is open on its screen',
  partialBox: 'a question or dialog box may be open, but it could not be read in full',
  busy: 'its screen shows it working, so it is busy',
  unreadable: 'its screen could not be read',
  noBox: 'its prompt box could not be confirmed empty',
  vim: 'its prompt box is in a vim mode, where typing would be commands',
  paneMode: 'its tmux pane is in a mode such as copy mode, where keys would not reach the session',
} as const
// A tab found by a title marker written to its tty (0.46.0) that no terminal answered to.
export const NOT_FOUND = (app: string) => `its ${appName(app)} tab could not be matched to its terminal`

// Only the bottom of the screen counts for a dialog or a working line: older output further up is just text.
const WINDOW = 14
// What is left under the box (the footer, a mode line) before a screen is not the one this knows.
const BELOW_BOX = 4
const MAX_BOX_ROWS = 12
// Escape sequences (colour, cursor moves, titles), then the other control characters, kept out of every decision.
// eslint-disable-next-line no-control-regex
const ESCAPES = /\u001b\[[0-9;?]*[ -/]*[@-~]|\u001b\][^\u0007\u001b]*(?:\u0007|\u001b\\)|\u001b[@-Z\\-_]/g
// eslint-disable-next-line no-control-regex
const CONTROL = /[\u0000-\u0008\u000b-\u001f\u007f]/g
// A real question or permission box (0.29.2) is told by its own shape, never by words or numbers anywhere in the reply.
// Claude Code draws one IN PLACE of the input box, as captured read-only from a throwaway 2.1.332 (an AskUserQuestion
// box, one with several questions and a multi-select, and a Bash permission dialog): a selector row, which is a pointer,
// a number, a full stop and a label (`❯ 1. label`, `❯ 1. [ ] label`, ` ❯ 1. Yes`), and a footer hint row that is the last
// row drawn (`Enter to select · ↑/↓ to navigate · Esc to cancel`, `Enter to select · Tab/Arrow keys to navigate · Esc to
// cancel`, `Esc to cancel · Tab to amend`). Those two marks must both be there, in that order, with the hint at the very
// bottom and the selector within SELECTOR_REACH rows above it: that is `dialog`. A hint with no selector, or a selector
// with no hint, is not enough to say a box is open and not enough to say none is, so it is unknown (skipped).
// Anything else with numbers in it, a list in a reply, an earlier prompt that starts "1.", a quote, is ordinary text.
const SELECTOR = /^\s*[❯>›]\s+\d+\.\s+\S/
const HINT = /^\s*(?:Enter to (?:select|confirm)|Esc to (?:cancel|exit|go back)|Tab to amend|Tab\/Arrow keys to navigate|↑\/↓ to navigate|ctrl[-+]g to edit)\b/i
// Any row at the foot that starts like a key hint, whatever its wording (`Enter to ...`, `Esc to ...`, `Tab to ...`,
// `ctrl-x to ...`, `↑/↓ to navigate`), except the busy footer's `esc to interrupt`. Only ever read in the last TAIL rows,
// and only to say unknown.
const LOOSE_HINT = /^\s*(?:(?:Enter|Esc|Tab|ctrl[-+]\w)\s+to\s+(?!interrupt)\w|[↑↓←→][^\n]*\bto\s+(?:navigate|select|move|choose)\b)/i
// The older dialog shape (an older capture): the question on the very row above the selector, nothing
// after it that is a rule, so an earlier prompt of the person's cannot be taken for it (a real capture has a blank row
// between a reply and that prompt, and the input box's rules under it).
const QUESTION = /^\s*(?:Do you want to|Would you like to)\b/i
// A yes or no prompt, or a continue prompt, as one of the last rows drawn: never the last rows of an ordinary screen,
// which end in the input box and its footer.
const PROMPT_LAST = /Switch model\?|Press Enter to continue|\(y\/n\)|\[Y\/n\]|\[y\/N\]/i
// The live bottom of the screen, in rows with something on them: where a box is drawn. A footer hint counts when it is in
// BOTTOM_ROWS of them; a hint alone (no selector) only makes the screen unknown when it is in the last TAIL, where a
// real box's hint always is. A selector counts when it is within SELECTOR_REACH rows above the hint.
const BOTTOM_ROWS = 12
const TAIL = 3
const SELECTOR_REACH = 20
const WORKING = /\b(?:esc|ctrl\+c) to interrupt\b|^\s*\S\s+\S.*…\s*\(\d+\s?[smh]\b/i
const PROMPT = /^\s*[❯>›]/
const VIM_COMMAND = /--\s*(?:NORMAL|VISUAL)\b/i

const isRule = (line: string) => {
  const t = line.trim()
  const bars = (t.match(/[─━]/g) ?? []).length
  return bars >= 10 && bars * 10 >= t.length * 7
}
const isBoxTop = (line: string) => /^\s*╭─{3,}/.test(line)
const isBoxBottom = (line: string) => /^\s*╰─{3,}/.test(line)
const bare = (line: string) => line.replace(/^\s*[│|]/, '').replace(/[│|]\s*$/, '')

const answer = (kind: ScreenKind, reason: string): Screen => ({ kind, reason })

// The capture as cells: each visible character with whether it is drawn dim, rows as the capture has them. The
// dim state runs on from row to row (tmux writes a colour code only where it changes, from the top of the capture),
// so the whole capture is read from its first row. Only SGR (CSI ... m) changes it: 0 and 22 end dim, 2 starts it,
// and the 2 inside an extended colour (38;2;r;g;b, 38;5;n) is a colour value, not a switch. `odd` marks a row that
// carries any other escape (a link, a cursor move). Undefined when a colour code cannot be read (a private
// parameter, a letter, a truncated sequence): then nothing is known about what is dim.
type Cell = { ch: string; dim: boolean }
type Cells = { rows: Cell[][]; odd: boolean[] }
const isParamByte = (c: string) => /[0-9;:<=>?]/.test(c)
const isFinalByte = (c: string) => c >= '@' && c <= '~'
function readCells(raw: string): Cells | undefined {
  const rows: Cell[][] = [[]]
  const odd: boolean[] = [false]
  let dim = false
  const chars = [...raw]
  for (let i = 0; i < chars.length; i++) {
    const c = chars[i] ?? ''
    const row = rows.length - 1
    if (c === '\n') {
      rows.push([])
      odd.push(false)
    } else if (c === '\u001b') {
      const next = chars[i + 1]
      if (next === '[') {
        let j = i + 2
        let params = ''
        while (j < chars.length && isParamByte(chars[j] ?? '')) params += chars[j++] ?? ''
        let inter = ''
        while (j < chars.length && /[ -/]/.test(chars[j] ?? '')) inter += chars[j++] ?? ''
        const final = chars[j]
        if (final === undefined || !isFinalByte(final)) return undefined
        if (final === 'm' && inter === '') {
          if (!/^[0-9;:]*$/.test(params)) return undefined
          const list = params === '' ? ['0'] : params.split(';')
          for (let k = 0; k < list.length; k++) {
            const head = (list[k] ?? '').split(':')[0] ?? ''
            const n = head === '' ? 0 : Number(head)
            if (n === 38 || n === 48 || n === 58) {
              // The colon form carries its values in the one parameter; the semicolon form in the next ones.
              if (!(list[k] ?? '').includes(':')) {
                const mode = list[k + 1]
                if (mode === '5') k += 2
                else if (mode === '2') k += 4
                else return undefined
              }
            } else if (n === 0 || n === 22) dim = false
            else if (n === 2) dim = true
          }
        } else odd[row] = true
        i = j
      } else if (next === ']') {
        let j = i + 2
        while (j < chars.length && chars[j] !== '\u0007' && !(chars[j] === '\u001b' && chars[j + 1] === '\\')) j++
        if (j >= chars.length) return undefined
        odd[row] = true
        i = chars[j] === '\u0007' ? j : j + 1
      } else if (next === undefined) {
        return undefined
      } else {
        // A two-character escape is swallowed exactly as ESCAPES does; any other character after a stray ESC (a newline
        // included) is left to be read as itself, so the rows stay as many as the stripped text has.
        odd[row] = true
        if (/[@-Z\\-_]/.test(next)) i += 1
      }
    } else if (!/[\u0000-\u0008\u000b-\u001f\u007f]/.test(c)) {
      rows[row]?.push({ ch: c, dim })
    }
  }
  return { rows, odd }
}
const isBlank = (ch: string) => ch === ' ' || ch === ' '
const PROMPT_MARKS = ['❯', '>', '›']

// The prompt row at `y`: spaces (`lead` of them), one mark, one space, then the text as cells. Undefined when the
// row is not one, or carries an escape that is not colour.
function promptRow(cells: Cells, y: number): { lead: number; text: Cell[] } | undefined {
  const row = cells.rows[y]
  if (!row || cells.odd[y]) return undefined
  let lead = 0
  while (row[lead]?.ch === ' ') lead++
  if (!PROMPT_MARKS.includes(row[lead]?.ch ?? '') || !isBlank(row[lead + 1]?.ch ?? 'x')) return undefined
  return { lead, text: row.slice(lead + 2) }
}

// A box that holds only a prompt suggestion: the first row's text starts at once, every character of it that is not
// a space is dim, and the cursor is on its first character. Anything else is not one.
// With no cursor (`cursor` undefined: a Ghostty screen file has colour codes but no cursor, 0.46.0) the colour alone
// decides: typing is never drawn dim, so a row whose every character is dim holds nothing the person typed. Where the
// cursor is, is then not checked, which the Ghostty confirm says.
function isSuggestion(raw: string, y: number, cursor: Cursor | undefined): boolean {
  if (cursor && cursor.y !== y) return false
  const cells = readCells(raw)
  const p = cells ? promptRow(cells, y) : undefined
  if (!p || p.text.length === 0 || isBlank(p.text[0]?.ch ?? ' ') || (cursor && cursor.x !== p.lead + 2)) return false
  return p.text.every(c => isBlank(c.ch) || c.dim)
}

// After the text was typed: whether the cursor's own row holds the prompt mark and exactly `want`, none of it dim,
// the cursor at its end, and the rows above and below it are the box's rules (so the box is that one row). Whatever
// Claude Code draws above the box (the slash command list) or below it (the footer) does not matter. Unknown,
// including a cursor that was not read, is false.
export function boxHoldsExactly(captured: string, cursor: Cursor | undefined, want: string = RELOAD_TEXT): boolean {
  if (!cursor) return false
  const normal = captured.replace(/\r\n?/g, '\n')
  const lines = normal.replace(ESCAPES, '').replace(CONTROL, '').split('\n').map(l => l.replace(/\s+$/, ''))
  const row = lines[cursor.y]
  if (row === undefined || !isRule(lines[cursor.y - 1] ?? '') || !isRule(lines[cursor.y + 1] ?? '')) return false
  const m = /^( *)[❯>›][  ](.*)$/.exec(row)
  if (!m || m[2] !== want || cursor.x !== (m[1] ?? '').length + 2 + want.length) return false
  const cells = readCells(normal)
  const p = cells ? promptRow(cells, cursor.y) : undefined
  return p !== undefined && p.text.filter(c => !isBlank(c.ch)).every(c => !c.dim)
}
// The same check for a screen read with no cursor (Ghostty, 0.46.0): the box is found as `classifyScreen` finds it (the
// last rule with at most BELOW_BOX rows under it, the nearest rule above), it must be exactly one row, that row the
// prompt mark and exactly `want`, and none of it dim. Anything else, or anything unreadable, is false.
export function boxHoldsExactlyNoCursor(captured: string, want: string = RELOAD_TEXT): boolean {
  const normal = captured.replace(/\r\n?/g, '\n')
  const lines = normal.replace(ESCAPES, '').replace(CONTROL, '').split('\n').map(l => l.replace(/\s+$/, ''))
  while (lines.length > 0 && lines[lines.length - 1] === '') lines.pop()
  let b = lines.length - 1
  while (b >= 0 && !isRule(lines[b] ?? '')) b--
  if (b < 1 || lines.slice(b + 1).filter(l => l.trim() !== '').length > BELOW_BOX) return false
  const y = b - 1
  if (!isRule(lines[y - 1] ?? '')) return false
  // The mark is followed by a space or, as Claude Code 2.1.339 draws it in Ghostty, a no-break space (seen live).
  const m = /^( *)[❯>›][  ](.*)$/.exec(lines[y] ?? '')
  if (!m || m[2] !== want) return false
  const cells = readCells(normal)
  const p = cells ? promptRow(cells, y) : undefined
  return p !== undefined && p.text.filter(c => !isBlank(c.ch)).every(c => !c.dim)
}

// What tmux gave back: the cursor line ("x y"), then the rows. A first line that is not a cursor is part of the
// rows and there is no cursor, so no suggestion is ever recognised from it.
export function parseTmuxRead(stdout: string): { text: string; cursor?: Cursor } {
  const m = /^(\d{1,4}) (\d{1,4})(?:\n|$)/.exec(stdout)
  return m ? { text: stdout.slice(m[0].length), cursor: { x: Number(m[1]), y: Number(m[2]) } } : { text: stdout }
}

// Whether a real question or permission box is open at the bottom of the screen (0.29.2): `dialog` when its selector
// row and its footer hint are both there, `partial` when only a hint is at the very bottom (a box that is not drawn in
// full: skipped as unknown), nothing when the screen has neither. `lines` keep their blank rows, `shown` do not.
function openBox(lines: string[], shown: string[]): 'dialog' | 'partial' | undefined {
  for (let i = shown.length - 1; i >= 0 && i >= shown.length - BOTTOM_ROWS; i--) {
    if (!HINT.test(shown[i] ?? '')) continue
    if (shown.slice(Math.max(0, i - SELECTOR_REACH), i).some(l => SELECTOR.test(l))) return 'dialog'
    if (i >= shown.length - TAIL) return 'partial'
  }
  if (shown.slice(-TAIL).some(l => PROMPT_LAST.test(l))) return 'dialog'
  // A row at the very foot that reads like a key hint in some other wording (a picker Claude Code adds later) is not
  // known as a box, but is no ordinary footer either: unknown, so skipped.
  if (shown.slice(-TAIL).some(l => LOOSE_HINT.test(l))) return 'partial'
  // The older shape: a question line on the very row above a selector row, with no input box's rule after it.
  for (let i = Math.max(1, lines.length - SELECTOR_REACH); i < lines.length; i++) {
    if (SELECTOR.test(lines[i] ?? '') && QUESTION.test(lines[i - 1] ?? '') && !lines.slice(i + 1).some(isRule)) return 'dialog'
  }
  return undefined
}

// What the screen shows, from its captured text. Order matters: a real question or permission box beats everything
// (it is what typing could answer), a working line beats the box (the box is drawn while it works), and a box is read
// only when both its rules are found with its prompt mark on the first row. Numbers and dialog words in the reply
// above are ordinary text and decide nothing (0.29.2).
// `colourOnly` (0.46.0): the screen came with colour codes but no cursor (a Ghostty screen file), so a suggestion is told
// by its colour alone. Without it, as before, no cursor means no suggestion.
export function classifyScreen(captured: string, cursor?: Cursor, opts: { colourOnly?: boolean } = {}): Screen {
  const normal = captured.replace(/\r\n?/g, '\n')
  const text = normal.replace(ESCAPES, '').replace(CONTROL, '')
  const lines = text.split('\n').map(l => l.replace(/\s+$/, ''))
  while (lines.length > 0 && lines[lines.length - 1] === '') lines.pop()
  const shown = lines.filter(l => l.trim() !== '')
  const bottom = shown.slice(-WINDOW)
  const open = openBox(lines, shown)
  if (open === 'dialog') return answer('dialog', REASON.dialog)
  if (open === 'partial') return answer('unknown', REASON.partialBox)
  // Even an empty box is three rows (its rules and the prompt), so less than that is no screen.
  if (shown.length < 3) return answer('unknown', REASON.unreadable)
  if (bottom.some(l => WORKING.test(l))) return answer('busy', REASON.busy)

  let b = lines.length - 1
  while (b >= 0 && !(isRule(lines[b] ?? '') || isBoxBottom(lines[b] ?? ''))) b--
  if (b < 0 || lines.slice(b + 1).filter(l => l.trim() !== '').length > BELOW_BOX) return answer('unknown', REASON.noBox)
  let t = b - 1
  while (t >= 0 && !(isRule(lines[t] ?? '') || isBoxTop(lines[t] ?? ''))) t--
  if (t < 0) return answer('unknown', REASON.noBox)
  // The side bars are read only in the rounded box, where they are its edges: in the rule-lined box a bar is the
  // person's own character, which is text.
  const inside = lines.slice(t + 1, b).map(l => (isBoxTop(lines[t] ?? '') ? bare(l) : l))
  // With vim editing on, a box in normal or visual mode takes letters as commands, not text.
  if (lines.slice(b + 1).some(l => VIM_COMMAND.test(l))) return answer('unknown', REASON.vim)
  if (inside.length === 0 || inside.length > MAX_BOX_ROWS) return answer('unknown', REASON.noBox)
  // The first row carries the prompt mark; without it this is not the input box (bash mode, another dialog, quoted text).
  const first = inside[0] ?? ''
  if (!PROMPT.test(first)) return answer('unknown', REASON.noBox)
  const typed = [first.replace(PROMPT, ''), ...inside.slice(1)].join('').replace(/[\s ]/g, '')
  if (typed === '') return answer('empty', REASON.empty)
  // A suggestion only in the rule-lined box (the rounded box is an older drawing, never seen with colour codes), on
  // one row of input, and only with a cursor that was read. Everything else with text in it is text.
  const oneRow = inside.slice(1).join('').replace(/\s/g, '') === ''
  if ((cursor || opts.colourOnly) && oneRow && !isBoxTop(lines[t] ?? '') && isSuggestion(normal, t + 1, cursor)) return answer('suggestion', REASON.suggestion)
  return answer('text', REASON.text)
}

// Whether the keys may go: an empty box, or one that holds only a suggestion (`suggestion` is set then, since
// Enter must not be pressed for it until the typed text is checked). A read that found nothing (undefined) is never
// a yes. `again` is the check made just before typing, so a session that changed since the confirm says so.
export function verdictOf(screen: Screen | undefined, again = false): { send: boolean; why: string; suggestion?: true } {
  const s = screen ?? answer('unknown', REASON.unreadable)
  if (s.kind === 'empty') return { send: true, why: s.reason }
  if (s.kind === 'suggestion') return { send: true, why: s.reason, suggestion: true }
  return { send: false, why: again ? `it changed since the check: ${s.reason}` : s.reason }
}

// How a session's screen is read, or why it is not: a refusal first (busy, waiting, a state not known, no pane,
// a background session), then the app. tmux can be read, and so can a terminal whose table row says `readable` (terminals.ts).
// A Ghostty tab (0.46.0) is `id`: register.tsx finds its terminal id from the tty (`findById`) and reads that terminal's
// screen file; until the id is found it is not read. A tab that cannot be read is never typed into.
export type Reader = { kind: 'tmux'; argv: string[]; modeArgv: string[] } | { kind: 'terminal'; argv: string[] } | { kind: 'id'; app: Terminal; tty: string } | { kind: 'none'; why: string }
export function readerFor(s: ReloadTarget, paneIds: Record<string, string>): Reader {
  const driven = s.where === 'tab' ? terminalOf(s.app ?? '') : undefined
  if (driven && !driven.readable && s.status === 'idle') return { kind: 'none', why: unreadableWhy(driven.id) }
  const plan = reloadPlan(s, paneIds)
  if (plan.kind === 'none') return { kind: 'none', why: plan.why }
  if (plan.kind === 'id') return { kind: 'id', app: plan.app, tty: plan.tty }
  if (plan.kind === 'tmux') {
    const id = s.tty && Object.hasOwn(paneIds, s.tty) ? (paneIds[s.tty] ?? '') : ''
    const argv = tmuxCaptureArgv(id)
    return argv.length ? { kind: 'tmux', argv, modeArgv: tmuxModeArgv(id) } : { kind: 'none', why: 'its tmux pane was not found' }
  }
  if (!terminalOf(plan.app)?.readable) return { kind: 'none', why: unreadableWhy(plan.app) }
  const argv = terminalReadArgv(`/dev/${s.tty}`, plan.app)
  return argv.length ? { kind: 'terminal', argv } : { kind: 'none', why: 'its terminal is not known' }
}

// The confirm step: nothing is typed until the person presses Type it.
export const reloadAllAsk = (n: number) => `Type ${RELOAD_TEXT} and Enter into ${n} session${n === 1 ? '' : 's'}? Each prompt box was read just now and is empty or holds only a suggestion. Nothing is typed until you press Type it`
// A session typed into whose box did not end up holding exactly the command: Enter was not pressed, nothing was cleared.
export const LEFT_WITH_TEXT = (say: string) => `${say}: left with text in its box, check it`
export const SUGGESTION_NOTE = 'will type (its box holds only a suggestion)'
export const RELOAD_ALL_NOBODY = 'No other session is behind, so there is nothing to reload'
export const RELOAD_ALL_NO_SELF = 'Reload all could not tell which session this is, so nothing was checked or typed'
export const RELOAD_ALL_NONE ='Nothing will be typed: every session that is behind was skipped'

// Review 2026-12-07 (security, docs, product): the confirm names each target and each skipped session by the end of
// its name and its 8-character id, since two names can read the same; cut at the front to the room it has.
export function reloadAllTarget(label: string, sessionId: string, room: number): string {
  const id = ` (${sessionId.slice(0, 8)})`
  const left = room - cellWidth(id)
  if (cellWidth(label) <= left) return `${label}${id}`
  const chars = Array.from(label)
  let tail = ''
  for (let i = chars.length - 1; i >= 0 && cellWidth(`…${chars[i]}${tail}`) <= left; i--) tail = `${chars[i]}${tail}`
  return `…${tail}${id}`
}

// The line a finished run ends with (code review, PR 704: a session typed into but not reloaded was counted as
// skipped): reloaded; typed into but not reloaded, as left with text (LEFT_WITH_TEXT) or failed (any other result,
// or none when a run stopped part way); and skipped (never typed into). Only the reloaded count is said when 0.
const LEFT_TAIL = LEFT_WITH_TEXT('').slice(1)
export function reloadAllTally(rows: { send: boolean; result?: { ok: boolean; text?: string } }[]): string {
  const sent = rows.filter(r => r.send)
  const done = sent.filter(r => r.result?.ok).length
  const left = sent.filter(r => r.result && !r.result.ok && (r.result.text ?? '').endsWith(LEFT_TAIL)).length
  const failed = sent.length - done - left
  const skipped = rows.length - sent.length
  return [`${done} reloaded`, ...(left ? [`${left} left with text`] : []), ...(failed ? [`${failed} failed`] : []), ...(skipped ? [`${skipped} skipped`] : [])].join(', ')
}
