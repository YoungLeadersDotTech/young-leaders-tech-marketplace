import { expect, test } from 'claude-code/testing'

import { RELOAD_TEXT, idFindArgv, idReadArgv, idTitlesArgv, idTypeArgv, parseFound, parseScreenFile, parseTitles, reloadAsk, reloadPlan, screenReadable, screenFileCleanup, ttyTitleArgv } from '../hooks/open-session'
import { NOT_FOUND, boxHoldsExactlyNoCursor, classifyScreen, readerFor } from '../hooks/reload-all'
import { infoOf } from '../hooks/terminals'

// Ghostty reload (0.46.0, the owner on 7 Dec 2026: reloading plugins in Ghostty has to work).
// The tab is found by its tty (a title marker written to it), read with write_screen_file:copy,vt by its stable id,
// and typed into by that id. Never an erase key; never typed unread.

const RULE = '─'.repeat(64)
const ESC = '\u001b'
// As Ghostty 1.3.1 writes a Claude Code 2.1.339 idle box with write_screen_file:copy,vt (rows end \r\n, each row
// starts with a reset), captured from a throwaway session of the agent's own and cut to the box.
const G_IDLE_PLACEHOLDER = [`${ESC}[0m● Done.`, '', `${ESC}[0m${ESC}[38;2;136;136;136m${RULE}${ESC}[0m`, `❯ ${ESC}[0m${ESC}[2mTry "how do I log an error?"${ESC}[0m`, `${ESC}[0m${ESC}[38;2;136;136;136m${RULE}${ESC}[0m`, `  ${ESC}[0m${ESC}[38;2;139;233;253mtmp${ESC}[0m`].join('\r\n')
const G_EMPTY = ['● Done.', '', RULE, '❯ ', RULE, '  ? for shortcuts'].join('\r\n')
const G_TYPED = ['● Done.', '', RULE, `❯ ${ESC}[0mplease also update the readme`, RULE, '  ? for shortcuts'].join('\r\n')
// A draft with a dim completion after it: some of the row is not dim, so it is the person's text.
const G_TYPED_THEN_DIM = ['● Done.', '', RULE, `❯ ${ESC}[0mrun the ${ESC}[2mtests${ESC}[0m`, RULE, '  ? for shortcuts'].join('\r\n')
const G_HOLDS = ['  ❯ /reload-plugins      Activate pending plugin changes in the current session', RULE, `❯ ${ESC}[0m${ESC}[38;2;153;204;255m/reload-plugins${ESC}[0m`, RULE, '  tmp │ Sonnet'].join('\r\n')

test('ttyTitleArgv writes an OSC 2 title to one tty, with the values as argv, never in the script', () => {
  const argv = ttyTitleArgv('/dev/ttys020', 'cc-dash-1a2b3c')
  expect(argv[0]).toBe('/bin/sh')
  expect(argv[1]).toBe('-c')
  expect(argv.slice(-3)).toEqual(['sh', '/dev/ttys020', 'cc-dash-1a2b3c'])
  expect(argv[2]).not.toContain('cc-dash')
  expect(argv[2]).not.toContain('ttys020')
})

test('ttyTitleArgv refuses a device that is not a tty and a title with a control character', () => {
  expect(ttyTitleArgv('/dev/disk0', 'x')).toEqual([])
  expect(ttyTitleArgv('/etc/passwd', 'x')).toEqual([])
  expect(ttyTitleArgv('/dev/ttys020', 'a\u0007b')).toEqual([])
  expect(ttyTitleArgv('/dev/ttys020', `a${ESC}]2;b`)).toEqual([])
  expect(ttyTitleArgv('/dev/ttys020', 'x'.repeat(300))).toEqual([])
  // An empty title is allowed: restoring a tab that had none.
  expect(ttyTitleArgv('/dev/ttys020', '').length).toBeGreaterThan(0)
})

test('the Ghostty scripts take the id and marker as argv after --, and only the read borrows the clipboard', () => {
  const find = idFindArgv('ghostty', 'cc-dash-1a2b3c')
  expect(find.slice(-2)).toEqual(['--', 'cc-dash-1a2b3c'])
  expect(find.join('\n')).toContain('whose name is')
  const titles = idTitlesArgv('ghostty')
  expect(titles.at(-1)).toBe('--')
  const read = idReadArgv('ghostty', '7260C41F-19CD-4989-A534-BA04EE51035B')
  expect(read.slice(-2)).toEqual(['--', '7260C41F-19CD-4989-A534-BA04EE51035B'])
  const script = read.join('\n')
  expect(script).toContain('write_screen_file:copy,vt')
  // Never the paste or open forms: paste types the path into the session, open starts an editor.
  expect(script).not.toMatch(/write_screen_file:(paste|open)/)
  expect(script).toContain('clipboard info')
  expect(idReadArgv('ghostty', 'bad id; rm')).toEqual([])
  expect(idFindArgv('ghostty', 'bad\nmarker')).toEqual([])
})

test('idTypeArgv types only the fixed text, or Enter, and nothing else', () => {
  const text = idTypeArgv('ghostty', '7260C41F-19CD-4989-A534-BA04EE51035B', 'text')
  const enter = idTypeArgv('ghostty', '7260C41F-19CD-4989-A534-BA04EE51035B', 'enter')
  expect(text.slice(-3)).toEqual(['--', '7260C41F-19CD-4989-A534-BA04EE51035B', 'text'])
  expect(enter.slice(-3)).toEqual(['--', '7260C41F-19CD-4989-A534-BA04EE51035B', 'enter'])
  const script = text.join('\n')
  expect(script).toContain(`input text "${RELOAD_TEXT}"`)
  expect(script).toContain('send key "enter"')
  // No erase, cancel or accept key anywhere: the only keys are the fixed text and Enter.
  expect(script).not.toMatch(/send key "(?!enter")/)
  expect(script).not.toMatch(/perform action/)
  expect(idTypeArgv('ghostty', '7260C41F-19CD-4989-A534-BA04EE51035B', 'escape' as 'text')).toEqual([])
  expect(idTypeArgv('ghostty', '', 'text')).toEqual([])
})

test('the focus script no longer types: a tab found by its title is only ever focused', () => {
  const focus = infoOf('ghostty').focus.join('\n')
  expect(focus).not.toContain('input text')
  expect(focus).not.toContain('send key')
})

test('parseTitles and parseFound read the scripts answers, one terminal a line', () => {
  const titles = parseTitles('A-1\t✳ Claude Code\nB-2\tzsh\nbroken line\n')
  expect(titles.get('A-1')).toBe('✳ Claude Code')
  expect(titles.get('B-2')).toBe('zsh')
  expect(titles.size).toBe(2)
  expect(parseFound('A-1\n')).toEqual(['A-1'])
  expect(parseFound('A-1\nB-2\n')).toEqual(['A-1', 'B-2'])
  expect(parseFound('\n')).toEqual([])
  expect(parseFound('not an id!\n')).toEqual([])
})

test('parseScreenFile accepts only a screen.txt in a temporary folder, and names every other answer', () => {
  const ok = parseScreenFile('file:/private/var/folders/2d/yxj46frd37s465ml5zd0kgbr0000gn/T/pZzmvkErXinairEbVaF0yw/screen.txt\n')
  expect(ok).toEqual({ path: '/private/var/folders/2d/yxj46frd37s465ml5zd0kgbr0000gn/T/pZzmvkErXinairEbVaF0yw/screen.txt' })
  expect(parseScreenFile('file:/var/folders/2d/x/T/AbCdEfGh123/screen.txt')).toEqual({ path: '/var/folders/2d/x/T/AbCdEfGh123/screen.txt' })
  expect(parseScreenFile('clipboard\n')).toEqual({ why: 'your clipboard holds something other than text, which reading its screen would replace' })
  expect('why' in parseScreenFile('none')).toBe(true)
  expect('why' in parseScreenFile('fail')).toBe(true)
  // Anything else is refused, never read.
  for (const bad of ['file:/etc/passwd', 'file:/var/folders/2d/x/T/../../../etc/screen.txt', 'file:/var/folders/2d/x/T/abc/other.txt', 'file:relative/screen.txt', 'file:/tmp/AbCdEfGh123/screen.txt']) {
    expect('why' in parseScreenFile(bad)).toBe(true)
  }
})

test('screenFileCleanup removes the file, then its own folder, and nothing else', () => {
  const p = '/var/folders/2d/x/T/AbCdEfGh123/screen.txt'
  expect(screenFileCleanup(p)).toEqual([
    ['/bin/rm', '-f', '--', p],
    ['/bin/rmdir', '--', '/var/folders/2d/x/T/AbCdEfGh123'],
  ])
  expect(screenFileCleanup('/etc/passwd')).toEqual([])
})

test('a Ghostty idle box with only a dim placeholder is a suggestion when read for colour, without a cursor', () => {
  expect(classifyScreen(G_IDLE_PLACEHOLDER, undefined, { colourOnly: true }).kind).toBe('suggestion')
  // The old rule stands for every other reader: no cursor, no suggestion.
  expect(classifyScreen(G_IDLE_PLACEHOLDER).kind).toBe('text')
})

test('a Ghostty box with the person\'s own text, or text then a dim completion, is text', () => {
  expect(classifyScreen(G_TYPED, undefined, { colourOnly: true }).kind).toBe('text')
  expect(classifyScreen(G_TYPED_THEN_DIM, undefined, { colourOnly: true }).kind).toBe('text')
  expect(classifyScreen(G_EMPTY, undefined, { colourOnly: true }).kind).toBe('empty')
})

// Seen live on 8 Dec 2026 (Claude Code 2.1.339 in Ghostty 1.3.1, the agent's own throwaway session): the mark is followed
// by a no-break space, the rows end \r\n and the screen file starts with OSC 10 and 11 colour reports. The first build
// missed the no-break space, so Enter was rightly never pressed ("left with text in its box").
const G_HOLDS_LIVE = [`${ESC}]10;rgb:f8/f8/f2${ESC}\\${ESC}]11;rgb:14/10/26${ESC}\\Last login: x`, `  ${ESC}[0m${ESC}[38;2;153;204;255m❯ /${ESC}[0m${ESC}[1m${ESC}[38;2;153;204;255mreload-plugins${ESC}[0m   Activate pending plugin changes`, `${ESC}[0m${ESC}[38;2;136;136;136m${RULE}${ESC}[0m`, `❯ ${ESC}[0m${ESC}[38;2;153;204;255m/reload-plugins${ESC}[0m`, `${ESC}[0m${ESC}[38;2;136;136;136m${RULE}${ESC}[0m`, `  ${ESC}[0m${ESC}[38;2;139;233;253mtmp${ESC}[0m`, `  ${ESC}[0m${ESC}[38;2;255;204;0m⏵⏵ auto mode on${ESC}[0m`].join('\r\n')

test('boxHoldsExactlyNoCursor: the box is one row of exactly the text, not dim, between two rules', () => {
  expect(boxHoldsExactlyNoCursor(G_HOLDS)).toBe(true)
  expect(boxHoldsExactlyNoCursor(G_HOLDS_LIVE)).toBe(true)
  expect(boxHoldsExactlyNoCursor(G_HOLDS_LIVE.replace('❯ ', '❯ x'))).toBe(false)
  expect(boxHoldsExactlyNoCursor(G_HOLDS.replace('/reload-plugins' + `${ESC}[0m`, '/reload-pluginsx' + `${ESC}[0m`))).toBe(false)
  expect(boxHoldsExactlyNoCursor(G_IDLE_PLACEHOLDER)).toBe(false)
  expect(boxHoldsExactlyNoCursor(G_HOLDS.replace(`${ESC}[38;2;153;204;255m/reload`, `${ESC}[2m/reload`))).toBe(false)
  // A second row of input under it: not the text alone.
  expect(boxHoldsExactlyNoCursor(['x', RULE, '❯ /reload-plugins', '  more', RULE, 'f'].join('\n'))).toBe(false)
  expect(boxHoldsExactlyNoCursor('')).toBe(false)
})

const target = { kind: 'interactive', where: 'tab', tmux: '', tty: 'ttys020', name: '', label: 'tmp-c4', cwd: '/private/tmp', jobId: '', app: 'ghostty', status: 'idle' }

test('reloadPlan finds a Ghostty session by its tty, named or not', () => {
  const plan = reloadPlan(target, {})
  expect(plan).toEqual({ kind: 'id', app: 'ghostty', tty: 'ttys020', say: 'tmp-c4' })
  expect(reloadPlan({ ...target, tty: '' }, {})).toEqual({ kind: 'none', why: 'its terminal is not known' })
  expect(reloadPlan({ ...target, status: 'busy' }, {}).kind).toBe('none')
})

test('readerFor reads a Ghostty tab by its tty, so it is no longer skipped as unreadable', () => {
  expect(readerFor(target, {})).toEqual({ kind: 'id', app: 'ghostty', tty: 'ttys020' })
  expect(readerFor({ ...target, status: 'waiting' }, {}).kind).toBe('none')
})

test('the Ghostty confirm says what is checked and what is not', () => {
  expect(screenReadable('tab', 'ghostty')).toBe('byId')
  const ask = reloadAsk('tmp-c4', 'byId')
  expect(ask).toContain('found by its terminal')
  expect(ask).toContain('read first')
  expect(ask).toContain('clipboard')
  expect(ask).not.toContain('Anything already in its prompt box is sent with it')
})

test('a REASON exists for a clipboard that is not text and for a tab that could not be found', () => {
  expect(NOT_FOUND('ghostty')).toBe('its Ghostty tab could not be matched to its terminal')
})

// Review of PR 708 (nit 6): a screen path that is not in the strict shape is reported; it is removed only when its real
// path is a screen.txt exactly one folder under the real temp folder.
import { looseScreenCleanup, loosePath, SCREEN_ODD } from '../hooks/open-session'
test('looseScreenCleanup removes only a screen.txt one folder under the real temp folder', () => {
  const tmp = '/private/var/folders/zz/x/T'
  expect(looseScreenCleanup(`${tmp}/Odd12/screen.txt`, tmp)).toEqual([['/bin/rm', '-f', '--', `${tmp}/Odd12/screen.txt`], ['/bin/rmdir', '--', `${tmp}/Odd12`]])
  expect(looseScreenCleanup(`${tmp}/Odd12/screen.txt`, `${tmp}/`)).toEqual([['/bin/rm', '-f', '--', `${tmp}/Odd12/screen.txt`], ['/bin/rmdir', '--', `${tmp}/Odd12`]])
  for (const bad of [`${tmp}/screen.txt`, `${tmp}/a/b/screen.txt`, `${tmp}/Odd12/other.txt`, '/Users/x/Odd12/screen.txt', `${tmp}/../T/Odd12/screen.txt`, `${tmp}/Odd12/screen.txt\n`]) expect(looseScreenCleanup(bad, tmp)).toEqual([])
  expect(looseScreenCleanup(`${tmp}/Odd12/screen.txt`, '')).toEqual([])
  expect(looseScreenCleanup(`${tmp}/Odd12/screen.txt`, '/')).toEqual([])
})
test('loosePath takes a file answer ending /screen.txt with no control characters, and nothing else', () => {
  expect(loosePath('file:/tmp/x/screen.txt\n')).toBe('/tmp/x/screen.txt')
  expect(loosePath('file:/tmp/x/other.txt\n')).toBe('')
  expect(loosePath('clipboard\n')).toBe('')
  expect(loosePath('file:/tmp/\u0007x/screen.txt')).toBe('')
  expect(SCREEN_ODD).toBe('its screen file was not where the Dashboard expects it, so it was not read')
})

test('reloadPlan never types into a session that is running a shell command, and says why in plain words', () => {
  expect(reloadPlan({ ...target, status: 'shell' }, {})).toEqual({ kind: 'none', why: 'it is running a command. Press again when it is idle' })
})
