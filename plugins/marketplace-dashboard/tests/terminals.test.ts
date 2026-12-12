// The terminal table (T-12-26h, the owner 2026-12-07: "name Ghostty as a supported terminal in settings"): the one place
// a terminal program is named. The rest of the Dashboard asks it by id.
import { expect, test } from 'claude-code/testing'

import { DEFAULT_TERMINAL, TERMINALS, TERMINAL_CHOICES, appName, isDriven, runningTerminal, supportedNames, terminalByBundle, terminalOf, unreadableWhy } from '../hooks/terminals'
import { appOf, parseProcs, pickTerminal, settingNote } from '../hooks/open-session'

const GHOSTTY_PS = '/Applications/Ghostty.app/Contents/MacOS/ghostty\n'
const TERMINAL_PS = '/System/Applications/Utilities/Terminal.app/Contents/MacOS/Terminal\n'

// the table
test('lists the two supported terminals, Ghostty first', () => {
  expect(TERMINALS.map(t => t.id)).toEqual(['ghostty', 'terminal'])
  expect(supportedNames()).toBe('Ghostty or Terminal')
})
test('the setting offers auto and each id', () => {
  expect(TERMINAL_CHOICES).toEqual(['auto', 'ghostty', 'terminal'])
})
test('how each is found and read', () => {
  // 0.46.0: Ghostty is read and typed into by the terminal id found from the session's tty (its byId scripts).
  expect(terminalOf('ghostty')).toMatchObject({ finds: 'title', opens: 'tab', readable: true, read: [] })
  expect(terminalOf('ghostty')?.byId?.read.length).toBeGreaterThan(0)
  expect(terminalOf('terminal')?.byId).toBeUndefined()
  expect(terminalOf('terminal')).toMatchObject({ finds: 'tty', opens: 'window', readable: true })
  expect(terminalOf('terminal')?.read.length).toBeGreaterThan(0)
})
test('a new tab is given the folder and command Ghostty reads, the command alone Terminal reads', () => {
  expect(terminalOf('ghostty')?.openArgs('/work', 'cmd')).toEqual(['/work', 'cmd'])
  expect(terminalOf('terminal')?.openArgs('/work', 'cmd')).toEqual(['cmd'])
})
test('an id the table does not hold is nothing, including a prototype key', () => {
  for (const id of ['iTerm', '', 'constructor', 'toString', '__proto__']) {
    expect(terminalOf(id)).toBeUndefined()
    expect(isDriven(id)).toBe(false)
  }
  expect(isDriven('ghostty') && isDriven('terminal')).toBe(true)
})
test('names and bundles', () => {
  expect(appName('ghostty')).toBe('Ghostty')
  expect(appName('terminal')).toBe('Terminal')
  expect(appName('iTerm')).toBe('iTerm')
  expect(terminalByBundle('Ghostty')).toBe('ghostty')
  expect(terminalByBundle('Terminal')).toBe('terminal')
  expect(terminalByBundle('iTerm')).toBe('')
})
test('the words for a tab that cannot be read are the ones Reload plugins always used', () => {
  expect(unreadableWhy('ghostty')).toBe('Ghostty does not let the Dashboard read the input box, so it was not checked')
})
test('which terminal is running', () => {
  expect(runningTerminal(GHOSTTY_PS + TERMINAL_PS)).toBe('ghostty')
  expect(runningTerminal(TERMINAL_PS)).toBe('terminal')
  expect(runningTerminal('/sbin/launchd\n')).toBe('')
})
test('a session under Ghostty or Terminal is found by its app bundle, any other app by its own name', () => {
  const procs = parseProcs(' 10 1 /Applications/Ghostty.app/Contents/MacOS/ghostty\n 20 10 -zsh\n 30 1 /Applications/iTerm.app/Contents/MacOS/iTerm2\n 40 30 -zsh\n')
  expect(appOf(20, procs)).toBe('ghostty')
  expect(appOf(40, procs)).toBe('iTerm')
})

// the terminal setting
test('a chosen terminal wins over what is saved and what is running', () => {
  expect(pickTerminal('terminal=terminal\n', GHOSTTY_PS, 'ghostty')).toBe('ghostty')
  expect(pickTerminal('terminal=ghostty\n', GHOSTTY_PS, 'terminal')).toBe('terminal')
})
test('auto, an empty value and anything unknown fall back to what is saved, then running, then Terminal', () => {
  for (const choice of ['auto', '', 'iterm2', undefined]) {
    expect(pickTerminal('terminal=terminal\n', GHOSTTY_PS, choice)).toBe('terminal')
    expect(pickTerminal('', GHOSTTY_PS, choice)).toBe('ghostty')
    expect(pickTerminal('terminal=iterm\n', '/sbin/launchd\n', choice)).toBe(DEFAULT_TERMINAL)
  }
})
test('with no setting given it behaves as before', () => {
  expect(pickTerminal('', GHOSTTY_PS)).toBe('ghostty')
  expect(pickTerminal('', '/sbin/launchd\n')).toBe('terminal')
})

// a failed open names the setting only when the setting chose the terminal
test('a new tab that failed under a chosen terminal says the setting chose it', () => {
  expect(settingNote('ghostty', 'new', false)).toContain('Terminal for new tabs')
  expect(settingNote('ghostty', 'new', false)).toContain('ghostty')
  expect(settingNote('ghostty', 'new', false)).toContain('auto')
})
test('no note when it worked, when the tab was only focused, or when the choice was auto, empty or unknown', () => {
  expect(settingNote('ghostty', 'new', true)).toBe('')
  expect(settingNote('ghostty', 'focus', false)).toBe('')
  for (const choice of ['auto', '', 'iterm2', undefined]) expect(settingNote(choice, 'new', false)).toBe('')
})
