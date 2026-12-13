import { expect, test } from 'claude-code/testing'
import type { TestBody } from 'claude-code/testing'
import type { On } from 'claude-code'

import { SESSIONS_TABLE_HELP, VIEW_HELP } from '../hooks/design'
import { cellWidth } from '../hooks/layout'
import { palette } from '../hooks/theme'

const SID = '5884e6d5-aa30-4e30-b645-e7503575ab3c'
const HOME = '/h'
// The Dashboard's own settings file (0.51.0): the stub keeps them in `eng.config` and answers this path from it.
const SETTINGS_FILE = `${HOME}/.claude/marketplace-dashboard/settings.json`
const OWN_SETTING = (key: string) => (key === 'openOnStart' ? 'mod-kit' : 'marketplace-dashboard')
const DASH = `${HOME}/.claude/marketplace-dashboard`
const PANE = {
  plugin: 'marketplace-dashboard',
  component: 'Pane',
  requestId: 'marketplace-dashboard',
  props: { title: 'Dashboard', isFocused: false, bodyColumns: 80, placement: 'dock', scroll: { offset: 0, bodyRows: 60 }, view: {} },
} as const
const SURFACES = ['terminal', 'desktop'] as const

// A guest panel from another marketplace (eval TEST-1/02): it passes the
// contract, so the pane asks Show or Hide before drawing it.
const GUEST_ROOT = '/guest-root'
const GUEST_INSTALLED = [{ name: 'guest-x', marketplace: 'elsewhere', root: GUEST_ROOT, version: '1.0.0' }]
const GUEST_PANEL = { id: 'gx', view: { title: 'Guest X', sections: [], commands: [{ label: 'Go', command: '/guest-x:go' }] }, plugin: 'guest-x', root: GUEST_ROOT }
const GUEST_DECL = JSON.stringify({ id: 'gx', title: 'Guest X', contractVersion: 1, requiredState: [], sourceMarketplace: 'elsewhere', description: 'a guest' })

function engine(on: On, opts: { kitContract?: number; panels?: (typeof GUEST_PANEL)[]; placed?: boolean; tabBehind?: boolean; prs?: number; copyFails?: boolean; guest?: boolean; more?: (typeof GUEST_PANEL)[]; phaseTitle?: string; extra?: typeof GUEST_INSTALLED; stickyLocked?: boolean; gitExclude?: string | null; gitPrefix?: string; ignored?: boolean; gitDubious?: boolean; ghPrs?: unknown; headPrs?: unknown; viewPrs?: Record<string, unknown>; worktrees?: string; behind?: Record<string, number>; behindGate?: Promise<void>; openFails?: boolean; ghFails?: boolean; ghAuth?: boolean; modGate?: Promise<void>; ghExit?: number; ghStderr?: string; ghGate?: Promise<void>; config?: Record<string, string>; configDeny?: string; configRows?: { key: string; label: string; kind: string; value: unknown; options?: string[] }[]; env?: Record<string, string>; alive?: number[]; sendFails?: boolean; ttys?: Record<number, string>; tmuxPanes?: string; tmuxClients?: string; tmuxPaneIds?: string; tmuxWindows?: string; selectFails?: boolean; sendKeysFails?: boolean; osa?: string; osaFails?: boolean; noGhostty?: boolean; osaGate?: Promise<void>; storeDrops?: string; fullCheck?: unknown; screens?: Record<string, string[]>; termScreen?: string[]; captureFails?: boolean; copyMode?: string[]; truncated?: boolean; noSessionId?: boolean; typingOff?: boolean; gScreens?: Record<string, string[]>; gClipboard?: boolean; gNoFind?: boolean; gTitles?: Record<string, string>; gLockHeld?: boolean; gLockStale?: boolean; gReadGate?: Promise<void>; gReadExit?: number; gReadPath?: string; gReal?: Record<string, string>; gFindAfter?: number; bare?: boolean; loaded?: string[]; noKit?: boolean } = {}) {
  const files = new Map<string, string>()
  if (opts.guest) files.set(`${GUEST_ROOT}/panel.json`, GUEST_DECL)
  // T-12-30: a built-in panel shows only while the plugin it needs is installed. These tests have the plan and board
  // plugins installed (no root, so nothing is trusted or read from them) unless `bare`: the Dashboard and mod-kit alone.
  const NEEDED = opts.bare ? [] : [{ name: 'helper-plugin', marketplace: 'made-up-home', version: '1.0.0' }, { name: 'board-plugin', marketplace: 'made-up-home', version: '1.0.0' }]
  const installed = [...(opts.guest ? GUEST_INSTALLED : []), ...(opts.extra ?? []), ...NEEDED] as typeof GUEST_INSTALLED
  const panels = opts.guest ? [GUEST_PANEL, ...(opts.more ?? [])] : (opts.panels ?? [])
  const store = new Map<string, unknown>()
  const ran: string[][] = []
  const modChecks: string[][] = []
  // Stands in for mod-kit: the noun must exist for the host to load. No
  // helper-plugin is installed, so every summary script needs a yes.
  on('engine.create', async (_$, e, next) => {
    const built = await next(e)
    const modKit = {
      contractVersion: async () => { if (opts.noKit) throw new Error('no mod-kit'); return opts.kitContract ?? 1 },
      setPanel: async () => 0,
      registerPane: async () => 0,
      listPanels: async () => panels,
      installedPlugins: async () => installed,
      version: async () => '0.4.0',
      touch: async () => 0, openCheck: async () => 0,
    }
    return { ...built, modKit }
  })
  on('modKit.contractVersion', () => { if (opts.noKit) throw new Error('no mod-kit'); return { value: opts.kitContract ?? 1 } })
  on('modKit.installedPlugins', () => ({ value: installed }))
  on('modKit.listPanels', () => ({ value: panels }))
  // `loaded`: the plugins whose commands this session lists (an installed plugin turned off lists none).
  if (opts.loaded) on('command.list', () => ({ value: (opts.loaded ?? []).map(p => ({ name: `${p}:go`, plugin: p })) as never }))
  const kitOpens = { count: 0 }
  on('modKit.version', () => ({ value: '0.4.0' }))
  on('modKit.openCheck', () => { kitOpens.count++; return { value: 0 } })
  // T-B154-03: what the host tells guests once it has read its plan.
  on('session.start', (_, e) => ({ cwd: e.cwd }))
  on('session.id', () => {
    if (opts.noSessionId) throw new Error('no session id')
    return { value: SID }
  })
  on('env.get', (_, e) => ({ value: e.name === 'HOME' ? HOME : opts.env?.[e.name] }))
  const clock = { now: 0 }
  on('clock.now', () => ({ value: clock.now }))
  const opened: string[] = []
  const statuses: (string | undefined)[] = []
  // The engine's record of this plugin's open panes, for $.ui.panes().
  const panes = new Map<string, boolean>()
  on('ui.open', (_, e) => (opened.push(e.focus ? `${e.id} (focus)` : e.id), panes.set(e.id, opts.placed !== false), { value: opts.placed === false ? { isPlaced: false as const, reason: 'too narrow' } : { isPlaced: true as const } }))
  on('turn.complete', () => ({ text: '' }))
  const closed: string[] = []
  on('ui.close', (_, e) => (closed.push(e.id), panes.delete(e.id), { value: undefined }))
  on('ui.panes', () => ({ value: [...panes].map(([id, isPlaced]) => ({ id, title: id, isShown: isPlaced && !opts.tabBehind, isFocused: false, isPlaced })) }))
  on('ui.status', (_, e) => (statuses.push(typeof e === 'string' ? e : (e as { text?: string })?.text), { value: undefined }))
  on('store.get', (_, e) => ({ value: store.get(e.key) }))
  // `storeDrops` is a key prefix whose writes do not hold, so a test can show what an answer in hand does alone.
  on('store.set', (_, e) => (opts.storeDrops && e.key.startsWith(opts.storeDrops) ? undefined : store.set(e.key, e.value), { value: undefined }))
  const unreadable = new Set<string>()
  // The text of each write of the settings file, so a test can read it as another plugin would.
  const settingsWrites: string[] = []
  // The plugins the settings file says were carried over from userConfig (panel contract 6).
  const migratedGuests: string[] = []
  // Every path the mod asked to read, in order.
  const readPaths: string[] = []
  on('fs.read', (_, e) => {
    readPaths.push(e.path)
    if (unreadable.has(e.path)) throw new Error(`EACCES: ${e.path}`)
    if (e.path === SETTINGS_FILE) {
      if (lock.listFails) throw new Error('settings unreadable')
      const values: Record<string, unknown> = {}
      for (const [key, value] of config) {
        const [plugin = '', field = ''] = key.split('.')
        if (plugin === OWN_SETTING(field)) values[field] = value
        // Panel contract 6: a guest's settings sit in the same file as `<plugin>.<key>`, with the list of plugins already carried over.
        else if (plugin === 'guest-x') values[key] = value
      }
      if (migratedGuests.length > 0) values._migrated = migratedGuests
      return { value: JSON.stringify({ version: 1, values }) }
    }
    // The host's own manifest, wherever the engine puts its root: a test sets it under the key `MANIFEST`.
    const text = files.get(e.path) ?? (e.path.endsWith('/marketplace-dashboard/.claude-plugin/plugin.json') ? files.get('MANIFEST') : undefined)
    if (text === undefined) throw new Error(`ENOENT: no such file ${e.path}`)
    // Runs once, after the project file was read, to change it before the next read.
    const after = hooks.afterProjectRead
    if (after && e.path.endsWith('/.claude/marketplace-dashboard.json')) {
      hooks.afterProjectRead = undefined
      after()
    }
    return { value: text }
  })
  // A symbolic link: path -> where it leads (review fix SEC-006a). Folders are
  // any path some file sits under.
  const links = new Map<string, string>()
  // A write through a link lands where the link leads, as on disk.
  on('fs.write', (_, e) => (files.set(links.get(e.path) ?? e.path, e.text), { value: undefined }))
  // A folder mounted from elsewhere: its real path differs, and it is no link.
  const aliases = new Map<string, string>()
  // A path's modified time, for stat (0 when not set).
  const mtimes = new Map<string, number>()
  const isDir = (p: string) => [...files.keys()].some(f => f.startsWith(`${p.replace(/\/+$/, '')}/`))
  // A folder lists the files and links directly in it, each link marked.
  on('fs.list', (_, e) => {
    const base = `${e.path.replace(/\/+$/, '')}/`
    const names = new Map<string, boolean>()
    for (const p of [...files.keys(), ...links.keys()]) {
      if (!p.startsWith(base)) continue
      const name = p.slice(base.length).split('/')[0] ?? ''
      if (name) names.set(name, names.get(name) || links.has(base + name))
    }
    return { value: [...names].map(([name, isLink]) => ({ name, kind: isLink ? 'other' : files.has(base + name) ? 'file' : 'dir', size: 1, mtimeMs: mtimes.get(base + name) ?? 0, isLink })) }
  })
  on('fs.exists', (_, e) => ({ value: e.path === SETTINGS_FILE || files.has(links.get(e.path) ?? e.path) || isDir(e.path) }))
  on('fs.stat', (_, e) => {
    const to = links.get(e.path)
    const real = to ?? e.path
    const alias = [...aliases].find(([from]) => real === from || real.startsWith(`${from}/`))
    const realPath = alias ? alias[1] + real.slice(alias[0].length) : real
    if (files.has(real)) return { value: { kind: 'file', size: (files.get(real) ?? '').length, mtimeMs: mtimes.get(real) ?? 0, isLink: to !== undefined, realPath } }
    if (isDir(real) || real === '/proj' || real === '/other') return { value: { kind: 'dir', size: 0, mtimeMs: mtimes.get(real) ?? 0, isLink: to !== undefined, realPath } }
    throw new Error('ENOENT')
  })
  const envs: (Record<string, string> | undefined)[] = []
  // Runs during the git call, to change things while a press is in flight.
  const hooks: { duringGit?: () => void; afterProjectRead?: () => void } = {}
  const ghCwds: (string | undefined)[] = []
  const opens: string[][] = []
  const reads = new Map<string, number>()
  const ghostty = { titleOf: new Map<string, string>(), files: new Map<string, string>(), inRead: 0, maxInRead: 0, finds: 0, stolen: false }
  on('process.run', async (_, e) => {
    // The Mod check's own read-only checks (T-12-33) are kept apart from `ran`, so the tests that count what the Dashboard asked
    // git and gh for do not count them: git is there, and gh is logged in unless a test says not.
    if ((e.argv[0] === 'git' && e.argv[1] === '--version') || (e.argv[0] === 'gh' && e.argv[1] === 'auth')) {
      modChecks.push([...e.argv])
      if (opts.modGate && e.argv[0] === 'git') await opts.modGate
      return { value: { exitCode: e.argv[0] === 'gh' && opts.ghAuth === false ? 1 : 0, stdout: '', stderr: '', isStdoutTruncated: false, isStderrTruncated: false } }
    }
    ran.push([...e.argv])
    if (e.argv[0] === 'gh') ghCwds.push(e.init?.cwd)
    // The background full check of a panel.json answers what a test gives it.
    if (e.argv[0] === 'python3' && e.argv[1]?.endsWith('/validators/panel_check.py') && opts.fullCheck !== undefined) return { value: { exitCode: 0, stdout: JSON.stringify(opts.fullCheck), stderr: '', isStdoutTruncated: false, isStderrTruncated: false } }
    if (e.argv[0] === 'gh' && opts.ghGate) await opts.ghGate
    if (e.argv[0] === 'git') envs.push(e.init?.env)
    if (e.argv[0] === 'git' && e.argv.includes('rev-parse')) hooks.duringGit?.()
    const done = (stdout: string, exitCode = 0, stderr = exitCode === 128 ? 'fatal: not a git repository (or any of the parent directories): .git' : '') => ({ value: { exitCode, stdout, stderr, isStdoutTruncated: false, isStderrTruncated: false } })
    // Phase 8: worktrees, behind counts, open and the per-branch PR list.
    if (e.argv[0] === 'git' && e.argv.includes('worktree')) return opts.worktrees === undefined ? done('', 128) : done(opts.worktrees)
    if (e.argv[0] === 'git' && e.argv.includes('rev-list') && opts.behindGate) await opts.behindGate
    if (e.argv[0] === 'git' && e.argv.includes('rev-list')) return done(`${opts.behind?.[String(e.argv[2])] ?? 0}\n`)
    if (e.argv[0] === 'open') return (opens.push([...e.argv]), done('', opts.openFails ? 1 : 0))
    // The sessions sidebar asks ps which session pids still run (exit 1 when some are gone).
    // `ps -axo comm=` asks which apps run (the terminal to drive); the other form lists each pid's tty and command.
    // Every process and its parent: each live session runs under a Ghostty (or, with noGhostty, a Terminal) app.
    if (e.argv[0] === 'ps' && e.argv.includes('-axo')) {
      const app = opts.noGhostty ? '/System/Applications/Utilities/Terminal.app/Contents/MacOS/Terminal' : '/Applications/Ghostty.app/Contents/MacOS/ghostty'
      return done([`1 0 /sbin/launchd`, `2 1 ${app}`, ...(opts.alive ?? []).map(n => `${n} 2 claude`)].join('\n') + '\n')
    }
    if (e.argv[0] === 'ps') return done((opts.alive ?? []).map(n => `${n} ${opts.ttys?.[n] ?? `ttys${n}`} claude\n`).join(''), 1)
    // Reload plugins (0.12.0): the pane ids by tty, and the keys typed into one.
    if (e.argv[0] === 'tmux' && e.argv[1] === 'list-panes' && e.argv.at(-1) === '#{pane_tty} #{pane_id}') return done(opts.tmuxPaneIds ?? '', opts.tmuxPaneIds === undefined ? 1 : 0)
    if (e.argv[0] === 'tmux' && e.argv[1] === 'send-keys') return done('', opts.sendKeysFails ? 1 : 0)
    // Open (0.31.0): each pane's window and pane id, and the selects that run before the tab is focused.
    if (e.argv[0] === 'tmux' && e.argv[1] === 'list-panes' && e.argv.at(-1) === '#{pane_tty} #{window_id} #{pane_id}') return done(opts.tmuxWindows ?? '', opts.tmuxWindows === undefined ? 1 : 0)
    if (e.argv[0] === 'tmux' && (e.argv[1] === 'select-window' || e.argv[1] === 'select-pane')) return done('', opts.selectFails ? 1 : 0)
    // Reload all (T-12-20): the pane's screen, one text a read (the last one repeats), and a Terminal tab's contents.
    // 0.29.1: one tmux call, `display-message -p ... ';' capture-pane -e -p`, so a feed text is the whole stdout: the
    // cursor line ("x y") first when the test gives one, then the rows.
    if (e.argv[0] === 'tmux' && e.argv.includes('capture-pane')) {
      const id = String(e.argv.at(-1))
      const n = reads.get(id) ?? 0
      reads.set(id, n + 1)
      const feed = opts.screens?.[id]
      if (opts.truncated && feed) return { value: { exitCode: 0, stdout: feed[0] ?? '', stderr: '', isStdoutTruncated: true, isStderrTruncated: false } }
      return opts.captureFails || !feed ? done('', 1) : done(feed[Math.min(n, feed.length - 1)] ?? '')
    }
    // Whether a pane is in a mode (copy mode): 1 for the ids in copyMode.
    if (e.argv[0] === 'tmux' && e.argv[1] === 'display-message') return done(opts.copyMode?.includes(String(e.argv[4])) ? '1\n' : '0\n')
    if (e.argv[0] === '/usr/bin/osascript' && e.argv.some(a => a.includes('contents of'))) {
      const n = reads.get('terminal') ?? 0
      reads.set('terminal', n + 1)
      const feed = opts.termScreen
      return feed ? done(feed[Math.min(n, feed.length - 1)] ?? '') : done('', 1)
    }
    if (e.argv[0] === 'tmux' && e.argv[1] === 'list-panes') return opts.tmuxPanes === undefined ? done('', 1) : done(opts.tmuxPanes)
    if (e.argv[0] === 'tmux') return opts.tmuxClients === undefined ? done('', 1) : done(opts.tmuxClients)
    // Ghostty (0.46.0): the title marker written to a tty, the terminal found by it (its id is `G-<tty>` here), every
    // terminal's title, the screen file read by id (one text a read per id, the last repeats) and the typing.
    // 0.46.1: the screen lock is a folder in the dashboard home (mkdir is atomic). gLockHeld: another Dashboard holds it
    // (its folder is new); gLockStale: it was left behind long ago, so it may be cleared once.
    if (e.argv[0] === '/bin/mkdir' && String(e.argv.at(-1)).endsWith('/screen-read.lock')) return done('', opts.gLockHeld || (opts.gLockStale && !ghostty.stolen) ? 1 : 0)
    if (e.argv[0] === '/bin/mkdir') return done('')
    if (e.argv[0] === '/usr/bin/stat') return done(`${opts.gLockStale ? 1000 : Math.floor(Date.now() / 1000)}\n`)
    if (e.argv[0] === '/bin/rmdir' && String(e.argv.at(-1)).endsWith('/screen-read.lock')) return ((ghostty.stolen = true), done(''))
    if (e.argv[0] === '/bin/realpath') return done(`${opts.gReal?.[String(e.argv.at(-1))] ?? String(e.argv.at(-1))}\n`)
    if (e.argv[0] === '/bin/sh' && e.argv[1] === '-c') {
      const [device = '', title = ''] = e.argv.slice(-2)
      ghostty.titleOf.set(device, title)
      return done('')
    }
    if (e.argv[0] === '/usr/bin/osascript' && e.argv.some(a => a.includes('whose name is'))) {
      ghostty.finds++
      const marker = String(e.argv.at(-1))
      const device = [...ghostty.titleOf].find(([, t]) => t === marker)?.[0] ?? ''
      if (opts.gFindAfter !== undefined && ghostty.finds <= opts.gFindAfter) return done('\n')
      return done(opts.gNoFind || !device ? '\n' : `G-${device.replace('/dev/', '')}\n`)
    }
    if (e.argv[0] === '/usr/bin/osascript' && e.argv.some(a => a.includes('& (character id 9) &'))) {
      return done(Object.entries(opts.gTitles ?? {}).map(([id, t]) => `${id}\t${t}`).join('\n') + '\n')
    }
    if (e.argv[0] === '/usr/bin/osascript' && e.argv.some(a => a.includes('write_screen_file'))) {
      if (opts.gClipboard) return done('clipboard\n')
      // How many screen reads run at once (each borrows the one clipboard): 0.46.1 allows one.
      ghostty.inRead++
      ghostty.maxInRead = Math.max(ghostty.maxInRead, ghostty.inRead)
      if (opts.gReadGate) await opts.gReadGate
      ghostty.inRead--
      if (opts.gReadExit !== undefined) return done('', opts.gReadExit)
      if (opts.gReadPath !== undefined) return done(`file:${opts.gReadPath}\n`)
      const id = String(e.argv.at(-1))
      const n = reads.get(id) ?? 0
      reads.set(id, n + 1)
      const path = `/var/folders/zz/x/T/Read${n}${id.replace(/[^A-Za-z0-9]/g, '')}/screen.txt`
      ghostty.files.set(path, opts.gScreens?.[id]?.[Math.min(n, (opts.gScreens?.[id]?.length ?? 1) - 1)] ?? '')
      return done(`file:${path}\n`)
    }
    if (e.argv[0] === '/bin/cat') {
      const text = ghostty.files.get(String(e.argv.at(-1)))
      return text === undefined ? done('', 1) : done(text)
    }
    if ((e.argv[0] === '/bin/rm' || e.argv[0] === '/bin/rmdir') && /^(\/private)?\/var\/folders\//.test(String(e.argv.at(-1)))) return done('')
    if (e.argv[0] === '/usr/bin/osascript' && e.argv.some(a => a.includes('input text'))) return done('ok\n')
    if (e.argv[0] === '/usr/bin/osascript') {
      if (opts.osaGate) return opts.osaGate.then(() => done(`${opts.osa ?? 'ok'}\n`))
      return opts.osaFails ? done('', 1, 'execution error: Ghostty got an error (-1728)') : done(`${opts.osa ?? 'ok'}\n`)
    }
    if (e.argv[0] === 'gh' && e.argv[1] === 'pr' && e.argv[2] === 'view') return opts.ghFails || opts.viewPrs?.[String(e.argv[3])] === undefined ? done('', opts.ghExit ?? 1, opts.ghStderr ?? '') : done(JSON.stringify(opts.viewPrs[String(e.argv[3])]))
    if (e.argv[0] === 'gh' && e.argv[1] === 'pr' && e.argv.includes('--head')) return opts.ghFails || opts.headPrs === undefined ? done('', opts.ghExit ?? 1, opts.ghStderr ?? '') : done(JSON.stringify(opts.headPrs))
    if (e.argv[0] === 'gh') {
      if (opts.ghFails || opts.ghPrs === undefined) return done('', opts.ghExit ?? 1, opts.ghStderr ?? '')
      if (e.argv[1] === 'api' && e.argv.includes('--jq')) return done('main\n')
      // Next steps asks gh for the default branch and the open PRs only: the manifest is read from the marketplace's folder.
      if (e.argv[1] === 'api') return done('', 1, 'gh api was not expected')
      return done(JSON.stringify(opts.ghPrs))
    }
    if (e.argv[0] === 'git' && opts.gitExclude === null) return done('', 128)
    if (e.argv[0] === 'git' && opts.gitDubious) return done('', 128, 'fatal: detected dubious ownership in repository')
    if (e.argv[0] === 'git' && e.argv.includes('rev-parse')) return done(`${opts.gitPrefix ?? ''}\n${opts.gitExclude ?? `${e.argv[2]}/.git/info/exclude`}\n`)
    if (e.argv[0] === 'git' && e.argv.includes('check-ignore')) return done('', opts.ignored === false ? 1 : 0)
    if (e.argv[0] === '/bin/mv' && e.argv.length === 5) {
      const [from = '', to = ''] = [e.argv[3], e.argv[4]]
      const text = files.get(from)
      if (text === undefined) return done('', 1)
      // A write of the settings file: each changed value is one set, as the old /config write was.
      if (to === SETTINGS_FILE) {
        settingsWrites.push(text)
        const values = (JSON.parse(text) as { values: Record<string, unknown> }).values
        for (const [field, value] of Object.entries(values)) {
          if (field === '_migrated') {
            migratedGuests.splice(0, migratedGuests.length, ...(value as string[]))
            continue
          }
          const key = field.includes('.') ? field : `${OWN_SETTING(field)}.${field}`
          if (config.get(key) !== String(value)) {
            configSets.push({ key, value })
            config.set(key, String(value))
          }
        }
        files.delete(from)
        return done('')
      }
      // -n never replaces a file already there (and leaves the source).
      if (e.argv[1] === '-n' && files.has(to)) return done('')
      files.set(to, text)
      files.delete(from)
      return done('')
    }
    return { value: { exitCode: 1, stdout: '', stderr: '', isStdoutTruncated: false, isStderrTruncated: false } }
  })
  const filled: string[] = []
  const toasts: string[] = []
  const copied: { text: string; surface?: string }[] = []
  on('ui.copy', (_, e) => (copied.push({ text: e.text, surface: e.surface }), { value: opts.copyFails ? { isCopied: false as const, reason: 'no-clipboard' as const } : { isCopied: true as const } }))
  on('prompt.fill', (_, e) => (filled.push(e.text), { isFilled: true }))
  // Session-to-session messages the mod sends (T-12-04), and commands it registers.
  const sends: { to: string; text: string }[] = []
  on('session.send', (_, e) => (sends.push({ to: String(typeof e.to === 'string' ? e.to : JSON.stringify(e.to)), text: e.text }), opts.sendFails ? { isDelivered: false as const, reason: 'nobody by that name' } : { isDelivered: true as const }))
  const commands: string[] = []
  on('command.register', (_, e) => (commands.push(e.name), { value: { command: e.name } }))
  on('session.receive', (_, e) => ({ text: e.text }))
  on('ui.toast', (_, e) => (toasts.push(e.text), { value: undefined }))
  on('tool.call', () => ({ result: {} }))
  on('prompt.submit', (_, e) => ({ text: e.text }))
  // listFails: a test turns it on to make /config unreadable (the setting reads must fail closed).
  const lock = { sticky: Boolean(opts.stickyLocked), listFails: false }
  // Typing into other sessions is off by default (decision 5); the owner turns it on, and so do these tests unless `typingOff`.
  // T-12-37: these tests' own plugins come from 'home-market', named as a home marketplace in the setting (the Dashboard
  // has no install record here, as a --plugin-dir copy has none).
  const config = new Map<string, string>([['marketplace-dashboard.sticky', 'sessions'], ['marketplace-dashboard.order', ''], ['marketplace-dashboard.marketplaces', 'home-market'], ...(opts.typingOff ? [] : [['marketplace-dashboard.typeIntoSessions', 'true'] as [string, string]]), ...Object.entries(opts.config ?? {})])
  const configSets: { key: string; value: unknown }[] = []
  const extraRows = new Map((opts.configRows ?? []).map(r => [r.key, { ...r }]))
  on('config.list', () => { if (lock.listFails) throw new Error('config unreadable'); return { value: [...[...config].map(([key, value]) => ({ key, label: key, kind: 'text', value, provider: { plugin: 'marketplace-dashboard', tier: 'user' }, isLocked: key.endsWith('.sticky') && lock.sticky })), ...[...extraRows.values()].map(r => ({ ...r, provider: { plugin: r.key.split('.')[0], tier: 'user' }, isLocked: false }))] as never } })
  // configApi: the keys asked of Claude Code's own /config. The Dashboard's and mod-kit's settings must never be among them.
  const configApi: string[] = []
  on('config.set', (_, e) => { if (opts.configDeny) return { deny: opts.configDeny }; configApi.push(e.key); configSets.push({ key: e.key, value: e.value }); const x = extraRows.get(e.key); if (x) x.value = e.value; else config.set(e.key, String(e.value)); return { value: e.value } })
  return { migratedGuests, settingsWrites, configApi, clock, modChecks, readPaths, ghostty, kitOpens, files, ran, filled, toasts, copied, opened, statuses, store, configSets, links, config, unreadable, aliases, lock, envs, hooks, panes, ghCwds, opens, closed, mtimes, sends, commands, reads }
}

// The pane's text with wrapped lines joined back (hooks/layout.ts wraps long
// lines with a hanging indent), so a sentence can be checked whole.
// The Text lines as drawn, one per line. A styled line (a bold label, T-12-17) is an outer Text with nested
// Texts for its runs, and findAll lists the nested ones right after it: they are not lines of their own.
async function lineTexts(ui: { findAll: (q: { type: 'Text' }) => Promise<{ text?: string; children?: unknown[] }[]> }) {
  const out: string[] = []
  let nested = 0
  for (const t of await ui.findAll({ type: 'Text' })) {
    if (nested > 0) {
      nested--
      continue
    }
    out.push(t.text ?? '')
    nested = (t.children ?? []).filter(c => typeof c === 'object' && c !== null).length
  }
  return out
}

async function joined(ui: { findAll: (q: { type: 'Text' }) => Promise<{ text?: string; children?: unknown[] }[]> }) {
  return (await lineTexts(ui)).join('\n').replace(/\n +/g, ' ')
}

// Text lines plus every Button label (another session's sidebar row is a plain Button).
async function joinedAll(ui: { findAll: (q: { type: 'Text' } | { type: 'Button' }) => Promise<{ text?: string }[]> }) {
  const buttons = (await ui.findAll({ type: 'Button' })).map(b => b.text ?? '').join('\n')
  return `${await joined(ui as never)}\n${buttons}`
}

// Session control is drawn first on the Dashboard tab and fills after several reads: a longer wait.
async function settleLong(find: () => Promise<unknown>) {
  // Bounded: a wait that never comes true fails the test at once (it used to recurse for ever and ran the machine out of memory).
  const until = Date.now() + 4000
  while (Date.now() < until && !(await find())) await Promise.resolve()
  // A wait that ran out is a failure of its own, so a step that never came true cannot pass for one that did (eval of PR 800, TEST-1).
  if (!(await find())) throw new Error('settleLong: the wait ran out before the screen or the state changed')
}

// Types a text setting into the Config panel and sends it, as the person does: since 0.51.0 that is the only place the
// Dashboard's settings change. The engine's config.set is never involved (eng.configApi stays empty).
type SettingsUi = { find: (q: { type: 'Input'; key: string } | { type: 'Button'; key: string }) => Promise<unknown>; press: (q: { key: string }) => Promise<unknown>; input: (q: { key: string; text: string }) => Promise<unknown> }
async function typeSetting(ui: SettingsUi, key: string, text: string) {
  const field = { type: 'Input', key: `config:text:${key}` } as const
  if (!(await ui.find(field))) {
    await ui.press({ key: 'config:open' })
    await settleLong(() => ui.find(field))
  }
  await ui.input({ key: field.key, text })
}

// Ticks one choice of a pick setting in the Config panel, as the person does (a tick is pressed again to untick it).
async function pickSetting(ui: SettingsUi, key: string, option: string) {
  const tick = { type: 'Button', key: `config:pick:${key}:${option}` } as const
  if (!(await ui.find(tick))) {
    await ui.press({ key: 'config:open' })
    await settleLong(() => ui.find(tick))
  }
  await ui.press({ key: tick.key })
}

async function settle(find: () => Promise<unknown>) {
  // Plan loads run after the pane opens; yield until the line shows, or give up.
  for (let turn = 0; turn < 500 && !(await find()); turn++) await Promise.resolve()
}

for (const surface of SURFACES) {
  const START = { cwd: '/', surface, isInteractive: true } as const

  test(`Reload plugins puts /reload-plugins in the prompt box, since a mod cannot run it (${surface})`, async ($, on) => {
    const eng = engine(on)
    await $.session.start(START)
    const ui = await $.ui.mount({ ...PANE, surface })
    await ui.press({ key: 'Reload plugins:' })
    expect(eng.filled).toEqual(['/reload-plugins'])
    expect(eng.toasts.at(-1)).toBe('Press Enter to reload plugins (/reload-plugins is in the prompt box)')
    await ui.unmount()
  })

  // the owner, 2026-12-09: "why do we need a big close button if the X is in the top right of the dashboard". The engine draws
  // the pane's own close mark (and ctrl+x x), so the header has Refresh and Reload plugins only.
  test(`the pane header has no Close button: the engine's own close mark does that (${surface})`, async ($, on) => {
    const eng = engine(on)
    await $.session.start(START)
    await $.tool.call({ tool: 'Skill', skill: 'marketplace-dashboard:show-dashboard' })
    const ui = await $.ui.mount({ ...PANE, surface })
    await settleLong(() => ui.find({ type: 'Button', text: /^Refresh/ }))
    const labels = (await ui.findAll({ type: 'Button' })).map(b => b.text ?? '')
    expect(labels.some(l => /^Close/.test(l)), labels.join(' | ')).toBe(false)
    expect(labels.some(l => /^Refresh \(f\)$/.test(l))).toBe(true)
    expect(labels.some(l => /^Reload plugins \(u\)$/.test(l))).toBe(true)
    expect(eng.closed).toEqual([])
    await ui.unmount()
  })

  // Eval TEST-1/02: the consent half of the pane, with a guest from another marketplace.
  test(`a guest from another marketplace asks Show or Hide with no hotkeys (${surface})`, async ($, on) => {
    const eng = engine(on, { guest: true })
    await $.session.start(START)
    const ui = await $.ui.mount({ ...PANE, surface })
    await settleLong(() => ui.find({ type: 'Button', text: /^Show/ }))
    const show = await ui.find({ type: 'Button', text: /^Show/ })
    const hide = await ui.find({ type: 'Button', text: /^Hide/ })
    expect(show).toBeDefined()
    expect(hide).toBeDefined()
    expect(show?.props.hotkey).toBeUndefined()
    expect(hide?.props.hotkey).toBeUndefined()
    // Until it is shown, the guest's command is not drawn.
    expect(await ui.find({ type: 'Text', text: /guest-x:go/ })).toBeUndefined()
    await ui.unmount()
  })

  // User report 2026-11-12 and code review: after a plugin update the session still
  // runs the copy it loaded (search/0.11.0 with 0.11.1 installed). That guest is this
  // marketplace's own: no Show or Hide question, no "registered by another plugin" row.
  test(`a guest still running an older version folder of an installed home plugin is shown without a question (${surface})`, async ($, on) => {
    const cache = '/h/.claude/plugins/cache/home-market/guest-y'
    const decl = JSON.stringify({ id: 'gy', title: 'Guest Y', contractVersion: 1, requiredState: [], sourceMarketplace: 'home-market', description: 'a home guest' })
    const view = { title: 'Guest Y', sections: [], commands: [{ label: 'Go', command: '/guest-y:go' }] }
    const eng = engine(on, { extra: [{ name: 'guest-y', marketplace: 'home-market', root: `${cache}/1.1.0`, version: '1.1.0' }], panels: [{ id: 'gy', view, plugin: 'guest-y', root: `${cache}/1.0.0` }] })
    eng.files.set(`${cache}/1.1.0/panel.json`, decl)
    eng.files.set(`${cache}/1.0.0/panel.json`, decl)
    await $.session.start(START)
    const ui = await $.ui.mount({ ...PANE, surface })
    await settleLong(() => ui.find({ type: 'Text', text: /guest-y:go/ }))
    expect(await ui.find({ type: 'Text', text: /guest-y:go/ })).toBeDefined()
    expect(await ui.find({ type: 'Button', text: /^Show/ })).toBeUndefined()
    expect(await ui.find({ type: 'Text', text: /registered by another plugin|unverified/ })).toBeUndefined()
    await ui.unmount()
  })

  test(`once shown, a guest's command gets a Copy button (${surface})`, async ($, on) => {
    const eng = engine(on, { guest: true })
    await $.session.start(START)
    const ui = await $.ui.mount({ ...PANE, surface })
    await settleLong(() => ui.find({ type: 'Button', text: /^Show/ }))
    await ui.press({ key: (await ui.find({ type: 'Button', text: /^Show/ }))?.key ?? '' })
    await settleLong(() => ui.find({ type: 'Text', text: /guest-x:go/ }))
    const line = (await ui.find({ type: 'Text', text: /guest-x:go/ }))?.text ?? ''
    await ui.press({ key: `Copy:${line}` })
    expect(eng.copied.map(c => c.text)).toEqual(['/guest-x:go'])
    await ui.unmount()
  })

  // T-12-26b (panel contract 5): a guest sends a tree as plain data; the host keeps what is open and selected, draws it, and runs
  // the two plain actions itself.
  const GT_VIEW = {
    title: 'Guest Tree',
    sections: [],
    tree: [
      { id: 'plan-a', label: 'plan-a', badge: { text: 'in progress 1/2', level: 'info' }, detail: ['plan-a (Plan A)', 'Status: in progress'], actions: [{ label: 'Open', kind: 'open', path: '/repo/plans-folder/plan-a/index.md' }, { label: 'Copy continue command', kind: 'copy', text: '/helper-plugin:continue-plan plan-a' }], children: [
        { id: 'plan-a/t1', label: 'T-1 first task', mark: '·', badge: { text: '', level: 'info' }, detail: ['T-1: first task', 'Status: open'] },
      ] },
    ],
  }
  const GT_DECL = JSON.stringify({ id: 'gt', title: 'Guest Tree', contractVersion: 4, requiredState: [], sourceMarketplace: 'elsewhere' })
  const withTree = (on: On) => {
    const eng = engine(on, { guest: true, kitContract: 4, more: [{ id: 'gt', view: GT_VIEW as never, plugin: 'guest-x', root: GUEST_ROOT }] })
    eng.files.set(`${GUEST_ROOT}/panels/gt.json`, GT_DECL)
    eng.store.set('consent:guest-x@elsewhere', 'show')
    eng.store.set('consent:guest-x/gt@elsewhere', 'show')
    return eng
  }

  test(`a guest's tree is drawn one line a node, opens on a press, and shows the selected node's detail (${surface})`, async ($, on) => {
    withTree(on)
    await $.session.start(START)
    const ui = await $.ui.mount({ ...PANE, surface })
    await settleLong(() => ui.find({ type: 'Button', text: /plan-a/ }))
    const row = await ui.find({ type: 'Button', text: /plan-a/ })
    expect(row?.props.label ?? row?.text).toMatch(/▸ plan-a \(in progress 1\/2\)/)
    expect(await ui.find({ type: 'Button', text: /T-1 first task/ })).toBeUndefined()
    await ui.press({ key: row?.key ?? '' })
    await settleLong(() => ui.find({ type: 'Button', text: /T-1 first task/ }))
    expect(await ui.find({ type: 'Button', text: /T-1 first task/ })).toBeDefined()
    expect(await joined(ui)).toContain('Selected: plan-a (Plan A)')
    expect(await joined(ui)).toContain('Status: in progress')
    await ui.unmount()
  })

  // Panel contract 7 (T-12-43): the buttons sit at the top of a selected node's view, above its detail text, and an
  // open runs plain `open <path>` (the default app, or Finder for a folder).
  test(`a selected node's actions are drawn above its detail text (${surface})`, async ($, on) => {
    withTree(on)
    await $.session.start(START)
    const ui = await $.ui.mount({ ...PANE, surface })
    await settleLong(() => ui.find({ type: 'Button', text: /plan-a/ }))
    await ui.press({ key: (await ui.find({ type: 'Button', text: /plan-a/ }))?.key ?? '' })
    await settleLong(() => ui.find({ type: 'Button', text: /^↗ Open/ }))
    // Every Text and Button of the pane in drawing order: the open and copy buttons come before the "Selected:" line.
    const drawn = (await ui.findAll({})).map(n => `${n.text ?? ''}`)
    // The first entry is the whole pane's text in one piece, so each line is matched from its start.
    const sel = drawn.findIndex(t => /^\s*Selected: plan-a/.test(t))
    const open = drawn.findIndex(t => /^↗ Open/.test(t))
    const copy = drawn.findIndex(t => /^Copy continue command/.test(t))
    expect(sel).toBeGreaterThanOrEqual(0)
    expect(open).toBeGreaterThanOrEqual(0)
    expect(open).toBeLessThan(sel)
    expect(copy).toBeLessThan(sel)
    await ui.unmount()
  })

  // A plain `open` would launch an app or run a script, so the host refuses those and says so (code review of the contract 7 change).
  test(`an open action for an app bundle or a script is refused and said, not run (${surface})`, async ($, on) => {
    const view = { title: 'Guest Tree', sections: [], tree: [{ id: 'plan-b', label: 'plan-b', badge: { text: '', level: 'info' }, detail: ['plan-b'], actions: [{ label: 'Open app', kind: 'open', path: '/Applications/Foo.app' }, { label: 'Open script', kind: 'open', path: '/repo/run.command' }, { label: 'Open link', kind: 'open', path: '/repo/looks-like-a-note.md' }, { label: 'Open missing', kind: 'open', path: '/repo/gone.md' }, { label: 'Open folder', kind: 'open', path: '/repo/plan-b' }, { label: 'Open note link', kind: 'open', path: '/repo/note-link.md' }] }] }
    const eng = engine(on, { guest: true, kitContract: 7, more: [{ id: 'gt', view: view as never, plugin: 'guest-x', root: GUEST_ROOT }] })
    eng.files.set(`${GUEST_ROOT}/panels/gt.json`, JSON.stringify({ id: 'gt', title: 'Guest Tree', contractVersion: 7, requiredState: [], sourceMarketplace: 'elsewhere' }))
    eng.store.set('consent:guest-x@elsewhere', 'show')
    eng.store.set('consent:guest-x/gt@elsewhere', 'show')
    eng.files.set('/Applications/Foo.app/Contents/Info.plist', 'x')
    eng.files.set('/repo/run.command', '#!/bin/sh')
    eng.files.set('/repo/plan-b/index.md', '# plan')
    // A link named like a note that points at a script: the real name is what is checked.
    eng.files.set('/repo/real-script.command', '#!/bin/sh')
    eng.links.set('/repo/looks-like-a-note.md', '/repo/real-script.command')
    // A link to a real note is opened by its real path, the one that was checked.
    eng.files.set('/repo/real-note.md', '# note')
    eng.links.set('/repo/note-link.md', '/repo/real-note.md')
    await $.session.start(START)
    const ui = await $.ui.mount({ ...PANE, surface })
    await settleLong(() => ui.find({ type: 'Button', text: /plan-b/ }))
    await ui.press({ key: (await ui.find({ type: 'Button', text: /plan-b/ }))?.key ?? '' })
    await settleLong(() => ui.find({ type: 'Button', text: /Open app/ }))
    const press = async (label: RegExp) => ui.press({ key: (await ui.find({ type: 'Button', text: label }))?.key ?? '' })
    await press(/Open app/)
    await press(/Open script/)
    await press(/Open link/)
    expect(eng.opens).toEqual([])
    // A refusal says why, in its own words; a path that cannot be read says it could not be opened.
    expect(eng.toasts.filter(t => t === 'Not opened: only a document or a plain folder opens from here')).toHaveLength(3)
    await press(/Open missing/)
    expect(eng.toasts.at(-1)).toBe('Could not open it')
    expect(eng.opens).toEqual([])
    await press(/Open folder/)
    await press(/Open note link/)
    expect(eng.opens).toEqual([['open', '/repo/plan-b'], ['open', '/repo/real-note.md']])
    await ui.unmount()
  })

  test(`a guest's open action is run by the host as a plain open, and its copy action copies (${surface})`, async ($, on) => {
    const eng = withTree(on)
    eng.files.set('/repo/plans-folder/plan-a/index.md', '# plan')
    await $.session.start(START)
    const ui = await $.ui.mount({ ...PANE, surface })
    await settleLong(() => ui.find({ type: 'Button', text: /plan-a/ }))
    await ui.press({ key: (await ui.find({ type: 'Button', text: /plan-a/ }))?.key ?? '' })
    await settleLong(() => ui.find({ type: 'Button', text: /^↗ Open/ }))
    await ui.press({ key: (await ui.find({ type: 'Button', text: /^↗ Open/ }))?.key ?? '' })
    expect(eng.opens).toContainEqual(['open', '/repo/plans-folder/plan-a/index.md'])
    await ui.press({ key: (await ui.find({ type: 'Button', text: /Copy continue command/ }))?.key ?? '' })
    expect(eng.copied.map(c => c.text)).toContain('/helper-plugin:continue-plan plan-a')
    await ui.unmount()
  })

  // Panel contract 8 (T-12-49, 2026-12-12): small `#71 ↗` pull request links, a count that is itself a link and opens the node's view
  // under the tree, and an Open in terminal button.
  const C8_VIEW = {
    title: 'Guest Tree',
    sections: [],
    tree: [
      { id: 'plan-a', label: 'plan-a', badge: { text: '1/2', level: 'info' }, view: true, links: [{ label: '#71', url: 'https://github.com/acme/repo/pull/71' }, { label: '#9', url: 'https://evil.example/acme/repo/pull/9' }], detail: ['plan-a (Plan A)'], actions: [{ label: 'Open in terminal', kind: 'terminal', path: '/repo/plans-folder/plan-a' }, { label: 'Open file in default viewer', kind: 'open', path: '/repo/plans-folder/plan-a/index.md' }], children: [
        { id: 'plan-a/ph1', label: 'Phase 1', badge: { text: 'done 1/1', level: 'ok' }, view: true, children: [{ id: 'plan-a/ph1/t1', label: 'T-1 first task', mark: '✓', finished: true }] },
        { id: 'plan-a/ph2', label: 'Phase 2', badge: { text: '', level: 'info' }, children: [{ id: 'plan-a/ph2/t2', label: 'T-2 second task', mark: '·' }] },
      ] },
    ],
  }
  const withC8 = (on: On, opts: { noGhostty?: boolean } = {}) => {
    const eng = engine(on, { guest: true, kitContract: 8, ...opts, more: [{ id: 'gt', view: C8_VIEW as never, plugin: 'guest-x', root: GUEST_ROOT }] })
    eng.files.set(`${GUEST_ROOT}/panels/gt.json`, JSON.stringify({ id: 'gt', title: 'Guest Tree', contractVersion: 8, requiredState: [], sourceMarketplace: 'elsewhere' }))
    eng.store.set('consent:guest-x@elsewhere', 'show')
    eng.store.set('consent:guest-x/gt@elsewhere', 'show')
    return eng
  }

  test(`a node with a view draws its count as a link with an arrow after its row, and its small links beside it (${surface})`, async ($, on) => {
    withC8(on)
    await $.session.start(START)
    const ui = await $.ui.mount({ ...PANE, surface })
    await settleLong(() => ui.find({ type: 'Button', text: /plan-a/ }))
    const row = (await ui.find({ type: 'Button', text: /plan-a/ }))?.props.label ?? ''
    expect(row).toMatch(/▸ plan-a/)
    expect(row).not.toContain('(1/2)')
    expect((await ui.find({ type: 'Button', text: /^\(1\/2\) ↗$/ }))).toBeDefined()
    expect((await ui.find({ type: 'Button', text: /^#71 ↗$/ }))).toBeDefined()
    // A node that is not a view keeps its brackets: here the second phase has no count, so nothing is drawn for it.
    await ui.unmount()
  })

  test(`pressing a count opens the node's view under the tree, with its children and buttons, and pressing it again closes it (${surface})`, async ($, on) => {
    withC8(on)
    await $.session.start(START)
    const ui = await $.ui.mount({ ...PANE, surface })
    await settleLong(() => ui.find({ type: 'Button', text: /^\(1\/2\) ↗$/ }))
    expect(await joined(ui)).not.toContain('View: plan-a')
    await ui.press({ key: (await ui.find({ type: 'Button', text: /^\(1\/2\) ↗$/ }))?.key ?? '' })
    await settleLong(async () => (await joined(ui)).includes('View: plan-a (1/2)'))
    // The view lists the node's children, one line each, and carries its buttons; the tree itself is not opened by it.
    expect(await ui.find({ type: 'Button', text: /· Phase 1/ })).toBeDefined()
    expect(await ui.find({ type: 'Button', text: /· Phase 2/ })).toBeDefined()
    expect(await ui.find({ type: 'Button', text: /^↗ Open in terminal/ })).toBeDefined()
    expect(await ui.find({ type: 'Button', text: /^↗ Open file in default viewer/ })).toBeDefined()
    await ui.press({ key: (await ui.find({ type: 'Button', text: /^\(1\/2\) ↗$/ }))?.key ?? '' })
    await settleLong(async () => !(await joined(ui)).includes('View: plan-a'))
    expect(await joined(ui)).toContain('Selected: plan-a (Plan A)')
    await ui.unmount()
  })

  test(`a pull request link opens the address in the browser, and a link to a host the person does not use is refused and said (${surface})`, async ($, on) => {
    const eng = withC8(on)
    await $.session.start(START)
    const ui = await $.ui.mount({ ...PANE, surface })
    await settleLong(() => ui.find({ type: 'Button', text: /^#71 ↗$/ }))
    await ui.press({ key: (await ui.find({ type: 'Button', text: /^#71 ↗$/ }))?.key ?? '' })
    await settleLong(async () => eng.opens.length > 0)
    expect(eng.opens).toEqual([['open', 'https://github.com/acme/repo/pull/71']])
    // A link to a host the person does not use promises nothing: it is drawn as plain `#9`, with no arrow, and pressing it says why.
    expect(await ui.find({ type: 'Button', text: /^#9 ↗$/ })).toBeUndefined()
    await ui.press({ key: (await ui.find({ type: 'Button', text: /^#9$/ }))?.key ?? '' })
    expect(eng.opens).toHaveLength(1)
    expect(eng.toasts.at(-1)).toBe('Not opened: only a pull request address on a host you use opens from here')
    await ui.unmount()
  })

  // Eval of PR 800 (TEST-3): the hosts a link may open on come from the marketplaces added on this machine, not only github.com.
  test(`a link opens on the host of a marketplace added on this machine, and a host that is no marketplace's is plain text (${surface})`, async ($, on) => {
    const view = { title: 'Guest Tree', sections: [], tree: [{ id: 'plan-d', label: 'plan-d', links: [{ label: '#5', url: 'https://git.corp.example/corp/market/pull/5' }, { label: '#6', url: 'https://other.example/corp/market/pull/6' }] }] }
    const eng = engine(on, { guest: true, kitContract: 8, more: [{ id: 'gt', view: view as never, plugin: 'guest-x', root: GUEST_ROOT }] })
    eng.files.set(`${GUEST_ROOT}/panels/gt.json`, JSON.stringify({ id: 'gt', title: 'Guest Tree', contractVersion: 8, requiredState: [], sourceMarketplace: 'elsewhere' }))
    eng.files.set(`${HOME}/.claude/plugins/known_marketplaces.json`, JSON.stringify({ 'corp-market': { source: { source: 'git', url: 'git@git.corp.example:corp/market.git' } } }))
    eng.store.set('consent:guest-x@elsewhere', 'show')
    eng.store.set('consent:guest-x/gt@elsewhere', 'show')
    await $.session.start(START)
    const ui = await $.ui.mount({ ...PANE, surface })
    await settleLong(() => ui.find({ type: 'Button', text: /^#5 ↗$/ }))
    await ui.press({ key: (await ui.find({ type: 'Button', text: /^#5 ↗$/ }))?.key ?? '' })
    await settleLong(async () => eng.opens.length > 0)
    expect(eng.opens).toEqual([['open', 'https://git.corp.example/corp/market/pull/5']])
    expect(await ui.find({ type: 'Button', text: /^#6$/ })).toBeDefined()
    expect(await ui.find({ type: 'Button', text: /^#6 ↗$/ })).toBeUndefined()
    await ui.unmount()
  })

  // Eval of PR 800 (Must Fix 1): one link that is not a pull request address does not take the guest's tree away; it is dropped and said.
  test(`a guest's tree with one bad link still draws, the bad link is dropped and the person is told once (${surface})`, async ($, on) => {
    const view = { title: 'Guest Tree', sections: [], tree: [{ id: 'plan-e', label: 'plan-e', links: [{ label: '#7', url: 'https://github.com/acme/repo/pull/7' }, { label: '#8', url: "https://github.com/acme/repo/pull/8'x" }] }] }
    const eng = engine(on, { guest: true, kitContract: 8, more: [{ id: 'gt', view: view as never, plugin: 'guest-x', root: GUEST_ROOT }] })
    eng.files.set(`${GUEST_ROOT}/panels/gt.json`, JSON.stringify({ id: 'gt', title: 'Guest Tree', contractVersion: 8, requiredState: [], sourceMarketplace: 'elsewhere' }))
    eng.store.set('consent:guest-x@elsewhere', 'show')
    eng.store.set('consent:guest-x/gt@elsewhere', 'show')
    await $.session.start(START)
    const ui = await $.ui.mount({ ...PANE, surface })
    await settleLong(() => ui.find({ type: 'Button', text: /^#7 ↗$/ }))
    expect(await ui.find({ type: 'Button', text: /plan-e/ })).toBeDefined()
    expect(await ui.find({ type: 'Button', text: /^#8/ })).toBeUndefined()
    await settleLong(async () => eng.toasts.some(t => /link/.test(t) && /dropped/.test(t)))
    expect(eng.toasts.filter(t => /link/.test(t) && /dropped/.test(t))).toEqual(['Guest Tree: 1 link was dropped because its address is not a pull request address on https'])
    await ui.unmount()
  })

  // Eval of PR 800 (MODS-1): a line in a view is cut to the pane, never wider than it, at the three measured widths.
  for (const cols of [54, 67, 90]) {
    test(`a long line in a node's view is cut to a ${cols} column pane, and so is a row with small links (${surface})`, async ($, on) => {
      const long = 'T-1 ' + 'a very long task title that goes on and on '.repeat(5)
      const view = { title: 'Guest Tree', sections: [], tree: [{ id: 'plan-f', label: 'plan-f', badge: { text: '1/2', level: 'info' }, view: true, links: [{ label: '#71', url: 'https://github.com/acme/repo/pull/71' }], children: [{ id: 'plan-f/t1', label: long }, { id: 'plan-f/t2', label: 'T-2 short' }] }] }
      const eng = engine(on, { guest: true, kitContract: 8, more: [{ id: 'gt', view: view as never, plugin: 'guest-x', root: GUEST_ROOT }] })
      eng.files.set(`${GUEST_ROOT}/panels/gt.json`, JSON.stringify({ id: 'gt', title: 'Guest Tree', contractVersion: 8, requiredState: [], sourceMarketplace: 'elsewhere' }))
      eng.store.set('consent:guest-x@elsewhere', 'show')
      eng.store.set('consent:guest-x/gt@elsewhere', 'show')
      await $.session.start(START)
      const ui = await $.ui.mount({ ...PANE, surface, props: { ...PANE.props, bodyColumns: cols } })
      await settleLong(() => ui.find({ type: 'Button', text: /^\(1\/2\) ↗$/ }))
      await ui.press({ key: (await ui.find({ type: 'Button', text: /^\(1\/2\) ↗$/ }))?.key ?? '' })
      await settleLong(async () => (await joined(ui)).includes('View: plan-f'))
      const row = await ui.find({ type: 'Button', text: /T-1 a very long/ })
      expect(row).toBeDefined()
      for (const b of await ui.findAll({ type: 'Button' })) if (/^[✓·] /.test(b.text ?? '')) expect(cellWidth(b.text ?? ''), b.text).toBeLessThanOrEqual(cols - 4)
      await ui.unmount()
    })
  }

  test(`Open in terminal opens a new tab of the chosen terminal in the node's folder through the launcher, and says so (${surface})`, async ($, on) => {
    const eng = withC8(on)
    eng.files.set('/repo/plans-folder/plan-a/index.md', '# plan')
    await $.session.start(START)
    const ui = await $.ui.mount({ ...PANE, surface })
    await settleLong(() => ui.find({ type: 'Button', text: /plan-a/ }))
    await ui.press({ key: (await ui.find({ type: 'Button', text: /plan-a/ }))?.key ?? '' })
    await settleLong(() => ui.find({ type: 'Button', text: /^↗ Open in terminal/ }))
    await ui.press({ key: (await ui.find({ type: 'Button', text: /^↗ Open in terminal/ }))?.key ?? '' })
    await settleLong(async () => eng.ran.some(a => a[0] === '/usr/bin/osascript' && a.includes('/repo/plans-folder/plan-a')))
    const call = eng.ran.filter(a => a[0] === '/usr/bin/osascript').at(-1) ?? []
    expect(call.at(-2)).toBe('/repo/plans-folder/plan-a')
    expect(call.at(-1)).toMatch(/^\/bin\/bash \/.*\/scripts\/open-in-tab\.sh folder \/repo\/plans-folder\/plan-a$/)
    // Nothing but the terminal script ran: no plain open for a folder.
    expect(eng.opens).toEqual([])
    await settleLong(async () => eng.toasts.includes('Opened plan-a in a new tab'))
    expect(eng.toasts).toContain('Opened plan-a in a new tab')
    await ui.unmount()
  })

  test(`Open in terminal for a folder a command cannot carry says so and runs nothing (${surface})`, async ($, on) => {
    const view = { title: 'Guest Tree', sections: [], tree: [{ id: 'plan-c', label: 'plan-c', detail: ['plan-c'], actions: [{ label: 'Open in terminal', kind: 'terminal', path: '/repo/my plans/plan-c' }] }] }
    const eng = engine(on, { guest: true, kitContract: 8, more: [{ id: 'gt', view: view as never, plugin: 'guest-x', root: GUEST_ROOT }] })
    eng.files.set(`${GUEST_ROOT}/panels/gt.json`, JSON.stringify({ id: 'gt', title: 'Guest Tree', contractVersion: 8, requiredState: [], sourceMarketplace: 'elsewhere' }))
    eng.store.set('consent:guest-x@elsewhere', 'show')
    eng.store.set('consent:guest-x/gt@elsewhere', 'show')
    await $.session.start(START)
    const ui = await $.ui.mount({ ...PANE, surface })
    await settleLong(() => ui.find({ type: 'Button', text: /plan-c/ }))
    await ui.press({ key: (await ui.find({ type: 'Button', text: /plan-c/ }))?.key ?? '' })
    await settleLong(() => ui.find({ type: 'Button', text: /^↗ Open in terminal/ }))
    await ui.press({ key: (await ui.find({ type: 'Button', text: /^↗ Open in terminal/ }))?.key ?? '' })
    await settleLong(async () => eng.toasts.some(t => t.startsWith('Cannot open in a terminal')))
    expect(eng.toasts.at(-1)).toBe('Cannot open in a terminal: that folder has a character a terminal command cannot carry')
    expect(eng.ran.filter(a => a[0] === '/usr/bin/osascript' && a.includes('/repo/my plans/plan-c'))).toEqual([])
    await ui.unmount()
  })

  // T-12-26b: a built-in panel yields to an installed, shown guest that declares its id, so the person never sees two plan panels.
  const GP_DECL = JSON.stringify({ id: 'plan', title: 'Guest Plan', contractVersion: 5, requiredState: [], sourceMarketplace: 'elsewhere' })
  const GP_VIEW = { title: 'Guest Plan', sections: [], commands: [{ label: 'Go', command: '/guest-x:plan-go' }] }
  const withPlanGuest = (on: On) => {
    const eng = engine(on, { guest: true, kitContract: 5, more: [{ id: 'plan', view: GP_VIEW, plugin: 'guest-x', root: GUEST_ROOT }] })
    eng.files.set(`${GUEST_ROOT}/panels/plan.json`, GP_DECL)
    eng.store.set('consent:guest-x@elsewhere', 'show')
    eng.store.set('consent:guest-x/plan@elsewhere', 'show')
    return eng
  }

  // 0.38.0: the view and the ticked squares are kept in the Dashboard settings file, so a new session opens as the last one was left.
  test(`a new session opens in the view /config kept, and a press writes the view back (${surface})`, async ($, on) => {
    const eng = engine(on, { config: { 'marketplace-dashboard.view': 'one', 'marketplace-dashboard.one': 'sessions', 'marketplace-dashboard.feed': 'sessions' } })
    await $.session.start(START)
    const ui = await $.ui.mount({ ...PANE, surface })
    await settleLong(async () => (await ui.find({ type: 'Button', key: 'nav:single' }))?.text === '(\u2022) One at a time')
    expect((await ui.find({ type: 'Button', key: 'nav:single' }))?.text).toBe('(\u2022) One at a time')
    await ui.press({ key: 'nav:feed' })
    await settleLong(async () => eng.configSets.some(c => c.key === 'marketplace-dashboard.view' && c.value === 'feed'))
    expect(eng.configSets).toContainEqual({ key: 'marketplace-dashboard.view', value: 'feed' })
    // the ticked squares were not reset by the visit
    expect(eng.configSets.filter(c => c.key === 'marketplace-dashboard.feed').every(c => c.value === 'sessions')).toBe(true)
    await ui.unmount()
  })

  // T-13-21 (D-22): a plugin may ship more panels in panels/<id>.json. guest-x ships its first panel as panel.json
  // (Guest X) and a second as panels/gz.json (Guest Z), registered under its own id.
  const GZ_VIEW = { title: 'Guest Z', sections: [], commands: [{ label: 'More', command: '/guest-x:more' }] }
  const GZ_DECL = JSON.stringify({ id: 'gz', title: 'Guest Z', contractVersion: 4, requiredState: [], sourceMarketplace: 'elsewhere' })
  const withSecond = (on: On, opts: { kitContract?: number; config?: Record<string, string>; second?: string } = {}) => {
    const eng = engine(on, { guest: true, kitContract: opts.kitContract ?? 4, more: [{ id: 'gz', view: GZ_VIEW, plugin: 'guest-x', root: GUEST_ROOT }], ...(opts.config ? { config: opts.config } : {}) })
    eng.files.set(`${GUEST_ROOT}/panels/gz.json`, opts.second ?? GZ_DECL)
    return eng
  }

  test(`a plugin's second panel is read from panels/, and display consent is asked for it apart from the first (${surface})`, async ($, on) => {
    const eng = withSecond(on)
    eng.store.set('consent:guest-x@elsewhere', 'show')
    await $.session.start(START)
    const ui = await $.ui.mount({ ...PANE, surface })
    await settleLong(() => ui.find({ type: 'Button', text: /^Show/ }))
    // The first panel was answered long ago and shows; the second is a new question under its own key.
    expect(await ui.find({ type: 'Text', text: /guest-x:go/ })).toBeDefined()
    expect(await ui.find({ type: 'Text', text: /guest-x:more/ })).toBeUndefined()
    expect(await joined(ui)).toContain('Show panel from guest-x (elsewhere)?')
    await ui.press({ key: (await ui.find({ type: 'Button', text: /^Show/ }))?.key ?? '' })
    await settleLong(() => ui.find({ type: 'Text', text: /guest-x:more/ }))
    expect(eng.store.get('consent:guest-x/gz@elsewhere')).toBe('show')
    expect(eng.store.get('consent:guest-x@elsewhere')).toBe('show')
    expect(await ui.find({ type: 'Text', text: /guest-x:go/ })).toBeDefined()
    await ui.unmount()
  })

  test(`hiding the second panel leaves the first drawn, and is kept for the second alone (${surface})`, async ($, on) => {
    const eng = withSecond(on)
    eng.store.set('consent:guest-x@elsewhere', 'show')
    await $.session.start(START)
    const ui = await $.ui.mount({ ...PANE, surface })
    await settleLong(() => ui.find({ type: 'Button', text: /^Hide/ }))
    await ui.press({ key: (await ui.find({ type: 'Button', text: /^Hide/ }))?.key ?? '' })
    await settleLong(() => ui.find({ type: 'Text', text: /hidden, as you chose/ }))
    expect(eng.store.get('consent:guest-x/gz@elsewhere')).toBe('hide')
    expect(eng.store.get('consent:guest-x@elsewhere')).toBe('show')
    expect(await joined(ui)).toContain('Guest Z (guest-x): hidden, as you chose')
    expect(await ui.find({ type: 'Text', text: /guest-x:go/ })).toBeDefined()
    await ui.unmount()
  })

  test(`a pin on the second panel is its own: the first stays unpinned (${surface})`, async ($, on) => {
    const eng = withSecond(on, { config: { 'marketplace-dashboard.sticky': 'sessions,guest-x/gz' } })
    eng.store.set('consent:guest-x@elsewhere', 'show')
    eng.store.set('consent:guest-x/gz@elsewhere', 'show')
    await $.session.start(START)
    const ui = await $.ui.mount({ ...PANE, surface })
    await settleLong(() => ui.find({ type: 'Text', text: /^── Guest Z/ }))
    expect((await ui.find({ type: 'Text', text: /^── Guest Z/ }))?.text).toMatch(/^── Guest Z \(pinned\)/)
    expect((await ui.find({ type: 'Text', text: /^── Guest X/ }))?.text).not.toMatch(/\(pinned\)/)
    await ui.unmount()
  })

  test(`a malformed second file greys out only that panel: the first still draws, the reason is named (${surface})`, async ($, on) => {
    const eng = withSecond(on, { second: '{ not json' })
    eng.store.set('consent:guest-x@elsewhere', 'show')
    await $.session.start(START)
    const ui = await $.ui.mount({ ...PANE, surface })
    await settleLong(() => ui.find({ type: 'Text', text: /guest-x:go/ }))
    await settleLong(() => ui.find({ type: 'Text', text: /panels\/gz\.json is not valid JSON/ }))
    expect(await ui.find({ type: 'Text', text: /guest-x:go/ })).toBeDefined()
    expect(await joined(ui)).toContain('gz (guest-x): panels/gz.json is not valid JSON')
    expect(await ui.find({ type: 'Text', text: /guest-x:more/ })).toBeUndefined()
    await ui.unmount()
  })

  test(`a kit older than contract 4 refuses the second panel in the usual words and still draws the first (${surface})`, async ($, on) => {
    const eng = withSecond(on, { kitContract: 3 })
    eng.store.set('consent:guest-x@elsewhere', 'show')
    await $.session.start(START)
    const ui = await $.ui.mount({ ...PANE, surface })
    await settleLong(() => ui.find({ type: 'Text', text: /needs panel contract 4/ }))
    expect(await joined(ui)).toContain('needs panel contract 4, mod-kit has 3')
    expect(await ui.find({ type: 'Text', text: /guest-x:go/ })).toBeDefined()
    await ui.unmount()
  })

  test(`a file in panels/ with an unsafe name is never opened, and the pane says so (${surface})`, async ($, on) => {
    const eng = withSecond(on)
    eng.files.set(`${GUEST_ROOT}/panels/Bad Name.json`, GZ_DECL)
    eng.store.set('consent:guest-x@elsewhere', 'show')
    await $.session.start(START)
    const ui = await $.ui.mount({ ...PANE, surface })
    await settleLong(() => ui.find({ type: 'Text', text: /could not read panels\/ of guest-x/ }))
    expect(await joined(ui)).toContain('could not read panels/ of guest-x: not read, not a safe panel file name: Bad Name.json')
    await ui.unmount()
  })

  test(`the full check of an extra panel is run on its own file, named extra, and answered per panel (${surface})`, async ($, on) => {
    const eng = withSecond(on, {})
    eng.store.set('consent:guest-x@elsewhere', 'show')
    eng.store.set('consent:guest-x/gz@elsewhere', 'show')
    await $.session.start(START)
    const ui = await $.ui.mount({ ...PANE, surface })
    await settleLong(async () => eng.ran.some(a => a.includes('--extra')))
    const checks = eng.ran.filter(a => a[1]?.endsWith('/validators/panel_check.py'))
    expect(checks.find(a => a.includes(`${GUEST_ROOT}/panels/gz.json`))).toEqual(expect.arrayContaining(['--extra', 'gz', '--plugin', 'guest-x']))
    expect(checks.find(a => a.includes(`${GUEST_ROOT}/panel.json`))?.includes('--extra')).toBe(false)
    await ui.unmount()
  })

  // T-07-02b, T-12-26f: the built-in Next steps panel reads the next-steps file of the marketplace this Dashboard
  // was installed from (a ticked marketplace adds its steps). The names are made up: the Dashboard holds no
  // marketplace, plugin or host name. corp-market is a git marketplace on its own host, where gamma is listed and
  // installed, PR #5 would add alpha and beta, and PR #10 has a newer gamma. gh reads the default branch and the
  // open PRs, once per 30 minutes; the manifest is read from the marketplace's folder on this machine.
  const CORP_PRS = 'https://git.corp.example/corp/market/pull/'
  const corpPr = (number: number, plugins: string[]) => ({
    number,
    url: `${CORP_PRS}${number}`,
    isDraft: false,
    isCrossRepository: false,
    baseRefName: 'main',
    author: { login: 'some-author' },
    files: [{ path: '.claude-plugin/marketplace.json' }, ...plugins.map(p => ({ path: `plugins/${p}/VERSION` }))],
  })
  const NEXT_STEPS = [
    { id: 'plan-work', title: 'Plan a piece of work', skill: 'alpha:create', plugin: 'alpha', group: 'core' },
    { id: 'committee-review', title: 'Get a scored committee review', skill: 'beta:review', plugin: 'beta', group: 'core' },
    { id: 'templates', title: 'Analyse the templates', skill: 'gamma:analyse', plugin: 'gamma', group: 'discovery' },
    { id: 'build-skill', title: 'Build or edit a skill', skill: 'delta:build', plugin: 'delta', group: 'authors' },
  ]
  const NEXT = JSON.stringify({ version: 1, approvalPrs: true, copyPrefixes: ['corp-'], steps: NEXT_STEPS })
  const PLUGINS = `${HOME}/.claude/plugins`
  const KNOWN = JSON.stringify({
    'corp-market': { source: { source: 'git', url: 'git@git.corp.example:corp/market.git' }, installLocation: `${PLUGINS}/marketplaces/corp-market` },
    'acme-market': { source: { source: 'github', repo: 'acme/market' }, installLocation: `${PLUGINS}/marketplaces/acme-market` },
  })
  const DASH_FROM = (marketplace: string) => ({ name: 'marketplace-dashboard', marketplace, root: '/dash', version: '0.44.0' })
  const GAMMA = { name: 'gamma', marketplace: 'corp-market', root: '/ds', version: '0.5.3' }
  // A marketplace's folder as Claude Code keeps it: its next steps file (when it has one) and its manifest.
  const market = (eng: ReturnType<typeof engine>, name: string, file: string | undefined, plugins: string[]) => {
    if (file !== undefined) eng.files.set(`${PLUGINS}/marketplaces/${name}/.claude-plugin/next-steps.json`, file)
    eng.files.set(`${PLUGINS}/marketplaces/${name}/.claude-plugin/marketplace.json`, JSON.stringify({ name, plugins: plugins.map(p => ({ name: p })) }))
    eng.files.set(`${PLUGINS}/known_marketplaces.json`, KNOWN)
  }
  const nextEngine = (on: On, extra: Partial<Parameters<typeof engine>[1]> = {}) => {
    const eng = engine(on, {
      extra: [DASH_FROM('corp-market'), GAMMA],
      ghPrs: [corpPr(5, ['alpha', 'extra-tool', 'beta']), corpPr(10, ['gamma'])],
      ...extra,
    })
    market(eng, 'corp-market', NEXT, ['gamma', 'zeta'])
    return eng
  }

  test(`Next steps shows Help approve, an update waiting, and the install path, from real wiring (${surface})`, async ($, on) => {
    const eng = nextEngine(on)
    await $.session.start(START)
    const ui = await $.ui.mount({ ...PANE, surface })
    const has = (re: RegExp) => ui.find({ type: 'Text', text: re })
    await settleLong(() => has(/Help approve: PR #5 by @some-author \(below\)/))
    expect((await has(/Plan a piece of work/))?.text).toContain('Help approve: PR #5 by @some-author (below)')
    expect((await has(/Get a scored committee review/))?.text).toContain('Help approve: PR #5')
    // gamma is installed: its step is one row with the ok mark and its skill command, and one Copy button beside it (no separate list).
    const templates = (await ui.findAll({ type: 'Text' })).filter(t => /Analyse the templates/.test(t.text ?? ''))
    expect(templates.map(t => t.text?.trim())).toContain('\u2713 Analyse the templates: /gamma:analyse')
    expect(await joined(ui)).toContain('Not in corp-market yet')
    // Each PR once, under one heading, with its link.
    expect(await has(/Waiting on approval in corp-market/)).not.toBe(undefined)
    // The link is too long to sit beside its label in a pane, so it is drawn on its own
    // line directly under the PR's line, indented (rowLines), never cut.
    const lines = await lineTexts(ui)
    for (const [n, re] of [[5, /PR #5 by @some-author: adds alpha, beta/], [10, /PR #10 by @some-author: updates gamma/]] as const) {
      const at = lines.findIndex(l => re.test(l))
      expect(at).toBeGreaterThanOrEqual(0)
      expect(lines[at + 1]?.trim()).toBe(`${CORP_PRS}${n}`)
    }
    expect((await has(/steps ready/))?.text).toContain('2 PRs waiting on approval in corp-market')
    // Default branch, then PRs to that branch, on the host the marketplace was added from: once, not on every refresh.
    // The manifest is the folder's, so gh is never asked for it.
    const gh = () => eng.ran.filter(a => a[0] === 'gh')
    expect(gh().map(a => a.slice(0, 3))).toEqual([['gh', 'api', '--hostname'], ['gh', 'pr', 'list']])
    expect(gh()[0]).toContain('git.corp.example')
    expect(gh()[1]).toContain('--base=main')
    expect(gh()[1]).toContain('git.corp.example/corp/market')
    // gh runs from the plugin's folder, never the repo the session is in.
    expect(eng.ghCwds.every(c => typeof c === 'string' && c.endsWith('marketplace-dashboard'))).toBe(true)
    await $.tool.call({ tool: 'Skill', skill: 'marketplace-dashboard:show-dashboard' })
    expect(gh().length).toBe(2)
    await ui.unmount()
  })

  test(`the steps come from the marketplace the Dashboard was installed from, and a copy installed from another marketplace counts as ready (${surface})`, async ($, on) => {
    // ADV-003: this Dashboard came from acme-market; corp-gamma came from corp-market, a prefix its file names.
    const eng = engine(on, { extra: [DASH_FROM('acme-market'), { ...GAMMA, name: 'corp-gamma' }], ghPrs: [] })
    market(eng, 'acme-market', NEXT, ['alpha', 'beta', 'gamma', 'delta'])
    await $.session.start(START)
    const ui = await $.ui.mount({ ...PANE, surface })
    const has = (re: RegExp) => ui.find({ type: 'Text', text: re })
    await settleLong(() => has(/steps ready/))
    await settleLong(async () => eng.ran.some(a => a[0] === 'gh' && a[1] === 'pr'))
    // The PR check has ended once no row says it is checking (MOD-802).
    await settleLong(async () => !(await ui.findAll({ type: 'Text' })).some(t => /checking/.test(t.text ?? '')))
    const texts = (await ui.findAll({ type: 'Text' })).map(t => t.text ?? '').join('\n')
    expect(texts).toContain('/corp-gamma:analyse')
    expect(texts).not.toContain('/plugin install gamma@acme-market')
    expect(texts).toContain('/plugin install alpha@acme-market')
    expect(eng.ran.find(a => a[0] === 'gh' && a[1] === 'pr')).toContain('acme/market')
    await ui.unmount()
  })

  test(`a Dashboard with no install record and no marketplace ticked says there is no marketplace to read, and asks gh nothing; ticking one reads its file (${surface})`, async ($, on) => {
    const eng = engine(on, { extra: [GAMMA], ghPrs: [], config: { 'marketplace-dashboard.feed': 'all', 'marketplace-dashboard.marketplaces': '' } })
    market(eng, 'corp-market', NEXT, ['gamma'])
    await $.session.start(START)
    const ui = await $.ui.mount({ ...PANE, surface })
    await settleLong(() => ui.find({ type: 'Text', text: /was not installed from a marketplace/ }))
    expect(await joined(ui)).toContain('This Dashboard was not installed from a marketplace: tick one in the Config panel (Marketplaces to read and trust)')
    expect(eng.ran.some(a => a[0] === 'gh')).toBe(false)
    // Ticking one in the Config panel reads that marketplace's file.
    await pickSetting(ui as never, 'marketplace-dashboard.marketplaces', 'corp-market')
    await settleLong(() => ui.find({ type: 'Text', text: /Plan a piece of work/ }))
    expect(await ui.find({ type: 'Text', text: /Plan a piece of work/ })).toBeDefined()
    await ui.unmount()
  })

  test(`a marketplace with no next steps file says so plainly, and asks gh nothing (${surface})`, async ($, on) => {
    const eng = engine(on, { extra: [DASH_FROM('acme-market')], ghPrs: [] })
    market(eng, 'acme-market', undefined, ['alpha'])
    await $.session.start(START)
    const ui = await $.ui.mount({ ...PANE, surface })
    await settleLong(() => ui.find({ type: 'Text', text: /acme-market has no next steps/ }))
    expect(await joined(ui)).toContain('acme-market has no next steps: nothing to suggest from it')
    expect(eng.ran.some(a => a[0] === 'gh')).toBe(false)
    await ui.unmount()
  })

  // A public marketplace has no approval queue to show (design eval 2026-12-10, D1 to D3): a file that does not ask for it draws
  // no PR line, runs no gh, and its install commands name the marketplace the Dashboard came from, never another.
  test(`a marketplace whose file does not ask for pull requests draws no PR line and asks gh nothing, and installs from its own name (${surface})`, async ($, on) => {
    const eng = engine(on, { extra: [DASH_FROM('acme-market')], ghPrs: [corpPr(5, ['alpha'])] })
    market(eng, 'acme-market', JSON.stringify({ version: 1, steps: NEXT_STEPS }), ['alpha', 'beta', 'gamma', 'delta'])
    await $.session.start(START)
    const ui = await $.ui.mount({ ...PANE, surface })
    await settleLong(() => ui.find({ type: 'Text', text: /steps ready/ }))
    const text = await joined(ui)
    expect(text).toContain('/plugin install alpha@acme-market')
    expect(text).not.toMatch(/PR #|waiting on approval|Help approve|could not be checked|turned off/)
    expect(eng.ran.some(a => a[0] === 'gh')).toBe(false)
    await ui.unmount()
  })

  // Review of the pull request: when the install marketplace has no file, the steps come from the ticked one, and say so.
  test(`when the install marketplace has no next steps file, the ticked marketplace's steps are drawn with its own name on their commands (${surface})`, async ($, on) => {
    const SECOND = JSON.stringify({ version: 1, steps: [{ id: 'second-step', title: 'Try the second thing', skill: 'omega:go', plugin: 'omega', group: 'core' }] })
    const eng = engine(on, { extra: [DASH_FROM('corp-market'), { name: 'zeta', marketplace: 'acme-market', root: '/z', version: '1.0.0' }], ghPrs: [], config: { 'marketplace-dashboard.feed': 'all', 'marketplace-dashboard.marketplaces': 'acme-market' } })
    market(eng, 'corp-market', undefined, ['gamma'])
    market(eng, 'acme-market', SECOND, ['omega'])
    await $.session.start(START)
    const ui = await $.ui.mount({ ...PANE, surface })
    await settleLong(() => ui.find({ type: 'Text', text: /Try the second thing/ }))
    const text = await joined(ui)
    expect(text).toContain('/plugin install omega@acme-market')
    expect(text).not.toContain('@corp-market')
    await ui.unmount()
  })

  test(`a hand-edited marketplaces value that is not a list of names is ignored: the install marketplace is read and no folder is made from it (${surface})`, async ($, on) => {
    const eng = nextEngine(on, { config: { 'marketplace-dashboard.marketplaces': '../etc' }, ghPrs: [] })
    await $.session.start(START)
    const ui = await $.ui.mount({ ...PANE, surface })
    await settleLong(() => ui.find({ type: 'Text', text: /steps ready/ }))
    expect(await joined(ui)).toContain('Plan a piece of work')
    expect(eng.readPaths.some(p => p.includes('..'))).toBe(false)
    await ui.unmount()
  })

  test(`the folder of a marketplace that is no longer recorded is not read (${surface})`, async ($, on) => {
    const eng = nextEngine(on, { config: { 'marketplace-dashboard.marketplaces': 'corp-market' }, ghPrs: [] })
    // corp-market's folder is still there (nextEngine made it), but the record lists only acme-market.
    eng.files.set(`${PLUGINS}/known_marketplaces.json`, JSON.stringify({ 'acme-market': JSON.parse(KNOWN)['acme-market'] }))
    await $.session.start(START)
    const ui = await $.ui.mount({ ...PANE, surface })
    await settleLong(() => ui.find({ type: 'Text', text: /corp-market has no next steps/ }))
    expect(await joined(ui)).toContain('corp-market has no next steps: nothing to suggest from it')
    expect(eng.ran.some(a => a[0] === 'gh')).toBe(false)
    await ui.unmount()
  })

  // Seen live on 0.55.10: the steps of a marketplace that was unticked were still drawn ("not respecting settings").
  // A marketplace unticked in "Show panels from these marketplaces" is not read for Next steps either, the install one included. (An old nextSteps
  // value is read only when no marketplaces value is stored, which this engine always stores, so the filter on it is not wired here.)
  test(`an unticked install marketplace is not read for Next steps: the ticked marketplace's steps are drawn and no gh runs (${surface})`, async ($, on) => {
    const SECOND = JSON.stringify({ version: 1, steps: [{ id: 'second-step', title: 'Try the second thing', skill: 'omega:go', plugin: 'omega', group: 'core' }] })
    const eng = nextEngine(on, { config: { 'marketplace-dashboard.hiddenMarketplaces': 'corp-market', 'marketplace-dashboard.marketplaces': 'acme-market' } })
    market(eng, 'acme-market', SECOND, ['omega'])
    await $.session.start(START)
    const ui = await $.ui.mount({ ...PANE, surface })
    await settleLong(() => ui.find({ type: 'Text', text: /Try the second thing/ }))
    const text = await joined(ui)
    expect(text).not.toContain('Plan a piece of work')
    expect(text).not.toContain('corp-market')
    expect(eng.readPaths.some(p => p.includes('marketplaces/corp-market/.claude-plugin/next-steps.json'))).toBe(false)
    expect(eng.ran.some(a => a[0] === 'gh')).toBe(false)
    await ui.unmount()
  })

  test(`with every marketplace unticked Next steps says so and reads no file (${surface})`, async ($, on) => {
    const eng = nextEngine(on, { config: { 'marketplace-dashboard.hiddenMarketplaces': 'corp-market', 'marketplace-dashboard.marketplaces': '' } })
    await $.session.start(START)
    const ui = await $.ui.mount({ ...PANE, surface })
    await settleLong(() => ui.find({ type: 'Text', text: /unticked/ }))
    const text = await joined(ui)
    expect(text).toContain('Every marketplace this Dashboard reads is unticked')
    expect(text).not.toContain('Plan a piece of work')
    expect(eng.readPaths.some(p => p.endsWith('next-steps.json'))).toBe(false)
    expect(eng.ran.some(a => a[0] === 'gh')).toBe(false)
    await ui.unmount()
  })

  test(`when the settings file cannot be read Next steps is held back and says why, like the guest panels (${surface})`, async ($, on) => {
    // The default pull requests are left in, and the file asks for them, so a gh run would show.
    const eng = nextEngine(on)
    eng.lock.listFails = true
    await $.session.start(START)
    const ui = await $.ui.mount({ ...PANE, surface })
    await settleLong(() => ui.find({ type: 'Text', text: /Next steps is held back/ }))
    expect(await joined(ui)).not.toContain('Plan a piece of work')
    expect(eng.readPaths.some(p => p.endsWith('next-steps.json'))).toBe(false)
    expect(eng.ran.some(a => a[0] === 'gh')).toBe(false)
    await ui.unmount()
  })

  // The new Next steps states fit the three measured pane widths.
  for (const cols of [54, 67, 90]) {
    for (const [name, config, listFails] of [['every marketplace unticked', { 'marketplace-dashboard.hiddenMarketplaces': 'corp-market', 'marketplace-dashboard.marketplaces': '' }, false], ['settings file unreadable', {}, true]] as const) {
      test(`at ${cols} columns Next steps with ${name} fits the pane (${surface})`, async ($, on) => {
        const eng = nextEngine(on, { ghPrs: [], config })
        eng.lock.listFails = listFails
        await $.session.start(START)
        const ui = await $.ui.mount({ ...PANE, surface, props: { ...PANE.props, bodyColumns: cols } })
        await settleLong(async () => /unticked|held back/.test(await joined(ui)) || undefined)
        const lines = await lineTexts(ui)
        for (const line of lines) expect(cellWidth(line), line).toBeLessThanOrEqual(cols)
        await ui.unmount()
      })
    }
  }

  test(`a next steps file cannot send gh anywhere: only the repo the marketplace was added from is asked (${surface})`, async ($, on) => {
    const sly = JSON.stringify({ version: 1, approvalPrs: true, repo: 'evil.example/o/r', marketplaces: { 'corp-market': { repo: 'evil.example/o/r', add: 'o/r' } }, steps: NEXT_STEPS })
    const eng = engine(on, { extra: [DASH_FROM('corp-market'), GAMMA], ghPrs: [corpPr(5, ['alpha'])] })
    market(eng, 'corp-market', sly, ['gamma'])
    await $.session.start(START)
    const ui = await $.ui.mount({ ...PANE, surface })
    await settleLong(() => ui.find({ type: 'Text', text: /Help approve: PR #5/ }))
    const gh = eng.ran.filter(a => a[0] === 'gh')
    expect(gh.length).toBe(2)
    expect(gh.every(a => !a.join(' ').includes('evil.example'))).toBe(true)
    expect(gh.every(a => a.join(' ').includes('git.corp.example'))).toBe(true)
    await ui.unmount()
  })

  test(`a gh that is not logged in is named, with the login command, and gh's own text is not shown (${surface})`, async ($, on) => {
    nextEngine(on, { ghFails: true, ghExit: 4, ghStderr: 'To get started with GitHub CLI, please run:  gh auth login \u001b[31m<x>' })
    await $.session.start(START)
    const ui = await $.ui.mount({ ...PANE, surface })
    const has = (re: RegExp) => ui.find({ type: 'Text', text: re })
    await settleLong(() => has(/could not be checked/))
    expect(await joined(ui)).toContain('gh is not logged in to git.corp.example: run gh auth login --hostname git.corp.example')
    const texts = (await ui.findAll({ type: 'Text' })).map(t => t.text ?? '').join('\n')
    expect(texts).not.toContain('To get started')
    await ui.unmount()
  })

  test(`one fetch at a time, and a Refresh during it fetches again once it ends (${surface})`, async ($, on) => {
    let release = () => {}
    const gate = new Promise<void>(r => (release = r))
    const eng = nextEngine(on, { ghGate: gate, config: { 'marketplace-dashboard.feed': 'all' } })
    await $.session.start(START)
    const ui = await $.ui.mount({ ...PANE, surface })
    const lists = () => eng.ran.filter(a => a[0] === 'gh' && a[1] === 'api' && a.includes('--jq')).length
    await settleLong(async () => lists() === 1)
    // While it waits on gh, more draws start no second fetch, and it says it is checking.
    await $.tool.call({ tool: 'Skill', skill: 'marketplace-dashboard:show-dashboard' })
    expect(lists()).toBe(1)
    expect((await ui.find({ type: 'Text', text: /steps ready/ }))?.text ?? '').not.toContain('could not be checked')
    await ui.press({ key: 'Refresh:' })
    expect(lists()).toBe(1)
    release()
    await settleLong(async () => lists() === 2)
    expect(lists()).toBe(2)
    await settleLong(() => ui.find({ type: 'Text', text: /Help approve/ }))
    await ui.unmount()
  })

  test(`with the override on auto, a copy under another marketplace's prefix is treated as missing too (${surface})`, async ($, on) => {
    const eng = engine(on, { extra: [DASH_FROM('acme-market'), { ...GAMMA, name: 'corp-gamma' }], ghPrs: [], env: { MARKETPLACE_DASHBOARD_TREAT_AS_MISSING: 'gamma' } })
    market(eng, 'acme-market', NEXT, ['alpha', 'beta', 'gamma', 'delta'])
    await $.session.start(START)
    const ui = await $.ui.mount({ ...PANE, surface })
    await settleLong(() => ui.find({ type: 'Text', text: /treating gamma/ }))
    const texts = (await ui.findAll({ type: 'Text' })).map(t => t.text ?? '').join('\n')
    expect(texts).not.toContain('/corp-gamma:analyse')
    await ui.unmount()
  })

  // Several marketplaces ticked: Next steps draws each one's file, a step once, and an install command names the marketplace it came from.
  test(`ticking a second marketplace draws its steps with the install marketplace's, and each install command names its own marketplace (${surface})`, async ($, on) => {
    const SECOND = JSON.stringify({ version: 1, steps: [{ id: 'second-step', title: 'Try the second thing', skill: 'omega:go', plugin: 'omega', group: 'core' }, NEXT_STEPS[0]] })
    const eng = nextEngine(on, { extra: [DASH_FROM('corp-market'), GAMMA, { name: 'zeta', marketplace: 'acme-market', root: '/z', version: '1.0.0' }], ghPrs: [], config: { 'marketplace-dashboard.feed': 'all', 'marketplace-dashboard.marketplaces': '' } })
    market(eng, 'acme-market', SECOND, ['omega', 'alpha'])
    market(eng, 'corp-market', NEXT, ['gamma', 'alpha'])
    await $.session.start(START)
    const ui = await $.ui.mount({ ...PANE, surface })
    await settleLong(() => ui.find({ type: 'Text', text: /steps ready/ }))
    expect(await joined(ui)).not.toContain('Try the second thing')
    await pickSetting(ui as never, 'marketplace-dashboard.marketplaces', 'acme-market')
    await settleLong(() => ui.find({ type: 'Text', text: /Try the second thing/ }))
    const text = await joined(ui)
    expect(text).toContain('/plugin install omega@acme-market')
    // alpha is named by both files: drawn once, from the install marketplace.
    expect(text.split('Plan a piece of work').length - 1).toBe(1)
    expect(text).toContain('/plugin install alpha@corp-market')
    await ui.unmount()
  })

  test(`a failed gh run says open PRs could not be checked, and Refresh tries again (${surface})`, async ($, on) => {
    const eng = nextEngine(on, { ghFails: true })
    await $.session.start(START)
    const ui = await $.ui.mount({ ...PANE, surface })
    const has = (re: RegExp) => ui.find({ type: 'Text', text: re })
    await settleLong(() => has(/could not be checked/))
    expect(await joined(ui)).toContain('Not in corp-market yet (open PRs could not be checked)')
    expect((await has(/steps ready/))?.text).toContain('open PRs could not be checked')
    expect((await has(/Help approve/))).toBe(undefined)
    const before = eng.ran.filter(a => a[0] === 'gh').length
    await ui.press({ key: 'Refresh:' })
    await settleLong(async () => eng.ran.filter(a => a[0] === 'gh').length > before)
    expect(eng.ran.filter(a => a[0] === 'gh').length).toBeGreaterThan(before)
    await ui.unmount()
  })

  test(`the test-only override shows in the Next steps status line (${surface})`, async ($, on) => {
    const eng = nextEngine(on, { env: { MARKETPLACE_DASHBOARD_TREAT_AS_MISSING: 'gamma' } })
    await $.session.start(START)
    const ui = await $.ui.mount({ ...PANE, surface })
    // Wait for the PR check to be drawn, then check the override really took (MOD-706).
    await settleLong(() => ui.find({ type: 'Text', text: /Help approve/ }))
    expect(await joined(ui)).toContain('test: treating gamma as not installed')
    expect((await ui.find({ type: 'Text', text: /Analyse the templates/ }))?.text).toContain('Analyse the templates: /plugin install gamma@corp-market')
    expect(await joined(ui)).toContain('1 not installed')
    expect(eng.ran.some(a => a[0] === 'gh' && a[1] === 'pr')).toBe(true)
    await ui.unmount()
  })

  // Second fix pass (design): each step is one row with its own Copy button, the count is one line, the groups read plainly.
  const publicStyle = (on: On) => {
    const eng = nextEngine(on, { ghPrs: [] })
    market(eng, 'corp-market', JSON.stringify({ version: 1, steps: NEXT_STEPS }), ['alpha', 'beta', 'gamma', 'delta'])
    return eng
  }
  for (const cols of [150, 90, 54]) {
    test(`Next steps at ${cols} columns: one row and one Copy per step, one start column for every label, the command one step in, a hint that says what to do (${surface})`, async ($, on) => {
      publicStyle(on)
      await $.session.start(START)
      const ui = await $.ui.mount({ ...PANE, surface, props: { ...PANE.props, bodyColumns: cols } })
      await settleLong(() => ui.find({ type: 'Text', text: /steps ready/ }))
      const text = await joined(ui)
      expect(text).toContain('1 of 4 steps ready; 3 not installed')
      // The summary line says what to do (final polish D3).
      expect(text).toContain('Copy a command, then paste it in the chat.')
      expect(text).not.toMatch(/not installed: copy|copy an Install|Install \w+ below/)
      // The ready step is told by its mark, in its group, not in a block of its own.
      expect(text).toMatch(/\u2713 Analyse the templates: \/gamma:analyse/)
      // One Copy button a step (four steps), beside the command the person copies.
      expect((await ui.findAll({ type: 'Button', text: 'Copy' })).length).toBe(4)
      const lines = await lineTexts(ui)
      // The group that held the first steps is named by what it holds, not "Core" (D4).
      const at = lines.findIndex(l => l.trim() === 'Everyday tools')
      expect(at).toBeGreaterThan(0)
      expect(lines.some(l => l.trim() === 'Core')).toBe(false)
      expect(lines[at - 1]?.trim()).toBe('')
      expect(lines.some(l => l.trim() === 'Authors: tools for building plugins')).toBe(true)
      // Every group's labels start in one column (D1), after the mark column the ready step uses.
      const startOf = (title: string) => (lines.find(l => l.includes(title)) ?? '').indexOf(title)
      expect([startOf('Plan a piece of work'), startOf('Get a scored committee review'), startOf('Analyse the templates'), startOf('Build or edit a skill')]).toEqual([4, 4, 4, 4])
      // Where it fits the install line sits beside its step; narrower it is muted under the title, one step in from the label (D2), never past the pane.
      if (cols >= 90) expect(lines.some(l => l.trim() === 'Plan a piece of work: /plugin install alpha@corp-market')).toBe(true)
      else {
        expect(lines.some(l => l.trim() === 'Plan a piece of work')).toBe(true)
        expect(lines.some(l => l === '      /plugin install alpha@corp-market')).toBe(true)
      }
      for (const l of lines) expect(cellWidth(l)).toBeLessThanOrEqual(cols)
      await ui.unmount()
    })
  }

  // D2: a command too long for the pane is cut with an ellipsis, and Copy still copies the whole of it.
  test(`a command longer than the pane is cut with an ellipsis under its title, and Copy copies all of it (${surface})`, async ($, on) => {
    const eng = nextEngine(on, { ghPrs: [] })
    const long = 'a-plugin-with-a-very-long-name-indeed-more-than-the-pane'
    market(eng, 'corp-market', JSON.stringify({ version: 1, steps: [{ id: 'long-one', title: 'Try the long one', skill: `${long}:go`, plugin: long, group: 'core' }] }), [long, 'gamma'])
    await $.session.start(START)
    const ui = await $.ui.mount({ ...PANE, surface, props: { ...PANE.props, bodyColumns: 54 } })
    await settleLong(() => ui.find({ type: 'Text', text: /steps ready/ }))
    const lines = await lineTexts(ui)
    const cut = lines.find(l => l.trim().startsWith('/plugin install a-plugin-with')) ?? ''
    expect(cut.endsWith('…')).toBe(true)
    expect(cellWidth(cut)).toBeLessThanOrEqual(54)
    await ui.press({ key: (await ui.find({ type: 'Button', text: 'Copy' }))?.key ?? '' })
    expect(eng.copied.at(-1)?.text).toBe(`/plugin install ${long}@corp-market`)
    await ui.unmount()
  })

  // Final polish D4, D5: the pane says what its words mean, a pinned heading has one bracketed note, and a read failure is in fixed words.
  test(`the pane explains Feed, Id and Where, says (3, pinned) once, and never prints the engine's own error text (${surface})`, async ($, on) => {
    const eng = engine(on, { bare: true, alive: [100] })
    eng.files.set(`${HOME}/.claude/sessions/100.json`, JSON.stringify({ pid: 100, sessionId: SID, cwd: '/h/Projects/repo', kind: 'interactive', name: 'dash', status: 'idle', updatedAt: 1 }))
    void eng
    await $.session.start(START)
    const ui = await $.ui.mount({ ...PANE, surface, props: { ...PANE.props, bodyColumns: 200 } })
    await settleLong(async () => /Session control \(\d/.test(await joined(ui)) && /Next steps/.test(await joined(ui)))
    const text = await joined(ui)
    expect(text).toContain(VIEW_HELP)
    expect(text).toContain(SESSIONS_TABLE_HELP)
    expect(text).toMatch(/── Session control \(\d, pinned\)/)
    expect(text).not.toMatch(/\(\d\) \(pinned\)/)
    expect(text).not.toMatch(/HooksError|no implementation for/)
    await ui.unmount()
  })

  test(`the view buttons have a label, and the session table starts at column 4 (${surface})`, async ($, on) => {
    const eng = engine(on, { alive: [100, 200] })
    withSessions(eng)
    await $.session.start(START)
    const ui = await $.ui.mount({ ...PANE, surface })
    await settleLong(async () => /822bc062 +busy/.test(await joinedAll(ui)))
    expect((await ui.find({ type: 'Text', text: /^View:/ }))?.text).toBe('View:')
    const lines = await lineTexts(ui)
    const header = lines.find(l => /^ +Session .*Id +State/.test(l)) ?? ''
    expect(header.indexOf('Session')).toBe(4)
    void eng
    await ui.unmount()
  })

  // T-05b-04b: the order is shared on disk, and a project can override pins.
  const KIT = [{ name: 'mod-kit', marketplace: 'home-market', root: '/kit', version: '0.6.0' }]

  test(`the saved order.json is applied at session start (${surface})`, async ($, on) => {
    const eng = engine(on, { guest: true, extra: KIT })
    eng.files.set(`${DASH}/order.json`, JSON.stringify({ version: 1, used: ['mod-kit'] }))
    await $.session.start(START)
    const ui = await $.ui.mount({ ...PANE, surface })
    await settleLong(() => ui.find({ type: 'Button', text: /^Show/ }))
    await ui.press({ key: (await ui.find({ type: 'Button', text: /^Show/ }))?.key ?? '' })
    const at = async (re: RegExp) => (await ui.findAll({ type: 'Text' })).findIndex(t => re.test(t.text ?? ''))
    await settleLong(async () => (await at(/^── Guest X/)) >= 0)
    expect(await at(/^── Session control/)).toBeLessThan(await at(/^── Guest X/))
    await ui.unmount()
  })

  test(`a use writes the shared order.json, newest first (${surface})`, async ($, on) => {
    const eng = engine(on, { guest: true, extra: KIT })
    eng.files.set(`${DASH}/order.json`, JSON.stringify({ version: 1, used: ['guest-x'] }))
    await $.session.start(START)
    const ui = await $.ui.mount({ ...PANE, surface })
    await settleLong(() => ui.find({ type: 'Button', text: /^Show/ }))
    await $.tool.call({ tool: 'Skill', skill: 'mod-kit:mod-builder' })
    await settleLong(async () => (eng.files.get(`${DASH}/order.json`) ?? '').includes('mod-kit'))
    expect(JSON.parse(eng.files.get(`${DASH}/order.json`) ?? '{}').used).toEqual(['mod-kit', 'guest-x'])
    await ui.unmount()
  })

  test(`a malformed project override shows a warning row and the shared pins stand (${surface})`, async ($, on) => {
    const eng = engine(on)
    eng.files.set('/proj/.claude/marketplace-dashboard.json', '{not json')
    await $.session.start({ ...START, cwd: '/proj' })
    const ui = await $.ui.mount({ ...PANE, surface })
    await settleLong(() => ui.find({ type: 'Text', text: /is not valid JSON/ }))
    expect((await ui.find({ type: 'Text', text: /is not valid JSON/ }))?.text).toContain('.claude/marketplace-dashboard.json is not valid JSON, so it is ignored')
    expect(await ui.find({ type: 'Text', text: /^── Session control/ })).toBeDefined()
    await ui.unmount()
  })

  // T-05b-05a and D-14: one Pin or Unpin toggle on each panel, with no hotkey;
  // the first pin asks where the pins are kept and remembers it for that project;
  // a footer says where they are kept; a lock offers no change.
  const showAll = async (ui: { find: (q: { type: string; text: RegExp }) => Promise<{ key?: string } | undefined>; press: (q: { key: string }) => Promise<unknown> }) => {
    await settleLong(() => ui.find({ type: 'Button', text: /^Show/ }))
    await ui.press({ key: (await ui.find({ type: 'Button', text: /^Show/ }))?.key ?? '' })
    await settleLong(() => ui.find({ type: 'Button', text: /^Pin$/ }))
  }

  test(`each panel has one Pin or Unpin toggle on a ruled heading, no Move buttons and no hotkeys (${surface})`, async ($, on) => {
    engine(on, { guest: true })
    await $.session.start(START)
    const ui = await $.ui.mount({ ...PANE, surface })
    await showAll(ui)
    const labels = (await ui.findAll({ type: 'Button' })).map(b => b.text ?? '')
    expect(labels).toContain('Unpin')
    expect(labels).toContain('Pin')
    expect(labels.some(l => /^Move/.test(l))).toBe(false)
    expect(labels.filter(l => /^(Pin|Unpin)/.test(l)).every(l => !l.includes('('))).toBe(true)
    expect((await ui.find({ type: 'Text', text: /^── Session control/ }))?.text).toMatch(/^── Session control.*, pinned\) ─+$/)
    expect((await ui.find({ type: 'Text', text: /^── Guest X/ }))?.text).toMatch(/^── Guest X ─+$/)
    expect((await ui.find({ type: 'Text', text: /^Pins are/ }))?.text).toBe('Pins are kept in the Config panel (Pinned panels).')
    // Versions sit on the top line only, never on a panel heading.
    expect(await ui.find({ type: 'Text', text: /^── .*· / })).toBeUndefined()
    await ui.unmount()
  })

  test(`the first pin asks everywhere or this project; everywhere saves to the Dashboard settings and is remembered (${surface})`, async ($, on) => {
    const eng = engine(on, { guest: true })
    await $.session.start(START)
    const ui = await $.ui.mount({ ...PANE, surface })
    await showAll(ui)
    await ui.press({ key: (await ui.find({ type: 'Button', text: /^Pin$/ }))?.key ?? '' })
    await settleLong(() => ui.find({ type: 'Button', text: /^Everywhere/ }))
    expect(await joined(ui)).toContain('Pin "Guest X" everywhere, or just in this project (writes .claude/marketplace-dashboard.json)?')
    expect((await ui.find({ type: 'Button', text: /^Everywhere/ }))?.text).toBe('Everywhere')
    await ui.press({ key: (await ui.find({ type: 'Button', text: /^Everywhere/ }))?.key ?? '' })
    await settleLong(async () => eng.configSets.length > 0)
    expect(eng.configSets).toEqual([{ key: 'marketplace-dashboard.sticky', value: ['sessions', 'guest-x'] }])
    expect(eng.store.get('pin-scope')).toBe('everywhere')
    await ui.unmount()
  })

  test(`pinning just this project writes the project file and keeps it out of git (${surface})`, async ($, on) => {
    const eng = engine(on, { guest: true })
    eng.files.set('/proj/.git/info/exclude', '# git ls-files --others --exclude-from=.git/info/exclude\n')
    eng.store.set('pin-scope:/proj', 'project')
    await $.session.start({ ...START, cwd: '/proj' })
    const ui = await $.ui.mount({ ...PANE, surface })
    await showAll(ui)
    await ui.press({ key: (await ui.find({ type: 'Button', text: /^Pin$/ }))?.key ?? '' })
    await settleLong(async () => eng.files.has('/proj/.claude/marketplace-dashboard.json'))
    expect(JSON.parse(eng.files.get('/proj/.claude/marketplace-dashboard.json') ?? '{}')).toEqual({ sticky: ['sessions', 'guest-x'] })
    expect(eng.files.get('/proj/.git/info/exclude')).toContain('/.claude/marketplace-dashboard.json')
    expect(eng.configSets).toEqual([])
    await settleLong(() => ui.find({ type: 'Text', text: /^── Guest X \(pinned\)/ }))
    expect((await ui.find({ type: 'Text', text: /^Pins are/ }))?.text).toBe('Pins are kept for this project (.claude/marketplace-dashboard.json).')
    await ui.unmount()
  })

  // Ship review fixes (eval SEC-006a, SEC-010a/b, UX-001, UX-003, code review 1-2).
  const pressPin = async (ui: { find: (q: { type: string; text: RegExp }) => Promise<{ key?: string } | undefined>; press: (q: { key: string }) => Promise<unknown> }, label: RegExp) =>
    ui.press({ key: (await ui.find({ type: 'Button', text: label }))?.key ?? '' })

  test(`with a project file in effect, a pin edits that file even when the saved answer is everywhere (${surface})`, async ($, on) => {
    const eng = engine(on, { guest: true })
    eng.files.set('/proj/.claude/marketplace-dashboard.json', JSON.stringify({ sticky: ['sessions', 'guest-x'] }))
    eng.files.set('/proj/.git/info/exclude', '')
    eng.store.set('pin-scope', 'everywhere')
    await $.session.start({ ...START, cwd: '/proj' })
    const ui = await $.ui.mount({ ...PANE, surface })
    await showAll(ui).catch(() => undefined)
    await settleLong(() => ui.find({ type: 'Text', text: /^── Guest X \(pinned\)/ }))
    const unpins = (await ui.findAll({ type: 'Button' })).filter(b => b.text === 'Unpin')
    await ui.press({ key: unpins[1]?.key ?? '' })
    await settleLong(async () => !(eng.files.get('/proj/.claude/marketplace-dashboard.json') ?? '').includes('guest-x'))
    expect(JSON.parse(eng.files.get('/proj/.claude/marketplace-dashboard.json') ?? '{}')).toEqual({ sticky: ['sessions'] })
    expect(eng.configSets).toEqual([])
    await ui.unmount()
  })

  test(`the just-this-project answer holds for that project only; another project asks again (${surface})`, async ($, on) => {
    const eng = engine(on, { guest: true })
    eng.store.set('pin-scope:/proj', 'project')
    await $.session.start({ ...START, cwd: '/other' })
    const ui = await $.ui.mount({ ...PANE, surface })
    await showAll(ui)
    await pressPin(ui, /^Pin$/)
    await settleLong(() => ui.find({ type: 'Button', text: /^Everywhere/ }))
    expect(await joined(ui)).toContain('Pin "Guest X" everywhere, or just in this project (writes .claude/marketplace-dashboard.json)?')
    expect(eng.files.has('/other/.claude/marketplace-dashboard.json')).toBe(false)
    await ui.unmount()
  })

  test(`a project file that is a symbolic link is never read or written through (${surface})`, async ($, on) => {
    const eng = engine(on, { guest: true })
    eng.files.set('/outside/secret', 'keep me')
    eng.files.set('/proj/.claude/notes.md', 'a real folder')
    eng.links.set('/proj/.claude/marketplace-dashboard.json', '/outside/secret')
    eng.store.set('pin-scope:/proj', 'project')
    await $.session.start({ ...START, cwd: '/proj' })
    const ui = await $.ui.mount({ ...PANE, surface })
    await settleLong(() => ui.find({ type: 'Text', text: /is a link/ }))
    expect(await joined(ui)).toContain('.claude/marketplace-dashboard.json is a link or outside the project, so it is ignored')
    await showAll(ui)
    await pressPin(ui, /^Pin$/)
    await settleLong(async () => eng.toasts.some(t => /not saved/.test(t)))
    expect(eng.files.get('/outside/secret')).toBe('keep me')
    expect(eng.toasts.find(t => /not saved/.test(t))).toContain('Dashboard: pins not saved')
    await ui.unmount()
  })

  test(`in a git worktree the project file is kept out of git through the path git names (${surface})`, async ($, on) => {
    const eng = engine(on, { guest: true, gitExclude: '/main/.git/info/exclude' })
    eng.files.set('/main/.git/info/exclude', '')
    eng.store.set('pin-scope:/proj', 'project')
    await $.session.start({ ...START, cwd: '/proj' })
    const ui = await $.ui.mount({ ...PANE, surface })
    await showAll(ui)
    await pressPin(ui, /^Pin$/)
    await settleLong(async () => eng.files.has('/proj/.claude/marketplace-dashboard.json'))
    expect(eng.files.get('/main/.git/info/exclude')).toBe('/.claude/marketplace-dashboard.json\n')
    expect(eng.ran.find(a => a[0] === 'git')).toEqual(['git', '-C', '/proj', 'rev-parse', '--path-format=absolute', '--show-prefix', '--git-path', 'info/exclude'])
    await ui.unmount()
  })

  test(`when git does not ignore the file after all, a toast says so and the pin is still saved (${surface})`, async ($, on) => {
    const eng = engine(on, { guest: true, ignored: false })
    eng.store.set('pin-scope:/proj', 'project')
    await $.session.start({ ...START, cwd: '/proj' })
    const ui = await $.ui.mount({ ...PANE, surface })
    await showAll(ui)
    await pressPin(ui, /^Pin$/)
    await settleLong(async () => eng.toasts.some(t => /out of git/.test(t)))
    expect(eng.files.has('/proj/.claude/marketplace-dashboard.json')).toBe(true)
    expect(eng.toasts.find(t => /out of git/.test(t))).toBe('Dashboard: pins saved for this project, but .claude/marketplace-dashboard.json could not be kept out of git')
    await ui.unmount()
  })

  // Eval re-run fixes (SEC-006c, TECH-007a, TECH-009a, TECH-002a, UX-001b, TECH-004a).
  const pinIn = async (eng: ReturnType<typeof engine>, $: Parameters<TestBody>[0], dir: string) => {
    eng.store.set(`pin-scope:${dir}`, 'project')
    await $.session.start({ ...START, cwd: dir })
    const ui = await $.ui.mount({ ...PANE, surface })
    await showAll(ui)
    await pressPin(ui, /^Pin$/)
    return ui
  }

  test(`a project file link spelled in another case is refused, as on a case-insensitive disk (${surface})`, async ($, on) => {
    const eng = engine(on, { guest: true })
    eng.files.set('/h/.claude/settings.json', '{"theme": "dark"}')
    eng.files.set('/proj/.claude/notes.md', 'a real folder')
    eng.links.set('/proj/.claude/Marketplace-Dashboard.json', '/h/.claude/settings.json')
    const ui = await pinIn(eng, $, '/proj')
    await settleLong(async () => eng.toasts.some(t => /not saved/.test(t)))
    expect(eng.files.get('/h/.claude/settings.json')).toBe('{"theme": "dark"}')
    expect(eng.files.has('/proj/.claude/marketplace-dashboard.json')).toBe(false)
    expect(eng.ran.some(a => a[0] === 'git')).toBe(false)
    await ui.unmount()
  })

  test(`a dangling project file link is refused (${surface})`, async ($, on) => {
    const eng = engine(on, { guest: true })
    eng.files.set('/proj/.claude/notes.md', 'a real folder')
    eng.links.set('/proj/.claude/marketplace-dashboard.json', '/outside/new')
    const ui = await pinIn(eng, $, '/proj')
    await settleLong(async () => eng.toasts.some(t => /not saved/.test(t)))
    expect(eng.files.has('/outside/new')).toBe(false)
    await ui.unmount()
  })

  test(`a project file the pane ignores is never overwritten by a pin (${surface})`, async ($, on) => {
    const eng = engine(on, { guest: true })
    eng.files.set('/proj/.claude/marketplace-dashboard.json', '{not json')
    const ui = await pinIn(eng, $, '/proj')
    await settleLong(async () => eng.toasts.some(t => /not saved/.test(t)))
    expect(eng.files.get('/proj/.claude/marketplace-dashboard.json')).toBe('{not json')
    expect(eng.toasts.find(t => /not saved/.test(t))).toBe('Dashboard: pins not saved (fix or delete .claude/marketplace-dashboard.json first)')
    await ui.unmount()
  })

  test(`a session in a subfolder keeps its own project file out of git (${surface})`, async ($, on) => {
    const eng = engine(on, { guest: true, gitPrefix: 'sub/', gitExclude: '/proj/.git/info/exclude' })
    eng.files.set('/proj/.git/info/exclude', '')
    eng.files.set('/proj/sub/README.md', 'x')
    const ui = await pinIn(eng, $, '/proj/sub')
    await settleLong(async () => eng.files.has('/proj/sub/.claude/marketplace-dashboard.json'))
    expect(eng.files.get('/proj/.git/info/exclude')).toBe('/sub/.claude/marketplace-dashboard.json\n')
    expect(eng.toasts.some(t => /out of git/.test(t))).toBe(false)
    await ui.unmount()
  })

  test(`outside a git repo a project pin is saved with no git toast (${surface})`, async ($, on) => {
    const eng = engine(on, { guest: true, gitExclude: null })
    const ui = await pinIn(eng, $, '/proj')
    await settleLong(async () => eng.files.has('/proj/.claude/marketplace-dashboard.json'))
    expect(eng.toasts.some(t => /git/.test(t))).toBe(false)
    await ui.unmount()
  })

  test(`an exclude file that cannot be read is never overwritten (${surface})`, async ($, on) => {
    const eng = engine(on, { guest: true })
    eng.files.set('/proj/.git/info/exclude', '*.log\nsecrets/\n')
    eng.unreadable.add('/proj/.git/info/exclude')
    const ui = await pinIn(eng, $, '/proj')
    await settleLong(async () => eng.toasts.some(t => /out of git/.test(t)))
    expect(eng.files.get('/proj/.git/info/exclude')).toBe('*.log\nsecrets/\n')
    await ui.unmount()
  })

  test(`with the project file holding the pins, Use Config instead hands them back (${surface})`, async ($, on) => {
    const eng = engine(on, { guest: true })
    eng.files.set('/proj/.claude/marketplace-dashboard.json', JSON.stringify({ sticky: ['sessions', 'guest-x'], order: ['mod-check'] }))
    eng.store.set('pin-scope:/proj', 'project')
    await $.session.start({ ...START, cwd: '/proj' })
    const ui = await $.ui.mount({ ...PANE, surface })
    await settleLong(() => ui.find({ type: 'Button', text: /^Use Config instead$/ }))
    await pressPin(ui, /^Use Config instead$/)
    await settleLong(async () => !(eng.files.get('/proj/.claude/marketplace-dashboard.json') ?? '').includes('sticky'))
    expect(JSON.parse(eng.files.get('/proj/.claude/marketplace-dashboard.json') ?? '{}')).toEqual({ order: ['mod-check'] })
    expect(eng.store.get('pin-scope:/proj')).toBe('')
    await settleLong(() => ui.find({ type: 'Text', text: /^Pins are kept in the Config panel/ }))
    await ui.unmount()
  })

  test(`unpinning before any answer asks about unpinning, not pinning (${surface})`, async ($, on) => {
    engine(on, { guest: true })
    await $.session.start(START)
    const ui = await $.ui.mount({ ...PANE, surface })
    await showAll(ui)
    await pressPin(ui, /^Unpin$/)
    await settleLong(() => ui.find({ type: 'Button', text: /^Everywhere/ }))
    expect(await joined(ui)).toContain('Unpin "Session control" everywhere, or just in this project (writes .claude/marketplace-dashboard.json)?')
    await ui.unmount()
  })

  // Third review fixes (ADV-004, TECH-006, must-fix 4 residual, SEC-011).
  test(`a project file too large to read is never overwritten by a pin (${surface})`, async ($, on) => {
    const eng = engine(on, { guest: true })
    const big = JSON.stringify({ sticky: ['sessions'], pad: 'x'.repeat(17 * 1024) })
    eng.files.set('/proj/.claude/marketplace-dashboard.json', big)
    const ui = await pinIn(eng, $, '/proj')
    await settleLong(async () => eng.toasts.some(t => /not saved/.test(t)))
    expect(eng.files.get('/proj/.claude/marketplace-dashboard.json')).toBe(big)
    await ui.unmount()
  })

  test(`a project file that cannot be read is never overwritten by a pin (${surface})`, async ($, on) => {
    const eng = engine(on, { guest: true })
    eng.files.set('/proj/.claude/marketplace-dashboard.json', '{"sticky": ["sessions"]}')
    eng.unreadable.add('/proj/.claude/marketplace-dashboard.json')
    const ui = await pinIn(eng, $, '/proj')
    await settleLong(async () => eng.toasts.some(t => /not saved/.test(t)))
    expect(eng.files.get('/proj/.claude/marketplace-dashboard.json')).toBe('{"sticky": ["sessions"]}')
    await ui.unmount()
  })

  test(`a hand edit made after the pane loaded is kept: a pin builds on the file as it is now (${surface})`, async ($, on) => {
    const eng = engine(on, { guest: true })
    eng.files.set('/proj/.claude/marketplace-dashboard.json', JSON.stringify({ sticky: ['sessions'] }))
    eng.files.set('/proj/.git/info/exclude', '')
    eng.store.set('pin-scope:/proj', 'project')
    await $.session.start({ ...START, cwd: '/proj' })
    const ui = await $.ui.mount({ ...PANE, surface })
    await showAll(ui)
    eng.files.set('/proj/.claude/marketplace-dashboard.json', JSON.stringify({ sticky: ['sessions', 'mod-check'], order: ['guest-x'] }))
    const pins = (await ui.findAll({ type: 'Button' })).filter(b => b.text === 'Pin')
    await ui.press({ key: pins[0]?.key ?? '' })
    await settleLong(async () => JSON.parse(eng.files.get('/proj/.claude/marketplace-dashboard.json') ?? '{}').sticky?.length === 3)
    expect(JSON.parse(eng.files.get('/proj/.claude/marketplace-dashboard.json') ?? '{}')).toEqual({ sticky: ['sessions', 'mod-check', 'guest-x'], order: ['guest-x'] })
    await ui.unmount()
  })

  test(`Use Config instead forgets the answer even when git tracks the file, and writes no exclude line (${surface})`, async ($, on) => {
    const eng = engine(on, { guest: true, ignored: false })
    eng.files.set('/proj/.claude/marketplace-dashboard.json', JSON.stringify({ sticky: ['sessions'] }))
    eng.files.set('/proj/.git/info/exclude', '')
    eng.store.set('pin-scope:/proj', 'project')
    await $.session.start({ ...START, cwd: '/proj' })
    const ui = await $.ui.mount({ ...PANE, surface })
    await settleLong(() => ui.find({ type: 'Button', text: /^Use Config instead$/ }))
    await pressPin(ui, /^Use Config instead$/)
    await settleLong(async () => eng.store.get('pin-scope:/proj') === '')
    expect(eng.store.get('pin-scope:/proj')).toBe('')
    expect(eng.files.get('/proj/.git/info/exclude')).toBe('')
    await ui.unmount()
  })

  test(`a project folder whose real path is elsewhere (no link) is refused by the real-path check (${surface})`, async ($, on) => {
    const eng = engine(on, { guest: true })
    eng.files.set('/proj/.claude/notes.md', 'a real folder')
    eng.aliases.set('/proj/.claude', '/mounted/elsewhere')
    const ui = await pinIn(eng, $, '/proj')
    await settleLong(async () => eng.toasts.some(t => /not saved/.test(t)))
    expect(eng.files.has('/proj/.claude/marketplace-dashboard.json')).toBe(false)
    await ui.unmount()
  })

  test(`git refusing the repo (not just no repo) is said, never taken as outside git (${surface})`, async ($, on) => {
    const eng = engine(on, { guest: true, gitDubious: true })
    const ui = await pinIn(eng, $, '/proj')
    await settleLong(async () => eng.toasts.some(t => /out of git/.test(t)))
    expect(eng.toasts.find(t => /out of git/.test(t))).toBe('Dashboard: pins saved for this project, but .claude/marketplace-dashboard.json could not be kept out of git')
    await ui.unmount()
  })

  // Fourth review fixes (ADV-005, ADV-006, TECH-002, TECH-004, SEC-014): changes
  // made after the pane loaded, so the cached copy is stale at the press.
  const loadIn = async (eng: ReturnType<typeof engine>, $: Parameters<TestBody>[0], file: string, scope: 'project' | 'everywhere') => {
    eng.files.set('/proj/.claude/marketplace-dashboard.json', file)
    eng.files.set('/proj/.git/info/exclude', '')
    if (scope === 'project') eng.store.set('pin-scope:/proj', 'project')
    else eng.store.set('pin-scope', 'everywhere')
    await $.session.start({ ...START, cwd: '/proj' })
    const ui = await $.ui.mount({ ...PANE, surface })
    await settleLong(() => ui.find({ type: 'Button', text: /^Show/ }))
    await ui.press({ key: (await ui.find({ type: 'Button', text: /^Show/ }))?.key ?? '' })
    await settleLong(() => ui.find({ type: 'Text', text: /^── Guest X/ }))
    expect(await ui.find({ type: 'Text', text: /^── Guest X/ })).toBeDefined()
    return ui
  }

  test(`a project file that goes bad after the pane loaded is never overwritten (${surface})`, async ($, on) => {
    const eng = engine(on, { guest: true })
    const ui = await loadIn(eng, $, JSON.stringify({ sticky: ['sessions'] }), 'project')
    await settleLong(() => ui.find({ type: 'Button', text: /^Pin$/ }))
    eng.files.set('/proj/.claude/marketplace-dashboard.json', '{not json')
    await pressPin(ui, /^Pin$/)
    await settleLong(async () => eng.toasts.some(t => /not saved/.test(t)))
    expect(eng.toasts.find(t => /not saved/.test(t))).toBe('Dashboard: pins not saved (fix or delete .claude/marketplace-dashboard.json first)')
    expect(eng.files.get('/proj/.claude/marketplace-dashboard.json')).toBe('{not json')
    // A refused pin runs no git and leaves the exclude file alone (fourth review TECH-401).
    expect(eng.files.get('/proj/.git/info/exclude')).toBe('')
    expect(eng.ran.some(a => a[0] === 'git')).toBe(false)
    await ui.unmount()
  })

  test(`pins removed from the file after the pane loaded never come back on the next pin (${surface})`, async ($, on) => {
    const eng = engine(on, { guest: true })
    const ui = await loadIn(eng, $, JSON.stringify({ sticky: ['sessions', 'guest-x'] }), 'project')
    await settleLong(() => ui.find({ type: 'Text', text: /^── Guest X \(pinned\)/ }))
    eng.files.set('/proj/.claude/marketplace-dashboard.json', JSON.stringify({ order: ['mod-check'] }))
    await pressPin(ui, /^Pin$/)
    await settleLong(async () => (eng.files.get('/proj/.claude/marketplace-dashboard.json') ?? '').includes('sticky'))
    expect(JSON.parse(eng.files.get('/proj/.claude/marketplace-dashboard.json') ?? '{}')).toEqual({ sticky: ['sessions', 'next-steps'], order: ['mod-check'] })
    await ui.unmount()
  })

  test(`a file deleted after the pane loaded is not recreated when the answer is everywhere (${surface})`, async ($, on) => {
    const eng = engine(on, { guest: true })
    const ui = await loadIn(eng, $, JSON.stringify({ sticky: ['sessions', 'guest-x'] }), 'everywhere')
    await settleLong(() => ui.find({ type: 'Text', text: /^── Guest X \(pinned\)/ }))
    eng.files.delete('/proj/.claude/marketplace-dashboard.json')
    await pressPin(ui, /^Pin$/)
    await settleLong(async () => eng.configSets.length > 0)
    expect(eng.files.has('/proj/.claude/marketplace-dashboard.json')).toBe(false)
    expect(eng.configSets).toEqual([{ key: 'marketplace-dashboard.sticky', value: ['sessions', 'next-steps'] }])
    await ui.unmount()
  })

  test(`Use Config instead on a file deleted after load writes nothing and forgets the answer (${surface})`, async ($, on) => {
    const eng = engine(on, { guest: true })
    const ui = await loadIn(eng, $, JSON.stringify({ sticky: ['sessions'] }), 'project')
    await settleLong(() => ui.find({ type: 'Button', text: /^Use Config instead$/ }))
    eng.files.delete('/proj/.claude/marketplace-dashboard.json')
    await pressPin(ui, /^Use Config instead$/)
    await settleLong(async () => eng.store.get('pin-scope:/proj') === '')
    expect(eng.store.get('pin-scope:/proj')).toBe('')
    expect(eng.files.has('/proj/.claude/marketplace-dashboard.json')).toBe(false)
    await ui.unmount()
  })

  test(`a Pin on a panel a hand edit already pinned keeps it pinned (${surface})`, async ($, on) => {
    const eng = engine(on, { guest: true })
    const ui = await loadIn(eng, $, JSON.stringify({ sticky: ['sessions'] }), 'project')
    await settleLong(() => ui.find({ type: 'Button', text: /^Pin$/ }))
    eng.files.set('/proj/.claude/marketplace-dashboard.json', JSON.stringify({ sticky: ['sessions', 'guest-x'] }))
    const pins = (await ui.findAll({ type: 'Button' })).filter(b => b.text === 'Pin')
    await ui.press({ key: pins[0]?.key ?? '' })
    await settleLong(async () => eng.toasts.length > 0 || (eng.files.get('/proj/.claude/marketplace-dashboard.json') ?? '').includes('  '))
    // Rewritten by the pane (pretty-printed), with the hand-pinned panel kept and no toast.
    expect(eng.files.get('/proj/.claude/marketplace-dashboard.json')).toContain('\n  "sticky"')
    expect(JSON.parse(eng.files.get('/proj/.claude/marketplace-dashboard.json') ?? '{}').sticky).toEqual(['sessions', 'guest-x'])
    expect(eng.toasts).toEqual([])
    await ui.unmount()
  })

  // Fifth review (TECH-402/ADV-007): the scope question, where time passes
  // between the press and the write. The answer acts on settings read then.
  test(`a project file that appears while the question is open takes the pin, not /config (${surface})`, async ($, on) => {
    const eng = engine(on, { guest: true })
    eng.files.set('/proj/.git/info/exclude', '')
    await $.session.start({ ...START, cwd: '/proj' })
    const ui = await $.ui.mount({ ...PANE, surface })
    await showAll(ui)
    await pressPin(ui, /^Pin$/)
    await settleLong(() => ui.find({ type: 'Button', text: /^Everywhere/ }))
    eng.files.set('/proj/.claude/marketplace-dashboard.json', JSON.stringify({ sticky: ['sessions'] }))
    await pressPin(ui, /^Everywhere$/)
    await settleLong(async () => (eng.files.get('/proj/.claude/marketplace-dashboard.json') ?? '').includes('guest-x'))
    expect(JSON.parse(eng.files.get('/proj/.claude/marketplace-dashboard.json') ?? '{}')).toEqual({ sticky: ['sessions', 'guest-x'] })
    expect(eng.configSets).toEqual([])
    expect(eng.toasts).toContain("Dashboard: this project's file holds the pins, so the pin was saved there")
    await ui.unmount()
  })

  test(`answering just this project writes the project file and remembers the answer (${surface})`, async ($, on) => {
    const eng = engine(on, { guest: true })
    eng.files.set('/proj/.git/info/exclude', '')
    await $.session.start({ ...START, cwd: '/proj' })
    const ui = await $.ui.mount({ ...PANE, surface })
    await showAll(ui)
    await pressPin(ui, /^Pin$/)
    await settleLong(() => ui.find({ type: 'Button', text: /^Just this project/ }))
    await pressPin(ui, /^Just this project$/)
    await settleLong(async () => eng.files.has('/proj/.claude/marketplace-dashboard.json'))
    expect(JSON.parse(eng.files.get('/proj/.claude/marketplace-dashboard.json') ?? '{}')).toEqual({ sticky: ['sessions', 'guest-x'] })
    expect(eng.store.get('pin-scope:/proj')).toBe('project')
    expect(eng.configSets).toEqual([])
    await ui.unmount()
  })

  // Sixth review (ADV-008, SEC-016): the file changes while git runs.
  test(`a file deleted while git runs is not recreated when the answer is everywhere (${surface})`, async ($, on) => {
    const eng = engine(on, { guest: true })
    const ui = await loadIn(eng, $, JSON.stringify({ sticky: ['sessions', 'guest-x'] }), 'everywhere')
    await settleLong(() => ui.find({ type: 'Text', text: /^── Guest X \(pinned\)/ }))
    eng.hooks.duringGit = () => eng.files.delete('/proj/.claude/marketplace-dashboard.json')
    await pressPin(ui, /^Pin$/)
    await settleLong(async () => eng.toasts.some(t => /not saved/.test(t)))
    expect(eng.files.has('/proj/.claude/marketplace-dashboard.json')).toBe(false)
    expect(eng.toasts.find(t => /not saved/.test(t))).toBe('Dashboard: pins not saved (the file changed, press again)')
    expect(eng.configSets).toEqual([])
    await ui.unmount()
  })

  test(`a file that goes bad while git runs is refused and left alone (${surface})`, async ($, on) => {
    const eng = engine(on, { guest: true })
    const ui = await loadIn(eng, $, JSON.stringify({ sticky: ['sessions'] }), 'project')
    await settleLong(() => ui.find({ type: 'Button', text: /^Pin$/ }))
    eng.hooks.duringGit = () => eng.files.set('/proj/.claude/marketplace-dashboard.json', '{not json')
    await pressPin(ui, /^Pin$/)
    await settleLong(async () => eng.toasts.some(t => /not saved/.test(t)))
    expect(eng.files.get('/proj/.claude/marketplace-dashboard.json')).toBe('{not json')
    expect(eng.toasts.find(t => /not saved/.test(t))).toBe('Dashboard: pins not saved (fix or delete .claude/marketplace-dashboard.json first)')
    await ui.unmount()
  })

  // KTLO B-152 (T-B152-01, T-B152-03, T-B152-04): the rule is to write only to a file that
  // still justifies the target, and to create it only on Just this project.
  test(`Just this project creates the file from the answer in hand, even when the saved answer does not read back (${surface})`, async ($, on) => {
    const eng = engine(on, { guest: true, storeDrops: 'pin-scope:' })
    eng.files.set('/proj/.git/info/exclude', '')
    await $.session.start({ ...START, cwd: '/proj' })
    const ui = await $.ui.mount({ ...PANE, surface })
    await showAll(ui)
    await pressPin(ui, /^Pin$/)
    await settleLong(() => ui.find({ type: 'Button', text: /^Just this project/ }))
    await pressPin(ui, /^Just this project$/)
    await settleLong(async () => eng.files.has('/proj/.claude/marketplace-dashboard.json') || eng.toasts.some(t => /not saved/.test(t)))
    expect(eng.toasts.find(t => /not saved/.test(t))).toBeUndefined()
    expect(JSON.parse(eng.files.get('/proj/.claude/marketplace-dashboard.json') ?? '{}')).toEqual({ sticky: ['sessions', 'guest-x'] })
    await ui.unmount()
  })

  test(`a press whose file lost its pins before the write is refused with no git run (${surface})`, async ($, on) => {
    const eng = engine(on, { guest: true })
    const ui = await loadIn(eng, $, JSON.stringify({ sticky: ['sessions', 'guest-x'] }), 'everywhere')
    await settleLong(() => ui.find({ type: 'Text', text: /^── Guest X \(pinned\)/ }))
    const edited = JSON.stringify({ order: ['mod-check'] })
    eng.hooks.afterProjectRead = () => eng.files.set('/proj/.claude/marketplace-dashboard.json', edited)
    await pressPin(ui, /^Unpin$/)
    await settleLong(async () => eng.toasts.some(t => /not saved/.test(t)))
    expect(eng.toasts.find(t => /not saved/.test(t))).toBe('Dashboard: pins not saved (the file changed, press again)')
    expect(eng.files.get('/proj/.claude/marketplace-dashboard.json')).toBe(edited)
    expect(eng.ran.some(a => a[0] === 'git')).toBe(false)
    expect(eng.configSets).toEqual([])
    await ui.unmount()
  })

  test(`a file swapped for a link while git runs is refused and nothing is written through it (${surface})`, async ($, on) => {
    const eng = engine(on, { guest: true })
    eng.files.set('/outside/settings.json', '{"theme": "dark"}')
    const ui = await loadIn(eng, $, JSON.stringify({ sticky: ['sessions'] }), 'project')
    await settleLong(() => ui.find({ type: 'Button', text: /^Pin$/ }))
    eng.hooks.duringGit = () => {
      eng.files.delete('/proj/.claude/marketplace-dashboard.json')
      eng.links.set('/proj/.claude/marketplace-dashboard.json', '/outside/settings.json')
    }
    await pressPin(ui, /^Pin$/)
    await settleLong(async () => eng.toasts.some(t => /not saved/.test(t)))
    expect(eng.toasts.find(t => /not saved/.test(t))).toBe('Dashboard: pins not saved (.claude/marketplace-dashboard.json is a link or outside the project)')
    expect(eng.files.get('/outside/settings.json')).toBe('{"theme": "dark"}')
    await ui.unmount()
  })

  test(`Unpin answered Just this project writes the file without that pin (${surface})`, async ($, on) => {
    const eng = engine(on, { guest: true })
    eng.files.set('/proj/.git/info/exclude', '')
    await $.session.start({ ...START, cwd: '/proj' })
    const ui = await $.ui.mount({ ...PANE, surface })
    await showAll(ui)
    await pressPin(ui, /^Unpin$/)
    await settleLong(() => ui.find({ type: 'Button', text: /^Just this project/ }))
    await pressPin(ui, /^Just this project$/)
    await settleLong(async () => eng.files.has('/proj/.claude/marketplace-dashboard.json'))
    expect(JSON.parse(eng.files.get('/proj/.claude/marketplace-dashboard.json') ?? '{}')).toEqual({ sticky: [] })
    expect(eng.configSets).toEqual([])
    await ui.unmount()
  })

  // KTLO B-154 (T-B154-02): the full check is told which marketplace the Dashboard came from.
  test(`the full check of a guest panel is told the marketplace the Dashboard was installed from (${surface})`, async ($, on) => {
    const eng = engine(on, { guest: true, extra: [{ name: 'marketplace-dashboard', marketplace: 'home-market', root: '/dash', version: '1.0.0' }] })
    await $.session.start(START)
    const ui = await $.ui.mount({ ...PANE, surface })
    await settleLong(async () => eng.ran.some(a => a[1]?.endsWith('/validators/panel_check.py')))
    const argv = eng.ran.find(a => a[1]?.endsWith('/validators/panel_check.py')) ?? []
    expect(argv.slice(argv.indexOf('--marketplace'))).toEqual(['--marketplace', 'elsewhere', '--host-marketplace', 'home-market'])
    await ui.unmount()
  })

  // KTLO B-154 review: an INFO line from the full check (PNL-003) is drawn muted with no warning mark.
  // T-12-16 (c): the rule code is left out, and a warning is counted in the Panel notes line (see below).
  test(`an info line from the full check draws with no warning mark and no rule code (${surface})`, async ($, on) => {
    const eng = engine(on, { guest: true, fullCheck: { status: 'pass', reasons: ['PNL-002: reads another plugin'], info: ['PNL-003: reads the Dashboard'] } })
    await $.session.start(START)
    const ui = await $.ui.mount({ ...PANE, surface })
    await settleLong(() => ui.find({ type: 'Button', text: /^Show/ }))
    await ui.press({ key: (await ui.find({ type: 'Button', text: /^Show/ }))?.key ?? '' })
    await settleLong(() => ui.find({ type: 'Text', text: /reads the Dashboard/ }))
    expect((await ui.find({ type: 'Text', text: /reads the Dashboard/ }))?.text).toBe('  reads the Dashboard')
    await ui.unmount()
  })

  test(`an Unpin answered through the question unpins, whatever the list did meanwhile (${surface})`, async ($, on) => {
    const eng = engine(on, { guest: true })
    await $.session.start({ ...START, cwd: '/proj' })
    const ui = await $.ui.mount({ ...PANE, surface })
    await showAll(ui)
    await pressPin(ui, /^Unpin$/)
    await settleLong(() => ui.find({ type: 'Button', text: /^Everywhere/ }))
    eng.config.set('marketplace-dashboard.sticky', '')
    await pressPin(ui, /^Everywhere$/)
    await settleLong(async () => eng.settingsWrites.length > 0)
    expect(JSON.parse(eng.settingsWrites.at(-1) ?? '{}').values.sticky).toEqual([])
    await ui.unmount()
  })

  test(`git runs with English messages and fsmonitor off (${surface})`, async ($, on) => {
    const eng = engine(on, { guest: true })
    const ui = await pinIn(eng, $, '/proj')
    await settleLong(async () => eng.ran.some(a => a.includes('check-ignore')))
    expect(eng.envs).toHaveLength(2)
    expect(eng.envs.every(env => env?.LC_ALL === 'C')).toBe(true)
    expect(eng.ran.find(a => a.includes('check-ignore'))?.slice(0, 3)).toEqual(['git', '-c', 'core.fsmonitor=false'])
    await ui.unmount()
  })

  test(`a broken order.json never wipes the order this session holds (${surface})`, async ($, on) => {
    const eng = engine(on, { guest: true, extra: KIT })
    eng.files.set(`${DASH}/order.json`, JSON.stringify({ version: 1, used: ['guest-x'] }))
    await $.session.start(START)
    const ui = await $.ui.mount({ ...PANE, surface })
    await settleLong(() => ui.find({ type: 'Button', text: /^Show/ }))
    eng.files.set(`${DASH}/order.json`, '{"version": 1, "us')
    await $.tool.call({ tool: 'Skill', skill: 'mod-kit:mod-builder' })
    await settleLong(async () => (eng.files.get(`${DASH}/order.json`) ?? '').includes('mod-kit'))
    expect(JSON.parse(eng.files.get(`${DASH}/order.json`) ?? '{}').used).toEqual(['mod-kit', 'guest-x'])
    expect(eng.ran.some(a => a[0] === '/bin/mv' && a[2] === '--')).toBe(true)
    await ui.unmount()
  })

  // T-12-18: what needs a look is the first line, the versions and the key hint are the last.
  test(`the first line says what needs a look and the versions are a footer (${surface})`, async ($, on) => {
    const eng = engine(on, { prs: 4 })
    eng.files.set('MANIFEST', JSON.stringify({ name: 'marketplace-dashboard', version: '9.8.7' }))
    await $.session.start(START)
    const ui = await $.ui.mount({ ...PANE, surface })
    await settleLong(() => ui.find({ type: 'Text', text: /── Session control/ }))
    await settleLong(() => ui.find({ type: 'Text', text: /^Marketplace Dashboard 9\.8\.7/ }))
    const lines = await lineTexts(ui)
    // Nothing above the view buttons (the owner, 2026-11-28): the first line is them, and the view in use is marked.
    expect((await ui.find({ type: 'Button', key: 'nav:feed' }))?.text).toBe('(\u2022) Feed')
    // The brand is the one row above them (the owner, 2026-11-28): plain text, and nothing about the plan or the versions.
    // The version is on the top line, after the title (design review 2026-12-04), not in a footer.
    expect(lines[0]?.trim()).toBe('Marketplace Dashboard 9.8.7')
    const titleRow = (await ui.find({ type: 'Text', text: /^Marketplace Dashboard/ })) as { children?: { children?: string[]; props?: { bold?: boolean } }[] } | undefined
    expect(titleRow?.children?.[0]?.children?.join('')).toBe('Marketplace Dashboard')
    expect(Boolean(titleRow?.children?.[0]?.props?.bold)).toBe(true)
    expect((await ui.find({ type: 'Button', text: /Marketplace Dashboard/ }))).toBeUndefined()
    expect(lines.slice(0, 3).join(' ')).not.toContain('a--2026-11-01')
    expect(lines.slice(0, 3).join(' ')).not.toContain('mod-kit')
    // Two one-word links with the open-link arrow sit at the bottom, above the versions (the owner, 2026-11-28).
    const md = (await ui.findAll({ type: 'Markdown' })).map(m => String(m.props?.text ?? '')).join('\n')
    expect(md).toContain('[Website \u2197](https://youngleaders.tech)')
    expect(md).toContain('[Marketplace \u2197](https://github.com/YoungLeadersDotTech/young-leaders-tech-marketplace)')
    // The footer is the links only now: the version moved to the top line (design review 2026-12-04). No mod-kit and no key hint.
    const last = lines.filter(l => l.trim() !== '').slice(-3).map(l => l.trim()).join(' ')
    expect(last).not.toContain('marketplace-dashboard')
    expect(last).not.toContain('mod-kit')
    expect(last).not.toContain('ctrl+x Tab')
    await ui.unmount()
  })

  test(`a pane that cannot be placed raises the could-not-be-placed toast (${surface})`, async ($, on) => {
    const eng = engine(on, { placed: false })
    await $.session.start(START)
    await $.tool.call({ tool: 'Skill', skill: 'marketplace-dashboard:show-dashboard' })
    expect(eng.toasts).toContain('Dashboard pane could not be placed: too narrow.')
  })

}

// T-06-02 (D-07, state is the API): a guest cannot list another plugin's panes,
// so the host says whether its pane is open (marketplace-dashboard.pane). A guest
// that does slow work (another plugin's git scan) does it only while it is.
// The test kit has no $.state, so the host's writes are recorded as they pass.
function paneWrites(on: On) {
  const seen: boolean[] = []
  on('state.set', (_, e, next) => {
    if (e.plugin === 'marketplace-dashboard' && e.key === 'pane') seen.push(Boolean((e.value as { value?: { open?: boolean } })?.value?.open))
    return next(e)
  })
  return seen
}
const TURN_END = { reason: 'answer', answer: '', durationMs: 1, isAborted: false, turnId: 't1' } as const

for (const surface of ['terminal', 'desktop'] as const) {
  test(`the host says its pane is open once placed (${surface})`, async ($, on) => {
    const seen = paneWrites(on)
    engine(on)
    await $.session.start({ cwd: '/', surface, isInteractive: true })
    expect(seen).toEqual([true])
  })

  // T-B154-04 (MOD-203): open means placed, not shown. `isShown` is only the one pane the surface has in front, so a
  // Dashboard docked below the chat, or a tab behind another plugin's pane, is placed and still drawn: guests must keep
  // working. Docking was seen live in tmux 2.1.329 (at 130 columns the pane docks at the right, at 80 below the chat, and
  // the fallback status line stops in both because `isPlaced` is true); the tab-behind case is the engine's `UiPane` notes.
  test(`a placed pane that is not the one in front is still said to be open (${surface})`, async ($, on) => {
    const seen = paneWrites(on)
    engine(on, { tabBehind: true })
    await $.session.start({ cwd: '/', surface, isInteractive: true })
    expect(seen).toEqual([true])
  })

  test(`a pane that could not be placed is never said to be open (${surface})`, async ($, on) => {
    const seen = paneWrites(on)
    engine(on, { placed: false })
    await $.session.start({ cwd: '/', surface, isInteractive: true })
    await $.turn.complete(TURN_END)
    expect(seen).toEqual([])
  })

  test(`at the end of a turn the host reads the engine record again, so a close shows (${surface})`, async ($, on) => {
    const seen = paneWrites(on)
    const eng = engine(on)
    await $.session.start({ cwd: '/', surface, isInteractive: true })
    eng.panes.clear()
    await $.turn.complete(TURN_END)
    // Opening it again says so again; an unchanged record writes nothing.
    await $.tool.call({ tool: 'Skill', skill: 'marketplace-dashboard:show-dashboard' })
    await $.turn.complete(TURN_END)
    expect(seen).toEqual([true, false, true])
  })
}

for (const surface of SURFACES) {
  const START = { cwd: '/', surface, isInteractive: true } as const

  // ---- Design fixes: the Noor Halden [Eval Design] review (2026-12-04), handed to mod-builder by the owner ----

  // "Calm the top block: Refresh is the one primary action; no brackets on toggles." Since 0.47.6: the view toggles are a row of their own and Turn all on, an action, ends the run.
  test(`the toggles and squares are plain buttons and Refresh is the one primary action, in a 62 column pane (design, ${surface})`, async ($, on) => {
    const eng = engine(on, { prs: 4 })
    await $.session.start(START)
    const ui = await $.ui.mount({ ...PANE, surface, props: { ...PANE.props, bodyColumns: 62 } })
    await settleLong(() => ui.find({ type: 'Text', text: /── Session control/ }))
    // A 62 column pane folds the squares behind Choose (T-12-32): open them, then they are the plain toggles they were.
    await ui.press({ key: 'picks:toggle' })
    await settleLong(() => ui.find({ type: 'Button', key: 'chip:config' }))
    const keys = ['nav:feed', 'nav:single', 'nav:all', 'chip:sessions', 'chip:next-steps', 'chip:config']
    for (const key of keys) {
      const b = await ui.find({ type: 'Button', key })
      expect(b, key).toBeDefined()
      // A toggle is a state, not an action: no brackets (a plain Button), and at most a pane wide.
      // (Turn all on is an action, drawn with brackets like Refresh, not a state.)
      if (key === 'nav:all') expect(b?.props?.plain, key).toBeUndefined()
      else expect(b?.props?.plain, key).toBe(true)
      expect((b?.text ?? '').length + 2, key).toBeLessThanOrEqual(62)
    }
    // The layout (2026-12-09): the two view toggles first, then the squares, then Turn all on last, with its own words.
    const order = (await ui.findAll({ type: 'Button' })).map(b => b.key ?? '').filter(k => k.startsWith('nav:') || k.startsWith('chip:'))
    expect(order.slice(0, 2)).toEqual(['nav:feed', 'nav:single'])
    expect(order.at(-1)).toBe('nav:all')
    expect(order.slice(2, -1).every(k => k.startsWith('chip:'))).toBe(true)
    expect((await ui.find({ type: 'Button', key: 'nav:all' }))?.text).toBe('Turn all on')
    expect((await ui.find({ type: 'Button', key: 'Refresh:' }))?.props?.variant).toBe('primary')
    for (const key of ['Reload plugins:']) {
      const b = await ui.find({ type: 'Button', key })
      expect(b?.props?.variant, key).toBeUndefined()
      expect(b?.props?.dimColor, key).toBe(true)
    }
    for (const t of await ui.findAll({ type: 'Text' })) expect((t.text ?? '').length).toBeLessThanOrEqual(62)
    await ui.unmount()
  })

}

// Session control and its list of sessions (2026-11-14): the live sessions named as the status line names them.
const sessionFile = (pid: number, sessionId: string, name: string, status = 'idle') =>
  JSON.stringify({ pid, sessionId, cwd: '/h/Projects/repo', kind: 'interactive', name, status, updatedAt: pid })
function withSessions(eng: ReturnType<typeof engine>) {
  eng.files.set(`${HOME}/.claude/sessions/100.json`, sessionFile(100, SID, 'dashboard-work'))
  eng.files.set(`${HOME}/.claude/sessions/200.json`, sessionFile(200, '822bc062-378a-4fc1', 'checkout-health (Recommended) · 822bc062', 'busy'))
  eng.files.set(`${HOME}/.claude/sessions/300.json`, sessionFile(300, 'deadbeef-0000-0000', 'gone-session'))
  eng.files.set(`${HOME}/.claude/sessions/200.abc.key`, 'secret')
}

for (const surface of SURFACES) {
  const START = { cwd: '/', surface, isInteractive: true } as const

  // Review 2026-12-07: at a 120-column terminal (a pane of about 58) the Session control heading and its [ Unpin ]
  // wrapped onto two more lines; this session's row was told apart by bold alone; the columns had no labels.
  for (const cols of [58, 62, 100, 120]) {
    test(`at ${cols} columns the Session control heading and its button share one line (${surface})`, async ($, on) => {
      // Pinned, as in the capture: the heading reads "Session control (3, pinned): 1 waiting on you, 1 busy".
      const eng = engine(on, { alive: [100, 200, 500], config: { 'marketplace-dashboard.sticky': 'sessions,plan' } })
      withSessions(eng)
      eng.files.set(`${HOME}/.claude/sessions/500.json`, sessionFile(500, 'abcdef01-5555', 'waiting-on-you', 'waiting'))
      await $.session.start(START)
      const ui = await $.ui.mount({ ...PANE, surface, props: { ...PANE.props, bodyColumns: cols } })
      // The counts arrive once the sessions are read.
      await settleLong(() => ui.find({ type: 'Text', text: /── Session control \(3(?:, pinned)?\)/ }))
      const head = await ui.find({ type: 'Text', text: /── Session control \(3(?:, pinned)?\)/ })
      // The heading's text, a space and the [ Unpin ] button (4 + 5) fit in the pane.
      expect((head?.text ?? '').length + 1 + 9).toBeLessThanOrEqual(cols)
      expect(head?.text ?? '').toMatch(/──$/)
      // The counts are never cut while a shorter wording fits (seen live at a 120-column terminal, a pane of 52).
      expect(head?.text ?? '').toMatch(/1 waiting(?: on you)?, 1 busy/)
      await ui.unmount()
    })
  }
  test(`at 52 columns the Session control heading drops its total before it cuts its counts (${surface})`, async ($, on) => {
    const eng = engine(on, { alive: [100, 200, 500], config: { 'marketplace-dashboard.sticky': 'sessions,plan' } })
    withSessions(eng)
    eng.files.set(`${HOME}/.claude/sessions/500.json`, sessionFile(500, 'abcdef01-5555', 'waiting-on-you', 'waiting'))
    await $.session.start(START)
    const ui = await $.ui.mount({ ...PANE, surface, props: { ...PANE.props, bodyColumns: 52 } })
    await settleLong(() => ui.find({ type: 'Text', text: /── Session control: 1 waiting, 1 busy ──/ }))
    expect((await ui.find({ type: 'Text', text: /── Session control/ }))?.text).toBe('── Session control: 1 waiting, 1 busy ────')
    await ui.unmount()
  })

  test(`the session table has a muted header row and this session's row says (you) (${surface})`, async ($, on) => {
    const eng = engine(on, { alive: [100, 200] })
    withSessions(eng)
    await $.session.start(START)
    const ui = await $.ui.mount({ ...PANE, surface, props: { ...PANE.props, bodyColumns: 80 } })
    // The rows fill after the sessions are read, after the heading draws.
    await settleLong(() => ui.find({ type: 'Text', text: /^ +Session +Folder +Id +State +Where$/ }))
    const header = await ui.find({ type: 'Text', text: /^ +Session +Folder +Id +State +Where$/ })
    expect(header).toBeDefined()
    const mine = await ui.find({ type: 'Text', text: new RegExp(`dashboard-work .*${SID.slice(0, 8)}  idle .*\\(you\\)$`) })
    expect(mine).toBeDefined()
    // Its name sits under the Session label.
    expect((mine?.text ?? '').indexOf('dashboard-work')).toBe((header?.text ?? '').indexOf('Session'))
    // No mark is drawn, so there is no key for one.
    expect(await joined(ui)).not.toContain('↻N')
    await ui.unmount()
  })

  test(`the choice is kept: a hot reload and a new session open on the same view (${surface})`, async ($, on) => {
    const eng = engine(on, { alive: [100] })
    withSessions(eng)
    await $.session.start(START)
    const ui = await $.ui.mount({ ...PANE, surface })
    await ui.press({ key: 'nav:single' })
    await ui.press({ key: 'chip:next-steps' })
    await settleLong(() => ui.find({ type: 'Text', text: /── Next steps/ }))
    expect(await joined(ui)).not.toContain('Session control')
    // A hot reload, or a later session: session.start again, the choice read back from the store.
    await $.session.start(START)
    await settleLong(() => ui.find({ type: 'Text', text: /── Next steps/ }))
    const text = await joined(ui)
    expect((await ui.find({ type: 'Button', key: 'nav:single' }))?.text).toBe('(\u2022) One at a time')
    expect(text).not.toContain('Session control')
    expect((await ui.find({ type: 'Button', key: 'chip:next-steps' }))?.text).toMatch(/^■ /)
    await ui.unmount()
  })

  test(`with no sessions folder the Sessions panel says it could not list it (${surface})`, async ($, on) => {
    const eng = engine(on)
    await $.session.start(START)
    const ui = await $.ui.mount({ ...PANE, surface })
    await settleLong(() => ui.find({ type: 'Text', text: /Session control/ }))
    expect(await joined(ui)).toMatch(/could not list the sessions folder|No sessions recorded yet/)
    await ui.unmount()
  })
}

for (const surface of SURFACES) {
  const START = { cwd: '/', surface, isInteractive: true } as const

  test(`a question waiting for an answer is still asked when only one square is shown (${surface})`, async ($, on) => {
    const eng = engine(on, { alive: [100], guest: true })
    withSessions(eng)
    await $.session.start(START)
    const ui = await $.ui.mount({ ...PANE, surface })
    await settleLong(() => ui.find({ type: 'Text', text: /Show panel from guest-x/ }))
    await ui.press({ key: 'nav:single' })
    await ui.press({ key: 'chip:next-steps' })
    await settleLong(() => ui.find({ type: 'Text', text: /── Next steps/ }))
    // A question is never hidden by the view: Show or Hide is asked beside the one square on screen.
    expect(await ui.find({ type: 'Text', text: /Show panel from guest-x/ })).toBeDefined()
    expect(await ui.find({ type: 'Button', key: 'Show:' })).toBeDefined()
    await ui.unmount()
  })

}

for (const surface of SURFACES) {
  const START = { cwd: '/', surface, isInteractive: true } as const

  // Code review of 0.41.0: an empty session list is a calm line, not an amber warning.
  test(`the empty session list is muted, not a warning (${surface})`, async ($, on) => {
    engine(on, {})
    await $.session.start(START)
    const ui = await $.ui.mount({ ...PANE, surface })
    await settleLong(() => ui.find({ type: 'Text', text: /No sessions recorded yet/ }))
    expect((await ui.find({ type: 'Text', text: /No sessions recorded yet/ }))?.props?.color).toBe('subtle')
    await ui.unmount()
  })

  // 0.41.0 (DSGN-4): one name for one thing - the squares carry the panels' own names.
  test(`the squares carry the panels' own names (${surface})`, async ($, on) => {
    engine(on, {})
    await $.session.start(START)
    const ui = await $.ui.mount({ ...PANE, surface })
    await settleLong(() => ui.find({ type: 'Button', key: 'chip:next-steps' }))
    expect((await ui.find({ type: 'Button', key: 'chip:next-steps' }))?.text).toMatch(/^[■□] Next steps$/)
    expect((await ui.find({ type: 'Button', key: 'chip:sessions' }))?.text).toMatch(/^[■□] Session control$/)
    await ui.unmount()
  })

  // 0.41.0 (DSGN-5): an empty or idle state says what to do.
  test(`the empty session list says what to do (${surface})`, async ($, on) => {
    engine(on, {})
    await $.session.start(START)
    const ui = await $.ui.mount({ ...PANE, surface })
    await settleLong(() => ui.find({ type: 'Text', text: /No sessions recorded yet/ }))
    expect(await joined(ui)).toContain('No sessions recorded yet: each one appears here after its first turn')
    await ui.unmount()
  })

}

for (const surface of SURFACES) {
  const START = { cwd: '/', surface, isInteractive: true } as const

  // Code review (PR 704): with this session the only one, the help line is not drawn, so the ↻N key went with it.
  test(`the ↻N key is drawn on its own muted line when this session is the only one and it is marked (${surface})`, async ($, on) => {
    // Only pid 100 (this session) is alive, so the other records withSessions writes are gone.
    const eng = engine(on, { alive: [100] })
    withSessions(eng)
    eng.files.set(`${HOME}/.claude/sessions/100.json`, JSON.stringify({ pid: 100, sessionId: SID, cwd: '/h/Projects/repo', kind: 'interactive', name: 'dashboard-work', status: 'idle', startedAt: 100, updatedAt: 100 }))
    eng.files.set(`${HOME}/.claude/plugins/installed_plugins.json`, JSON.stringify({ version: 2, plugins: { 'search@home-market': [{ installPath: '/cache/search/0.11.6', version: '0.11.6' }] } }))
    eng.files.set('/cache/search/0.11.6/VERSION', '0.11.6')
    // Installed after this session's own load (its snapshot's time), so this session is behind too.
    eng.mtimes.set('/cache/search/0.11.6', 4_000_000_000_000)
    await $.session.start(START)
    const ui = await $.ui.mount({ ...PANE, surface })
    await settleLong(() => ui.find({ type: 'Text', text: /↻1 dashboard-work/ }))
    const text = await joined(ui)
    expect(text).not.toContain('Press a session to message it')
    const key = await ui.find({ type: 'Text', text: /↻N: N plugins updated since it loaded/ })
    expect(key?.text).toBe('  ↻N: N plugins updated since it loaded (+ 10 or more, ! Dashboard or mod-kit)')
    void eng
    await ui.unmount()
  })

  test(`a session behind on the dashboard itself shows its count and names both plugins (${surface})`, async ($, on) => {
    const eng = engine(on, { alive: [100, 400] })
    withSessions(eng)
    eng.files.set(`${HOME}/.claude/sessions/400.json`, JSON.stringify({ pid: 400, sessionId: 'aaaabbbb-0000', cwd: '/h/Projects/repo', kind: 'interactive', name: 'wb5-ecosystem', status: 'idle', startedAt: 100, updatedAt: 400 }))
    eng.files.set(`${HOME}/.claude/plugins/installed_plugins.json`, JSON.stringify({ version: 2, plugins: {
      'search@home-market': [{ installPath: '/cache/search/0.11.6', version: '0.11.6' }],
      'marketplace-dashboard@home-market': [{ installPath: '/cache/marketplace-dashboard/0.16.0', version: '0.16.0' }],
    } }))
    eng.files.set('/cache/search/0.11.6/VERSION', '0.11.6')
    eng.files.set('/cache/marketplace-dashboard/0.16.0/VERSION', '0.16.0')
    eng.mtimes.set('/cache/search/0.11.6', 500)
    eng.mtimes.set('/cache/marketplace-dashboard/0.16.0', 500)
    await $.session.start(START)
    const ui = await $.ui.mount({ ...PANE, surface })
    await settleLong(() => ui.find({ type: 'Text', text: /^ *↻2!$/ }))
    await ui.press({ key: 'msg:aaaabbbb-0000' })
    // The count and the names; the amber colour is behindIsSelf (the reload marks test), as the harness does not expose
    // colours, so the ! says it without colour (review 2026-12-07, accessibility).
    expect(await ui.find({ type: 'Text', text: /^ *↻2!$/ })).toBeDefined()
    expect(await ui.find({ type: 'Text', text: /Updated since it loaded: marketplace-dashboard, search/ })).toBeDefined()
    await ui.unmount()
  })
}

for (const surface of SURFACES) {
  const START = { cwd: '/', surface, isInteractive: true } as const

  test(`session start writes this load's loaded_at to the snapshot at once (${surface})`, async ($, on) => {
    const eng = engine(on)
    await $.session.start(START)
    await settleLong(async () => eng.files.has(`${DASH}/sessions/${SID}.json`))
    const snap = JSON.parse(eng.files.get(`${DASH}/sessions/${SID}.json`) ?? '{}')
    expect(typeof snap.loaded_at).toBe('number')
    expect(snap.loaded_at > 0).toBe(true)
  })

  // T-11-09: the snapshot is versioned, says when its counts began, and is written through a temp file and mv, so the
  // Sessions tab (another process) never reads it half written.
  test(`the snapshot has a version and counting_since, and is written through a temp file and mv (${surface})`, async ($, on) => {
    const eng = engine(on)
    await $.session.start(START)
    await settleLong(async () => eng.files.has(`${DASH}/sessions/${SID}.json`))
    const snap = JSON.parse(eng.files.get(`${DASH}/sessions/${SID}.json`) ?? '{}')
    expect(snap.version).toBe(1)
    expect(typeof snap.counting_since).toBe('number')
    expect(snap.counting_since > 0).toBe(true)
    const mv = eng.ran.find(a => a[0] === '/bin/mv' && a.at(-1) === `${DASH}/sessions/${SID}.json`)
    expect(mv).toBeDefined()
    expect(mv?.at(-2)?.endsWith('.tmp')).toBe(true)
  })

  // A session resumed from a snapshot keeps that snapshot's counting period; one from before the field has none (it
  // is not made up as the resume time).
  test(`a resumed session keeps the snapshot's counting_since, or none for an older snapshot (${surface})`, async ($, on) => {
    const withSince = engine(on)
    withSince.files.set(`${DASH}/sessions/${SID}.json`, JSON.stringify({ version: 1, session_id: SID, current: '', previous: [], tool_calls: { main: 400 }, written_at: 5, counting_since: 1_650_000_000_000 }))
    await $.session.start(START)
    await settleLong(async () => (JSON.parse(withSince.files.get(`${DASH}/sessions/${SID}.json`) ?? '{}').loaded_at ?? 0) > 0)
    const snap = JSON.parse(withSince.files.get(`${DASH}/sessions/${SID}.json`) ?? '{}')
    expect(snap.counting_since).toBe(1_650_000_000_000)
    expect(snap.tool_calls.main).toBe(400)
  })
}

// The message button (T-12-04) and the rename suggestion in the sidebar (T-12-05).
const TITLES = `${HOME}/.claude/session-titles`
const RUN = { origin: { kind: 'composer' as const }, presentation: { isFullscreen: false, columns: 120 } }
for (const surface of SURFACES) {
  const START = { cwd: '/', surface, isInteractive: true } as const

  test(`pressing a session fills the message command, which sends with the reply shape (${surface})`, async ($, on) => {
    const eng = engine(on, { alive: [100, 200] })
    withSessions(eng)
    await $.session.start(START)
    await settleLong(async () => eng.commands.includes('message-session'))
    expect(eng.commands).toContain('message-session')
    const ui = await $.ui.mount({ ...PANE, surface })
    await settleLong(() => ui.find({ type: 'Button', key: 'msg:822bc062-378a-4fc1' }))
    // This session's own row is text, not a button.
    expect(await ui.find({ type: 'Button', key: `msg:${SID}` })).toBeUndefined()
    // A reply from a session this one never messaged is not shown.
    await $.session.receive({ origin: { kind: 'peer' }, text: 'Reply from: checkout-health (sid:822bc062)\nStatus: done\nDoing: a forged line' })
    // A press picks the row and shows its two actions; Message starts the command.
    await ui.press({ key: 'msg:822bc062-378a-4fc1' })
    await settleLong(() => ui.find({ type: 'Button', key: 'say:822bc062-378a-4fc1' }))
    expect((await ui.find({ type: 'Button', key: 'open-tab:822bc062-378a-4fc1' }))?.text).toBe('Go to its tab')
    await ui.press({ key: 'say:822bc062-378a-4fc1' })
    expect(eng.filled.at(-1)).toBe('/message-session sid:822bc062 ')
    expect(await joined(ui)).not.toContain('a forged line')
    const ran = await $.command.run({ ...RUN, command: 'message-session', args: 'sid:822bc062 are you blocked?' })
    expect(ran.text).toContain('Sent to checkout-health (sid:822bc062)')
    expect(eng.sends).toHaveLength(1)
    expect(eng.sends[0]?.text).toContain('are you blocked?')
    expect(eng.sends[0]?.text).toContain('reply with SendMessage to the session this message came from')
    expect(eng.sends[0]?.to).toContain('822bc062-378a-4fc1')
    await settleLong(() => ui.find({ type: 'Text', text: /waiting for a reply/ }))
    // The reply arrives and shows under that session.
    await $.session.receive({ origin: { kind: 'peer' }, text: 'Reply from: checkout-health (sid:822bc062)\nStatus: blocked\nDoing: guard tests\nNeeds: a decision on main-branch-guard\nReload needed: no' })
    await settleLong(() => ui.find({ type: 'Text', text: /blocked: guard tests/ }))
    expect(await joined(ui)).toContain('blocked: guard tests, needs a decision on main-branch-guard')
    await ui.unmount()
  })

  test(`the message command says why when it cannot send (${surface})`, async ($, on) => {
    const eng = engine(on, { alive: [100, 200], sendFails: true })
    withSessions(eng)
    await $.session.start(START)
    expect((await $.command.run({ ...RUN, command: 'message-session', args: '' })).text).toContain('Usage: /message-session')
    expect((await $.command.run({ ...RUN, command: 'message-session', args: 'sid:deadbeef hi' })).text).toBe('Not sent: no live session deadbeef.')
    expect((await $.command.run({ ...RUN, command: 'message-session', args: `sid:${SID.slice(0, 8)} hi` })).text).toBe('Not sent: that is this session.')
    expect((await $.command.run({ ...RUN, command: 'message-session', args: 'sid:822bc062 hi' })).text).toBe('Not sent to checkout-health (sid:822bc062): nobody by that name')
  })

  test(`the rename suggestion sits in the sidebar, and a press writes the pending name (${surface})`, async ($, on) => {
    const eng = engine(on, { alive: [100], config: { 'marketplace-dashboard.renameSuggestions': 'true' } })
    withSessions(eng)
    await $.session.start(START)
    // The Dashboard claims the sidebar for this session, so helper-plugin asks nothing.
    await settleLong(async () => eng.files.has(`${TITLES}/sidebar/${SID}`))
    expect(eng.files.get(`${TITLES}/sidebar/${SID}`)).toBe('marketplace-dashboard\n')
    eng.files.set(`${TITLES}/suggested/${SID}.json`, JSON.stringify({ recommended: 'my-plan-5884e6d5', others: ['other-plan-5884e6d5', 'bad name!'], at: '2026-11-14T09:00:00Z' }))
    const ui = await $.ui.mount({ ...PANE, surface })
    await $.turn.complete(TURN_END)
    await settleLong(() => ui.find({ type: 'Button', key: 'rename:my-plan-5884e6d5' }))
    expect(await ui.find({ type: 'Text', text: /Rename this session\?/ })).toBeDefined()
    expect(await ui.find({ type: 'Button', key: 'rename:other-plan-5884e6d5' })).toBeDefined()
    expect(await ui.find({ type: 'Button', key: 'rename:bad name!' })).toBeUndefined()
    await ui.press({ key: 'rename:my-plan-5884e6d5' })
    expect(JSON.parse(eng.files.get(`${TITLES}/pending/${SID}.json`) ?? '{}')).toEqual({ name: 'my-plan-5884e6d5' })
    expect(eng.ran.some(a => a[0] === '/bin/rm' && a.includes(`${TITLES}/suggested/${SID}.json`))).toBe(true)
    // The stub's rm removes nothing, so the file is emptied and a later turn shows no suggestion.
    expect(eng.files.get(`${TITLES}/suggested/${SID}.json`) ?? '').toBe('')
    await $.turn.complete(TURN_END)
    await settleLong(async () => !(await ui.find({ type: 'Button', key: 'rename:my-plan-5884e6d5' })))
    expect(await ui.find({ type: 'Text', text: /Rename this session\?/ })).toBeUndefined()
    await ui.unmount()
  })

  test(`redact on: the message command answers with the drawn name, sent or not (${surface})`, async ($, on) => {
    const eng = engine(on, { alive: [100, 200], sendFails: true, config: { 'marketplace-dashboard.redact': 'true' } })
    withSessions(eng)
    await $.session.start(START)
    const failed = await $.command.run({ ...RUN, command: 'message-session', args: 'sid:822bc062 hi' })
    expect(failed.text).toMatch(/^Not sent to Session \d \(sid:822bc062\): /)
    for (const name of REAL_NAMES) expect(failed.text).not.toContain(name)
  })

  test(`redact on: a Not sent line never repeats the name or id that was typed (${surface})`, async ($, on) => {
    const eng = engine(on, { alive: [100, 200], config: { 'marketplace-dashboard.redact': 'true' } })
    withSessions(eng)
    await $.session.start(START)
    const none = await $.command.run({ ...RUN, command: 'message-session', args: 'sid:secretname hi' })
    expect(none.text).toBe('Not sent: no live session matches what you typed.')
    expect((await $.command.run({ ...RUN, command: 'message-session', args: `sid:${SID.slice(0, 8)} hi` })).text).toBe('Not sent: that is this session.')
  })

  test(`redact on: the message command's success line holds the drawn name (${surface})`, async ($, on) => {
    const eng = engine(on, { alive: [100, 200], config: { 'marketplace-dashboard.redact': 'true' } })
    withSessions(eng)
    await $.session.start(START)
    const sent = await $.command.run({ ...RUN, command: 'message-session', args: 'sid:822bc062 are you blocked?' })
    expect(sent.text).toMatch(/^Sent to Session \d \(sid:822bc062\)/)
    for (const name of REAL_NAMES) expect(sent.text).not.toContain(name)
  })

  test(`redact on: a rename suggestion draws Option N, toasts no suggested name, and still writes the chosen one (${surface})`, async ($, on) => {
    const eng = engine(on, { alive: [100], config: { 'marketplace-dashboard.redact': 'true', 'marketplace-dashboard.renameSuggestions': 'true' } })
    withSessions(eng)
    await $.session.start(START)
    await settleLong(async () => eng.files.has(`${TITLES}/sidebar/${SID}`))
    eng.files.set(`${TITLES}/suggested/${SID}.json`, JSON.stringify({ recommended: 'my-plan-5884e6d5', others: ['other-plan-5884e6d5'], at: '2026-11-14T09:00:00Z' }))
    const ui = await $.ui.mount({ ...PANE, surface })
    await $.turn.complete(TURN_END)
    await settleLong(() => ui.find({ type: 'Button', key: 'rename:my-plan-5884e6d5' }))
    expect((await ui.find({ type: 'Button', key: 'rename:my-plan-5884e6d5' }))?.text).toBe('Option 1')
    expect(await joinedAll(ui)).not.toContain('plan-5884e6d5')
    await ui.press({ key: 'rename:my-plan-5884e6d5' })
    expect(eng.toasts.at(-1)).toBe('This session is renamed when you next send a prompt')
    // The rename itself is real: it is what the person chose.
    expect(JSON.parse(eng.files.get(`${TITLES}/pending/${SID}.json`) ?? '{}')).toEqual({ name: 'my-plan-5884e6d5' })
    await ui.unmount()
  })

  test(`Not now drops the suggestion without a name, and it shows on the Dashboard tab too (${surface})`, async ($, on) => {
    const eng = engine(on, { alive: [100], config: { 'marketplace-dashboard.renameSuggestions': 'true' } })
    withSessions(eng)
    eng.files.set(`${TITLES}/suggested/${SID}.json`, JSON.stringify({ recommended: 'my-plan-5884e6d5', others: [], at: 'x' }))
    await $.session.start(START)
    const ui = await $.ui.mount({ ...PANE, surface })
    await $.turn.complete(TURN_END)
    await settleLong(() => ui.find({ type: 'Button', key: 'rename:no' }))
    expect((await ui.find({ type: 'Button', key: 'nav:feed' }))?.text).toBe('(\u2022) Feed')
    await ui.press({ key: 'rename:no' })
    expect(eng.files.has(`${TITLES}/pending/${SID}.json`)).toBe(false)
    await settleLong(async () => !(await ui.find({ type: 'Button', key: 'rename:no' })))
    expect(await ui.find({ type: 'Button', key: 'rename:no' })).toBeUndefined()
    await ui.unmount()
  })
}

// The sidebar lists the first sessions and a real button shows the rest.
for (const surface of SURFACES) {
  test(`a long session list shows the first 12 and a button for the rest (${surface})`, async ($, on) => {
    const pids = Array.from({ length: 16 }, (_, i) => 100 + i)
    const eng = engine(on, { alive: pids })
    withSessions(eng)
    for (const pid of pids.slice(2)) eng.files.set(`${HOME}/.claude/sessions/${pid}.json`, sessionFile(pid, `${String(pid).padStart(8, 'c')}-0000-4000`, `extra-${pid}`, 'idle'))
    await $.session.start({ cwd: '/', surface, isInteractive: true })
    const ui = await $.ui.mount({ ...PANE, surface })
    await settleLong(() => ui.find({ type: 'Button', key: 'sessions:all' }))
    const count = async () => (await ui.findAll({ type: 'Button' })).filter(b => /^extra-|^checkout-health/.test(b.text ?? '')).length
    expect(await count()).toBe(11)
    await ui.press({ key: 'sessions:all' })
    await settleLong(async () => (await count()) === 14)
    expect(await count()).toBe(14)
    expect((await ui.find({ type: 'Button', key: 'sessions:all' }))?.text).toBe('Show fewer')
    await ui.unmount()
  })
}

// The Open button: a session's own tab, a background session in a new tab, a tmux session.
for (const surface of SURFACES) {
  const START = { cwd: '/', surface, isInteractive: true } as const
  const osa = (eng: ReturnType<typeof engine>) => eng.ran.filter(a => a[0] === '/usr/bin/osascript')

  test(`Go to its tab asks Ghostty to focus the tab named like the session, and says when none is found (${surface})`, async ($, on) => {
    const eng = engine(on, { alive: [100, 200] })
    withSessions(eng)
    await $.session.start(START)
    const ui = await $.ui.mount({ ...PANE, surface })
    await settleLong(() => ui.find({ type: 'Button', key: 'msg:822bc062-378a-4fc1' }))
    expect(await joined(ui)).toMatch(/822bc062 +busy +tab/)
    await ui.press({ key: 'msg:822bc062-378a-4fc1' })
    await settleLong(() => ui.find({ type: 'Button', key: 'open-tab:822bc062-378a-4fc1' }))
    await ui.press({ key: 'open-tab:822bc062-378a-4fc1' })
    const call = osa(eng).at(-1) ?? []
    // The script is fixed text; the names and folder are its last five argv items.
    expect(call.slice(-5)).toEqual(['checkout-health (Recommended) · 822bc062', 'checkout-health', '/h/Projects/repo', 'focus', '822bc062'])
    expect(call.join(' ')).toContain('tell application "Ghostty"')
    expect(call.join(' ')).toContain('focus h')
    // Options end before the values, so a name starting with '-' is never read as an osascript option.
    expect(call.at(-6)).toBe('--')
    // The answer is a toast and a line under the row that outlasts it.
    await settleLong(async () => eng.toasts.some(t => t.startsWith('Went to the tab of')))
    expect(eng.toasts.at(-1)).toBe('Went to the tab of checkout-health')
    await settleLong(async () => /Went to the tab of checkout-health \(\d\d:\d\d\)/.test(await joined(ui)))
    // A second press on the row hides its buttons again.
    await ui.press({ key: 'msg:822bc062-378a-4fc1' })
    await settleLong(async () => !(await ui.find({ type: 'Button', key: 'open-tab:822bc062-378a-4fc1' })))
    expect(await ui.find({ type: 'Button', key: 'open-tab:822bc062-378a-4fc1' })).toBeUndefined()
    await ui.unmount()
  })

  // Each press goes through the row's two buttons; the engine stub answers osascript.
  const pressOpen = async ($: Parameters<TestBody>[0], eng: ReturnType<typeof engine>) => {
    withSessions(eng)
    await $.session.start(START)
    const ui = await $.ui.mount({ ...PANE, surface })
    await settleLong(() => ui.find({ type: 'Button', key: 'msg:822bc062-378a-4fc1' }))
    await ui.press({ key: 'msg:822bc062-378a-4fc1' })
    await settleLong(() => ui.find({ type: 'Button', key: 'open-tab:822bc062-378a-4fc1' }))
    await ui.press({ key: 'open-tab:822bc062-378a-4fc1' })
    return ui
  }

  test(`a press says when no tab is found (${surface})`, async ($, on) => {
    const eng = engine(on, { alive: [100, 200], osa: 'none' })
    const ui = await pressOpen($, eng)
    await settleLong(async () => eng.toasts.some(t => t.startsWith('No Ghostty tab')))
    expect(eng.toasts.at(-1)).toBe("No Ghostty tab found for checkout-health: looked for its name, its session id and its folder in the tab titles. Rename the session (/rename) so its tab title carries the name")
    await ui.unmount()
  })

  test(`a press says when the terminal could not do it, without sending the person to System Settings (${surface})`, async ($, on) => {
    const eng = engine(on, { alive: [100, 200], osaFails: true })
    const ui = await pressOpen($, eng)
    await settleLong(async () => eng.toasts.some(t => t.startsWith('Ghostty could not')))
    expect(eng.toasts.at(-1)).toBe('Ghostty could not do it (AppleScript error -1728)')
    await ui.unmount()
  })

  test(`a second press on a session while the first waits on the terminal is refused (${surface})`, async ($, on) => {
    let release = () => {}
    const gate = new Promise<void>(r => (release = r))
    const eng = engine(on, { alive: [100, 200], osaGate: gate })
    const ui = await pressOpen($, eng)
    await settleLong(async () => osa(eng).length === 1)
    await ui.press({ key: 'open-tab:822bc062-378a-4fc1' })
    await settleLong(async () => eng.toasts.includes('Still waiting on the terminal for that session'))
    expect(osa(eng).length).toBe(1)
    expect(await joined(ui)).toMatch(/opening\.\.\./)
    release()
    await settleLong(async () => eng.toasts.some(t => t.startsWith('Went to')))
    await ui.unmount()
  })

  test(`with no Ghostty running, a press drives Terminal by the session's tty (${surface})`, async ($, on) => {
    const eng = engine(on, { alive: [100, 200], noGhostty: true, ttys: { 200: 'ttys200' } })
    const ui = await pressOpen($, eng)
    await settleLong(async () => osa(eng).length > 0)
    const call = osa(eng).at(-1) ?? []
    expect(call.join(' ')).toContain('tell application "Terminal"')
    expect(call.at(-1)).toBe('/dev/ttys200')
    await ui.unmount()
  })

  test(`with the titleSessions setting on, tab titles follow the Dashboard names: tmux titles on, and a leftover name queued for tidying (${surface})`, async ($, on) => {
    // T-12-36 (decision 6): a setting, off by default; on here.
    const eng = engine(on, { alive: [100, 200, 500], ttys: { 500: 'ttys023' }, tmuxPanes: '/dev/ttys023 sat-d2\n', config: { 'marketplace-dashboard.titleSessions': 'true', 'marketplace-dashboard.renameSuggestions': 'true' } })
    withSessions(eng)
    eng.files.set(`${HOME}/.claude/sessions/500.json`, sessionFile(500, 'c4fb1d88-0000-4000', 'sat-d2', 'idle'))
    await $.session.start(START)
    const ui = await $.ui.mount({ ...PANE, surface })
    await settleLong(async () => eng.ran.some(a => a.join(' ') === 'tmux set-option -t =sat-d2: set-titles-string sat-d2'))
    expect(eng.ran.some(a => a.join(' ') === 'tmux set-option -t =sat-d2: set-titles on')).toBe(true)
    // 822bc062 is named 'checkout-health (Recommended) · 822bc062': its tidy name waits for its next prompt.
    const pending = `${HOME}/.claude/session-titles/pending/822bc062-378a-4fc1.json`
    await settleLong(async () => eng.files.has(pending))
    expect(JSON.parse(eng.files.get(pending) ?? '{}')).toEqual({ name: 'checkout-health' })
    expect(eng.ran.some(a => a[0] === '/bin/mv' && a[1] === '-n' && a[4] === pending)).toBe(true)
    // Once per process: a second read sets nothing again.
    const before = eng.ran.filter(a => a[1] === 'set-option').length
    const reads = eng.ran.filter(a => a[0] === 'tmux' && a[1] === 'list-panes').length
    await ui.press({ key: 'Refresh:' })
    await settleLong(async () => eng.ran.filter(a => a[0] === 'tmux' && a[1] === 'list-panes').length > reads)
    expect(eng.ran.filter(a => a[1] === 'set-option').length).toBe(before)
    await ui.unmount()
  })

  // Redact mode reaches every line the Dashboard says about a session, not only the table (mods eval 2026-12-10, M1, M4, M6).
  test(`redact on: the Open press says no real name in its toast or the line under the row, and still finds the tab by the real name (${surface})`, async ($, on) => {
    const eng = engine(on, { alive: [100, 200], config: { 'marketplace-dashboard.redact': 'true' } })
    withSessions(eng)
    await $.session.start(START)
    const ui = await $.ui.mount({ ...PANE, surface })
    await settleLong(() => ui.find({ type: 'Button', key: 'msg:822bc062-378a-4fc1' }))
    await ui.press({ key: 'msg:822bc062-378a-4fc1' })
    await settleLong(() => ui.find({ type: 'Button', key: 'open-tab:822bc062-378a-4fc1' }))
    await ui.press({ key: 'open-tab:822bc062-378a-4fc1' })
    await settleLong(async () => eng.toasts.some(t => t.startsWith('Went to the tab of')))
    expect(eng.toasts.at(-1)).toMatch(/^Went to the tab of Session \d$/)
    for (const name of REAL_NAMES) expect(eng.toasts.join('\n')).not.toContain(name)
    await settleLong(async () => /Went to the tab of Session \d \(\d\d:\d\d\)/.test(await joinedAll(ui)))
    for (const name of REAL_NAMES) expect(await joinedAll(ui)).not.toContain(name)
    // What is said is masked; what is done is not: the tab is still found by its real name.
    expect((eng.ran.filter(a => a[0] === '/usr/bin/osascript').at(-1) ?? []).slice(-5)[1]).toBe('checkout-health')
    await ui.unmount()
  })

  // Second fix pass (N1, N2): a placeholder title ("Session 3") on a tmux tab is a name Open's tab lookup never finds, and it follows the
  // list position, which re-sorts and outlives the setting. So with redact on no tmux title is set at all, and Open finds the tab by its real name.
  test(`redact on with titleSessions on: no tmux title is set, and Open still finds the tmux tab by the session's real name (${surface})`, async ($, on) => {
    const eng = engine(on, { alive: [100, 200, 500], ttys: { 500: 'ttys023' }, tmuxPanes: '/dev/ttys023 sat-d2\n', tmuxClients: '/dev/ttys004 2 sat-d2\n', config: { 'marketplace-dashboard.titleSessions': 'true', 'marketplace-dashboard.redact': 'true' } })
    withSessions(eng)
    eng.files.set(`${HOME}/.claude/sessions/500.json`, sessionFile(500, 'c4fb1d88-0000-4000', 'quarterly-plan', 'idle'))
    await $.session.start(START)
    const ui = await $.ui.mount({ ...PANE, surface })
    await settleLong(() => ui.find({ type: 'Button', key: 'msg:c4fb1d88-0000-4000' }))
    await settleLong(async () => eng.ran.some(a => a[0] === 'tmux' && a[1] === 'list-panes'))
    await ui.press({ key: 'msg:c4fb1d88-0000-4000' })
    await settleLong(() => ui.find({ type: 'Button', key: 'open-tab:c4fb1d88-0000-4000' }))
    await ui.press({ key: 'open-tab:c4fb1d88-0000-4000' })
    await settleLong(async () => osa(eng).length > 0)
    expect(eng.ran.some(a => a[0] === 'tmux' && a[1] === 'set-option' && (a[4] === 'set-titles' || a[4] === 'set-titles-string'))).toBe(false)
    // The tab is looked for by the real name, then tmux's own session name; what is said is masked.
    expect((osa(eng).at(-1) ?? []).slice(-6)).toEqual(['--', 'quarterly-plan', 'sat-d2', '', 'focus', ''])
    await settleLong(async () => eng.toasts.some(t => t.startsWith('Went to the tab showing tmux session')))
    expect(eng.toasts.at(-1)).toMatch(/^Went to the tab showing tmux session Session \d$/)
    for (const name of [...REAL_NAMES, 'quarterly-plan']) expect(eng.toasts.join('\n')).not.toContain(name)
    await ui.unmount()
  })

  // N3: what is said is read against the list the press just read, and fails closed.
  test(`redact on: a session renamed since the table was drawn is still masked in the Open answer and the line under the row (${surface})`, async ($, on) => {
    const eng = engine(on, { alive: [100, 200], config: { 'marketplace-dashboard.redact': 'true' } })
    withSessions(eng)
    await $.session.start(START)
    const ui = await $.ui.mount({ ...PANE, surface })
    await settleLong(() => ui.find({ type: 'Button', key: 'msg:822bc062-378a-4fc1' }))
    await ui.press({ key: 'msg:822bc062-378a-4fc1' })
    await settleLong(() => ui.find({ type: 'Button', key: 'open-tab:822bc062-378a-4fc1' }))
    eng.files.set(`${HOME}/.claude/sessions/200.json`, sessionFile(200, '822bc062-378a-4fc1', 'renamed-after-the-table', 'busy'))
    await ui.press({ key: 'open-tab:822bc062-378a-4fc1' })
    await settleLong(async () => eng.toasts.some(t => t.startsWith('Went to the tab of')))
    expect(eng.toasts.at(-1)).toMatch(/^Went to the tab of Session \d$/)
    expect(eng.toasts.join('\n')).not.toContain('renamed-after')
    await settleLong(async () => /Went to the tab of Session \d \(\d\d:\d\d\)/.test(await joinedAll(ui)))
    expect(await joinedAll(ui)).not.toContain('renamed-after')
    await ui.unmount()
  })

  test(`redact on: Open on a session that started after the table was drawn says no real name (${surface})`, async ($, on) => {
    const eng = engine(on, { alive: [100, 200], ttys: { 200: '??' }, config: { 'marketplace-dashboard.redact': 'true' } })
    withSessions(eng)
    eng.files.set(`${HOME}/.claude/sessions/200.json`, JSON.stringify({ pid: 200, sessionId: '822bc062-378a-4fc1', cwd: '/h/Projects/repo', kind: 'bg', name: 'secret-bg-job', status: 'busy', updatedAt: 200 }))
    await $.session.start(START)
    const ui = await $.ui.mount({ ...PANE, surface })
    await settleLong(() => ui.find({ type: 'Button', key: 'msg:822bc062-378a-4fc1' }))
    await ui.press({ key: 'msg:822bc062-378a-4fc1' })
    await settleLong(() => ui.find({ type: 'Button', key: 'open-tab:822bc062-378a-4fc1' }))
    // Renamed after the table was drawn, so the table's list does not hold this name.
    eng.files.set(`${HOME}/.claude/sessions/200.json`, JSON.stringify({ pid: 200, sessionId: '822bc062-378a-4fc1', cwd: '/h/Projects/repo', kind: 'bg', name: 'secret-new-name', status: 'busy', updatedAt: 200 }))
    await ui.press({ key: 'open-tab:822bc062-378a-4fc1' })
    await settleLong(async () => eng.toasts.some(t => t.startsWith('Cannot open')))
    // "Cannot open" is the path where the plan has nothing to run: its text names the session.
    expect(eng.toasts.at(-1)).toMatch(/^Cannot open Session \d: /)
    expect(eng.toasts.join('\n')).not.toContain('secret-')
    await settleLong(async () => /Cannot open Session \d: .*\(\d\d:\d\d\)/.test(await joinedAll(ui)))
    expect(await joinedAll(ui)).not.toContain('secret-')
    await ui.unmount()
  })

  test(`redact on: Open on a session that has ended says "That session has ended" and no name (${surface})`, async ($, on) => {
    const eng = engine(on, { alive: [100, 200], config: { 'marketplace-dashboard.redact': 'true' } })
    withSessions(eng)
    await $.session.start(START)
    const ui = await $.ui.mount({ ...PANE, surface })
    await settleLong(() => ui.find({ type: 'Button', key: 'msg:822bc062-378a-4fc1' }))
    await ui.press({ key: 'msg:822bc062-378a-4fc1' })
    await settleLong(() => ui.find({ type: 'Button', key: 'open-tab:822bc062-378a-4fc1' }))
    eng.files.delete(`${HOME}/.claude/sessions/200.json`)
    await ui.press({ key: 'open-tab:822bc062-378a-4fc1' })
    await settleLong(async () => eng.toasts.some(t => t === 'That session has ended'))
    for (const name of REAL_NAMES) expect(eng.toasts.join('\n')).not.toContain(name)
    await ui.unmount()
  })

  test(`redact on: a setting turned on after the table was drawn masks the next Open answer without a Refresh (${surface})`, async ($, on) => {
    const eng = engine(on, { alive: [100, 200] })
    withSessions(eng)
    await $.session.start(START)
    const ui = await $.ui.mount({ ...PANE, surface })
    await settleLong(() => ui.find({ type: 'Button', key: 'msg:822bc062-378a-4fc1' }))
    await ui.press({ key: 'msg:822bc062-378a-4fc1' })
    await settleLong(() => ui.find({ type: 'Button', key: 'open-tab:822bc062-378a-4fc1' }))
    // The table still shows the real names (no Refresh), but the press reads the setting now.
    eng.config.set('marketplace-dashboard.redact', 'true')
    await ui.press({ key: 'open-tab:822bc062-378a-4fc1' })
    await settleLong(async () => eng.toasts.some(t => t.startsWith('Went to the tab of')))
    expect(eng.toasts.at(-1)).toMatch(/^Went to the tab of Session \d$/)
    for (const name of REAL_NAMES) expect(eng.toasts.join('\n')).not.toContain(name)
    await ui.unmount()
  })

  test(`redact fails closed: with /config unreadable the message command still says no real name (${surface})`, async ($, on) => {
    const eng = engine(on, { alive: [100, 200], sendFails: true, config: { 'marketplace-dashboard.redact': 'true' } })
    withSessions(eng)
    await $.session.start(START)
    const ui = await $.ui.mount({ ...PANE, surface })
    await settleLong(() => ui.find({ type: 'Button', key: 'msg:822bc062-378a-4fc1' }))
    eng.lock.listFails = true
    const failed = await $.command.run({ ...RUN, command: 'message-session', args: 'sid:822bc062 hi' })
    eng.lock.listFails = false
    expect(failed.text).toMatch(/^Not sent to Session \d \(sid:822bc062\): /)
    for (const name of REAL_NAMES) expect(failed.text).not.toContain(name)
    await ui.unmount()
  })

  test(`redact on: the Message button's toast and a reply line carry no real name (${surface})`, async ($, on) => {
    const eng = engine(on, { alive: [100, 200], config: { 'marketplace-dashboard.redact': 'true' } })
    withSessions(eng)
    await $.session.start(START)
    const ui = await $.ui.mount({ ...PANE, surface })
    await settleLong(() => ui.find({ type: 'Button', key: 'msg:822bc062-378a-4fc1' }))
    await ui.press({ key: 'msg:822bc062-378a-4fc1' })
    await settleLong(() => ui.find({ type: 'Button', key: 'say:822bc062-378a-4fc1' }))
    await ui.press({ key: 'say:822bc062-378a-4fc1' })
    expect(eng.toasts.at(-1)).toMatch(/^Type your message to Session \d and press Enter$/)
    for (const name of REAL_NAMES) expect(eng.toasts.join('\n')).not.toContain(name)
    await $.command.run({ ...RUN, command: 'message-session', args: 'sid:822bc062 are you blocked?' })
    await $.session.receive({ origin: { kind: 'peer' }, text: 'Reply from: checkout-health (sid:822bc062)\nStatus: blocked\nDoing: waiting for dashboard-work in /h/Projects/repo\nNeeds: a decision from checkout-health\nReload needed: no' })
    await settleLong(() => ui.find({ type: 'Text', text: /blocked: details hidden/ }))
    const drawn = await joinedAll(ui)
    expect(drawn).toMatch(/blocked: details hidden, needs details hidden/)
    for (const name of REAL_NAMES) expect(drawn).not.toContain(name)
    await ui.unmount()
  })

  test(`a rename the person chose is never replaced by the tidy (${surface})`, async ($, on) => {
    const eng = engine(on, { alive: [100, 200] })
    withSessions(eng)
    const pending = `${HOME}/.claude/session-titles/pending/822bc062-378a-4fc1.json`
    eng.files.set(pending, '{"name":"chosen"}\n')
    await $.session.start(START)
    const ui = await $.ui.mount({ ...PANE, surface })
    await settleLong(() => ui.find({ type: 'Button', key: 'msg:822bc062-378a-4fc1' }))
    expect(eng.files.get(pending)).toBe('{"name":"chosen"}\n')
    await ui.unmount()
  })

  test(`a tmux session attached in a tab is focused there, not opened again (${surface})`, async ($, on) => {
    const eng = engine(on, { alive: [100, 500], ttys: { 500: 'ttys023' }, tmuxPanes: '/dev/ttys023 sat-d2\n', tmuxClients: '/dev/ttys004 2 sat-d2\n' })
    withSessions(eng)
    eng.files.set(`${HOME}/.claude/sessions/500.json`, sessionFile(500, 'c4fb1d88-0000-4000', 'sat-d2', 'idle'))
    await $.session.start(START)
    const ui = await $.ui.mount({ ...PANE, surface })
    await settleLong(() => ui.find({ type: 'Button', key: 'msg:c4fb1d88-0000-4000' }))
    await ui.press({ key: 'msg:c4fb1d88-0000-4000' })
    await settleLong(() => ui.find({ type: 'Button', key: 'open-tab:c4fb1d88-0000-4000' }))
    await ui.press({ key: 'open-tab:c4fb1d88-0000-4000' })
    await settleLong(async () => osa(eng).length > 0)
    const call = osa(eng).at(-1) ?? []
    expect(call.join(' ')).toContain('focus h')
    expect(call.join(' ')).not.toContain('open-in-tab.sh')
    // The Dashboard name first (the tab's title once tmux titles are on), then tmux's own session name.
    expect(call.slice(-6)).toEqual(['--', 'sat-d2', 'sat-d2', '', 'focus', ''])
    await ui.unmount()
  })

  // Code review of 0.31.0: the press selects the session's window and then its own pane, and a failed select is
  // named in the result while the tab is still focused.
  const openSelecting = async ($: Parameters<Parameters<typeof test>[1]>[0], on: On, selectFails: boolean) => {
    const eng = engine(on, { alive: [100, 500], ttys: { 500: 'ttys023' }, tmuxPanes: '/dev/ttys023 sat-d2\n', tmuxClients: '/dev/ttys004 2 sat-d2\n', tmuxWindows: '/dev/ttys022 @6 %9\n/dev/ttys023 @7 %12\n', selectFails })
    withSessions(eng)
    eng.files.set(`${HOME}/.claude/sessions/500.json`, sessionFile(500, 'c4fb1d88-0000-4000', 'sat-d2', 'idle'))
    await $.session.start(START)
    const ui = await $.ui.mount({ ...PANE, surface })
    await settleLong(() => ui.find({ type: 'Button', key: 'msg:c4fb1d88-0000-4000' }))
    await ui.press({ key: 'msg:c4fb1d88-0000-4000' })
    await settleLong(() => ui.find({ type: 'Button', key: 'open-tab:c4fb1d88-0000-4000' }))
    await ui.press({ key: 'open-tab:c4fb1d88-0000-4000' })
    await settleLong(async () => osa(eng).length > 0)
    const selects = eng.ran.filter(a => a[0] === 'tmux' && (a[1] === 'select-window' || a[1] === 'select-pane'))
    expect(selects).toEqual([['tmux', 'select-window', '-t', '=sat-d2:@7'], ['tmux', 'select-pane', '-t', '%12']])
    // The tab is focused whether or not the selects worked.
    expect(osa(eng).at(-1)?.join(' ')).toContain('focus h')
    await settleLong(async () => eng.toasts.some(t => t.startsWith('Went to the tab showing tmux session sat-d2')))
    expect(eng.toasts.at(-1)).toBe(selectFails ? 'Went to the tab showing tmux session sat-d2, but could not select its tmux window' : 'Went to the tab showing tmux session sat-d2')
    await ui.unmount()
  }
  test(`Open selects the tmux window then the pane (${surface})`, async ($, on) => openSelecting($, on, false))
  test(`Open still focuses the tab and says so when a select fails (${surface})`, async ($, on) => openSelecting($, on, true))

  test(`a background session opens in a new tab running claude attach, and a tmux one shows as tmux (${surface})`, async ($, on) => {
    const eng = engine(on, { alive: [100, 200, 500], ttys: { 200: '??', 500: 'ttys023' }, tmuxPanes: '/dev/ttys023 sat-d2\n' })
    withSessions(eng)
    eng.files.set(`${HOME}/.claude/sessions/200.json`, JSON.stringify({ pid: 200, sessionId: '822bc062-378a-4fc1', cwd: '/h/Projects/repo', kind: 'bg', name: 'checkout-health', status: 'busy', updatedAt: 200, jobId: 'ab12cd34' }))
    eng.files.set(`${HOME}/.claude/sessions/500.json`, sessionFile(500, 'c4fb1d88-0000-4000', 'sat-d2', 'idle'))
    await $.session.start(START)
    const ui = await $.ui.mount({ ...PANE, surface })
    await settleLong(() => ui.find({ type: 'Button', key: 'msg:c4fb1d88-0000-4000' }))
    const text = await joined(ui)
    expect(text).toMatch(/822bc062 +busy +bg/)
    expect(text).toMatch(/c4fb1d88 +idle +tmux/)
    await ui.press({ key: 'msg:822bc062-378a-4fc1' })
    await settleLong(() => ui.find({ type: 'Button', key: 'open-tab:822bc062-378a-4fc1' }))
    expect((await ui.find({ type: 'Button', key: 'open-tab:822bc062-378a-4fc1' }))?.text).toBe('Open in a new tab')
    await ui.press({ key: 'open-tab:822bc062-378a-4fc1' })
    const call = osa(eng).at(-1) ?? []
    expect(call.at(-2)).toBe('/h/Projects/repo')
    expect(call.at(-1)).toMatch(/^\/bin\/bash \S+\/scripts\/open-in-tab\.sh attach ab12cd34$/)
    expect(call.join(' ')).toContain('new tab in front window with configuration cfg')
    // The tmux session is not attached anywhere: a new tab that attaches to it.
    await ui.press({ key: 'msg:c4fb1d88-0000-4000' })
    await settleLong(() => ui.find({ type: 'Button', key: 'open-tab:c4fb1d88-0000-4000' }))
    expect((await ui.find({ type: 'Button', key: 'open-tab:c4fb1d88-0000-4000' }))?.text).toBe('Open its tmux tab')
    await ui.press({ key: 'open-tab:c4fb1d88-0000-4000' })
    expect(osa(eng).at(-1)?.at(-1)).toMatch(/open-in-tab\.sh tmux sat-d2$/)
    await ui.unmount()
  })
}

// Screens as a tmux or Terminal read gives them, for Reload all (T-12-20) and the one-session Reload plugins press
// (0.29.2). Declared here, above every test that builds a table from them at load time.
const R_RULE = '─'.repeat(60)
const R_EMPTY = ['● Done. All 14 tests pass.', '', R_RULE, '❯ ', R_RULE, '  ? for shortcuts'].join('\n')
const R_TYPED = ['● Done. All 14 tests pass.', '', R_RULE, '❯ please also update the readme', R_RULE, '  ? for shortcuts'].join('\n')
// Prompt suggestions (0.29.1): a tmux read is "<cursor x> <cursor y>" and then the rows with their colour codes. The
// shapes are those of a real `capture-pane -e` on Claude Code 2.1.325 (probed read-only), the text masked to x.
const R_ESC = '\u001b'
const rsgr = (codes: string) => `${R_ESC}[${codes}m`
const R_GREY = `${rsgr('38;5;244')}${R_RULE}`
const rRead = (head: string, row: string) => `${head}\n${['● Done. All 14 tests pass.', '', R_GREY, row, `${rsgr('0')}${R_GREY}`, '  ? for shortcuts'].join('\n')}`
const R_SUG = rRead('2 3', `${rsgr('39')}❯ ${rsgr('2')}xxxx xx xxxxxxx${rsgr('0')}`)
const R_TYPED_AFTER = rRead('17 3', `${rsgr('39')}❯ ${rsgr('38;5;153')}/reload-plugins${rsgr('39')}`)
const R_TYPED_DIM_REST = rRead('17 3', `${rsgr('39')}❯ ${rsgr('38;5;153')}/reload-plugins${rsgr('39')}${rsgr('2')} xxxx xx${rsgr('0')}`)
const R_TYPED_AT_START = rRead('2 3', `${rsgr('39')}❯ xxxx xx xxxxxxx`)
const R_ASK = ['Which entries?', '', '❯ 1. Add all', '  2. Add none', '', 'Enter to select · Esc to cancel'].join('\n')
// The real boxes (0.29.2), as captured read-only from a throwaway Claude Code 2.1.332 and masked to x (see
// tests/reload-all-boxes.test.ts), and a numbered list in a reply above an empty box (a list is not a dialog).
const R_REAL_ASK = ['● Done.', '', R_RULE, ' ☐ x or x', '', 'xxxxx do you xxxx: x or x?', '', '❯ 1. x', '     xxxxxx xxxxxx x.', '  2. x', '     xxxxxx xxxxxx x.', '  3. Type something.', R_RULE, '  4. Chat about this', '', 'Enter to select · ↑/↓ to navigate · Esc to cancel'].join('\n')
const R_REAL_PERMISSION = ['● Done.', '', R_RULE, ' Bash command', ' xxxxx /xxxxxxx/xxx', '╌'.repeat(40), ' Do you want to proceed?', ' ❯ 1. Yes', '   2. Yes, and xxxxxx allow xxxxxx to', '   3. No', '', ' Esc to cancel · Tab to amend'].join('\n')
const R_LIST_EMPTY = ['⏺ 1. xxx', '  2. xxxx', '  3. xxxxx', '', '✻ Baked for 2s', '', R_RULE, '❯ ', R_RULE, '  ? for shortcuts'].join('\n')
const A = '822bc062-378a-4fc1'
const B = 'c4fb1d88-0000-4000'
// The names withSessions gives its sessions: with redact on, none of them may appear in a toast, a result line or a reply.
// sat-d2 is a tmux session name and /h/Projects/repo a full working folder: both are names too.
const REAL_NAMES = ['checkout-health', 'dashboard-work', 'Projects/repo', '/h/Projects/repo', 'sat-d2']
// Ghostty screens as write_screen_file:copy,vt writes them (0.46.0): an idle box with only Claude Code's dim placeholder
// (rows end \r\n), the box holding exactly the typed command, and a box with the person's own draft.
const G_SUG = ['● Done.', '', R_RULE, '❯ \u001b[0m\u001b[2mTry "how do I log an error?"\u001b[0m', R_RULE, '  ? for shortcuts'].join('\r\n')
const G_HOLDS = ['● Done.', '', R_RULE, '❯ \u001b[0m/reload-plugins\u001b[0m', R_RULE, '  ? for shortcuts'].join('\r\n')
const G_DRAFT = ['● Done.', '', R_RULE, '❯ \u001b[0mplease also update the readme', R_RULE, '  ? for shortcuts'].join('\r\n')

// Session control (0.12.0): the sessions on the Dashboard tab itself, and the Reload plugins button that
// types /reload-plugins and Enter into an idle session's terminal.
for (const surface of SURFACES) {
  const START = { cwd: '/', surface, isInteractive: true } as const
  const osa = (eng: ReturnType<typeof engine>) => eng.ran.filter(a => a[0] === '/usr/bin/osascript')
  // 822bc062 started at 100 and search was installed at 500 after it: it needs a reload.
  const withStale = (eng: ReturnType<typeof engine>, status = 'idle', extra: Record<string, unknown> = {}) => {
    withSessions(eng)
    eng.files.set(`${HOME}/.claude/sessions/200.json`, JSON.stringify({ pid: 200, sessionId: '822bc062-378a-4fc1', cwd: '/h/Projects/repo', kind: 'interactive', name: 'checkout-health', status, startedAt: 100, updatedAt: 200, ...extra }))
    eng.files.set(`${HOME}/.claude/plugins/installed_plugins.json`, JSON.stringify({ version: 2, plugins: { 'search@home-market': [{ installPath: '/cache/search/0.11.6', version: '0.11.6' }] } }))
    eng.files.set('/cache/search/0.11.6/VERSION', '0.11.6')
    eng.mtimes.set('/cache/search/0.11.6', 500)
  }
  // Reload plugins asks first: nothing is typed until Type it.
  const pressReload = async (ui: { press: (q: { key: string }) => Promise<unknown>; find: (q: { type: 'Button'; key: string }) => Promise<unknown> }, sid = '822bc062-378a-4fc1') => {
    await ui.press({ key: `reload:${sid}` })
    await settleLong(() => ui.find({ type: 'Button', key: `reload-yes:${sid}` }))
    await ui.press({ key: `reload-yes:${sid}` })
  }
  const pick = async ($: Parameters<TestBody>[0], eng: ReturnType<typeof engine>, sid = '822bc062-378a-4fc1') => {
    await $.session.start(START)
    const ui = await $.ui.mount({ ...PANE, surface })
    // No tab press: the Dashboard tab's Session control panel lists the sessions.
    await settleLong(() => ui.find({ type: 'Button', key: `msg:${sid}` }))
    await ui.press({ key: `msg:${sid}` })
    return ui
  }

  test(`the Dashboard tab has a Session control panel, pinned first by default (${surface})`, async ($, on) => {
    const eng = engine(on, { alive: [100, 200] })
    withSessions(eng)
    eng.config.set('marketplace-dashboard.sticky', 'sessions')
    await $.session.start(START)
    const ui = await $.ui.mount({ ...PANE, surface })
    // Drawn first, the panel fills after several reads: wait for its rows.
    await settleLong(async () => /822bc062 +busy/.test(await joined(ui)))
    const text = await joined(ui)
    expect((await ui.find({ type: 'Button', key: 'nav:feed' }))?.text).toBe('(\u2022) Feed')
    expect(text.indexOf('Session control (2)')).toBeLessThan(text.indexOf('Next steps'))
    expect(text).toMatch(/822bc062 +busy +tab/)
    await ui.unmount()
  })

  // T-12-31 (decision 2A): redact mode, off by default, hides the names in what the Dashboard draws.
  test(`redact off draws the session names, redact on draws Session N and no name or folder (${surface})`, async ($, on) => {
    const eng = engine(on, { alive: [100, 200] })
    withSessions(eng)
    await $.session.start(START)
    const ui = await $.ui.mount({ ...PANE, surface })
    await settleLong(async () => /822bc062 +busy/.test(await joinedAll(ui)))
    const open = await joinedAll(ui)
    expect(open).toContain('checkout-health')
    expect(open).toContain('dashboard-work')
    eng.config.set('marketplace-dashboard.redact', 'true')
    await ui.press({ key: 'Refresh:' })
    await settleLong(async () => /Session 2/.test(await joinedAll(ui)))
    const text = await joinedAll(ui)
    expect(text).toContain('This session')
    expect(text).not.toContain('checkout-health')
    expect(text).not.toContain('dashboard-work')
    expect(text).not.toContain('Projects/repo')
    expect(text).toMatch(/822bc062 +busy/)
    await ui.unmount()
  })

  test(`Reload plugins finds a Ghostty tab by its terminal, reads its box, types the text, checks it, then Enter, and the mark goes (${surface})`, async ($, on) => {
    // the owner, 7 Dec 2026: "I really want to be able to reload plugins in ghostty ... I need that feature to work".
    const eng = engine(on, { alive: [100, 200], gTitles: { 'G-ttys200': '✳ checkout-health', 'G-ttys100': '✳ dash' }, gScreens: { 'G-ttys200': [G_SUG, G_HOLDS] } })
    withStale(eng)
    const ui = await pick($, eng)
    await settleLong(() => ui.find({ type: 'Button', key: 'reload:822bc062-378a-4fc1' }))
    expect((await ui.find({ type: 'Button', key: 'reload:822bc062-378a-4fc1' }))?.text).toBe('Reload plugins')
    // Dim like the top block's Reload plugins (0.41.0): a quiet action beside Message.
    expect((await ui.find({ type: 'Button', key: 'reload:822bc062-378a-4fc1' }))?.props?.dimColor).toBe(true)
    await pressReload(ui)
    await settleLong(async () => eng.toasts.some(t => t.startsWith('Typed')))
    // The tab is found by the session's own tty: a marker title written to it, then the title put back.
    const marks = eng.ran.filter(a => a[0] === '/bin/sh')
    expect(marks.map(a => a.at(-2))).toEqual(['/dev/ttys200', '/dev/ttys200'])
    expect(marks[0]?.at(-1)).toMatch(/^cc-dash-[0-9a-f]{12}$/)
    expect(marks[1]?.at(-1)).toBe('✳ checkout-health')
    // Read by its id before typing and again after the text, and each screen file is removed.
    const reads = osa(eng).filter(a => a.some(x => x.includes('write_screen_file')))
    expect(reads.map(a => a.at(-1))).toEqual(['G-ttys200', 'G-ttys200'])
    expect(eng.ran.filter(a => a[0] === '/bin/rm').length).toBe(2)
    // Then the text, and Enter only after the box was read to hold exactly it. Nothing else is ever typed.
    const typed = osa(eng).filter(a => a.some(x => x.includes('input text')))
    expect(typed.map(a => a.slice(-2))).toEqual([['G-ttys200', 'text'], ['G-ttys200', 'enter']])
    expect(eng.ran.findIndex(a => a.at(-1) === 'enter')).toBeGreaterThan(eng.ran.lastIndexOf(reads[1] ?? []))
    expect(eng.toasts.at(-1)).toBe('Typed /reload-plugins into checkout-health')
    // Kept for every Dashboard, and counted as that session's last reload.
    expect(Object.keys(JSON.parse(eng.files.get(`${DASH}/reloads-sent.json`) ?? '{}'))).toEqual(['822bc062-378a-4fc1'])
    await settleLong(async () => !(await ui.find({ type: 'Button', key: 'reload:822bc062-378a-4fc1' })))
    expect(await joined(ui)).not.toContain('plugins updated since it loaded')
    // Refresh clears the line under the row.
    expect(await joined(ui)).toMatch(/Typed \/reload-plugins into checkout-health \(\d\d:\d\d\)/)
    await ui.press({ key: 'Refresh:' })
    await settleLong(async () => !/Typed \/reload-plugins into checkout-health \(/.test(await joined(ui)))
    await ui.unmount()
  })

  test(`redact on: Reload plugins says the drawn name in its toast, its line and its question, and still types into the real session (${surface})`, async ($, on) => {
    const eng = engine(on, { alive: [100, 200], gTitles: { 'G-ttys200': '✳ checkout-health', 'G-ttys100': '✳ dash' }, gScreens: { 'G-ttys200': [G_SUG, G_HOLDS] }, config: { 'marketplace-dashboard.redact': 'true' } })
    withStale(eng)
    const ui = await pick($, eng)
    await settleLong(() => ui.find({ type: 'Button', key: 'reload:822bc062-378a-4fc1' }))
    await ui.press({ key: 'reload:822bc062-378a-4fc1' })
    await settleLong(() => ui.find({ type: 'Button', key: 'reload-yes:822bc062-378a-4fc1' }))
    for (const name of REAL_NAMES) expect(await joinedAll(ui)).not.toContain(name)
    await ui.press({ key: 'reload-yes:822bc062-378a-4fc1' })
    await settleLong(async () => eng.toasts.some(t => t.startsWith('Typed')))
    expect(eng.toasts.at(-1)).toMatch(/^Typed \/reload-plugins into Session \d$/)
    for (const name of REAL_NAMES) expect(eng.toasts.join('\n')).not.toContain(name)
    await settleLong(async () => /Typed \/reload-plugins into Session \d \(\d\d:\d\d\)/.test(await joinedAll(ui)))
    // What is said is masked; what is done is not: the real session's tab got the keys.
    expect(eng.ran.filter(a => a[0] === '/usr/bin/osascript').some(a => a.some(x => x.includes('input text')))).toBe(true)
    await ui.unmount()
  })

  test(`Reload plugins refuses a busy session and types nothing (${surface})`, async ($, on) => {
    const eng = engine(on, { alive: [100, 200] })
    withStale(eng, 'busy')
    const ui = await pick($, eng)
    await settleLong(() => ui.find({ type: 'Button', key: 'reload:822bc062-378a-4fc1' }))
    await pressReload(ui)
    await settleLong(async () => eng.toasts.some(t => t.startsWith('Not typed')))
    expect(eng.toasts.at(-1)).toBe('Not typed into checkout-health: it is busy. Press again when it is idle')
    expect(osa(eng)).toEqual([])
    expect(eng.files.has(`${DASH}/reloads-sent.json`)).toBe(false)
    await ui.unmount()
  })

  test(`an unnamed Ghostty session is found by its terminal, never by a title or its folder (${surface})`, async ($, on) => {
    const eng = engine(on, { alive: [100, 200], gScreens: { 'G-ttys200': [R_EMPTY, G_HOLDS] } })
    withStale(eng, 'idle', { name: '' })
    const ui = await pick($, eng)
    await settleLong(() => ui.find({ type: 'Button', key: 'reload:822bc062-378a-4fc1' }))
    await pressReload(ui)
    await settleLong(async () => eng.toasts.some(t => t.startsWith('Typed')))
    expect(osa(eng).filter(a => a.some(x => x.includes('input text'))).map(a => a.at(-2))).toEqual(['G-ttys200', 'G-ttys200'])
    // The title-found focus script never ran.
    expect(osa(eng).some(a => a.includes('focus'))).toBe(false)
    await ui.unmount()
  })

  test(`a Ghostty draft in the box: read, not typed into, and the mark stays (${surface})`, async ($, on) => {
    const eng = engine(on, { alive: [100, 200], gScreens: { 'G-ttys200': [G_DRAFT] } })
    withStale(eng)
    const ui = await pick($, eng)
    await settleLong(() => ui.find({ type: 'Button', key: 'reload:822bc062-378a-4fc1' }))
    await pressReload(ui)
    await settleLong(async () => eng.toasts.some(t => t.startsWith('Not typed')))
    expect(eng.toasts.at(-1)).toBe('Not typed into checkout-health: its prompt box has text in it (typing or a suggestion), which sending would run with the reload')
    expect(osa(eng).some(a => a.some(x => x.includes('input text')))).toBe(false)
    expect(eng.files.has(`${DASH}/reloads-sent.json`)).toBe(false)
    await ui.unmount()
  })

  test(`a Ghostty tab is skipped when the clipboard holds something other than text, or its terminal is not found (${surface})`, async ($, on) => {
    const clip = engine(on, { alive: [100, 200], gClipboard: true })
    withStale(clip)
    const ui = await pick($, clip)
    await settleLong(() => ui.find({ type: 'Button', key: 'reload:822bc062-378a-4fc1' }))
    await pressReload(ui)
    await settleLong(async () => clip.toasts.some(t => t.startsWith('Not typed')))
    expect(clip.toasts.at(-1)).toBe('Not typed into checkout-health: your clipboard holds something other than text, which reading its screen would replace')
    expect(osa(clip).some(a => a.some(x => x.includes('input text')))).toBe(false)
    await ui.unmount()
  })

  test(`a Ghostty session whose terminal the marker does not find is not typed into (${surface})`, async ($, on) => {
    const eng = engine(on, { alive: [100, 200], gNoFind: true, gScreens: { 'G-ttys200': [R_EMPTY] } })
    withStale(eng)
    const ui = await pick($, eng)
    await settleLong(() => ui.find({ type: 'Button', key: 'reload:822bc062-378a-4fc1' }))
    await pressReload(ui)
    await settleLong(async () => eng.toasts.some(t => t.startsWith('Not typed')))
    expect(eng.toasts.at(-1)).toBe('Not typed into checkout-health: its Ghostty tab could not be matched to its terminal')
    expect(osa(eng).some(a => a.some(x => x.includes('write_screen_file') || x.includes('input text')))).toBe(false)
    // Review of PR 708 (nit 5): the find is tried a few times, and with the marker never seen no title is written back
    // (clearing would wipe a real title it never touched): the only title write is the marker itself.
    expect(eng.ghostty.finds).toBeGreaterThanOrEqual(3)
    expect(eng.ran.filter(a => a[0] === '/bin/sh').length).toBe(1)
    await ui.unmount()
  })

  // Review of PR 708 (code review, 8 Dec 2026). Important 1 and 2: one screen read, and one marker find, at a time, held
  // by a lock in this Dashboard and a lock folder in the dashboard home shared by every Dashboard on the Mac.
  const between = (ran: string[][], at: number) => {
    const before = ran.slice(0, at)
    const took = before.findLastIndex(a => a[0] === '/bin/mkdir' && String(a.at(-1)).endsWith('/screen-read.lock'))
    const freed = before.findLastIndex(a => a[0] === '/bin/rmdir' && String(a.at(-1)).endsWith('/screen-read.lock'))
    return took >= 0 && took > freed
  }
  test(`every Ghostty marker write and screen read runs while the shared screen lock is held (${surface})`, async ($, on) => {
    const eng = engine(on, { alive: [100, 200], gScreens: { 'G-ttys200': [R_EMPTY, G_HOLDS] } })
    withStale(eng)
    const ui = await pick($, eng)
    await settleLong(() => ui.find({ type: 'Button', key: 'reload:822bc062-378a-4fc1' }))
    await pressReload(ui)
    await settleLong(async () => eng.toasts.some(t => t.startsWith('Typed')))
    const held = eng.ran.map((a, i) => (a[0] === '/bin/sh' || a.some(x => x.includes('write_screen_file')) ? i : -1)).filter(i => i >= 0)
    expect(held.length).toBe(4)
    for (const i of held) expect(between(eng.ran, i)).toBe(true)
    expect(eng.ran.filter(a => a[0] === '/bin/mkdir' && String(a.at(-1)) === `${DASH}/screen-read.lock`).length).toBe(3)
    expect(eng.ran.filter(a => a[0] === '/bin/rmdir' && String(a.at(-1)) === `${DASH}/screen-read.lock`).length).toBe(3)
    await ui.unmount()
  })

  test(`while another Dashboard holds the screen lock, no title is written and no screen read, and it says so (${surface})`, async ($, on) => {
    const eng = engine(on, { alive: [100, 200], gLockHeld: true, gScreens: { 'G-ttys200': [R_EMPTY] } })
    withStale(eng)
    const ui = await pick($, eng)
    await settleLong(() => ui.find({ type: 'Button', key: 'reload:822bc062-378a-4fc1' }))
    await pressReload(ui)
    await settleLong(async () => eng.toasts.some(t => t.startsWith('Not typed')))
    expect(eng.toasts.at(-1)).toBe('Not typed into checkout-health: another Dashboard was reading a screen, so it was not checked. Press again in a moment')
    expect(eng.ran.some(a => a[0] === '/bin/sh' || a.some(x => x.includes('write_screen_file') || x.includes('input text')))).toBe(false)
    // A lock that is not this Dashboard's is never removed.
    expect(eng.ran.some(a => a[0] === '/bin/rmdir' && String(a.at(-1)).endsWith('/screen-read.lock'))).toBe(false)
    await ui.unmount()
  })

  test(`a screen lock left behind long ago is cleared and the reload goes ahead (${surface})`, async ($, on) => {
    const eng = engine(on, { alive: [100, 200], gLockStale: true, gScreens: { 'G-ttys200': [R_EMPTY, G_HOLDS] } })
    withStale(eng)
    const ui = await pick($, eng)
    await settleLong(() => ui.find({ type: 'Button', key: 'reload:822bc062-378a-4fc1' }))
    await pressReload(ui)
    await settleLong(async () => eng.toasts.some(t => t.startsWith('Typed') || t.startsWith('Not typed')))
    expect(eng.toasts.at(-1)).toBe('Typed /reload-plugins into checkout-health')
    await ui.unmount()
  })

  test(`two reload presses at once never read two Ghostty screens at the same time (${surface})`, async ($, on) => {
    let open!: () => void
    const gate = new Promise<void>(r => (open = r))
    const eng = engine(on, { alive: [100, 200, 300], gReadGate: gate, gScreens: { 'G-ttys200': [R_EMPTY, G_HOLDS], 'G-ttys300': [R_EMPTY, G_HOLDS] } })
    withStale(eng)
    eng.files.set(`${HOME}/.claude/sessions/300.json`, JSON.stringify({ pid: 300, sessionId: 'c4fb1d88-0000-4000', cwd: '/h/Projects/other', kind: 'interactive', name: 'sat-d2', status: 'idle', startedAt: 100, updatedAt: 150 }))
    const ui = await pick($, eng)
    await settleLong(() => ui.find({ type: 'Button', key: 'reload:822bc062-378a-4fc1' }))
    await ui.press({ key: 'reload:822bc062-378a-4fc1' })
    await settleLong(() => ui.find({ type: 'Button', key: 'reload-yes:822bc062-378a-4fc1' }))
    const first = ui.press({ key: 'reload-yes:822bc062-378a-4fc1' })
    await ui.press({ key: 'msg:c4fb1d88-0000-4000' })
    await settleLong(() => ui.find({ type: 'Button', key: 'reload:c4fb1d88-0000-4000' }))
    await ui.press({ key: 'reload:c4fb1d88-0000-4000' })
    await settleLong(() => ui.find({ type: 'Button', key: 'reload-yes:c4fb1d88-0000-4000' }))
    const second = ui.press({ key: 'reload-yes:c4fb1d88-0000-4000' })
    await new Promise(r => setTimeout(r, 50))
    open()
    await Promise.all([first, second])
    await settleLong(async () => eng.toasts.filter(t => t.startsWith('Typed')).length === 2)
    expect(eng.ghostty.maxInRead).toBe(1)
    await ui.unmount()
  })

  // Nit 5: the marker can take a moment to show; the find is tried again before giving up.
  test(`a marker that shows late is still found, and the old title goes back (${surface})`, async ($, on) => {
    const eng = engine(on, { alive: [100, 200], gFindAfter: 2, gTitles: { 'G-ttys200': '✳ checkout-health' }, gScreens: { 'G-ttys200': [R_EMPTY, G_HOLDS] } })
    withStale(eng)
    const ui = await pick($, eng)
    await settleLong(() => ui.find({ type: 'Button', key: 'reload:822bc062-378a-4fc1' }))
    await pressReload(ui)
    await settleLong(async () => eng.toasts.some(t => t.startsWith('Typed') || t.startsWith('Not typed')))
    expect(eng.toasts.at(-1)).toBe('Typed /reload-plugins into checkout-health')
    expect(eng.ghostty.finds).toBe(3)
    expect(eng.ran.filter(a => a[0] === '/bin/sh')[1]?.at(-1)).toBe('✳ checkout-health')
    await ui.unmount()
  })

  // Important 2: a title that is itself a marker (left by another Dashboard's find) is never written back.
  test(`an old title that is a leftover marker is cleared, not written back (${surface})`, async ($, on) => {
    const eng = engine(on, { alive: [100, 200], gTitles: { 'G-ttys200': 'cc-dash-0123456789ab' }, gScreens: { 'G-ttys200': [R_EMPTY, G_HOLDS] } })
    withStale(eng)
    const ui = await pick($, eng)
    await settleLong(() => ui.find({ type: 'Button', key: 'reload:822bc062-378a-4fc1' }))
    await pressReload(ui)
    await settleLong(async () => eng.toasts.some(t => t.startsWith('Typed') || t.startsWith('Not typed')))
    const writes = eng.ran.filter(a => a[0] === '/bin/sh').map(a => a.at(-1))
    expect(writes.filter(t => /^cc-dash-/.test(String(t))).every(t => t !== 'cc-dash-0123456789ab')).toBe(true)
    expect(writes[1]).toBe('')
    await ui.unmount()
  })

  // Nit 6: a read that fails is reported; a path outside the strict shape is reported, and deleted only when it really is
  // a screen.txt one folder under the real $TMPDIR.
  test(`a Ghostty read that fails says so (${surface})`, async ($, on) => {
    const eng = engine(on, { alive: [100, 200], gReadExit: 1 })
    withStale(eng)
    const ui = await pick($, eng)
    await settleLong(() => ui.find({ type: 'Button', key: 'reload:822bc062-378a-4fc1' }))
    await pressReload(ui)
    await settleLong(async () => eng.toasts.some(t => t.startsWith('Not typed')))
    expect(eng.toasts.at(-1)).toBe('Not typed into checkout-health: its screen could not be read')
    await ui.unmount()
  })

  test(`a screen file outside the expected shape is reported, and removed only when it is under the real temp folder (${surface})`, async ($, on) => {
    const odd = '/tmp/odd.link/screen.txt'
    const real = '/private/var/folders/zz/x/T/OddRead12/screen.txt'
    const eng = engine(on, { alive: [100, 200], env: { TMPDIR: '/var/folders/zz/x/T/' }, gReadPath: odd, gReal: { [odd]: real, '/var/folders/zz/x/T/': '/private/var/folders/zz/x/T' } })
    withStale(eng)
    const ui = await pick($, eng)
    await settleLong(() => ui.find({ type: 'Button', key: 'reload:822bc062-378a-4fc1' }))
    await pressReload(ui)
    await settleLong(async () => eng.toasts.some(t => t.startsWith('Not typed')))
    expect(eng.toasts.at(-1)).toBe('Not typed into checkout-health: its screen file was not where the Dashboard expects it, so it was not read')
    expect(eng.ran.some(a => a[0] === '/bin/cat')).toBe(false)
    expect(eng.ran.filter(a => a[0] === '/bin/rm').map(a => a.at(-1))).toEqual([real])
    expect(eng.ran.filter(a => a[0] === '/bin/rmdir' && !String(a.at(-1)).endsWith('.lock')).map(a => a.at(-1))).toEqual(['/private/var/folders/zz/x/T/OddRead12'])
    await ui.unmount()
  })

  test(`a screen file outside the temp folder is reported and never deleted (${surface})`, async ($, on) => {
    const away = engine(on, { alive: [100, 200], env: { TMPDIR: '/var/folders/zz/x/T/' }, gReadPath: '/Users/x/screen.txt' })
    withStale(away)
    const ui = await pick($, away)
    await settleLong(() => ui.find({ type: 'Button', key: 'reload:822bc062-378a-4fc1' }))
    await pressReload(ui)
    await settleLong(async () => away.toasts.some(t => t.startsWith('Not typed')))
    expect(away.toasts.at(-1)).toBe('Not typed into checkout-health: its screen file was not where the Dashboard expects it, so it was not read')
    expect(away.ran.some(a => a[0] === '/bin/rm')).toBe(false)
    await ui.unmount()
  })

  test(`with typing into other sessions off (the default), Reload plugins copies the command and goes to the tab, typing nothing (${surface})`, async ($, on) => {
    const eng = engine(on, { alive: [100, 200], typingOff: true, gScreens: { 'G-ttys200': [R_EMPTY] } })
    withStale(eng)
    const ui = await pick($, eng)
    await settleLong(() => ui.find({ type: 'Button', key: 'reload:822bc062-378a-4fc1' }))
    await ui.press({ key: 'reload:822bc062-378a-4fc1' })
    await settleLong(async () => eng.toasts.some(t => t.startsWith('Copied')))
    expect(eng.copied.map(c => c.text)).toEqual(['/reload-plugins'])
    expect(eng.toasts.at(-1)).toBe('Copied /reload-plugins: paste it into checkout-health and press Enter. To have it typed for you, turn on Type into other sessions in the Config panel')
    // Nothing read, nothing typed, no marker written: only the focus.
    expect(eng.ran.some(a => a[0] === '/bin/sh' || a.some(x => x.includes('input text') || x.includes('write_screen_file')))).toBe(false)
    expect(osa(eng).some(a => a.includes('focus'))).toBe(true)
    expect(eng.files.has(`${DASH}/reloads-sent.json`)).toBe(false)
    await ui.unmount()
  })

  // Review of PR 708 (important 4): "paste it into X" only when its tab was brought forward.
  test(`with typing off and its tab not found, the copy says the tab was not found and why (${surface})`, async ($, on) => {
    const eng = engine(on, { alive: [100, 200], typingOff: true, osa: 'none' })
    withStale(eng)
    const ui = await pick($, eng)
    await settleLong(() => ui.find({ type: 'Button', key: 'reload:822bc062-378a-4fc1' }))
    await ui.press({ key: 'reload:822bc062-378a-4fc1' })
    await settleLong(async () => eng.toasts.some(t => t.startsWith('Copied')))
    expect(eng.copied.map(c => c.text)).toEqual(['/reload-plugins'])
    const last = eng.toasts.at(-1) ?? ''
    expect(last.startsWith('Copied /reload-plugins, but its tab was not found: ')).toBe(true)
    expect(last).not.toContain('paste it into')
    await ui.unmount()
  })

  // Second fix pass (N6): the typing-off copy toast says the drawn name too, in both its wordings.
  test(`redact on: with typing off, the copy toast says the drawn name, and the tab-not-found wording says no name either (${surface})`, async ($, on) => {
    const eng = engine(on, { alive: [100, 200], typingOff: true, gScreens: { 'G-ttys200': [R_EMPTY] }, config: { 'marketplace-dashboard.redact': 'true' } })
    withStale(eng)
    const ui = await pick($, eng)
    await settleLong(() => ui.find({ type: 'Button', key: 'reload:822bc062-378a-4fc1' }))
    await ui.press({ key: 'reload:822bc062-378a-4fc1' })
    await settleLong(async () => eng.toasts.some(t => t.startsWith('Copied')))
    expect(eng.toasts.at(-1)).toMatch(/^Copied \/reload-plugins: paste it into Session \d and press Enter\./)
    for (const name of REAL_NAMES) expect(eng.toasts.join('\n')).not.toContain(name)
    await ui.unmount()
  })

  test(`redact on: with typing off and its tab not found, the toast says no name either (${surface})`, async ($, on) => {
    const none = engine(on, { alive: [100, 200], typingOff: true, osa: 'none', config: { 'marketplace-dashboard.redact': 'true' } })
    withStale(none)
    const ui = await pick($, none)
    await settleLong(() => ui.find({ type: 'Button', key: 'reload:822bc062-378a-4fc1' }))
    await ui.press({ key: 'reload:822bc062-378a-4fc1' })
    await settleLong(async () => none.toasts.some(t => t.startsWith('Copied')))
    expect(none.toasts.at(-1) ?? '').toMatch(/^Copied \/reload-plugins, but its tab was not found: /)
    for (const name of REAL_NAMES) expect(none.toasts.join('\n')).not.toContain(name)
    await ui.unmount()
  })

  test(`in tmux the keys go to the session's own pane, the text as literal keys (${surface})`, async ($, on) => {
    // 0.29.2: the box is read first, so this pane shows an empty one.
    const eng = engine(on, { alive: [100, 200], ttys: { 200: 'ttys023' }, tmuxPanes: '/dev/ttys023 sat-d2\n', tmuxPaneIds: '/dev/ttys009 %3\n/dev/ttys023 %12\n', screens: { '%12': [R_EMPTY] } })
    withStale(eng)
    const ui = await pick($, eng)
    await settleLong(() => ui.find({ type: 'Button', key: 'reload:822bc062-378a-4fc1' }))
    await pressReload(ui)
    await settleLong(async () => eng.toasts.some(t => t.startsWith('Typed')))
    const keys = eng.ran.filter(a => a[0] === 'tmux' && a[1] === 'send-keys')
    expect(keys).toEqual([['tmux', 'send-keys', '-t', '%12', '-l', '/reload-plugins'], ['tmux', 'send-keys', '-t', '%12', 'Enter']])
    expect(eng.toasts.at(-1)).toBe('Typed /reload-plugins into tmux session sat-d2')
    expect(osa(eng)).toEqual([])
    await ui.unmount()
  })

  test(`a background session has no Reload plugins button (${surface})`, async ($, on) => {
    const eng = engine(on, { alive: [100, 200] })
    withStale(eng, 'idle', { kind: 'bg', jobId: 'ab12cd34' })
    const ui = await pick($, eng)
    await settleLong(() => ui.find({ type: 'Button', key: 'open-tab:822bc062-378a-4fc1' }))
    expect(await ui.find({ type: 'Button', key: 'reload:822bc062-378a-4fc1' })).toBeUndefined()
    await ui.unmount()
  })
}

// Reload plugins, review round (0.12.0): the confirm, more than one tab, other states, Terminal, a failed tmux send.
for (const surface of SURFACES) {
  const START = { cwd: '/', surface, isInteractive: true } as const
  const osa = (eng: ReturnType<typeof engine>) => eng.ran.filter(a => a[0] === '/usr/bin/osascript')
  const stale = (eng: ReturnType<typeof engine>, status = 'idle') => {
    withSessions(eng)
    eng.files.set(`${HOME}/.claude/sessions/200.json`, JSON.stringify({ pid: 200, sessionId: '822bc062-378a-4fc1', cwd: '/h/Projects/repo', kind: 'interactive', name: 'checkout-health', status, startedAt: 100, updatedAt: 200 }))
    eng.files.set(`${HOME}/.claude/plugins/installed_plugins.json`, JSON.stringify({ version: 2, plugins: { 'search@home-market': [{ installPath: '/cache/search/0.11.6', version: '0.11.6' }] } }))
    eng.files.set('/cache/search/0.11.6/VERSION', '0.11.6')
    eng.mtimes.set('/cache/search/0.11.6', 500)
  }
  const open = async ($: Parameters<TestBody>[0]) => {
    await $.session.start(START)
    const ui = await $.ui.mount({ ...PANE, surface })
    await settleLong(() => ui.find({ type: 'Button', key: 'msg:822bc062-378a-4fc1' }))
    await ui.press({ key: 'msg:822bc062-378a-4fc1' })
    await settleLong(() => ui.find({ type: 'Button', key: 'reload:822bc062-378a-4fc1' }))
    await ui.press({ key: 'reload:822bc062-378a-4fc1' })
    await settleLong(() => ui.find({ type: 'Button', key: 'reload-yes:822bc062-378a-4fc1' }))
    return ui
  }

  test(`Reload plugins asks first, says what is checked in a Ghostty tab, and Cancel types nothing (${surface})`, async ($, on) => {
    const eng = engine(on, { alive: [100, 200] })
    stale(eng)
    const ui = await open($)
    const text = await joined(ui)
    expect(text).toContain('Type /reload-plugins and Enter into checkout-health? Its tab is found by its terminal')
    expect(text).not.toContain('Anything already in its prompt box is sent with it')
    await ui.press({ key: 'reload-no:822bc062-378a-4fc1' })
    await settleLong(async () => !(await ui.find({ type: 'Button', key: 'reload-yes:822bc062-378a-4fc1' })))
    expect(await ui.find({ type: 'Button', key: 'reload-yes:822bc062-378a-4fc1' })).toBeUndefined()
    // Showing the question read nothing and typed nothing.
    expect(osa(eng)).toEqual([])
    expect(eng.ran.some(a => a[0] === '/bin/sh')).toBe(false)
    await ui.unmount()
  })

  test(`a session waiting on a question is refused, so typing cannot answer it (${surface})`, async ($, on) => {
    const eng = engine(on, { alive: [100, 200] })
    stale(eng, 'waiting')
    const ui = await open($)
    await ui.press({ key: 'reload-yes:822bc062-378a-4fc1' })
    await settleLong(async () => eng.toasts.some(t => t.startsWith('Not typed')))
    expect(eng.toasts.at(-1)).toBe('Not typed into checkout-health: it is waiting for an answer, which typing could give. Answer it first')
    expect(osa(eng)).toEqual([])
    await ui.unmount()
  })

  test(`in Terminal the text goes to the tab with the session's device (${surface})`, async ($, on) => {
    // 0.29.2: the tab's contents are read first, and show an empty box.
    const eng = engine(on, { alive: [100, 200], noGhostty: true, termScreen: [R_EMPTY] })
    stale(eng)
    const ui = await open($)
    await ui.press({ key: 'reload-yes:822bc062-378a-4fc1' })
    await settleLong(async () => eng.toasts.some(t => t.startsWith('Typed')))
    const call = osa(eng).at(-1) ?? []
    expect(call.join(' ')).toContain('do script "/reload-plugins" in t')
    expect(call.slice(-3)).toEqual(['--', '/dev/ttys200', 'reload'])
    await ui.unmount()
  })

  test(`a tmux send that fails says so and keeps the mark (${surface})`, async ($, on) => {
    const eng = engine(on, { alive: [100, 200], ttys: { 200: 'ttys023' }, tmuxPanes: '/dev/ttys023 sat-d2\n', tmuxPaneIds: '/dev/ttys023 %12\n', sendKeysFails: true, screens: { '%12': [R_EMPTY] } })
    stale(eng)
    const ui = await open($)
    await ui.press({ key: 'reload-yes:822bc062-378a-4fc1' })
    await settleLong(async () => eng.toasts.some(t => t.startsWith('tmux could not')))
    expect(eng.toasts.at(-1)).toBe('tmux could not type into tmux session sat-d2')
    // The first send failed, so Enter was never sent.
    expect(eng.ran.filter(a => a[1] === 'send-keys').length).toBe(1)
    expect(eng.files.has(`${DASH}/reloads-sent.json`)).toBe(false)
    expect(await joined(ui)).toContain('plugins updated since it loaded')
    await ui.unmount()
  })

  // The one-session press reads the box first, as Reload all does (0.29.2): the same classifier and the same safe send.
  const TMUX_ONE = { alive: [100, 200], ttys: { 200: 'ttys023' }, tmuxPanes: '/dev/ttys023 sat-d2\n', tmuxPaneIds: '/dev/ttys023 %12\n' }
  const trailOne = (eng: ReturnType<typeof engine>) => eng.ran.flatMap(a => (a.includes('capture-pane') && a.at(-1) === '%12' ? ['read'] : a[1] === 'send-keys' && a[3] === '%12' ? [a.at(-1) === 'Enter' ? 'enter' : 'type'] : []))
  const noEraseOne = (eng: ReturnType<typeof engine>) => expect(eng.ran.some(a => a.some(x => /^(C-u|C-c|C-k|BSpace|Escape|Tab|Right|C-e)$/.test(x)))).toBe(false)
  const settleNot = (eng: ReturnType<typeof engine>) => settle(async () => eng.toasts.some(t => t.startsWith('Not typed') || t.startsWith('Typed') || t.includes('left with text')))

  test(`Reload plugins reads the tmux box first and types into an empty one, even under a numbered list in the reply (${surface})`, async ($, on) => {
    const eng = engine(on, { ...TMUX_ONE, screens: { '%12': [R_LIST_EMPTY] } })
    stale(eng)
    const ui = await open($)
    await ui.press({ key: 'reload-yes:822bc062-378a-4fc1' })
    await settleNot(eng)
    expect(trailOne(eng)).toEqual(['read', 'type', 'enter'])
    expect(eng.ran.filter(a => a[1] === 'send-keys')).toEqual([['tmux', 'send-keys', '-t', '%12', '-l', '/reload-plugins'], ['tmux', 'send-keys', '-t', '%12', 'Enter']])
    expect(eng.toasts.at(-1)).toBe('Typed /reload-plugins into tmux session sat-d2')
    noEraseOne(eng)
    await ui.unmount()
  })

  test(`Reload plugins types nothing over real typing, and says why (${surface})`, async ($, on) => {
    const eng = engine(on, { ...TMUX_ONE, screens: { '%12': [R_TYPED] } })
    stale(eng)
    const ui = await open($)
    await ui.press({ key: 'reload-yes:822bc062-378a-4fc1' })
    await settleNot(eng)
    expect(eng.toasts.at(-1)).toBe('Not typed into checkout-health: its prompt box has text in it (typing or a suggestion), which sending would run with the reload')
    expect(trailOne(eng)).toEqual(['read'])
    expect(eng.files.has(`${DASH}/reloads-sent.json`)).toBe(false)
    expect(await joined(ui)).toContain('Not typed into checkout-health: its prompt box has text in it')
    noEraseOne(eng)
    await ui.unmount()
  })

  for (const [what, screen] of [['an AskUserQuestion box', R_REAL_ASK], ['a permission dialog', R_REAL_PERMISSION], ['an older question screen', R_ASK]] as const) {
    test(`Reload plugins types nothing while ${what} is open, even when the session record says idle (${surface})`, async ($, on) => {
      const eng = engine(on, { ...TMUX_ONE, screens: { '%12': [screen] } })
      stale(eng)
      const ui = await open($)
      await ui.press({ key: 'reload-yes:822bc062-378a-4fc1' })
      await settleNot(eng)
      expect(eng.toasts.at(-1)).toBe('Not typed into checkout-health: a question or a permission dialog is open on its screen')
      expect(eng.ran.some(a => a[1] === 'send-keys')).toBe(false)
      noEraseOne(eng)
      await ui.unmount()
    })
  }

  const SKIPS: [string, string, NonNullable<Parameters<typeof engine>[1]>][] = [
    ['a screen that shows work', 'its screen shows it working, so it is busy', { screens: { '%12': [['● Reading the files', '', '✻ Cooking… (12s · ↑ 1.2k tokens · esc to interrupt)', '', R_RULE, '❯ ', R_RULE, '  ? for shortcuts'].join('\n')] } }],
    ['a pane in copy mode', 'its tmux pane is in a mode such as copy mode, where keys would not reach the session', { screens: { '%12': [R_EMPTY] }, copyMode: ['%12'] }],
    ['an unreadable capture', 'its screen could not be read', { captureFails: true }],
    ['a cut off capture', 'its screen could not be read', { screens: { '%12': [R_EMPTY] }, truncated: true }],
    ['a half drawn question box', 'its prompt box could not be confirmed empty', { screens: { '%12': [R_REAL_ASK.split('\n').slice(0, -2).join('\n')] } }],
    ['a hint with no selector', 'a question or dialog box may be open, but it could not be read in full', { screens: { '%12': [['● Done.', '', 'Enter to select · ↑/↓ to navigate · Esc to cancel'].join('\n')] } }],
  ]
  for (const [what, why, opts] of SKIPS) {
    test(`Reload plugins skips ${what} and types nothing (${surface})`, async ($, on) => {
      const eng = engine(on, { ...TMUX_ONE, ...opts })
      stale(eng)
      const ui = await open($)
      await ui.press({ key: 'reload-yes:822bc062-378a-4fc1' })
      await settleNot(eng)
      expect(eng.toasts.at(-1)).toBe(`Not typed into checkout-health: ${why}`)
      expect(eng.ran.some(a => a[1] === 'send-keys')).toBe(false)
      noEraseOne(eng)
      await ui.unmount()
    })
  }

  test(`Reload plugins types over a suggestion without Enter, reads the box again, and presses Enter only when it holds exactly the text (${surface})`, async ($, on) => {
    const eng = engine(on, { ...TMUX_ONE, screens: { '%12': [R_SUG, R_TYPED_AFTER] } })
    stale(eng)
    const ui = await open($)
    await ui.press({ key: 'reload-yes:822bc062-378a-4fc1' })
    await settleNot(eng)
    expect(trailOne(eng)).toEqual(['read', 'type', 'read', 'enter'])
    expect(eng.toasts.at(-1)).toBe('Typed /reload-plugins into tmux session sat-d2')
    expect(Object.keys(JSON.parse(eng.files.get(`${DASH}/reloads-sent.json`) ?? '{}'))).toEqual(['822bc062-378a-4fc1'])
    noEraseOne(eng)
    await ui.unmount()
  })

  for (const [why, after] of [['the suggestion is still there', R_SUG], ['a dim remainder is left', R_TYPED_DIM_REST], ['other text is there', R_TYPED_AT_START], ['the screen could not be read', '']] as const) {
    test(`Reload plugins leaves a box that does not hold exactly the text after typing (${why}): no Enter, nothing cleared (${surface})`, async ($, on) => {
      const eng = engine(on, { ...TMUX_ONE, screens: { '%12': [R_SUG, after] } })
      stale(eng)
      const ui = await open($)
      await ui.press({ key: 'reload-yes:822bc062-378a-4fc1' })
      await settleNot(eng)
      expect(eng.toasts.at(-1)).toBe('tmux session sat-d2: left with text in its box, check it')
      expect(eng.ran.filter(a => a[1] === 'send-keys')).toEqual([['tmux', 'send-keys', '-t', '%12', '-l', '/reload-plugins']])
      expect(trailOne(eng)).not.toContain('enter')
      expect(eng.files.has(`${DASH}/reloads-sent.json`)).toBe(false)
      noEraseOne(eng)
      await ui.unmount()
    })
  }

  // A Terminal tab's contents have no colour codes, so a suggestion cannot be told from typing: skipped, as in Reload all.
  for (const [what, screen, why] of [['real typing', R_TYPED, 'its prompt box has text in it (typing or a suggestion), which sending would run with the reload'], ['a suggestion', R_SUG, 'its prompt box has text in it (typing or a suggestion), which sending would run with the reload'], ['a question box', R_REAL_ASK, 'a question or a permission dialog is open on its screen']] as const) {
    test(`Reload plugins in a Terminal tab reads its contents and types nothing over ${what} (${surface})`, async ($, on) => {
      const eng = engine(on, { alive: [100, 200], noGhostty: true, termScreen: [screen] })
      stale(eng)
      const ui = await open($)
      await ui.press({ key: 'reload-yes:822bc062-378a-4fc1' })
      await settleNot(eng)
      expect(eng.toasts.at(-1)).toBe(`Not typed into checkout-health: ${why}`)
      expect(osa(eng).some(a => a.some(x => x.includes('contents of')))).toBe(true)
      expect(osa(eng).filter(a => a.at(-1) === 'reload')).toEqual([])
      await ui.unmount()
    })
  }

  test(`the question is worded for what the press does: read first for tmux and Terminal, as before for Ghostty (${surface})`, async ($, on) => {
    const tmux = engine(on, { ...TMUX_ONE, screens: { '%12': [R_EMPTY] } })
    stale(tmux)
    const ui = await open($)
    const text = await joined(ui)
    expect(text).toContain('Type /reload-plugins and Enter into checkout-health? Its prompt box is read first and nothing is typed unless it is empty or holds only a suggestion')
    expect(text).not.toContain('Anything already in its prompt box is sent with it')
    // Reading is not typing: showing the question reads nothing and sends nothing.
    expect(tmux.ran.some(a => a[1] === 'send-keys' || a.includes('capture-pane'))).toBe(false)
    await ui.unmount()
  })

  test(`the question for a Terminal tab says it is read first, with no suggestion case, and a Ghostty tab still warns (${surface})`, async ($, on) => {
    const term = engine(on, { alive: [100, 200], noGhostty: true, termScreen: [R_EMPTY] })
    stale(term)
    const ui = await open($)
    const text = await joined(ui)
    expect(text).toContain('Type /reload-plugins and Enter into checkout-health? Its prompt box is read first and nothing is typed unless it is empty')
    expect(text).not.toContain('holds only a suggestion')
    expect(text).not.toContain('Anything already in its prompt box is sent with it')
    expect(osa(term).some(a => a.some(x => x.includes('contents of')))).toBe(false)
    await ui.unmount()
  })

  // Final polish F7: the rename files are for a plugin that suggests names and applies them, which the public marketplace lacks, so
  // the setting is off by default and a Dashboard with it off writes nothing to the session-titles folder and reads nothing from it.
  test(`rename suggestions are off by default: no claim file, no suggestion read, no queued rename, even with tab titles on (${surface})`, async ($, on) => {
    const eng = engine(on, { alive: [100, 200, 500], ttys: { 500: 'ttys023' }, tmuxPanes: '/dev/ttys023 sat-d2\n', config: { 'marketplace-dashboard.titleSessions': 'true' } })
    withSessions(eng)
    eng.files.set(`${HOME}/.claude/sessions/500.json`, sessionFile(500, 'c4fb1d88-0000-4000', 'sat-d2', 'idle'))
    eng.files.set(`${TITLES}/suggested/${SID}.json`, JSON.stringify({ recommended: 'my-plan-5884e6d5', others: [], at: 'x' }))
    await $.session.start(START)
    const ui = await $.ui.mount({ ...PANE, surface })
    await settleLong(async () => eng.ran.some(a => a.join(' ') === 'tmux set-option -t =sat-d2: set-titles on'))
    await $.turn.complete(TURN_END)
    await ui.press({ key: 'Refresh:' })
    await settleLong(() => ui.find({ type: 'Button', key: 'msg:c4fb1d88-0000-4000' }))
    expect(eng.files.has(`${TITLES}/sidebar/${SID}`)).toBe(false)
    expect(await ui.find({ type: 'Text', text: /Rename this session\?/ })).toBeUndefined()
    expect([...eng.files.keys()].filter(k => k.startsWith(`${TITLES}/pending/`))).toEqual([])
    await ui.unmount()
  })

  // T-12-36 (decision 6, review 2026-12-07: "titleSessions sets set-titles and set-titles-string on every tmux session during
  // a refresh, and nothing restores them"): tab titles are a setting, off by default.
  test(`tab titles are off by default: no tmux option and no queued rename (${surface})`, async ($, on) => {
    const eng = engine(on, { alive: [100, 200, 500], ttys: { 500: 'ttys023' }, tmuxPanes: '/dev/ttys023 sat-d2\n' })
    withSessions(eng)
    eng.files.set(`${HOME}/.claude/sessions/500.json`, sessionFile(500, 'c4fb1d88-0000-4000', 'sat-d2', 'idle'))
    await $.session.start(START)
    const ui = await $.ui.mount({ ...PANE, surface })
    await settleLong(() => ui.find({ type: 'Button', key: 'msg:c4fb1d88-0000-4000' }))
    await ui.press({ key: 'Refresh:' })
    await settleLong(() => ui.find({ type: 'Button', key: 'msg:c4fb1d88-0000-4000' }))
    expect(eng.ran.some(a => a[1] === 'set-option')).toBe(false)
    expect(eng.files.has(`${HOME}/.claude/session-titles/pending/822bc062-378a-4fc1.json`)).toBe(false)
    await ui.unmount()
  })
}

// User report 2026-11-17: expanding an item in the Plan view lost the list's Show all / Hide control.
// Every capped list keeps its control whatever row is expanded or picked (hooks/list-cap.ts).
for (const surface of SURFACES) {
  const START = { cwd: '/', surface, isInteractive: true } as const
  const BIG_SHARD = `---\nphase: 1\ntitle: Start\n---\n${Array.from({ length: 14 }, (_, i) => `- [ ] T-01-${String(i + 1).padStart(2, '0')}: Task number ${i + 1}`).join('\n')}\n`

  test(`a long session list keeps its Show all control while a session row is picked (${surface})`, async ($, on) => {
    const pids = Array.from({ length: 16 }, (_, i) => 100 + i)
    const eng = engine(on, { alive: pids })
    withSessions(eng)
    for (const pid of pids.slice(2)) eng.files.set(`${HOME}/.claude/sessions/${pid}.json`, sessionFile(pid, `${String(pid).padStart(8, 'c')}-0000-4000`, `extra-${pid}`, 'idle'))
    await $.session.start(START)
    const ui = await $.ui.mount({ ...PANE, surface })
    await settleLong(() => ui.find({ type: 'Button', key: 'sessions:all' }))
    // Pick the first other session drawn: its Message and Open buttons expand under it.
    const row = (await ui.findAll({ type: 'Button' })).find(x => /^extra-/.test(x.text ?? '')) as { key?: string } | undefined
    expect(row?.key).toMatch(/^msg:/)
    await ui.press({ key: row?.key as string })
    await settleLong(() => ui.find({ type: 'Button', key: (row?.key as string).replace('msg:', 'say:') }))
    expect(await ui.find({ type: 'Button', key: (row?.key as string).replace('msg:', 'say:') })).toBeDefined()
    expect(await ui.find({ type: 'Button', key: 'sessions:all' })).toBeDefined()
    expect((await ui.find({ type: 'Button', key: 'sessions:all' }))?.text).toMatch(/^Show all \d+$/)
    await ui.press({ key: 'sessions:all' })
    await settleLong(async () => (await ui.find({ type: 'Button', key: 'sessions:all' }))?.text === 'Show fewer')
    expect((await ui.find({ type: 'Button', key: 'sessions:all' }))?.text).toBe('Show fewer')
    await ui.unmount()
  })
}

// T-12-12 / 0.51.0: the Config panel lists every installed mod's settings, Claude Code's own built-in mods included, and every
// one is editable in place: a toggle or a choice steps on a press, a text or number setting is a field. Nothing says "go to /config".
const CONFIG_ROWS = [
  { key: 'cc-plugin-agents-md.enabled', label: 'Project instructions', kind: 'boolean', value: true },
  { key: 'cc-plugin-easel.charts', label: 'Auto charts', kind: 'boolean', value: false },
  { key: 'jira.apiToken', label: 'apiToken', kind: 'text', value: 'sk-live-123' },
  { key: 'jira.site', label: 'Site', kind: 'text', value: 'acme.example' },
  { key: 'jira.limit', label: 'Row limit', kind: 'number', value: 8 },
  { key: 'jira.list', label: 'Many things', kind: 'text', value: ['a', 'b'] },
]
for (const surface of SURFACES) {
  const START = { cwd: '/', surface, isInteractive: true } as const
  test(`the Config panel lists every mod's settings, built-in mods too, each editable in place (${surface})`, async ($, on) => {
    const eng = engine(on, { config: { 'marketplace-dashboard.feed': 'all', 'marketplace-dashboard.theme': 'claude-code', 'mod-kit.openOnStart': 'false' }, configRows: CONFIG_ROWS })
    await $.session.start(START)
    const ui = await $.ui.mount({ ...PANE, surface })
    await settleLong(() => ui.find({ type: 'Button', key: 'config:open' }))
    await ui.press({ key: 'config:open' })
    await settleLong(() => ui.find({ type: 'Button', key: 'config:set:mod-kit.openOnStart' }))
    const text = await joinedAll(ui)
    // Claude Code's own built-in mods are listed with the Dashboard, mod-kit and the rest.
    for (const shown of ['cc-plugin-agents-md', 'Project instructions', 'cc-plugin-easel', 'Auto charts', 'marketplace-dashboard', 'Pinned panels', 'mod-kit', 'Open Mod check at session start']) expect(text, shown).toContain(shown)
    // Pane colours is one setting, shown once, for the Dashboard and mod-kit both.
    expect(text.split('Pane colours').length - 1).toBe(1)
    expect(await ui.find({ type: 'Button', key: 'config:set:mod-kit.theme' })).toBeUndefined()
    // Nothing is cut to "N more" or sent to /config, and a secret-looking key is left out.
    expect(text).not.toMatch(/more: change them|\/config/)
    expect(text).not.toContain('apiToken')
    expect(text).not.toContain('sk-live-123')
    // The view and the ticked squares are the pane's own buttons' to write, not fields.
    expect(text).not.toContain('Pane view')
    expect(await ui.find({ type: 'Input', key: 'config:text:marketplace-dashboard.feed' })).toBeUndefined()
    // A toggle and a choice are buttons; a text and a number setting are fields holding their value.
    expect((await ui.find({ type: 'Button', key: 'config:set:mod-kit.openOnStart' }))?.text).toBe('off')
    expect((await ui.find({ type: 'Button', key: 'config:set:marketplace-dashboard.theme' }))?.text).toBe('claude-code')
    // Pinned panels, Preferred panel order and the marketplaces are ticks from a list, never a field: nothing in the Dashboard's own settings is typed.
    expect((await ui.find({ type: 'Button', key: 'config:pick:marketplace-dashboard.sticky:sessions' }))?.text).toContain('\u25a0')
    expect((await ui.find({ type: 'Button', key: 'config:pick:marketplace-dashboard.marketplaces:home-market' }))?.text).toContain('\u25a0')
    expect(await ui.find({ type: 'Input', key: 'config:text:marketplace-dashboard.sticky' })).toBeUndefined()
    expect(await ui.find({ type: 'Input', key: 'config:text:marketplace-dashboard.marketplaces' })).toBeUndefined()
    // A list-valued setting cannot be typed in one field: it is shown, not edited.
    expect(text).toContain('Many things')
    expect(await ui.find({ type: 'Input', key: 'config:text:jira.list' })).toBeUndefined()
    // The Dashboard's own toggle and choice are saved to its own file, not through Claude Code's /config.
    await ui.press({ key: 'config:set:mod-kit.openOnStart' })
    expect(eng.configSets.at(-1)).toEqual({ key: 'mod-kit.openOnStart', value: true })
    await settleLong(async () => (await ui.find({ type: 'Button', key: 'config:set:mod-kit.openOnStart' }))?.text === 'on' || undefined)
    await ui.press({ key: 'config:set:marketplace-dashboard.theme' })
    expect(eng.configSets.at(-1)).toEqual({ key: 'marketplace-dashboard.theme', value: 'dracula' })
    expect(eng.configApi).toEqual([])
    // C2: one stored value, read by both panes. What the Dashboard wrote is what mod-kit reads, and the Dashboard's own pane is redrawn in it.
    expect(JSON.parse(eng.settingsWrites.at(-1) ?? '{}')).toEqual({ version: 1, values: expect.objectContaining({ theme: 'dracula' }) })
    const configLine = () => ui.find({ type: 'Text', text: /Each installed mod's settings/ }) as Promise<{ props?: { color?: string } } | undefined>
    await settleLong(async () => (await configLine())?.props?.color === palette('dracula').muted || undefined)
    expect((await configLine())?.props?.color).toBe(palette('dracula').muted)
    // Another mod's toggle goes through Claude Code, since that is where its setting lives.
    await ui.press({ key: 'config:set:cc-plugin-easel.charts' })
    expect(eng.configSets.at(-1)).toEqual({ key: 'cc-plugin-easel.charts', value: true })
    expect(eng.configApi).toEqual(['cc-plugin-easel.charts'])
    // A tick of a pick list is pressed and written as the whole list; an ordered list keeps the order the ticks were made in.
    await ui.press({ key: 'config:pick:marketplace-dashboard.marketplaces:home-market' })
    await settleLong(async () => eng.configSets.some(c => c.key === 'marketplace-dashboard.marketplaces') || undefined)
    expect(eng.configSets.at(-1)).toEqual({ key: 'marketplace-dashboard.marketplaces', value: [] })
    // A mod this Dashboard does not own that asks for free text or a typed number is shown read-only, never typed into, and says where
    // it is set. A value written there is shown when the panel is read again.
    expect(await joinedAll(ui)).toContain("set in Claude Code's own settings")
    expect(await ui.find({ type: 'Input', key: 'config:text:jira.site' })).toBeUndefined()
    expect(await ui.find({ type: 'Input', key: 'config:text:jira.limit' })).toBeUndefined()
    expect(await ui.find({ type: 'Button', key: 'config:set:jira.limit' })).toBeUndefined()
    expect(await joinedAll(ui)).toContain('acme.example')
    await $.config.set({ key: 'jira.site', value: 'written-elsewhere' } as never)
    await settleLong(async () => (await joinedAll(ui)).includes('written-elsewhere') || undefined)
    await ui.press({ key: 'config:open' })
    expect(await ui.find({ type: 'Button', key: 'config:set:marketplace-dashboard.theme' })).toBeUndefined()
    await ui.unmount()
  })
}

for (const surface of SURFACES) {
  const START = { cwd: '/', surface, isInteractive: true } as const
  test(`a refused setting change says why in a toast (${surface})`, async ($, on) => {
    const eng = engine(on, { config: { 'marketplace-dashboard.feed': 'all' }, configDeny: 'managed settings own it', configRows: [{ key: 'jira.beta', label: 'Beta features', kind: 'boolean', value: false }] })
    await $.session.start(START)
    const ui = await $.ui.mount({ ...PANE, surface })
    await settleLong(() => ui.find({ type: 'Button', key: 'config:open' }))
    await ui.press({ key: 'config:open' })
    await settleLong(() => ui.find({ type: 'Button', key: 'config:set:jira.beta' }))
    await ui.press({ key: 'config:set:jira.beta' })
    expect(eng.toasts.at(-1)).toBe('Config: jira.beta not changed: managed settings own it')
    await ui.unmount()
  })
}

// 0.51.0 (C4): the Dashboard's and mod-kit's own settings live in a file of the Dashboard's own, so Claude Code's /config page
// never lists them; the Dashboard never asks Claude Code for them, and an unreadable file keeps redact on (fail closed).
for (const surface of SURFACES) {
  const START = { cwd: '/', surface, isInteractive: true } as const
  test(`the Dashboard's own settings are read from its file and never from Claude Code's /config rows (${surface})`, async ($, on) => {
    const eng = engine(on, { config: { 'marketplace-dashboard.sticky': 'sessions' } })
    await $.session.start(START)
    const ui = await $.ui.mount({ ...PANE, surface })
    // The wait is for what the test asserts: the settings file was read (the Config button this used to wait for never needed to appear).
    await settleLong(async () => eng.readPaths.includes(SETTINGS_FILE))
    expect(eng.readPaths).toContain(SETTINGS_FILE)
    expect(eng.configApi).toEqual([])
    await ui.unmount()
  })

  // The measured pane widths (54, 67 and 90) and the wiring test's 62: the open Config panel, every setting in it, runs past none.
  for (const cols of [54, 62, 67, 90]) {
    test(`at ${cols} columns the open Config panel lists every setting and no line runs past the pane (${surface})`, async ($, on) => {
      engine(on, { config: { 'marketplace-dashboard.feed': 'all' }, configRows: CONFIG_ROWS })
      await $.session.start(START)
      const ui = await $.ui.mount({ ...PANE, surface, props: { ...PANE.props, bodyColumns: cols } })
      await settleLong(() => ui.find({ type: 'Button', key: 'config:open' }))
      await ui.press({ key: 'config:open' })
      await settleLong(() => ui.find({ type: 'Button', key: 'config:set:mod-kit.openOnStart' }))
      const lines = await lineTexts(ui)
      for (const line of lines) expect(cellWidth(line), line).toBeLessThanOrEqual(cols)
      const buttons = (await ui.findAll({ type: 'Button' })).filter(b => String(b.key ?? '').startsWith('config:set:'))
      const fields = await ui.findAll({ type: 'Input' })
      // Every toggle and choice is a button and every pick a tick: nothing is left out or cut to a count.
      expect(buttons.length).toBeGreaterThanOrEqual(8)
      // The Dashboard's own settings are ticks and picks (no field); only another mod's setting could be a field, and those are read-only here.
      expect(fields.length).toBe(0)
      expect((await ui.findAll({ type: 'Button' })).filter(b => String(b.key ?? '').startsWith('config:pick:marketplace-dashboard.sticky:')).length).toBeGreaterThanOrEqual(1)
      expect(lines.join('\n')).not.toMatch(/more: change them|\/config/)
      // The text capture of this width, for the pull request: the lines, then each button and field with its value.
      if (surface === 'terminal') console.log([`--- Config panel at ${cols} columns ---`, ...lines.filter(l => l.trim() !== ''), ...buttons.map(b => `[ ${String(b.key).replace('config:set:', '')} = ${b.text} ]`), ...fields.map(f => `field ${String(f.key).replace('config:text:', '')} = ${String(f.props?.value)}`)].join('\n'))
      await ui.unmount()
    })
  }
}

// D-30 (2026-12-10): the Dashboard has no Mod check row. mod-kit's own Mod check pane stays (its session start setting and mod-builder
// open it), but the Dashboard does not show it, run its checks, or press it open.
for (const surface of SURFACES) {
  const START = { cwd: '/', surface, isInteractive: true } as const
  test(`the Dashboard has no Mod check row: no panel, no Details button, no checks of its own, and nothing opens mod-kit's pane (${surface})`, async ($, on) => {
    const eng = engine(on, { config: { 'marketplace-dashboard.feed': 'all' } })
    await $.session.start(START)
    const ui = await $.ui.mount({ ...PANE, surface })
    await settleLong(() => ui.find({ type: 'Text', text: /steps ready|Next steps/ }))
    const text = await joinedAll(ui)
    expect(text).not.toMatch(/Mod check|checks? pass|checks? failed|Checking git/)
    expect(await ui.find({ type: 'Button', key: 'mod-check:open' })).toBeUndefined()
    expect(await ui.find({ type: 'Button', key: 'chip:mod-check' })).toBeUndefined()
    expect(eng.modChecks).toEqual([])
    expect(eng.kitOpens.count).toBe(0)
    await ui.unmount()
  })
}

// T-12-32 (decision 3): below 150 columns (a pane under 67) the picks fold into "Panels: N of M [ Choose ]", Config first.
for (const surface of SURFACES) {
  const START = { cwd: '/', surface, isInteractive: true } as const
  const chipKeys = async (ui: { findAll: (q: { type: 'Button' }) => Promise<{ key?: string }[]> }) => (await ui.findAll({ type: 'Button' })).map(b => b.key ?? '').filter(k => k.startsWith('chip:'))
  test(`in a 62 column pane the picks are one Panels row with a Choose button, and Choose opens them, Config first (${surface})`, async ($, on) => {
    engine(on, { bare: true })
    await $.session.start(START)
    const ui = await $.ui.mount({ ...PANE, surface, props: { ...PANE.props, bodyColumns: 62 } })
    await settleLong(() => ui.find({ type: 'Button', key: 'picks:toggle' }))
    await settleLong(() => ui.find({ type: 'Text', text: /^ {2}Panels: 2 of 3/ }))
    expect(await chipKeys(ui as never)).toEqual([])
    expect((await ui.find({ type: 'Button', key: 'picks:toggle' }))?.text).toBe('Choose')
    // The view toggles keep their own row, folded or not.
    expect(await ui.find({ type: 'Button', key: 'nav:feed' })).toBeDefined()
    await ui.press({ key: 'picks:toggle' })
    await settleLong(() => ui.find({ type: 'Button', key: 'chip:config' }))
    expect(await chipKeys(ui as never)).toEqual(['chip:config', 'chip:sessions', 'chip:next-steps'])
    expect((await ui.find({ type: 'Button', key: 'picks:toggle' }))?.text).toBe('Done')
    // A pick still toggles: the count follows it.
    await ui.press({ key: 'chip:next-steps' })
    await settleLong(() => ui.find({ type: 'Text', text: /^ {2}Panels: 1 of 3/ }))
    await ui.press({ key: 'picks:toggle' })
    await settleLong(async () => (await chipKeys(ui as never)).length === 0)
    await ui.unmount()
  })

  test(`from a 67 column pane the picks are drawn as before, with no Choose button (${surface})`, async ($, on) => {
    engine(on, { bare: true })
    await $.session.start(START)
    const ui = await $.ui.mount({ ...PANE, surface, props: { ...PANE.props, bodyColumns: 67 } })
    await settleLong(() => ui.find({ type: 'Button', key: 'chip:next-steps' }))
    expect(await chipKeys(ui as never)).toEqual(['chip:sessions', 'chip:next-steps', 'chip:config'])
    expect(await ui.find({ type: 'Button', key: 'picks:toggle' })).toBeUndefined()
    await ui.unmount()
  })
}

// T-12-16: UX quick wins from the three evaluators on the owner's 2026-11-19 screenshot.
type GuestSpec = { name: string; title: string; view?: unknown }
function guestWorld(on: On, specs: GuestSpec[], opts: Parameters<typeof engine>[1] = {}) {
  const extra = specs.map(s => ({ name: s.name, marketplace: 'home-market', root: `/c/${s.name}/1.0.0`, version: '1.0.0' }))
  const panels = specs.map(s => ({ id: s.name, plugin: s.name, root: `/c/${s.name}/1.0.0`, view: s.view ?? { title: s.title, status: { level: 'info', text: WAITING }, sections: [] } }))
  const eng = engine(on, { ...opts, extra: [...extra, ...(opts.extra ?? [])], panels: panels as never })
  for (const s of specs) eng.files.set(`/c/${s.name}/1.0.0/panel.json`, JSON.stringify({ id: s.name, title: s.title, contractVersion: 1, requiredState: [], sourceMarketplace: 'home-market', description: 'a guest' }))
  return eng
}
// Every Text and Button in drawing order: a Text as its text, a Button as `[text]`.
async function inOrder(ui: { findAll: (q: { type?: string }) => Promise<{ type: string; text?: string }[]> }) {
  return (await ui.findAll({})).filter(n => n.type === 'Text' || n.type === 'Button').map(n => (n.type === 'Button' ? `[${n.text ?? ''}]` : (n.text ?? '')))
}

for (const surface of SURFACES) {
  const START = { cwd: '/', surface, isInteractive: true } as const

  // (b): a button-only line is not a gap.
  test(`every panel heading has a blank line above it, also under a button-only line (${surface})`, async ($, on) => {
    guestWorld(on, [{ name: 'guest-a', title: 'Guest A', view: { title: 'Guest A', status: { level: 'ok', text: 'fine' }, sections: [] } }], { config: { 'marketplace-dashboard.feed': 'all' } })
    await $.session.start(START)
    const ui = await $.ui.mount({ ...PANE, surface })
    await settleLong(() => ui.find({ type: 'Button', key: 'config:open' }))
    await settleLong(() => ui.find({ type: 'Text', text: /^── Guest A/ }))
    const all = await inOrder(ui)
    const heads = all.flatMap((t, i) => (t.startsWith('── ') && i > 0 ? [i] : []))
    expect(heads.length).toBeGreaterThan(2)
    for (const i of heads) expect(all[i - 1]?.trim(), `above ${all[i]}`).toBe('')
    await ui.unmount()
  })

  // (c): rule codes never show in the pane; one muted line says how many notes, and the detail is a press away.
  test(`the full check's warnings are one muted Panel notes line in plain words, with no rule code (${surface})`, async ($, on) => {
    const eng = engine(on, { guest: true, fullCheck: { status: 'pass', reasons: ['PNL-002: reads another plugin'], info: ['PNL-003: reads the Dashboard'] } })
    await $.session.start(START)
    const ui = await $.ui.mount({ ...PANE, surface })
    await settleLong(() => ui.find({ type: 'Button', text: /^Show/ }))
    await ui.press({ key: (await ui.find({ type: 'Button', text: /^Show/ }))?.key ?? '' })
    await settleLong(() => ui.find({ type: 'Text', text: /Panel notes/ }))
    const note = await ui.find({ type: 'Text', text: /Panel notes/ })
    expect(note?.text).toBe('  Panel notes (1)')
    expect(note?.props?.color).toBe('subtle')
    // The info line is still said, muted, without its code.
    expect((await ui.find({ type: 'Text', text: /reads the Dashboard/ }))?.text).toBe('  reads the Dashboard')
    expect((await ui.find({ type: 'Text', text: /reads the Dashboard/ }))?.props?.color).toBe('subtle')
    // No rule code anywhere, and the warning text only after the toggle is pressed.
    expect(await joinedAll(ui)).not.toMatch(/PNL-\d/)
    expect(await ui.find({ type: 'Text', text: /reads another plugin/ })).toBeUndefined()
    await ui.press({ key: 'notes:toggle' })
    await settleLong(() => ui.find({ type: 'Text', text: /reads another plugin/ }))
    expect((await ui.find({ type: 'Text', text: /reads another plugin/ }))?.text).toBe('    Guest X: reads another plugin')
    await ui.press({ key: 'notes:toggle' })
    await settleLong(async () => !(await ui.find({ type: 'Text', text: /reads another plugin/ })))
    expect(await ui.find({ type: 'Text', text: /reads another plugin/ })).toBeUndefined()
    await ui.unmount()
  })

  // (e): colour by role.
  test(`cyan is for headings: an info status or row is text, and an empty or waiting one is muted (${surface})`, async ($, on) => {
    guestWorld(on, [{ name: 'guest-c', title: 'Colours', view: { title: 'Colours', status: { level: 'info', text: 'No sessions yet' }, sections: [{ heading: 'Facts', rows: [{ label: 'Branch', value: 'main', status: 'info' }, { label: 'no tasks' }, { label: 'Needs you', status: 'warn' }] }], commands: [{ label: 'Go', command: '/c:go' }] } }])
    await $.session.start(START)
    const ui = await $.ui.mount({ ...PANE, surface })
    await settleLong(() => ui.find({ type: 'Text', text: /Branch/ }))
    const color = async (re: RegExp) => (await ui.find({ type: 'Text', text: re }))?.props?.color
    expect(await color(/No sessions yet/)).toBe('subtle')
    expect(await color(/Branch/)).toBe('text')
    expect(await color(/no tasks/)).toBe('subtle')
    expect(await color(/Needs you/)).toBe('warning')
    expect(await color(/^ {2}Facts$/)).toBe('suggestion')
    await ui.unmount()
  })

  // (f): quiet secondary buttons.
  test(`Pin, Copy and Reload plugins are dim at rest, and Refresh is not (${surface})`, async ($, on) => {
    guestWorld(on, [{ name: 'guest-c', title: 'Colours', view: { title: 'Colours', sections: [], commands: [{ label: 'Go', command: '/c:go' }] } }])
    await $.session.start(START)
    const ui = await $.ui.mount({ ...PANE, surface })
    await settleLong(() => ui.find({ type: 'Button', text: /^Copy$/ }))
    const buttons = await ui.findAll({ type: 'Button' })
    const dim = (re: RegExp) => buttons.filter(b => re.test(b.text ?? '')).map(b => b.props?.dimColor)
    // Reload plugins joins them (design review 2026-12-04): Refresh is the one main action in the top block.
    for (const re of [/^(Pin|Unpin)$/, /^Copy/, /^Reload plugins/]) {
      expect(dim(re).length, String(re)).toBeGreaterThan(0)
      expect(dim(re).every(d => d === true), String(re)).toBe(true)
    }
    for (const re of [/^Refresh/]) {
      expect(dim(re).length, String(re)).toBeGreaterThan(0)
      expect(dim(re).some(d => d === true), String(re)).toBe(false)
    }
    await ui.unmount()
  })

  // T-11-21 (b): the snapshot names which agent id is which type, from $.agent.list(); never the prompt or description.
  const snapOf = (eng: { files: Map<string, string> }) => JSON.parse(eng.files.get(`${DASH}/sessions/${SID}.json`) ?? '{}')
  const AGENTS: { id: string; type: string; description: string; status: 'running' | 'idle'; name?: string }[] = [
    { id: 'sub-a', type: 'Explore', description: 'Find the secret launch plan in the vault', status: 'running' },
    { id: 'sub-b', type: 'general-purpose', description: 'Another private task', status: 'idle', name: 'worker' },
  ]

  test(`the snapshot names each subagent's type, and never its description (${surface})`, async ($, on) => {
    const eng = engine(on)
    on('agent.list', () => ({ value: AGENTS }))
    await $.session.start(START)
    for (const who of [undefined, 'sub-a', 'sub-a', 'sub-b']) await $.tool.call({ tool: 'Bash', command: 'true', ...(who ? { agentId: who } : {}) } as never)
    await $.turn.complete(TURN_END)
    await settleLong(async () => snapOf(eng).agent_types || undefined)
    const snap = snapOf(eng)
    expect(snap.tool_calls).toEqual({ main: 1, 'sub-a': 2, 'sub-b': 1 })
    expect(snap.agent_types).toEqual({ 'sub-a': 'Explore', 'sub-b': 'general-purpose' })
    const text = eng.files.get(`${DASH}/sessions/${SID}.json`) ?? ''
    expect(text).not.toContain('secret launch plan')
    expect(text).not.toContain('private task')
    expect(text).not.toContain('worker')
  })

  test(`a subagent the engine has since dropped keeps its type, and the list is not asked again for it (${surface})`, async ($, on) => {
    const eng = engine(on)
    let asked = 0
    let live = AGENTS
    on('agent.list', () => (asked++, { value: live }))
    await $.session.start(START)
    await $.tool.call({ tool: 'Bash', command: 'true', agentId: 'sub-a' } as never)
    await $.turn.complete(TURN_END)
    await settleLong(async () => snapOf(eng).agent_types || undefined)
    expect(snapOf(eng).agent_types).toEqual({ 'sub-a': 'Explore' })
    // The engine drops the finished subagent from its list; its next call and the next snapshot keep the type.
    live = []
    await $.tool.call({ tool: 'Bash', command: 'true', agentId: 'sub-a' } as never)
    await $.turn.complete(TURN_END)
    await settleLong(async () => (snapOf(eng).tool_calls ?? {})['sub-a'] === 2 || undefined)
    expect(snapOf(eng).tool_calls['sub-a']).toBe(2)
    expect(snapOf(eng).agent_types).toEqual({ 'sub-a': 'Explore' })
    expect(asked).toBe(1)
  })

  test(`a failing or empty agent list never stops the count, and leaves agent_types out (${surface})`, async ($, on) => {
    const eng = engine(on)
    on('agent.list', () => { throw new Error('no such noun') })
    await $.session.start(START)
    await $.tool.call({ tool: 'Bash', command: 'true', agentId: 'sub-a' } as never)
    await $.turn.complete(TURN_END)
    await settleLong(async () => (snapOf(eng).tool_calls ?? {})['sub-a'] || undefined)
    expect(snapOf(eng).tool_calls['sub-a']).toBe(1)
    expect('agent_types' in snapOf(eng)).toBe(false)
  })

  test(`an agent the list never names is asked about three times at most (${surface})`, async ($, on) => {
    const eng = engine(on)
    let asked = 0
    on('agent.list', () => (asked++, { value: [] }))
    await $.session.start(START)
    for (let i = 0; i < 6; i++) await $.tool.call({ tool: 'Bash', command: 'true', agentId: 'sub-z' } as never)
    await $.turn.complete(TURN_END)
    await settleLong(async () => (snapOf(eng).tool_calls ?? {})['sub-z'] === 6 || undefined)
    expect(snapOf(eng).tool_calls['sub-z']).toBe(6)
    expect(asked).toBe(3)
    expect('agent_types' in snapOf(eng)).toBe(false)
  })

  test(`two asks in flight at once never overwrite each other's type (${surface})`, async ($, on) => {
    const eng = engine(on)
    let release: () => void = () => undefined
    const gate = new Promise<void>(resolve => { release = resolve })
    let n = 0
    // The first ask is held; the second answers at once, naming only its own agent (the first has been dropped).
    on('agent.list', async () => {
      n++
      if (n === 1) {
        await gate
        return { value: [AGENTS[0]!] }
      }
      return { value: [AGENTS[1]!] }
    })
    await $.session.start(START)
    await $.tool.call({ tool: 'Bash', command: 'true', agentId: 'sub-a' } as never)
    await $.tool.call({ tool: 'Bash', command: 'true', agentId: 'sub-b' } as never)
    await settleLong(async () => n >= 2 || undefined)
    release()
    await $.turn.complete(TURN_END)
    await settleLong(async () => Object.keys(snapOf(eng).agent_types ?? {}).length === 2 || undefined)
    expect(snapOf(eng).agent_types).toEqual({ 'sub-a': 'Explore', 'sub-b': 'general-purpose' })
  })

  test(`a list call that never returns does not hold back the count's own snapshot (${surface})`, async ($, on) => {
    const eng = engine(on)
    on('agent.list', () => new Promise<never>(() => undefined))
    await $.session.start(START)
    await $.tool.call({ tool: 'Bash', command: 'true', agentId: 'sub-a' } as never)
    await $.turn.complete(TURN_END)
    await settleLong(async () => (snapOf(eng).tool_calls ?? {})['sub-a'] === 1 || undefined)
    expect(snapOf(eng).tool_calls['sub-a']).toBe(1)
    expect('agent_types' in snapOf(eng)).toBe(false)
  })

  test(`a resumed session gets its agent types back from the snapshot (${surface})`, async ($, on) => {
    const eng = engine(on)
    eng.files.set(`${DASH}/sessions/${SID}.json`, JSON.stringify({ version: 1, session_id: SID, current: '', previous: [], tool_calls: { main: 4, 'sub-a': 6 }, agent_types: { 'sub-a': 'Explore', 'gone': 'Plan' }, written_at: 5 }))
    await $.session.start(START)
    await settleLong(async () => (snapOf(eng).loaded_at ?? 0) > 0)
    expect(snapOf(eng).agent_types).toEqual({ 'sub-a': 'Explore' })
  })
}

// Reload all (T-12-20): one press reloads every session that is behind, but only into an empty prompt box.
// Each session's screen is read first, nothing is typed until the confirm, and the screen is read again right
// before the keys. The screens are fixtures of how Claude Code draws its box (see tests/reload-all.test.ts); the R_*
// constants they come from are declared above the Session control tests, which read the box too (0.29.2).
for (const surface of SURFACES) {
  const START = { cwd: '/', surface, isInteractive: true } as const
  const osa = (eng: ReturnType<typeof engine>) => eng.ran.filter(a => a[0] === '/usr/bin/osascript')
  const typedOsa = (eng: ReturnType<typeof engine>) => osa(eng).filter(a => a.at(-1) === 'reload')
  const keys = (eng: ReturnType<typeof engine>) => eng.ran.filter(a => a[0] === 'tmux' && a[1] === 'send-keys')
  const captures = (eng: ReturnType<typeof engine>) => eng.ran.filter(a => a[0] === 'tmux' && a.includes('capture-pane'))
  const readOf = (id: string) => ['tmux', 'display-message', '-p', '-t', id, '#{cursor_x} #{cursor_y}', ';', 'capture-pane', '-e', '-p', '-t', id]
  // This session (pid 100, behind too), A (pid 200) and B (pid 300): both idle and behind a plugin installed later.
  const behindWorld = (eng: ReturnType<typeof engine>, statusB = 'idle') => {
    withSessions(eng)
    eng.files.set(`${HOME}/.claude/sessions/200.json`, JSON.stringify({ pid: 200, sessionId: A, cwd: '/h/Projects/repo', kind: 'interactive', name: 'checkout-health', status: 'idle', startedAt: 100, updatedAt: 200 }))
    eng.files.set(`${HOME}/.claude/sessions/300.json`, JSON.stringify({ pid: 300, sessionId: B, cwd: '/h/Projects/repo', kind: 'interactive', name: 'sat-d2', status: statusB, startedAt: 100, updatedAt: 300 }))
    eng.files.set(`${HOME}/.claude/plugins/installed_plugins.json`, JSON.stringify({ version: 2, plugins: { 'search@home-market': [{ installPath: '/cache/search/0.11.6', version: '0.11.6' }] } }))
    eng.files.set('/cache/search/0.11.6/VERSION', '0.11.6')
    eng.mtimes.set('/cache/search/0.11.6', 500)
  }
  const tmuxOpts = { alive: [100, 200, 300], ttys: { 100: 'ttys022', 200: 'ttys023', 300: 'ttys024' }, tmuxPanes: '/dev/ttys022 sat-me\n/dev/ttys023 sat-a\n/dev/ttys024 sat-b\n', tmuxPaneIds: '/dev/ttys022 %11\n/dev/ttys023 %12\n/dev/ttys024 %13\n' }
  const start = async ($: Parameters<TestBody>[0], width = 80) => {
    await $.session.start(START)
    const ui = await $.ui.mount({ ...PANE, surface, props: { ...PANE.props, bodyColumns: width } })
    await settleLong(() => ui.find({ type: 'Button', key: 'reload-all' }))
    return ui
  }
  const check = async (ui: Awaited<ReturnType<typeof start>>) => {
    await ui.press({ key: 'reload-all' })
    await settleLong(async () => (await ui.find({ type: 'Button', key: 'reload-all-no' })) !== undefined)
  }

  test(`Reload all is drawn only when a session other than this one is behind (${surface})`, async ($, on) => {
    const eng = engine(on, { alive: [100] })
    withSessions(eng)
    // Only this session is behind (a plugin installed after it started): nothing else to reload.
    eng.files.set(`${HOME}/.claude/plugins/installed_plugins.json`, JSON.stringify({ version: 2, plugins: { 'search@home-market': [{ installPath: '/cache/search/0.11.6', version: '0.11.6' }] } }))
    eng.files.set('/cache/search/0.11.6/VERSION', '0.11.6')
    eng.mtimes.set('/cache/search/0.11.6', 500)
    await $.session.start(START)
    const ui = await $.ui.mount({ ...PANE, surface })
    await settleLong(async () => /Session control/.test(await joined(ui)))
    expect(await ui.find({ type: 'Button', key: 'reload-all' })).toBeUndefined()
    await ui.unmount()
  })

  test(`Reload all reads each screen, lists who gets it and who is skipped, and types nothing before the confirm (${surface})`, async ($, on) => {
    const eng = engine(on, { ...tmuxOpts, screens: { '%11': [R_EMPTY], '%12': [R_EMPTY], '%13': [R_TYPED] } })
    behindWorld(eng)
    const ui = await start($)
    expect((await ui.find({ type: 'Button', key: 'reload-all' }))?.text).toBe('Reload all')
    await check(ui)
    const text = await joined(ui)
    expect(text).toContain('Type /reload-plugins and Enter into 1 session? Each prompt box was read just now and is empty or holds only a suggestion. Nothing is typed until you press Type it')
    // Each target and each skipped session by name and id (review 2026-12-07: two names can read the same).
    expect(text).toContain(`Will type into (1) checkout-health (${A.slice(0, 8)})`)
    expect(text).toContain(`sat-d2 (${B.slice(0, 8)}): its prompt box has text in it (typing or a suggestion), which sending would run with the reload`)
    // Read only: the capture of the two others' panes, never this session's, and not one key.
    expect(captures(eng).sort()).toEqual([readOf('%12'), readOf('%13')])
    expect(keys(eng)).toEqual([])
    expect((await ui.find({ type: 'Button', key: 'reload-all-yes' }))?.text).toBe('Type it into 1')
    await ui.unmount()
  })

  test(`Type it types /reload-plugins and Enter into the empty box only, with no erase key, and says what happened (${surface})`, async ($, on) => {
    const eng = engine(on, { ...tmuxOpts, screens: { '%11': [R_EMPTY], '%12': [R_EMPTY], '%13': [R_TYPED] } })
    behindWorld(eng)
    const ui = await start($)
    await check(ui)
    await ui.press({ key: 'reload-all-yes' })
    await settleLong(async () => /Typed \/reload-plugins into tmux session sat-a/.test(await joined(ui)))
    expect(keys(eng)).toEqual([['tmux', 'send-keys', '-t', '%12', '-l', '/reload-plugins'], ['tmux', 'send-keys', '-t', '%12', 'Enter']])
    expect(eng.ran.some(a => a.some(x => /^(C-u|C-c|C-k|BSpace|Escape)$/.test(x)))).toBe(false)
    const text = await joined(ui)
    expect(text).toContain('Typed /reload-plugins into tmux session sat-a')
    expect(text).toContain('Not typed into sat-d2: its prompt box has text in it')
    // The end of a run says what it came to in one line (review 2026-12-07).
    expect(text).toContain('Reload all: 1 reloaded, 1 skipped')
    // Counted as that session's reload, like a one-session reload.
    expect(Object.keys(JSON.parse(eng.files.get(`${DASH}/reloads-sent.json`) ?? '{}'))).toEqual([A])
    await ui.unmount()
  })

  // Second fix pass (N6): Reload all's confirm, its skipped lines and its done lines carry the drawn names, never the real ones.
  test(`redact on: Reload all's confirm, skipped and done lines say no real name, and the real session still gets the keys (${surface})`, async ($, on) => {
    const eng = engine(on, { ...tmuxOpts, screens: { '%11': [R_EMPTY], '%12': [R_EMPTY], '%13': [R_TYPED] }, config: { 'marketplace-dashboard.redact': 'true' } })
    behindWorld(eng)
    const ui = await start($)
    await check(ui)
    const asked = await joinedAll(ui)
    expect(asked).toMatch(/Will type into \(1\)/)
    expect(asked).toMatch(/Skipped \(1\)/)
    for (const name of [...REAL_NAMES, 'sat-a', 'sat-b']) expect(asked).not.toContain(name)
    await ui.press({ key: 'reload-all-yes' })
    await settleLong(async () => /Reload all: 1 reloaded, 1 skipped/.test(await joinedAll(ui)))
    const done = await joinedAll(ui)
    expect(done).toMatch(/Typed \/reload-plugins into (?:tmux session )?Session \d/)
    for (const name of [...REAL_NAMES, 'sat-a', 'sat-b']) expect(done).not.toContain(name)
    expect(keys(eng)).toEqual([['tmux', 'send-keys', '-t', '%12', '-l', '/reload-plugins'], ['tmux', 'send-keys', '-t', '%12', 'Enter']])
    await ui.unmount()
  })

  test(`a numbered list in a session's last reply does not skip it: Reload all types into that empty box (${surface})`, async ($, on) => {
    const eng = engine(on, { ...tmuxOpts, screens: { '%11': [R_EMPTY], '%12': [R_LIST_EMPTY], '%13': [R_TYPED] } })
    behindWorld(eng)
    const ui = await start($)
    await check(ui)
    expect(await joined(ui)).toContain('Type /reload-plugins and Enter into 1 session?')
    await ui.press({ key: 'reload-all-yes' })
    await settleLong(async () => /Typed \/reload-plugins into tmux session sat-a/.test(await joined(ui)))
    expect(keys(eng)).toEqual([['tmux', 'send-keys', '-t', '%12', '-l', '/reload-plugins'], ['tmux', 'send-keys', '-t', '%12', 'Enter']])
    await ui.unmount()
  })

  test(`a real question box and a real permission dialog are skipped, with the question-or-dialog reason (${surface})`, async ($, on) => {
    const eng = engine(on, { ...tmuxOpts, screens: { '%11': [R_EMPTY], '%12': [R_REAL_ASK], '%13': [R_REAL_PERMISSION] } })
    behindWorld(eng)
    const ui = await start($)
    await check(ui)
    const text = await joined(ui)
    expect(text).toContain(`checkout-health (${A.slice(0, 8)}): a question or a permission dialog is open on its screen`)
    expect(text).toContain(`sat-d2 (${B.slice(0, 8)}): a question or a permission dialog is open on its screen`)
    expect(text).toContain('Nothing will be typed: every session that is behind was skipped')
    expect(keys(eng)).toEqual([])
    await ui.unmount()
  })

  // What happened to one pane, in order: its reads, the text typed (no Enter) and Enter.
  const trail = (eng: ReturnType<typeof engine>, id: string) => eng.ran.flatMap(a => (a.includes('capture-pane') && a.at(-1) === id ? ['read'] : a[1] === 'send-keys' && a[3] === id ? [a.at(-1) === 'Enter' ? 'enter' : 'type'] : []))
  const noErase = (eng: ReturnType<typeof engine>) => expect(eng.ran.some(a => a.some(x => /^(C-u|C-c|C-k|BSpace|Escape|Tab|Right|C-e)$/.test(x)))).toBe(false)

  test(`a box holding only a suggestion is listed, typed over without Enter, read again, and Enter goes only when it holds exactly the text (${surface})`, async ($, on) => {
    const eng = engine(on, { ...tmuxOpts, screens: { '%12': [R_SUG, R_SUG, R_TYPED_AFTER], '%13': [R_TYPED] } })
    behindWorld(eng)
    const ui = await start($)
    await check(ui)
    const text = await joined(ui)
    expect(text).toContain(`checkout-health (${A.slice(0, 8)}): will type (its box holds only a suggestion)`)
    expect(text).toContain('Type /reload-plugins and Enter into 1 session?')
    expect(keys(eng)).toEqual([])
    await ui.press({ key: 'reload-all-yes' })
    await settleLong(async () => /Typed \/reload-plugins into tmux session sat-a/.test(await joined(ui)))
    expect(keys(eng)).toEqual([['tmux', 'send-keys', '-t', '%12', '-l', '/reload-plugins'], ['tmux', 'send-keys', '-t', '%12', 'Enter']])
    // The confirm read, the read right before the keys, the text, the read that checks it, and only then Enter.
    expect(trail(eng, '%12')).toEqual(['read', 'read', 'type', 'read', 'enter'])
    noErase(eng)
    expect(Object.keys(JSON.parse(eng.files.get(`${DASH}/reloads-sent.json`) ?? '{}'))).toEqual([A])
    await ui.unmount()
  })

  test(`an empty box at the confirm that holds a suggestion by the keys is typed over the same careful way (${surface})`, async ($, on) => {
    const eng = engine(on, { ...tmuxOpts, screens: { '%12': [R_EMPTY, R_SUG, R_TYPED_AFTER], '%13': [R_TYPED] } })
    behindWorld(eng)
    const ui = await start($)
    await check(ui)
    await ui.press({ key: 'reload-all-yes' })
    await settleLong(async () => /Typed \/reload-plugins into tmux session sat-a/.test(await joined(ui)))
    expect(trail(eng, '%12')).toEqual(['read', 'read', 'type', 'read', 'enter'])
    await ui.unmount()
  })

  // The first typed character did not replace the suggestion, a dim remainder is left, the text went in beside other
  // text, or the box could not be read: Enter is never pressed, and nothing is cleared.
  const AFTER_TYPING = [['the suggestion is still there', R_SUG], ['a dim remainder is left', R_TYPED_DIM_REST], ['other text is there', R_TYPED_AT_START], ['the screen could not be read', '']] as const
  for (const [why, after] of AFTER_TYPING) {
    test(`when the box does not hold exactly the text after typing (${why}), Enter is not pressed, nothing is cleared, and the session is named (${surface})`, async ($, on) => {
      const eng = engine(on, { ...tmuxOpts, screens: { '%12': [R_SUG, R_SUG, after], '%13': [R_TYPED] } })
      behindWorld(eng)
      const ui = await start($)
      await check(ui)
      await ui.press({ key: 'reload-all-yes' })
      await settleLong(async () => /left with text in its box, check it/.test(await joined(ui)))
      expect(await joined(ui)).toContain('tmux session sat-a: left with text in its box, check it')
      expect(keys(eng)).toEqual([['tmux', 'send-keys', '-t', '%12', '-l', '/reload-plugins']])
      expect(trail(eng, '%12').slice(0, 3)).toEqual(['read', 'read', 'type'])
      expect(trail(eng, '%12')).not.toContain('enter')
      noErase(eng)
      // Not counted as a reload: the reload did not run.
      expect(eng.files.get(`${DASH}/reloads-sent.json`)).toBeUndefined()
      await ui.unmount()
    })
  }

  test(`a suggestion at the confirm that is real typing by the keys is skipped and nothing is sent (${surface})`, async ($, on) => {
    const eng = engine(on, { ...tmuxOpts, screens: { '%12': [R_SUG, R_TYPED_AT_START], '%13': [R_TYPED] } })
    behindWorld(eng)
    const ui = await start($)
    await check(ui)
    await ui.press({ key: 'reload-all-yes' })
    await settleLong(async () => /Not typed into checkout-health/.test(await joined(ui)))
    expect(await joined(ui)).toContain('Not typed into checkout-health: it changed since the check: its prompt box has text in it')
    expect(keys(eng)).toEqual([])
    await ui.unmount()
  })

  test(`real typing with the cursor moved to its start (Home) is text, not a suggestion, so it is skipped at the confirm (${surface})`, async ($, on) => {
    const eng = engine(on, { ...tmuxOpts, screens: { '%12': [R_TYPED_AT_START], '%13': [R_TYPED_AT_START] } })
    behindWorld(eng)
    const ui = await start($)
    await check(ui)
    const text = await joined(ui)
    expect(text).toContain(`checkout-health (${A.slice(0, 8)}): its prompt box has text in it`)
    expect(text).toContain('Nothing will be typed: every session that is behind was skipped')
    expect(await ui.find({ type: 'Button', key: 'reload-all-yes' })).toBeUndefined()
    expect(keys(eng)).toEqual([])
    await ui.unmount()
  })

  test(`Terminal.app has no colour codes, so a box with text in it stays text and is skipped (${surface})`, async ($, on) => {
    const eng = engine(on, { alive: [100, 200, 300], noGhostty: true, termScreen: [R_SUG] })
    behindWorld(eng)
    const ui = await start($)
    await check(ui)
    expect(await joined(ui)).toContain(`checkout-health (${A.slice(0, 8)}): its prompt box has text in it`)
    expect(typedOsa(eng)).toEqual([])
    await ui.unmount()
  })

  test(`Cancel types nothing and the confirm goes (${surface})`, async ($, on) => {
    const eng = engine(on, { ...tmuxOpts, screens: { '%12': [R_EMPTY], '%13': [R_EMPTY] } })
    behindWorld(eng)
    const ui = await start($)
    await check(ui)
    await ui.press({ key: 'reload-all-no' })
    await settleLong(async () => (await ui.find({ type: 'Button', key: 'reload-all-yes' })) === undefined)
    expect(await ui.find({ type: 'Button', key: 'reload-all-yes' })).toBeUndefined()
    expect(keys(eng)).toEqual([])
    await ui.unmount()
  })

  test(`the screen is read again right before the keys: a session that changed since the confirm is skipped (${surface})`, async ($, on) => {
    // The first read of %12 is empty (the confirm); by the second (just before typing) text has appeared.
    const eng = engine(on, { ...tmuxOpts, screens: { '%12': [R_EMPTY, R_TYPED], '%13': [R_EMPTY, R_EMPTY] } })
    behindWorld(eng)
    const ui = await start($)
    await check(ui)
    await ui.press({ key: 'reload-all-yes' })
    await settleLong(async () => /Not typed into checkout-health/.test(await joined(ui)))
    expect(await joined(ui)).toContain('Not typed into checkout-health: it changed since the check: its prompt box has text in it')
    expect(keys(eng)).toEqual([['tmux', 'send-keys', '-t', '%13', '-l', '/reload-plugins'], ['tmux', 'send-keys', '-t', '%13', 'Enter']])
    expect(captures(eng).filter(a => a.at(-1) === '%12').length).toBe(2)
    await ui.unmount()
  })

  test(`a dialog and a waiting session are skipped with their reasons, and no capture is asked for the waiting one (${surface})`, async ($, on) => {
    const eng = engine(on, { ...tmuxOpts, screens: { '%12': [R_ASK] } })
    behindWorld(eng, 'waiting')
    const ui = await start($)
    await check(ui)
    const text = await joined(ui)
    expect(text).toContain(`checkout-health (${A.slice(0, 8)}): a question or a permission dialog is open on its screen`)
    expect(text).toContain(`sat-d2 (${B.slice(0, 8)}): it is waiting for an answer, which typing could give. Answer it first`)
    expect(text).toContain('Nothing will be typed: every session that is behind was skipped')
    expect(await ui.find({ type: 'Button', key: 'reload-all-yes' })).toBeUndefined()
    expect(captures(eng).some(a => a.at(-1) === '%13')).toBe(false)
    expect(keys(eng)).toEqual([])
    await ui.unmount()
  })

  test(`unknown means skip: no capture at all is a skip, never a yes (${surface})`, async ($, on) => {
    const eng = engine(on, { ...tmuxOpts, captureFails: true })
    behindWorld(eng)
    const ui = await start($)
    await check(ui)
    const text = await joined(ui)
    expect(text).toContain(`checkout-health (${A.slice(0, 8)}): its screen could not be read`)
    expect(text).toContain(`sat-d2 (${B.slice(0, 8)}): its screen could not be read`)
    expect(keys(eng)).toEqual([])
    await ui.unmount()
  })

  test(`Ghostty tabs are found by their terminals, read, named in the confirm, and typed into only after Type it (${surface})`, async ($, on) => {
    // A holds only Claude Code's placeholder, B a draft of the person's own: only A is typed into.
    const eng = engine(on, { alive: [100, 200, 300], gScreens: { 'G-ttys200': [G_SUG, G_SUG, G_HOLDS], 'G-ttys300': [G_DRAFT] } })
    behindWorld(eng)
    const ui = await start($)
    await check(ui)
    const text = await joined(ui)
    // The confirm names each Ghostty target as one.
    expect(text).toContain(`Will type into (1) checkout-health (${A.slice(0, 8)}) in Ghostty: will type (its box holds only a suggestion)`)
    expect(text).toContain(`sat-d2 (${B.slice(0, 8)}) in Ghostty: its prompt box has text in it (typing or a suggestion), which sending would run with the reload`)
    // Read only so far: this session's own terminal is never looked for, and nothing is typed.
    expect(eng.ran.filter(a => a[0] === '/bin/sh').map(a => a.at(-2)).every(d => d !== '/dev/ttys100')).toBe(true)
    expect(osa(eng).some(a => a.some(x => x.includes('input text')))).toBe(false)
    await ui.press({ key: 'reload-all-yes' })
    await settleLong(async () => /Reload all: 1 reloaded/.test(await joined(ui)))
    const typed = osa(eng).filter(a => a.some(x => x.includes('input text')))
    expect(typed.map(a => a.slice(-2))).toEqual([['G-ttys200', 'text'], ['G-ttys200', 'enter']])
    expect(await joined(ui)).toContain('Typed /reload-plugins into checkout-health')
    await ui.unmount()
  })

  test(`with typing into other sessions off, Reload all types nothing and says how to turn it on (${surface})`, async ($, on) => {
    const eng = engine(on, { alive: [100, 200, 300], typingOff: true, gScreens: { 'G-ttys200': [R_EMPTY], 'G-ttys300': [R_EMPTY] } })
    behindWorld(eng)
    const ui = await start($)
    await ui.press({ key: 'reload-all' })
    await settleLong(async () => eng.toasts.some(t => t.startsWith('Typing into other sessions is off')))
    expect(eng.toasts.at(-1)).toBe('Typing into other sessions is off, so Reload all typed nothing. Turn on Type into other sessions in the Config panel, or run /reload-plugins in each session')
    expect(eng.ran.some(a => a[0] === '/bin/sh' || a.some(x => x.includes('write_screen_file') || x.includes('input text')))).toBe(false)
    expect(await ui.find({ type: 'Button', key: 'reload-all-yes' })).toBeUndefined()
    await ui.unmount()
  })

  test(`a Terminal tab is read through its contents and typed into only when the box is empty (${surface})`, async ($, on) => {
    const eng = engine(on, { alive: [100, 200, 300], noGhostty: true, termScreen: [R_EMPTY] })
    behindWorld(eng)
    const ui = await start($)
    await check(ui)
    const reads = osa(eng).filter(a => a.some(x => x.includes('contents of')))
    expect(reads.map(a => a.slice(-2)).sort()).toEqual([['--', '/dev/ttys200'], ['--', '/dev/ttys300']])
    expect(typedOsa(eng)).toEqual([])
    await ui.press({ key: 'reload-all-yes' })
    await settleLong(async () => typedOsa(eng).length === 2)
    expect(typedOsa(eng).map(a => a.slice(-3)).sort()).toEqual([['--', '/dev/ttys200', 'reload'], ['--', '/dev/ttys300', 'reload']])
    await ui.unmount()
  })

  test(`a Terminal tab with text in its box is skipped (${surface})`, async ($, on) => {
    const eng = engine(on, { alive: [100, 200, 300], noGhostty: true, termScreen: [R_TYPED] })
    behindWorld(eng)
    const ui = await start($)
    await check(ui)
    expect(await joined(ui)).toContain(`checkout-health (${A.slice(0, 8)}): its prompt box has text in it`)
    expect(typedOsa(eng)).toEqual([])
    await ui.unmount()
  })

  test(`a tmux pane in copy mode is skipped: keys would go to the mode, not the session (${surface})`, async ($, on) => {
    const eng = engine(on, { ...tmuxOpts, screens: { '%12': [R_EMPTY], '%13': [R_EMPTY] }, copyMode: ['%12'] })
    behindWorld(eng)
    const ui = await start($)
    await check(ui)
    expect(await joined(ui)).toContain(`checkout-health (${A.slice(0, 8)}): its tmux pane is in a mode such as copy mode, where keys would not reach the session`)
    await ui.press({ key: 'reload-all-yes' })
    await settleLong(async () => /Typed \/reload-plugins into tmux session sat-b/.test(await joined(ui)))
    expect(keys(eng).map(a => a[3])).toEqual(['%13', '%13'])
    await ui.unmount()
  })

  test(`a capture that was cut off is not read, so it is skipped (${surface})`, async ($, on) => {
    const eng = engine(on, { ...tmuxOpts, screens: { '%12': [R_EMPTY], '%13': [R_EMPTY] }, truncated: true })
    behindWorld(eng)
    const ui = await start($)
    await check(ui)
    expect(await joined(ui)).toContain(`checkout-health (${A.slice(0, 8)}): its screen could not be read`)
    expect(keys(eng)).toEqual([])
    await ui.unmount()
  })

  test(`when this session cannot be told apart from the others nothing is checked or typed (${surface})`, async ($, on) => {
    const eng = engine(on, { ...tmuxOpts, screens: { '%11': [R_EMPTY], '%12': [R_EMPTY], '%13': [R_EMPTY] }, noSessionId: true })
    behindWorld(eng)
    const ui = await start($)
    await ui.press({ key: 'reload-all' })
    await settleLong(async () => eng.toasts.some(t => t.startsWith('Reload all could not tell')))
    expect(eng.toasts.at(-1)).toBe('Reload all could not tell which session this is, so nothing was checked or typed')
    expect(captures(eng)).toEqual([])
    expect(keys(eng)).toEqual([])
    expect(await ui.find({ type: 'Button', key: 'reload-all-yes' })).toBeUndefined()
    await ui.unmount()
  })

  test(`two presses of Type it type once into each session (${surface})`, async ($, on) => {
    const eng = engine(on, { ...tmuxOpts, screens: { '%12': [R_EMPTY], '%13': [R_EMPTY] } })
    behindWorld(eng)
    const ui = await start($)
    await check(ui)
    await Promise.all([ui.press({ key: 'reload-all-yes' }), ui.press({ key: 'reload-all-yes' })])
    await settleLong(async () => keys(eng).length >= 4)
    await settleLong(async () => /Typed \/reload-plugins into tmux session sat-b/.test(await joined(ui)))
    expect(keys(eng).length).toBe(4)
    await ui.unmount()
  })

  test(`the confirm and the results fit a 62-column pane (${surface})`, async ($, on) => {
    const eng = engine(on, { ...tmuxOpts, screens: { '%12': [R_EMPTY], '%13': [R_TYPED] } })
    behindWorld(eng)
    const ui = await start($, 62)
    await check(ui)
    for (const line of await lineTexts(ui)) expect(cellWidth(line)).toBeLessThanOrEqual(62)
    await ui.press({ key: 'reload-all-yes' })
    await settleLong(async () => /Typed \/reload-plugins into tmux session sat-a/.test(await joined(ui)))
    for (const line of await lineTexts(ui)) expect(cellWidth(line)).toBeLessThanOrEqual(62)
    await ui.unmount()
  })
}

// Live-capture fixes (0.42.0): the committee's second opinion on the real pane, 2026-12-05.
for (const surface of SURFACES) {
  const START = { cwd: '/', surface, isInteractive: true } as const
  const narrow = { ...PANE, props: { ...PANE.props, bodyColumns: 62 }, surface }

}

// Code review of 0.42.0: another account's path stays whole.
for (const surface of SURFACES) {
  const START = { cwd: '/', surface, isInteractive: true } as const

}

// 0.42.3: the question does not come back for another version of the installed helper-plugin (the live capture asked about
// helper-plugin 2.26.0 while 2.28.3 was the recorded install).
for (const surface of SURFACES) {
  const START = { cwd: '/', surface, isInteractive: true } as const
  const cache = '/h/.claude/plugins/cache/home-market/helper-plugin'
  const installedPb = { name: 'helper-plugin', marketplace: 'home-market', root: `${cache}/2.28.3`, version: '2.28.3' }
  const otherVersion = `${cache}/2.28.4/scripts/plan_summary.py`

}

// Public scope (review 2026-12-07). the owner: "Plans won't be available to public, neither will validate-git, there shouldn't be
// more than sessions really for public non work yet."
for (const surface of SURFACES) {
  const START = { cwd: '/', surface, isInteractive: true } as const
  const chips = async (ui: { findAll: (q: { type: 'Button' }) => Promise<{ key?: string; text?: string }[]> }) =>
    (await ui.findAll({ type: 'Button' })).filter(b => String(b.key ?? '').startsWith('chip:')).map(b => `${String(b.key).slice(5)} ${String(b.text).slice(0, 1)}`)

  // T-12-30: with only the Dashboard and mod-kit installed, the pane shows Session control and Next steps, nothing
  // else: a panel whose plugin is missing has no square, no tick and no heading; Config is a square, not ticked.
  test(`with only the Dashboard and mod-kit, the pane shows Session control and Next steps (${surface})`, async ($, on) => {
    const eng = engine(on, { bare: true, alive: [100] })
    eng.files.set(`${HOME}/.claude/sessions/100.json`, JSON.stringify({ pid: 100, sessionId: SID, cwd: '/h/Projects/repo', kind: 'interactive', name: 'dash', status: 'busy', updatedAt: 1 }))
    eng.config.set('marketplace-dashboard.sticky', 'sessions')
    await $.session.start(START)
    const ui = await $.ui.mount({ ...PANE, surface })
    await settleLong(async () => /Next steps/.test(await joined(ui)) && /Session control \(1(?:, pinned)?\)/.test(await joined(ui)))
    expect(await chips(ui as never)).toEqual(['sessions ■', 'next-steps ■', 'config □'])
    const text = await joined(ui)
    expect(text).not.toMatch(/Plan|Board|Workers|Each installed mod's settings/)
    // Session control first, then Next steps.
    expect(text.indexOf('Session control')).toBeLessThan(text.indexOf('Next steps'))
    // No board is looked for when its plugin is missing.
    expect(eng.readPaths.some(p => p.endsWith('/task-board.md'))).toBe(false)
    await ui.unmount()
  })

  // The measured pane widths (decision 13: 54, 67 and 90) and the wiring test's 62: no drawn line runs past the pane.
  for (const cols of [54, 62, 67, 90]) {
    test(`at ${cols} columns no line of the public pane runs past it (${surface})`, async ($, on) => {
      const eng = engine(on, { bare: true, alive: [100] })
      eng.files.set(`${HOME}/.claude/sessions/100.json`, JSON.stringify({ pid: 100, sessionId: SID, cwd: '/h/Projects/repo', kind: 'interactive', name: 'dash', status: 'busy', updatedAt: 1 }))
      await $.session.start(START)
      const ui = await $.ui.mount({ ...PANE, surface, props: { ...PANE.props, bodyColumns: cols } })
      await settleLong(async () => /Next steps/.test(await joined(ui)) && /Session control \(1(?:, pinned)?\)/.test(await joined(ui)))
      for (const line of await lineTexts(ui)) expect(cellWidth(line), line).toBeLessThanOrEqual(cols)
      await ui.unmount()
    })
  }

  test(`a square pressed on the first-run feed keeps the rest as they were, and Config can be ticked (${surface})`, async ($, on) => {
    const eng = engine(on, { bare: true })
    await $.session.start(START)
    const ui = await $.ui.mount({ ...PANE, surface })
    await settleLong(() => ui.find({ type: 'Button', key: 'chip:config' }))
    await ui.press({ key: 'chip:config' })
    await settleLong(async () => (await ui.find({ type: 'Button', key: 'chip:config' }))?.text?.startsWith('■') === true)
    expect(await chips(ui as never)).toEqual(['sessions ■', 'next-steps ■', 'config ■'])
    expect(eng.configSets.find(s => s.key === 'marketplace-dashboard.feed')?.value).toBe('sessions,next-steps,config')
    await ui.unmount()
  })

  // T-12-37 (decision 10): home is the marketplace the Dashboard was installed from, plus the homeMarketplaces setting.
  test(`a panel from the marketplace the Dashboard was installed from shows without asking (${surface})`, async ($, on) => {
    const eng = engine(on, { guest: true, kitContract: 4, extra: [{ name: 'marketplace-dashboard', marketplace: 'elsewhere', root: '/dash', version: '1.0.0' }], config: { 'marketplace-dashboard.marketplaces': '' } })
    void eng
    await $.session.start(START)
    const ui = await $.ui.mount({ ...PANE, surface })
    await settleLong(async () => /Guest X/.test(await joined(ui)))
    expect(await joined(ui)).not.toContain('Show panel from')
    await ui.unmount()
  })

  test(`a panel from a marketplace named in the homeMarketplaces setting shows without asking; without it, it asks (${surface})`, async ($, on) => {
    const eng = engine(on, { guest: true, kitContract: 4, config: { 'marketplace-dashboard.marketplaces': 'home-market, elsewhere' } })
    void eng
    await $.session.start(START)
    const ui = await $.ui.mount({ ...PANE, surface })
    await settleLong(async () => /Guest X/.test(await joined(ui)))
    expect(await joined(ui)).not.toContain('Show panel from')
    await ui.unmount()
  })

  test(`a panel from a marketplace that is not home still asks (${surface})`, async ($, on) => {
    engine(on, { guest: true, kitContract: 4 })
    await $.session.start(START)
    const ui = await $.ui.mount({ ...PANE, surface })
    await settleLong(async () => /Show panel from guest-x \(elsewhere\)/.test(await joined(ui)))
    expect(await joined(ui)).toContain('Show panel from guest-x (elsewhere)')
    await ui.unmount()
  })

  // T-12-44 (2026-12-12): "Show panels from these marketplaces". Every marketplace is ticked until the person unticks it.
  test(`a marketplace unticked in Show panels from these marketplaces has its panels off: no question, and an earlier Show does not bring them back (${surface})`, async ($, on) => {
    const eng = engine(on, { guest: true, kitContract: 4, config: { 'marketplace-dashboard.hiddenMarketplaces': 'elsewhere' } })
    eng.store.set('consent:guest-x@elsewhere', 'show')
    await $.session.start(START)
    const ui = await $.ui.mount({ ...PANE, surface })
    await settleLong(async () => /Not shown/.test(await joined(ui)))
    const text = await joined(ui)
    // Eval of PR 800 (MODS-2): the line says what to do, not only what is so.
    expect(text).toContain('Guest X (guest-x): its marketplace is unticked. Tick it under Show panels from these marketplaces in the Config panel to show it')
    expect(text).not.toContain('Show panel from')
    // It is a plain line: no button brings the panel back from here, the tick in the Config panel does.
    expect(await ui.find({ type: 'Button', text: /^Show$/ })).toBeUndefined()
    await ui.unmount()
  })

  // T-12-51 (2026-12-13): "a minimise button on the warnings about not shown so people can hide all the text".
  // The button reads Minimise and Expand, never Show, because a Show button on a Not shown line brings a hidden panel back.
  const UNTICKED = { guest: true, kitContract: 4, config: { 'marketplace-dashboard.hiddenMarketplaces': 'elsewhere' } } as const

  test(`the Not shown heading carries a count and a Minimise button, and the list is open to start with (${surface})`, async ($, on) => {
    engine(on, UNTICKED)
    await $.session.start(START)
    const ui = await $.ui.mount({ ...PANE, surface })
    await settleLong(async () => /Not shown/.test(await joined(ui)))
    const text = await joined(ui)
    expect(text).toMatch(/Not shown \(1\)/)
    expect(text).toContain('Guest X (guest-x): its marketplace is unticked')
    expect((await ui.find({ type: 'Button', key: 'notshown:toggle' }))?.text).toMatch(/Minimise/)
    await ui.unmount()
  })

  test(`pressing Minimise hides every reason and keeps the count, and Expand brings them back (${surface})`, async ($, on) => {
    engine(on, UNTICKED)
    await $.session.start(START)
    const ui = await $.ui.mount({ ...PANE, surface })
    await settleLong(() => ui.find({ type: 'Button', key: 'notshown:toggle' }))
    await ui.press({ key: 'notshown:toggle' })
    await settleLong(async () => !/its marketplace is unticked/.test(await joined(ui)) || undefined)
    const closed = await joined(ui)
    expect(closed).toMatch(/Not shown \(1\)/)
    expect(closed).not.toContain('Tick it under Show panels from these marketplaces')
    expect((await ui.find({ type: 'Button', key: 'notshown:toggle' }))?.text).toMatch(/Expand/)
    await ui.press({ key: 'notshown:toggle' })
    await settleLong(async () => /its marketplace is unticked/.test(await joined(ui)) || undefined)
    expect((await ui.find({ type: 'Button', key: 'notshown:toggle' }))?.text).toMatch(/Minimise/)
    await ui.unmount()
  })

  test(`the choice is kept for the next session, and a Refresh keeps it (${surface})`, async ($, on) => {
    const eng = engine(on, UNTICKED)
    await $.session.start(START)
    const ui = await $.ui.mount({ ...PANE, surface })
    await settleLong(() => ui.find({ type: 'Button', key: 'notshown:toggle' }))
    await ui.press({ key: 'notshown:toggle' })
    await settleLong(async () => eng.store.get('not-shown-minimised') === true || undefined)
    await ui.press({ key: 'Refresh:' })
    await settleLong(async () => /Not shown \(1\)/.test(await joined(ui)) || undefined)
    expect(await joined(ui)).not.toContain('its marketplace is unticked')
    await ui.unmount()
  })

  // Code review of PR 804: the fail-closed line (an unreadable settings file holds every guest panel back) is the only place that says so,
  // so a saved fold must never hide it.
  test(`a saved fold does not hide the settings-file warning, and no button is offered while it shows (${surface})`, async ($, on) => {
    const eng = engine(on, { guest: true, kitContract: 4 })
    eng.store.set('not-shown-minimised', true)
    eng.lock.listFails = true
    await $.session.start(START)
    const ui = await $.ui.mount({ ...PANE, surface })
    await settleLong(async () => /could not be read, so this panel is held back/.test(await joined(ui)) || undefined)
    expect(await ui.find({ type: 'Button', key: 'notshown:toggle' })).toBeUndefined()
    await ui.unmount()
  })

  test(`two quick presses of Minimise toggle twice, not once (${surface})`, async ($, on) => {
    engine(on, UNTICKED)
    await $.session.start(START)
    const ui = await $.ui.mount({ ...PANE, surface })
    await settleLong(() => ui.find({ type: 'Button', key: 'notshown:toggle' }))
    await Promise.all([ui.press({ key: 'notshown:toggle' }), ui.press({ key: 'notshown:toggle' })])
    await settleLong(async () => /its marketplace is unticked/.test(await joined(ui)) || undefined)
    expect((await ui.find({ type: 'Button', key: 'notshown:toggle' }))?.text).toMatch(/Minimise/)
    await ui.unmount()
  })

  // The three measured pane widths: the heading with its Minimise or Expand button fits, open and folded.
  for (const cols of [54, 67, 90]) {
    test(`at ${cols} columns the Not shown heading and its button fit the pane, open and minimised (${surface})`, async ($, on) => {
      engine(on, UNTICKED)
      await $.session.start(START)
      const ui = await $.ui.mount({ ...PANE, surface, props: { ...PANE.props, bodyColumns: cols } })
      await settleLong(() => ui.find({ type: 'Button', key: 'notshown:toggle' }))
      for (const line of await lineTexts(ui)) expect(cellWidth(line), line).toBeLessThanOrEqual(cols)
      await ui.press({ key: 'notshown:toggle' })
      await settleLong(async () => !/its marketplace is unticked/.test(await joined(ui)) || undefined)
      for (const line of await lineTexts(ui)) expect(cellWidth(line), line).toBeLessThanOrEqual(cols)
      await ui.unmount()
    })
  }

  test(`a session that starts with the choice already kept opens with the list minimised (${surface})`, async ($, on) => {
    const eng = engine(on, UNTICKED)
    eng.store.set('not-shown-minimised', true)
    await $.session.start(START)
    const ui = await $.ui.mount({ ...PANE, surface })
    await settleLong(async () => /Not shown \(1\)/.test(await joined(ui)) || undefined)
    expect(await joined(ui)).not.toContain('its marketplace is unticked')
    expect((await ui.find({ type: 'Button', key: 'notshown:toggle' }))?.text).toMatch(/Expand/)
    await ui.unmount()
  })

  test(`with nothing unticked every marketplace is ticked, so a panel from another marketplace asks as before (${surface})`, async ($, on) => {
    engine(on, { guest: true, kitContract: 4 })
    await $.session.start(START)
    const ui = await $.ui.mount({ ...PANE, surface })
    await settleLong(async () => /Show panel from guest-x \(elsewhere\)/.test(await joined(ui)))
    expect(await joined(ui)).not.toContain('its marketplace is unticked')
    await ui.unmount()
  })

  // Eval of PR 800 (SEC-F1): a settings file that cannot be read must not bring back a panel the person unticked. Every guest panel is
  // held back, and the line under Not shown says why and what to do.
  test(`an unreadable settings file holds every guest panel back and says so, instead of showing what may have been unticked (${surface})`, async ($, on) => {
    const eng = engine(on, { guest: true, kitContract: 4 })
    eng.store.set('consent:guest-x@elsewhere', 'show')
    eng.lock.listFails = true
    await $.session.start(START)
    const ui = await $.ui.mount({ ...PANE, surface })
    await settleLong(async () => /Not shown/.test(await joined(ui)))
    const text = await joined(ui)
    expect(text).toContain("Guest X (guest-x): the file that holds Show panels from these marketplaces could not be read, so this panel is held back. Fix the Dashboard's settings.json and press Refresh")
    expect(text).not.toContain('Show panel from')
    expect(await ui.find({ type: 'Button', text: /^Show$/ })).toBeUndefined()
    await ui.unmount()
  })

  test(`the Config panel draws one tick per marketplace, all ticked, and unticking one keeps the others and is saved as the unticked list (${surface})`, async ($, on) => {
    const eng = engine(on, { guest: true, kitContract: 4, config: { 'marketplace-dashboard.feed': 'all' } })
    await $.session.start(START)
    const ui = await $.ui.mount({ ...PANE, surface })
    await settleLong(() => ui.find({ type: 'Button', key: 'config:open' }))
    await ui.press({ key: 'config:open' })
    await settleLong(() => ui.find({ type: 'Button', key: 'config:pick:marketplace-dashboard.hiddenMarketplaces:elsewhere' }))
    expect(await joinedAll(ui)).toContain('Show panels from these marketplaces')
    expect((await ui.find({ type: 'Button', key: 'config:pick:marketplace-dashboard.hiddenMarketplaces:elsewhere' }))?.text).toContain('■')
    await ui.press({ key: 'config:pick:marketplace-dashboard.hiddenMarketplaces:elsewhere' })
    await settleLong(async () => eng.configSets.some(c => c.key === 'marketplace-dashboard.hiddenMarketplaces') || undefined)
    expect(eng.configSets.at(-1)).toEqual({ key: 'marketplace-dashboard.hiddenMarketplaces', value: ['elsewhere'] })
    await settleLong(async () => (await ui.find({ type: 'Button', key: 'config:pick:marketplace-dashboard.hiddenMarketplaces:elsewhere' }))?.text?.includes('□') || undefined)
    // Ticking it again leaves nothing unticked.
    await ui.press({ key: 'config:pick:marketplace-dashboard.hiddenMarketplaces:elsewhere' })
    await settleLong(async () => eng.configSets.length > 1)
    expect(eng.configSets.at(-1)).toEqual({ key: 'marketplace-dashboard.hiddenMarketplaces', value: [] })
    await ui.unmount()
  })

  // Item 2: with mod-kit missing, the install line names the marketplace from the install record.
  test(`with mod-kit missing the install line names the Dashboard's install marketplace (${surface})`, async ($, on) => {
    const eng = engine(on, { noKit: true })
    eng.files.set(`${HOME}/.claude/plugins/installed_plugins.json`, JSON.stringify({ version: 2, plugins: { 'marketplace-dashboard@made-up-home': [{ installPath: '/c/made-up-home/marketplace-dashboard/0.47.1', version: '0.47.1' }] } }))
    await $.session.start(START)
    const ui = await $.ui.mount({ ...PANE, surface })
    await settleLong(async () => /mod-kit is not loaded/.test(await joined(ui)))
    expect(await joined(ui)).toContain('/plugin install mod-kit@made-up-home')
    await ui.unmount()
  })

}

// Panel contract 6: a guest declares its settings in panel.json. The Config panel lists them under the plugin, edits them in place and
// writes them to the Dashboard's settings file only (never through Claude Code's /config), the old userConfig values are carried over
// once, and a guest on an older contract keeps its userConfig rows.
const GUEST6_DECL = JSON.stringify({
  id: 'gx', title: 'Guest X', contractVersion: 6, requiredState: [], sourceMarketplace: 'elsewhere',
  settings: [
    { key: 'liveChecks', title: 'Live checks', type: 'boolean', default: true, description: 'Run git and gh.' },
    { key: 'planSort', title: 'Order', type: 'choice', choices: ['created', 'edited'], default: 'created' },
    { key: 'board', title: 'Board', type: 'choice', choices: ['newest', 'this-repo'], default: 'newest' },
    { key: 'limit', title: 'Limit', type: 'choice', choices: ['4', '8', '16'], default: '8' },
    { key: 'lanes', title: 'Lanes', type: 'multichoice', choices: ['a', 'b', 'c'], default: ['a'] },
  ],
})
const STALE_ROW = { key: 'guest-x.liveChecks', label: 'Stale twin', kind: 'text', value: 'on' }
for (const surface of SURFACES) {
  const START = { cwd: '/', surface, isInteractive: true } as const
  const guest6 = (on: On, opts: { kitContract?: number; decl?: string; configRows?: { key: string; label: string; kind: string; value: unknown }[]; claude?: string } = {}) => {
    const eng = engine(on, { guest: true, kitContract: opts.kitContract ?? 6, config: { 'marketplace-dashboard.feed': 'all' }, ...(opts.configRows ? { configRows: opts.configRows } : {}) })
    eng.files.set(`${GUEST_ROOT}/panel.json`, opts.decl ?? GUEST6_DECL)
    eng.store.set('consent:guest-x@elsewhere', 'show')
    if (opts.claude) eng.files.set(`${HOME}/.claude/settings.json`, opts.claude)
    return eng
  }
  const openConfig = async ($: Parameters<TestBody>[0], key: string) => {
    await $.session.start(START)
    const ui = await $.ui.mount({ ...PANE, surface })
    await settleLong(() => ui.find({ type: 'Button', key: 'config:open' }))
    await ui.press({ key: 'config:open' })
    await settleLong(() => ui.find({ type: 'Button', key }))
    return ui
  }

  test(`a guest's declared settings are listed under its plugin and edited in place, and only in the Dashboard's file (${surface})`, async ($, on) => {
    const eng = guest6(on, { configRows: [STALE_ROW] })
    const ui = await openConfig($, 'config:set:guest-x.liveChecks')
    const text = await joinedAll(ui)
    for (const shown of ['guest-x', 'Live checks', 'Order']) expect(text, shown).toContain(shown)
    expect(text).not.toContain('Stale twin')
    expect((await ui.find({ type: 'Button', key: 'config:set:guest-x.liveChecks' }))?.text).toBe('on')
    expect((await ui.find({ type: 'Button', key: 'config:set:guest-x.planSort' }))?.text).toBe('created')
    // No setting is free text: a number is a choice of steps, a list is ticks, and there is no field for a guest's setting.
    expect((await ui.find({ type: 'Button', key: 'config:set:guest-x.board' }))?.text).toBe('newest')
    expect((await ui.find({ type: 'Button', key: 'config:set:guest-x.limit' }))?.text).toBe('8')
    expect((await ui.findAll({ type: 'Input' })).filter(i => String(i.key).includes('guest-x.'))).toEqual([])
    expect((await ui.find({ type: 'Button', key: 'config:pick:guest-x.lanes:a' }))?.text).toBe('\u25a0 a')
    expect((await ui.find({ type: 'Button', key: 'config:pick:guest-x.lanes:b' }))?.text).toBe('\u25a1 b')
    await ui.press({ key: 'config:set:guest-x.liveChecks' })
    expect(eng.configSets.at(-1)).toEqual({ key: 'guest-x.liveChecks', value: false })
    await settleLong(async () => (await ui.find({ type: 'Button', key: 'config:set:guest-x.liveChecks' }))?.text === 'off' || undefined)
    await ui.press({ key: 'config:set:guest-x.planSort' })
    expect(eng.configSets.at(-1)).toEqual({ key: 'guest-x.planSort', value: 'edited' })
    await ui.press({ key: 'config:set:guest-x.board' })
    expect(eng.configSets.at(-1)).toEqual({ key: 'guest-x.board', value: 'this-repo' })
    await ui.press({ key: 'config:set:guest-x.limit' })
    expect(eng.configSets.at(-1)).toEqual({ key: 'guest-x.limit', value: '16' })
    // Ticks: lane b is ticked beside a, then a is taken out.
    await ui.press({ key: 'config:pick:guest-x.lanes:b' })
    expect(eng.configSets.at(-1)).toEqual({ key: 'guest-x.lanes', value: ['a', 'b'] })
    await settleLong(async () => (await ui.find({ type: 'Button', key: 'config:pick:guest-x.lanes:b' }))?.text === '\u25a0 b' || undefined)
    await ui.press({ key: 'config:pick:guest-x.lanes:a' })
    expect(eng.configSets.at(-1)).toEqual({ key: 'guest-x.lanes', value: ['b'] })
    expect(eng.configApi).toEqual([])
    // (The stub's file keeps every value as text, so the earlier ones come back as text: what matters is each key is in the one file.)
    const written = JSON.parse(eng.settingsWrites.at(-1) ?? '{}').values
    expect(Object.keys(written)).toEqual(expect.arrayContaining(['guest-x.liveChecks', 'guest-x.planSort', 'guest-x.board', 'guest-x.limit', 'guest-x.lanes']))
    expect(written['guest-x.lanes']).toEqual(['b'])
    await ui.unmount()
  })

  test(`the old userConfig values are carried over once at session start and shown in the Config panel (${surface})`, async ($, on) => {
    const eng = guest6(on, { claude: JSON.stringify({ pluginConfigs: { 'guest-x@elsewhere': { options: { liveChecks: 'off', planSort: 'edited', board: '~/Projects/x/task-board.md', limit: '16' } } } }) })
    const ui = await openConfig($, 'config:set:guest-x.liveChecks')
    await settleLong(async () => (await ui.find({ type: 'Button', key: 'config:set:guest-x.liveChecks' }))?.text === 'off' || undefined)
    expect((await ui.find({ type: 'Button', key: 'config:set:guest-x.planSort' }))?.text).toBe('edited')
    expect((await ui.find({ type: 'Button', key: 'config:set:guest-x.limit' }))?.text).toBe('16')
    // An old typed path is not one of the choices: the board is on its default, and a toast says so once.
    expect((await ui.find({ type: 'Button', key: 'config:set:guest-x.board' }))?.text).toBe('newest')
    expect(eng.toasts.filter(t => t.includes('the old Board value'))).toEqual(['guest-x: the old Board value "~/Projects/x/task-board.md" is not one of the choices, so it is set to newest'])
    expect(eng.migratedGuests).toEqual(['guest-x'])
    expect(eng.configApi).toEqual([])
    await ui.unmount()
  })

  test(`a marketplace added to Claude Code with nothing installed from it is offered as a tick under Marketplaces to read and trust (${surface})`, async ($, on) => {
    // 2026-12-11: the list was only the marketplaces an installed plugin came from, so this one could not be ticked.
    const eng = guest6(on)
    eng.files.set(`${HOME}/.claude/plugins/known_marketplaces.json`, JSON.stringify({ 'only-added': { source: { source: 'github', repo: 'o/only-added' } } }))
    const ui = await openConfig($, 'config:set:guest-x.liveChecks')
    await settleLong(() => ui.find({ type: 'Button', key: 'config:pick:marketplace-dashboard.marketplaces:only-added' }))
    const tick = await ui.find({ type: 'Button', key: 'config:pick:marketplace-dashboard.marketplaces:only-added' })
    expect(tick, 'the tick for a marketplace with nothing installed').toBeDefined()
    expect(await joinedAll(ui)).toContain('only-added')
    await ui.unmount()
  })

  test(`a guest on contract 5 keeps its userConfig rows, shown as before (${surface})`, async ($, on) => {
    const old = JSON.stringify({ id: 'gx', title: 'Guest X', contractVersion: 5, requiredState: [], sourceMarketplace: 'elsewhere' })
    const eng = guest6(on, { decl: old, configRows: [{ key: 'guest-x.legacy', label: 'Legacy switch', kind: 'boolean', value: true }] })
    const ui = await openConfig($, 'config:set:guest-x.legacy')
    expect(await joinedAll(ui)).toContain('Legacy switch')
    await ui.press({ key: 'config:set:guest-x.legacy' })
    expect(eng.configApi).toEqual(['guest-x.legacy'])
    expect(eng.migratedGuests).toEqual([])
    await ui.unmount()
  })

  test(`a kit too old for contract 6 says the plugin runs on its defaults, and its settings are not listed (${surface})`, async ($, on) => {
    const eng = guest6(on, { kitContract: 5 })
    await $.session.start(START)
    const ui = await $.ui.mount({ ...PANE, surface })
    await settleLong(() => ui.find({ type: 'Text', text: /needs panel contract 6/ }))
    expect(await joined(ui)).toContain('needs panel contract 6, mod-kit has 5. The plugin runs on its default settings until then.')
    await ui.press({ key: 'config:open' })
    await settleLong(() => ui.find({ type: 'Button', key: 'config:set:marketplace-dashboard.theme' }))
    expect(await ui.find({ type: 'Button', key: 'config:set:guest-x.liveChecks' })).toBeUndefined()
    expect(eng.migratedGuests).toEqual([])
    await ui.unmount()
  })
}

// 2026-12-10: an info mark in the gutter of every setting row. The engine documents no hover for a pane, so the mark is pressed:
// it opens a plain block under its row (what it does, when it takes effect), one at a time, and a second press closes it.
for (const surface of SURFACES) {
  const START = { cwd: '/', surface, isInteractive: true } as const
  for (const cols of [54, 90, 150]) {
    test(`every setting row has an info mark that opens its details and when it takes effect, one at a time, at ${cols} columns (${surface})`, async ($, on) => {
      engine(on, { config: { 'marketplace-dashboard.feed': 'all' }, configRows: CONFIG_ROWS })
      await $.session.start(START)
      const ui = await $.ui.mount({ ...PANE, surface, props: { ...PANE.props, bodyColumns: cols } })
      await settleLong(() => ui.find({ type: 'Button', key: 'config:open' }))
      await ui.press({ key: 'config:open' })
      await settleLong(() => ui.find({ type: 'Button', key: 'config:set:mod-kit.openOnStart' }))
      const marks = (await ui.findAll({ type: 'Button' })).map(b => String(b.key ?? '')).filter(k => k.startsWith('config:info:'))
      for (const key of ['mod-kit.openOnStart', 'marketplace-dashboard.theme', 'marketplace-dashboard.marketplaces', 'jira.site', 'jira.limit', 'cc-plugin-easel.charts']) expect(marks, key).toContain(`config:info:${key}`)
      // A mark for every setting row there is: one per setting button or field.
      const rowKeys = (await ui.findAll({ type: 'Button' })).map(b => String(b.key ?? '')).filter(k => k.startsWith('config:set:')).map(k => k.replace('config:set:', ''))
      for (const key of rowKeys) expect(marks, key).toContain(`config:info:${key}`)
      expect((await ui.find({ type: 'Button', key: 'config:info:mod-kit.openOnStart' }))?.text).toBe('i')
      expect(await joinedAll(ui)).not.toContain('When it takes effect')
      await ui.press({ key: 'config:info:mod-kit.openOnStart' })
      await settleLong(async () => /When it takes effect: next session/.test(await joinedAll(ui)) || undefined)
      expect(await joinedAll(ui)).toContain('Opens the Mod check pane and runs its checks as each session starts')
      // One at a time: opening another closes it. A mod that says nothing is shown as saying nothing.
      await ui.press({ key: 'config:info:jira.site' })
      await settleLong(async () => /not stated by the plugin/.test(await joinedAll(ui)) || undefined)
      const text = await joinedAll(ui)
      expect(text).toContain('The Site setting of jira. It gives no further detail.')
      expect(text).not.toContain('When it takes effect: next session')
      expect(text.split('When it takes effect').length - 1).toBe(1)
      for (const t of await ui.findAll({ type: 'Text' })) expect((t.text ?? '').length, t.text).toBeLessThanOrEqual(cols)
      await ui.press({ key: 'config:info:jira.site' })
      await settleLong(async () => !/When it takes effect/.test(await joinedAll(ui)) || undefined)
      await ui.unmount()
    })
  }
}

// 2026-12-10: the top block's all button flips. Every square on reads Turn all off and a press turns them all off; any other
// state (some, one, none) reads Turn all on and a press turns them all on. With every square off the squares are still drawn.
for (const surface of SURFACES) {
  const START = { cwd: '/', surface, isInteractive: true } as const
  const label = async (ui: { find: (q: { type: 'Button'; key: string }) => Promise<{ text?: string } | undefined> }) => (await ui.find({ type: 'Button', key: 'nav:all' }))?.text
  for (const cols of [54, 90, 150]) {
    test(`the all button flips between Turn all on and Turn all off, and a pane with none on can still turn one back, at ${cols} columns (${surface})`, async ($, on) => {
      engine(on, { config: { 'marketplace-dashboard.feed': 'sessions,next-steps' } })
      await $.session.start(START)
      const ui = await $.ui.mount({ ...PANE, surface, props: { ...PANE.props, bodyColumns: cols } })
      // The narrow pane folds the squares behind Choose.
      const unfold = async () => {
        if (cols < 67 && !(await ui.find({ type: 'Button', key: 'nav:all' }))) await ui.press({ key: 'picks:toggle' })
      }
      await settleLong(() => ui.find({ type: 'Button', key: cols < 67 ? 'picks:toggle' : 'nav:all' }))
      await unfold()
      await settleLong(() => ui.find({ type: 'Button', key: 'nav:all' }))
      // Some on (two of the squares): turn all on.
      expect(await label(ui)).toBe('Turn all on')
      await ui.press({ key: 'nav:all' })
      await settleLong(async () => (await label(ui)) === 'Turn all off' || undefined)
      // Every square on: the label flips and a press turns them all off.
      await ui.press({ key: 'nav:all' })
      await settleLong(async () => (await label(ui)) === 'Turn all on' || undefined)
      const squares = (await ui.findAll({ type: 'Button' })).filter(b => String(b.key ?? '').startsWith('chip:'))
      expect(squares.length).toBeGreaterThan(0)
      expect(squares.every(b => String(b.text).startsWith('□'))).toBe(true)
      // None on: the squares are still there, and one can be turned back.
      await ui.press({ key: 'chip:sessions' })
      await settleLong(async () => String((await ui.find({ type: 'Button', key: 'chip:sessions' }))?.text).startsWith('■') || undefined)
      expect(await label(ui)).toBe('Turn all on')
      // The label never changes where the squares sit: no line of the pane is wider than it.
      for (const t of await ui.findAll({ type: 'Text' })) expect((t.text ?? '').length).toBeLessThanOrEqual(cols)
      await ui.unmount()
    })
  }
}
