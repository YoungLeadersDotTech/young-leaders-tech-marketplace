// The terminals the Dashboard can drive. This table is the one place a terminal program is named: everything else
// (open-session.ts, reload-all.ts, register.tsx) asks it by id, so adding a terminal is a row here and nothing else.
// The `terminal` setting (plugin.json userConfig) names the same ids.
//
// Each script is fixed text: every value reaches it as an argv item after '--', never spliced into the script
// (open-session.ts builds the calls, and validators/tests/test_open_session_scripts.py compiles each one).

export type Terminal = 'ghostty' | 'terminal'

// Ghostty has no tty for a terminal, so a tab is found by its title, which
// Claude Code sets to the session name (after a status mark): argv 1 and 2 are
// names to look for (either may be ""), argv 3 the session's folder. A title
// that is the name, or ends with it, beats one that only contains it; within
// each, a tab in the session's folder wins. With no names (an unnamed session)
// only the one tab in its folder counts, and the answer says so ("folder").
// Fallbacks (2026-11-17, a tab whose title lacks the session name): argv 5 is the first 8 characters of the
// session id, and a title that contains it is a loose hit like a title that contains the name; when nothing
// matched and exactly one tab is in the session's folder, that one is focused and the answer is "folder".
// Ghostty gives a terminal no tty or pid, so those cannot be used here (Terminal.app is matched by tty).
// A focus never starts the app: it answers "none" when the app is not running.
// It only focuses (argv 4 is "focus"): since 0.46.0 nothing is typed into a tab found by its title. Typing goes through
// GHOSTTY_TYPE, to the one terminal found by its tty (GHOSTTY_FIND) and read first (GHOSTTY_READ).
const GHOSTTY_FOCUS = [
  'on run argv',
  'set a to item 1 of argv',
  'set b to item 2 of argv',
  'set d to item 3 of argv',
  'set m to "focus"',
  'if (count of argv) > 3 then set m to item 4 of argv',
  'set sid to ""',
  'if (count of argv) > 4 then set sid to item 5 of argv',
  'if not (application "Ghostty" is running) then return "none"',
  'tell application "Ghostty"',
  'set hits to {missing value, missing value, missing value, missing value}',
  'set inDir to {}',
  'repeat with i from 1 to (count of terminals)',
  'set t to terminal i',
  'set n to name of t',
  'set w to ""',
  'try',
  'set w to working directory of t',
  'end try',
  'set here to (d is not "") and (w is d)',
  'if here then set end of inDir to t',
  'set isExact to ((a is not "") and ((n is a) or (n ends with (" " & a)))) or ((b is not "") and ((n is b) or (n ends with (" " & b))))',
  'set isLoose to ((a is not "") and (n contains a)) or ((b is not "") and (n contains b)) or ((sid is not "") and (n contains sid))',
  'if isExact and here and (item 1 of hits is missing value) then set item 1 of hits to t',
  'if isExact and (item 2 of hits is missing value) then set item 2 of hits to t',
  'if isLoose and here and (item 3 of hits is missing value) then set item 3 of hits to t',
  'if isLoose and (item 4 of hits is missing value) then set item 4 of hits to t',
  'end repeat',
  'if m is not "focus" then return "none"',
  'if (a is "") and (b is "") and (sid is "") then',
  'if (count of inDir) is not 1 then return "none"',
  'focus (item 1 of inDir)',
  'activate',
  'return "folder"',
  'end if',
  'repeat with k from 1 to 4',
  'set h to item k of hits',
  'if h is not missing value then',
  'focus h',
  'activate',
  'return "ok"',
  'end if',
  'end repeat',
  'if (count of inDir) is 1 then',
  'focus (item 1 of inDir)',
  'activate',
  'return "folder"',
  'end if',
  'return "none"',
  'end tell',
  'end run',
]
// Terminal.app knows each tab's tty, so the match is exact: argv 1 is /dev/ttysNNN. argv 2, when
// "reload", types /reload-plugins and Return into that tab (`do script ... in` a tab) instead of focusing it.
const TERMINAL_FOCUS = [
  'on run argv',
  'set m to "focus"',
  'if (count of argv) > 1 then set m to item 2 of argv',
  'if not (application "Terminal" is running) then return "none"',
  'tell application "Terminal"',
  'repeat with w in windows',
  'repeat with t in tabs of w',
  'if (tty of t) is (item 1 of argv) then',
  'if m is "reload" then',
  'do script "/reload-plugins" in t',
  'else',
  'set selected of t to true',
  'set index of w to 1',
  'activate',
  'end if',
  'return "ok"',
  'end if',
  'end repeat',
  'end repeat',
  'return "none"',
  'end tell',
  'end run',
]
// Reload all (T-12-20) reads a Terminal tab's screen before it types: argv 1 is /dev/ttysNNN, the answer is the
// tab's visible contents as text ("" when the app is not running or no tab has that device). Read only: it
// never selects, activates or types, and the Dashboard decides from the text (hooks/reload-all.ts).
// Ghostty has no such property (its scripting dictionary gives a terminal an id, a title and a working directory
// only), so since 0.46.0 a Ghostty tab is read by id with GHOSTTY_READ below, through write_screen_file.
const TERMINAL_READ = [
  'on run argv',
  'if not (application "Terminal" is running) then return ""',
  'tell application "Terminal"',
  'repeat with i from 1 to (count of windows)',
  'repeat with j from 1 to (count of tabs of window i)',
  'if (tty of tab j of window i) is (item 1 of argv) then return contents of tab j of window i',
  'end repeat',
  'end repeat',
  'return ""',
  'end tell',
  'end run',
]
// Ghostty reload (0.46.0). Ghostty gives a terminal no tty, but its title can be set from its tty, and every terminal
// has a stable id (Ghostty.sdef, 1.3.1). So the Dashboard writes a one-off marker title to the session's own tty
// (open-session.ts ttyTitleArgv), asks which terminal now carries it (GHOSTTY_FIND), puts the old title back (from
// GHOSTTY_TITLES, read just before), and from then on reads and types by that id alone. Found by live probes with Ghostty 1.3.1.
//
// Every terminal's id and title, one a line ("<id><tab><title>"), line breaks in a title dropped: read before the
// marker is written, so the title can be put back. The tab character is `character id 9`: inside `tell application
// "Ghostty"` the word `tab` is Ghostty's tab class, which joined nothing (seen live, 8 Dec 2026: every title was lost).
const GHOSTTY_TITLES = [
  'on run argv',
  'if not (application "Ghostty" is running) then return ""',
  'set out to ""',
  'tell application "Ghostty"',
  'repeat with t in terminals',
  'set n to name of t',
  'set text item delimiters of AppleScript to {return, linefeed, (character id 9)}',
  'set parts to text items of n',
  'set text item delimiters of AppleScript to " "',
  'set n to parts as text',
  'set text item delimiters of AppleScript to ""',
  'set out to out & (id of t) & (character id 9) & n & linefeed',
  'end repeat',
  'end tell',
  'return out',
  'end run',
]
// The ids of the terminals whose title is exactly argv 1 (the marker), one a line. Read only.
const GHOSTTY_FIND = [
  'on run argv',
  'if not (application "Ghostty" is running) then return ""',
  'set out to ""',
  'tell application "Ghostty"',
  'repeat with t in (every terminal whose name is (item 1 of argv))',
  'set out to out & (id of t) & linefeed',
  'end repeat',
  'end tell',
  'return out',
  'end run',
]
// The screen of the terminal with id argv 1, through Ghostty's own write_screen_file action with its colour codes
// (`copy,vt`), which writes a temporary screen.txt and puts that file's path on the clipboard (never `paste`, which
// types the path into the session, or `open`, which starts an editor). The clipboard is the person's, so: only when it
// is empty or holds text alone (the owner, DASH-05, 26 Nov 2026: "Yes: text clipboard only"; anything else answers
// "clipboard" and nothing is read), the text is kept, and it is put back only while the clipboard still holds the path
// this placed (a copy made in that instant is left alone). An empty clipboard is put back as empty text. Text put back
// by AppleScript carries a `styled Clipboard text` (`«class styl»`) type as well, so that counts as text too (seen live,
// 8 Dec 2026: without it every read after the first was refused); a style the person's text had is not kept.
// Review of PR 708: a clipboard that already holds a screen.txt path (another read's) is never saved, so it is never put
// back (empty text goes back instead); and a path that lands after the 2 s poll is waited for once more (1 s), the text
// put back and the path returned, so its file is deleted. The Dashboard runs one read at a time (register.tsx
// withScreenLock, a lock folder shared by every Dashboard). Answers "file:<path>", "clipboard", "none" (no such
// terminal, or Ghostty not running) or "fail". It never types, focuses or selects anything.
const GHOSTTY_READ = [
  'on run argv',
  'if not (application "Ghostty" is running) then return "none"',
  'set info to {}',
  'try',
  'set info to (clipboard info)',
  'end try',
  'set textKinds to {«class utf8», «class ut16», string, Unicode text, «class styl»}',
  'repeat with r in info',
  'if textKinds does not contain (item 1 of r) then return "clipboard"',
  'end repeat',
  'set hadText to ((count of info) > 0)',
  'set saved to ""',
  'if hadText then set saved to (the clipboard as text)',
  'if saved ends with "/screen.txt" then set saved to ""',
  'tell application "Ghostty"',
  'set hits to (every terminal whose id is (item 1 of argv))',
  'if (count of hits) is not 1 then return "none"',
  'set done to perform action "write_screen_file:copy,vt" on (item 1 of hits)',
  'end tell',
  'if not done then return "fail"',
  'set p to ""',
  'repeat 40 times',
  'try',
  'set p to (the clipboard as text)',
  'end try',
  'if (p ends with "/screen.txt") and (p is not saved) then exit repeat',
  'set p to ""',
  'delay 0.05',
  'end repeat',
  'if p is "" then',
  'delay 1',
  'try',
  'set p to (the clipboard as text)',
  'end try',
  'if not ((p ends with "/screen.txt") and (p is not saved)) then set p to ""',
  'end if',
  'set now to ""',
  'try',
  'set now to (the clipboard as text)',
  'end try',
  'if (p is not "") and (now is p) then set the clipboard to saved',
  'if p is "" then return "fail"',
  'return "file:" & p',
  'end run',
]
// Types into the terminal with id argv 1: argv 2 "text" types /reload-plugins (fixed here, never a value), "enter"
// presses Enter. No other key exists in this script. Answers "ok", or "none" when that terminal is gone.
const GHOSTTY_TYPE = [
  'on run argv',
  'if not (application "Ghostty" is running) then return "none"',
  'tell application "Ghostty"',
  'set hits to (every terminal whose id is (item 1 of argv))',
  'if (count of hits) is not 1 then return "none"',
  'set t to item 1 of hits',
  'if (item 2 of argv) is "text" then',
  'input text "/reload-plugins" to t',
  'else if (item 2 of argv) is "enter" then',
  'send key "enter" to t',
  'else',
  'return "none"',
  'end if',
  'return "ok"',
  'end tell',
  'end run',
]
// A new tab in the front Ghostty window (a bare `new tab` fails: "Can't continue", seen live on 1.3.1),
// or a window when there is none: argv 1 the folder, argv 2 the command.
const GHOSTTY_NEW_TAB = [
  'on run argv',
  'tell application "Ghostty"',
  'activate',
  'set cfg to new surface configuration',
  'set initial working directory of cfg to item 1 of argv',
  'set command of cfg to item 2 of argv',
  'try',
  'new tab in front window with configuration cfg',
  'on error',
  'new window with configuration cfg',
  'end try',
  'return "ok"',
  'end tell',
  'end run',
]
// Terminal.app has no new-tab command: `do script` opens a window. argv 1 is the command.
const TERMINAL_NEW = ['on run argv', 'tell application "Terminal"', 'activate', 'do script (item 1 of argv)', 'return "ok"', 'end tell', 'end run']

// How a terminal is found, opened and read. `finds`: a Ghostty tab has no tty, so it is found by its title; a
// Terminal tab is found by its tty. `readable`: whether its screen can be read before anything is typed.
// `byId` (0.46.0): a terminal that is read and typed into by a stable id found from the session's tty (a title marker),
// rather than by `read` and the focus script's reload mode: its four scripts.
export type ByIdScripts = { titles: string[]; find: string[]; read: string[]; type: string[] }
export type TerminalInfo = {
  id: Terminal
  name: string
  bundle: string
  finds: 'title' | 'tty'
  opens: 'tab' | 'window'
  readable: boolean
  focus: string[]
  open: string[]
  read: string[]
  byId?: ByIdScripts
  // The values a new tab or window is given as argv, in the order its script reads them.
  openArgs: (folder: string, command: string) => string[]
}

// Order matters: when no terminal is chosen, the first one found running is used, else DEFAULT_TERMINAL.
export const TERMINALS: readonly TerminalInfo[] = [
  { id: 'ghostty', name: 'Ghostty', bundle: 'Ghostty', finds: 'title', opens: 'tab', readable: true, focus: GHOSTTY_FOCUS, open: GHOSTTY_NEW_TAB, read: [], byId: { titles: GHOSTTY_TITLES, find: GHOSTTY_FIND, read: GHOSTTY_READ, type: GHOSTTY_TYPE }, openArgs: (folder, command) => [folder, command] },
  { id: 'terminal', name: 'Terminal', bundle: 'Terminal', finds: 'tty', opens: 'window', readable: true, focus: TERMINAL_FOCUS, open: TERMINAL_NEW, read: TERMINAL_READ, openArgs: (_folder, command) => [command] },
]
export const DEFAULT_TERMINAL: Terminal = 'terminal'
// The setting's values: `auto` leaves the choice to what is saved and running.
export const TERMINAL_CHOICES: readonly string[] = ['auto', ...TERMINALS.map(t => t.id)]

// The row for an id, or undefined for anything else (another app's bundle name, a prototype key).
export const terminalOf = (id: string): TerminalInfo | undefined => TERMINALS.find(t => t.id === id)
// The row for an id the types already vouch for (a `Terminal`), never undefined.
export const infoOf = (id: Terminal): TerminalInfo => terminalOf(id) as TerminalInfo
// The terminal named first in the table: what an answer says when it was not told which app it was about.
export const FIRST_TERMINAL: Terminal = TERMINALS[0]?.id ?? DEFAULT_TERMINAL
export const isDriven = (app: string): app is Terminal => terminalOf(app) !== undefined
// The terminal whose .app bundle has this folder name, '' when none of them does.
export const terminalByBundle = (bundle: string): Terminal | '' => TERMINALS.find(t => t.bundle === bundle)?.id ?? ''
// The first terminal that `ps -axo comm=` shows running, '' when none is.
export const runningTerminal = (psComms: string): Terminal | '' => TERMINALS.find(t => psComms.includes(`/${t.bundle}.app/`))?.id ?? ''
// What the person sees: the app's own name; anything else is shown as it is.
export const appName = (id: string) => terminalOf(id)?.name ?? id
// 'Ghostty or Terminal': the terminals a session's tab can be in for the buttons to work.
export const supportedNames = () => TERMINALS.map(t => t.name).join(' or ')
// The line Reload plugins gives for a tab it cannot read first.
export const unreadableWhy = (id: string) => `${appName(id)} does not let the Dashboard read the input box, so it was not checked`
