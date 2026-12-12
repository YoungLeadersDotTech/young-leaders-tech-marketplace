import { expect, test } from 'claude-code/testing'

import { RELOAD_TEXT, terminalReadArgv, tmuxCaptureArgv, tmuxModeArgv, tmuxReloadArgvs } from '../hooks/open-session'
import { LEFT_WITH_TEXT, boxHoldsExactly, classifyScreen, parseTmuxRead, readerFor, reloadAllAsk, reloadAllTally, reloadAllTarget, verdictOf } from '../hooks/reload-all'
import { unreadableWhy } from '../hooks/terminals'

// Reload all (T-12-20): which session gets /reload-plugins is decided from what its screen shows. The
// classifier is pure: it takes the captured text and answers empty box, text, dialog, busy or unknown.
//
// The fixtures are written from how Claude Code draws its input box and its question boxes (the real boxes at the end
// of this file were captured read-only from a throwaway Claude Code 2.1.332 in its own tmux session and masked to x):
// - the older rounded box (a `│ > ... │` line between `╭──╮` and `╰──╯`) and the dialog screens are the ones
//   plugins/board-plugin/tests/qb-send.bats already uses for its own dialog check;
// - the newer box is a prompt line (`❯ ...`) between two full-width rules, with the footer under it;
// - the working line (`✻ Cooking... (12s ... esc to interrupt)`) is the spinner line Claude Code draws above the box.
const RULE = '─'.repeat(64)
const TOP = `╭${'─'.repeat(62)}╮`
const BOTTOM = `╰${'─'.repeat(62)}╯`
const pad = (s: string) => `│ ${s.padEnd(60)} │`
const reply = ['● Done. All 14 tests pass.', '']
const modern = (...inside: string[]) => [...reply, RULE, ...inside, RULE, '  ? for shortcuts'].join('\n')
const boxed = (...inside: string[]) => [...reply, TOP, ...inside.map(pad), BOTTOM, '  ? for shortcuts'].join('\n')

const EMPTY_MODERN = modern('❯ ')
const EMPTY_MODERN_NBSP = modern('❯ ')
const EMPTY_BOXED = boxed('>')
const TYPED = modern('❯ please also update the readme')
const TYPED_MULTILINE = modern('❯ first line of a long note', '  second line of it')
const TYPED_BOXED = boxed('> fix the failing test in sessions.ts')
// A grey suggestion looks like typed text in a capture without colour codes: it must be skipped too.
const SUGGESTION = modern('❯ run the tests')
const SUGGESTION_PLACEHOLDER = modern('❯ Try "how does open-session.ts work?"')
const SUGGESTION_BOXED = boxed('> Try "fix lint errors"')
const PERMISSION = ['Edit file ~/notes-repo/memory/memory.md', '', ' Do you want to proceed?', ' ❯ 1. Yes', '   2. Yes, allow all edits during this session', '   3. No, and tell Claude what to do differently (esc)'].join('\n')
const ASK_USER = ['Which memory entries should be added?', '', '❯ 1. Add all ten (Recommended)', '  2. Add only the first three', '  3. Add none', '', 'Enter to select · ↑/↓ to navigate · Esc to cancel'].join('\n')
// A numbered list in ordinary reply text, above an empty box. Until 0.29.2 two numbered rows within 14 rows of the
// bottom meant skip. the owner's decision of 26 Nov 2026 (Weekend Hub D-20261126-DASH-02): only a real question or permission
// box skips, so a numbered list in a reply must not.
const NUMBERED = ['Pick one:', '  1. Add all ten', '  2. Add only the first three', '  3. Add none', '', RULE, '❯ ', RULE, '  ? for shortcuts'].join('\n')
const YES_NO = ['Overwrite sessions.ts?', '(y/n)'].join('\n')
const BUSY = ['● Reading the files', '', '✻ Cooking… (12s · ↑ 1.2k tokens · esc to interrupt)', '', RULE, '❯ ', RULE, '  ? for shortcuts'].join('\n')

test('an empty prompt box is the only screen that is empty, in both drawings of the box', () => {
  for (const screen of [EMPTY_MODERN, EMPTY_MODERN_NBSP, EMPTY_BOXED]) expect(classifyScreen(screen)).toEqual({ kind: 'empty', reason: 'its prompt box is empty' })
  // Trailing blank rows, as a capture of a tall pane has them, and a carriage return line end change nothing.
  expect(classifyScreen(`${EMPTY_MODERN}\n\n\n\n`).kind).toBe('empty')
  expect(classifyScreen(EMPTY_MODERN.replace(/\n/g, '\r\n')).kind).toBe('empty')
})

test('any text in the prompt box is text, typed or a grey suggestion, so the session is skipped', () => {
  for (const screen of [TYPED, TYPED_MULTILINE, TYPED_BOXED, SUGGESTION, SUGGESTION_PLACEHOLDER, SUGGESTION_BOXED]) {
    expect(classifyScreen(screen)).toEqual({ kind: 'text', reason: 'its prompt box has text in it (typing or a suggestion), which sending would run with the reload' })
  }
  // A single character is text too.
  expect(classifyScreen(modern('❯ x')).kind).toBe('text')
  // So is a paste placeholder and a line that only looks like an option.
  expect(classifyScreen(modern('❯ [Pasted text #1 +12 lines]')).kind).toBe('text')
})

const DIALOG_REASON = 'a question or a permission dialog is open on its screen'
test('a permission dialog, an ask-user question and a yes or no prompt are dialogs', () => {
  for (const screen of [PERMISSION, ASK_USER, YES_NO]) {
    expect(classifyScreen(screen)).toEqual({ kind: 'dialog', reason: DIALOG_REASON })
  }
})

// Rewritten 0.29.2 (the owner, 26 Nov 2026): this used to assert that NUMBERED, a plain numbered list in a reply with an
// empty box under it, was a dialog. It is not: ordinary reply text never skips a session, only a real box does.
test('a numbered list in an ordinary reply is not a dialog, so an empty box under it is empty', () => {
  expect(classifyScreen(NUMBERED)).toEqual({ kind: 'empty', reason: 'its prompt box is empty' })
})

test('a dialog wins over an input box on the same screen', () => {
  expect(classifyScreen(`${EMPTY_MODERN}\n${PERMISSION}`).kind).toBe('dialog')
})

test('a working line is busy even when the session record said idle', () => {
  expect(classifyScreen(BUSY)).toEqual({ kind: 'busy', reason: 'its screen shows it working, so it is busy' })
})

test('an empty, blank or garbled capture is unknown, so it is skipped', () => {
  for (const screen of ['', '\n\n\n', '   \n  \n', '\u0000\u0001\u0002 ▒▒▒░░░ \u0007\u001b[2J', 'x']) {
    expect(classifyScreen(screen).kind).toBe('unknown')
  }
  expect(classifyScreen('').reason).toBe('its screen could not be read')
})

test('a screen with no input box is unknown: output only, half a box, no prompt mark, a shell prompt', () => {
  const unknown = (text: string) => expect(classifyScreen(text).kind).toBe('unknown')
  unknown(['$ ls', 'README.md  hooks  tests', '$ git status', 'On branch main', 'nothing to commit, working tree clean'].join('\n'))
  // The top of the box and nothing under it.
  unknown([...reply, TOP, '│ >'].join('\n'))
  // Two rules with output between them, no prompt mark.
  unknown([...reply, RULE, 'some quoted text between two rules', RULE, '  ? for shortcuts'].join('\n'))
  // Bash mode draws a different mark: not confirmed as the prompt, so skipped.
  unknown(modern('! '))
  // Rules far above the bottom of the screen with lots of output after them.
  unknown([RULE, '❯ ', RULE, ...Array.from({ length: 12 }, (_, i) => `later output line ${i}`)].join('\n'))
  expect(classifyScreen(modern('! ')).reason).toBe('its prompt box could not be confirmed empty')
})

test('a draft that is only a bar character is text, and the side bars are read only in the rounded box (code review)', () => {
  expect(classifyScreen(modern('❯ |')).kind).toBe('text')
  expect(classifyScreen(modern('❯ │')).kind).toBe('text')
  // Inside the rounded box the bars are its sides, so an empty one is still empty.
  expect(classifyScreen(EMPTY_BOXED).kind).toBe('empty')
})

test('a vim mode under the box that makes typing a command is unknown, so it is skipped (code review)', () => {
  for (const mode of ['-- NORMAL --', '-- VISUAL --', '-- VISUAL LINE --']) {
    const screen = [...reply, RULE, '❯ ', RULE, `  ${mode}`].join('\n')
    expect(classifyScreen(screen)).toEqual({ kind: 'unknown', reason: 'its prompt box is in a vim mode, where typing would be commands' })
  }
  // Insert mode types text as usual.
  expect(classifyScreen([...reply, RULE, '❯ ', RULE, '  -- INSERT --'].join('\n')).kind).toBe('empty')
})

test('a bordered numbered line and a multi-row footer do not make a box look empty (code review)', () => {
  // The box rules wrap a dialog's options: the first row is not the prompt mark, so it is a dialog or unknown, never empty.
  expect(classifyScreen([...reply, RULE, '│ ❯ 1. Yes', '│   2. No', RULE].join('\n')).kind).not.toBe('empty')
  // More rows under the box than a footer has: not the screen this knows.
  expect(classifyScreen([...reply, RULE, '❯ ', RULE, 'a', 'b', 'c', 'd', 'e'].join('\n')).kind).toBe('unknown')
  // A rule joined onto the prompt row (tmux -J) is not an empty box.
  expect(classifyScreen([...reply, RULE, `❯ ${RULE}`, RULE, '  ? for shortcuts'].join('\n')).kind).not.toBe('empty')
})

test('colour codes in a capture are ignored and never reach the reason', () => {
  const coloured = EMPTY_MODERN.replace('❯ ', '\u001b[2m❯\u001b[0m ')
  expect(classifyScreen(coloured).kind).toBe('empty')
  // No reason ever carries screen text.
  for (const screen of [TYPED, SUGGESTION, PERMISSION, BUSY, 'garble']) expect(classifyScreen(screen).reason).not.toMatch(/readme|run the tests|Edit file|Cooking|garble/)
})

test('only an empty box is sent to, and a screen that changed before the keys is skipped again', () => {
  expect(verdictOf(classifyScreen(EMPTY_MODERN))).toEqual({ send: true, why: 'its prompt box is empty' })
  expect(verdictOf(classifyScreen(TYPED)).send).toBe(false)
  expect(verdictOf(classifyScreen(''), true)).toEqual({ send: false, why: 'it changed since the check: its screen could not be read' })
  expect(verdictOf(classifyScreen(TYPED), true).why).toBe('it changed since the check: its prompt box has text in it (typing or a suggestion), which sending would run with the reload')
  expect(verdictOf(classifyScreen(EMPTY_MODERN), true).send).toBe(true)
  // Nothing at all read is never a yes.
  expect(verdictOf(undefined)).toEqual({ send: false, why: 'its screen could not be read' })
})

const base = { kind: 'interactive', where: 'tab', tmux: '', tty: 'ttys200', name: 'checkout-health · 822bc062', label: 'checkout-health', cwd: '/r', jobId: '', app: 'ghostty', status: 'idle' }

test('what is read for each session: tmux by its pane, Terminal by its device, Ghostty by its terminal found from its tty (0.46.0)', () => {
  const t = { ...base, where: 'tmux', tmux: 'sat-d2', tty: 'ttys023', app: '' }
  // A tmux pane is also asked whether it is in a mode (copy mode sends keys to the mode, not to the session).
  expect(readerFor(t, { ttys023: '%12' })).toEqual({ kind: 'tmux', argv: ['tmux', 'display-message', '-p', '-t', '%12', '#{cursor_x} #{cursor_y}', ';', 'capture-pane', '-e', '-p', '-t', '%12'], modeArgv: ['tmux', 'display-message', '-p', '-t', '%12', '#{pane_in_mode}'] })
  expect(tmuxModeArgv('%12')).toEqual(['tmux', 'display-message', '-p', '-t', '%12', '#{pane_in_mode}'])
  expect(tmuxModeArgv('%12; x')).toEqual([])
  expect(readerFor(t, {})).toEqual({ kind: 'none', why: 'its tmux pane was not found' })
  const term = readerFor({ ...base, app: 'terminal' }, {})
  expect(term.kind === 'terminal' && term.argv.slice(-2)).toEqual(['--', '/dev/ttys200'])
  expect(readerFor(base, {})).toEqual({ kind: 'id', app: 'ghostty', tty: 'ttys200' })
  // A terminal with no way to read it at all is still skipped with this line (none in the table today).
  expect(unreadableWhy('ghostty')).toBe('Ghostty does not let the Dashboard read the input box, so it was not checked')
})

test('a busy, waiting or unknown state is skipped before any screen is read, and a background session has none', () => {
  expect(readerFor({ ...base, app: 'terminal', status: 'busy' }, {})).toEqual({ kind: 'none', why: 'it is busy. Press again when it is idle' })
  expect(readerFor({ ...base, app: 'terminal', status: 'waiting' }, {}).kind).toBe('none')
  expect(readerFor({ ...base, app: 'terminal', status: '' }, {}).kind).toBe('none')
  expect(readerFor({ ...base, where: 'bg', tty: '' }, {}).kind).toBe('none')
  expect(readerFor({ ...base, app: 'iTerm' }, {}).kind).toBe('none')
  // A Ghostty tab that is busy says busy, not that Ghostty cannot be read.
  expect(readerFor({ ...base, status: 'busy' }, {})).toEqual({ kind: 'none', why: 'it is busy. Press again when it is idle' })
})

for (const surface of ['terminal', 'desktop'] as const) {
  test(`the runs are reads only: capture-pane and an AppleScript that returns contents, never a key, never an erase (${surface})`, () => {
    // One tmux call reads the cursor and then the rows with their colour codes (-e), so both are of the same moment.
    // No -J: it joins wrapped rows, which would move every row after one, and the cursor row is found by its index.
    expect(tmuxCaptureArgv('%12')).toEqual(['tmux', 'display-message', '-p', '-t', '%12', '#{cursor_x} #{cursor_y}', ';', 'capture-pane', '-e', '-p', '-t', '%12'])
    expect(tmuxCaptureArgv('%12')).not.toContain('-J')
    expect(tmuxCaptureArgv('%1 -x')).toEqual([])
    expect(tmuxCaptureArgv('sat-d2')).toEqual([])
    const osa = terminalReadArgv('/dev/ttys200')
    expect(osa.slice(-2)).toEqual(['--', '/dev/ttys200'])
    const script = osa.filter((_, i) => osa[i - 1] === '-e').join('\n')
    expect(script).toContain('contents of')
    for (const word of ['do script', 'keystroke', 'send key', 'input text', 'set selected', 'activate', 'C-u', 'Escape']) expect(script).not.toContain(word)
    // Nothing built for a read can carry a key or an erase.
    for (const argv of [tmuxCaptureArgv('%12'), osa]) expect(argv.join(' ')).not.toMatch(/send-keys|C-u|C-c|BSpace|Escape|C-k/)
    expect(terminalReadArgv('ttys200')).toEqual([])
    expect(terminalReadArgv('/dev/ttys200; rm')).toEqual([])
  })
}

test('the confirm names how many get the text and that nothing is typed until it is pressed', () => {
  expect(reloadAllAsk(2)).toBe('Type /reload-plugins and Enter into 2 sessions? Each prompt box was read just now and is empty or holds only a suggestion. Nothing is typed until you press Type it')
  expect(reloadAllAsk(1)).toContain('into 1 session?')
})

// Prompt suggestions (0.29.1). Claude Code draws a suggestion, or its own placeholder, after the prompt mark in dim
// (SGR 2) and leaves the terminal cursor on its first character; real typing is not dim and the cursor ends it.
// The fixtures keep the escape codes of a real `tmux capture-pane -e` (probed read-only on Claude Code 2.1.325) with
// the visible text masked to x: no screen text of any session is in this file.
const ESC = '\u001b'
const sgr = (codes: string) => `${ESC}[${codes}m`
const GREY_RULE = `${sgr('38;5;244')}${RULE}`
// Two rows of reply, then the rule-lined box: its first row is row 3 of the capture, which is where the cursor sits.
const BOX_ROW = 3
const withBox = (...inside: string[]) => [...reply, GREY_RULE, ...inside, `${sgr('0')}${GREY_RULE}`, '  ? for shortcuts'].join('\n')
const AT_START = { x: 2, y: BOX_ROW }

const SUGGESTION_A = `${sgr('39')}❯ ${sgr('2')}xxxx xx xxxxxxx${sgr('0')}`
const SUGGESTION_B = `${sgr('38;2;153;153;153')}❯ ${sgr('2')}${sgr('39')}xxxx xx xxxxxxx${sgr('0')}`
const SUGGESTION_NBSP = `${sgr('39')}❯ ${sgr('2')}xxxx xx xxxxxxx${sgr('0')}`
const EMPTY_COLOURED = `${sgr('39')}❯ `
const REASON_SUGGESTION = 'its prompt box holds only a suggestion'

test('a box that holds only a dim suggestion, with the cursor on its first character, is a suggestion', () => {
  for (const row of [SUGGESTION_A, SUGGESTION_B, SUGGESTION_NBSP]) {
    expect(classifyScreen(withBox(row), AT_START)).toEqual({ kind: 'suggestion', reason: REASON_SUGGESTION })
  }
  // Claude Code's own placeholder is drawn the same way (seen on 2.1.325).
  expect(classifyScreen(withBox(`${sgr('39')}❯ ${sgr('2')}xxx "xxx xxxx xxxxxxx xxxx?"`), AT_START).kind).toBe('suggestion')
  // The reason is fixed words and never carries a line of the screen.
  expect(classifyScreen(withBox(SUGGESTION_A), AT_START).reason).not.toMatch(/xxxx/)
})

test('an empty box with colour codes is still empty, with or without a cursor', () => {
  expect(classifyScreen(withBox(EMPTY_COLOURED), AT_START)).toEqual({ kind: 'empty', reason: 'its prompt box is empty' })
  expect(classifyScreen(withBox(EMPTY_COLOURED)).kind).toBe('empty')
})

test('real typing is text: normal colour, with the cursor at its end or moved back to the start (Home)', () => {
  const typed = `${sgr('39')}❯ xxxx xxxxxx`
  expect(classifyScreen(withBox(typed), { x: 2 + 11, y: BOX_ROW }).kind).toBe('text')
  // Home puts the cursor on the first character, like a suggestion, but the text is not dim.
  expect(classifyScreen(withBox(typed), AT_START)).toEqual({ kind: 'text', reason: 'its prompt box has text in it (typing or a suggestion), which sending would run with the reload' })
})

test('anything short of a whole dim suggestion with the cursor at its start is text, so it is skipped', () => {
  const at = (row: string, cursor: { x: number; y: number } | undefined = AT_START, ...more: string[]) => classifyScreen(withBox(row, ...more), cursor).kind
  // Dim text, but the cursor is not at its start (the person moved into it), or is on another row.
  expect(at(SUGGESTION_A, { x: 6, y: BOX_ROW })).toBe('text')
  expect(at(SUGGESTION_A, { x: 2, y: BOX_ROW + 1 })).toBe('text')
  expect(at(SUGGESTION_A, { x: 0, y: 0 })).toBe('text')
  // A suggestion followed by anything that is not dim.
  expect(at(`${SUGGESTION_A}  xx`)).toBe('text')
  expect(at(`${sgr('39')}❯ ${sgr('2')}xxxx xx${sgr('0')} xxxx`)).toBe('text')
  // Partly dim and partly normal, either way round, and dimmed off in the middle.
  expect(at(`${sgr('39')}❯ ${sgr('2')}xxxx ${sgr('0')}xxxx`)).toBe('text')
  expect(at(`${sgr('39')}❯ ${sgr('2')}xxxx${sgr('22')}xxxx${sgr('0')}`)).toBe('text')
  expect(at(`${sgr('39')}❯ xxxx${sgr('2')} xxxx${sgr('0')}`)).toBe('text')
  // More than one row of input, even when the second is dim too.
  expect(at(SUGGESTION_A, AT_START, `${sgr('2')}  xxxx xxxx${sgr('0')}`)).toBe('text')
  // Text that does not start straight after the prompt mark and one space.
  expect(at(`${sgr('39')}❯  ${sgr('2')}xxxx${sgr('0')}`)).toBe('text')
  // The rounded box is never read as a suggestion.
  expect(classifyScreen([...reply, TOP, pad(`${sgr('2')}> xxxx${sgr('0')}`), BOTTOM].join('\n'), AT_START).kind).not.toBe('suggestion')
})

test('missing, garbled or unknown colour codes and a missing cursor mean text, never a suggestion (unknown means skip)', () => {
  const kind = (inside: string, cursor: { x: number; y: number } | undefined = AT_START) => classifyScreen(withBox(inside), cursor).kind
  // No cursor read, or no colour codes at all (as a Terminal capture is, or a tmux read without -e).
  expect(classifyScreen(withBox(SUGGESTION_A), undefined).kind).toBe('text')
  expect(kind('❯ xxxx xx xxxxxxx')).toBe('text')
  // A private-parameter sequence, a truncated one, a non-numeric one and a stray non-colour sequence.
  expect(kind(`${sgr('39')}❯ ${ESC}[?2mxxxx${sgr('0')}`)).toBe('text')
  expect(kind(`${sgr('39')}❯ ${sgr('2')}xxxx${ESC}[2`)).toBe('text')
  expect(kind(`${sgr('39')}❯ ${sgr('2;a')}xxxx${sgr('0')}`)).toBe('text')
  expect(kind(`${sgr('39')}❯ ${sgr('2')}xxxx${ESC}[2J${sgr('0')}`)).toBe('text')
  // A garbled sequence anywhere above the box could hide a dim switch, so it spoils the whole read.
  expect(classifyScreen(withBox(SUGGESTION_A).replace('● Done.', `${ESC}[?2m● Done.`), AT_START).kind).toBe('text')
  // The 2 inside an extended colour (38;2;r;g;b) is not a dim switch.
  expect(kind(`${sgr('38;2;153;153;153')}❯ ${sgr('38;2;1;2;3')}xxxx xx${sgr('0')}`)).toBe('text')
  expect(kind(`${sgr('2')}${sgr('22')}❯ xxxx`)).toBe('text')
})

test('a stray escape before a newline does not move the rows, so the cursor row is still the box row (code review)', () => {
  const screen = withBox(SUGGESTION_A).replace('● Done. All 14 tests pass.', `● Done.${ESC}`)
  expect(classifyScreen(screen, AT_START).kind).toBe('suggestion')
  expect(boxHoldsExactly(withBox(TYPED_CMD).replace('● Done. All 14 tests pass.', `● Done.${ESC}`), END)).toBe(true)
})

test('dim set on an earlier row and never switched off is carried on, as the terminal draws it', () => {
  const screen = withBox(`${sgr('39')}❯ xxxx xx`).replace('● Done.', `${sgr('2')}● Done.`)
  expect(classifyScreen(screen, AT_START).kind).toBe('suggestion')
  expect(classifyScreen(screen.replace('● Done.', `${sgr('0')}● Done.`), AT_START).kind).toBe('text')
})

test('the tmux read is the cursor line and then the rows, and a head that is not a cursor is no cursor', () => {
  expect(parseTmuxRead('2 3\nrow one\nrow two')).toEqual({ text: 'row one\nrow two', cursor: { x: 2, y: 3 } })
  expect(parseTmuxRead('17 36\n')).toEqual({ text: '', cursor: { x: 17, y: 36 } })
  expect(parseTmuxRead('row one\nrow two')).toEqual({ text: 'row one\nrow two' })
  expect(parseTmuxRead('2 x\nrow')).toEqual({ text: '2 x\nrow' })
  expect(parseTmuxRead('')).toEqual({ text: '' })
})

test('a suggestion is sent to, and one that lost its cursor is not', () => {
  expect(verdictOf(classifyScreen(withBox(SUGGESTION_A), AT_START))).toEqual({ send: true, why: REASON_SUGGESTION, suggestion: true })
  expect(verdictOf(classifyScreen(withBox(SUGGESTION_A), AT_START), true).suggestion).toBe(true)
  expect(verdictOf(classifyScreen(withBox(SUGGESTION_A), undefined)).send).toBe(false)
  // Empty stays a plain yes, with no suggestion mark.
  expect(verdictOf(classifyScreen(withBox(EMPTY_COLOURED), AT_START)).suggestion).toBeUndefined()
})

// After /reload-plugins was typed over a suggestion, Enter goes only when the box holds exactly that and nothing else.
const TYPED_CMD = `${sgr('39')}❯ ${sgr('38;5;153')}${RELOAD_TEXT}${sgr('39')}`
const END = { x: 2 + RELOAD_TEXT.length, y: BOX_ROW }

test('Enter is pressed only when the box holds exactly /reload-plugins, with the cursor at its end', () => {
  expect(boxHoldsExactly(withBox(TYPED_CMD), END)).toBe(true)
  // The dropdown Claude Code draws ABOVE the box for a slash command (seen live) is not the box.
  const withDropdown = [`${sgr('38;5;153')}❯ ${RELOAD_TEXT}`, '  /plugin:reload-plugins', ...withBox(TYPED_CMD).split('\n')].join('\n')
  expect(boxHoldsExactly(withDropdown, { x: END.x, y: BOX_ROW + 2 })).toBe(true)
  // The suggestion has not been replaced yet.
  expect(boxHoldsExactly(withBox(SUGGESTION_A), END)).toBe(false)
  expect(boxHoldsExactly(withBox(SUGGESTION_A), AT_START)).toBe(false)
  // A dim remainder after it, or any other text before or after it.
  expect(boxHoldsExactly(withBox(`${TYPED_CMD}${sgr('2')} xxxx${sgr('0')}`), END)).toBe(false)
  expect(boxHoldsExactly(withBox(`${TYPED_CMD} xx`), END)).toBe(false)
  expect(boxHoldsExactly(withBox(`${sgr('39')}❯ xx ${RELOAD_TEXT}`), { x: 5 + RELOAD_TEXT.length, y: BOX_ROW })).toBe(false)
  expect(boxHoldsExactly(withBox(`${sgr('39')}❯ ${RELOAD_TEXT}x`), END)).toBe(false)
  // The right text, but dim (a suggestion that happens to say it).
  expect(boxHoldsExactly(withBox(`${sgr('39')}❯ ${sgr('2')}${RELOAD_TEXT}${sgr('0')}`), END)).toBe(false)
  // The cursor is not at the end, is on another row, or was not read.
  expect(boxHoldsExactly(withBox(TYPED_CMD), { x: 5, y: BOX_ROW })).toBe(false)
  expect(boxHoldsExactly(withBox(TYPED_CMD), { x: END.x, y: BOX_ROW + 1 })).toBe(false)
  expect(boxHoldsExactly(withBox(TYPED_CMD), undefined)).toBe(false)
  // More than one row in the box: the row under it is not the rule.
  expect(boxHoldsExactly([...reply, GREY_RULE, TYPED_CMD, '  second row', GREY_RULE].join('\n'), END)).toBe(false)
  // Garbled colour codes, no box at all, an empty screen.
  expect(boxHoldsExactly(withBox(`${sgr('39')}❯ ${ESC}[?2m${RELOAD_TEXT}`), END)).toBe(false)
  expect(boxHoldsExactly('', END)).toBe(false)
  expect(boxHoldsExactly(`$ ${RELOAD_TEXT}`, { x: 2 + RELOAD_TEXT.length, y: 0 })).toBe(false)
  // The rounded box is never confirmed.
  expect(boxHoldsExactly([...reply, TOP, pad(`> ${RELOAD_TEXT}`), BOTTOM].join('\n'), { x: 2 + RELOAD_TEXT.length, y: 3 })).toBe(false)
})

test('the words for a box left with text in it', () => {
  expect(LEFT_WITH_TEXT('tmux session sat-d2')).toBe('tmux session sat-d2: left with text in its box, check it')
})

test('typing is the text and then Enter as two separate sends, and no argv built here carries an erase or accept key', () => {
  const argvs = tmuxReloadArgvs('%12')
  expect(argvs).toEqual([['tmux', 'send-keys', '-t', '%12', '-l', RELOAD_TEXT], ['tmux', 'send-keys', '-t', '%12', 'Enter']])
  for (const argv of [...argvs, tmuxCaptureArgv('%12'), tmuxModeArgv('%12')]) expect(argv.join(' ')).not.toMatch(/C-u|C-c|C-k|BSpace|Escape|Tab|Right|C-e/)
})

// Review 2026-12-07 (security, docs, product): the confirm names each target by the end of its name and its id,
// since two names can read the same, and the end says how many were reloaded and how many skipped.
test('each Reload all target is named by the end of its name and its id, cut to the room it has', () => {
  expect(reloadAllTarget('sat-d2', 'c4fb1d88-0006-4000', 40)).toBe('sat-d2 (c4fb1d88)')
  const t = reloadAllTarget('team-agent-review-and-merge-1', '86aed69a-0010', 24)
  expect(t).toBe('…-and-merge-1 (86aed69a)')
})

// Code review (PR 704): a session that was typed into but not reloaded (left with text, or the send failed) was
// counted as skipped. The line now keeps the three apart and says only the ones that happened, beyond reloaded.
test('the result line counts reloaded, not reloaded (left with text or failed) and skipped apart', () => {
  const rows = [
    { send: true, result: { ok: true, text: '' } },
    { send: true, result: { ok: false, text: LEFT_WITH_TEXT('sat-d2') } },
    { send: false, result: { ok: false, text: 'Not typed into a: it is busy' } },
    { send: false },
  ]
  expect(reloadAllTally(rows)).toBe('1 reloaded, 1 left with text, 2 skipped')
  expect(reloadAllTally([...rows, { send: true, result: { ok: false, text: 'x: could not be typed into' } }])).toBe('1 reloaded, 1 left with text, 1 failed, 2 skipped')
  // A send with no result yet (the run stopped part way) is not reloaded either.
  expect(reloadAllTally([{ send: true }, { send: true, result: { ok: true } }])).toBe('1 reloaded, 1 failed')
  expect(reloadAllTally([{ send: true, result: { ok: true } }])).toBe('1 reloaded')
  expect(reloadAllTally([{ send: false }])).toBe('0 reloaded, 1 skipped')
})
