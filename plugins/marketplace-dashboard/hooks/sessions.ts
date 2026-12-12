import { cellWidth, clipCells } from './layout'
import { clipMiddle } from './tree-list'
// The active-sessions sidebar's plain logic (session views,
// 2026-11-14). Claude Code keeps one record per running session in
// <config dir>/sessions/<pid>.json; a record whose process is gone is stale.
// No engine here; register.tsx lists the folder and asks ps which pids live.

export type SessionRecord = {
  pid: number
  sessionId: string
  name: string
  cwd: string
  kind: string
  status: string
  startedAt: number
  // When the record's own process started, in ms (Claude Code's `procStart`, local time); 0 when absent or unreadable.
  procStart: number
  updatedAt: number
  // A background session's job id, as `claude attach` takes it; '' for any other.
  jobId: string
}

// One record, or undefined for anything that is not one (a .key file, bad JSON,
// a record with no pid or session id).
// A background job id, as `claude attach` takes it: it starts with a letter or digit, so it is never an option.
export const JOB_ID = /^[A-Za-z0-9][A-Za-z0-9_-]{0,63}$/

// Claude Code's `procStart`, the process's start as `ps -o lstart` gives it in the C locale (`Mon Dec  7 23:35:53
// 2026`, local time): ms, or 0 for anything else (another locale, a missing field), which is then no evidence.
const MONTHS = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec']
export function parseProcStart(text: string): number {
  const m = /^[A-Z][a-z]{2} ([A-Z][a-z]{2}) +(\d{1,2}) (\d{2}):(\d{2}):(\d{2}) (\d{4})$/.exec(text.trim())
  const mon = m ? MONTHS.indexOf(m[1] ?? '') : -1
  if (!m || mon < 0) return 0
  const ms = new Date(Number(m[6]), mon, Number(m[2]), Number(m[3]), Number(m[4]), Number(m[5])).getTime()
  return Number.isFinite(ms) && ms > 0 ? ms : 0
}

export function parseSessionRecord(text: string): SessionRecord | undefined {
  let raw: unknown
  try {
    raw = JSON.parse(text)
  } catch {
    return undefined
  }
  if (!raw || typeof raw !== 'object') return undefined
  const r = raw as Record<string, unknown>
  const pid = typeof r.pid === 'number' && Number.isInteger(r.pid) && r.pid > 0 ? r.pid : undefined
  const sessionId = typeof r.sessionId === 'string' && /^[0-9a-f-]{8,}$/i.test(r.sessionId) ? r.sessionId : undefined
  if (!pid || !sessionId) return undefined
  const str = (v: unknown) => (typeof v === 'string' ? v : '')
  return {
    pid,
    sessionId,
    name: str(r.name),
    cwd: str(r.cwd),
    kind: str(r.kind),
    status: str(r.status),
    startedAt: typeof r.startedAt === 'number' ? r.startedAt : 0,
    procStart: parseProcStart(str(r.procStart)),
    updatedAt: typeof r.updatedAt === 'number' ? r.updatedAt : 0,
    jobId: typeof r.jobId === 'string' && JOB_ID.test(r.jobId) ? r.jobId : '',
  }
}

// The record files: <pid>.json only.
export const isRecordFile = (name: string) => /^\d+\.json$/.test(name)

// One ps call for every pid, with each process's command name; argv only,
// never a shell. A record's pid can be reused by another program after a crash,
// so a pid counts as a live session only when its command is Claude Code
// (`claude`, or `node` for an npm install).
// etime (how long each process has run, `[[dd-]hh:]mm:ss`) is locale-free, unlike lstart; see reusedPids.
export const psArgv = (pids: number[]) => ['ps', '-o', 'pid=,tty=,etime=,comm=', '-p', pids.join(',')]
const isClaude = (comm: string) => {
  const base = comm.trim().split('/').pop()?.toLowerCase() ?? ''
  return base.startsWith('claude') || base === 'node'
}
// One ps line: pid, tty, an optional run time, then the command. A line with no run time still parses.
const PS_LINE = /^\s*(\d+)\s+(\S+)\s+(?:((?:\d+-)?(?:\d+:)?\d+:\d+)\s+)?(.+)$/
export function parsePs(stdout: string): Set<number> {
  const out = new Set<number>()
  for (const line of stdout.split('\n')) {
    const m = PS_LINE.exec(line)
    const n = Number(m?.[1])
    if (m && Number.isInteger(n) && n > 0 && isClaude(m[4] ?? '')) out.add(n)
  }
  return out
}
// When each listed process started, in ms, from its run time and `now`; a line with no run time has none.
export function parsePsStarts(stdout: string, now: number): Record<number, number> {
  const out: Record<number, number> = {}
  for (const line of stdout.split('\n')) {
    const m = PS_LINE.exec(line)
    const e = m?.[3]
    if (!m || !e) continue
    const [days, clock] = e.includes('-') ? [Number(e.split('-')[0]), e.split('-')[1] ?? ''] : [0, e]
    const parts = clock.split(':').map(Number)
    while (parts.length < 3) parts.unshift(0)
    const secs = days * 86_400 + (parts[0] ?? 0) * 3600 + (parts[1] ?? 0) * 60 + (parts[2] ?? 0)
    if (Number.isFinite(secs)) out[Number(m[1])] = now - secs * 1000
  }
  return out
}
// Pids that are not their record's process (review 2026-12-07): the old session ended and the system gave its pid to
// a new Claude process, so the record is stale, not live. Never judged on startedAt (code review, PR 704): that is
// the session's start, rewritten by /clear and an in-process /resume and up to 15 hours after the process began.
// The test is the record's own `procStart`, the start of the process that wrote it, against ps's run time: seen on
// 2.1.339 (2026-12-07) within a second of ps for all 16 live sessions, and a headless `--resume` or `--continue`
// writes a new record for its new pid with its own procStart. A record with no readable procStart, or a pid with no
// run time, is never called reused. REUSE_SLACK_MS covers both clocks' one-second steps and the time ps took.
export const REUSE_SLACK_MS = 5_000
export function reusedPids(records: Pick<SessionRecord, 'pid' | 'procStart'>[], starts: Record<number, number>): Set<number> {
  const out = new Set<number>()
  for (const r of records) {
    const began = starts[r.pid]
    if (r.procStart > 0 && began !== undefined && Math.abs(began - r.procStart) > REUSE_SLACK_MS) out.add(r.pid)
  }
  return out
}
// Each live pid's terminal (ttys018), or '' for a process with none (ps prints ??).
export function parsePsTty(stdout: string): Record<number, string> {
  const out: Record<number, string> = {}
  for (const line of stdout.split('\n')) {
    const m = PS_LINE.exec(line)
    if (m) out[Number(m[1])] = /^[A-Za-z0-9]+$/.test(m[2] ?? '') ? (m[2] ?? '') : ''
  }
  return out
}

// The status line's short id: sid: and the first 8 characters (statusline.sh).
export const shortId = (sessionId: string) => sessionId.slice(0, 8)

// reload: why the session needs a plugin reload, or '' (filled in by the host).
// tty, where and tmux say where it lives (filled in by the host): its terminal, 'tab' | 'tmux' | 'bg', and the tmux session.
export type SidebarSession = SessionRecord & { short: string; label: string; isThis: boolean; folder: string; repo: string; reload: string; behind?: string[]; tty?: string; where?: string; tmux?: string; app?: string }

// The name as the status line and /rename show it. An old rename bug left
// " (Recommended)" and a trailing " · <short id>" in some names; neither is
// part of the name, so neither is shown twice.
export function cleanName(name: string, short: string): string {
  let n = name.replace(/\s*\(Recommended\)/gi, '').trim()
  const tail = ` · ${short}`
  if (n.endsWith(tail)) n = n.slice(0, -tail.length).trim()
  return n
}

// The name a session should be renamed to when its raw name still carries the rename bug's leftover
// "(Recommended)" (T-12-06), or '' for none. Claude Code titles its tab from the raw name, so the tab shows
// the leftover until the session is renamed. Only "(Recommended)" counts: the hook that applies renames adds
// " · <short id>" to every name it applies, so a name ending that way is already tidy (code review, PR 136),
// and a name that is nothing but the leftover is left alone rather than renamed after its folder.
export function tidyName(s: { name: string; short: string }): string {
  if (!/\(Recommended\)/i.test(s.name)) return ''
  const n = cleanName(s.name, s.short).replace(/^·\s*/, '').trim()
  return n === s.short ? '' : n
}

// Where a session runs, short for a row (2026-11-26): ~ for the home folder, then the folder with its parent, never the
// full path. A worktree under <repo>/.claude/worktrees/<name> reads "<repo> · <name>". '' for no cwd.
export function repoLabel(cwd: string, home: string): string {
  const clean = cwd.replace(/\/+$/, '')
  if (!cwd) return ''
  const parts = clean.split('/').filter(Boolean)
  const h = home.replace(/\/+$/, '')
  // The first .claude/worktrees pair names the worktree; the folder above .claude is its repo. Claude Code's own
  // ~/.claude/worktrees has the home folder above .claude, which is not a repo, so it falls through.
  const wt = parts.findIndex((x, i) => x === '.claude' && parts[i + 1] === 'worktrees' && Boolean(parts[i + 2]))
  if (wt >= 1 && `/${parts.slice(0, wt).join('/')}` !== h) return `${parts[wt - 1]} · ${parts[wt + 2]}`
  if (h && clean === h) return '~'
  if (h && clean.startsWith(`${h}/`)) {
    const rel = clean.slice(h.length + 1).split('/')
    return rel.length <= 2 ? `~/${rel.join('/')}` : `~/…/${rel.slice(-2).join('/')}`
  }
  if (parts.length === 0) return '/'
  return parts.length <= 2 ? `/${parts.join('/')}` : `…/${parts.slice(-2).join('/')}`
}

const folderOf = (cwd: string) => cwd.replace(/\/+$/, '').split('/').pop() ?? ''

// Live sessions, this one first, then waiting on the person, then busy, then the rest, then the newest update.
// Waiting ranks above busy (review 2026-12-07): ranked with idle, an old waiting session fell behind the 12-row cut.
export function sidebarSessions(records: SessionRecord[], alive: Set<number>, thisSession: string, home = ''): SidebarSession[] {
  const seen = new Set<string>()
  const live = records.filter(r => alive.has(r.pid)).filter(r => (seen.has(r.sessionId) ? false : (seen.add(r.sessionId), true)))
  const rank = (r: SessionRecord) => (r.sessionId === thisSession ? 0 : r.status === 'waiting' ? 1 : isBusy(r.status) ? 2 : 3)
  return live
    .sort((a, b) => rank(a) - rank(b) || b.updatedAt - a.updatedAt || a.pid - b.pid)
    .map(r => {
      const short = shortId(r.sessionId)
      const name = cleanName(r.name, short)
      return { ...r, short, label: name || folderOf(r.cwd) || short, isThis: r.sessionId === thisSession, folder: folderOf(r.cwd), repo: home ? repoLabel(r.cwd, home) : '', reload: '' }
    })
}

// One sidebar row: the name, then sid:<short> as the status line shows it.
export function sessionLine(s: SidebarSession): { name: string; detail: string } {
  const bits = [`sid:${s.short}`]
  if (s.status) bits.push(stateWord(s.status))
  if (s.kind && s.kind !== 'interactive') bits.push(s.kind)
  if (s.isThis) bits.push('this session')
  if (s.reload) bits.push('needs reload')
  return { name: s.label, detail: bits.join(' · ') }
}

// One line a session, whatever the width, as a table: every name cut or
// padded to one width, then the id (as the status line's sid: shows it) and
// the state. A session that needs a reload carries a mark, not words, so the
// row stays short. `tone` says how to colour the state.
export const SESSIONS_SHOWN = 12
// The reload mark's column (↻9! at most: the table starts at column 4, the house column for detail) and the key for it, drawn on the
// help line only while a mark is drawn.
export const MARK_W = 3
export const BEHIND_KEY = '↻N: N plugins updated since it loaded (+ 10 or more, ! Dashboard or mod-kit)'
export type SessionRow = { name: string; tail: string; tone: 'busy' | 'waiting' | 'idle' }
// Claude Code documents three states: busy, waiting and idle. A newer build also writes "shell" while a session runs a shell
// command (a live capture, 2026-12-08). The pane draws it as "command", in the busy tone, and counts and
// ranks it as busy; a state it has never heard of is drawn as it came, in the quiet tone.
export const isBusy = (status: string) => status === 'busy' || status === 'shell'
const STATE_WORD: Record<string, string> = { shell: 'command' }
export const stateWord = (status: string) => STATE_WORD[status] ?? (status || 'unknown')
// The last column says where it lives: tab, tmux or bg (no terminal: a background session). This session's row
// shows its real state and carries (you) in that column (review 2026-12-07: bold alone read as a header row).
const STATE_W = 8
const whereOf = (s: SidebarSession) => [s.where || s.app || (s.kind && s.kind !== 'interactive' ? s.kind : ''), s.isThis ? '(you)' : ''].filter(Boolean).join(' ')
const tailOf = (s: SidebarSession) => [s.short, stateWord(s.status).padEnd(STATE_W), whereOf(s)].join('  ').trimEnd()
// The repo is the first column after the name, cut in the middle (so its last folder stays) to REPO_MAX, and dropped
// when the name would get less than NAME_PREF (or its longest label, when shorter): a name is what tells two rows
// apart, so the folder gives way first (review 2026-12-07). A session with no repo keeps its blank cell so the id
// column stays aligned.
const REPO_MAX = 28
const NAME_MIN = 8
const NAME_PREF = 20
const REPO_MIN = 12
// Measured and cut in screen columns (wide characters count 2), as the rest of the dashboard does.
const padCells = (s: string, w: number) => s + ' '.repeat(Math.max(0, w - cellWidth(s)))
const cut = (s: string, w: number) => clipCells(s, Math.max(1, w))

// Every visible name different (review 2026-12-07: two rows read 'long-na…'). First cut on the right; where two cut
// names read the same, cut those in the middle so the part that differs (-b6, -08) stays; where they still read the
// same (two unnamed sessions in one folder), add the 8-character id.
function uniqueNames(list: SidebarSession[], w: number): string[] {
  const dupes = (names: string[]) => {
    const seen = new Map<string, number>()
    for (const n of names) seen.set(n, (seen.get(n) ?? 0) + 1)
    return (n: string) => (seen.get(n) ?? 0) > 1
  }
  let names = list.map(s => cut(s.label, w))
  let clash = dupes(names)
  names = names.map((n, i) => (clash(n) ? clipMiddle(list[i]?.label ?? n, w) : n))
  clash = dupes(names)
  return names.map((n, i) => {
    if (!clash(n)) return n
    const s = list[i] as SidebarSession
    if (w < 10) return cut(s.short, w)
    return `${cut(s.label, w - 9)} ${s.short}`
  })
}

export type SessionTable = { header: string; rows: SessionRow[] }
// The rows and a header whose labels sit over their columns (Session, Folder when shown, Id, State, Where when any
// row has one). `width` is the room for the name, two spaces and the tail.
export function sessionTable(list: SidebarSession[], width: number): SessionTable {
  const tails = list.map(tailOf)
  const baseW = Math.max(0, ...tails.map(cellWidth))
  const repoOf = (s: SidebarSession) => s.repo ?? ''   // a list kept from before this field existed has none
  const labelsW = Math.max(0, ...list.map(s => cellWidth(s.label)))
  const wantW = Math.min(REPO_MAX, Math.max(0, ...list.map(s => cellWidth(repoOf(s)))))
  const roomW = width - Math.max(NAME_MIN, Math.min(labelsW, NAME_PREF)) - 2 - baseW - 2
  const repoW = wantW > 0 && roomW >= Math.min(wantW, REPO_MIN) ? Math.min(wantW, roomW) : 0
  const full = list.map((s, i) => (repoW ? `${padCells(clipMiddle(repoOf(s), repoW), repoW)}  ${tails[i] ?? ''}` : (tails[i] ?? '')))
  const tailW = Math.max(0, ...full.map(cellWidth))
  const nameW = Math.max(NAME_MIN, Math.min(labelsW, width - tailW - 2))
  const names = uniqueNames(list, nameW)
  const rows = list.map((s, i) => ({
    name: padCells(names[i] ?? '', nameW),
    tail: full[i] ?? '',
    tone: (isBusy(s.status) ? 'busy' : s.status === 'waiting' ? 'waiting' : 'idle') as SessionRow['tone'],
  }))
  const anyWhere = list.some(s => whereOf(s) !== '')
  const header = [
    padCells(cut('Session', nameW), nameW),
    ...(repoW ? [padCells(cut('Folder', repoW), repoW)] : []),
    'Id'.padEnd(8),
    anyWhere ? 'State'.padEnd(STATE_W) : 'State',
    ...(anyWhere ? ['Where'] : []),
  ].join('  ').trimEnd()
  return { header, rows }
}
export function sessionRows(list: SidebarSession[], width: number): SessionRow[] {
  return sessionTable(list, width).rows
}
// The rows to draw: all of them, or the first few (this session, then waiting, then busy, then newest) and how many are left out.
export function sessionsShown<T>(list: T[], all: boolean): { shown: T[]; hidden: number } {
  if (all || list.length <= SESSIONS_SHOWN) return { shown: list, hidden: 0 }
  return { shown: list.slice(0, SESSIONS_SHOWN), hidden: list.length - SESSIONS_SHOWN }
}
