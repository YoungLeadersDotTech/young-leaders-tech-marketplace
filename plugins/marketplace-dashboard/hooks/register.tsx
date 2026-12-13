import { atom, read, update } from 'claude-code'
import type { EngineInterface, Register } from 'claude-code'

import type { ConfigListState, Consents, DashboardRow, DecisionState, DashboardStatus, FullChecks, MessagesState, Nav, OpenStates, PaneState, SessionListState, ReloadAllState, RenameState } from '../types'
import { RUNNER_VERSION, cacheKey, checkHash, fnv1a, needsRun, readCheckOutput } from './full-check'
import type { CachedCheck } from './full-check'
import { consentKey, decide, homeMarketplaces, installMarketplace } from './consent'
import type { Answer } from './consent'
import { plainReadWhy, readPanelFiles } from './panel-files'
import { DEFAULT_STICKY, HOST_CONTRACT, rowHang, yieldedBuiltins, copiesNote, panelKey, isBlankLine, isIdleRow, isIdleText, orderPanels, panelHeading, plainNote, slotKey, swapRow, panelRows, rowLines, safeText, oneCopyEach, verifyGuests, viewUnchanged, withoutHostPanels } from './host-logic'
import { decisionPath, decisionView, isFresh, parseDecisionFile } from './decision'
import type { Decision } from './decision'
import { creditCommand, creditTool, creditTouch, noteUse, stampCredits } from './activity'
import type { ToolActivity } from './activity'
import { OVERRIDE_PATH, effectiveOrder, excludeText, orderFileText, overrideText, parseOrderFile, parseOverride, pinTarget, pinsFooter, setPin, sharedSettings } from './order-settings'
import type { Effective, Override, Shared } from './order-settings'
import type { Check, PanelDecl, Registered, Slot } from './host-logic'
import { copyAndTell, statusBadge } from './copy'
import { openPane, statusText } from './pane-shell'
import { windowRows } from './tree-list'
import { dashboardHome, fallbackSummary } from './home'
import { countCall, learnAgentTypes, loadedAtOf, makeSnapshot, parseSnapshot, snapshotPath, staleFiles } from './snapshot'
import type { AgentTypes } from './snapshot'
import { MARKS, palette } from './theme'
import { INDENT, buttonWidth, cellWidth, clipCells, pad, wrapHang } from './layout'
import { isStyled, labelRuns, splitRuns, type Run } from './runs'
import { MARKETPLACE_OK, marketplaceChoices, type Step, PANEL_ID as NEXT_STEPS_ID, TITLE as NEXT_STEPS_TITLE, chooseMarketplaces, configDirOf, fetchDue, ghArgv, ghProblem, keepEnv, manifestPlugins, marketplaceFolder, marketplaceHosts, noStepsView, recordedRepo, type SeenEnv, repoParts, nextStepsBroken, nextStepsView, parseApprovalPrs, parseCopyPrefixes, parseStepsCounted, pendingPrs, stepNames, withoutUnticked } from './next-steps'
import type { Pr, PrCheck } from './next-steps'
import { manifestVersion, updateNotice } from './versions'
import { sessionsHeading } from './attention'
import { BRAND_LINKS, BRAND_TITLE } from './brand'
import { clipMiddle } from './tree-list'
import { NEXT_STEPS_HINT, PICKS_FOLD_BELOW, SESSIONS_TABLE_HELP, VIEW_HELP, foldedToggleRows, packButtons, picksLine, picksOrder, toggleRows, SESSIONS_EMPTY, hugSelection } from './design'
import type { ToggleSlot } from './design'
import { folderTabPlan, PROCS_ARGV, RELOAD_TEXT, TMUX_CLIENTS_ARGV, TMUX_PANE_IDS_ARGV, TMUX_PANES_ARGV, appOf, canReload, tmuxTitleArgvs, openPlan, openResult, openTabLabel, parsePaneIds, parseProcs, parseTmuxClients, parseTmuxPanes, parseTmuxWindowPanes, parseTmuxWindows, pickTerminal, settingNote, TMUX_WINDOWS_ARGV, reloadAsk as reloadAskText, reloadPlan, reloadResult, screenReadable, whereOf, withSelectNote, TYPING_OFF_ALL, TYPING_OFF_COPIED, TYPING_OFF_NO_TAB, TYPING_OFF_ONE, SCREEN_BUSY, loosePath, looseScreenCleanup, idFindArgv, idReadArgv, idTitlesArgv, idTypeArgv, parseFound, parseScreenFile, parseTitles, screenFileArgv, screenFileCleanup, ttyTitleArgv } from './open-session'
import type { ReloadPlan, ReloadTarget, RunEnd } from './open-session'
import { LEFT_WITH_TEXT, NOT_FOUND, REASON, RELOAD_ALL_NOBODY, RELOAD_ALL_NONE, RELOAD_ALL_NO_SELF, SUGGESTION_NOTE, boxHoldsExactly, boxHoldsExactlyNoCursor, classifyScreen, parseTmuxRead, readerFor, reloadAllAsk, reloadAllTally, reloadAllTarget, verdictOf } from './reload-all'
import { appName, unreadableWhy } from './terminals'
import type { Cursor, Reader, Screen } from './reload-all'
import { capControl, treeWindowSize } from './list-cap'
import { BEHIND_KEY, MARK_W, SESSIONS_SHOWN, isRecordFile, parsePs, parsePsStarts, parsePsTty, parseSessionRecord, psArgv, reusedPids, sessionLine, sidebarSessions, sessionTable, sessionsShown, tidyName } from './sessions'
import type { SessionRecord } from './sessions'
import { ALL_LAYOUT_LABEL, DEFAULT_NAV, FIXED, allLabel, allOn, chipKeys, hideAll, isOn, navFromConfig, navToConfig, normaliseNav, setMode, showAll, toggleChip, visibleKeys } from './nav'
import { SET_ELSEWHERE, configGroups, emptyListNote, infoLines, isStepped, labelPad, nextValue, parseSetting, valueText, type CfgRow } from './config-panel'
import { isOwnKey } from './settings'
import { listSettings, readHiddenMarketplaces, readLegacyNextSteps, writeSetting } from './settings-store'
import { guestDeclsOf, guestKeys } from './guest-settings'
import type { GuestDecl, Sources } from './guest-settings'
import { migrateGuests, readGuestRows, writeGuestSetting } from './guest-store'
import type { SettingsIO } from './settings-store'
import { behindIsSelf, behindMark, installedCopies, mergeSeen, needsReload, parseSeen, reloadText, seenCopies } from './reload-marks'
import type { InstalledCopy } from './reload-marks'
import { linkArgv, openActionArgv, openAllowed, openView, pressTreeNode, revealNode } from './tree-host'
import type { TreeState } from './tree-host'
import { splitRow, treeRowsOf, viewOf } from './tree-contract'
import type { TreeNode } from './tree-contract'
import { MESSAGE_COMMAND, framedMessage, parseMessageArgs, parseReply, replyLine, resolveTarget } from './messages'
import { parseSuggestion, pendingText, titlesPaths } from './rename'
import { knownNames, maskSessions, notSentProblem, redactFrom, redactReply, redactText, renameChoiceLabel, renameSuggestedToast, renamedToast } from './redact'

// The marketplace-dashboard host pane (T-03-03): one pane where any installed plugin's panel appears, checked
// against the panel contract (the mod-panel and mod-view schemas).
//
// Guests send plain data through mod-kit's $.modKit noun; the host draws every
// view the same way. Draw first: the pane opens with a "checking" line before
// any plugin is read, then fills in.

const PANE = 'marketplace-dashboard'
const TITLE = 'Dashboard'
const CHECKING = 'checking installed plugins for panels'

const rows = atom({ plugin: 'marketplace-dashboard', key: 'rows' } as const, [] as DashboardRow[], {
  shape: 'rows-2',
})
const status = atom({ plugin: 'marketplace-dashboard', key: 'status' } as const, {
  checking: false,
  kitMissing: '',
  checkedAt: 0,
} as DashboardStatus)

// Full-check results by `<plugin>:<id>`, filled in the background after the
// pane has drawn (T-03-04).
const fullChecks = atom({ plugin: 'marketplace-dashboard', key: 'fullChecks' } as const, {} as FullChecks, {
  shape: 'full-checks-2',
})

// Each panel's install marketplace, by plugin, and the stored consent answers
// by consentKey, read from $.store at refresh so a press redraws at once.
const marketplaces = atom({ plugin: 'marketplace-dashboard', key: 'marketplaces' } as const, {} as Record<string, string | null>, {
  shape: 'marketplaces-1',
})
const consents = atom({ plugin: 'marketplace-dashboard', key: 'consents' } as const, {} as Consents, { shape: 'consents-1' })

// Whether the Dashboard pane is open and placed (T-06-02, D-07): a guest cannot
// list another plugin's panes, so a slow guest reads this to work only while it is.
// Read from the engine's record when the pane opens and at each turn's end, so a
// close shows by the next turn (a guest does its slow work at a turn's end too).
const pane = atom({ plugin: 'marketplace-dashboard', key: 'pane' } as const, { open: false } as PaneState, { shape: 'pane-1' })
// The Decision panel (0.13.0): the decision file another plugin's hook writes while
// a question box is open. Read-only; the atom only makes the pane redraw when the
// file's content changes, the render reads the file itself.
const decisionAtom = atom({ plugin: 'marketplace-dashboard', key: 'decision' } as const, { current: null } as DecisionState, { shape: 'decision-1' })
// Best effort, never throws: a missing, unreadable, stale, malformed or foreign file is no decision.
let decisionCache: { text: string; sid: string; value: Decision | undefined } | undefined
async function readDecision($: EngineInterface): Promise<Decision | null> {
  try {
    const sid = await $.session.id()
    // The writer's base ignores CLAUDE_CONFIG_DIR, so this does too.
    const base = dashboardHome({ override: await $.env.get('MARKETPLACE_DASHBOARD_HOME'), home: await $.env.get('HOME') })
    const path = decisionPath(base, sid)
    if (!path) return null
    const text = String(await $.fs.read(path))
    // An unchanged file is not parsed again on every draw; its age is checked each time.
    if (!decisionCache || decisionCache.text !== text || decisionCache.sid !== sid) decisionCache = { text, sid, value: parseDecisionFile(text, sid) }
    const found = decisionCache.value
    return found && isFresh(found, Date.now()) ? found : null
  } catch {
    return null
  }
}
async function loadDecision($: EngineInterface): Promise<Decision | null> {
  const found = await readDecision($)
  try {
    const before = (await read($, decisionAtom)).current
    if (JSON.stringify(before) !== JSON.stringify(found)) await update($, decisionAtom, () => ({ current: found }))
  } catch {
    // The pane still draws from its own read.
  }
  return found
}
// Open means placed, not shown (T-B154-04, MOD-203): `isShown` is only the pane in front, so a Dashboard docked below
// the chat or behind another plugin's tab would read as closed while it is drawn. `isPlaced` is false only while it waits
// undrawn on a terminal too narrow for an unrequested pane.
async function syncPane($: EngineInterface) {
  const open = (await $.ui.panes().catch(() => [])).some(p => p.id === PANE && p.isPlaced)
  if ((await read($, pane)).open !== open) await update($, pane, () => ({ open }))
}
// What the pane shows (2026-11-28): a feed of the squares switched on, or one thing at a time. Kept
// in $.store, so a new session opens on the same view. The live sessions follow.
const nav = atom({ plugin: 'marketplace-dashboard', key: 'nav' } as const, DEFAULT_NAV as Nav, { shape: 'nav-1' })
const sessionList = atom({ plugin: 'marketplace-dashboard', key: 'sessionList' } as const, { loaded: false, sessions: [], sessionsNote: '', loadedAt: 0 } as SessionListState, { shape: 'session-list-1' })
const messages = atom({ plugin: 'marketplace-dashboard', key: 'messages' } as const, { sent: {}, replies: {} } as MessagesState, { shape: 'messages-1' })
const rename = atom({ plugin: 'marketplace-dashboard', key: 'rename' } as const, null as RenameState, { shape: 'rename-1' })
// The session whose row was pressed: its Message and Open buttons show under it. '' for none.
const sessionPick = atom({ plugin: 'marketplace-dashboard', key: 'sessionPick' } as const, '' as string, { shape: 'session-pick-1' })
// What the last Open press on each session came to, drawn under its row: opening, opened, none, refused.
const openState = atom({ plugin: 'marketplace-dashboard', key: 'openState' } as const, {} as OpenStates, { shape: 'open-state-1' })
// Presses still waiting on osascript (up to 60 s the first time, behind the Automation prompt). A reload
// forgets them, which only lets one more press through.
const opening = new Set<string>()
// The session whose Reload plugins press waits for its confirm (Type it or Cancel): a draft in that
// session's prompt box would be sent with the text, and the person pressing cannot see it (code review 0.12.0).
const reloadAsk = atom({ plugin: 'marketplace-dashboard', key: 'reloadAsk' } as const, '' as string, { shape: 'reload-ask-1' })
// Reload all (T-12-20): the screens read, the confirm and what each session came to. Shape moves with ReloadAllState.
const reloadAll = atom({ plugin: 'marketplace-dashboard', key: 'reloadAll' } as const, { stage: '', rows: [] } as ReloadAllState, { shape: 'reload-all-2' })
const reloadAllIdle = (): ReloadAllState => ({ stage: '', rows: [] })
// One check or one run of Reload all at a time: a second press while one is going does nothing.
let reloadAllBusy = false
const OPEN_TIMEOUT_MS = 60_000
// The Config panel (T-12-12): open or not, and the rows last read from $.config.list.
// Every installed mod's rows, Claude Code's own built-in mods included, but not the engine's and no secret-looking key
// (configGroups). A text or number value is kept as the text its field holds, so it can be typed over.
const configOpen = atom({ plugin: 'marketplace-dashboard', key: 'configOpen' } as const, false as boolean, { shape: 'config-open-1' })
const configRows = atom({ plugin: 'marketplace-dashboard', key: 'configRows' } as const, { rows: [], failed: false } as ConfigListState, { shape: 'config-rows-4' })
// A changed or refused value bumps its field's counter, so the field is drawn afresh and does not keep the text typed into it.
const configNonce = atom({ plugin: 'marketplace-dashboard', key: 'configNonce' } as const, {} as Record<string, number>, { shape: 'config-nonce-1' })
// The setting whose info block is open, by key (2026-12-10): one at a time, '' when none. The engine has no hover for a pane, so the
// info mark is pressed to open and to close it.
const configInfo = atom({ plugin: 'marketplace-dashboard', key: 'configInfo' } as const, '' as string, { shape: 'config-info-1' })
const configSetting = new Set<string>()
// The newest load wins: an older read that finishes last must not write its older snapshot over a newer one.
let configLoadGen = 0
// quiet: a reload nobody asked for (a setting written elsewhere) leaves the panel as it was when the read fails.
async function loadConfig($: EngineInterface, quiet = false) {
  const gen = ++configLoadGen
  // The Dashboard's and mod-kit's own rows come from their file, every other installed mod's from Claude Code's rows (a row for
  // one of the own keys there would be a stale twin, so it is dropped). Own rows that cannot be read fail the panel; Claude
  // Code's rows failing leave the own ones.
  let own: Awaited<ReturnType<typeof ownRows>>
  try {
    own = [...(await ownRows($)), ...(await readGuestRows(settingsIO($), guestDecls, guestSources()))]
  } catch {
    if (!quiet && gen === configLoadGen) await update($, configRows, () => ({ rows: [], failed: true }))
    return
  }
  const rest = await Promise.resolve($.config.list()).catch(() => [])
  if (gen !== configLoadGen) return
  // A guest that declares a setting in panel.json (contract 6) is shown from its declaration; a stale Claude Code row of the same key is dropped.
  const declaredKeys = guestKeys(guestDecls)
  const rows = [...own, ...rest.filter(r => !isOwnKey(r.key) && !declaredKeys.has(r.key))]
  const text = (v: unknown): string | undefined => (typeof v === 'string' && v.trim() !== '' ? v : undefined)
  const kept = configGroups(rows.map(r => {
    const x = r as { description?: unknown; details?: unknown; takesEffect?: unknown }
    return { key: r.key, label: r.label, kind: r.kind, value: r.value, ...(r.options ? { options: r.options } : {}), ...((r as { ordered?: boolean }).ordered ? { ordered: true } : {}), provider: { plugin: r.provider?.plugin ?? '' }, isLocked: r.isLocked, ...(text(x.description) ? { description: text(x.description) } : {}), ...(text(x.details) ? { details: text(x.details) } : {}), ...(text(x.takesEffect) ? { takesEffect: text(x.takesEffect) } : {}) }
  })).flatMap(g => g.rows)
  const stored = (r: CfgRow) => (r.kind === 'boolean' ? r.value === true : Array.isArray(r.value) ? r.value.join(',') : String(r.value ?? ''))
  // A field whose stored value changed (a Pin press, a save that tidied the text) is drawn afresh: an Input keeps its own text.
  const before = new Map((await read($, configRows)).rows.map(r => [r.key, r.value]))
  if (gen !== configLoadGen) return
  const changed = kept.filter(r => before.has(r.key) && before.get(r.key) !== stored(r)).map(r => r.key)
  if (changed.length > 0) await update($, configNonce, n => ({ ...n, ...Object.fromEntries(changed.map(k => [k, (n[k] ?? 0) + 1])) }))
  await update($, configRows, () => ({ failed: false, rows: kept.map(r => ({
    key: r.key, label: r.label, kind: r.kind, value: stored(r),
    ...((r.kind === 'choice' || r.kind === 'multichoice') && r.options ? { options: [...r.options] } : {}),
    ...(r.ordered ? { ordered: true } : {}),
    // A list-valued setting cannot round trip through one text field, so it is shown and not edited here.
    plugin: r.provider?.plugin ?? '', isLocked: Boolean(r.isLocked) || (Array.isArray(r.value) && r.kind !== 'multichoice'),
    ...(r.description ? { description: r.description } : {}), ...(r.details ? { details: r.details } : {}), ...(r.takesEffect ? { takesEffect: r.takesEffect } : {}),
  })) }))
}
// Writes a setting: the Dashboard's and mod-kit's own into their file (Pane colours is one value both read), a guest's declared
// settings (contract 6) into the same file under <plugin>.<key>, any other mod's through Claude Code.
async function writeConfig($: EngineInterface, key: string, value: boolean | string | number | string[]): Promise<{ deny?: string }> {
  if (isOwnKey(key)) return saveSetting($, key, value)
  if (guestKeys(guestDecls).has(key)) {
    const res = await writeGuestSetting(settingsIO($), guestDecls, key, value, guestSources())
    if (!res.deny && (await read($, configOpen))) void loadConfig($, true).catch(() => undefined)
    return res
  }
  const res = await $.config.set({ key, value } as never).catch((err: unknown) => ({ deny: err instanceof Error ? err.message : 'could not change it' }))
  return res.deny ? { deny: res.deny } : {}
}
// One set per row at a time, and the next value read from the stored row, so two quick presses step twice.
async function setConfig($: EngineInterface, key: string) {
  if (configSetting.has(key)) return
  configSetting.add(key)
  try {
    const row = (await read($, configRows)).rows.find(r => r.key === key)
    const value = row ? nextValue({ ...row, provider: { plugin: row.plugin } } as CfgRow) : undefined
    if (value === undefined) return
    const res = await writeConfig($, key, value)
    if (res.deny) $.ui.toast(statusText(`Config: ${key} not changed: ${res.deny}`))
    await loadConfig($)
  } finally {
    configSetting.delete(key)
  }
}
// A tick of a several-of-a-list setting was pressed: that option is added to the ticked ones, or taken out. The new list is written in the
// list's own order, from the stored row, so two quick presses tick twice.
async function pickConfig($: EngineInterface, key: string, option: string) {
  if (configSetting.has(key)) return
  configSetting.add(key)
  try {
    const row = (await read($, configRows)).rows.find(r => r.key === key)
    if (!row || row.isLocked || row.kind !== 'multichoice' || !row.options?.includes(option)) return
    const was = String(row.value).split(',').filter(x => x !== '')
    // A list whose order matters (pins, preferred order) keeps the order of the ticks, a new one at the end; any other is in the list's order.
    const now = was.includes(option) ? was.filter(x => x !== option) : [...was, option]
    const res = await writeConfig($, key, row.ordered ? now : row.options.filter(o => now.includes(o)))
    if (res.deny) $.ui.toast(statusText(`Config: ${key} not changed: ${res.deny}`))
    await loadConfig($)
  } finally {
    configSetting.delete(key)
  }
}
// A text or number field was submitted: the typed text becomes the setting (a number must be one). A refused value draws the
// field afresh, showing the stored value again.
async function setTyped($: EngineInterface, key: string, typed: string) {
  if (configSetting.has(key)) return
  configSetting.add(key)
  const redraw = () => update($, configNonce, n => ({ ...n, [key]: (n[key] ?? 0) + 1 }))
  try {
    const row = (await read($, configRows)).rows.find(r => r.key === key)
    if (!row || row.isLocked) return
    const parsed = parseSetting(row.kind, typed)
    if (!parsed.ok) {
      $.ui.toast(statusText(`Config: ${key} needs a number, not "${typed.slice(0, 40)}"`))
      await redraw()
      return
    }
    const res = await writeConfig($, key, parsed.value)
    if (res.deny) {
      $.ui.toast(statusText(`Config: ${key} not changed: ${res.deny}`))
      await redraw()
    }
    await loadConfig($)
  } finally {
    configSetting.delete(key)
  }
}
// Whether the sidebar lists every session or the first few.
// What each guest's tree has open and selected (panel contract 5, T-12-26b), kept by the host under the panel's key: a guest
// sends nodes, never state, so a reload of the guest keeps what the person had open.
const guestTrees = atom({ plugin: 'marketplace-dashboard', key: 'guestTrees' } as const, {} as Record<string, TreeState>, { shape: 'guest-trees-1' })
const sessionsAll = atom({ plugin: 'marketplace-dashboard', key: 'sessionsAll' } as const, false as boolean, { shape: 'sessions-all-1' })
// When this module's code was loaded: a plugin reload loads it again, so the
// snapshot's loaded_at tells the Workers tab this session has the new code.
let modLoadedAt = Date.now()
// When this session's tool calls started to be counted (the snapshot's counting_since): read back on --resume, else now.
let countingSince = 0

// Plugins used most recently, newest first (T-05b-01, D-13). Credit goes only to
// an installed plugin, so the names come from the last refresh; until then nothing
// is credited. A panel's own setPanel refresh is not activity and never lands here.
const used = atom({ plugin: 'marketplace-dashboard', key: 'used' } as const, [] as string[], { shape: 'used-1' })
let installedNames: ReadonlySet<string> = new Set()
// Kept guest plugin -> how many identical copies were declared, when several were folded into it (T-12-16 a).
let guestCopies: Record<string, number> = {}
// The guests whose declared settings the Config panel shows (panel contract 6), from the last refresh: set in refresh, read by the Config
// panel to list and write them, and by nothing else.
let guestDecls: GuestDecl[] = []
// The lists a guest's setting may be filled from (contract 6 `choicesFrom`): the marketplaces this session's plugins came from, and this
// Dashboard's own squares.
let knownMarketplaces: string[] = []
const guestSources = (): Sources => ({ 'installed-marketplaces': knownMarketplaces, panels: chipsNow })
// Whether the "Panel notes (N)" line shows its detail (T-12-16 c).
const notesOpen = atom({ plugin: 'marketplace-dashboard', key: 'notesOpen' } as const, false as boolean, { shape: 'notes-open-1' })
// Whether the Not shown list is folded to its heading and count (T-12-51). Kept in $.store, so it holds across a Refresh and a new session.
const notShownOff = atom({ plugin: 'marketplace-dashboard', key: 'notShownMinimised' } as const, false as boolean, { shape: 'not-shown-minimised-1' })
const NOT_SHOWN_KEY = 'not-shown-minimised'
// Whether a pane narrower than PICKS_FOLD_BELOW shows its panel picks (the Choose button; T-12-32).
const picksOpen = atom({ plugin: 'marketplace-dashboard', key: 'picksOpen' } as const, false as boolean, { shape: 'picks-open-1' })
let installedRecords: { name: string; root?: string }[] = []
// The marketplace this Dashboard was installed from, set by each refresh (PNL-003).
let hostMarketplace: string | undefined

// The shared order (T-05b-04): order.json in the dashboard folder, read and
// written on each use so every session moves the same list. The atom is this
// session's copy for drawing; with no folder it is the only copy.
async function orderFile($: EngineInterface) {
  const home = await dashHome($)
  return home ? `${home}/order.json` : ''
}

async function readOrderFile($: EngineInterface): Promise<string[] | undefined> {
  const path = await orderFile($)
  if (!path) return undefined
  try {
    return parseOrderFile(String(await $.fs.read(path)))
  } catch {
    return undefined
  }
}

// Uses are written one at a time, so two in one tool call (a skill and a hook
// stamp) cannot each read the old file and overwrite the other (eval review).
let noteQueue: Promise<unknown> = Promise.resolve()

function noteActivity($: EngineInterface, plugin: string | undefined): Promise<void> {
  if (!plugin) return Promise.resolve()
  const run = noteQueue.then(() => writeUse($, plugin))
  noteQueue = run.catch(() => undefined)
  return run
}

async function writeUse($: EngineInterface, plugin: string) {
  const onDisk = await readOrderFile($)
  const next = noteUse(onDisk ?? (await read($, used)), plugin)
  await update($, used, () => next)
  const path = await orderFile($)
  if (path) await writeWhole($, path, orderFileText(next)).catch(() => undefined)
}

// A whole-file write another session never sees half done: a temp file beside
// it, then mv (the engine has no rename). Should mv fail, the file is written in place.
let tempCount = 0
async function writeWhole($: EngineInterface, path: string, text: string) {
  const temp = `${path}.${Date.now().toString(36)}-${++tempCount}.tmp`
  await $.fs.write(temp, text)
  const moved = await $.process.run(['/bin/mv', '-f', '--', temp, path], { timeoutMs: 5000 }).catch(() => undefined)
  if (moved?.exitCode === 0) return
  try {
    await $.fs.write(path, text)
  } finally {
    // The engine has no delete; rm on the one temp path this function built.
    await $.process.run(['/bin/rm', '-f', '--', temp], { timeoutMs: 5000 }).catch(() => undefined)
  }
}

// A whole-file write that never replaces a file already there (mv -n): for another session's pending
// rename, so a name the person chose in the meantime always wins (code review, PR 136). The temp file is
// removed whether or not it moved.
async function writeNew($: EngineInterface, path: string, text: string) {
  const temp = `${path}.${Date.now().toString(36)}-${++tempCount}.tmp`
  await $.fs.write(temp, text)
  await $.process.run(['/bin/mv', '-n', '--', temp, path], { timeoutMs: 5000 }).catch(() => undefined)
  await $.process.run(['/bin/rm', '-f', '--', temp], { timeoutMs: 5000 }).catch(() => undefined)
}

// A path inside the project folder, or why not (eval SEC-006a, re-run SEC-006c).
// Refuses by default: each part is looked up in its folder's listing, by name
// ignoring case (a case-insensitive disk opens Marketplace-Dashboard.json for
// marketplace-dashboard.json). A listing that fails, an entry spelled in another
// case, a link (even one leading nowhere), or a real path other than the one
// expected is refused; past the first missing part nothing may exist.
async function placeInside($: EngineInterface, dir: string, rel: string): Promise<{ path: string } | { reason: string; outside: boolean }> {
  const outside = { reason: `${rel} is a link or outside the project`, outside: true }
  const root = await $.fs.stat(dir, { resolve: true }).catch(() => undefined)
  const real = root?.realPath?.replace(/\/+$/, '')
  // The engine reports a folder as kind 'dir' (KTLO B-151).
  if (!root || root.kind !== 'dir' || real === undefined) return { reason: 'the project folder cannot be read', outside: false }
  let at = dir
  let realAt = real
  let missing = false
  for (const part of rel.split('/')) {
    const here = at
    at = `${at}/${part}`
    realAt = `${realAt}/${part}`
    if (missing) {
      if (await $.fs.stat(at).then(() => true, () => false)) return outside
      continue
    }
    const entries = await $.fs.list(here).catch(() => undefined)
    if (!entries) return outside
    const fold = (n: string) => n.toLowerCase().toUpperCase().toLowerCase()
    const entry = entries.find(x => fold(x.name) === fold(part) || x.name.toLowerCase() === part.toLowerCase())
    if (!entry) {
      if (await $.fs.stat(at).then(() => true, () => false)) return outside
      missing = true
      continue
    }
    if (entry.isLink || entry.name !== part) return outside
    const stat = await $.fs.stat(at, { resolve: true }).catch(() => undefined)
    if (stat?.realPath !== realAt) return outside
  }
  return { path: `${dir}/${rel}` }
}

// Git's own answer for this folder (eval UX-003, re-run TECH-002a): the exclude
// file it reads (in a linked worktree .git is a file) and the folder's path from
// the repo root. undefined outside a git repo.
// English messages, so "not a git repository" can be told apart (SEC-015).
const GIT_ENV = { LC_ALL: 'C' }

async function gitPlace($: EngineInterface, dir: string): Promise<{ prefix: string; exclude: string } | 'not-git' | undefined> {
  const out = await $.process.run(['git', '-C', dir, 'rev-parse', '--path-format=absolute', '--show-prefix', '--git-path', 'info/exclude'], { timeoutMs: 5000, env: GIT_ENV }).catch(() => undefined)
  // Only git's own "not a git repository" is outside git; a timeout, a missing
  // git or a refused repo (dubious ownership) is a failure to say (third review SEC-011).
  if (out?.exitCode !== 0) return out?.exitCode === 128 && /not a git repository/i.test(out.stderr) ? 'not-git' : undefined
  const lines = out.stdout.replace(/\n$/, '').split('\n')
  if (lines.length !== 2) return undefined
  const [prefix = '', exclude = ''] = lines
  if (!exclude.startsWith('/') || /\r/.test(prefix + exclude) || prefix.startsWith('/') || prefix.split('/').includes('..')) return undefined
  return { prefix, exclude }
}

// 'not-git' outside a repo, 'ok' when git ignores the file, 'failed' otherwise.
// A failed read of the exclude file is never treated as empty (re-run TECH-004a).
async function keepOutOfGit($: EngineInterface, dir: string): Promise<'ok' | 'not-git' | 'failed'> {
  const git = await gitPlace($, dir)
  if (git === 'not-git') return 'not-git'
  if (!git) return 'failed'
  // Only a missing file is empty; any other error, or a link, is a failure (SEC-006f).
  const stat = await statOrMissing($, git.exclude)
  if (stat === null || (stat && (stat.isLink || stat.kind !== 'file'))) return 'failed'
  let current = ''
  if (stat) {
    try {
      current = String(await $.fs.read(git.exclude))
    } catch {
      return 'failed'
    }
  }
  const updated = excludeText(current, git.prefix)
  if (updated !== undefined) await $.fs.write(git.exclude, updated)
  return 'ok'
}

async function gitIgnores($: EngineInterface, dir: string): Promise<boolean> {
  const out = await $.process.run(['git', '-c', 'core.fsmonitor=false', '-C', dir, 'check-ignore', '-q', '--', OVERRIDE_PATH], { timeoutMs: 5000, env: GIT_ENV }).catch(() => undefined)
  return out?.exitCode === 0
}

// The project file as it is now (third review ADV-004): every way it can be
// ignored is 'ignored', so a pin never writes over it; 'missing' is no file and
// 'unplaced' a project folder that cannot be read.
// A stat, undefined when nothing is there, or null when something is there but
// cannot be read: only a missing file may be treated as empty (SEC-006f).
async function statOrMissing($: EngineInterface, path: string) {
  try {
    return await $.fs.stat(path)
  } catch {
    return (await $.fs.exists(path).catch(() => true)) ? null : undefined
  }
}

type ProjectFile = { state: 'unplaced' } | { state: 'missing'; path: string } | { state: 'ok'; path: string; override: Override & { ok: true } } | { state: 'ignored'; reason: string; outside: boolean }

async function readProjectFile($: EngineInterface, dir: string): Promise<ProjectFile> {
  const place = await placeInside($, dir, OVERRIDE_PATH)
  if ('reason' in place) return place.outside ? { state: 'ignored', reason: `${place.reason}, so it is ignored`, outside: true } : { state: 'unplaced' }
  const stat = await statOrMissing($, place.path)
  if (stat === undefined) return { state: 'missing', path: place.path }
  if (stat === null) return { state: 'ignored', reason: `${OVERRIDE_PATH} cannot be read, so it is ignored`, outside: false }
  if (stat.kind !== 'file' || stat.size > OVERRIDE_MAX_BYTES) return { state: 'ignored', reason: `${OVERRIDE_PATH} is not a small file, so it is ignored`, outside: false }
  let text: string
  try {
    text = String(await $.fs.read(place.path))
  } catch {
    return { state: 'ignored', reason: `${OVERRIDE_PATH} cannot be read, so it is ignored`, outside: false }
  }
  const parsed = parseOverride(text)
  return parsed.ok ? { state: 'ok', path: place.path, override: parsed } : { state: 'ignored', reason: parsed.reason, outside: false }
}

// Pins and preferred order (T-05b-04): /config rows, then the project override
// laid on top. `warning` is why an override file was ignored, drawn as a row.
type OrderSettings = Effective & { locked: Shared['locked']; warning: string; projectDir: string; projectReal: string; scope: PinScope | ''; sharedSticky: string[]; override?: Override; asking: string; askingPinned: boolean }
const orderSettings = atom({ plugin: 'marketplace-dashboard', key: 'orderSettings' } as const, {
  sticky: [...DEFAULT_STICKY], order: [], from: { sticky: 'shared', order: 'shared' }, locked: { sticky: false, order: false }, warning: '', projectDir: '', projectReal: '', scope: '', sharedSticky: [...DEFAULT_STICKY], asking: '', askingPinned: true,
} as OrderSettings, { shape: 'order-settings-4' })
let projectDir = ''
const OVERRIDE_MAX_BYTES = 16 * 1024

async function loadOrderSettings($: EngineInterface) {
  // A hot reload clears module variables; the atom keeps the session's folder (eval review).
  if (!projectDir) projectDir = (await read($, orderSettings)).projectDir
  let rows: { key: string; value: unknown; isLocked: boolean }[] = []
  try {
    rows = await ownRows($)
  } catch {
    // No /config rows readable: the defaults stand.
  }
  const shared = sharedSettings(rows)
  let warning = ''
  let override: Override | undefined
  let projectReal = ''
  if (projectDir) {
    const dir = projectDir.replace(/\/+$/, '')
    projectReal = (await $.fs.stat(dir, { resolve: true }).catch(() => undefined))?.realPath ?? ''
    const file = await readProjectFile($, dir)
    if (file.state === 'ok') override = file.override
    else if (file.state === 'ignored') {
      override = { ok: false, reason: file.reason }
      warning = file.reason
    }
  }
  const scope = await savedScope($, projectReal || projectDir)
  const disk = await readOrderFile($)
  if (disk) await update($, used, () => disk)
  await update($, orderSettings, (o): OrderSettings => ({ ...effectiveOrder(shared, override), locked: shared.locked, warning, projectDir, projectReal, scope: scope ?? '', sharedSticky: shared.sticky, ...(override ? { override } : {}), asking: o.asking, askingPinned: o.askingPinned }))
}

// The controls (T-05b-05). The first pin asks where pins are kept. "Everywhere"
// is kept in $.store as pin-scope; "Just this project" as pin-scope:<real folder>,
// so it holds for that project only (eval UX-001). The project file is added to
// git's own exclude file so it stays out of git.
type PinScope = 'everywhere' | 'project'
type PinChange = { kind: 'toggle'; key: string; pinned: boolean }

const projectScopeKey = (dir: string) => `pin-scope:${dir}`

async function savedScope($: EngineInterface, dir: string): Promise<PinScope | undefined> {
  if (dir && (await $.store.get(projectScopeKey(dir))) === 'project') return 'project'
  return (await $.store.get('pin-scope')) === 'everywhere' ? 'everywhere' : undefined
}

// A fresh read of the settings picks the target, the lock check and the starting
// pins for a press (fifth review ADV-007); the answer to the question reads again,
// keeping the press's intent (pin or unpin). One rule then holds for the project
// file (see saveProjectPins): write only to a file that still justifies the
// target, and create it only on Just this project.
async function freshSettings($: EngineInterface): Promise<OrderSettings> {
  await loadOrderSettings($)
  return read($, orderSettings)
}

async function changePins($: EngineInterface, change: PinChange | { kind: 'release' }) {
  if (change.kind === 'release') return releaseProjectPins($)
  const o = await freshSettings($)
  const target = pinTarget(o, o.locked, o.scope || undefined)
  if (target === 'none') return
  if (target === 'ask') {
    await update($, orderSettings, x => ({ ...x, asking: change.key, askingPinned: change.pinned }))
    return
  }
  await applyPins($, o, target, change)
}

// Acts on the target and settings it is given, read by its caller just now.
async function applyPins($: EngineInterface, o: OrderSettings, target: PinScope, change: PinChange, answered?: PinScope) {
  if (target === 'everywhere') {
    const next = setPin(o.sharedSticky, change.key, change.pinned)
    const { deny } = await saveSetting($, 'marketplace-dashboard.sticky', next)
    if (deny) $.ui.toast(`Dashboard: pins not saved (${safeText(deny)})`)
  } else {
    // With no pins in the file, start from /config's, never a copy loaded earlier.
    // The file may be created only on Just this project: the answer in hand, or the
    // saved answer for this project. Otherwise the target came from the file's own
    // pins, which must still be there.
    const saved = await saveProjectPins($, o, file => setPin(file?.sticky ?? o.sharedSticky, change.key, change.pinned), true, answered === 'project' || o.scope === 'project')
    if (saved.message) $.ui.toast(saved.message)
    else if (o.scope === 'everywhere' || answered === 'everywhere') $.ui.toast("Dashboard: this project's file holds the pins, so the pin was saved there")
  }
  await loadOrderSettings($)
}

// The project file, written only inside the project (eval UX-003, SEC-006a).
// It is read again just before the write and built from that read, so a file the
// pane ignores, or a hand edit made since the pane loaded, is never overwritten
// (third review ADV-004). `exclude` adds it to git's exclude file first, but only
// after an early read has not refused the press. `mayCreate` is true only on Just
// this project; otherwise the file must still hold the pins that picked it.
type Saved = { result: 'saved' | 'saved-not-excluded' | 'failed'; message: string }

async function saveProjectPins($: EngineInterface, o: OrderSettings, pins: (file: (Override & { ok: true }) | undefined) => string[] | undefined, exclude: boolean, mayCreate: boolean): Promise<Saved> {
  const failed = (why: string): Saved => ({ result: 'failed', message: `Dashboard: pins not saved (${why})` })
  if (!o.projectDir) return failed('this session has no project folder')
  const dir = o.projectDir.replace(/\/+$/, '')
  const refuse = (f: { state: 'unplaced' } | { state: 'ignored'; reason: string; outside: boolean }): Saved =>
    f.state === 'unplaced' ? failed('the project folder cannot be read')
      : failed(f.outside ? `${OVERRIDE_PATH} is a link or outside the project` : `fix or delete ${OVERRIDE_PATH} first`)
  // The one rule: write only to a file that still justifies the target, and create it only
  // on Just this project (`mayCreate`). A file that cannot be trusted is refused before any
  // git run, and again on the read just before the write. Without leave to create the file,
  // the pins must still be in it (fifth review TECH-401, ADV-008).
  const changed = (f: ProjectFile) => !mayCreate && (f.state !== 'ok' || f.override.sticky === undefined)
  const early = await readProjectFile($, dir)
  if (early.state === 'unplaced' || early.state === 'ignored') return refuse(early)
  if (changed(early)) return failed('the file changed, press again')
  if (early.state === 'missing' && pins(undefined) === undefined) return { result: 'saved', message: '' }
  // Then the exclude file (a git run), then the read and the write back to back,
  // so as little time as possible passes between the check and the write (SEC-013).
  const git = exclude ? await keepOutOfGit($, dir).catch(() => 'failed' as const) : 'not-git'
  const file = await readProjectFile($, dir)
  if (file.state === 'unplaced' || file.state === 'ignored') return refuse(file)
  if (changed(file)) return failed('the file changed, press again')
  const current = file.state === 'ok' ? file.override : undefined
  const next = pins(current)
  // Nothing to write: no file, and no pins to put in one (release on a deleted file, SEC-014).
  if (file.state === 'missing' && next === undefined) return { result: 'saved', message: '' }
  try {
    await $.fs.write(file.path, overrideText(current, next))
  } catch (err) {
    return failed(safeText(String((err as Error)?.message ?? err)).slice(0, 120))
  }
  if (git === 'not-git' || (git === 'ok' && (await gitIgnores($, dir)))) return { result: 'saved', message: '' }
  return { result: 'saved-not-excluded', message: `Dashboard: pins saved for this project, but ${OVERRIDE_PATH} could not be kept out of git` }
}

// Use Config instead (re-run UX-001b): the project file drops its pins, keeps
// its order, and this project's answer is forgotten whenever the write landed.
async function releaseProjectPins($: EngineInterface) {
  const o = await read($, orderSettings)
  // `true` turns off saveProjectPins' "the pins must still be in the file" check, which a release
  // must not have: it runs on a file with no pins too. It still creates nothing, because there
  // are no pins to write, so a missing file stays missing.
  const saved = await saveProjectPins($, o, () => undefined, false, true)
  if (saved.result === 'failed') $.ui.toast(saved.message)
  else {
    await $.store.set(projectScopeKey(o.projectReal || o.projectDir), '')
    $.ui.toast('Dashboard: pins now come from the Config panel')
  }
  await loadOrderSettings($)
}

async function answerPinScope($: EngineInterface, scope: PinScope | 'cancel') {
  const asked = await read($, orderSettings)
  await update($, orderSettings, x => ({ ...x, asking: '' }))
  if (scope === 'cancel' || !asked.asking) return
  if (scope === 'project') await $.store.set(projectScopeKey(asked.projectReal || asked.projectDir), 'project')
  else await $.store.set('pin-scope', 'everywhere')
  // Read again: a lock or a project file may have arrived while the question was open.
  const o = await freshSettings($)
  const target = pinTarget(o, o.locked, scope)
  if (target === 'none' || target === 'ask') return
  await applyPins($, o, target, { kind: 'toggle', key: asked.asking, pinned: asked.askingPinned }, scope)
}

// The footer's Change: forget the answer for this project, so the next pin asks again.
async function forgetPinScope($: EngineInterface) {
  const o = await read($, orderSettings)
  await $.store.set(projectScopeKey(o.projectReal || o.projectDir), '')
  await $.store.set('pin-scope', '')
  $.ui.toast('Dashboard: the next pin asks where to keep pins')
  await loadOrderSettings($)
}

// Hook stamps (T-05b-02): <dashboard home>/used/<plugin>, read after a tool call
// at most every STAMP_EVERY_MS. A stamp is a few bytes; anything larger is skipped.
const STAMP_EVERY_MS = 2000
const STAMP_MAX_BYTES = 64
let stampSeen: Record<string, number> = {}
let stampReadAt = 0
// Set at session start, or at the first read after a hot reload (eval TECH-004b).
let stampsSince = 0

async function readStamps($: EngineInterface, now: number) {
  if (now - stampReadAt < STAMP_EVERY_MS || installedNames.size === 0) return
  stampReadAt = now
  if (!stampsSince) stampsSince = now
  const home = await dashHome($)
  if (!home) return
  const dir = `${home}/used`
  let names: string[]
  try {
    names = (await $.fs.list(dir)).filter(entry => entry.kind === 'file').map(entry => entry.name)
  } catch {
    return
  }
  const stamps: { name: string; text: string }[] = []
  for (const name of names.filter(n => installedNames.has(n))) {
    try {
      const stat = await $.fs.stat(`${dir}/${name}`)
      if (stat.kind !== 'file' || stat.size > STAMP_MAX_BYTES) continue
      stamps.push({ name, text: String(await $.fs.read(`${dir}/${name}`)) })
    } catch {
      // Gone between list and read: nothing to credit.
    }
  }
  const out = stampCredits(stamps, stampSeen, installedNames, now, stampsSince)
  stampSeen = out.seen
  for (const plugin of out.plugins) await noteActivity($, plugin)
}

// The engine clock, or the process clock when called after a hook returned (a refresh often runs that way).
async function clockNow($: EngineInterface): Promise<number> {
  try {
    return await $.clock.now()
  } catch {
    return Date.now()
  }
}

// The writer's folder, the same rule as write_active_plan_marker.py.
async function dashHome($: EngineInterface) {
  return dashboardHome({
    override: await $.env.get('MARKETPLACE_DASHBOARD_HOME'),
    configDir: await $.env.get('CLAUDE_CONFIG_DIR'),
    home: await $.env.get('HOME'),
  })
}

// The Dashboard's own settings and mod-kit's live in settings.json in the Dashboard's folder (settings.ts), never in plugin.json
// userConfig, so Claude Code's /config page does not list them. The env names are spelled where they are read.
function settingsIO($: EngineInterface): SettingsIO {
  return {
    home: () => dashHome($),
    claudeDir: async () => {
      const dir = await $.env.get('CLAUDE_CONFIG_DIR')
      if (dir) return dir
      const home = await $.env.get('HOME')
      return home ? `${home}/.claude` : ''
    },
    exists: path => $.fs.exists(path),
    read: async path => String(await $.fs.read(path)),
    write: (path, text) => writeWhole($, path, text),
    makeDir: async path => void (await $.process.run(['/bin/mkdir', '-p', '--', path], { timeoutMs: 5000 })),
  }
}
// The Dashboard's and mod-kit's settings as rows (key `<plugin>.<key>`). Throws when the file cannot be read.
const ownRows = ($: EngineInterface) => listSettings(settingsIO($), guestSources())
// One of the Dashboard's or mod-kit's settings, changed. What the change touches is redrawn here, since no /config hook reports it.
async function saveSetting($: EngineInterface, key: string, value: unknown): Promise<{ deny?: string }> {
  const res = await writeSetting(settingsIO($), key, value, guestSources())
  if (res.deny) return res
  if (key.startsWith('marketplace-dashboard.')) void loadOrderSettings($).catch(() => undefined)
  // A new set of marketplaces to read: check its PRs now, not in 30 minutes. A tick of "Show panels from these marketplaces" changes
  // which panels are drawn, so it is read again too (T-12-44).
  if (key === 'marketplace-dashboard.marketplaces' || key === 'marketplace-dashboard.hiddenMarketplaces') {
    prCache = undefined
    prGen += 1
    void refresh($).catch(() => undefined)
  }
  // The pane's redraw: a setting the Config panel shows is read again.
  if (await read($, configOpen)) void loadConfig($, true).catch(() => undefined)
  return {}
}

const calls = atom({ plugin: 'marketplace-dashboard', key: 'calls' } as const, {} as Record<string, number>, { shape: 'calls-1' })

// sessions/<sid>.json (T-04-06): written at session start, and after tool calls at most every few seconds, so --resume
// gets the counts back. $.state is empty after --resume; this file is not.
let lastSave = 0
// Saves run one after another (review QUAL-ATOMIC), so two never interleave a write.
let saving: Promise<void> = Promise.resolve()
// A throttled save that is skipped is caught up by the save at turn end (eval TECH-004).
async function saveSnapshot($: EngineInterface, force: boolean, now: number): Promise<void> {
  if (!force && now - lastSave < 3000) return saving
  lastSave = now
  saving = saving.then(() => writeSnapshot($, now)).catch(() => undefined)
  return saving
}

// Tool-call counts live in a module variable first, so overlapping tool.call
// hooks never lose an increment by each reading an older $.state (eval MOD-004);
// the atom is a copy for drawing. Refilled from $.state after a hot reload.
let liveCounts: Record<string, number> | undefined
async function countOne($: EngineInterface, who: string | undefined) {
  if (!liveCounts) liveCounts = { ...(await read($, calls)) }
  liveCounts = countCall(liveCounts, who)
  const copy = liveCounts
  await update($, calls, () => copy)
}

// Which agent id is which type (T-11-21 b). `$.agent.list()` joins the tool event's `agentId` to the agent's `type`
// by `id`; the engine drops a finished subagent from its list within seconds, so each type is kept here once learned
// (and restored from the snapshot on --resume). Asked for an id that is not known yet, at most three times (a type
// is there from the agent's first call, so a miss means it is not an agent the engine lists); a failed or missing
// list is no type, never an error. Only the type string is kept: `description` and `name` are never read.
// Runs after the count's own save, so a list call that never returns delays only this type, never the snapshot; the
// merge reads `agentTypes` after the await, so two asks in flight never overwrite each other's result. True when it
// learned the type of `who`.
let agentTypes: AgentTypes = {}
const typeAsks = new Map<string, number>()
const TYPE_ASKS_MAX = 3
const hasType = (who: string): boolean => Object.prototype.hasOwnProperty.call(agentTypes, who)
async function noteAgentType($: EngineInterface, who: string | undefined): Promise<boolean> {
  if (!who || hasType(who)) return false
  const asked = typeAsks.get(who) ?? 0
  if (asked >= TYPE_ASKS_MAX) return false
  typeAsks.set(who, asked + 1)
  try {
    const list = await $.agent.list()
    agentTypes = learnAgentTypes(agentTypes, list)
  } catch {
    // No list, no type: the By agent column falls back to the id.
  }
  return hasType(who)
}

async function writeSnapshot($: EngineInterface, now: number) {
  const path = snapshotPath(await dashHome($), await $.session.id())
  if (!path) return
  const c = await read($, calls)
  // Counting starts when the first snapshot is written with no calls yet; a session resumed from a snapshot with no
  // counting_since keeps an unknown period (omitted), never one that starts at the resume.
  if (!countingSince && Object.keys(c).length === 0) countingSince = now > 0 ? now : Date.now()
  // A temp file and mv, so another session's reader never sees a half-written snapshot.
  await writeWhole($, path, `${JSON.stringify(makeSnapshot(await $.session.id(), c, now, modLoadedAt, countingSince, agentTypes), null, 2)}\n`)
}

async function restoreSnapshot($: EngineInterface) {
  const path = snapshotPath(await dashHome($), await $.session.id())
  if (!path) return
  let text: string
  try {
    text = String(await $.fs.read(path))
  } catch {
    return
  }
  const snap = parseSnapshot(text, await $.session.id())
  if (!snap) return
  // Only fill what $.state lost: a hot reload keeps $.state, --resume does not.
  const had = Object.keys(await read($, calls)).length > 0
  await update($, calls, c => (Object.keys(c).length ? c : snap.counts))
  // The restored counts bring their own period (none for a snapshot from before counting_since).
  if (!had) countingSince = snap.since
  // The types of the agents already counted come back with their counts.
  agentTypes = learnAgentTypes(agentTypes, Object.entries(snap.types).map(([id, type]) => ({ id, type })))
  liveCounts = { ...(await read($, calls)) }
}

// Snapshots older than 14 days go at session start.
async function prune($: EngineInterface, now: number) {
  const home = await dashHome($)
  if (!home) return
  for (const dir of [`${home}/sessions`]) {
    let entries
    try {
      entries = await $.fs.list(dir)
    } catch {
      continue
    }
    const stale = staleFiles(entries, now, undefined, `${await $.session.id()}.json`).map(name => `${dir}/${name}`)
    if (stale.length) await $.process.run(['/bin/rm', '-f', '--', ...stale], { timeoutMs: 5000 })
  }
}

// A panel row's key for display consent and copy counts: the plugin name for a plugin's first panel (the key every answer
// kept before extra panels still uses), `<plugin>/<panel id>` for an extra one (D-22). The marketplace a panel came from
// is the plugin's, so `where` stays keyed by plugin name alone.
const rowKey = (r: { plugin?: string; id: string; extra?: true }) => panelKey(r.plugin ?? r.id, r.extra ? r.id : undefined)

async function answer($: EngineInterface, key: string, value: Answer) {
  await $.store.set(key, value)
  await update($, consents, all => ({ ...all, [key]: value }))
}

// Overlapping refreshes (a session start and a guest's setPanel) each read
// their own earlier $.state, so the newest run is picked with module variables.
let lastRun = 0

// The pane's own idle messages that are drawn as a row would hang under their own start (rowHang). None is left since the Mod check row
// went (D-30): the sessions-empty note is a text line with no hang already.
const IDLE_ROW_MESSAGES: readonly string[] = []

// The built-in Next steps panel (T-07-02b, T-12-26f): what to try next from the
// .claude-plugin/next-steps.json of a marketplace, each step drawn as its skill
// to copy, its install command, or the PR waiting on approval in that
// marketplace (one that adds the plugin, or updates a listed one). The
// marketplace is the nextSteps setting, else the one this dashboard was
// installed from; its folder and the repo it was added from are what Claude Code
// recorded, never anything the file says. gh reads the repo's default branch
// and its open PRs, in the background, only while the pane is open: every 30
// minutes, or 2 after a failure. Refresh clears it.
type PrCache = { target: string; at: number; ok: boolean; base: string; prs: unknown; reason: string }
let prCache: PrCache | undefined
let prFetching = ''
// Bumped by Refresh and by a nextSteps change: a fetch that started before
// either is thrown away, and the next draw fetches again (TECH-705).
let prGen = 0
// gh never asks, never checks for its own update and prints no colour.
const GH_TIMEOUT_MS = 20_000
const GH_ENV = { GH_PROMPT_DISABLED: '1', GH_NO_UPDATE_NOTIFIER: '1', NO_COLOR: '1', LC_ALL: 'C' }

async function readOr($: EngineInterface, path: string): Promise<string> {
  try {
    return String(await $.fs.read(path))
  } catch {
    return ''
  }
}

// The engine lists the variables a module reads, so each name is spelled at its call.
const orEmpty = (p: Promise<string | undefined>) => p.then(v => String(v ?? '')).catch(() => '')

// One gh run: its output, or why it failed in our own words (never gh's text).
// It runs from this plugin's folder, so no repo the session is in steers it.
async function ghText($: EngineInterface, argv: string[], host: string, cwd: string = $.plugin.root): Promise<{ text?: string; problem?: string }> {
  const started = Date.now()
  const late = () => Date.now() - started >= GH_TIMEOUT_MS - 500
  try {
    const out = await $.process.run(argv, { cwd, timeoutMs: GH_TIMEOUT_MS, env: GH_ENV })
    if (out.exitCode === 0 && !out.isStdoutTruncated) return { text: String(out.stdout) }
    const stderr = String(out.stderr ?? '')
    return { problem: out.exitCode === 0 ? 'gh output was cut off' : ghProblem({ exitCode: out.exitCode, stderr, timedOut: !stderr && late() }, host) }
  } catch (err) {
    return { problem: ghProblem({ threw: String((err as Error)?.message ?? err), timedOut: late() }, host) }
  }
}

// The two gh runs, then a refresh to draw them. Never throws, never two at once.
function fetchPrs($: EngineInterface, repo: string) {
  if (prFetching) return
  const argv = ghArgv(repo)
  const host = repoParts(repo)?.host
  if (!argv || !host) return
  prFetching = repo
  const gen = prGen
  const done = (c: Omit<PrCache, 'target' | 'at'>) => {
    prFetching = ''
    // Refresh or a setting change came in meanwhile: this answer is stale.
    // The process clock: this runs after the hook returned (mod-kit gotchas).
    if (gen === prGen) prCache = { target: repo, at: Date.now(), ...c }
  }
  void (async () => {
    let reason = ''
    let base = ''
    let prs: unknown
    const branch = await ghText($, argv.repo, host)
    base = branch.text?.trim() ?? ''
    if (!/^[A-Za-z0-9._/-]{1,100}$/.test(base)) {
      reason = branch.problem ?? 'gh gave no default branch'
      base = ''
    }
    if (base && !reason) {
      const listing = await ghText($, argv.prs(base), host)
      try {
        prs = listing.text === undefined ? undefined : JSON.parse(listing.text)
      } catch {
        prs = undefined
      }
      if (!Array.isArray(prs)) reason = listing.problem ?? 'gh gave no PR list'
    }
    const ok = !reason
    done({ ok, base, prs: ok ? prs : [], reason })
    // Drawn apart from the cache write, so a failed draw never undoes it
    // (TECH-704). After a stale answer this draw starts the fetch again.
    await refreshNextSteps($).catch(() => undefined)
  })().catch(() => {
    done({ ok: false, base: '', prs: [], reason: 'the PR check stopped early' })
  })
}

// After a gh run only the Next steps row is drawn again and swapped in, so a slow gh run never re-reads every
// guest's panel (T-B155-04). A full draw still in flight would write its older row over this one at its end,
// which is why the first version of this left the row at "checking": while one runs, or before there is a
// row to swap, this draws in full, which supersedes it.
async function refreshNextSteps($: EngineInterface) {
  if ((await read($, status)).checking) return refresh($)
  const fresh = await nextStepRowOf($, await $.modKit.installedPlugins())
  // The swap runs on the rows as they are when it writes, not on a copy read before the slow draw above:
  // a full draw that finished meanwhile keeps its guest rows.
  let missing = false
  await update($, rows, cur => {
    const out = swapRow(cur, fresh)
    missing = out === cur
    return [...out]
  })
  if (missing) await refresh($)
}

// The Next steps row, or the broken row when it cannot be drawn: the guests still draw (used by both draws).
async function nextStepRowOf($: EngineInterface, installed: { name: string; marketplace: string | undefined }[]): Promise<DashboardRow> {
  try {
    return await nextStepsRow($, installed)
  } catch (err) {
    // Fixed words and the fix: the engine's own error text ("HooksError: ...") is nothing a reader can act on (final polish D5).
    void err
    return nextStepsBroken('its marketplace data could not be read: update the marketplace, then press Refresh')
  }
}

// A node of a guest's tree was pressed (T-12-26b): the host selects it and opens or closes it.
async function pressGuestNode($: EngineInterface, key: string, nodes: TreeNode[], id: string) {
  await update($, guestTrees, all => ({ ...all, [key]: pressTreeNode(nodes, all[key] ?? { expanded: [], selected: '' }, id) }))
}

// A line in a node's view was pressed: that child is selected and the nodes above it are opened, so its detail and buttons show.
async function pressGuestReveal($: EngineInterface, key: string, nodes: TreeNode[], id: string) {
  await update($, guestTrees, all => ({ ...all, [key]: revealNode(nodes, all[key] ?? { expanded: [], selected: '' }, id) }))
}

// The most children a node's view lists; the rest are counted.
const TREE_VIEW_ROWS = 40

// A node's count was pressed (panel contract 8): the node is selected and its view opens under the tree, or closes.
async function pressGuestView($: EngineInterface, key: string, nodes: TreeNode[], id: string) {
  await update($, guestTrees, all => ({ ...all, [key]: openView(nodes, all[key] ?? { expanded: [], selected: '' }, id) }))
}

// The hosts a node's small link may be on (panel contract 8): github.com, and the host of each marketplace added on this machine. Set by
// each refresh, read when a link is pressed.
let linkHosts: string[] = ['github.com']
// The guest panels already told that a link was dropped (plugin, panel and count), so a refresh does not say it again.
const toldDropped = new Set<string>()

// A node's small link (panel contract 8). The host opens it in the person's browser, and only a pull request address on a host the person
// already uses; the guest never opens anything.
async function runTreeLink($: EngineInterface, url: string) {
  const argv = linkArgv(url, linkHosts)
  if (argv.length === 0) return void (await Promise.resolve($.ui.toast('Not opened: only a pull request address on a host you use opens from here')).catch(() => undefined))
  const ok = (await $.process.run(argv, { timeoutMs: 10_000 }).catch(() => undefined))?.exitCode === 0
  if (!ok) await Promise.resolve($.ui.toast('Could not open it')).catch(() => undefined)
}

// A node's Open in terminal button (panel contract 8): a new tab of the person's terminal (the Terminal for new tabs setting, else the one
// running) in that folder, through the same launcher script the Open button uses. The folder must be a real folder of plain characters.
async function openFolderInTerminal($: EngineInterface, folder: string) {
  const tell = (text: string) => Promise.resolve($.ui.toast(text)).catch(() => undefined)
  const home = await orEmpty($.env.get('HOME'))
  const [config, procsOut] = await Promise.all([readOr($, `${home}/.claude/terminal-snapshots/config`), $.process.run(PROCS_ARGV, { timeoutMs: 5000 }).then(r => r.stdout, () => '')])
  const setting = await readTerminalSetting($)
  const plan = folderTabPlan(folder, pickTerminal(config, procsOut, setting), `${$.plugin.root}/scripts/open-in-tab.sh`)
  if (plan.kind === 'none') return void (await tell(`Cannot open in a terminal: ${plan.why}`))
  const st = await $.fs.stat(folder, { resolve: true }).catch(() => undefined)
  if (st?.kind !== 'dir') return void (await tell('Could not open it'))
  if (plan.kind !== 'new') return
  const res = openResult(plan, await runTimed($, plan.argv))
  await tell(res.text + settingNote(setting, 'new', res.ok))
}

// A guest's node action. The host runs it: copy puts the text on the clipboard, open opens a document in the person's own app or a
// folder in Finder, terminal opens a new terminal tab in a folder. A guest never runs anything itself, and nothing else is a kind of action.
async function runTreeAction($: EngineInterface, a: NonNullable<TreeNode['actions']>[number], surface?: Parameters<typeof copyAndTell>[2]) {
  if (a.kind === 'copy') return void (await copyAndTell($, a.text, surface))
  if (a.kind === 'terminal') return void (await openFolderInTerminal($, a.path))
  const argv = openActionArgv(a.path)
  let ok = false
  let refused = false
  if (argv.length) {
    try {
      // Ask what the path really is first (a link is followed): an app bundle, a script or an installer is never opened.
      const st = await $.fs.stat(a.path, { resolve: true })
      const isDir = st.kind === 'dir'
      const real = st.realPath ?? a.path
      // What is opened is the real path that was checked, so a link swapped in after the check cannot change what runs.
      const realArgv = openActionArgv(real)
      if ((isDir || st.kind === 'file') && openAllowed(a.path, isDir) && openAllowed(real, isDir) && realArgv.length) ok = (await $.process.run(realArgv, { timeoutMs: 10_000 })).exitCode === 0
      else refused = true
    } catch {
      ok = false
    }
  }
  if (!ok) await Promise.resolve($.ui.toast(refused ? 'Not opened: only a document or a plain folder opens from here' : 'Could not open it')).catch(() => undefined)
}

// The marketplaces ticked in the Config panel (none: the install marketplace only).
async function tickedMarketplaces($: EngineInterface): Promise<string[]> {
  try {
    const row = (await ownRows($)).find(r => r.key === 'marketplace-dashboard.marketplaces')
    const ticked = Array.isArray(row?.value) ? row.value.filter((v): v is string => typeof v === 'string') : []
    // An older install's Next steps marketplace is read for steps until something is ticked; it is never a home marketplace.
    const old = await readLegacyNextSteps(settingsIO($)).catch(() => undefined)
    return old && !ticked.includes(old) ? [...ticked, old] : ticked
  } catch {
    return []
  }
}

let seenEnv: SeenEnv | undefined

// Where Claude Code recorded each marketplace (known_marketplaces.json, parsed; undefined when unreadable) and the
// config folder it is in (T-12-26f).
async function readKnown($: EngineInterface): Promise<{ known: unknown; cfg: string | undefined }> {
  // Read in a hook, kept for a draw that runs after one (MOD-803).
  seenEnv = keepEnv(seenEnv, { configDir: await orEmpty($.env.get('CLAUDE_CONFIG_DIR')), home: await orEmpty($.env.get('HOME')) })
  const cfg = configDirOf($.plugin.root, seenEnv.configDir, seenEnv.home)
  let known: unknown
  try {
    known = cfg ? JSON.parse((await readOr($, `${cfg}/plugins/known_marketplaces.json`)) || 'null') : undefined
  } catch {
    known = undefined
  }
  return { known, cfg }
}

// Test only: a comma list of plugins to treat as not installed, so the install prompt can be seen in a session that has
// them all (T-07-SEE). The status line says so whenever it is set.
async function treatedAsMissing($: EngineInterface): Promise<string[]> {
  return (await orEmpty($.env.get('MARKETPLACE_DASHBOARD_TREAT_AS_MISSING')))
    .split(',')
    .map(n => n.trim())
    .filter(n => /^[a-z0-9][a-z0-9-]{0,62}$/.test(n))
}

// What this session really loaded, less the plugins treated as missing: an installed plugin turned off in settings is in
// the install file but not here (ADV-004). Empty when the command list is empty or unreadable, and the caller then falls
// back to the install file. Next steps and the built-in panels' plugin check (T-12-30) both use it.
async function loadedPlugins($: EngineInterface, missing: readonly string[]): Promise<Set<string>> {
  const loaded = new Set<string>()
  try {
    for (const c of await $.command.list()) if (c.plugin) loaded.add(c.plugin)
  } catch {
    // No command list: the install file stands.
  }
  for (const name of missing) loaded.delete(name)
  return loaded
}

async function nextStepsRow($: EngineInterface, installed: { name: string; marketplace: string | undefined }[]): Promise<DashboardRow> {
  const built = (view: ReturnType<typeof nextStepsView>): DashboardRow => ({
    builtin: true,
    id: NEXT_STEPS_ID,
    title: NEXT_STEPS_TITLE,
    // Credited to no plugin, so using the dashboard never ranks it above the guests.
    plugin: undefined,
    state: 'pass',
    view,
  })
  // The install record names the marketplace; one we would not print is not used.
  const raw = installed.find(p => p.name === $.plugin.name)?.marketplace
  const from = raw && MARKETPLACE_OK.test(raw) ? raw : undefined
  // The install marketplace first, then each one ticked in the Config panel: their files are read and drawn together.
  const wanted = chooseMarketplaces(await tickedMarketplaces($), from)
  // A marketplace unticked in "Show panels from these marketplaces" is not read here either, the install one included (seen live, 0.55.10, when
  // the steps of an unticked marketplace were still drawn). A hide list that cannot be read fails closed, as it does for the guest panels.
  const hiddenRead = await readHiddenMarketplaces(settingsIO($)).then(list => ({ list, readable: true }), () => ({ list: [] as string[], readable: false }))
  if (!hiddenRead.readable) return built(noStepsView('unreadable'))
  const names = withoutUnticked(wanted, hiddenRead.list)
  if (!names[0]) return built(noStepsView(wanted[0] ? 'all-unticked' : 'no-source'))
  const { known, cfg } = await readKnown($)
  const found: { name: string; text: string; folder: string | undefined }[] = []
  for (const name of names) {
    const folder = cfg ? marketplaceFolder(known, name, cfg) : undefined
    const text = folder ? await readOr($, `${folder}/.claude-plugin/next-steps.json`) : ''
    if (text) found.push({ name, text, folder })
  }
  // No file is a plain state (most marketplaces have none): a file with no readable step is the failure.
  const first = found[0]
  if (!first) return built(noStepsView('no-file', names[0] ?? ''))
  // The first marketplace with a file is the one the view names and whose open pull requests are checked: normally the install marketplace.
  const market = first.name
  const several = found.length > 1
  let dropped = 0
  const steps: Step[] = []
  for (const f of found) {
    const counted = parseStepsCounted(f.text)
    dropped += counted.dropped
    // A step is drawn once: the first marketplace to name its id wins.
    for (const st of counted.steps) if (!steps.some(x => x.id === st.id)) steps.push({ ...st, marketplace: f.name })
  }
  // Every file's copyPrefixes count: a copy installed under any of them makes its step ready.
  const copyPrefixes = [...new Set(found.flatMap(f => parseCopyPrefixes(f.text)))]
  const haveNames = new Set(installed.map(p => p.name))
  const treatedMissing = await treatedAsMissing($)
  // Every copy of it, bare or under any prefix the file lists, since any of them
  // makes the step ready (MOD-805).
  const allPrefixes = ['', ...copyPrefixes]
  for (const name of treatedMissing) {
    const bare = allPrefixes.reduce((n, p) => (p && n.startsWith(p) ? n.slice(p.length) : n), name)
    for (const p of allPrefixes) haveNames.delete(`${p}${bare}`)
  }
  const loaded = await loadedPlugins($, treatedMissing)
  // The folder is on this machine, so the manifest is read from it, never through gh. A manifest that names itself
  // something else is not this marketplace's (TECH-707). Each marketplace's own manifest says what it lists.
  const listedBy = new Map<string, Set<string> | undefined>()
  for (const f of found) listedBy.set(f.name, manifestPlugins(f.folder ? await readOr($, `${f.folder}/.claude-plugin/marketplace.json`) : '', f.name))
  const listed = listedBy.get(market)
  // The PR check is for the first marketplace with a file (normally the install marketplace) only: gh asks about the repo it was added from (a local folder or a
  // url has none: no PR check), and only when its file asks for it.
  const text = first.text
  const repo = recordedRepo(known, market)
  let prCheck: PrCheck = 'off'
  let prReason = ''
  let pending = new Map<string, Pr>()
  // Only for a marketplace whose file asks for it ("approvalPrs"): a public one has no queue to show, and no gh run.
  if (repo && parseApprovalPrs(text)) {
    const cached = prCache?.target === repo ? prCache : undefined
    if (cached) {
      prCheck = cached.ok ? 'ok' : 'failed'
      prReason = cached.reason
      const all = pendingPrs(cached.prs, repo, cached.base)
      pending = new Map(stepNames(steps.filter(st => st.marketplace === market)).flatMap(n => (all.has(n) ? [[n, all.get(n) as Pr] as const] : [])))
    }
    // Only while the pane is open: a closed pane needs no gh run.
    if ((await read($, pane)).open && fetchDue(cached, repo, Date.now())) fetchPrs($, repo)
    // Checking only while a fetch really runs: this repo's, or one it waits
    // behind after a nextSteps change (MOD-713, MOD-801).
    if (prFetching && !cached) prCheck = 'waiting'
  }
  return built(
    nextStepsView({
      steps,
      marketplace: market,
      ...(dropped ? { dropped } : {}),
      installed: haveNames,
      copyPrefixes,
      ...(loaded.size ? { loaded } : {}),
      listed,
      listedBy,
      pending,
      prCheck,
      ...(prReason ? { prReason } : {}),
      ...(treatedMissing.length ? { treatedMissing } : {}),
    }),
  )
}

// This plugin's own skill, by its full name or bare (a typed /show-dashboard); another plugin's same-named skill never
// counts (code review QUAL-002).
const isOwnSkill = ($: EngineInterface, name: string | undefined, skill: string) => name === skill || name === `${$.plugin.name}:${skill}`

// Whether the pane is placed: when it is not (a terminal too narrow for it), the status line carries the Dashboard summary.
let placed = true
async function openDashboard($: EngineInterface) {
  const opened = await openPane($, { id: PANE, title: TITLE }, async () => summary(await read($, rows)))
  placed = opened.isPlaced
  await syncPane($)
  // Opened with Session control on screen (kept over a hot reload): read the sessions now.
  void loadSessions($, true).catch(() => undefined)
}

// While the pane is not placed, the status line is the summary, written again after every refresh.
async function syncFallback($: EngineInterface) {
  if (placed) return
  // Cleaned and clipped like every status line (eval SEC-501).
  $.ui.status(statusText(summary(await read($, rows))))
}

function summary(list: DashboardRow[]) {
  const found = list.filter(r => r.state === 'pass').length
  return fallbackSummary(found, list.length - found)
}

type Scan = { plugins: number; withPath: number; panelFiles: number; readErrors: string[] }
// `panel` is the id of an extra panel (a `panels/<id>.json`, panel contract 4); undefined for the plugin's panel.json.
type Declared = { plugin: string; root: string; result: Check<PanelDecl>; path: string; text: string; marketplace: string | undefined; version: string; panel?: string }

// A plugin's version from its own plugin.json (T-04-07); '' when unreadable.
async function readVersion($: EngineInterface, root: string) {
  try {
    return manifestVersion(String(await $.fs.read(`${root}/.claude-plugin/plugin.json`)))
  } catch {
    return ''
  }
}

// Where to look for panel declarations: every installed plugin with a known path, and
// every registered guest that named its own root (a --plugin-dir guest, which
// installed_plugins.json does not list). Each root gives its panel.json and, from panel
// contract 4, every panels/<id>.json beside it (readPanelFiles); a plugin's first panel
// is read exactly as it was, and a bad extra file spoils only its own panel (D-22).
async function readDeclared(
  $: EngineInterface,
  installed: { name: string; marketplace: string | undefined; root: string | undefined }[],
  registered: { plugin?: string; root?: string }[],
  scan: Scan,
): Promise<Declared[]> {
  const roots = new Map<string, { name: string; marketplace: string | undefined }>()
  for (const p of installed) if (p.root) roots.set(p.root, { name: p.name, marketplace: p.marketplace })
  for (const r of registered) {
    if (r.root && !roots.has(r.root)) roots.set(r.root, { name: r.plugin ?? r.root.split('/').pop() ?? r.root, marketplace: undefined })
  }
  scan.plugins = installed.length
  scan.withPath = roots.size
  const skippedLines: string[] = []
  const found = await Promise.all(
    [...roots].map(async ([root, { name, marketplace }]): Promise<Declared[]> => {
      // `$` itself is never passed as a value, so the two calls the reader needs are wrapped here.
      const read = await readPanelFiles({ read: path => $.fs.read(path), list: path => $.fs.list(path), stat: path => $.fs.stat(path) }, root)
      for (const err of read.readErrors) scan.readErrors.push(`${err.file} of ${name}: ${plainReadWhy(err.why)}`)
      // One line a plugin, after its real read errors and named by a few names at most, so odd file names never crowd one out.
      if (read.skipped.length > 0) {
        const shown = read.skipped.slice(0, 3).join(', ')
        skippedLines.push(`panels/ of ${name}: not read, not a safe panel file name: ${shown}${read.skipped.length > 3 ? ` and ${read.skipped.length - 3} more` : ''}`)
      }
      if (read.files.length === 0) return []
      scan.panelFiles += read.files.length
      const version = await readVersion($, root)
      return read.files.map((f): Declared => ({ plugin: name, root, path: f.path, text: f.text, marketplace, version, result: f.result, ...(f.panel === undefined ? {} : { panel: f.panel }) }))
    }),
  )
  scan.readErrors.push(...skippedLines)
  return found.flat()
}

// The schema plus AIQA rules, in Python, off the drawing path. One panel.json
// at a time, each result cached by its hash and the runner version.
// Keys whose check is running, so overlapping refreshes never start the same
// Python check twice (review finding 3).
const running = new Set<string>()

async function fullCheck($: EngineInterface, declared: Declared[]) {
  for (const d of declared) {
    if (!d.result.ok) continue
    const key = cacheKey(d.plugin, d.result.panel.id)
    if (running.has(key)) continue
    running.add(key)
    try {
      await checkOne($, d, key)
    } finally {
      running.delete(key)
    }
  }
}

async function checkOne($: EngineInterface, d: Declared, key: string) {
  if (!d.result.ok) return
  {
    const hash = checkHash(d.text, d.marketplace, hostMarketplace, d.panel !== undefined)
    const cached = (await $.store.get(key)) as CachedCheck | undefined
    let result = cached?.result
    if (!result || needsRun(cached, hash)) {
      const argv = ['python3', `${$.plugin.root}/validators/panel_check.py`, '--panel', d.path, '--plugin', d.plugin]
      if (d.marketplace) argv.push('--marketplace', d.marketplace)
      if (hostMarketplace) argv.push('--host-marketplace', hostMarketplace)
      // A panels/<id>.json is also held to its file name and to panel contract 4 (panel_check.py --extra).
      if (d.panel !== undefined) argv.push('--extra', d.panel)
      const started = Date.now()
      try {
        const ran = await $.process.run(argv, { timeoutMs: 15000 })
        // A run killed at the timeout reads as exit 1 with no output.
        const timedOut = ran.exitCode !== 0 && !String(ran.stdout ?? '').trim() && Date.now() - started >= 14000
        result = readCheckOutput(timedOut ? 124 : ran.exitCode ?? 1, String(ran.stdout ?? ''))
      } catch (err) {
        result = readCheckOutput(/time/i.test(String(err)) ? 124 : 127, '')
      }
      // A result that says why nothing ran is not cached, so installing
      // PyYAML or jsonschema shows on the next refresh.
      if (result.status !== 'not-checked') await $.store.set(key, { hash, runnerVersion: RUNNER_VERSION, result })
    }
    const done = result
    await update($, fullChecks, all => ({ ...all, [`${d.plugin}:${d.result.ok ? d.result.panel.id : ''}`]: done }))
  }
}

// Whether the registry already holds this setPanel's exact view (MOD-202). A failed read is a
// change: refreshing is always safe, skipping on a guess is not.
async function heldAlready($: EngineInterface, call: Registered): Promise<boolean> {
  try {
    return viewUnchanged(await $.modKit.listPanels(), call)
  } catch {
    return false
  }
}

async function refresh($: EngineInterface) {
  const run = ++lastRun
  await update($, status, s => ({ ...s, checking: true }))
  try {
    // A noun cannot be read as a value, so a missing kit shows up as a throw.
    let kitContract: number
    try {
      kitContract = await $.modKit.contractVersion()
    } catch {
      // The marketplace this Dashboard came from, read from the install record itself, since mod-kit (which would say) is
      // missing; no name is written here (T-12-37, code review of PR 712).
      const cfg = configDirOf($.plugin.root, await orEmpty($.env.get('CLAUDE_CONFIG_DIR')), await orEmpty($.env.get('HOME')))
      const from = cfg ? installMarketplace(await readOr($, `${cfg}/plugins/installed_plugins.json`), $.plugin.name, $.plugin.root) : undefined
      if (run === lastRun) {
        await update($, status, s => ({ ...s, checking: false, kitMissing: `mod-kit is not loaded: install it with /plugin install mod-kit${from ? `@${from}` : ''}`, checkedAt: 0 }))
        await update($, rows, () => [])
      }
      return
    }
    const scan: Scan = { plugins: 0, withPath: 0, panelFiles: 0, readErrors: [] }
    const installed = await $.modKit.installedPlugins()
    installedNames = new Set(installed.map(p => p.name))
    installedRecords = installed.map(p => ({ name: p.name, ...(p.root ? { root: p.root } : {}) }))
    // The marketplace this Dashboard was installed from, for PNL-003: only a name we would print.
    const hostFrom = installed.find(p => p.name === $.plugin.name)?.marketplace
    hostMarketplace = hostFrom && MARKETPLACE_OK.test(hostFrom) ? hostFrom : undefined
    const registered = verifyGuests(await $.modKit.listPanels(), installed)
    const copies = oneCopyEach(withoutHostPanels(await readDeclared($, installed, registered, scan), $.plugin.root), new Set(registered.map(r => `${r.plugin ?? ''}\n${r.root ?? ''}`)))
    const declared = copies.kept
    // Home (T-12-37): that marketplace plus the ones ticked in the marketplaces setting; their panels never ask.
    const homeSetting = await settingOf($, 'marketplaces')
    const homes = homeMarketplaces(hostMarketplace, homeSetting)
    // The marketplaces unticked in "Show panels from these marketplaces" (T-12-44): their panels are not shown. A file that cannot be read
    // fails closed (eval of PR 800, SEC-F1): the person may have unticked a marketplace, so every one is held back until it can be read,
    // and the line under Not shown says why. Showing what may have been switched off would be the worse mistake.
    const hiddenRead = await readHiddenMarketplaces(settingsIO($)).then(list => ({ list, readable: true }), () => ({ list: [] as string[], readable: false }))
    guestCopies = copies.copies
    // Guests that declare settings (contract 6): their old userConfig values are carried over once, and the Config panel lists them.
    guestDecls = guestDeclsOf(declared, kitContract, HOST_CONTRACT)
    // Every marketplace added on this machine, not only the ones a panel plugin is installed from (2026-12-11).
    // A failed read of that list never takes the refresh down: the installed marketplaces are still offered.
    const knownRead = await readKnown($).catch(() => ({ known: undefined as unknown }))
    knownMarketplaces = marketplaceChoices(knownRead.known, [...installed.map(p => p.marketplace), ...declared.map(d => d.marketplace)])
    // The hosts a node's pull request link may open on (panel contract 8): github.com and where each marketplace was added from.
    linkHosts = [...new Set(['github.com', ...marketplaceHosts(knownRead.known)])]
    const off = hiddenRead.readable ? hiddenRead.list : [...new Set([...installed.map(p => p.marketplace), ...declared.map(d => d.marketplace), ...knownMarketplaces])]
    // An old value that was not one of the choices is said once, in plain words: the carrying over is done once.
    for (const note of (await migrateGuests(settingsIO($), guestDecls, guestSources()).catch(() => ({ wrote: false, notes: [] as string[] }))).notes) $.ui.toast(statusText(note))
    // An open Config panel lists the guests as this refresh found them.
    if (await read($, configOpen)) void loadConfig($, true).catch(() => undefined)
    // The pane counts a broken row and lists it under Not shown with the reason.
    const next = await nextStepRowOf($, installed)
    const list = [next, ...panelRows(declared, registered, kitContract)]
    // A guest's link that is not a pull request address was dropped from its tree: say so once per panel and count (Must Fix 1 of the eval of PR 800).
    for (const row of list) {
      const n = row.droppedLinks ?? 0
      const told = `${row.plugin ?? ''}/${row.id}:${n}`
      if (n > 0 && !toldDropped.has(told)) {
        toldDropped.add(told)
        $.ui.toast(statusText(`${row.title}: ${n} link${n === 1 ? ' was' : 's were'} dropped because ${n === 1 ? 'its address is' : 'their addresses are'} not a pull request address on https`))
      }
    }
    // Versions on screen (T-04-07): this host's, the kit's, each guest's.
    const host = await readVersion($, $.plugin.root)
    let kit = ''
    try {
      kit = await $.modKit.version()
    } catch {
      // A kit older than 0.4.0 has no version method; the line says unknown.
    }
    // A newer installed copy than the running one (the refresh button, 2026-11-07).
    // The host's running version is its own root's; the kit's, what it reports.
    const updates: string[] = []
    for (const [name, runningVersion] of [['marketplace-dashboard', host], ['mod-kit', kit]] as const) {
      const root = installed.find(p => p.name === name && p.root)?.root
      if (root) {
        const notice = updateNotice(name, runningVersion, await readVersion($, root))
        if (notice) updates.push(notice)
      }
    }
    const versions: Record<string, string> = { 'mod-kit': kit }
    for (const d of declared) versions[d.plugin] = d.version
    const where: Record<string, string | null> = {}
    const answers: Consents = {}
    for (const d of declared) {
      where[d.plugin] = d.marketplace ?? null
      const key = consentKey(panelKey(d.plugin, d.panel), d.marketplace)
      const stored = await $.store.get(key)
      if (stored === 'show' || stored === 'hide') answers[key] = stored
    }
    if (run === lastRun) {
      await update($, marketplaces, () => where)
      await update($, consents, () => answers)
      // The homes and the loaded plugins land before the rows, so no draw pairs new rows with old homes (code review of PR 712).
      await update($, status, () => ({ checking: false, kitMissing: '', checkedAt: Date.now(), scanned: scan, versions: { host, kit, plugins: versions, updates }, homes, off, ...(hiddenRead.readable ? {} : { offUnreadable: true }) }))
      await update($, rows, () => list)
      await syncFallback($)
      void loadDecision($).catch(() => undefined)
      void fullCheck($, declared).catch(() => undefined)
    }
  } finally {
    if (run === lastRun) await update($, status, s => ({ ...s, checking: false }))
  }
}

// Session control (2026-11-14): every live session on this machine, read at most every 10 s.
const QB_EVERY_MS = 10_000
const MAX_SESSION_FILES = 80
let qbRun = 0
// The newest read already shown: an older read that ends later never replaces it, and a newer read
// still running never holds back one that has ended (0.12.0: the Dashboard tab reads too, so reads overlap).
let qbShown = 0
// When the Dashboard tab last read the sessions alone (its own 10 s throttle, since `loaded` is the board's).
let sessionsAt = 0
async function readSessions($: EngineInterface, home: string): Promise<{ list: SessionListState['sessions']; note: string }> {
  const cfg = await orEmpty($.env.get('CLAUDE_CONFIG_DIR'))
  const dir = `${cfg || `${home}/.claude`}/sessions`
  const entries = await $.fs.list(dir).catch(() => undefined)
  if (!entries) return { list: [], note: 'could not list the sessions folder' }
  // The newest records first, so old ones left by a crash never push a live one past the cap.
  const files = entries.filter(x => x.kind === 'file' && isRecordFile(x.name)).sort((a, b) => b.mtimeMs - a.mtimeMs).slice(0, MAX_SESSION_FILES)
  const records = (await Promise.all(files.map(async f => parseSessionRecord(await readOr($, `${dir}/${f.name}`))))).filter((r): r is SessionRecord => r !== undefined)
  if (records.length === 0) return { list: [], note: SESSIONS_EMPTY }
  const ps = await $.process.run(psArgv(records.map(r => r.pid))).catch(() => undefined)
  // ps's run times count back from this moment, so it is taken as soon as ps answers, before the other reads below
  // (code review, PR 704). Date.now(), not $.clock: this also runs from work a hook started but did not await (gotchas.md).
  const psAt = Date.now()
  // ps exits 1 when some pid is gone; its stdout still lists the live ones.
  if (!ps) return { list: [], note: 'could not ask ps which sessions are running' }
  const me = await $.session.id().catch(() => '')
  // Where each lives: its terminal from the same ps call, the app above it (every process and its
  // parent, so a session in iTerm2 or an editor is not taken for a tab), and tmux's panes (no tmux server is
  // no panes). The two reads are independent, so they run together.
  const ttys = parsePsTty(ps.stdout)
  const [tmux, procsOut] = await Promise.all([
    $.process.run(TMUX_PANES_ARGV, { timeoutMs: 5000 }).catch(() => undefined),
    $.process.run(PROCS_ARGV, { timeoutMs: 5000 }).then(r => r.stdout, () => ''),
  ])
  const panes = tmux?.exitCode === 0 ? parseTmuxPanes(tmux.stdout) : parseTmuxPanes('')
  const procs = parseProcs(procsOut)
  // A pid whose process is not the one its record names (procStart) is a reused pid, not that session (review
  // 2026-12-07; never by startedAt, which a /clear or resume moves: code review, PR 704).
  const alive = parsePs(ps.stdout)
  for (const pid of reusedPids(records, parsePsStarts(ps.stdout, psAt))) alive.delete(pid)
  const list = sidebarSessions(records, alive, me, home).map(s => {
    const tty = ttys[s.pid] ?? ''
    const app = tty ? appOf(s.pid, procs) : ''
    return { ...s, tty, app, ...whereOf({ kind: s.kind, tty, jobId: s.jobId, app }, panes) }
  })
  // Whether each needs a plugin reload: an installed copy newer than when it
  // started, or (for a session running this dashboard) last reloaded.
  const copies = await installedNow($, cfg || `${home}/.claude`)
  const dash = await dashHome($)
  // A /reload-plugins this Dashboard typed into a session counts as its last reload (0.12.0).
  const sentAt = parseReloadsSent(await readOr($, `${dash}/${RELOADS_FILE}`))
  const withReload = await Promise.all(list.map(async sess => {
    const snap = snapshotPath(dash, sess.sessionId)
    const loaded = snap ? loadedAtOf(await readOr($, snap)) : 0
    const behind = needsReload(Math.max(sess.startedAt, loaded, sentAt[sess.sessionId] ?? 0), copies, sess.cwd)
    return { ...sess, reload: reloadText(behind), behind }
  }))
  // Tab titles change other sessions (tmux options, pending renames), so only when the person turned the titleSessions
  // setting on (T-12-36, decision 6: off by default).
  if (await titlesOn($)) void titleSessions($, withReload)
  return { list: withReload, note: '' }
}

// Tab titles that match the Dashboard's names (0.11.1). A tmux session that runs a Claude session gets
// tmux titles on, titled with that name (tmuxTitleArgvs); a session whose raw name still has the rename
// leftover gets a pending rename to its clean name, which the plugin that applies renames makes its name (and so
// its tab title) at its next prompt. Each is done once per process for a name, and a pending rename that
// is already waiting is left alone. Not awaited: the sessions list never waits on it.
const titledTmux = new Set<string>()
const tidied = new Set<string>()
async function titleSessions($: EngineInterface, list: SessionListState['sessions']) {
  // With redact on no tmux title is set. A tab title is a line anyone looking at the screen can read, but a placeholder ("Session 3")
  // is not a name Open's tab lookup can find (it looks for the real label and the tmux name), it follows the list position, which
  // re-sorts, and it would outlive the setting. So with redact on the tab keeps tmux's own session name, which Open finds.
  const redact = await redactNow($)
  const queueRenames = await renameOn($)
  for (const s of list) {
    if (s.where === 'tmux' && s.tmux && !redact && !titledTmux.has(`${s.tmux}\n${s.label}`)) {
      titledTmux.add(`${s.tmux}\n${s.label}`)
      for (const argv of tmuxTitleArgvs(s.tmux, s.label)) await $.process.run(argv, { timeoutMs: 5000 }).catch(() => undefined)
    }
    const tidy = queueRenames ? tidyName(s) : ''
    if (tidy && !tidied.has(s.sessionId)) {
      tidied.add(s.sessionId)
      const paths = titlesPaths(await titlesDir($).catch(() => ''), s.sessionId)
      if (paths && !(await readOr($, paths.pending)).trim()) await writeNew($, paths.pending, pendingText(tidy)).catch(() => undefined)
    }
  }
}

// The installed plugin copies and when each version folder was made, at most
// once a minute (about 100 stats).
let copiesCache: { at: number; list: InstalledCopy[] } | undefined
async function installedNow($: EngineInterface, configDir: string): Promise<InstalledCopy[]> {
  const now = Date.now()
  if (copiesCache && now - copiesCache.at < 60_000) return copiesCache.list
  const found = installedCopies(await readOr($, `${configDir}/plugins/installed_plugins.json`))
  const stats = (await Promise.all(found.map(async c => {
    const st = await $.fs.stat(c.path).catch(() => undefined)
    return st ? { key: c.key, name: c.name, version: c.version, mtimeMs: st.mtimeMs, ...(c.projectPath ? { projectPath: c.projectPath } : {}) } : undefined
  }))).filter((c): c is InstalledCopy => c !== undefined)
  // installed-seen.json keeps when each version was first seen, shared by every session.
  const seenPath = `${await dashHome($)}/installed-seen.json`
  const prev = parseSeen(await readOr($, seenPath))
  const seen = mergeSeen(prev, stats)
  if (JSON.stringify(seen) !== JSON.stringify(prev)) await writeWhole($, seenPath, `${JSON.stringify(seen, null, 2)}\n`).catch(() => undefined)
  const list = seenCopies(seen)
  copiesCache = { at: now, list }
  return list
}

async function loadSessions($: EngineInterface, force = false) {
  const now = await clockNow($)
  if (!force && sessionsAt && now - sessionsAt < QB_EVERY_MS) return
  sessionsAt = now || 1
  const run = ++qbRun
  const home = await orEmpty($.env.get('HOME'))
  const found = await readSessions($, home).catch(() => ({ list: [] as SessionListState['sessions'], note: 'could not read the sessions' }))
  // The newest read already shown wins: an older read that ends later never replaces it.
  if (run < qbShown) return
  qbShown = run
  await update($, sessionList, v => ({ ...v, loaded: true, sessions: found.list, sessionsNote: found.note, loadedAt: now }))
}

// The message button (T-12-04): /message-session sid:<id> <text> sends a
// background message with $.session.send, asking for a reply in a fixed shape;
// the reply is read back in session.receive and shown under that session.
async function registerMessageCommand($: EngineInterface) {
  await $.command.register({ name: MESSAGE_COMMAND, description: 'Send a background message to another Claude session on this machine', argumentHint: 'sid:<first 8 of its id> <message>', immediate: true })
}

const hhmm = (ms: number) => {
  const d = new Date(ms)
  return `${String(d.getHours()).padStart(2, '0')}:${String(d.getMinutes()).padStart(2, '0')}`
}

async function sendMessage($: EngineInterface, args: string): Promise<string> {
  const parsed = parseMessageArgs(args)
  if (!parsed) return `Usage: /${MESSAGE_COMMAND} sid:<first 8 of the session id> <message>. Press a session in the Dashboard sidebar to start one.`
  // Always a fresh list: the atom is only as new as the last look at a tab.
  await loadSessions($, true).catch(() => undefined)
  const qb = await read($, sessionList)
  const { found, problem } = resolveTarget(parsed.target, qb.sessions)
  // With no id for this session, nothing says which row is this one.
  if (found && !qb.sessions.some(s => s.isThis)) return 'Not sent: this session could not be told apart from the others.'
  if (!found) return await redactedText($, `Not sent: ${notSentProblem(await redactNow($), problem ?? '')}.`, qb.sessions)
  const me = qb.sessions.find(s => s.isThis)
  const myId = await $.session.id().catch(() => '')
  const from = { name: me?.label ?? myId.slice(0, 8), short: me?.short ?? myId.slice(0, 8) }
  const sent = await $.session.send({ to: { sessionId: found.sessionId }, text: framedMessage(parsed.text, from) }).catch((err: unknown) => ({ isDelivered: false as const, reason: String((err as Error)?.message ?? err) }))
  if (!sent.isDelivered) return await redactedText($, `Not sent to ${found.label} (sid:${found.short}): ${sent.reason}`, qb.sessions)
  await update($, messages, m => ({ ...m, sent: { ...m.sent, [found.short]: { at: Date.now(), to: found.label } } }))
  return await redactedText($, `Sent to ${found.label} (sid:${found.short}). Its reply shows under it in the Dashboard sidebar. A session in another permission mode holds the message until its person accepts it.`, qb.sessions)
}

async function pressSession($: EngineInterface, short: string, label: string) {
  // A fill replaces the draft, so a half-typed prompt is left alone (an earlier press's command is not a draft).
  const draft = (await $.prompt.read().catch(() => ({ text: '' }))).text ?? ''
  if (draft.trim() && !draft.startsWith(`/${MESSAGE_COMMAND} `)) {
    $.ui.toast(`The prompt box has a draft. Send or clear it, or type /${MESSAGE_COMMAND} sid:${short} and your message`)
    return
  }
  const filled = await $.prompt.fill({ text: `/${MESSAGE_COMMAND} sid:${short} ` }).catch(() => ({ isFilled: false }))
  // Said through redactedText: with the setting turned on since the table was drawn, its row may still hold the real name.
  $.ui.toast(await redactedText($, filled.isFilled ? `Type your message to ${label} and press Enter` : `Type /${MESSAGE_COMMAND} sid:${short} and your message`))
}

// The Open button: bring the session's terminal tab to the front, or open a
// background or detached tmux session in a new tab. Which terminal, and whether
// a tmux session is attached, are read at the press; osascript waits on the
// macOS Automation prompt the first time, so the timeout is long.
// Answers whether the tab was brought forward or opened, and the words said (review of PR 708: Reload plugins with typing
// off says "paste it into X" only when it was).
async function openSession($: EngineInterface, sessionId: string): Promise<{ ok: boolean; text: string }> {
  if (opening.has(sessionId)) {
    $.ui.toast('Still waiting on the terminal for that session')
    return { ok: false, text: 'still waiting on the terminal for that session' }
  }
  opening.add(sessionId)
  const say = (text: string, level: OpenStates[string]['level']) => update($, openState, v => ({ ...v, [sessionId]: { text, level, at: Date.now() } }))
  try {
    await say('opening...', 'info')
    return await openSessionNow($, sessionId, say)
  } finally {
    opening.delete(sessionId)
  }
}
// The `terminal` setting (plugin.json userConfig): which terminal a new tab opens in. `auto` and anything else leave it to
// pickTerminal's other rules, so a failed read is `auto`.
async function readTerminalSetting($: EngineInterface): Promise<string> {
  try {
    const row = (await ownRows($)).find(r => r.key === 'marketplace-dashboard.terminal')
    return typeof row?.value === 'string' ? row.value : 'auto'
  } catch {
    return 'auto'
  }
}
// The `typeIntoSessions` setting (decision 5, review 2026-12-07): typing into other sessions is opt in, off by default. Read
// at every press, so a change in /config counts at once; a failed read is off.
async function typingOn($: EngineInterface): Promise<boolean> {
  try {
    const row = (await ownRows($)).find(r => r.key === 'marketplace-dashboard.typeIntoSessions')
    return row?.value === true || row?.value === 'true'
  } catch {
    return false
  }
}
// One of this plugin's own settings, as /config holds it (undefined when it cannot be read). Each name is spelled at its call.
async function settingOf($: EngineInterface, name: string): Promise<unknown> {
  try {
    return (await ownRows($)).find(r => r.key === `marketplace-dashboard.${name}`)?.value
  } catch {
    return undefined
  }
}
// The `titleSessions` setting (T-12-36, decision 6): tmux titles and tidied names for other sessions, off by default.
async function titlesOn($: EngineInterface): Promise<boolean> {
  const v = await settingOf($, 'titleSessions')
  return v === true || v === 'true'
}
// The `renameSuggestions` setting (final polish F7): the rename files are for a plugin that suggests session names and applies them,
// which a public install lacks, so nothing is written to or read from the session-titles folder unless the person turned it on.
async function renameOn($: EngineInterface): Promise<boolean> {
  const v = await settingOf($, 'renameSuggestions')
  return v === true || v === 'true'
}
// Redact mode for a line the Dashboard says, as against one it draws in the table: a toast, a result under a row, the answer to
// Message. The text is read against the sessions the table draws, so each real name in it is the name drawn for that session.
// What a press does is never changed: only what is said.
// The names are read from the table's list AND the fresh read the press just made (`fresh`), so a session renamed or started since the table
// was drawn is swapped too; a name no list holds is masked by the shape of its line. The swap is made on the raw text and the line is
// cleaned (safeText) after it, so a label with a control character in it still matches.
async function redactedText($: EngineInterface, text: string, fresh: SessionListState['sessions'] = []): Promise<string> {
  if (!(await redactNow($))) return safeText(text)
  return safeText(redactText(true, knownNames((await read($, sessionList)).sessions, fresh), text))
}
// The redact setting, read when a line is said or a name drawn. It fails closed: a /config that cannot be read counts as on (redactFrom).
async function redactNow($: EngineInterface): Promise<boolean> {
  try {
    return redactFrom(await ownRows($))
  } catch {
    return redactFrom(undefined)
  }
}
// Typing off: the Reload plugins press goes to the session's tab and puts /reload-plugins on the clipboard instead, so
// the person pastes it there. Nothing is read or typed.
async function copyReloadAndGo($: EngineInterface, sessionId: string, label: string) {
  const went = await openSession($, sessionId)
  const done = await $.ui.copy({ text: RELOAD_TEXT }).catch(() => ({ isCopied: false as const, reason: 'no-clipboard' }))
  if (!done.isCopied) return void $.ui.toast(`Could not copy ${RELOAD_TEXT}: type it in that session`)
  $.ui.toast(await redactedText($, went.ok ? TYPING_OFF_COPIED(label) : TYPING_OFF_NO_TAB(went.text)))
}
async function openSessionNow($: EngineInterface, sessionId: string, say:(text: string, level: OpenStates[string]['level']) => Promise<unknown>): Promise<{ ok: boolean; text: string }> {
  // Every answer is told and returned: ok only when the tab was brought forward or opened. It is given the RAW line: the names in it
  // are swapped against the table's list and the fresh read below, and only then is it cleaned.
  let seen: SessionListState['sessions'] = []
  const tell = async (said: string, level: OpenStates[string]['level']) => {
    const text = await redactedText($, said, seen)
    $.ui.toast(text)
    await say(text, level)
    return { ok: level === 'ok', text }
  }
  // A fresh read of the sessions: the row's tty, app and job id are only as new as the last look at the tab.
  const home = await orEmpty($.env.get('HOME'))
  const fresh = await readSessions($, home).catch(() => ({ list: [] as SessionListState['sessions'], note: '' }))
  seen = fresh.list
  const sess = fresh.list.find(s => s.sessionId === sessionId)
  if (!sess) return tell('That session has ended', 'warn')
  const [config, procsOut, clients, windowsOut] = await Promise.all([
    readOr($, `${home}/.claude/terminal-snapshots/config`),
    $.process.run(PROCS_ARGV, { timeoutMs: 5000 }).then(r => r.stdout, () => ''),
    $.process.run(TMUX_CLIENTS_ARGV, { timeoutMs: 5000 }).then(r => (r.exitCode === 0 ? r.stdout : ''), () => ''),
    // The tmux window of the session's pane, so the press can select it before it focuses the tab.
    sess.where === 'tmux' ? $.process.run(TMUX_WINDOWS_ARGV, { timeoutMs: 5000 }).then(r => (r.exitCode === 0 ? r.stdout : ''), () => '') : '',
  ])
  const setting = await readTerminalSetting($)
  const terminal = pickTerminal(config, procsOut, setting)
  const windows = parseTmuxWindows(windowsOut)
  const window = sess.tty && Object.hasOwn(windows, sess.tty) ? (windows[sess.tty] ?? '') : ''
  const panes = parseTmuxWindowPanes(windowsOut)
  const pane = sess.tty && Object.hasOwn(panes, sess.tty) ? (panes[sess.tty] ?? '') : ''
  const plan = openPlan({ kind: sess.kind, where: sess.where ?? '', tmux: sess.tmux ?? '', tty: sess.tty ?? '', name: sess.name, label: sess.label, cwd: sess.cwd, jobId: sess.jobId ?? '', app: sess.app ?? '', sessionId: sess.sessionId, window, pane }, terminal, `${$.plugin.root}/scripts/open-in-tab.sh`, parseTmuxClients(clients, parseProcs(procsOut)))
  if (plan.kind === 'none') return tell(`Cannot open ${sess.label}: ${plan.why}`, 'warn')
  // A tmux session with several windows: select this session's own window, then its pane, first. A failure
  // (a non-zero exit, or a run that could not start) is not fatal, the tab is still brought forward, but it is told.
  let selectFailed = 0
  if (plan.kind === 'focus') {
    for (const argv of plan.before) {
      const r = await $.process.run(argv, { timeoutMs: 5000 }).catch(() => undefined)
      if (!r || r.exitCode !== 0) selectFailed++
    }
  }
  // process.run rejects both when osascript cannot start and when it is still running at the timeout, and a
  // killed run can also come back as a bare exit 1: only the time taken tells them apart (mod-kit's gotchas).
  const started = Date.now()
  const ran = await $.process.run(plan.argv, { timeoutMs: OPEN_TIMEOUT_MS }).catch(() => undefined)
  const late = Date.now() - started >= OPEN_TIMEOUT_MS - 500
  const end: RunEnd = late && (!ran || (ran.exitCode !== 0 && !String(ran.stdout).trim() && !String(ran.stderr ?? '').trim())) ? 'late' : ran ? { exitCode: ran.exitCode, stdout: String(ran.stdout), stderr: String(ran.stderr ?? '') } : 'nostart'
  const res = withSelectNote(openResult(plan, end), selectFailed)
  const said = await tell(res.text + settingNote(setting, plan.kind, res.ok), res.ok ? 'ok' : 'warn')
  return { ok: res.ok, text: said.text }
}

const reloadTarget = (sess: SessionListState['sessions'][number]): ReloadTarget => ({ kind: sess.kind, where: sess.where ?? '', tmux: sess.tmux ?? '', tty: sess.tty ?? '', name: sess.name, label: sess.label, cwd: sess.cwd, jobId: sess.jobId ?? '', app: sess.app ?? '', status: sess.status })

// The one way /reload-plugins is typed into a session, for the Reload plugins press and for Reload all: the
// tmux keys (text as literal keys, then Enter) or the Terminal and Ghostty scripts, then the answer in words, and
// a record of the reload when it was sent. Nothing else is ever sent: no erase key, no other text.
// `guard` (tmux only; Reload all passes it for a box that held a suggestion) stands between the text and its Enter:
// the text goes, `guard` reads the box again, and Enter goes only when it says the box holds exactly the text. When
// it says no, Enter is not pressed and nothing is cleared: the session is left with the text in its box.
// A terminal typed into by its id (`id`, Ghostty, 0.46.0) always has a guard: the text, then the box read again, then Enter.
// Timed like the Open press: the first run of a script waits on the macOS Automation prompt.
async function runTimed($: EngineInterface, argv: string[]): Promise<RunEnd> {
  const started = Date.now()
  const ran = await $.process.run(argv, { timeoutMs: OPEN_TIMEOUT_MS }).catch(() => undefined)
  const late = Date.now() - started >= OPEN_TIMEOUT_MS - 500
  return late && (!ran || (ran.exitCode !== 0 && !String(ran.stdout).trim() && !String(ran.stderr ?? '').trim())) ? 'late' : ran ? { exitCode: ran.exitCode, stdout: String(ran.stdout), stderr: String(ran.stderr ?? '') } : 'nostart'
}
async function sendReload($: EngineInterface, sessionId: string, plan: Exclude<ReloadPlan, { kind: 'none' }>, guard?: () => Promise<boolean>, id = ''): Promise<{ ok: boolean; text: string }> {
  let end: RunEnd = 'nostart'
  if (guard && plan.kind === 'osa') return { ok: false, text: `Not typed into ${plan.say}: only a tmux box can be checked before Enter` }
  if (plan.kind === 'id') {
    const text = idTypeArgv(plan.app, id, 'text')
    const enter = idTypeArgv(plan.app, id, 'enter')
    if (!guard || text.length === 0 || enter.length === 0) return { ok: false, text: `Not typed into ${plan.say}: its tab was not found` }
    end = await runTimed($, text)
    if (end === 'late' || end === 'nostart' || end.exitCode !== 0 || end.stdout.trim() !== 'ok') return reloadResult(plan, end)
    // Enter only once the box is read to hold exactly the text: otherwise it is left as it is, nothing cleared.
    if (!(await guard())) return { ok: false, text: LEFT_WITH_TEXT(plan.say) }
    end = await runTimed($, enter)
  } else if (plan.kind === 'tmux') {
    for (const [n, argv] of plan.argvs.entries()) {
      // The second send is Enter: with a guard, only after the box was read again and holds the text alone.
      if (n === 1 && guard && !(await guard())) return { ok: false, text: LEFT_WITH_TEXT(plan.say) }
      const r = await $.process.run(argv, { timeoutMs: 5000 }).catch(() => undefined)
      end = r ? { exitCode: r.exitCode, stdout: String(r.stdout), stderr: String(r.stderr ?? '') } : 'nostart'
      if (end === 'nostart' || end.exitCode !== 0) break
    }
  } else {
    end = await runTimed($, plan.argv)
  }
  const res = reloadResult(plan, end)
  if (res.ok) await recordReloadSent($, sessionId).catch(() => undefined)
  return res
}

// The Reload plugins button (0.12.0): type /reload-plugins and Enter into an idle session's terminal.
// Shares the Open button's in-flight guard and result line, so the two never race on one session.
async function reloadSession($: EngineInterface, sessionId: string) {
  if (opening.has(sessionId)) return void $.ui.toast('Still waiting on the terminal for that session')
  opening.add(sessionId)
  // Told as the raw line: the names are swapped against the table's list and the fresh read, then it is cleaned.
  let seen: SessionListState['sessions'] = []
  const tell = async (said: string, level: OpenStates[string]['level']) => {
    const text = await redactedText($, said, seen)
    $.ui.toast(text)
    await update($, openState, v => ({ ...v, [sessionId]: { text, level, at: Date.now() } }))
  }
  try {
    // The setting is read again here: it may have been turned off since the question was drawn.
    if (!(await typingOn($))) return void (await tell(TYPING_OFF_ONE, 'warn'))
    await tell(`typing ${RELOAD_TEXT}...`, 'info')
    // Fresh: its state must be idle now, not when the list was last read.
    const home = await orEmpty($.env.get('HOME'))
    const fresh = await readSessions($, home).catch(() => ({ list: [] as SessionListState['sessions'], note: '' }))
    seen = fresh.list
    const sess = fresh.list.find(s => s.sessionId === sessionId)
    if (!sess) return void (await tell('That session has ended', 'warn'))
    const ids = sess.where === 'tmux' ? await $.process.run(TMUX_PANE_IDS_ARGV, { timeoutMs: 5000 }).then(r => (r.exitCode === 0 ? r.stdout : ''), () => '') : ''
    const paneIds = parsePaneIds(ids)
    const target = reloadTarget(sess)
    const plan = reloadPlan(target, paneIds)
    if (plan.kind === 'none') return void (await tell(`Not typed into ${sess.label}: ${plan.why}`, 'warn'))
    // 0.29.2: the box is read first, as Reload all reads it (same classifier, same send): only an empty box, or one that
    // holds only a suggestion, gets the text. A terminal app the table marks unreadable (terminals.ts; none since 0.46.0,
    // when Ghostty became readable by id) would type after the confirm. Any other session that cannot be read is skipped.
    const reader = readerFor(target, paneIds)
    // Decided by structure, not by the message: only a plan whose terminal cannot be read is ever sent unread (an app not in the table is skipped).
    const unread = reader.kind === 'none' && plan.kind === 'osa' && reader.why === unreadableWhy(plan.app)
    if (reader.kind === 'none' && !unread) return void (await tell(`Not typed into ${sess.label}: ${reader.why}`, 'warn'))
    const sent: ReloadSent = reader.kind === 'none' ? await sendReload($, sessionId, plan) : await readThenSend($, sessionId, plan, reader, false)
    if (sent.why !== undefined) return void (await tell(`Not typed into ${sess.label}: ${sent.why}`, 'warn'))
    const res = sent
    await tell(res.text, res.ok ? 'ok' : 'warn')
    // Read the list again so the needs-reload mark goes.
    if (res.ok) void loadSessions($, true).catch(() => undefined)
  } finally {
    opening.delete(sessionId)
  }
}
// When this Dashboard last typed /reload-plugins into each session, shared by every Dashboard on the
// machine (dash home), so the mark stays gone in each of them. Kept to the newest 200 sessions.
const RELOADS_FILE = 'reloads-sent.json'
function parseReloadsSent(text: string): Record<string, number> {
  try {
    const raw = JSON.parse(text) as Record<string, unknown>
    const out: Record<string, number> = Object.create(null) as Record<string, number>
    for (const [k, v] of Object.entries(raw ?? {})) if (/^[0-9a-f-]{8,}$/i.test(k) && typeof v === 'number') out[k] = v
    return out
  } catch {
    return Object.create(null) as Record<string, number>
  }
}
async function recordReloadSent($: EngineInterface, sessionId: string) {
  const path = `${await dashHome($)}/${RELOADS_FILE}`
  const now = { ...parseReloadsSent(await readOr($, path)), [sessionId]: Date.now() }
  const kept = Object.fromEntries(Object.entries(now).sort((a, b) => b[1] - a[1]).slice(0, 200))
  await writeWhole($, path, `${JSON.stringify(kept, null, 2)}\n`)
}

// Reload all (T-12-20). Two steps with the person's confirm between them, and nothing is typed in the first:
// `checkReloadAll` reads the screen of every session that is behind (never this one) and says who would get
// /reload-plugins and who is skipped with a reason; `runReloadAll` reads each screen again right before typing and
// types only into a box that is still empty or holds only a dim suggestion (0.29.1; a suggestion's text is typed first
// and Enter follows only once the box is read to hold exactly the text). Only those prompt boxes ever qualify
// (hooks/reload-all.ts); unknown is a skip; the typing is `sendReload`, the same code the one-session Reload plugins press uses.
const behindOthers = (list: SessionListState['sessions']) => list.filter(s => !s.isThis && (s.behind?.length ?? 0) > 0)
// One read: what the screen shows, and for tmux the rows and cursor it was drawn from (kept for the check made after
// typing over a suggestion). A read that found nothing has no rows, so it is never an exact box.
type ScreenRead = { screen: Screen; text: string; cursor?: Cursor }
// A reader that can read now: tmux, Terminal, or a terminal whose id was found from the session's tty (0.46.0).
type IdReader = Extract<Reader, { kind: 'id' }> & { id: string }
type Ready = Exclude<Reader, { kind: 'none' | 'id' }> | IdReader
// One screen read, or one marker find, at a time (review of PR 708, important 1 and 2): both borrow something shared, the
// clipboard or a tab's title, and two at once could leave a screen.txt path on the clipboard or a marker as a title. A
// promise chain serialises this Dashboard; a lock folder in the dashboard home (`/bin/mkdir` is atomic) serialises every
// Dashboard on the Mac. It is held from before the clipboard is saved (or the titles read) until after it is put back.
// A lock folder older than LOCK_STALE_S is one a Dashboard left behind (it was killed mid-read) and is cleared. Waiting
// longer than about 5 s gives up with SCREEN_BUSY; this Dashboard never removes a lock it did not take.
let screenTurn: Promise<unknown> = Promise.resolve()
const SCREEN_LOCK = 'screen-read.lock'
const LOCK_STALE_S = 120
async function takeScreenLock($: EngineInterface, dir: string): Promise<boolean> {
  for (let n = 0; n < 20; n++) {
    const r = await $.process.run(['/bin/mkdir', '--', dir], { timeoutMs: 5000 }).catch(() => undefined)
    if (r && r.exitCode === 0) return true
    const st = await $.process.run(['/usr/bin/stat', '-f', '%m', '--', dir], { timeoutMs: 5000 }).catch(() => undefined)
    const made = st && st.exitCode === 0 ? Number(String(st.stdout).trim()) : NaN
    if (Number.isFinite(made) && Date.now() / 1000 - made > LOCK_STALE_S) {
      await $.process.run(['/bin/rmdir', '--', dir], { timeoutMs: 5000 }).catch(() => undefined)
      continue
    }
    await $.process.run(['/bin/sleep', '0.25'], { timeoutMs: 5000 }).catch(() => undefined)
  }
  return false
}
async function withScreenLock<T>($: EngineInterface, busy: T, work: () => Promise<T>): Promise<T> {
  const before = screenTurn
  let done!: () => void
  screenTurn = new Promise<void>(r => (done = r))
  try {
    await before.catch(() => undefined)
    const home = await dashHome($)
    await $.process.run(['/bin/mkdir', '-p', '--', home], { timeoutMs: 5000 }).catch(() => undefined)
    const dir = `${home}/${SCREEN_LOCK}`
    if (!(await takeScreenLock($, dir))) return busy
    try {
      return await work()
    } finally {
      await $.process.run(['/bin/rmdir', '--', dir], { timeoutMs: 5000 }).catch(() => undefined)
    }
  } finally {
    done()
  }
}
// A title that is itself a marker (another Dashboard's find, seen mid-way) is never written back.
const MARKER_TITLE = /^cc-dash-[0-9a-f]{6,32}$/
// Finds the terminal on a session's tty (0.46.0, Ghostty): every terminal's title is read, a marker title made here is
// written to the tty (output to its screen, never input to the session), the one terminal that then carries the marker
// is the session's, and its old title is written back at once. None, or more than one, is no answer (a skip): the tab
// is never guessed. Its id is what is read and typed into from then on. Since 0.46.1 (review of PR 708) it runs under
// the screen lock, the find is tried up to 3 times 0.2 s apart (the title can take a moment to show), and the title is
// written back only when the marker was seen: with the marker never seen, no title of a terminal was changed that the
// Dashboard can see, and clearing would wipe a real one.
async function findById($: EngineInterface, reader: Extract<Reader, { kind: 'id' }>): Promise<IdReader | { why: string }> {
  return withScreenLock<IdReader | { why: string }>($, { why: SCREEN_BUSY }, () => findByIdNow($, reader))
}
async function findByIdNow($: EngineInterface, reader: Extract<Reader, { kind: 'id' }>): Promise<IdReader | { why: string }> {
  const notFound = { why: NOT_FOUND(reader.app) }
  const device = `/dev/${reader.tty}`
  const titlesRun = await runTimed($, idTitlesArgv(reader.app))
  if (titlesRun === 'late' || titlesRun === 'nostart' || titlesRun.exitCode !== 0) return notFound
  const titles = parseTitles(titlesRun.stdout)
  const marker = `cc-dash-${Array.from({ length: 12 }, () => Math.floor(Math.random() * 16).toString(16)).join('')}`
  const mark = ttyTitleArgv(device, marker)
  const find = idFindArgv(reader.app, marker)
  if (mark.length === 0 || find.length === 0) return notFound
  const wrote = await $.process.run(mark, { timeoutMs: 5000 }).catch(() => undefined)
  if (!wrote || wrote.exitCode !== 0) return notFound
  let ids: string[] = []
  for (let n = 0; n < 3 && ids.length === 0; n++) {
    if (n > 0) await $.process.run(['/bin/sleep', '0.2'], { timeoutMs: 5000 }).catch(() => undefined)
    const found = await runTimed($, find)
    ids = found === 'late' || found === 'nostart' || found.exitCode !== 0 ? [] : parseFound(found.stdout)
  }
  if (ids.length === 0) return notFound
  // The marker was seen: put the old title back. With no old title known (more than one hit, a tab that opened after the
  // titles were read, or an old title that is itself a marker) the title is cleared, and Claude Code sets its own at
  // its next change. A title with a character a title sequence cannot carry is cleared too.
  const old = ids.length === 1 ? titles.get(ids[0] ?? '') : undefined
  const before = old !== undefined && !MARKER_TITLE.test(old) ? old : ''
  const back = ttyTitleArgv(device, before)
  const restore = back.length > 0 ? back : ttyTitleArgv(device, '')
  if (restore.length > 0) await $.process.run(restore, { timeoutMs: 5000 }).catch(() => undefined)
  return ids.length === 1 && ids[0] ? { ...reader, id: ids[0] } : notFound
}
// A reader as it can read now: an `id` reader has its terminal found first.
async function readyReader($: EngineInterface, reader: Exclude<Reader, { kind: 'none' }>): Promise<Ready | { why: string }> {
  return reader.kind === 'id' ? findById($, reader) : reader
}
// The screen of a terminal found by id: its screen file (the read script borrows the clipboard only when it holds text
// alone), read and then removed, with its folder. A read that fails, or a path that is not a screen file, is unknown.
// Since 0.46.1 (review of PR 708) under the screen lock; a read that runs out of time says so; and a screen.txt path that
// is not in the strict shape is reported and removed only when it is really one folder under the real temp folder.
async function readById($: EngineInterface, reader: IdReader): Promise<ScreenRead> {
  return withScreenLock<ScreenRead>($, { screen: { kind: 'unknown', reason: SCREEN_BUSY }, text: '' }, () => readByIdNow($, reader))
}
async function removeLooseScreen($: EngineInterface, stdout: string) {
  const path = loosePath(stdout)
  const tmp = await orEmpty($.env.get('TMPDIR'))
  if (!path || !tmp) return
  const real = async (p: string) => $.process.run(['/bin/realpath', '--', p], { timeoutMs: 5000 }).then(r => (r.exitCode === 0 ? String(r.stdout).trim() : ''), () => '')
  const [realPath, realTmp] = [await real(path), await real(tmp)]
  if (!realPath || !realTmp) return
  for (const argv of looseScreenCleanup(realPath, realTmp)) await $.process.run(argv, { timeoutMs: 5000 }).catch(() => undefined)
}
async function readByIdNow($: EngineInterface, reader: IdReader): Promise<ScreenRead> {
  const nothing: ScreenRead = { screen: classifyScreen(''), text: '' }
  const run = await runTimed($, idReadArgv(reader.app, reader.id))
  if (run === 'late') return { screen: { kind: 'unknown', reason: 'its screen was not read in time' }, text: '' }
  if (run === 'nostart' || run.exitCode !== 0) return nothing
  const file = parseScreenFile(run.stdout)
  if ('why' in file) {
    await removeLooseScreen($, run.stdout)
    return { screen: { kind: 'unknown', reason: file.why }, text: '' }
  }
  const cat = await $.process.run(screenFileArgv(file.path), { timeoutMs: 5000 }).catch(() => undefined)
  for (const argv of screenFileCleanup(file.path)) await $.process.run(argv, { timeoutMs: 5000 }).catch(() => undefined)
  if (!cat || cat.exitCode !== 0 || cat.isStdoutTruncated) return nothing
  const text = String(cat.stdout)
  return { screen: classifyScreen(text, undefined, { colourOnly: true }), text }
}
async function readScreen($: EngineInterface, reader: Ready): Promise<ScreenRead> {
  const nothing: ScreenRead = { screen: classifyScreen(''), text: '' }
  if (reader.kind === 'id') return readById($, reader)
  // A tmux pane in copy mode (or any mode) takes keys for the mode, not the session, and its capture can look
  // empty: the mode is asked first, and an answer that is not "0" is a skip.
  if (reader.kind === 'tmux') {
    const m = reader.modeArgv.length ? await $.process.run(reader.modeArgv, { timeoutMs: 5000 }).catch(() => undefined) : undefined
    if (!m || m.exitCode !== 0) return nothing
    if (String(m.stdout).trim() !== '0') return { screen: { kind: 'unknown', reason: REASON.paneMode }, text: '' }
  }
  // A Terminal read can wait on the macOS Automation prompt the first time; a tmux read never does.
  const r = await $.process.run(reader.argv, { timeoutMs: reader.kind === 'terminal' ? OPEN_TIMEOUT_MS : 5000 }).catch(() => undefined)
  // A cut-off capture lost the bottom of the screen, which is where the box is: it is not read.
  if (!r || r.exitCode !== 0 || r.isStdoutTruncated) return nothing
  // The cursor line comes first in a tmux read only; a Terminal capture has no colour codes and no cursor.
  const { text, cursor } = reader.kind === 'tmux' ? parseTmuxRead(String(r.stdout)) : { text: String(r.stdout), cursor: undefined }
  return { screen: classifyScreen(text, cursor), text, ...(cursor ? { cursor } : {}) }
}
// After /reload-plugins was typed over a suggestion: read the box again until it holds exactly that text, a few
// times with a short wait, since the session redraws after the keys land. A box that never does is not pressed.
const VERIFY_READS = 5
async function boxHoldsTyped($: EngineInterface, reader: Ready): Promise<boolean> {
  if (reader.kind !== 'tmux' && reader.kind !== 'id') return false
  for (let n = 0; n < VERIFY_READS; n++) {
    await $.process.run(['/bin/sleep', '0.15'], { timeoutMs: 5000 }).catch(() => undefined)
    const read = await readScreen($, reader)
    // A screen file has no cursor: the box is found by its rules and must be the text alone, not dim (0.46.0).
    if (reader.kind === 'id' ? boxHoldsExactlyNoCursor(read.text) : boxHoldsExactly(read.text, read.cursor)) return true
  }
  return false
}
// The one safe way to type /reload-plugins into a session whose box can be read, for Reload all and for the one-session
// Reload plugins press (0.29.2): read the box now, and type only into an empty one or one that holds only a suggestion.
// A suggestion gets the text first and Enter only once the box is read to hold exactly the text (`boxHoldsTyped`). A
// skip comes back as `why` (nothing was typed); otherwise `ok` and `text` are `sendReload`'s. `again` is true when an
// earlier read (Reload all's confirm) already passed, so a change since says so. No erase key, no other text.
type ReloadSent = { ok: boolean; text: string; why?: string }
async function readThenSend($: EngineInterface, sessionId: string, plan: Exclude<ReloadPlan, { kind: 'none' }>, unready: Exclude<Reader, { kind: 'none' }>, again: boolean): Promise<ReloadSent> {
  // A terminal found by id is found again at each press: the id is never kept from an earlier one.
  const reader = await readyReader($, unready)
  if ('why' in reader) return { ok: false, text: '', why: reader.why }
  const v = verdictOf((await readScreen($, reader)).screen, again)
  if (!v.send) return { ok: false, text: '', why: v.why }
  // By id (0.46.0): always the text first, the box read again, then Enter, empty box or suggestion alike.
  if (reader.kind === 'id' && plan.kind === 'id') return sendReload($, sessionId, plan, () => boxHoldsTyped($, reader), reader.id)
  if (reader.kind === 'id' || plan.kind === 'id') return { ok: false, text: '', why: 'its terminal could not be read and typed into the same way' }
  if (v.suggestion && (reader.kind !== 'tmux' || plan.kind !== 'tmux')) return { ok: false, text: '', why: 'its box holds a suggestion, which can only be checked in tmux' }
  return sendReload($, sessionId, plan, v.suggestion ? () => boxHoldsTyped($, reader) : undefined)
}
async function paneIdsFor($: EngineInterface, list: SessionListState['sessions']) {
  const ids = list.some(s => s.where === 'tmux') ? await $.process.run(TMUX_PANE_IDS_ARGV, { timeoutMs: 5000 }).then(r => (r.exitCode === 0 ? r.stdout : ''), () => '') : ''
  return parsePaneIds(ids)
}

async function checkReloadAll($: EngineInterface) {
  if (reloadAllBusy) return
  reloadAllBusy = true
  try {
    // Typing into other sessions is opt in (decision 5): off, nothing is read and the person is told how to turn it on.
    if (!(await typingOn($))) return void $.ui.toast(TYPING_OFF_ALL)
    await update($, reloadAll, (): ReloadAllState => ({ stage: 'checking', rows: [] }))
    const home = await orEmpty($.env.get('HOME'))
    const fresh = await readSessions($, home).catch(() => ({ list: [] as SessionListState['sessions'], note: '' }))
    // Without this session's own row (its id could not be read, or the list could not) the others cannot be told
    // from it, so this one could be typed into: nothing is checked.
    if (!fresh.list.some(s => s.isThis)) {
      await update($, reloadAll, reloadAllIdle)
      $.ui.toast(RELOAD_ALL_NO_SELF)
      return
    }
    const others = behindOthers(fresh.list)
    const paneIds = await paneIdsFor($, others)
    const rows: ReloadAllState['rows'] = []
    // One at a time: a Terminal read may wait behind the Automation prompt, and the order is the list's.
    for (const sess of others) {
      // The raw label: a name is swapped before a line is cleaned (the table draws it through safeText).
      const label = sess.label
      const unready = readerFor(reloadTarget(sess), paneIds)
      // A tab found by its terminal id is named as being in that app in the confirm (0.46.0).
      const via = unready.kind === 'id' ? { via: appName(unready.app) } : {}
      if (unready.kind === 'none') {
        rows.push({ sessionId: sess.sessionId, label, send: false, why: unready.why })
        continue
      }
      const reader = await readyReader($, unready)
      if ('why' in reader) {
        rows.push({ sessionId: sess.sessionId, label, send: false, why: reader.why, ...via })
        continue
      }
      const v = verdictOf((await readScreen($, reader)).screen)
      rows.push({ sessionId: sess.sessionId, label, send: v.send, why: v.why, ...(v.suggestion ? { suggestion: true } : {}), ...via })
    }
    await update($, reloadAll, (): ReloadAllState => ({ stage: 'ready', rows }))
  } catch {
    await update($, reloadAll, reloadAllIdle)
    $.ui.toast('Reload all could not check the sessions, so nothing was typed')
  } finally {
    reloadAllBusy = false
  }
}

async function runReloadAll($: EngineInterface) {
  // Taken before the first await, so two presses of Type it in the same moment cannot both run.
  if (reloadAllBusy) return
  reloadAllBusy = true
  let rows: ReloadAllState['rows'] = []
  const show = (stage: ReloadAllState['stage']) => update($, reloadAll, () => ({ stage, rows: [...rows] }))
  try {
    const before = await read($, reloadAll)
    const targets = before.rows.filter(r => r.send)
    if (before.stage !== 'ready' || targets.length === 0) return
    // Turned off since the confirm was drawn: nothing is typed.
    if (!(await typingOn($))) {
      await update($, reloadAll, reloadAllIdle)
      return void $.ui.toast(TYPING_OFF_ALL)
    }
    rows = before.rows.map(r => (r.send ? r : { ...r, result: { ok: false, text: `Not typed into ${r.label}: ${r.why}` } }))
    await show('running')
    // The records and panes as they are now, not as they were at the confirm.
    const home = await orEmpty($.env.get('HOME'))
    const fresh = await readSessions($, home).catch(() => ({ list: [] as SessionListState['sessions'], note: '' }))
    const paneIds = await paneIdsFor($, fresh.list)
    const knowsSelf = fresh.list.some(s => s.isThis)
    for (const row of targets) {
      const i = rows.findIndex(r => r.sessionId === row.sessionId)
      const skip = (why: string) => (rows[i] = { ...row, send: false, why, result: { ok: false, text: `Not typed into ${row.label}: ${why}` } })
      if (opening.has(row.sessionId)) {
        skip('another press on it is still waiting')
      } else {
        opening.add(row.sessionId)
        try {
          const sess = fresh.list.find(s => s.sessionId === row.sessionId)
          const target = sess && !sess.isThis && knowsSelf ? reloadTarget(sess) : undefined
          const reader = target ? readerFor(target, paneIds) : undefined
          const plan = target ? reloadPlan(target, paneIds) : undefined
          if (!knowsSelf) skip('this session could not be told apart from the others')
          else if (sess?.isThis) skip('it is this session')
          else if (!target || !reader || !plan) skip('it has ended')
          else if (reader.kind === 'none') skip(reader.why)
          else if (plan.kind === 'none') skip(plan.why)
          else {
            // The check that counts: this session's screen, read now, immediately before its keys. A box that holds
            // only a suggestion gets the text first, then Enter only once the box is read to hold exactly the text
            // (Enter on a suggestion could submit the suggestion instead): all in `readThenSend`, shared with the
            // one-session press.
            const sent = await readThenSend($, row.sessionId, plan, reader, true)
            if (sent.why !== undefined) skip(sent.why)
            else rows[i] = { ...row, result: { ok: sent.ok, text: sent.text } }
          }
        } finally {
          opening.delete(row.sessionId)
        }
      }
      const done = rows[i]?.result
      if (done) await update($, openState, v => ({ ...v, [row.sessionId]: { text: done.text, level: done.ok ? ('ok' as const) : ('warn' as const), at: Date.now() } }))
      await show('running')
    }
    await show('done')
    // Read the list again so the behind marks of the sessions that were typed into go.
    void loadSessions($, true).catch(() => undefined)
  } catch {
    await (rows.length > 0 ? show('done') : update($, reloadAll, reloadAllIdle))
    $.ui.toast('Reload all stopped part way; the lines show what was typed')
  } finally {
    reloadAllBusy = false
  }
}

// The rename suggestion (T-12-05), written by another plugin's trigger, drawn in the pane.
async function titlesDir($: EngineInterface) {
  const set = await orEmpty($.env.get('SESSION_TITLES_DIR'))
  if (set.startsWith('/')) return set
  const home = await orEmpty($.env.get('HOME'))
  return home ? `${home}/.claude/session-titles` : ''
}
async function renamePaths($: EngineInterface) {
  return titlesPaths(await titlesDir($), await $.session.id().catch(() => ''))
}
// The plugin that writes suggestions trusts the claim for a day, so a session that goes on without this
// Dashboard gets its question in the chat again; rewritten hourly while it runs.
const CLAIM_EVERY_MS = 60 * 60 * 1000
let claimedAt = 0
// Counts answers, so a read that began before a press never puts the suggestion back.
let renameAnswers = 0
async function claimRenameSidebar($: EngineInterface) {
  if (!(await renameOn($))) return
  const paths = await renamePaths($)
  if (!paths) return
  await $.fs.write(paths.sidebar, 'marketplace-dashboard\n')
  claimedAt = Date.now()
}
async function readRenameSuggestion($: EngineInterface) {
  if (!(await renameOn($))) return
  const paths = await renamePaths($)
  if (!paths) return
  if (Date.now() - claimedAt >= CLAIM_EVERY_MS) await claimRenameSidebar($).catch(() => undefined)
  const answers = renameAnswers
  const next = parseSuggestion(await readOr($, paths.suggested)) ?? null
  const before = await read($, rename)
  if (answers !== renameAnswers || JSON.stringify(next) === JSON.stringify(before)) return
  await update($, rename, () => next)
  // A new suggestion while the pane is not on screen gets one toast.
  if (next && !(await read($, pane)).open) $.ui.toast(renameSuggestedToast(await redactNow($), next.recommended))
}
async function answerRename($: EngineInterface, label: string | null) {
  const paths = await renamePaths($)
  if (!paths) return
  renameAnswers++
  if (label) {
    await writeWhole($, paths.pending, pendingText(label))
    $.ui.toast(renamedToast(await redactNow($), label))
  }
  const gone = await $.process.run(['/bin/rm', '-f', '--', paths.suggested], { timeoutMs: 5000 }).then(r => r.exitCode === 0, () => false)
  // A file that would not go is emptied, so the next read finds no suggestion.
  if (!gone) await $.fs.write(paths.suggested, '').catch(() => undefined)
  await update($, rename, () => null)
}

// The squares: every key the pane could show, kept from the last draw so a press toggles against what is on screen.
// Before the first draw, the fixed squares (code review of PR 712: an empty list made a toggle save a feed of one).
let chipsNow: string[] = [...FIXED]
async function changeNav($: EngineInterface, change: (n: Nav) => Nav) {
  const next = change(await read($, nav))
  await update($, nav, () => next)
  await Promise.resolve($.store.set('nav', next)).catch(() => undefined)
  // Kept in the Dashboard's settings file too, so the ticked squares and the view are the same in the next session (0.38.0).
  for (const [k, value] of Object.entries(navToConfig(next))) await saveSetting($, `marketplace-dashboard.${k}`, value).catch(() => undefined)
}
async function loadNav($: EngineInterface) {
  const saved = await Promise.resolve($.store.get('nav')).catch(() => undefined)
  // This session's own choice first; a new session takes what /config kept from the last one.
  let fromConfig: ReturnType<typeof navFromConfig>
  if (saved === undefined || saved === null) {
    try {
      const rows = await ownRows($)
      const at = (k: string) => rows.find(r => r.key === `marketplace-dashboard.${k}`)?.value
      fromConfig = navFromConfig({ view: at('view'), feed: at('feed'), one: at('one') })
    } catch {
      fromConfig = undefined
    }
  }
  await update($, nav, () => fromConfig ?? normaliseNav(saved))
}

// The Not shown fold, read back from $.store before the pane opens (T-12-51). Anything but a saved true leaves the list open.
async function loadNotShown($: EngineInterface) {
  const saved = await Promise.resolve($.store.get(NOT_SHOWN_KEY)).catch(() => undefined)
  await update($, notShownOff, () => saved === true)
}

// Refresh: read every panel, version and session again, without new code.
async function refreshAll($: EngineInterface) {
  // A press of Refresh checks the open PRs again too, even mid-fetch.
  prCache = undefined
  prGen += 1
  await loadOrderSettings($).catch(() => undefined)
  // What the last Open or Reload press came to is cleared: the sessions are read again (0.12.0).
  await update($, openState, () => ({}))
  // A Reload all confirm is dropped too (its screens are old now); one that is reading or typing is left to finish.
  if (!reloadAllBusy) await update($, reloadAll, reloadAllIdle)
  // The sessions are always read again.
  void loadSessions($, true).catch(() => undefined)
  await refresh($)
}

// Reload plugins: new plugin code loads only through Claude Code's own
// /reload-plugins. A plugin cannot run it (prompt.submit refuses a text that
// starts with "/", 2.1.319), so the button puts it in the prompt box: one Enter.
async function reloadPlugins($: EngineInterface) {
  const filled = await $.prompt.fill({ text: '/reload-plugins' }).catch(() => ({ isFilled: false }))
  $.ui.toast(filled.isFilled ? 'Press Enter to reload plugins (/reload-plugins is in the prompt box)' : 'Type /reload-plugins to load new plugin code')
}

// A question the pane is waiting on: a panel from another marketplace with no Show or Hide answer yet.
async function questionWaiting($: EngineInterface): Promise<boolean> {
  const where = await read($, marketplaces)
  const answers = await read($, consents)
  const { homes = [], off = [] } = await read($, status)
  return (await read($, rows)).some(r => {
    if (r.state !== 'pass' || r.builtin) return false
    const plugin = r.plugin ?? r.id
    const marketplace = where[plugin] ?? undefined
    return decide(answers[consentKey(rowKey(r), marketplace)], marketplace, homes, off) === 'ask'
  })
}

async function showDashboard($: EngineInterface) {
  await openDashboard($)
  await refresh($)
}

export const register: Register = on => {
  // The save at the end of each main-loop turn catches up a throttled one.
  on('turn.complete', async ($, e, next) => {
    const result = await next(e)
    await syncPane($).catch(() => undefined)
    // Session control keeps its list current, at most every 10 s.
    void readRenameSuggestion($).catch(() => undefined)
    void loadDecision($).catch(() => undefined)
    if ((await read($, pane)).open) void loadSessions($).catch(() => undefined)
    if (!(e as { agentId?: string }).agentId) {
      const now = await $.clock.now()
      void saveSnapshot($, true, now).catch(() => undefined)
    }
    return result
  })

  on('session.start', async ($, e, next) => {
    projectDir = typeof e.cwd === 'string' ? e.cwd : ''
    stampsSince = await $.clock.now().catch(() => 0)
    modLoadedAt = Math.max(modLoadedAt, Date.now())
    await loadOrderSettings($).catch(() => undefined)
    // The saved view (feed or one at a time, and which squares), before the pane opens: it decides whether the board is read.
    await loadNav($).catch(() => undefined)
    await loadNotShown($).catch(() => undefined)
    await restoreSnapshot($).catch(() => undefined)
    void registerMessageCommand($).catch(() => undefined)
    void loadDecision($).catch(() => undefined)
    void claimRenameSidebar($).catch(() => undefined)
    // Written now, so other sessions see this load's loaded_at without waiting for a tool call.
    void saveSnapshot($, true, await $.clock.now()).catch(() => undefined)
    void prune($, await $.clock.now()).catch(() => undefined)
    await showDashboard($)
    return next(e)
  })

  // A guest's setPanel or registerPane changes what the host shows. A guest sends its
  // view every turn, so a view the registry already holds gets no full refresh (MOD-202);
  // the call still goes through, and a reloaded host reads the registry on its own
  // session start. The registry is asked before the call, since the call replaces it.
  on('modKit.setPanel', async ($, e, next) => {
    const unchanged = await heldAlready($, e as Registered)
    const answer = await next(e)
    if (!unchanged) void refresh($).catch(() => undefined)
    return answer
  })
  // Another mod's setting changed (in /config, or by that mod): an open Config panel shows it. Not a write the panel is making itself.
  on('config.set', async ($, e, next) => {
    const answer = await next(e)
    if (!configSetting.has(String(e.key)) && !(answer as { deny?: unknown } | undefined)?.deny && (await read($, configOpen))) void loadConfig($, true).catch(() => undefined)
    return answer
  })
  // A guest's "just used" (T-05b-02): the kit checks the shape, this checks the
  // plugin and its folder against the install records.
  on('modKit.touch', async ($, e, next) => {
    const answer = await next(e)
    void noteActivity($, creditTouch(e, installedRecords)).catch(() => undefined)
    return answer
  })
  on('modKit.registerPane', async ($, e, next) => {
    const answer = await next(e)
    void refresh($).catch(() => undefined)
    return answer
  })

  // Both paths into the show-dashboard skill: a model Skill call and a typed command.
  // One unmatched tool.call hook (the engine refuses a second): the show-dashboard skill, then the tool-call counts and the
  // credit for the plugin used.
  on('tool.call', async ($, e, next) => {
    if (e.tool === 'Skill' && isOwnSkill($, e.skill, 'show-dashboard')) await showDashboard($)
    const result = await next(e)
    const who = (e as { agentId?: string }).agentId
    const now = await $.clock.now()
    // The count and its save first; then the agent's type (T-11-21 b), saved at once when this call learned it.
    void countOne($, who)
      .then(() => saveSnapshot($, false, now))
      .then(() => noteAgentType($, who))
      .then(learned => (learned ? saveSnapshot($, true, now) : undefined))
      .catch(() => undefined)
    void noteActivity($, creditTool(e as ToolActivity, installedNames)).catch(() => undefined)
    void readStamps($, now).catch(() => undefined)
    return result
  })

  // The question box (0.13.0): the decision file is read before the box opens and again once it is
  // answered, when the writer's hooks have removed it. Matched, so it is not a second unmatched hook.
  on('tool.call', { tool: 'AskUserQuestion' }, async ($, e, next) => {
    await loadDecision($).catch(() => undefined)
    const result = await next(e)
    await loadDecision($).catch(() => undefined)
    return result
  })

  // The message button's command (T-12-04), and replies read back as they arrive.
  on('command.run', { command: MESSAGE_COMMAND }, async ($, e) => ({ text: await sendMessage($, String(e.args ?? '')).catch((err: unknown) => `Not sent: ${String((err as Error)?.message ?? err)}`) }))
  on('session.receive', async ($, e, next) => {
    const origin = e.origin as { kind?: string }
    if (origin?.kind === 'peer' || origin?.kind === 'peer-send-message') {
      const reply = parseReply(String(e.text ?? ''))
      // Only from a session this one messaged: the delivery does not say who sent it.
      if (reply) void update($, messages, m => (m.sent[reply.short] ? { ...m, replies: { ...m.replies, [reply.short]: { ...reply, at: Date.now() } } } : m)).catch(() => undefined)
    }
    return next(e)
  })

  on('prompt.submit', async ($, e, next) => {
    if (isOwnSkill($, e.command?.name, 'show-dashboard')) await showDashboard($)
    if (e.command) {
      void noteActivity($, creditCommand(e.command.name, installedNames)).catch(() => undefined)
    }
    return next(e)
  })

  on('ui.render', { component: 'Pane', requestId: PANE }, async ($, e) => {
    const { Box, Button, Input, Markdown, Text } = $.ui.resolve(e)
    const list = await read($, rows)
    const s = await read($, status)
    const checks = await read($, fullChecks)
    const where = await read($, marketplaces)
    const answers = await read($, consents)
    // Read here too, so a file written or removed since the last hook shows now; the atom is read so a change redraws.
    await read($, decisionAtom).catch(() => undefined)
    const decisionNow = await readDecision($)
    const notesShown = await read($, notesOpen)
    const notShownFolded = await read($, notShownOff)
    const picksShown = await read($, picksOpen)
    // Pane colours: the one stored value the Dashboard and the Mod check pane both read (claude-code when it cannot be read).
    const c = palette((await ownRows($).catch(() => []))?.find(r => r.key === 'marketplace-dashboard.theme')?.value)
    const room = Math.max(4, e.props.scroll.bodyRows)
    // The layout rule (hooks/layout.ts): column 0 for headings, 2 inside a panel,
    // 4 for detail; text lines wrap with a hanging indent (`hang` adds to it).
    // `plain` Buttons are rows you move through, drawn without brackets at `indent`.
    // `dim`: a secondary control (Pin, Copy, Close), drawn dim at rest and at full strength under the focus (T-12-16 f).
    type Press = { key?: string; label: string; hotkey?: string; primary?: boolean; plain?: boolean; dim?: boolean; press: (e?: { surface?: Parameters<EngineInterface['ui']['copy']>[0]['surface'] }) => Promise<void> }
    // `tail`: text after the buttons, in its own colour (a session's id and state after its name).
    type Line = { info?: Press; field?: { key: string; value: string; onSubmit: (typed: string) => void }; markdown?: string; text: string; color?: string; dim?: boolean; bold?: boolean; italic?: boolean; runs?: Run[]; buttons?: Press[]; indent?: number; hang?: number; tail?: { text: string; color?: string } }
    const navNow = await read($, nav)
    const qb = await read($, sessionList)
    const width = e.props.bodyColumns
    const P = pad(INDENT.panel)
    const D = pad(INDENT.detail)
    const lines: Line[] = []
    // A button-only line (`[ Open ]`) has no text but is not a gap, so the next heading still gets its blank line (T-12-16 b).
    const gap = () => lines.length > 0 && !isBlankLine(lines[lines.length - 1]) && lines.push({ text: '' })

    // What the pane shows (2026-11-28): a feed of the squares switched on, or one thing at a time. The
    // squares themselves are drawn under the Refresh row, once the panel slots are known.
    // One brand row, then the view buttons (the owner, 2026-11-28): plain text, never a control. Both views are always buttons; the one in use is marked.
    // The version rides on this line, after the title (design review 2026-12-04): one top line says what this is and which build.
    lines.push(
      s.versions?.host
        ? { text: `${BRAND_TITLE} ${s.versions.host}`, color: c.text, runs: [{ text: BRAND_TITLE, bold: true }, { text: ` ${s.versions.host}`, color: c.muted }] }
        : { text: BRAND_TITLE, color: c.text, bold: true },
    )
    const feedOn = navNow.mode === 'feed'
    // A toggle is a state, not an action, so it is a plain Button (no brackets). The view buttons are a row of their own, the squares
    // follow, then the Turn all on action (toggleRows; design review 2026-12-04, 2026-12-09).
    const modeButtons: Press[] = [
      { key: 'nav:feed', label: `${feedOn ? '(\u2022)' : '( )'} Feed`, plain: true, press: () => changeNav($, n => setMode(n, 'feed', chipsNow)) },
      { key: 'nav:single', label: `${feedOn ? '( )' : '(\u2022)'} One at a time`, plain: true, press: () => changeNav($, n => setMode(n, 'single', chipsNow)) },
    ]
    // Turn all on is an action (it switches every square on), so it is a bracketed button after the squares, never drawn like one (2026-12-09).
    for (const notice of s.versions?.updates ?? []) lines.push({ text: `${MARKS.warn} ${safeText(notice)}`, color: c.warn })
    lines.push({ text: '', buttons: [
      // Refresh is the one main action here; Reload plugins is quiet until focused (design review 2026-12-04).
      // No Close button (the owner, 2026-12-09): the engine draws the pane's own close mark, and ctrl+x x closes it too. The
      // pane records that close at the end of the turn (syncPane in turn.complete), as it does for Escape and the mark.
      { label: 'Refresh', hotkey: 'f', primary: true, press: () => refreshAll($) },
      { label: 'Reload plugins', hotkey: 'u', dim: true, press: () => reloadPlugins($) },
    ] })
    const chipsAt = lines.length
    // One view, the host's or a guest's: status, sections, then each
    // command with a Copy button (T-05-02b). The command text is always shown.
    type DrawnView = NonNullable<DashboardRow['view']>
    // commandsEarly: commands right after the first section, so a first command and its hotkey stay on screen in a short pane (eval M2).
    // An info status already drawn in this render is not drawn again (T-12-16 d): five guests said the same
    // "nothing yet" sentence. A warning or failure is always drawn.
    const drawnStatus = new Set<string>()
    // styled false: the Decision panel fits its rows to known heights, so it stays plain text (T-12-17).
    // focalFirst: the first row of the first section is the focal line, drawn bold, and the
    // values of a section's rows share one column. Other panels keep their rows as they were.
    // ownRows: the host's own panel (Next steps), whose rows may carry a `command`: a row is then its title, the command and one Copy
    // button, and its group heading has a blank line above it. A guest's row never does, whatever it sends.
    const drawBody = (v: DrawnView, firstCopyHotkey?: string, commandsEarly = false, styled = true, treeKey?: string, focalFirst = false, ownRows = false) => {
      const level = v.status?.level
      if (v.status) {
        // A mark only where it says something (ok, warn, fail): the info dot was a stray bullet.
        // Next steps (ownRows) ends its summary with what to do with the rows below it (final polish D3).
        const said = ownRows && v.sections.some(sec => sec.rows.some(r => r.command)) ? `${v.status.text}. ${NEXT_STEPS_HINT}` : v.status.text
        const badge = statusBadge(v.status.level, said)
        const text = v.status.level === 'info' ? safeText(said) : badge.text
        const repeat = v.status.level === 'info' && isIdleText(text) && drawnStatus.has(text)
        drawnStatus.add(text)
        // Colour by role (T-12-16 e): cyan is for headings and links, so an info line is plain text, and muted when it
        // only says something is empty or waiting; ok, warn and fail keep their colours (warn is for what needs action).
        const color = level === 'info' ? (isIdleText(text) ? c.muted : c.text) : level ? c[badge.role] : c.text
        if (!repeat) lines.push({ text: `${P}${text}`, color, ...(styled && color === c.muted ? { italic: true } : {}) })
      }
      let focalLeft = focalFirst
      const drawSection = (section: DrawnView['sections'][number]) => {
        if (section.heading) {
          if (ownRows) gap()
          lines.push({ text: `${P}${safeText(section.heading)}`, color: c.info, bold: true })
        }
        // Rows start at the panel column; a mark column only when a row in the section has one, or, in Next steps, when a row
        // anywhere has one, so every group's labels start in one column (final polish D1).
        // Only ✓ ! ✗ are marks; an info row's dot was another stray bullet.
        const markOf = (r: (typeof section.rows)[number]) => (r.status && r.status !== 'info' ? `${MARKS[r.status]} ` : '')
        const marked = (ownRows && v.sections.some(sec => sec.rows.some(r => markOf(r) !== ''))) || section.rows.some(r => markOf(r) !== '')
        // The values of a section's rows share one column (design review 2026-12-04): `Open tasks  3` over `PRs         #9`.
        const valueCol = focalFirst ? section.rows.filter(r => r.value).reduce((m, r) => Math.max(m, cellWidth(safeText(r.label))), 0) : 0
        for (const r of section.rows) {
          const focal = focalLeft && !r.value
          focalLeft = false
          const mark = markOf(r) || (marked ? '  ' : '')
          if (ownRows && r.command) {
            // One Copy button beside its step's command: on the title's line when both fit, else the command under the title at the detail column.
            const command = safeText(r.command)
            const copy: Press = { label: 'Copy', dim: true, press: async e => void (await copyAndTell($, command, e?.surface)) }
            const head = `${P}${mark}${safeText(r.label)}`
            const markRun = { text: `${P}${mark}`, ...(r.status === 'ok' ? { color: c.ok } : {}) }
            if (cellWidth(`${head}: ${command}`) + 1 + buttonWidth('Copy') <= width) lines.push({ text: `${head}: ${command}`, color: c.text, runs: [markRun, { text: safeText(r.label), bold: true }, { text: `: ${command}`, color: c.command }], buttons: [copy] })
            else {
              // Copy on the title's line; the command muted under it, one step in from the label and cut with an ellipsis when it
              // is wider than the pane (Copy still copies all of it): a step is two lines, never four (final polish D1, D2).
              const under = pad(INDENT.panel + mark.length + 2)
              lines.push({ text: head, color: c.text, runs: [markRun, { text: safeText(r.label), bold: true }], buttons: [copy] })
              lines.push({ text: `${under}${clipCells(command, Math.max(8, width - under.length))}`, color: c.muted })
            }
            continue
          }
          // A wrapped row continues 2 further in, so one item never reads as the next.
          // An info or plain row is text, muted when it says something is empty (T-12-16 e); only ok, warn and fail are coloured.
          const rowColor = r.status && r.status !== 'info' ? c[r.status] : isIdleRow(r.label) ? c.muted : c.text
          for (const text of rowLines(mark, r.value ? `${safeText(r.label)}${' '.repeat(Math.max(0, valueCol - cellWidth(safeText(r.label))))}` : focal ? clipMiddle(safeText(r.label), Math.max(12, width - INDENT.panel - mark.length)) : safeText(r.label), r.value ? safeText(r.value) : undefined, width)) {
            // A label with a value: the label bold, the value plain; an empty or waiting line italic (T-12-17).
            lines.push({ text, color: rowColor, hang: rowHang(r.label, r.value, IDLE_ROW_MESSAGES), ...(focal ? { bold: true } : {}), ...(styled && r.value ? { runs: labelRuns(text, mark, safeText(r.label)) } : {}), ...(styled && rowColor === c.muted ? { italic: true } : {}) })
          }
        }
      }
      const drawCommands = () => {
        for (const [i, cmd] of (v.commands ?? []).entries()) {
          const command = safeText(cmd.command)
          const hotkey = i === 0 ? firstCopyHotkey : undefined
          const copy: Press = { label: 'Copy', dim: true, ...(hotkey ? { hotkey } : {}), press: async e => void (await copyAndTell($, command, e?.surface)) }
          const one = `${P}${safeText(cmd.label)}: ${command}`
          // One line when the command and its Copy button fit, else the command
          // under its label at the detail column, so it never wraps to column 0.
          if (one.length + 1 + buttonWidth('Copy', hotkey) <= width) lines.push({ text: one, color: c.command, buttons: [copy] })
          else {
            lines.push({ text: `${P}${safeText(cmd.label)}:`, color: c.command, buttons: [copy] })
            lines.push({ text: `${D}${command}`, color: c.command })
          }
        }
      }
      const [first, ...rest] = v.sections
      if (commandsEarly) {
        if (first) drawSection(first)
        drawCommands()
        rest.forEach(drawSection)
      } else {
        v.sections.forEach(drawSection)
        drawCommands()
      }
      if (v.tree && treeKey) drawGuestTree(v.tree, treeKey)
    }
    // A guest's tree (panel contract 5): one line a node, a window around the selection, the selected node's detail and its
    // actions under it. The host draws it the same way for every guest and knows nothing about what the nodes are.
    const drawGuestTree = (nodes: TreeNode[], key: string) => {
      const st = guestTreesNow[key] ?? { expanded: [], selected: '' }
      const all = treeRowsOf(nodes, new Set(st.expanded), st.selected)
      const cap = treeWindowSize(e.props.scroll?.bodyRows, lines.length)
      const win = windowRows(all.map(r => ({ ...r, key: r.node.id })), st.selected, cap)
      if (win.before) lines.push({ text: `${P}${win.before} more above`, color: c.muted })
      for (const r of win.rows) {
        // A node's small links (panel contract 8) are drawn after its row as `#71 ↗`, so the row is cut to leave them room; a node with a
        // view also draws its count as a link with an arrow (splitRow), which opens the view under the tree.
        // A link the host would not open (its host is not one the person uses) promises nothing: no arrow, and pressing it says why.
        const links = (r.node.links ?? []).map((l, i) => ({ i, url: l.url, label: linkArgv(l.url, linkHosts).length > 0 ? `${safeText(l.label)} ↗` : safeText(l.label) }))
        const room = width - INDENT.panel - links.reduce((n, l) => n + cellWidth(l.label) + 1, 0)
        const { row: rowOnly, badgeLink } = splitRow({ ...r, node: { ...r.node, label: safeText(r.node.label), ...(r.node.badge ? { badge: { ...r.node.badge, text: safeText(r.node.badge.text) } } : {}) } }, room)
        const row = hugSelection(rowOnly)
        lines.push({ text: '', indent: INDENT.panel, buttons: [
          { key: `gt:${key}:${r.node.id}`, label: row, plain: true, ...(r.node.finished ? { dim: true } : {}), press: () => pressGuestNode($, key, nodes, r.node.id) },
          ...(badgeLink ? [{ key: `gtb:${key}:${r.node.id}`, label: badgeLink, plain: true, dim: true, press: () => pressGuestView($, key, nodes, r.node.id) }] : []),
          ...links.map(l => ({ key: `gtl:${key}:${r.node.id}:${l.i}`, label: l.label, plain: true, dim: true, press: () => runTreeLink($, l.url) })),
        ] })
      }
      if (win.after) lines.push({ text: `${P}${win.after} more below`, color: c.muted })
      const picked = all.find(r => r.selected)?.node
      if (!picked) return
      const detail = (picked.detail ?? []).map(safeText)
      // The selected node's view (panel contract 8), when its count was pressed: its children one line each, each a press that selects it.
      const view = st.view === picked.id ? viewOf(nodes, picked.id, TREE_VIEW_ROWS) : undefined
      if (view) {
        lines.push({ text: `${P}View: ${safeText(view.heading)}`, color: c.info, bold: true, hang: INDENT.panel })
        // Each line is cut to the pane (eval of PR 800, MODS-1): a long task title never runs past it.
        for (const vr of view.rows) lines.push({ text: '', indent: INDENT.detail, buttons: [{ key: `gtv:${key}:${vr.id}`, label: clipCells(safeText(vr.text), Math.max(8, width - INDENT.detail)), plain: true, ...(vr.finished ? { dim: true } : {}), press: () => pressGuestReveal($, key, nodes, vr.id) }] })
        if (view.more > 0) lines.push({ text: `${D}${view.more} more`, color: c.muted })
        if (view.note) lines.push({ text: `${D}${view.note}`, color: c.muted })
      }
      // The selected node's buttons come first, above its detail text (panel contract 7): the long text is read after them.
      for (const [i, a] of (picked.actions ?? []).entries()) {
        lines.push({ text: '', indent: INDENT.detail, buttons: [{ key: `gta:${key}:${picked.id}:${i}`, label: `${a.kind !== 'copy' ? '↗ ' : ''}${safeText(a.label)}`, ...(a.kind === 'copy' ? { dim: true } : {}), press: async ev => void (await runTreeAction($, a, ev?.surface)) }] })
      }
      if (detail.length) {
        lines.push({ text: `${P}Selected: ${detail[0]}`, color: c.info, bold: true, hang: INDENT.panel })
        for (const l of detail.slice(1)) lines.push({ text: `${D}${l}`, color: c.text })
      }
    }
    const guestTreesNow = await read($, guestTrees)
    const prefsNow = await read($, orderSettings)
    // One Pin or Unpin toggle per panel (D-14), no hotkey. None while the pinned
    // list comes from a /config value that managed settings lock.
    const pinButtons = (key: string): Press[] | undefined => {
      // The Decision panel is not the person's to pin: it is first while a question waits, and gone after.
      // Config (0.17.0) sits last and opens on a press, so it carries no pin either.
      if (prefsNow.locked.sticky || key === 'decision' || key === 'config') return undefined
      const pinned = prefsNow.sticky.includes(key)
      return [{ label: pinned ? 'Unpin' : 'Pin', dim: true, press: () => changePins($, { kind: 'toggle', key, pinned: !pinned }) }]
    }
    // A ruled heading filled to the pane width beside its toggle (D-14).
    // `shorter`: titles to fall back to, in order, when the full one does not fit beside the button (review 2026-12-07).
    const heading = (title: string, key: string, shorter: string[] = []) => {
      const buttons = pinButtons(key)
      const width = buttons ? (buttons[0]?.label.length ?? 0) + 4 : 0
      return { text: panelHeading(title, prefsNow.sticky.includes(key), e.props.bodyColumns, width, shorter), color: c.heading, bold: true, ...(buttons ? { buttons } : {}) }
    }
    // Every text line wraps with a hanging indent, so nothing runs back to column 0.
    // A pane-wide line at column 0 (a question, a warning) continues at the panel column.
    // A line of text and buttons that would not fit puts its buttons on their own
    // line at the text's indent, and its text wraps like any other.
    const layOut = (ls: Line[], w: number) => {
      const wrap = (l: Line) => {
        if (l.markdown !== undefined || l.field) return [l]
        const pieces = wrapHang(l.text, w, l.hang ?? (l.text.startsWith(' ') ? 0 : INDENT.panel))
        // Styled runs are cut to the same pieces, so a styled line wraps where the plain one did (T-12-17).
        const per = l.runs ? splitRuns(pieces, l.runs) : undefined
        // A piece with nothing styled in it is plain text again: one Text a line, as before.
        return pieces.map((text, i) => ({ ...l, text, buttons: undefined, ...(per?.[i]?.some(isStyled) ? { runs: per[i] } : { runs: undefined }) }))
      }
      return ls.flatMap(l => {
        if (l.markdown !== undefined || l.field) return [l]
        if (!l.buttons) return wrap(l)
        // The info mark takes the gutter (the 2 columns before the label), so a row that has one counts them.
        const gutter = l.info ? INDENT.panel : 0
        if (l.text === '' || gutter + l.text.length + l.buttons.reduce((n, b) => n + 1 + buttonWidth(b.label, b.hotkey), 0) <= w) return [l]
        const lead = /^ */.exec(l.text)?.[0].length ?? 0
        // Too wide for one row: the mark keeps its own row at the gutter, then the label wraps and the buttons follow, as for any row.
        return [...(l.info ? [{ text: '', buttons: [], info: l.info, indent: l.indent }] : []), ...wrap(l), { ...l, text: '', info: undefined, indent: (l.indent ?? 0) + lead }]
      })
    }
    // Every line is drawn: the engine scrolls a body taller than the pane (wheel,
    // PgUp and PgDn, and the focus ring as Tab moves), so nothing is cut off here.
    const runText = (run: Run, i: number) => (
      <Text key={String(i)} {...(run.bold ? { bold: true } : {})} {...(run.italic ? { italic: true } : {})} {...(run.dim ? { dimColor: true } : {})} {...(run.inverse ? { inverse: true } : {})} {...(run.color ? { color: run.color } : {})}>
        {run.text}
      </Text>
    )
    // The info mark (2026-12-10): a dim plain `i` in the gutter, pressed to open and close what a setting does.
    const infoButton = (b: Press) => (
      <Button key={b.key} dimColor plain onPress={press => void b.press(press)}>
        {b.label}
      </Button>
    )
    const column = (shown: Line[]) => {
      return (
        <Box flexDirection="column">
          {shown.map(l =>
            l.markdown !== undefined ? (
              <Box marginLeft={INDENT.detail}>
                <Markdown text={l.markdown} />
              </Box>
            ) : l.field ? (
              l.info ? (
                <Box flexDirection="row" gap={1} marginLeft={l.indent ?? 0}>
                  {infoButton(l.info)}
                  <Input key={l.field.key} label={l.text} value={l.field.value} onSubmit={typed => l.field?.onSubmit(typed)} />
                </Box>
              ) : (
                <Input key={l.field.key} label={l.text} value={l.field.value} onSubmit={typed => l.field?.onSubmit(typed)} />
              )
            ) : l.buttons ? (
              <Box flexDirection="row" gap={1} {...(l.indent ? { marginLeft: l.indent } : {})}>
                {l.info && infoButton(l.info)}
                {l.text !== '' && (l.runs && l.runs.length > 0 ? <Text color={l.color}>{l.runs.map(runText)}</Text> : <Text color={l.color}>{l.text}</Text>)}
                {l.buttons.map(b => (
                  <Button key={b.key ?? `${b.label}:${l.text}`} hotkey={b.hotkey} variant={b.primary ? 'primary' : undefined} {...(b.plain ? { plain: true as const } : {})} {...(b.dim ? { dimColor: true } : {})} onPress={press => void b.press(press)}>
                    {b.hotkey ? `${b.label} (${b.hotkey})` : b.label}
                  </Button>
                ))}
                {l.tail && <Text color={l.tail.color}>{l.tail.text}</Text>}
              </Box>
            ) : (
              <Text color={l.color} dimColor={l.dim} bold={l.bold} italic={l.italic}>
                {l.runs && l.runs.length > 0
                  ? l.runs.map(runText)
                  : l.text === '' ? ' ' : l.text}
              </Text>
            ),
          )}
        </Box>
      )
    }
    // One column: Sessions is a square of its own now, not a sidebar.
    const finish = () => {
      // Two one-word links (Website, Marketplace), each with the open-link arrow, then the versions and the key hint close the screen (T-12-18).
      gap()
      lines.push({ text: '', markdown: BRAND_LINKS })
      gap()
      // The version is on the top line now (design review 2026-12-04), so the footer ends on the links.
      return column(layOut(lines, width))
    }

// The rename suggestion (T-12-05): another plugin hands it to this pane instead of asking with a question. It sits under the
// status lines.
    const msgs = await read($, messages)
    const suggestion = await read($, rename)
    // Redact mode: the suggested names are not drawn (they can carry what the session is about), each choice is Option N; a press
    // still writes the name that was chosen.
    const redactRename = await redactNow($)
    const renameLines = (w: number): Line[] => {
      if (!suggestion) return []
      const out: Line[] = [{ text: `${MARKS.warn} Rename this session?`, color: c.warn, bold: true }]
      for (const [n, label] of [suggestion.recommended, ...suggestion.others].entries()) {
        const fit = label.length + INDENT.panel + 4 > w ? `${label.slice(0, Math.max(4, w - INDENT.panel - 5))}…` : label
        const shown = renameChoiceLabel(redactRename, n, fit)
        out.push({ text: '', indent: INDENT.panel, buttons: [{ key: `rename:${label}`, label: shown, press: () => answerRename($, label) }] })
      }
      out.push({ text: '', indent: INDENT.panel, buttons: [{ key: 'rename:no', label: 'Not now', press: () => answerRename($, null) }] })
      return out
    }
// The sessions list (Session control 0.12.0), drawn at width sw.
    const sessionLines = async (sw: number): Promise<Line[]> => {
      const out: Line[] = []
      // This session is always in the list once it has been read, so an empty list with no note is still reading.
      const sessionsRead = qb.loaded || qb.sessions.length > 0 || Boolean(qb.sessionsNote)
      if (!sessionsRead) out.push({ text: `${P}reading the sessions...`, color: c.muted })
      // An empty list is a calm line; anything else the note carries (a folder or ps that could not be read) is a warning.
      if (qb.sessionsNote) out.push({ text: `${P}${safeText(qb.sessionsNote)}`, color: qb.sessionsNote === SESSIONS_EMPTY ? c.muted : c.warn })
      if (sessionsRead && !qb.sessionsNote && qb.sessions.length === 0) out.push({ text: `${P}no live sessions`, color: c.muted })
      // One line a session: a mark when it needs a reload, its name (a plain Button
      // for another session: a press shows its buttons), then its id and state.
      const allNow = await read($, sessionsAll)
      const picked = await read($, sessionPick)
      const opened = await read($, openState)
      const askNow = await read($, reloadAsk)
      // Redact mode (T-12-31): the drawn copy of the list carries no names or folders; presses still act on the ids.
      const redact = await redactNow($)
      const drawn = redact ? maskSessions(qb.sessions) : qb.sessions
      const labelOf = (id: string, label: string) => (redact ? (drawn.find(s => s.sessionId === id)?.label ?? 'Session') : label)
      // Any real name that turns up in a result line (a reload result, an Open answer, a reply) is swapped for its drawn one: against the
      // table's list and the names Reload all kept (a session may have started since the table was drawn).
      const ra = await read($, reloadAll)
      const known = knownNames(qb.sessions, ra.rows.map(r => ({ sessionId: r.sessionId, label: r.label, name: r.label, cwd: '', folder: '', isThis: false })))
      const scrub = (text: string) => redactText(redact, known, text)
      const { shown: sessionsNow } = sessionsShown(drawn, allNow)
      // The mark column is 4 wide (↻99!), then a space: the table gets the rest (review 2026-12-07).
      const table = sessionTable(sessionsNow, sw - MARK_W - 1)
      const rows = table.rows
      // One help line (review 2026-12-07: two lines said it before), with the key for the ↻ mark only while a mark is drawn.
      const marked = sessionsNow.some(s => (s.behind?.length ?? 0) > 0)
      // With this session the only one there is no help line, so the key goes on its own muted line (code review, PR 704).
      if (qb.sessions.some(x => !x.isThis)) out.push({ text: `${P}Press a session to message it, open its tab or reload its plugins. ${SESSIONS_TABLE_HELP}${marked ? ` ${BEHIND_KEY}` : ''}`, color: c.muted, hang: 2 })
      else {
        // The table's own words are explained even with this session alone in it (final polish D4); the key stays on its own line.
        if (qb.sessions.length > 0) out.push({ text: `${P}${SESSIONS_TABLE_HELP}`, color: c.muted, hang: 2 })
        if (marked) out.push({ text: `${P}${BEHIND_KEY}`, color: c.muted, hang: 2 })
      }
      // The column labels, muted, over their columns.
      if (rows.length > 0) out.push({ text: `${' '.repeat(MARK_W + 1)}${table.header}`, color: c.muted })
      for (const [i, sess] of sessionsNow.entries()) {
        const row = rows[i]
        if (!row) continue
        const tone = row.tone === 'busy' ? c.ok : row.tone === 'waiting' ? c.warn : c.muted
        // The behind count (T-12-10), blank when current; amber and a ! when the dashboard or mod-kit itself is behind.
        const behind = sess.behind ?? []
        const mark = behindMark(behind).padStart(MARK_W)
        // Cyan is for headings and links (T-12-16 e): the mark and this session's own row are plain text, amber only when the dashboard or kit is behind.
        const markColor = behindIsSelf(behind) ? c.warn : c.text
        // This session's row: (you) in its last column says which it is, not bold alone (review 2026-12-07).
        if (sess.isThis) out.push({ text: `${mark} ${safeText(row.name)}  ${safeText(row.tail)}`, color: behindIsSelf(behind) ? c.warn : c.text, bold: true, hang: 4 })
        else out.push({ text: mark, color: markColor, buttons: [{ key: `msg:${sess.sessionId}`, label: safeText(row.name), plain: true, press: async () => void (await update($, sessionPick, v => (v === sess.sessionId ? '' : sess.sessionId))) }], tail: { text: ` ${safeText(row.tail)}`, color: tone } })
        // The pressed row's actions: Message, Open, and Reload plugins when it needs one. None has a hotkey: a letter typed into the pane must not send or switch.
        if (!sess.isThis && picked === sess.sessionId) {
          out.push({ text: '', indent: INDENT.detail, buttons: [
            { key: `say:${sess.sessionId}`, label: 'Message', press: () => pressSession($, sess.short, sess.label) },
            ...(sess.where ? [{ key: `open-tab:${sess.sessionId}`, label: openTabLabel(sess.where), press: () => openSession($, sess.sessionId) }] : []),
            // Only where there is a terminal to type into; the press checks the session is idle.
            ...(sess.reload && canReload(sess.where ?? '') ? [{ key: `reload:${sess.sessionId}`, label: 'Reload plugins', dim: true, press: async () => {
              // Typing off (the default): go to its tab and copy the command instead; no question, nothing typed.
              if (!(await typingOn($))) return void (await copyReloadAndGo($, sess.sessionId, safeText(sess.label)))
              await update($, reloadAsk, v => (v === sess.sessionId ? '' : sess.sessionId))
            } }] : []),
          ] })
          // Which plugins it is behind on, so the count is not a guess.
          if (behind.length > 0) out.push({ text: `${D}Updated since it loaded: ${safeText(behind.join(', '))}`, color: behindIsSelf(behind) ? c.warn : c.muted, hang: 2 })
          // The confirm: nothing is typed until Type it. Neither button has a hotkey.
          if (askNow === sess.sessionId) {
            out.push({ text: `${D}${safeText(reloadAskText(sess.label, screenReadable(sess.where ?? '', sess.app ?? '')))}`, color: c.warn, hang: 2 })
            out.push({ text: '', indent: INDENT.detail, buttons: [
              { key: `reload-yes:${sess.sessionId}`, label: 'Type it', press: async () => { await update($, reloadAsk, () => ''); await reloadSession($, sess.sessionId) } },
              { key: `reload-no:${sess.sessionId}`, label: 'Cancel', press: async () => void (await update($, reloadAsk, () => '')) },
            ] })
          }
          // What its last Open or Reload press came to, so the answer outlasts the toast. Refresh clears it.
          const o = opened[sess.sessionId]
          if (o) out.push({ text: `${D}${o.level === 'ok' ? `${MARKS.ok} ` : o.level === 'warn' ? `${MARKS.warn} ` : ''}${safeText(scrub(o.text))} (${hhmm(o.at)})`, color: o.level === 'ok' ? c.ok : o.level === 'warn' ? c.warn : c.muted, hang: 2 })
        }
        // Its last reply, else that a message is waiting for one.
        const reply = msgs.replies[sess.short]
        const sent = msgs.sent[sess.short]
        if (reply && (!sent || reply.at >= sent.at)) {
          const r = replyLine(redactReply(redact, reply), hhmm(reply.at))
          out.push({ text: `${D}${safeText(scrub(r.text))}`, color: r.level === 'warn' ? c.warn : r.level === 'ok' ? c.ok : c.muted, hang: 0 })
        } else if (sent) out.push({ text: `${D}sent ${hhmm(sent.at)}, waiting for a reply`, color: c.muted, hang: 0 })
      }
      // The control stays while a row is picked or expanded: only the count and the cap decide it (list-cap.ts).
      const sessionsCap = capControl('sessions', qb.sessions.length, SESSIONS_SHOWN, allNow)
      if (sessionsCap) {
        out.push({ text: '', indent: INDENT.panel, buttons: [{ key: sessionsCap.key, label: sessionsCap.label, press: async () => void (await update($, sessionsAll, v => !v)) }] })
      }
      // Reload all (T-12-20): every session that is behind except this one, after its screen is read and the person confirms.
      // The press only reads screens; nothing is typed until Type it, and neither button has a hotkey.
      const behindNow = behindOthers(qb.sessions).length
      if (ra.stage === '' && behindNow > 0) out.push({ text: '', indent: INDENT.panel, buttons: [{ key: 'reload-all', label: 'Reload all', press: () => checkReloadAll($) }] })
      if (ra.stage === 'checking') out.push({ text: `${P}Reload all: reading each behind session's screen. Nothing is typed...`, color: c.muted, hang: 2 })
      if (ra.stage === 'ready') {
        const sends = ra.rows.filter(r => r.send)
        const skipped = ra.rows.filter(r => !r.send)
        if (sends.length > 0) {
          out.push({ text: `${P}${safeText(reloadAllAsk(sends.length))}`, color: c.warn, hang: 2 })
          out.push({ text: `${P}Will type into (${sends.length})`, color: c.muted })
          // Each by the end of its name and its id (review 2026-12-07), since two names can read the same.
          // A tab typed into by its terminal id says which app it is in (0.46.0).
          for (const r of sends) out.push({ text: `${D}${reloadAllTarget(safeText(labelOf(r.sessionId, r.label)), r.sessionId, sw - INDENT.detail)}${r.via ? ` in ${safeText(r.via)}` : ''}${r.suggestion ? `: ${SUGGESTION_NOTE}` : ''}`, color: c.text, ...(r.suggestion || r.via ? { hang: 2 } : {}) })
        } else out.push({ text: `${P}${ra.rows.length === 0 ? RELOAD_ALL_NOBODY : RELOAD_ALL_NONE}`, color: c.muted, hang: 2 })
        if (skipped.length > 0) {
          out.push({ text: `${P}Skipped (${skipped.length})`, color: c.muted })
          for (const r of skipped) out.push({ text: `${D}${reloadAllTarget(safeText(labelOf(r.sessionId, r.label)), r.sessionId, sw - INDENT.detail)}${r.via ? ` in ${safeText(r.via)}` : ''}: ${safeText(r.why)}`, color: c.muted, hang: 2 })
        }
        // Cancel first, so no answer that types is the one the focus lands on.
        out.push({ text: '', indent: INDENT.panel, buttons: [
          { key: 'reload-all-no', label: sends.length > 0 ? 'Cancel' : 'Close', press: async () => void (await update($, reloadAll, reloadAllIdle)) },
          ...(sends.length > 0 ? [{ key: 'reload-all-yes', label: `Type it into ${sends.length}`, press: () => runReloadAll($) }] : []),
        ] })
      }
      if (ra.stage === 'running' || ra.stage === 'done') {
        // A finished run says what it came to in one line (review 2026-12-07): '1 reloaded, 1 skipped'.
        out.push({ text: `${P}${ra.stage === 'running' ? 'Reload all: typing, one session at a time' : `Reload all: ${reloadAllTally(ra.rows)}`}`, color: c.muted })
        for (const r of ra.rows) {
          const res = r.result
          if (res) out.push({ text: `${D}${res.ok ? `${MARKS.ok} ` : `${MARKS.warn} `}${safeText(scrub(res.text))}`, color: res.ok ? c.ok : c.warn, hang: 2 })
          else out.push({ text: `${D}waiting: ${safeText(labelOf(r.sessionId, r.label))}`, color: c.muted, hang: 2 })
        }
        if (ra.stage === 'done') out.push({ text: '', indent: INDENT.panel, buttons: [{ key: 'reload-all-no', label: 'Close', press: async () => void (await update($, reloadAll, reloadAllIdle)) }] })
      }
      return out
    }

    const consentOf = (r: DashboardRow) => {
      // Only the host's own built-in row skips consent, never a plugin name a guest sends.
      if (r.builtin) return { decision: 'show' as const, key: '' }
      const plugin = r.plugin ?? r.id
      const marketplace = where[plugin] ?? undefined
      const key = consentKey(rowKey(r), marketplace)
      return { decision: decide(answers[key], marketplace, s.homes ?? [], s.off ?? []), key, marketplace }
    }
    const passed = list.filter(r => r.state === 'pass')
    const shownAll = passed.filter(r => consentOf(r).decision === 'show')
    // A built-in panel yields to a shown guest that declares its id (T-12-26b), so the person never sees the same panel twice.
    const yielded = yieldedBuiltins(shownAll)
    const passing = shownAll.filter(r => !(r.builtin && yielded.has(r.id)))
// The panel that takes a built-in's place also takes its key, so the pin, the order, the recency and the square the built-in had
// carry over.
    const keyOf = (row: DashboardRow) => (!row.builtin && yielded.has(row.id) ? row.id : slotKey(row))
    const asking = passed.filter(r => consentOf(r).decision === 'ask')
    const hidden = passed.filter(r => consentOf(r).decision === 'hidden')
    // Panels of a marketplace unticked in "Show panels from these marketplaces" (T-12-44): said once under Not shown, with no Show button.
    const unticked = passed.filter(r => consentOf(r).decision === 'off')
    const problems = list.filter(r => r.state !== 'pass')
    // The full check's warnings, said once as "Panel notes (N)" in plain words instead of a rule code under each panel (T-12-16 c).
    const notes: { title: string; text: string }[] = []
    const fullOf = (row: DashboardRow) => (row.plugin ? checks[`${row.plugin}:${row.id}`] : undefined)
    const copiesOf = (row: DashboardRow) => (row.plugin ? guestCopies[rowKey(row)] : undefined)
    const drawRow = (row: DashboardRow) => {
      gap()
      const full = fullOf(row)
      if (full?.status === 'fail') {
        lines.push({ text: `${MARKS.fail} ${safeText(row.title)}`, color: c.fail, bold: true })
        for (const why of full.reasons.slice(0, 3)) lines.push({ text: `  ${safeText(plainNote(why))}`, color: c.muted })
        return
      }
      if (row.paneId) {
        lines.push(heading(copiesNote(safeText(row.title), copiesOf(row)), keyOf(row)))
        lines.push({ text: `  draws its own pane (${row.paneId})`, color: c.muted })
        return
      }
      const v = row.view
      if (!v) return
      lines.push(heading(copiesNote(safeText(v.title), copiesOf(row)), keyOf(row)))
      drawBody(v, undefined, false, true, keyOf(row), false, row.builtin === true)
      if (full?.status === 'not-checked') lines.push({ text: `  full check: not checked (${full.reasons[0] ?? 'unknown'})`, color: c.muted })
      else if (full?.reasons.length) for (const why of full.reasons) notes.push({ title: safeText(row.title), text: safeText(plainNote(why)) })
      // Said plainly and muted: no mark, since it is neither a warning nor a failure (PNL-003), and no rule code.
      for (const why of full?.info?.slice(0, 2) ?? []) lines.push({ text: `  ${safeText(plainNote(why))}`, color: c.muted })
    }

    // Panel order (T-05b-03): pinned, then most recently used, then the rest.
    const slots: Slot[] = [
      // The thing being answered comes first while it exists (0.13.0).
      ...(decisionNow ? [{ key: 'decision', title: 'Decision', plugins: [], state: 'pass' as const }] : []),
      // Session control (0.12.0): every live session.
      ...(yielded.has('sessions') ? [] : [{ key: 'sessions', title: 'Session control', plugins: [], state: 'pass' as const }]),
      ...passing.map(row => ({ key: keyOf(row), title: row.title, plugins: row.plugin ? [row.plugin] : [], state: 'pass' as const })),
      // Config (0.17.0): every mod's settings, the /config rows, in one panel. Last, so it never moves a guest.
      { key: 'config', title: 'Config', plugins: [], state: 'pass' },
    ]
    const recent = await read($, used)
    const prefs = await read($, orderSettings)
    // Status lines and waiting questions sit between the pinned panels and the
    // rest, so a pinned panel stays right under the Refresh row (eval M2).
    const drawStatus = () => {
      lines.push(...renameLines(width))
      if (s.kitMissing) lines.push({ text: `${MARKS.fail} ${s.kitMissing}`, color: c.fail })
      if (s.checking) lines.push({ text: `${CHECKING}...`, color: c.muted })
      if (prefs.warning) lines.push({ text: `${MARKS.warn} ${safeText(prefs.warning)}`, color: c.warn })
      // The first pin's question: no hotkeys, like every button that decides something.
      if (prefs.asking) {
        const title = slots.find(sl => sl.key === prefs.asking)?.title ?? prefs.asking
        const verb = prefs.askingPinned ? 'Pin' : 'Unpin'
        lines.push({ text: `${verb} "${safeText(title)}" everywhere, or just in this project (writes ${OVERRIDE_PATH})?`, color: c.warn, bold: true })
        lines.push({ text: '', buttons: [
          { label: 'Everywhere', press: () => answerPinScope($, 'everywhere') },
          { label: 'Just this project', press: () => answerPinScope($, 'project') },
          { label: 'Cancel', press: () => answerPinScope($, 'cancel') },
        ] })
      }
      // One question at a time, the first waiting. Show and Hide carry no hotkey (eval H1).
      const ask = asking[0]
      if (ask) {
        gap()
        const { key, marketplace } = consentOf(ask)
        lines.push({ text: `Show panel from ${safeText(ask.plugin)} (${safeText(marketplace ?? 'local')})?`, color: c.warn, bold: true })
        lines.push({ text: `  "${safeText(ask.title)}" comes from another marketplace. Your answer is kept for it.`, color: c.muted })
        lines.push({ text: '', buttons: [
          { label: 'Show', primary: true, press: () => answer($, key, 'show') },
          { label: 'Hide', press: () => answer($, key, 'hide') },
        ] })
        if (asking.length > 1) lines.push({ text: `  ${asking.length - 1} more waiting to ask`, color: c.muted })
      }

    }
    // The Decision panel rides the pinned machinery: it leads the pinned slots while a decision file is valid.
    const stickyNow = decisionNow ? ['decision', ...prefs.sticky.filter(k => k !== 'decision')] : prefs.sticky
    const ordered = orderPanels(slots, stickyNow, recent, prefs.order)
    // The squares (2026-11-28): every panel the pane can show, and which of them are on. The feed keeps the
    // order above (pinned first by default, then most recently used); a waiting decision always leads.
    const all = chipKeys(slots.map(sl => sl.key))
    chipsNow = all
    const shownKeys = visibleKeys(navNow, ordered, all)
    const firstLoose = shownKeys.findIndex(k => !stickyNow.includes(k))
    const head = shownKeys.slice(0, firstLoose === -1 ? shownKeys.length : firstLoose)
    const chipTitle = (k: string) => (k === 'sessions' ? 'Session control' : k === 'config' ? 'Config' : safeText(slots.find(sl => sl.key === k)?.title ?? k))
    // The toggle rows: the view buttons, then the squares (plain, cut into the fewest rows that fit), then Turn all on.
    const squares: Press[] = all.map(k => ({ key: `chip:${k}`, label: `${isOn(navNow, k, all) ? '■' : '□'} ${chipTitle(k)}`, plain: true, press: () => changeNav($, n => toggleChip(n, k, chipsNow)) }))
    // One button for all or none (2026-12-10): Turn all off when every square is on, Turn all on otherwise. A press does what its
    // label says. The rows are packed for the wider word (ALL_LAYOUT_LABEL), so a press never moves a square to another row, and the
    // squares are still drawn when none is on, so one can be ticked back.
    const showAllButton: Press = { key: 'nav:all', label: allLabel(navNow, all), press: () => changeNav($, n => (allOn(n, chipsNow) ? hideAll(n, chipsNow) : showAll(n, chipsNow))) }
    const slotPress = (slot: ToggleSlot): Press => (slot.kind === 'mode' ? (modeButtons[slot.index] as Press) : slot.kind === 'chip' ? (squares[slot.index] as Press) : showAllButton)
    const toggleRoom = width - INDENT.panel
    let chipRows: Line[]
    if (width >= PICKS_FOLD_BELOW) chipRows = toggleRows(modeButtons.map(t => t.label), squares.map(t => t.label), ALL_LAYOUT_LABEL, toggleRoom).map(row => ({ text: '', indent: INDENT.panel, buttons: row.map(slotPress) }))
    else {
      // A narrow pane (T-12-32): the view toggles, then "Panels: N of M [ Choose ]". Choose opens the picks, Config first, and Turn all on.
      chipRows = foldedToggleRows(modeButtons.map(t => t.label), toggleRoom).map(row => ({ text: '', indent: INDENT.panel, buttons: row.map(i => modeButtons[i] as Press) }))
      const choose: Press = { key: 'picks:toggle', label: picksShown ? 'Done' : 'Choose', press: async () => void (await update($, picksOpen, v => !v)) }
      chipRows.push({ text: `${P}${picksLine(all.filter(k => isOn(navNow, k, all)).length, all.length)}`, color: c.text, buttons: [choose] })
      if (picksShown) {
        const order = picksOrder(all)
        const picked = order.map(k => squares[all.indexOf(k)] as Press)
        for (const row of packButtons([...picked.map(t => t.label), `[ ${ALL_LAYOUT_LABEL} ]`], toggleRoom)) chipRows.push({ text: '', indent: INDENT.panel, buttons: row.map(i => (i < picked.length ? (picked[i] as Press) : showAllButton)) })
      }
    }
    // The view buttons get a label: "(•) Feed ( ) One at a time" alone is a row of words that says nothing to someone who has not used the pane.
    if (chipRows[0]?.buttons?.[0]?.key === 'nav:feed') {
      chipRows[0] = { ...chipRows[0], text: 'View:', color: c.muted }
      // What the two views are, said once under them (final polish D4).
      chipRows.splice(1, 0, { text: `${P}${VIEW_HELP}`, color: c.muted, italic: true })
    }
    lines.splice(chipsAt, 0, ...chipRows)
    const sessionsBlock = await sessionLines(width)
    const cfgOpen = await read($, configOpen)
    const cfgNow = cfgOpen ? await read($, configRows) : { rows: [], failed: false }
    const cfgGroups = cfgOpen ? configGroups(cfgNow.rows.map(r => ({ ...r, provider: { plugin: r.plugin } })) as CfgRow[]) : []
    const nonces = cfgOpen ? await read($, configNonce) : {}
    const infoOpen = cfgOpen ? await read($, configInfo) : ''
    const drawKey = (key: string) => {
      if (key === 'sessions' && !yielded.has('sessions')) {
        gap()
        // Narrower: '1 waiting' for '1 waiting on you', then without the total, before any cut (seen at 120 columns).
        const shortHead = sessionsHeading(qb.sessions, qb.loaded, true)
        lines.push(heading(sessionsHeading(qb.sessions, qb.loaded), 'sessions', [shortHead, shortHead.replace(/ \(\d+\)/, '')]))
        lines.push(...sessionsBlock)
      } else if (key === 'config') {
        gap()
        lines.push(heading('Config', 'config'))
        lines.push({ text: `${P}Each installed mod's settings`, color: c.muted, buttons: [{ key: 'config:open', label: cfgOpen ? 'Close settings' : 'Open settings', press: async () => { const open = !(await read($, configOpen)); await update($, configOpen, () => open); if (open) await loadConfig($) } }] })
        if (cfgOpen && cfgNow.failed) lines.push({ text: `${P}${MARKS.warn} Could not read the settings: press Open settings again`, color: c.warn })
        else if (cfgOpen && cfgGroups.length === 0) lines.push({ text: `${P}No installed mod has settings`, color: c.muted })
        for (const g of cfgGroups) {
          lines.push({ text: `${P}${safeText(g.plugin)}`, color: c.text, bold: true })
          const pad = labelPad(g.rows.map(r => ({ label: safeText(r.label) })))
          // Every setting is here and editable here: a toggle or a choice steps with a press; a text or number setting is a field
          // typed in and sent with Enter. Only a row the engine locks, or a list it holds, is shown as text.
          for (const r of g.rows) {
            const label = safeText(r.label).padEnd(pad)
            // Each row starts with the info mark at column 2 and its label at column 4, the column rows had before the mark.
            const info: Press = { key: `config:info:${r.key}`, label: 'i', press: async () => void (await update($, configInfo, open => (open === r.key ? '' : r.key))) }
            const at = INDENT.panel
            if (r.isLocked) lines.push({ text: `${label}  ${safeText(valueText(r))} (locked)`, color: c.muted, info, indent: at, buttons: [] })
            else if (isStepped(r)) lines.push({ text: label, color: c.text, info, indent: at, buttons: [{ key: `config:set:${r.key}`, label: safeText(valueText(r)), press: () => setConfig($, r.key) }] })
            else if (r.kind === 'multichoice') {
              // Several of a list: the setting's own row, then one tick a line for each choice.
              lines.push({ text: label, color: c.text, info, indent: at, buttons: [] })
              const ticked = String(r.value).split(',')
              // A list with nothing to tick says so, so an empty row is never left unexplained.
              const none = emptyListNote(r.options)
              if (none) lines.push({ text: `${D}  ${none}`, color: c.muted })
              // An ordered list shows each tick's place (1 is first), so the order can be seen and changed by unticking and ticking again.
              for (const o of r.options ?? []) lines.push({ text: '', indent: INDENT.detail + 2, buttons: [{ key: `config:pick:${r.key}:${o}`, label: `${ticked.includes(o) ? '\u25a0' : '\u25a1'} ${r.ordered && ticked.includes(o) ? `${ticked.indexOf(o) + 1} ` : ''}${safeText(o)}`, plain: true, press: () => pickConfig($, r.key, o) }] })
            } else if ((r.kind === 'text' || r.kind === 'number') && !isOwnKey(r.key)) {
              // A free-text setting of a mod this Dashboard does not own is shown, never typed into here: nobody should have to free-text a config.
              lines.push({ text: `${label}  ${safeText(valueText(r))}`, color: c.muted, info, indent: at, buttons: [] })
              lines.push({ text: `${D}  ${SET_ELSEWHERE}`, color: c.muted })
            } else if (r.kind === 'text' || r.kind === 'number') lines.push({ text: label, color: c.text, info, indent: at, field: { key: (nonces[r.key] ?? 0) > 0 ? `config:text~${nonces[r.key]}:${r.key}` : `config:text:${r.key}`, value: String(r.value ?? ''), onSubmit: typed => void setTyped($, r.key, typed).catch(() => undefined) } })
            else lines.push({ text: `${label}  ${safeText(valueText(r))}`, color: c.muted, info, indent: at, buttons: [] })
            // The open block: what it does, then when a change takes effect. One at a time.
            if (infoOpen === r.key) for (const t of infoLines({ label: safeText(r.label), description: r.description, details: r.details, takesEffect: r.takesEffect }, safeText(g.plugin))) lines.push({ text: `${D}  ${safeText(t)}`, color: c.muted })
          }
        }
      } else if (key === 'decision') {
        if (!decisionNow) return
        gap()
        lines.push(heading('Decision', 'decision'))
        // The pane cannot be scrolled while the question box holds the keyboard, so the panel is fitted to the rows
        // the person can see: the pane's body rows less the rows already laid out above it (the version line, any
        // update notices, the Refresh row, this heading, each as the host wraps it).
        const bodyRows = e.props.scroll?.bodyRows
        const above = layOut(lines, width).length
        drawBody(decisionView(decisionNow, e.props.bodyColumns, Number.isFinite(bodyRows) ? bodyRows - above : undefined), undefined, false, false)
      } else {
        for (const row of passing.filter(r => keyOf(r) === key)) drawRow(row)
      }
    }
    head.forEach(drawKey)
    drawStatus()
    shownKeys.slice(head.length).forEach(drawKey)
    if (!shownKeys.some(k => k !== 'decision')) {
      gap()
      lines.push({ text: `${P}Nothing is switched on: press a square above.`, color: c.muted, italic: true })
    }
    gap()

    // Change forgets the saved answer; with the project file holding the pins,
    // Use Config instead is the way back (re-run UX-001b).
    const footerButtons: Press[] = prefs.locked.sticky ? []
      : prefs.from.sticky === 'project' ? [{ label: 'Use Config instead', press: () => changePins($, { kind: 'release' }) }]
      : prefs.scope !== '' ? [{ label: 'Change', press: () => forgetPinScope($) }] : []
    lines.push({ text: pinsFooter(prefs, prefs.locked), color: c.muted, ...(footerButtons.length ? { buttons: footerButtons } : {}) })
    gap()

    // The full check's warnings, in plain words and out of the way: the detail is one press on (T-12-16 c).
    if (notes.length > 0) {
      gap()
      lines.push({ text: `${P}Panel notes (${notes.length})`, color: c.muted, buttons: [{ key: 'notes:toggle', label: notesShown ? 'Hide' : 'Show', dim: true, press: async () => void (await update($, notesOpen, v => !v)) }] })
      if (notesShown) for (const n of notes) lines.push({ text: `${D}${n.title}: ${n.text}`, color: c.muted, hang: 2 })
    }

    if (problems.length > 0 || hidden.length > 0 || unticked.length > 0) {
      gap()
      // The heading carries the count and a Minimise or Expand button, so a folded list still says how many panels are held back (T-12-51).
      // Read the atom at press time, so two quick presses toggle twice (code review of PR 804).
      const toggleNotShown = async () => {
        let next = false
        await update($, notShownOff, v => (next = !v))
        await Promise.resolve($.store.set(NOT_SHOWN_KEY, next)).catch(() => undefined)
      }
      // The line for an unreadable settings file is the only place that says every guest panel is held back, so it is never folded away
      // and no button is offered while it shows (code review of PR 804).
      const folded = notShownFolded && !s.offUnreadable
      const heading = `Not shown (${problems.length + unticked.length + hidden.length})`
      lines.push(s.offUnreadable
        ? { text: heading, color: c.muted, bold: true }
        : { text: heading, color: c.muted, bold: true, buttons: [{ key: 'notshown:toggle', label: folded ? 'Expand' : 'Minimise', dim: true, press: toggleNotShown }] })
      // Folded, nothing below the heading is drawn; the reasons, their wording and their order are as they were.
      if (!folded) {
        for (const row of problems) {
          const name = safeText(`${row.title}${row.plugin && row.plugin !== row.title ? ` (${row.plugin})` : ''}`)
          lines.push({ text: `  ${MARKS.fail} ${name}: ${row.reason ?? 'problem'}`, color: c.muted })
        }
        // The line says what to do (eval of PR 800, MODS-2); when the list could not be read it says that instead, and the file to fix.
        const whyOff = s.offUnreadable
          ? "the file that holds Show panels from these marketplaces could not be read, so this panel is held back. Fix the Dashboard's settings.json and press Refresh"
          : 'its marketplace is unticked. Tick it under Show panels from these marketplaces in the Config panel to show it'
        for (const row of unticked) lines.push({ text: `  ${safeText(row.title)} (${safeText(row.plugin)}): ${whyOff}`, color: c.muted, hang: 2 })
        for (const row of hidden) {
          const { key } = consentOf(row)
          lines.push({ text: `  ${safeText(row.title)} (${safeText(row.plugin)}): hidden, as you chose`, color: c.muted, buttons: [
            { label: 'Show', press: () => answer($, key, 'show') },
          ] })
        }
      }
    }
    if (!s.checking && !s.kitMissing && list.length === 0) lines.push({ text: 'No panels yet.', color: c.muted })
    // A panel.json or panels/<id>.json that exists but could not be read is a problem worth seeing.
    for (const err of s.scanned?.readErrors.slice(0, 3) ?? []) lines.push({ text: `could not read ${safeText(err)}`, color: c.warn })

    return finish()
  })
}
