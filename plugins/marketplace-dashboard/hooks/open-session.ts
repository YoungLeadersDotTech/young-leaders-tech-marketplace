// The sessions sidebar's "Open" button (2026-11-14): bring a session's terminal
// tab to the front, or open a background or detached session in a new tab.
// No engine here; register.tsx runs ps, tmux and osascript with these argv.
// The scripts are fixed text: every value reaches them as an argv item after
// '--', never spliced into the script. The recipe is terminal-session-snapshot's
// restore (Ghostty 1.3 AppleScript, Terminal.app), which this adds `focus` to. The scripts are in terminals.ts.

import { JOB_ID } from './sessions'
import { DEFAULT_TERMINAL, FIRST_TERMINAL, appName, infoOf, isDriven, runningTerminal, supportedNames, terminalByBundle, terminalOf } from './terminals'
import type { Terminal } from './terminals'

// The terminals this can drive, and how each is found, opened and read, are in terminals.ts.
export { appName, isDriven }
export type { Terminal }

// Where a session lives: its own tab in a terminal this can drive, a tmux pane, or no
// terminal (a background job). '' is none of these: a headless or SDK session,
// or a terminal in another app (iTerm2, an editor). It has no Open button.
export type Where = 'tab' | 'tmux' | 'bg' | ''

// Every process with its parent and command, once: which app each session runs under.
export const PROCS_ARGV = ['ps', '-axo', 'pid=,ppid=,comm=']
export type Procs = Map<number, { ppid: number; comm: string }>
export function parseProcs(stdout: string): Procs {
  const out: Procs = new Map()
  for (const line of stdout.split('\n')) {
    const m = /^\s*(\d+)\s+(\d+)\s+(.+)$/.exec(line)
    if (m) out.set(Number(m[1]), { ppid: Number(m[2]), comm: (m[3] ?? '').trim() })
  }
  return out
}
// The app a process runs under: the first .app bundle above it. A terminal in the
// table is its id; any other is its bundle name
// (iTerm, Code); '' when there is none (an ssh login, launchd, not macOS).
export function appOf(pid: number, procs: Procs): string {
  let at = pid
  for (let i = 0; i < 64 && at > 1; i++) {
    const p = procs.get(at)
    if (!p) return ''
    const bundle = /\/([^/]+)\.app\/Contents\//.exec(p.comm)?.[1]
    if (bundle) return terminalByBundle(bundle) || bundle
    at = p.ppid
  }
  return ''
}

// tmux list-panes -a: "<pane tty> <session name>" a line. The map is tty (without /dev/) to session.
export const TMUX_PANES_ARGV = ['tmux', 'list-panes', '-a', '-F', '#{pane_tty} #{session_name}']
// tmux list-clients: "<client tty> <client pid> <session name>": the tab showing each attached session.
export const TMUX_CLIENTS_ARGV = ['tmux', 'list-clients', '-F', '#{client_tty} #{client_pid} #{session_name}']
const TMUX_NAME = /^[A-Za-z0-9_-][A-Za-z0-9_.-]{0,79}$/
// Maps with no prototype, so a tmux session named constructor or toString is not found by accident.
const bare = <T>(): Record<string, T> => Object.create(null) as Record<string, T>
// tmux list-panes -a: "<pane tty> <window id> <pane id>" (@7 %12), so a session's own window and pane can be
// selected before its tab is focused (the pane too, since 0.31.0 review: a window can hold another Claude pane).
export const TMUX_WINDOWS_ARGV = ['tmux', 'list-panes', '-a', '-F', '#{pane_tty} #{window_id} #{pane_id}']
const TMUX_WINDOW_ID = /^@\d+$/
const TMUX_PANE_ID = /^%\d+$/
export function parseTmuxWindows(stdout: string): Record<string, string> {
  const out = bare<string>()
  for (const line of stdout.split('\n')) {
    const m = /^\/dev\/(\S+)\s+(@\d+)(?:\s+%\d+)?$/.exec(line.trim())
    if (m) out[m[1] ?? ''] = m[2] ?? ''
  }
  return out
}
export function parseTmuxWindowPanes(stdout: string): Record<string, string> {
  const out = bare<string>()
  for (const line of stdout.split('\n')) {
    const m = /^\/dev\/(\S+)\s+@\d+\s+(%\d+)$/.exec(line.trim())
    if (m) out[m[1] ?? ''] = m[2] ?? ''
  }
  return out
}
// select-pane for the session's own pane, after its window is selected: the target is one argv item, held to %N.
export function tmuxSelectPaneArgv(paneId: string): string[] {
  return TMUX_PANE_ID.test(paneId) ? ['tmux', 'select-pane', '-t', paneId] : []
}
// A select that failed (a non-zero exit, or a run that could not start) is told in the press result; the tab is
// still focused. `failed` is how many of the `before` runs failed.
export function withSelectNote(res: { ok: boolean; text: string }, failed: number): { ok: boolean; text: string } {
  if (failed <= 0) return res
  return { ok: false, text: `${res.text}, ${res.ok ? 'but' : 'and'} could not select its tmux window` }
}
// select-window for the session's own window, run before the tab is focused (2026-11-27): a tmux session with
// several Claude windows otherwise shows whichever one was current. One argv, never a shell string; the
// session name and the window id are both held to their plain forms ('=name:@N': exact session, window id).
export function tmuxSelectWindowArgv(tmux: string, windowId: string): string[] {
  return TMUX_NAME.test(tmux) && TMUX_WINDOW_ID.test(windowId) ? ['tmux', 'select-window', '-t', `=${tmux}:${windowId}`] : []
}
export function parseTmuxPanes(stdout: string): Record<string, string> {
  const out = bare<string>()
  for (const line of stdout.split('\n')) {
    const m = /^\/dev\/(\S+)\s+(.+)$/.exec(line.trim())
    if (m) out[m[1] ?? ''] = (m[2] ?? '').trim()
  }
  return out
}
// session name -> the first tab attached to it: its tty and the app it runs under.
export type Client = { tty: string; app: string }
export function parseTmuxClients(stdout: string, procs: Procs): Record<string, Client> {
  const out = bare<Client>()
  for (const line of stdout.split('\n')) {
    const m = /^\/dev\/(\S+)\s+(\d+)\s+(.+)$/.exec(line.trim())
    const name = (m?.[3] ?? '').trim()
    if (m && name && !Object.hasOwn(out, name)) out[name] = { tty: m[1] ?? '', app: appOf(Number(m[2]), procs) }
  }
  return out
}

// tmux leaves its tabs untitled unless set-titles is on (seen 2026-11-14: Ghostty showed them as a ghost),
// so neither the person nor a press could tell them apart. For a tmux session that runs a Claude session,
// these turn its titles on and make the title the Dashboard's name for it. Session options, on that tmux
// session alone ('=name:': set-option takes a pane target, so the session needs the colon); '#' is
// doubled, since the title is a tmux format.
export function tmuxTitleArgvs(tmux: string, label: string): string[][] {
  const title = label.trim()
  if (!TMUX_NAME.test(tmux) || !title) return []
  const target = `=${tmux}:`
  return [
    ['tmux', 'set-option', '-t', target, 'set-titles', 'on'],
    ['tmux', 'set-option', '-t', target, 'set-titles-string', title.replace(/#/g, '##')],
  ]
}

export function whereOf(s: { kind: string; tty: string; jobId?: string; app?: string }, panes: Record<string, string>): { where: Where; tmux: string } {
  const tmux = s.tty && Object.hasOwn(panes, s.tty) ? (panes[s.tty] ?? '') : ''
  if (tmux) return { where: 'tmux', tmux }
  if (s.kind === 'bg' || (!s.tty && s.jobId)) return { where: 'bg', tmux: '' }
  return { where: s.tty && isDriven(s.app ?? '') ? 'tab' : '', tmux: '' }
}

// The terminal a new tab opens in: the `terminal` setting when it names one, else terminal-session-snapshot's
// saved choice (~/.claude/terminal-snapshots/config, "terminal=<id>"), else the first terminal in the table that
// is running, else Terminal. `auto`, an empty value and anything unknown leave the choice to the last three.
// What a failed new tab adds when the `terminal` setting chose its terminal: with `auto` the Dashboard picks a terminal
// that is there, but a chosen one may not be installed, and osascript's own error would not say that was the cause.
export const settingNote = (choice: string | undefined, kind: string, ok: boolean) =>
  !ok && kind === 'new' && terminalOf(choice ?? '') ? `. The Terminal for new tabs setting is ${choice}: set it to auto if that terminal is not installed` : ''
export function pickTerminal(configText: string, psComms: string, choice?: string): Terminal {
  const chosen = terminalOf(choice ?? '')
  if (chosen) return chosen.id
  const saved = terminalOf(/^terminal=([a-z0-9]+)\s*$/m.exec(configText)?.[1] ?? '')
  return saved?.id ?? (runningTerminal(psComms) || DEFAULT_TERMINAL)
}

const OSA = '/usr/bin/osascript'
// '--' ends osascript's own options: without it a value starting with '-' is read as one, and '-e<text>'
// adds a line to the script (seen 2026-11-14: `osascript -e ... '-ereturn 5'` compiled it in).
const lines = (script: string[]) => [...script.flatMap(l => ['-e', l]), '--']

// app: the session's own app (appOf), for a session in a tab.
export type TabTarget = { kind: string; where: string; tmux: string; tty: string; name: string; label: string; cwd: string; jobId: string; app?: string; sessionId?: string; window?: string; pane?: string }
// before: tmux runs to make first (select the session's window, then its pane), each its own argv; a failure of one does not stop the focus, and is told in the result (withSelectNote).
export type OpenPlan = { kind: 'focus'; argv: string[]; say: string; app: Terminal; folder: string; before: string[][] } | { kind: 'new'; argv: string[]; say: string; app: Terminal; folder: string } | { kind: 'none'; why: string }

// A title match on a name this short, or all digits (tmux's default 0, 1),
// would hit almost any tab, so such a name is not looked for.
export const findable = (n: string) => n.length >= 3 && !/^[0-9]+$/.test(n)
const folderOf = (cwd: string) => cwd.replace(/\/+$/, '').split('/').pop() || cwd

// launcher: the absolute path of scripts/open-in-tab.sh. It and the two names
// it is given are held to plain characters, since Ghostty parses the command.
const PLAIN_PATH = /^\/[A-Za-z0-9_.@/-]+$/
export function openPlan(s: TabTarget, terminal: Terminal, launcher: string, clients: Record<string, Client>): OpenPlan {
  const newTab = (mode: 'attach' | 'tmux', target: string, say: string): OpenPlan => {
    if (!PLAIN_PATH.test(launcher)) return { kind: 'none', why: 'the plugin folder has a character a terminal command cannot carry' }
    const command = `/bin/bash ${launcher} ${mode} ${target}`
    const cwd = s.cwd.startsWith('/') ? s.cwd : '/'
    const info = infoOf(terminal)
    return { kind: 'new', say, app: terminal, folder: cwd, argv: [OSA, ...lines(info.open), ...info.openArgs(cwd, command)] }
  }
  // The session id's first 8 characters, when it is a plain id: a title that contains them is that session's.
  const sid = /^[0-9a-f]{8}/i.test(s.sessionId ?? '') ? (s.sessionId ?? '').slice(0, 8) : ''
  const focus = (app: Terminal, names: string[], cwd: string, tty: string, say: string, byId = '', before: string[][] = []): OpenPlan => {
    const info = infoOf(app)
    if (info.finds === 'tty') return tty ? { kind: 'focus', say, app, folder: cwd, before, argv: [OSA, ...lines(info.focus), `/dev/${tty}`] } : { kind: 'none', why: 'its terminal is not known' }
    const [a = '', b = ''] = names.filter(findable)
    if (!a && !cwd && !byId) return { kind: 'none', why: `its ${info.name} tab cannot be told apart by its title` }
    return { kind: 'focus', say, app, folder: cwd, before, argv: [OSA, ...lines(info.focus), a, b, cwd, 'focus', byId] }
  }
  if (s.where === 'tmux') {
    if (!TMUX_NAME.test(s.tmux)) return { kind: 'none', why: 'its tmux session has a name a command cannot carry' }
    const client = Object.hasOwn(clients, s.tmux) ? clients[s.tmux] : undefined
    if (client) {
      // Attached somewhere: that tab, when it is in an app this can drive.
      if (!isDriven(client.app)) return { kind: 'none', why: `its tmux session is attached in ${client.app || 'a terminal this cannot drive'}` }
      // Its title is the Dashboard's name once tmuxTitleArgvs ran, else tmux's session name.
      // The window first, then the session's own pane in it (a window can hold other Claude panes).
      const select = [tmuxSelectWindowArgv(s.tmux, s.window ?? ''), tmuxSelectPaneArgv(s.pane ?? '')].filter(a => a.length > 0)
      return focus(client.app, [s.label.trim(), s.tmux], '', client.tty, `the tab showing tmux session ${s.tmux}`, '', select)
    }
    return newTab('tmux', s.tmux, `tmux session ${s.tmux} in a new ${infoOf(terminal).opens}`)
  }
  if (s.where === 'bg') {
    if (!JOB_ID.test(s.jobId)) return { kind: 'none', why: 'it has no terminal and no background job id to attach to' }
    return newTab('attach', s.jobId, `${s.label} in a new ${infoOf(terminal).opens}`)
  }
  if (s.where !== 'tab' || !isDriven(s.app ?? '')) return { kind: 'none', why: s.app ? `it runs in ${s.app}, which this cannot drive` : `it is not in a ${supportedNames()} tab` }
  // The label only when the session has a name (then it is the name cleaned up); without one the label is
  // its folder or short id, which would match unrelated titles, so only the folder rule applies.
  const name = s.name.trim()
  return focus(s.app as Terminal, name ? [name, s.label.trim()] : [], s.cwd, s.tty, `the tab of ${s.label}`, sid)
}

// A new tab in a folder (panel contract 8, a tree node's "Open in terminal" button): the same launcher the Open button uses, in its `folder`
// mode, which changes to the folder and leaves a login shell. Both the folder and the launcher are held to plain characters, since Ghostty
// parses the command, and a folder with a space or a quote is refused rather than quoted around.
export function folderTabPlan(folder: string, terminal: Terminal, launcher: string): OpenPlan {
  if (!PLAIN_PATH.test(launcher)) return { kind: 'none', why: 'the plugin folder has a character a terminal command cannot carry' }
  if (!PLAIN_PATH.test(folder) || folder.split('/').includes('..') || folder.length > 1024) return { kind: 'none', why: 'that folder has a character a terminal command cannot carry' }
  const info = infoOf(terminal)
  return { kind: 'new', say: `${folderOf(folder)} in a new ${info.opens}`, app: terminal, folder, argv: [OSA, ...lines(info.open), ...info.openArgs(folder, `/bin/bash ${launcher} folder ${folder}`)] }
}

// tmux: its tab when one is attached, else a new one; the press finds out which.
export const openTabLabel = (where: string) => (where === 'bg' ? 'Open in a new tab' : where === 'tmux' ? 'Open its tmux tab' : 'Go to its tab')

// How the osascript run ended: it ran (an exit code), was still running at the
// timeout, or could not start. process.run rejects in both of the last two
// (mod-kit's gotchas), so register.tsx tells them apart by the time taken.
export type RunEnd = { exitCode: number; stdout: string; stderr: string } | 'late' | 'nostart'

// What to say after osascript ran: "ok", "folder" and "none" are the scripts' own answers.
// Only an Automation refusal (-1743, or -1744 when macOS cannot ask) sends the person to System Settings.
export function openResult(plan: { say: string; kind: 'focus' | 'new'; app: Terminal; folder: string }, run: RunEnd): { ok: boolean; text: string } {
  const app = appName(plan.app)
  if (run === 'late') return { ok: false, text: `${app} did not answer within 60 s (macOS may still be showing its permission prompt)` }
  if (run === 'nostart') return { ok: false, text: 'osascript could not start: this button works on macOS only' }
  const answer = run.stdout.trim()
  if (run.exitCode === 0 && answer === 'ok') return { ok: true, text: plan.kind === 'focus' ? `Went to ${plan.say}` : `Opened ${plan.say}` }
  if (run.exitCode === 0 && answer === 'folder') return { ok: true, text: `Went to the only ${app} tab in ${folderOf(plan.folder)}` }
  if (run.exitCode === 0 && answer === 'none') {
    const who = plan.say.replace(/^the tab (of|showing) /, '')
    return { ok: false, text: infoOf(plan.app).finds === 'title' ? `No ${app} tab found for ${who}: looked for its name, its session id and its folder in the tab titles. Rename the session (/rename) so its tab title carries the name` : `No ${app} tab found for ${who}` }
  }
  if (/-174[34]|not authori[sz]ed/i.test(run.stderr)) return { ok: false, text: `macOS refused. Allow the app running Claude Code to control ${app} in System Settings, Privacy & Security, Automation` }
  const num = /\((-?\d+)\)/.exec(run.stderr)?.[1]
  return { ok: false, text: `${app} could not do it${num ? ` (AppleScript error ${num})` : ''}` }
}

// The Reload plugins button (0.12.0): type /reload-plugins and Enter into another session's terminal, so
// it loads new plugin code without the person going to it. Only an idle session: in a busy one the text
// would queue behind its work, and in one waiting on a question it could answer it. The text is fixed in
// each script (and passed to tmux as a literal), never a value from a session record.
export const RELOAD_TEXT = '/reload-plugins'
// tmux list-panes -a: "<pane tty> <pane id>", so the keys go to the session's own pane (%12), not its tmux session's current one.
export const TMUX_PANE_IDS_ARGV = ['tmux', 'list-panes', '-a', '-F', '#{pane_tty} #{pane_id}']
export function parsePaneIds(stdout: string): Record<string, string> {
  const out = bare<string>()
  for (const line of stdout.split('\n')) {
    const m = /^\/dev\/(\S+)\s+(%\d+)$/.exec(line.trim())
    if (m) out[m[1] ?? ''] = m[2] ?? ''
  }
  return out
}
// The tmux runs: the text as literal keys (-l, so a word like Enter in it is not a key name), then Enter.
export function tmuxReloadArgvs(paneId: string): string[][] {
  if (!/^%\d+$/.test(paneId)) return []
  return [
    ['tmux', 'send-keys', '-t', paneId, '-l', RELOAD_TEXT],
    ['tmux', 'send-keys', '-t', paneId, 'Enter'],
  ]
}
// Reload all reads a screen before typing (T-12-20), and only reads it: one tmux call that prints the cursor
// ("#{cursor_x} #{cursor_y}", display-message -p) and then the visible rows (capture-pane -p) with their colour
// codes (-e), so a dim prompt suggestion can be told from typing (0.29.1). The ';' is its own argv item, which tmux
// takes as the separator between two commands, so cursor and rows are of the same moment. No -J: it joins wrapped
// rows, which moves every later row, and the cursor row is found by its index. And the Terminal AppleScript above.
// Neither sends a key. A pane id is held to %N, a device to /dev/<letters and digits>.
export function tmuxCaptureArgv(paneId: string): string[] {
  return /^%\d+$/.test(paneId) ? ['tmux', 'display-message', '-p', '-t', paneId, '#{cursor_x} #{cursor_y}', ';', 'capture-pane', '-e', '-p', '-t', paneId] : []
}
// Whether a pane is in a mode such as copy mode ("1"): keys sent to it would go to the mode, not to the session.
export function tmuxModeArgv(paneId: string): string[] {
  return /^%\d+$/.test(paneId) ? ['tmux', 'display-message', '-p', '-t', paneId, '#{pane_in_mode}'] : []
}
export function terminalReadArgv(device: string, app: Terminal = DEFAULT_TERMINAL): string[] {
  const script = infoOf(app).read
  return script.length > 0 && /^\/dev\/[A-Za-z0-9]{1,16}$/.test(device) ? [OSA, ...lines(script), device] : []
}
export type ReloadTarget = TabTarget & { status: string }
// `id` (0.46.0): a terminal found from the session's tty and then read and typed into by its stable id (Ghostty). The id
// is found at the press (register.tsx `findById`), so the plan carries the tty it is found from.
export type ReloadPlan = { kind: 'osa'; argv: string[]; say: string; app: Terminal } | { kind: 'tmux'; argvs: string[][]; say: string } | { kind: 'id'; app: Terminal; tty: string; say: string } | { kind: 'none'; why: string }

// Ghostty reload (0.46.0): the runs, all with fixed scripts (terminals.ts) and every value as argv.
// A title written to a tty with an OSC 2 sequence: output to the terminal's screen, never input to the session.
// A fixed shell line; the device and the title are its $1 and $2. Only /dev/ttysN, and a title of plain characters.
const TTY_DEVICE = /^\/dev\/ttys\d{1,4}$/
// eslint-disable-next-line no-control-regex
const TITLE_SAFE = /^[^\u0000-\u001f\u007f-\u009f]{0,200}$/
export function ttyTitleArgv(device: string, title: string): string[] {
  if (!TTY_DEVICE.test(device) || !TITLE_SAFE.test(title)) return []
  return ['/bin/sh', '-c', 'printf \'\\033]2;%s\\007\' "$2" > "$1"', 'sh', device, title]
}
// A terminal id as Ghostty gives it (a UUID); a marker the Dashboard made.
const TERM_ID = /^[A-Za-z0-9-]{1,64}$/
const MARKER = /^cc-dash-[0-9a-f]{6,32}$/
const byIdOf = (app: Terminal) => infoOf(app).byId
export const idTitlesArgv = (app: Terminal): string[] => {
  const s = byIdOf(app)
  return s ? [OSA, ...lines(s.titles)] : []
}
export function idFindArgv(app: Terminal, marker: string): string[] {
  const s = byIdOf(app)
  return s && MARKER.test(marker) ? [OSA, ...lines(s.find), marker] : []
}
export function idReadArgv(app: Terminal, id: string): string[] {
  const s = byIdOf(app)
  return s && TERM_ID.test(id) ? [OSA, ...lines(s.read), id] : []
}
// Only the fixed text, or Enter: no other key can be asked for.
export function idTypeArgv(app: Terminal, id: string, what: 'text' | 'enter'): string[] {
  const s = byIdOf(app)
  return s && TERM_ID.test(id) && (what === 'text' || what === 'enter') ? [OSA, ...lines(s.type), id, what] : []
}
// "<id><tab><title>" a line: id to title. A line without a tab, or with an id that is not one, is dropped.
export function parseTitles(stdout: string): Map<string, string> {
  const out = new Map<string, string>()
  for (const line of stdout.split('\n')) {
    const at = line.indexOf('\t')
    const id = at > 0 ? line.slice(0, at) : ''
    if (TERM_ID.test(id)) out.set(id, line.slice(at + 1))
  }
  return out
}
export const parseFound = (stdout: string): string[] => stdout.split('\n').map(l => l.trim()).filter(l => TERM_ID.test(l))
// The screen file's path from the read script's answer, or why there is none. Only a screen.txt in a folder of its own
// under the macOS per-user temporary folder (/var/folders/.../T/<random>/), and no '..': anything else is never read.
const SCREEN_FILE = /^(\/private)?\/var\/folders\/[A-Za-z0-9_+-]+\/[A-Za-z0-9_+-]+\/T\/[A-Za-z0-9_-]{8,64}\/screen\.txt$/
export const CLIPBOARD_WHY = 'your clipboard holds something other than text, which reading its screen would replace'
export function parseScreenFile(stdout: string): { path: string } | { why: string } {
  const answer = stdout.trim()
  if (answer === 'clipboard') return { why: CLIPBOARD_WHY }
  if (answer === 'none') return { why: 'its tab was not found when its screen was read' }
  const path = answer.startsWith('file:') ? answer.slice(5) : ''
  if (SCREEN_FILE.test(path)) return { path }
  return { why: loosePath(stdout) ? SCREEN_ODD : 'its screen could not be read' }
}
// A screen.txt path that is not in the strict shape (review of PR 708, nit 6): it is reported, never read, and removed only
// when its real path is a screen.txt exactly one folder under the real temp folder (both resolved with /bin/realpath).
export const SCREEN_ODD = 'its screen file was not where the Dashboard expects it, so it was not read'
export function loosePath(stdout: string): string {
  const answer = stdout.trim()
  const path = answer.startsWith('file:') ? answer.slice(5) : ''
  return path.startsWith('/') && path.endsWith('/screen.txt') && !/[\u0000-\u001f\u007f-\u009f]/.test(path) ? path : ''
}
export function looseScreenCleanup(realPath: string, realTmp: string): string[][] {
  const tmp = realTmp.replace(/\/+$/, '')
  if (!tmp.startsWith('/') || tmp.length < 2 || /[\u0000-\u001f\u007f-\u009f]/.test(realPath + tmp)) return []
  const m = /^(.*)\/([^/]+)\/screen\.txt$/.exec(realPath)
  if (!m || m[1] !== tmp || m[2] === '.' || m[2] === '..') return []
  return [['/bin/rm', '-f', '--', realPath], ['/bin/rmdir', '--', `${tmp}/${m[2]}`]]
}
// Removes the screen file Ghostty wrote, then the folder it was written in (rmdir: only when empty). Nothing else.
export function screenFileCleanup(path: string): string[][] {
  if (!SCREEN_FILE.test(path)) return []
  return [['/bin/rm', '-f', '--', path], ['/bin/rmdir', '--', path.slice(0, -'/screen.txt'.length)]]
}
export const screenFileArgv = (path: string): string[] => (SCREEN_FILE.test(path) ? ['/bin/cat', '--', path] : [])
// Which sessions get the button at all: a terminal it can type into. A background session has none.
export const canReload = (where: string) => where === 'tab' || where === 'tmux'
export function reloadPlan(s: ReloadTarget, paneIds: Record<string, string>): ReloadPlan {
  if (s.status === 'busy') return { kind: 'none', why: 'it is busy. Press again when it is idle' }
  if (s.status === 'shell') return { kind: 'none', why: 'it is running a command. Press again when it is idle' }
  if (s.status === 'waiting') return { kind: 'none', why: 'it is waiting for an answer, which typing could give. Answer it first' }
  if (s.status !== 'idle') return { kind: 'none', why: 'its state is not known, so it may not be ready for typing' }
  if (s.where === 'tmux') {
    const id = s.tty && Object.hasOwn(paneIds, s.tty) ? (paneIds[s.tty] ?? '') : ''
    const argvs = tmuxReloadArgvs(id)
    return argvs.length ? { kind: 'tmux', argvs, say: `tmux session ${s.tmux}` } : { kind: 'none', why: 'its tmux pane was not found' }
  }
  if (s.where !== 'tab' || !isDriven(s.app ?? '')) return { kind: 'none', why: s.where === 'bg' ? 'a background session has no terminal to type into. Open it in a tab first' : `it is not in a ${supportedNames()} tab` }
  const info = infoOf(s.app as Terminal)
  if (!s.tty) return { kind: 'none', why: 'its terminal is not known' }
  // 0.46.0: a terminal with no tty of its own (Ghostty) is found from the session's tty and typed into by its id, never by
  // a title: the title-found focus script no longer types at all.
  if (info.byId) return { kind: 'id', app: info.id, tty: s.tty, say: s.label }
  return { kind: 'osa', app: info.id, say: s.label, argv: [OSA, ...lines(info.focus), `/dev/${s.tty}`, 'reload'] }
}
// What to say after the typing ran; ok means the keys were sent, not that the reload finished.
export function reloadResult(plan: { kind: 'osa' | 'tmux' | 'id'; say: string; app?: Terminal }, run: RunEnd): { ok: boolean; text: string } {
  const sent = { ok: true, text: `Typed ${RELOAD_TEXT} into ${plan.say}` }
  if (plan.kind === 'tmux') return run !== 'late' && run !== 'nostart' && run.exitCode === 0 ? sent : { ok: false, text: `tmux could not type into ${plan.say}` }
  if (run !== 'late' && run !== 'nostart' && run.exitCode === 0 && run.stdout.trim() === 'ok') return sent
  if (plan.kind === 'id' && run !== 'late' && run !== 'nostart' && run.exitCode === 0 && run.stdout.trim() === 'none') return { ok: false, text: `Its ${appName(plan.app ?? FIRST_TERMINAL)} tab closed before ${RELOAD_TEXT} could be typed into ${plan.say}` }
  const app = plan.app ?? FIRST_TERMINAL
  const r = openResult({ say: `the tab of ${plan.say}`, kind: 'focus', app, folder: '' }, run)
  return { ok: false, text: r.text }
}

// Whether the session's prompt box can be read before typing (0.29.2): a tmux pane and a Terminal tab can (as Reload all
// reads them); a Ghostty tab is read by its terminal id since 0.46.0 ('byId'). A background session has no terminal at all.
export type Readable = 'tmux' | 'terminal' | 'byId' | ''
export const screenReadable = (where: string, app: string): Readable => (where === 'tmux' ? 'tmux' : where === 'tab' && terminalOf(app)?.byId ? 'byId' : where === 'tab' && terminalOf(app)?.readable ? 'terminal' : '')
// What the confirm step says before anything is typed. Where the box is read first, nothing is typed unless it is empty (or,
// in tmux and Ghostty, holds only a suggestion: a Terminal read has no colour codes, so a suggestion there reads as text and
// is skipped). A Ghostty tab (0.46.0) says what is checked and what is not: it is found by its terminal, its box is read
// for colour but with no cursor, Enter waits until the box holds exactly the text, and the clipboard is borrowed.
export const reloadAsk = (label: string, readable: Readable = '') =>
  readable === 'tmux'
    ? `Type ${RELOAD_TEXT} and Enter into ${label}? Its prompt box is read first and nothing is typed unless it is empty or holds only a suggestion`
    : readable === 'terminal'
      ? `Type ${RELOAD_TEXT} and Enter into ${label}? Its prompt box is read first and nothing is typed unless it is empty`
      : readable === 'byId'
        ? `Type ${RELOAD_TEXT} and Enter into ${label}? Its tab is found by its terminal, not its title, and its prompt box is read first: nothing is typed unless it is empty or holds only a dim suggestion, and Enter waits until the box holds exactly ${RELOAD_TEXT}. Not checked: where the cursor is. Reading borrows your clipboard and puts your text back; it is skipped if the clipboard holds anything but text`
        : `Type ${RELOAD_TEXT} and Enter into ${label}? Anything already in its prompt box is sent with it`
// Decision 5 (review 2026-12-07) with the setting the owner asked for on 7 Dec 2026: typing into other sessions is opt in, off
// by default. Off, Reload plugins copies the command and goes to the tab instead, and Reload all types nothing.
export const TYPING_OFF_COPIED = (label: string) => `Copied ${RELOAD_TEXT}: paste it into ${label} and press Enter. To have it typed for you, turn on Type into other sessions in the Config panel`
// The copy worked but the tab was not brought forward (review of PR 708): no "paste it into X", since X is not in front.
export const TYPING_OFF_NO_TAB = (why: string) => `Copied ${RELOAD_TEXT}, but its tab was not found: ${why}`
// Another read held the screen lock (review of PR 708): reading would have borrowed the clipboard at the same moment.
export const SCREEN_BUSY = 'another Dashboard was reading a screen, so it was not checked. Press again in a moment'
export const TYPING_OFF_ONE = 'Typing into other sessions is off, so nothing was typed. Turn on Type into other sessions in the Config panel'
export const TYPING_OFF_ALL =`Typing into other sessions is off, so Reload all typed nothing. Turn on Type into other sessions in the Config panel, or run ${RELOAD_TEXT} in each session`
