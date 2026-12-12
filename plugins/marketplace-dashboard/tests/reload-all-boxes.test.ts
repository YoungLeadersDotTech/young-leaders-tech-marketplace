import { expect, test } from 'claude-code/testing'

import { classifyScreen, verdictOf } from '../hooks/reload-all'

// Reload all and the one-session Reload press, real boxes only (0.29.2). the owner's decision of 26 Nov 2026 (Weekend Hub
// D-20261126-DASH-02): "only when there is an askUserQuestion box open". A numbered list in an ordinary reply no longer
// skips a session; a real question or permission box does, and a box that is only partly there is unknown (skipped).
//
// The real boxes below were captured read-only (`tmux capture-pane -p`, and -e for the colour codes) from a throwaway
// Claude Code 2.1.332 started in a tmux session of its own and killed afterwards, then masked: letters and digits are x,
// except the words Claude Code itself draws (the option labels Type something and Chat about this, the footer hints,
// Do you want to proceed?, Yes and No). No screen text of any real session is in this file. Two facts the captures show:
// - a question or permission box REPLACES the input box: there is no empty `❯ ` row between two rules while one is open;
// - it carries two independent marks: a selector row (`❯ 1. label`: a pointer, a number and a full stop) and a footer
//   hint row (Enter to select, Esc to cancel, Tab to amend) that is the last row drawn.
const RULE = '─'.repeat(64)
const DASHED = '╌'.repeat(60)
const ESC = '\u001b'
const sgr = (codes: string) => `${ESC}[${codes}m`
const GREY_RULE = `${sgr('38;5;244')}${RULE}`
const reply = ['● Done. All 14 tests pass.', '']
const FOOTER = ['  ? for shortcuts']
const EMPTY = [...reply, RULE, '❯ ', RULE, ...FOOTER].join('\n')
const DIALOG_REASON = 'a question or a permission dialog is open on its screen'
const PARTIAL_REASON = 'a question or dialog box may be open, but it could not be read in full'
const NO_BOX_REASON = 'its prompt box could not be confirmed empty'
const REASON_SUGGESTION = 'its prompt box holds only a suggestion'
const KIND_DIALOG = { kind: 'dialog', reason: DIALOG_REASON }

const REAL_ASK = [
  ...reply, RULE,
  ' ☐ x or x', '',
  'xxxxx do you xxxx: x or x?', '',
  '❯ 1. x', '     xxxxxx xxxxxx x.',
  '  2. x', '     xxxxxx xxxxxx x.',
  '  3. Type something.',
  RULE,
  '  4. Chat about this', '',
  'Enter to select · ↑/↓ to navigate · Esc to cancel',
].join('\n')
// Two questions and a multi-select: the checkbox form of the selector and the longer footer hint.
const REAL_ASK_MULTI = [
  ...reply, RULE,
  '←  ☐ x or x  ☐ x, x, x  ✔ Submit  →', '',
  'xxxxx xx xxxxx do you xxxx: x, x or x?', '',
  '❯ 1. [ ] x', '         xxxxxx xxxxxx x.',
  '  2. [ ] x', '         xxxxxx xxxxxx x.',
  '  3. [ ] x', '         xxxxxx xxxxxx x.',
  '  4. [ ] Type something', '     Submit',
  RULE,
  '  5. Chat about this', '',
  'Enter to select · Tab/Arrow keys to navigate · Esc to cancel',
].join('\n')
const REAL_PERMISSION = [
  ...reply, RULE,
  ' Bash command',
  ' xxx: xxxx xxxx xxxxxxx xxxxx xxxxxxx for you',
  DASHED,
  ' xxxxx /xxxxxxx/xxx/xxxxxx-xxx/xxxxx-xxx',
  DASHED,
  ' Do you want to proceed?',
  ' ❯ 1. Yes',
  '   2. Yes, and xxxxxx allow xxxxxx to',
  '      /xxxxxxx/xxx/xxxxxx-xxx xxxx this xxxxxxx',
  '   3. Yes, and xxxxxx to xxxx xxxx · xxxx xxxx xxxxxxx xxxxx',
  '      xxxxxxx for you',
  '   4. No', '',
  ' Esc to cancel · Tab to amend',
].join('\n')
// With the Dashboard pane open beside the session, every row carries a column of the pane after a bar.
const beside = (screen: string) => screen.split('\n').map(l => `${l.padEnd(70)}│ xxxx xxxx xxxxx`).join('\n')
// A numbered list in an ordinary reply, drawn as Claude Code does: the first item after the reply mark, the rest indented.
const LIST = ['⏺ 1. xxx', '  2. xxxx', '  3. xxxxx', '', '✻ Baked for 2s', '']
const withList = (...inside: string[]) => [...LIST, GREY_RULE, ...inside, `${sgr('0')}${GREY_RULE}`, '  ? for shortcuts', '  ⏸ manual mode on · ← 2 agents'].join('\n')
const LIST_BOX_ROW = LIST.length + 1

test('a numbered list in a reply above an empty box is empty, and the keys may go (i)', () => {
  const screen = withList(`${sgr('39')}❯ `)
  expect(classifyScreen(screen, { x: 2, y: LIST_BOX_ROW })).toEqual({ kind: 'empty', reason: 'its prompt box is empty' })
  expect(verdictOf(classifyScreen(screen, { x: 2, y: LIST_BOX_ROW })).send).toBe(true)
  // The same list with no colour codes and no cursor, a longer list, and a quoted list.
  expect(classifyScreen([...LIST, RULE, '❯ ', RULE, ...FOOTER].join('\n')).kind).toBe('empty')
  expect(classifyScreen([...reply, '  1. a', '  2. b', '  3. c', '  4. d', '  5. e', RULE, '❯ ', RULE, ...FOOTER].join('\n')).kind).toBe('empty')
  expect(classifyScreen([...reply, '> 1. a quoted item', '> 2. another', RULE, '❯ ', RULE, ...FOOTER].join('\n')).kind).toBe('empty')
  // The rule-less shape the 0.29.0 fixture used: options with no footer phrase at all, an empty box under them.
  expect(classifyScreen(['Pick one:', '  1. Add all ten', '  2. Add only the first three', '  3. Add none', '', RULE, '❯ ', RULE, ...FOOTER].join('\n')).kind).toBe('empty')
})

test('a numbered list in a reply above a suggestion-only box is a suggestion (ii)', () => {
  const screen = withList(`${sgr('39')}❯ ${sgr('2')}xxxx xx xxxxxxx${sgr('0')}`)
  expect(classifyScreen(screen, { x: 2, y: LIST_BOX_ROW })).toEqual({ kind: 'suggestion', reason: REASON_SUGGESTION })
})

test('a numbered list in a reply with real typing in the box is still text (v)', () => {
  expect(classifyScreen(withList(`${sgr('39')}❯ xxxx xx`), { x: 8, y: LIST_BOX_ROW }).kind).toBe('text')
  // Typing that itself starts with a number, as a selector row would, is still typing in a box.
  expect(classifyScreen(withList(`${sgr('39')}❯ 1. xxxx xx`), { x: 11, y: LIST_BOX_ROW }).kind).toBe('text')
  expect(classifyScreen([...reply, RULE, '❯ 1. fix this', RULE, ...FOOTER].join('\n')).kind).toBe('text')
})

test('words of a dialog in ordinary text, away from the bottom, are not a dialog', () => {
  // An earlier prompt of the person's that starts with a number, a reply that asks, and a hint quoted in a bullet.
  const quoted = ['  - Press Esc to cancel · Tab to amend to xxxx', '  Enter to select xxx', '']
  const filler = Array.from({ length: 12 }, (_, i) => `  reply line ${i}`)
  const history = ['❯ 1. xxx the first one', '', '⏺ Do you want to proceed?', '', ...quoted, ...filler, '']
  expect(classifyScreen([...history, RULE, '❯ ', RULE, ...FOOTER].join('\n')).kind).toBe('empty')
  // A hint quoted in the reply, right above the box, with no selector row above it: nothing says a box is open.
  expect(classifyScreen([...reply, '  Enter to select xxx', '', RULE, '❯ ', RULE, ...FOOTER].join('\n')).kind).toBe('empty')
  expect(classifyScreen([...reply, '  Esc to cancel · Tab to amend', '', RULE, '❯ ', RULE, ...FOOTER, '  ⏸ manual mode on · ← 2 agents'].join('\n')).kind).toBe('empty')
  // Even when the person's own prompt sits under the question: a blank row is between them in a real capture.
  expect(classifyScreen(['⏺ Do you want to proceed?', '', '❯ 1. Yes', '', RULE, '❯ ', RULE, ...FOOTER].join('\n')).kind).toBe('empty')
})

test('a real AskUserQuestion box, a multi-select one and a permission dialog are dialogs (iii, iv)', () => {
  for (const screen of [REAL_ASK, REAL_ASK_MULTI, REAL_PERMISSION, beside(REAL_ASK), beside(REAL_ASK_MULTI), beside(REAL_PERMISSION)]) {
    expect(classifyScreen(screen)).toEqual(KIND_DIALOG)
    expect(classifyScreen(screen, { x: 0, y: 5 })).toEqual(KIND_DIALOG)
    expect(verdictOf(classifyScreen(screen)).send).toBe(false)
  }
  // With colour codes, as `capture-pane -e` has them, and with a status line under the footer hint.
  const coloured = REAL_ASK.replace('❯ 1.', `${sgr('38;5;153')}❯${sgr('39')} ${sgr('38;5;246')}1.${sgr('39')}`).replace('Enter to select', `${sgr('38;5;246')}Enter to select`)
  expect(classifyScreen(coloured).kind).toBe('dialog')
  expect(classifyScreen(`${REAL_PERMISSION}\n  xxxxx │ xxx │ x.x`).kind).toBe('dialog')
})

test('a question whose top scrolled off the screen is still a dialog while its selector and hint show', () => {
  expect(classifyScreen(REAL_ASK.split('\n').slice(6).join('\n')).kind).toBe('dialog')
  expect(classifyScreen(REAL_PERMISSION.split('\n').slice(7).join('\n')).kind).toBe('dialog')
})

test('a dialog with no footer hint is a dialog when its question line sits right above its selector', () => {
  const OLD_PERMISSION = ['Edit file ~/notes-repo/memory/memory.md', '', ' Do you want to proceed?', ' ❯ 1. Yes', '   2. Yes, allow all edits during this session', '   3. No, and tell Claude what to do differently (esc)'].join('\n')
  expect(classifyScreen(OLD_PERMISSION)).toEqual(KIND_DIALOG)
  // A real permission dialog cut off before its hint row: still the question line and its selector.
  expect(classifyScreen(REAL_PERMISSION.split('\n').slice(0, -2).join('\n'))).toEqual(KIND_DIALOG)
  // A yes or no prompt as the last row drawn.
  expect(classifyScreen(['Overwrite sessions.ts?', '(y/n)'].join('\n'))).toEqual(KIND_DIALOG)
})

test('a box that looks like a selector with no footer hint, and a hint with no selector, are unknown so they are skipped (vi)', () => {
  // The question box cut off before its footer: a selector with no hint, no question line and no input box.
  const noHint = REAL_ASK.split('\n').slice(0, -2).join('\n')
  expect(classifyScreen(noHint)).toEqual({ kind: 'unknown', reason: NO_BOX_REASON })
  // The footer alone: the selector rows scrolled away or never drawn.
  const hintOnly = [...reply, '  xxxxxxx xxxx', '', 'Enter to select · ↑/↓ to navigate · Esc to cancel'].join('\n')
  expect(classifyScreen(hintOnly)).toEqual({ kind: 'unknown', reason: PARTIAL_REASON })
  // A hint spelled with a hyphen (ctrl-g) and a selector above it is a box, and with none it is a half drawn one.
  expect(classifyScreen([...reply, ' ❯ 1. Yes, and xxxxxx', '   2. No', '', ' ctrl-g to edit in xxxxxx · ~/xxxxxx/xxxxx.xx'].join('\n')).kind).toBe('dialog')
  expect(classifyScreen([...reply, '   2. No', '', ' ctrl-g to edit in xxxxxx'].join('\n')).kind).toBe('unknown')
  // A hint with a list that has no pointer is not a selector either (a picker of lines, a half drawn box).
  expect(classifyScreen([...reply, '  1. x', '  2. x', '', ' Esc to cancel · Tab to amend'].join('\n'))).toEqual({ kind: 'unknown', reason: PARTIAL_REASON })
  for (const screen of [noHint, hintOnly]) expect(verdictOf(classifyScreen(screen)).send).toBe(false)
})

test('the pointer on any row, a hint in other words, and a tall status line under the hint (review findings)', () => {
  // The pointer moved to a lower option, to the row under the mid-box rule, and the box with a three row status line.
  const pointerOn = (n: number) => REAL_ASK.replace('❯ 1. x', '  1. x').replace(new RegExp(`^  ${n}\\. `, 'm'), `❯ ${n}. `)
  for (const n of [2, 3, 4]) expect(classifyScreen(pointerOn(n)).kind).toBe('dialog')
  expect(classifyScreen(`${REAL_ASK}\n  xxxxx │ xxx │ x.x\n  ⏸ xxxxxx xxxx xx\n  x xxxxx`).kind).not.toBe('empty')
  expect(verdictOf(classifyScreen(`${REAL_ASK}\n  xxxxx │ xxx │ x.x\n  ⏸ xxxxxx xxxx xx\n  x xxxxx`)).send).toBe(false)
  // The pointer on the un-numbered Submit row of a multi-select box: no selector row, so a hint alone, unknown.
  const onSubmit = REAL_ASK_MULTI.replace('❯ 1. [ ] x', '  1. [ ] x').replace('     Submit', '  ❯  Submit')
  expect(classifyScreen(onSubmit)).toEqual({ kind: 'unknown', reason: PARTIAL_REASON })
  // A footer hint in wording this does not know (a picker added later) at the very foot is unknown, never empty.
  for (const foot of ['Enter to xxxxxx · Esc to go xxxx', 'Esc to xxxx', 'Tab to xxxxxxxx', 'ctrl-x to xxxx', '↑/↓ to navigate']) {
    expect(classifyScreen([...reply, RULE, '❯ ', RULE, foot].join('\n'))).toEqual({ kind: 'unknown', reason: PARTIAL_REASON })
  }
  // The ordinary footers are not hints: a working screen is still busy, an idle one still empty.
  expect(classifyScreen([...reply, '✻ Cooking… (12s · ↑ 1.2k tokens · esc to interrupt)', '', RULE, '❯ ', RULE, '  esc to interrupt'].join('\n')).kind).toBe('busy')
  expect(classifyScreen([...reply, RULE, '❯ ', RULE, '  ⏸ manual mode on · ← 2 agents'].join('\n')).kind).toBe('empty')
})

test('whatever part of a real box is captured, cut from the bottom or from the top, nothing is ever sent (the dangerous direction)', () => {
  for (const full of [REAL_ASK, REAL_ASK_MULTI, REAL_PERMISSION, beside(REAL_ASK), beside(REAL_ASK_MULTI), beside(REAL_PERMISSION)]) {
    const rows = full.split('\n')
    for (let cut = 0; cut < rows.length; cut++) {
      for (const part of [rows.slice(0, rows.length - cut), rows.slice(cut)]) {
        const screen = part.join('\n')
        for (const cursor of [undefined, { x: 2, y: 3 }, { x: 0, y: part.length - 1 }]) {
          const got = classifyScreen(screen, cursor)
          // The screen length is in the tuple so a failure says which cut it was.
          expect([got.kind === 'empty' || got.kind === 'suggestion', verdictOf(got).send, screen.length]).toEqual([false, false, screen.length])
        }
      }
    }
  }
})

test('a real box above an empty input box on the same screen is a dialog, so nothing is typed until it is answered', () => {
  expect(classifyScreen(`${REAL_PERMISSION}\n${RULE}\n❯ \n${RULE}\n  ? for shortcuts`).kind).not.toBe('empty')
  expect(classifyScreen(`${EMPTY}\n${REAL_ASK}`).kind).toBe('dialog')
})

test('the old behaviour that stays: busy, vim mode, garbled, a box that cannot be found', () => {
  expect(classifyScreen(['● Reading the files', '', '✻ Cooking… (12s · ↑ 1.2k tokens · esc to interrupt)', '', RULE, '❯ ', RULE, ...FOOTER].join('\n')).kind).toBe('busy')
  expect(classifyScreen([...LIST, RULE, '❯ ', RULE, '  -- NORMAL --'].join('\n'))).toEqual({ kind: 'unknown', reason: 'its prompt box is in a vim mode, where typing would be commands' })
  expect(classifyScreen('\u0000\u0001\u0002 ▒▒▒░░░ \u0007\u001b[2J').kind).toBe('unknown')
  expect(classifyScreen([...LIST, 'xxxx xxxx', 'xxxx xxxx', 'xxxx xxxx'].join('\n')).kind).toBe('unknown')
  // A list in the reply does not hide a working line either.
  expect(classifyScreen([...LIST, '✻ Cooking… (12s · ↑ 1.2k tokens · esc to interrupt)', '', RULE, '❯ ', RULE, ...FOOTER].join('\n')).kind).toBe('busy')
})
