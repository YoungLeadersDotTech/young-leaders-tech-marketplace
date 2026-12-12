import { expect, test } from 'claude-code/testing'

import { cleanName, isRecordFile, repoLabel, tidyName, parsePs, parsePsStarts, parsePsTty, parseSessionRecord, psArgv, reusedPids, sessionLine, sessionRows, sessionTable, sessionsShown, stateWord, sidebarSessions } from '../hooks/sessions'
import { cellWidth } from '../hooks/layout'

// The sessions sidebar (2026-11-14): Claude Code's <config>/sessions/<pid>.json
// records, kept only while their process runs, named as the status line shows.

const rec = (pid: number, sessionId: string, extra: Record<string, unknown> = {}) =>
  JSON.stringify({ pid, sessionId, cwd: '/Users/x/Projects/home-market', kind: 'interactive', name: 'home-market-3f', status: 'idle', updatedAt: 100, ...extra })

test('a record needs a pid and a session id; anything else is not one', () => {
  expect(parseSessionRecord(rec(25859, '031824fc-6419-4c50-bb0b-1428643bbe75'))?.pid).toBe(25859)
  expect(parseSessionRecord('not json')).toBeUndefined()
  expect(parseSessionRecord('{"pid":"1","sessionId":"031824fc"}')).toBeUndefined()
  expect(parseSessionRecord('{"pid":1,"sessionId":"../../etc"}')).toBeUndefined()
  expect(parseSessionRecord('null')).toBeUndefined()
})

test('only <pid>.json files are records, never the .key files beside them', () => {
  expect(isRecordFile('25859.json')).toBe(true)
  expect(isRecordFile('25859.abc.key')).toBe(false)
  expect(isRecordFile('notes.json')).toBe(false)
})

test('ps is asked once for every pid, as argv, and only Claude Code processes count as live', () => {
  expect(psArgv([1, 22])).toEqual(['ps', '-o', 'pid=,tty=,etime=,comm=', '-p', '1,22'])
  expect([...parsePs('  1 ttys001 claude\n 22 ?? /usr/local/bin/node\n\nzz\n')]).toEqual([1, 22])
  // A pid reused by another program after a crash is not a session.
  expect([...parsePs(' 33 ?? /Applications/Safari.app/Contents/MacOS/Safari\n 44 ttys004 claude bg-spare\n')]).toEqual([44])
})

test('a gone process is dropped; this session first, then busy, then the newest', () => {
  const records = [
    parseSessionRecord(rec(1, 'aaaaaaaa-1', { updatedAt: 300 })),
    parseSessionRecord(rec(2, 'bbbbbbbb-2', { status: 'busy', updatedAt: 50 })),
    parseSessionRecord(rec(3, 'cccccccc-3', { updatedAt: 999 })),
    parseSessionRecord(rec(4, 'dddddddd-4', { updatedAt: 10 })),
  ].filter(r => r !== undefined)
  const list = sidebarSessions(records, new Set([1, 2, 4]), 'dddddddd-4')
  expect(list.map(s => s.pid)).toEqual([4, 2, 1])
  expect(list[0]?.isThis).toBe(true)
})

test('the short id is the status line sid: (first 8), and the name is shown without a rename leftover', () => {
  const r = parseSessionRecord(rec(27020, '822bc062-378a-4fc1', { name: 'worktree-only-autocommit-safety-822bc062 (Recommended) · 822bc062', kind: 'bg', status: 'busy' }))
  const [s] = sidebarSessions(r ? [r] : [], new Set([27020]), 'other')
  expect(s?.short).toBe('822bc062')
  expect(s?.label).toBe('worktree-only-autocommit-safety-822bc062')
  expect(sessionLine(s!)).toEqual({ name: 'worktree-only-autocommit-safety-822bc062', detail: 'sid:822bc062 · busy · bg' })
})

test('a session with no name falls back to its folder, and one record per session id', () => {
  const a = parseSessionRecord(rec(5, 'eeeeeeee-5', { name: '' }))
  const b = parseSessionRecord(rec(6, 'eeeeeeee-5', { name: '' }))
  const list = sidebarSessions([a!, b!], new Set([5, 6]), 'x')
  expect(list.length).toBe(1)
  expect(list[0]?.label).toBe('home-market')
  expect(cleanName('plain', 'abc')).toBe('plain')
})

test('sessions are one row each at any width, as a table: names cut or padded to one width, never the id or state', () => {
  const a = parseSessionRecord(rec(27020, '822bc062-378a-4fc1', { name: 'worktree-only-autocommit-safety-822bc062', kind: 'bg', status: 'waiting' }))
  const b = parseSessionRecord(rec(27021, 'aaaabbbb-378a-4fc1', { name: 'sat-d3', status: 'busy' }))
  const list = sidebarSessions([a!, b!], new Set([27020, 27021]), 'aaaabbbb-378a-4fc1')
  const rows = sessionRows(list, 41)
  expect(rows.map(r => r.tail)).toEqual(['aaaabbbb  busy      (you)', '822bc062  waiting   bg'])
  expect(rows[1]?.tone).toBe('waiting')
  expect(rows[1]?.name.endsWith('…')).toBe(true)
  expect(rows[0]?.name.length).toBe(rows[1]?.name.length)
  for (const r of rows) expect(r.name.length + 1 + r.tail.length).toBeLessThanOrEqual(41)
  expect(sessionRows(list, 120)[1]?.name).toBe('worktree-only-autocommit-safety-822bc062')
})

test('a long list shows its first 12 and counts the rest; all shows every one', () => {
  const list = Array.from({ length: 20 }, (_, i) => i)
  expect(sessionsShown(list, false)).toEqual({ shown: list.slice(0, 12), hidden: 8 })
  expect(sessionsShown(list, true).hidden).toBe(0)
  expect(sessionsShown(list.slice(0, 12), false).hidden).toBe(0)
})

test('ps also gives each pid its terminal, and none for a process without one', () => {
  expect(parsePsTty('  1 ttys001 claude\n 22 ?? /usr/local/bin/node\n')).toEqual({ 1: 'ttys001', 22: '' })
})

test('a record keeps a plain background job id and drops any other', () => {
  expect(parseSessionRecord(rec(1, 'aaaaaaaa-1', { jobId: 'ab12cd34' }))?.jobId).toBe('ab12cd34')
  expect(parseSessionRecord(rec(1, 'aaaaaaaa-1', { jobId: 'x; rm -rf /' }))?.jobId).toBe('')
  expect(parseSessionRecord(rec(1, 'aaaaaaaa-1'))?.jobId).toBe('')
})

test('only a name with the rename leftover is tidied, and a tidy name stays tidy once helper-plugin applies it', () => {
  expect(tidyName({ name: 'checkout-health (Recommended) · 822bc062', short: '822bc062' })).toBe('checkout-health')
  expect(tidyName({ name: 'career-coach-683d374e (Recommended) · 683d374e', short: '683d374e' })).toBe('career-coach-683d374e')
  // helper-plugin's apply hook adds " · <short id>" to every name: that is already tidy, so it never fires again.
  expect(tidyName({ name: 'checkout-health · 822bc062', short: '822bc062' })).toBe('')
  expect(tidyName({ name: 'main work', short: '2701131c' })).toBe('')
  // A name that is nothing but the leftover is left alone, not renamed after its folder.
  expect(tidyName({ name: '(Recommended) · 1a2b3c4d', short: '1a2b3c4d' })).toBe('')
})

// Each session's repo next to its name (2026-11-26): from the record's cwd, ~ for home, the folder and its parent.
const HOME = '/Users/sam'

test('a repo under ~/Projects shows ~ and the folder with its parent', () => {
  expect(repoLabel('/Users/sam/Projects/Harbor-Bank', HOME)).toBe('~/Projects/Harbor-Bank')
  expect(repoLabel('/Users/sam/Projects/Harbor-Bank/', HOME)).toBe('~/Projects/Harbor-Bank')
})

test('a repo directly in the home folder shows ~ and its name, and the home folder itself is ~', () => {
  expect(repoLabel('/Users/sam/notes-repo', HOME)).toBe('~/notes-repo')
  expect(repoLabel('/Users/sam', HOME)).toBe('~')
})

test('a worktree under <repo>/.claude/worktrees/<name> shows <repo> · <name>, even from a folder inside it', () => {
  expect(repoLabel('/Users/sam/Projects/blue-river-capital-ltd/.claude/worktrees/open-banking', HOME)).toBe('blue-river-capital-ltd · open-banking')
  expect(repoLabel('/Users/sam/Projects/blue-river-capital-ltd/.claude/worktrees/open-banking/plugins/x', HOME)).toBe('blue-river-capital-ltd · open-banking')
})

test('a deeper folder keeps only its parent and itself, never the full path', () => {
  expect(repoLabel('/Users/sam/Projects/Harbor-Bank/plugins/board-plugin', HOME)).toBe('~/…/plugins/board-plugin')
})

test('a path outside ~ never shows the full absolute path', () => {
  expect(repoLabel('/private/tmp/claude-501/scratch', HOME)).toBe('…/claude-501/scratch')
  expect(repoLabel('/opt/tool', HOME)).toBe('/opt/tool')
  expect(repoLabel('/tmp', HOME)).toBe('/tmp')
  expect(repoLabel('/', HOME)).toBe('/')
})

test('a missing cwd has no repo, and a path that only starts like home is not under it', () => {
  expect(repoLabel('', HOME)).toBe('')
  expect(repoLabel('/Users/samx/Projects/a', HOME)).toBe('…/Projects/a')
  expect(repoLabel('/Users/sam/Projects/a', '')).toBe('…/Projects/a')
})

test('the repo is a column right after the name, cut to fit, and left out where the row has no room', () => {
  const a = parseSessionRecord(rec(1, 'aaaaaaaa-1', { name: 'sat-d2', cwd: '/Users/sam/Projects/blue-river-capital-ltd/.claude/worktrees/open-banking', status: 'busy' }))
  const b = parseSessionRecord(rec(2, 'bbbbbbbb-2', { name: 'main work', cwd: '/Users/sam/notes-repo' }))
  const c = parseSessionRecord(rec(3, 'cccccccc-3', { name: 'no-cwd', cwd: '' }))
  const list = sidebarSessions([a!, b!, c!], new Set([1, 2, 3]), 'x', HOME)
  expect(list.map(s => s.repo)).toEqual(['blue-river-capital-ltd · open-banking', '~/notes-repo', ''])
  const wide = sessionRows(list, 100)
  // Cut in the middle, so the worktree's own name (its last folder) stays (review 2026-12-07).
  expect(wide[0]?.tail.startsWith('blue-river-capi…open-banking  aaaaaaaa')).toBe(true)
  expect(wide[1]?.tail.startsWith('~/notes-repo'.padEnd(wide[0]!.tail.indexOf('  aaaaaaaa')))).toBe(true)
  // A session with no cwd leaves its repo cell blank, so the id column stays aligned.
  expect(wide[2]?.tail.indexOf('cccccccc')).toBe(wide[0]?.tail.indexOf('aaaaaaaa'))
  // Cut on the right to a short column, with an ellipsis, never wider than the row allows.
  const narrow = sessionRows(list, 60)
  for (const r of narrow) expect(r.name.length + 1 + r.tail.length).toBeLessThanOrEqual(60)
  expect(narrow[0]?.tail.includes('…')).toBe(true)
  // Too narrow for a useful repo: the old row, name and id first.
  expect(sessionRows(list, 36).map(r => r.tail)).toEqual(['aaaaaaaa  busy', 'bbbbbbbb  idle', 'cccccccc  idle'].map(s => s))
})

test('without a home folder no repo is added, so the existing rows are unchanged', () => {
  const a = parseSessionRecord(rec(1, 'aaaaaaaa-1'))
  expect(sidebarSessions([a!], new Set([1]), 'x')[0]?.repo).toBe('')
})

// Review round (#552).
test('Claude Code\'s own ~/.claude/worktrees/<name> is not read as <username> · <name>', () => {
  expect(repoLabel('/Users/sam/.claude/worktrees/foo', HOME)).toBe('~/…/worktrees/foo')
})

test('the first .claude/worktrees pair names the worktree, even when a deeper folder is also called worktrees', () => {
  expect(repoLabel('/Users/sam/Projects/repo/.claude/worktrees/wt1/docs/worktrees/x', HOME)).toBe('repo · wt1')
})

test('a session list from before the update, with no repo on its rows, still draws', () => {
  const a = parseSessionRecord(rec(1, 'aaaaaaaa-1'))
  const [s] = sidebarSessions([a!], new Set([1]), 'x', HOME)
  const old = { ...s!, repo: undefined } as unknown as typeof s
  expect(() => sessionRows([old!], 80)).not.toThrow()
  expect(sessionRows([old!], 80)[0]?.tail).toBe('aaaaaaaa  idle')
})

test('a short repo is kept where it fits, even when the row has little room', () => {
  const a = parseSessionRecord(rec(1, 'aaaaaaaa-1', { name: 'sat', cwd: '/Users/sam/a' }))
  const list = sidebarSessions([a!], new Set([1]), 'x', HOME)
  expect(sessionRows(list, 38)[0]?.tail.startsWith('~/a')).toBe(true)
})

test('the repo cell is measured in screen columns, so wide characters never push the row past its width', () => {
  const a = parseSessionRecord(rec(1, 'aaaaaaaa-1', { name: 'sat', cwd: '/Users/sam/日本語日本語日本語日本語日本語日本語' }))
  const b = parseSessionRecord(rec(2, 'bbbbbbbb-2', { name: 'sat2', cwd: '/Users/sam/Projects/x' }))
  const list = sidebarSessions([a!, b!], new Set([1, 2]), 'x', HOME)
  const rows = sessionRows(list, 60)
  const cells = (s: string) => [...s].reduce((n, ch) => n + ((ch.codePointAt(0) ?? 0) >= 0x1100 && (ch.codePointAt(0) ?? 0) < 0x1fffff ? 2 : 1), 0)
  for (const r of rows) expect(cells(r.name) + 1 + cells(r.tail)).toBeLessThanOrEqual(60)
  expect(rows[0]?.tail.indexOf('aaaaaaaa')).toBeGreaterThan(0)
})

// Review 2026-12-07 (all 12 evaluators): at 150 and 120 columns names were cut to 8 characters, so two
// rows read 'long-na…' and two 'team-ag…'. An anonymised copy of the 17-session capture.
const NOW = 2_000_000_000_000
const LONG_NAMES: Array<[string, string, string, string]> = [
  // name, status, cwd under HOME, session id
  ['home-market-b6', 'busy', 'Projects/home-market/.claude/worktrees/b6', 'd4a5f9af-0001'],
  ['home-market-08', 'busy', 'Projects/home-market', 'b23f04ad-0002'],
  ['home', 'idle', 'Projects/jc', 'e610f34f-0003'],
  ['marketplace-dashboard-fixes', 'idle', 'Projects/home-market', '031824fc-0004'],
  ['Board-saturday', 'shell', 'Projects/home-market', '2701131c-0005'],
  ['sat-d2', 'idle', 'Projects/home-market', 'c4fb1d88-0006'],
  ['sat-d3', 'idle', 'Projects/home-market', '78a84bba-0007'],
  ['team-marketplace-fix', 'idle', 'Projects/home-market', '5a436a76-0008'],
  ['offload-notes', 'idle', 'Projects/offload', 'c2f27744-0009'],
  ['team-agent-review-1', 'idle', 'Projects/home-market', '86aed69a-0010'],
  ['upgrade-plugins', 'idle', 'Projects/personal-repo', 'd25314c7-0011'],
  ['team-agent-review-2', 'idle', 'Projects/home-market', '5a6e2890-0012'],
  ['', 'idle', 'Projects/repo', 'aaaa0013-0013'],
  ['', 'idle', 'Projects/repo', 'bbbb0014-0014'],
  ['日本語のセッション名前です', 'idle', 'Projects/x', 'cccc0015-0015'],
  ['wide-name-日本語のセッション名前です', 'idle', 'Projects/x', 'dddd0016-0016'],
  // The oldest of all, waiting on the person.
  ['marketplace-waiting-on-you', 'waiting', 'Projects/home-market', 'eeee0017-0017'],
]
const longList = () => {
  const records = LONG_NAMES.map(([name, status, cwd, sid], i) => parseSessionRecord(rec(1000 + i, sid, { name, status, cwd: `${HOME}/${cwd}`, updatedAt: NOW - (i + 1) * 60_000, startedAt: NOW - 3_600_000 }))!)
  return sidebarSessions(records, new Set(records.map(r => r.pid)), 'b23f04ad-0002', HOME)
}

for (const width of [40, 58, 70, 96, 116, 146, 196]) {
  test(`every visible session name is different at ${width} columns, and every row fits`, () => {
    const rows = sessionRows(longList(), width)
    const names = rows.map(r => r.name.trimEnd())
    expect(new Set(names).size).toBe(rows.length)
    for (const r of rows) expect(cellWidth(r.name) + 2 + cellWidth(r.tail)).toBeLessThanOrEqual(width)
  })
}

test('two cut names that would read the same keep the end that differs', () => {
  const rows = sessionRows(longList(), 58)
  const list = longList()
  const byId = (sid: string) => rows[list.findIndex(s => s.sessionId === sid)]?.name.trimEnd() ?? ''
  expect(byId('d4a5f9af-0001')).not.toBe(byId('b23f04ad-0002'))
  expect(byId('d4a5f9af-0001').endsWith('b6')).toBe(true)
  expect(byId('86aed69a-0010').endsWith('-1')).toBe(true)
})

test('the name column is preferred over the folder: at a narrow pane the folder drops before a name is cut to 8', () => {
  const rows = sessionRows(longList(), 58)
  expect(Math.max(...rows.map(r => cellWidth(r.name.trimEnd())))).toBeGreaterThan(8)
})

test('a waiting session is ranked straight after this one, so the 12-row cut never hides it', () => {
  const list = longList()
  expect(list[0]?.isThis).toBe(true)
  expect(list[1]?.status).toBe('waiting')
  expect(sessionsShown(list, false).shown.some(s => s.status === 'waiting')).toBe(true)
  // Then busy, then the rest, newest first.
  expect(list[2]?.status).toBe('busy')
})

test('this session shows its real state and a text mark, not bold alone', () => {
  const list = longList()
  const rows = sessionRows(list, 116)
  // The state column holds its real state; the where column carries (you).
  expect(rows[0]?.tail).toMatch(/b23f04ad {2}busy {6}\(you\)$/)
  expect(rows.slice(1).some(r => r.tail.includes('(you)'))).toBe(false)
})

test('the table has a header row whose labels sit over their columns', () => {
  const list = longList()
  const t = sessionTable(list, 116)
  // Row 3 is 'home', in ~/Projects/jc (this one, the waiting one and the busy one come first).
  const row = `${t.rows[3]!.name}  ${t.rows[3]!.tail}`
  expect(t.header.startsWith('Session')).toBe(true)
  expect(t.header.indexOf('Folder')).toBe(row.indexOf('~/'))
  expect(t.header.indexOf('Id')).toBe(row.indexOf(list[3]!.short))
  expect(t.header.indexOf('State')).toBe(row.indexOf(stateWord(list[3]!.status)))
  // No folder column at a narrow width, so no Folder label.
  expect(sessionTable(list, 40).header.includes('Folder')).toBe(false)
})

// Review (technical-correctness): a pid the system gave to a new Claude process after the old one died read as the
// old session, live. ps's etime says how long each process has run. Code review (PR 704): startedAt is the
// session's, not the process's, so it is never the test. Claude Code writes `procStart` in each record, the
// process's own start (local time, `Mon Dec  7 23:35:53 2026`); seen 2026-12-07 on 2.1.339 across 16 live sessions
// within a second of ps, while startedAt ran up to 15 h after. A pid is reused only when procStart disagrees.
const procStartText = (ms: number) => {
  const d = new Date(ms)
  const day = ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'][d.getDay()]
  const mon = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'][d.getMonth()]
  const two = (n: number) => String(n).padStart(2, '0')
  return `${day} ${mon} ${String(d.getDate()).padStart(2, ' ')} ${two(d.getHours())}:${two(d.getMinutes())}:${two(d.getSeconds())} ${d.getFullYear()}`
}
test('ps is asked for each process\'s run time, and a pid whose process is not the record\'s own is not that session', () => {
  expect(psArgv([1, 22])).toEqual(['ps', '-o', 'pid=,tty=,etime=,comm=', '-p', '1,22'])
  const out = '  1 ttys001    01:02:03 claude\n 22 ??       00:30 /usr/local/bin/node\n 33 ttys002 2-00:00:00 claude\n'
  expect([...parsePs(out)]).toEqual([1, 22, 33])
  expect(parsePsTty(out)).toEqual({ 1: 'ttys001', 22: '', 33: 'ttys002' })
  const starts = parsePsStarts(out, NOW)
  expect(starts[22]).toBe(NOW - 30_000)
  expect(starts[33]).toBe(NOW - 2 * 86_400_000)
  // A truly reused pid: the record names a process that started ten minutes ago, ps's started 30 s ago.
  const reused = parseSessionRecord(rec(22, 'aaaaaaaa-22', { startedAt: NOW - 600_000, procStart: procStartText(NOW - 600_000) }))!
  const fresh = parseSessionRecord(rec(1, 'bbbbbbbb-01', { startedAt: NOW - 3_000_000, procStart: procStartText(NOW - 3_723_000) }))!
  expect([...reusedPids([reused, fresh], starts)]).toEqual([22])
  // A record with no procStart, or a ps with no run time, is never called reused.
  expect([...reusedPids([parseSessionRecord(rec(22, 'aaaaaaaa-22', { startedAt: NOW - 600_000 }))!], starts)]).toEqual([])
  expect([...reusedPids([reused], parsePsStarts('  22 ?? node\n', NOW))]).toEqual([])
  // A procStart that cannot be read is no evidence either.
  expect([...reusedPids([parseSessionRecord(rec(22, 'aaaaaaaa-22', { procStart: 'lundi 7 décembre' }))!], starts)]).toEqual([])
})

test('a resumed session keeps its row: an old startedAt with its own new process is never called reused', () => {
  const starts = parsePsStarts(' 22 ??       00:30 claude\n 44 ttys004 05:00:00 claude\n', NOW)
  // --resume or --continue in a new process: the session began long ago, the process 30 s ago, and procStart is the new process's.
  const resumed = parseSessionRecord(rec(22, 'aaaaaaaa-22', { startedAt: NOW - 86_400_000, procStart: procStartText(NOW - 30_000) }))!
  // An in-process /resume or /clear: the process is old and the record's startedAt is newer than it.
  const inProcess = parseSessionRecord(rec(44, 'cccccccc-44', { startedAt: NOW - 60_000, procStart: procStartText(NOW - 18_000_000) }))!
  expect([...reusedPids([resumed, inProcess], starts)]).toEqual([])
  // The rows stay listed.
  const alive = parsePs(' 22 ??       00:30 claude\n 44 ttys004 05:00:00 claude\n')
  for (const pid of reusedPids([resumed, inProcess], starts)) alive.delete(pid)
  expect(sidebarSessions([resumed, inProcess], alive, '').map(s => s.pid).sort()).toEqual([22, 44])
})

// a live capture (2026-12-08): Claude Code wrote status "shell" for a session running a shell command, a
// value no other row has and the pane had no words for. It is drawn as "command", coloured and ranked as busy.
test('a session whose status is shell is drawn as "command", in the busy tone, ranked with the busy ones', () => {
  const a = parseSessionRecord(rec(31001, 'aaaa1111-1', { name: 'worker-a', status: 'idle', updatedAt: 300 }))
  const b = parseSessionRecord(rec(31002, 'bbbb2222-2', { name: 'board-plugin', status: 'shell', updatedAt: 100 }))
  const list = sidebarSessions([a!, b!], new Set([31001, 31002]), 'zzzz')
  expect(list.map(s => s.label)).toEqual(['board-plugin', 'worker-a'])
  const rows = sessionRows(list, 60)
  expect(rows[0]?.tail).toContain('bbbb2222  command')
  expect(rows[0]?.tone).toBe('busy')
  expect(rows[1]?.tone).toBe('idle')
  // A state the pane has never heard of is still drawn as it came, in the quiet tone.
  const odd = parseSessionRecord(rec(31003, 'cccc3333-3', { name: 'odd', status: 'daydreaming' }))
  expect(sessionRows(sidebarSessions([odd!], new Set([31003]), 'zzzz'), 60)[0]).toMatchObject({ tone: 'idle' })
})
