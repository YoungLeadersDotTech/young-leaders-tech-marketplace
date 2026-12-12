import { expect, test } from 'claude-code/testing'

import { appName, appOf, folderTabPlan, tmuxTitleArgvs, openPlan, openResult, openTabLabel, parseProcs, parseTmuxClients, parseTmuxPanes, parseTmuxWindowPanes, parseTmuxWindows, pickTerminal, TMUX_WINDOWS_ARGV, tmuxSelectPaneArgv, tmuxSelectWindowArgv, whereOf, withSelectNote } from '../hooks/open-session'

// The sessions sidebar's Open button (2026-11-14): where a session lives and
// the osascript call that brings its tab forward or opens it in a new one.

const LAUNCHER = '/Users/x/.claude/plugins/cache/home-market/marketplace-dashboard/0.11.0/scripts/open-in-tab.sh'
const base = { kind: 'interactive', where: 'tab', tmux: '', tty: 'ttys018', name: 'main work', label: 'main work', cwd: '/Users/x/Projects/p', jobId: '', app: 'ghostty', sessionId: 'abcd1234-5678-4abc-9def-0123456789ab' }
const G = '/Applications/Ghostty.app/Contents/MacOS/ghostty'

test('a session is in a tab only when a Ghostty or Terminal app is above it, in tmux, or bg with no terminal', () => {
  const panes = parseTmuxPanes('/dev/ttys023 sat-d2\n/dev/ttys024 sat-d3\nnoise\n')
  expect({ ...panes }).toEqual({ ttys023: 'sat-d2', ttys024: 'sat-d3' })
  expect(whereOf({ kind: 'interactive', tty: 'ttys018', app: 'ghostty' }, panes)).toEqual({ where: 'tab', tmux: '' })
  expect(whereOf({ kind: 'interactive', tty: 'ttys018', app: 'terminal' }, panes)).toEqual({ where: 'tab', tmux: '' })
  // A terminal in another app (iTerm2, an editor, an ssh login) is not a tab this can drive.
  expect(whereOf({ kind: 'interactive', tty: 'ttys018', app: 'iTerm' }, panes)).toEqual({ where: '', tmux: '' })
  expect(whereOf({ kind: 'interactive', tty: 'ttys018', app: '' }, panes)).toEqual({ where: '', tmux: '' })
  expect(whereOf({ kind: 'interactive', tty: 'ttys023' }, panes)).toEqual({ where: 'tmux', tmux: 'sat-d2' })
  expect(whereOf({ kind: 'bg', tty: '' }, panes)).toEqual({ where: 'bg', tmux: '' })
  // No terminal and no background job (a headless or SDK session): none of the three, so no Open button.
  expect(whereOf({ kind: 'sdk-cli', tty: '' }, panes)).toEqual({ where: '', tmux: '' })
  expect(whereOf({ kind: 'interactive', tty: '', jobId: 'ab12cd34' }, panes)).toEqual({ where: 'bg', tmux: '' })
  // A tmux session named like an Object method is not found by accident.
  expect(whereOf({ kind: 'interactive', tty: 'constructor', app: 'ghostty' }, parseTmuxPanes(''))).toEqual({ where: 'tab', tmux: '' })
})

test('the app is the first .app bundle above the session process, and tmux clients carry theirs', () => {
  const procs = parseProcs(`1 0 /sbin/launchd\n10 1 ${G}\n11 10 /usr/bin/login\n12 11 -zsh\n13 12 claude\n20 1 /Applications/iTerm.app/Contents/MacOS/iTerm2\n21 20 claude\n30 1 /usr/sbin/sshd\n31 30 claude\n40 1 /System/Applications/Utilities/Terminal.app/Contents/MacOS/Terminal\n41 40 tmux\n`)
  expect(appOf(13, procs)).toBe('ghostty')
  expect(appOf(21, procs)).toBe('iTerm')
  expect(appOf(31, procs)).toBe('')
  expect(appOf(99, procs)).toBe('')
  const clients = parseTmuxClients('/dev/ttys004 41 sat-d2\n/dev/ttys009 13 sat-d2\n/dev/ttys010 21 other\n', procs)
  expect({ ...clients['sat-d2'] }).toEqual({ tty: 'ttys004', app: 'terminal' })
  expect(clients.other?.app).toBe('iTerm')
  expect(Object.hasOwn(clients, 'constructor')).toBe(false)
})

test('the terminal is the snapshot plugin\'s saved choice, else Ghostty when it runs, else Terminal', () => {
  expect(pickTerminal('terminal=terminal\n', '/Applications/Ghostty.app/Contents/MacOS/ghostty\n')).toBe('terminal')
  expect(pickTerminal('', '/Applications/Ghostty.app/Contents/MacOS/ghostty\n')).toBe('ghostty')
  expect(pickTerminal('terminal=iterm\n', '/sbin/launchd\n')).toBe('terminal')
  expect(appName('ghostty')).toBe('Ghostty')
})

test('a tab session is focused: by title and folder in Ghostty, by tty in Terminal', () => {
  const g = openPlan(base, 'ghostty', LAUNCHER, {})
  expect(g.kind).toBe('focus')
  if (g.kind === 'none') throw new Error('expected a plan')
  expect(g.argv[0]).toBe('/usr/bin/osascript')
  // Name, label, folder, the mode and the short session id (the fallback when no title carries the name).
  expect(g.argv.slice(-6)).toEqual(['--', 'main work', 'main work', '/Users/x/Projects/p', 'focus', 'abcd1234'])
  // Every script line is its own -e item: no value is spliced into the script.
  expect(g.argv.filter(a => a.includes('main work')).length).toBe(2)
  // The session's own app decides, not the terminal a new tab would open in.
  const t = openPlan({ ...base, app: 'terminal' }, 'ghostty', LAUNCHER, {})
  expect(t.kind === 'focus' && t.argv.at(-1)).toBe('/dev/ttys018')
  expect(t.kind === 'focus' && t.argv.join(' ')).toContain('application "Terminal" is running')
  expect(openPlan({ ...base, app: 'terminal', tty: '' }, 'terminal', LAUNCHER, {}).kind).toBe('none')
  expect(openPlan({ ...base, app: 'iTerm' }, 'ghostty', LAUNCHER, {})).toEqual({ kind: 'none', why: 'it runs in iTerm, which this cannot drive' })
  expect(openPlan({ ...base, where: '' }, 'ghostty', LAUNCHER, {}).kind).toBe('none')
  // An unnamed session, or one whose name is too short to tell apart, is found by its folder alone.
  const unnamed = openPlan({ ...base, name: '', label: 'p' }, 'ghostty', LAUNCHER, {})
  expect(unnamed.kind === 'focus' && unnamed.argv.slice(-5)).toEqual(['', '', '/Users/x/Projects/p', 'focus', 'abcd1234'])
  const short = openPlan({ ...base, name: 'qb', label: 'qb' }, 'ghostty', LAUNCHER, {})
  expect(short.kind === 'focus' && short.argv.slice(-5)).toEqual(['', '', '/Users/x/Projects/p', 'focus', 'abcd1234'])
  // No session id known (an old record), or one that is not a plain id: nothing extra is looked for.
  const noId = openPlan({ ...base, sessionId: undefined }, 'ghostty', LAUNCHER, {})
  expect(noId.kind === 'focus' && noId.argv.slice(-2)).toEqual(['focus', ''])
  const oddId = openPlan({ ...base, sessionId: 'a b;c' }, 'ghostty', LAUNCHER, {})
  expect(oddId.kind === 'focus' && oddId.argv.slice(-2)).toEqual(['focus', ''])
  // A focus never starts Ghostty: the script checks it is running first.
  expect(g.argv.join(' ')).toContain('if not (application "Ghostty" is running) then return "none"')
})

test('a background session opens in a new tab running claude attach with its job id', () => {
  const p = openPlan({ ...base, kind: 'bg', where: 'bg', tty: '', jobId: 'ab12cd34', label: 'dash' }, 'ghostty', LAUNCHER, {})
  expect(p.kind).toBe('new')
  if (p.kind === 'none') throw new Error('expected a plan')
  expect(p.argv.slice(-3)).toEqual(['--', '/Users/x/Projects/p', `/bin/bash ${LAUNCHER} attach ab12cd34`])
  expect(p.say).toBe('dash in a new tab')
  expect(openPlan({ ...base, where: 'bg', jobId: '' }, 'ghostty', LAUNCHER, {})).toEqual({ kind: 'none', why: 'it has no terminal and no background job id to attach to' })
  expect(openPlan({ ...base, where: 'bg', jobId: '--help' }, 'ghostty', LAUNCHER, {}).kind).toBe('none')
  // A plugin folder a command cannot carry is refused, never quoted around.
  expect(openPlan({ ...base, where: 'bg', jobId: 'ab12cd34' }, 'ghostty', '/Users/x y/open-in-tab.sh', {}).kind).toBe('none')
})

// Panel contract 8 (T-12-49): a tree node's "Open in terminal" button opens a new tab of the person's terminal in that folder.
test('a folder opens in a new tab of the chosen terminal, in that folder, through the launcher script', () => {
  const folder = '/Users/x/Projects/p/plans/plan-a'
  const g = folderTabPlan(folder, 'ghostty', LAUNCHER)
  expect(g.kind).toBe('new')
  if (g.kind === 'none') throw new Error('expected a plan')
  expect(g.argv.slice(-3)).toEqual(['--', folder, `/bin/bash ${LAUNCHER} folder ${folder}`])
  expect(g.say).toBe('plan-a in a new tab')
  expect(g.folder).toBe(folder)
  const t = folderTabPlan(folder, 'terminal', LAUNCHER)
  if (t.kind === 'none') throw new Error('expected a plan')
  expect(t.argv.slice(-2)).toEqual(['--', `/bin/bash ${LAUNCHER} folder ${folder}`])
  expect(t.say).toBe('plan-a in a new window')
})

test('a folder a command cannot carry is refused with the reason, never quoted around', () => {
  const why = 'that folder has a character a terminal command cannot carry'
  for (const bad of ['/Users/x y/plan', "/Users/x/it's", '/Users/x/$HOME', '/Users/x/a;b', 'relative/folder', '/a/../b', '/a\nb', '']) expect(folderTabPlan(bad, 'ghostty', LAUNCHER), bad).toEqual({ kind: 'none', why })
  expect(folderTabPlan('/Users/x/p', 'ghostty', '/Users/x y/open-in-tab.sh')).toEqual({ kind: 'none', why: 'the plugin folder has a character a terminal command cannot carry' })
})

test('a tmux session goes to the tab attached to it, or a new tab that attaches', () => {
  const s = { ...base, where: 'tmux', tmux: 'sat-d2', tty: 'ttys023' }
  const attached = openPlan(s, 'ghostty', LAUNCHER, { 'sat-d2': { tty: 'ttys004', app: 'terminal' } })
  expect(attached.kind === 'focus' && attached.argv.at(-1)).toBe('/dev/ttys004')
  expect(openPlan(s, 'ghostty', LAUNCHER, { 'sat-d2': { tty: 'ttys004', app: 'iTerm' } })).toEqual({ kind: 'none', why: 'its tmux session is attached in iTerm' })
  // In Ghostty a tmux tab is found by its title, so tmux's default names (0, 1) are not looked for.
  expect(openPlan({ ...s, tmux: '0', label: '0' }, 'ghostty', LAUNCHER, { 0: { tty: 'ttys004', app: 'ghostty' } }).kind).toBe('none')
  const detached = openPlan(s, 'ghostty', LAUNCHER, {})
  expect(detached.kind === 'new' && detached.argv.at(-1)).toBe(`/bin/bash ${LAUNCHER} tmux sat-d2`)
  expect(openPlan({ ...s, tmux: 'bad name; x' }, 'ghostty', LAUNCHER, {}).kind).toBe('none')
})

test('the button says what a press does, and the answer is told plainly', () => {
  expect([openTabLabel('tab'), openTabLabel('bg'), openTabLabel('tmux')]).toEqual(['Go to its tab', 'Open in a new tab', 'Open its tmux tab'])
  const focus = { say: 'the tab of main work', kind: 'focus' as const, app: 'ghostty' as const, folder: '/Users/x/Projects/p' }
  const ran = (stdout: string, exitCode = 0, stderr = '') => ({ exitCode, stdout, stderr })
  expect(openResult(focus, ran('ok\n'))).toEqual({ ok: true, text: 'Went to the tab of main work' })
  expect(openResult({ ...focus, kind: 'new', say: 'dash in a new tab' }, ran('ok\n')).text).toBe('Opened dash in a new tab')
  expect(openResult(focus, ran('folder\n'))).toEqual({ ok: true, text: 'Went to the only Ghostty tab in p' })
  // The fallbacks are named, so the person knows what was tried and what to do.
  expect(openResult(focus, ran('none\n')).text).toBe("No Ghostty tab found for main work: looked for its name, its session id and its folder in the tab titles. Rename the session (/rename) so its tab title carries the name")
  expect(openResult({ ...focus, app: 'terminal' }, ran('none\n')).text).toBe('No Terminal tab found for main work')
  expect(openResult(focus, ran('', 1, 'execution error: Not authorized to send Apple events to Ghostty. (-1743)')).text).toBe('macOS refused. Allow the app running Claude Code to control Ghostty in System Settings, Privacy & Security, Automation')
  expect(openResult(focus, ran('', 1, 'execution error: (-1744)')).text).toContain('macOS refused')
  expect(openResult(focus, ran('', 1, 'execution error: Ghostty got an error (-1728)')).text).toBe('Ghostty could not do it (AppleScript error -1728)')
  expect(openResult(focus, 'late').text).toBe('Ghostty did not answer within 60 s (macOS may still be showing its permission prompt)')
  expect(openResult(focus, 'nostart')).toEqual({ ok: false, text: 'osascript could not start: this button works on macOS only' })
  expect(appName('terminal')).toBe('Terminal')
})

test('a tmux session holding a Claude session gets titles on, titled with the Dashboard name, on that session only', () => {
  expect(tmuxTitleArgvs('sat-d2', 'sat-d2')).toEqual([
    ['tmux', 'set-option', '-t', '=sat-d2:', 'set-titles', 'on'],
    ['tmux', 'set-option', '-t', '=sat-d2:', 'set-titles-string', 'sat-d2'],
  ])
  // '#' starts a tmux format, so it is doubled; a name tmux cannot be targeted by gets nothing.
  expect(tmuxTitleArgvs('w1', 'fix #12')[1]?.at(-1)).toBe('fix ##12')
  expect(tmuxTitleArgvs('bad name', 'x')).toEqual([])
  expect(tmuxTitleArgvs('w1', '  ')).toEqual([])
  // Once titled, an attached tmux tab is looked for by the Dashboard name first.
  const p = openPlan({ ...base, where: 'tmux', tmux: 'sat-d2', label: 'wb2 memory' }, 'ghostty', LAUNCHER, { 'sat-d2': { tty: 'ttys004', app: 'ghostty' } })
  expect(p.kind === 'focus' && p.argv.slice(-5)).toEqual(['wb2 memory', 'sat-d2', '', 'focus', ''])
})

test('the Ghostty focus script falls back from the title to the session id, then to the one tab in the folder', () => {
  const g = openPlan(base, 'ghostty', LAUNCHER, {})
  if (g.kind === 'none') throw new Error('expected a plan')
  const script = g.argv.join('\n')
  // argv 5 is the session id; a title that contains it is a loose hit, in the folder first, then anywhere.
  expect(script).toContain('set sid to ""')
  expect(script).toContain('if (count of argv) > 4 then set sid to item 5 of argv')
  expect(script).toContain('(sid is not "") and (n contains sid)')
  // When names were given but no title matched, exactly one tab in the folder is still the session's.
  expect(script).toContain('if (count of inDir) is 1 then')
})

// 2026-11-27: a tmux session can hold several Claude windows; focusing the tab alone showed whichever window
// was current. The press now selects the session's own window first, as its own argv (no shell string).
test('a tmux session with several windows has its own window selected before its tab is focused', () => {
  const windows = parseTmuxWindows('/dev/ttys023 @7\n/dev/ttys024 @8\nnoise\n/dev/ttys025 bad\n')
  expect({ ...windows }).toEqual({ ttys023: '@7', ttys024: '@8' })
  expect(tmuxSelectWindowArgv('work-qb', '@7')).toEqual(['tmux', 'select-window', '-t', '=work-qb:@7'])
  // A name or window id tmux cannot be targeted by gives nothing, never a half-built target.
  expect(tmuxSelectWindowArgv('bad name; x', '@7')).toEqual([])
  expect(tmuxSelectWindowArgv('work-qb', '7; rm')).toEqual([])
  expect(tmuxSelectWindowArgv('work-qb', '')).toEqual([])
  const s = { ...base, where: 'tmux', tmux: 'work-qb', tty: 'ttys023', label: 'release-manager_worker', window: '@7' }
  const attached = openPlan(s, 'ghostty', LAUNCHER, { 'work-qb': { tty: 'ttys004', app: 'ghostty' } })
  expect(attached.kind === 'focus' && attached.before).toEqual([['tmux', 'select-window', '-t', '=work-qb:@7']])
  // The focus itself is unchanged: the tab is still found by the osascript run.
  expect(attached.kind === 'focus' && attached.argv[0]).toBe('/usr/bin/osascript')
  // No window known (or a bad one): nothing is selected, and the focus still happens.
  const none = openPlan({ ...s, window: undefined }, 'ghostty', LAUNCHER, { 'work-qb': { tty: 'ttys004', app: 'ghostty' } })
  expect(none.kind === 'focus' && none.before).toEqual([])
  const bad = openPlan({ ...s, window: 'x; y' }, 'ghostty', LAUNCHER, { 'work-qb': { tty: 'ttys004', app: 'ghostty' } })
  expect(bad.kind === 'focus' && bad.before).toEqual([])
  // A detached session opens in a new tab running tmux attach, which shows its current window: nothing to select first.
  const detached = openPlan(s, 'ghostty', LAUNCHER, {})
  expect(detached.kind).toBe('new')
  // A plain tab session never selects a tmux window.
  const tab = openPlan({ ...base, window: '@7' }, 'ghostty', LAUNCHER, {})
  expect(tab.kind === 'focus' && tab.before).toEqual([])
})

// Code review of 0.31.0: selecting the window leaves keyboard focus on another pane of that window (the QB pane),
// so the session's own pane is selected too, after the window, as its own argv.
test('the session own pane is selected after its window, only from a plain %N id', () => {
  expect(TMUX_WINDOWS_ARGV).toEqual(['tmux', 'list-panes', '-a', '-F', '#{pane_tty} #{window_id} #{pane_id}'])
  const read = '/dev/ttys023 @7 %12\n/dev/ttys024 @8 %13\nnoise\n/dev/ttys025 @9 bad\n/dev/ttys026 @10\n'
  expect({ ...parseTmuxWindows(read) }).toEqual({ ttys023: '@7', ttys024: '@8', ttys026: '@10' })
  expect({ ...parseTmuxWindowPanes(read) }).toEqual({ ttys023: '%12', ttys024: '%13' })
  expect(tmuxSelectPaneArgv('%12')).toEqual(['tmux', 'select-pane', '-t', '%12'])
  expect(tmuxSelectPaneArgv('%12; rm')).toEqual([])
  expect(tmuxSelectPaneArgv('12')).toEqual([])
  expect(tmuxSelectPaneArgv('')).toEqual([])
  const s = { ...base, where: 'tmux', tmux: 'work-qb', tty: 'ttys023', label: 'release-manager_worker', window: '@7', pane: '%12' }
  const attached = openPlan(s, 'ghostty', LAUNCHER, { 'work-qb': { tty: 'ttys004', app: 'ghostty' } })
  expect(attached.kind === 'focus' && attached.before).toEqual([['tmux', 'select-window', '-t', '=work-qb:@7'], ['tmux', 'select-pane', '-t', '%12']])
  // A pane id that is not plain builds nothing for the pane; the window is still selected.
  const bad = openPlan({ ...s, pane: '%1;x' }, 'ghostty', LAUNCHER, { 'work-qb': { tty: 'ttys004', app: 'ghostty' } })
  expect(bad.kind === 'focus' && bad.before).toEqual([['tmux', 'select-window', '-t', '=work-qb:@7']])
  const none = openPlan({ ...s, pane: undefined }, 'ghostty', LAUNCHER, { 'work-qb': { tty: 'ttys004', app: 'ghostty' } })
  expect(none.kind === 'focus' && none.before).toEqual([['tmux', 'select-window', '-t', '=work-qb:@7']])
})

test('a failed select is named in the result, and a clean one is left as it was', () => {
  const plan = { say: 'the tab showing tmux session work-qb', kind: 'focus' as const, app: 'ghostty' as const, folder: '' }
  const ok = openResult(plan, { exitCode: 0, stdout: 'ok\n', stderr: '' })
  expect(withSelectNote(ok, 0)).toEqual(ok)
  const noted = withSelectNote(ok, 1)
  expect(noted).toEqual({ ok: false, text: 'Went to the tab showing tmux session work-qb, but could not select its tmux window' })
  // A focus that failed keeps its own words and gains the note.
  const failed = withSelectNote({ ok: false, text: 'Ghostty could not do it' }, 2)
  expect(failed.text).toBe('Ghostty could not do it, and could not select its tmux window')
})
