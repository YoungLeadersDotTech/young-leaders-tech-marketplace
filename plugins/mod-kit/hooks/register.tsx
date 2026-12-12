import { atom, read, update } from 'claude-code'
import type { EngineInterface, Register } from 'claude-code'

import type { ModCheckRow, SubagentCalls } from '../types'
import { kitVersion, registerKitNoun } from './registry'
import { INDENT, pad, wrapHang } from './layout'
import { palette } from './theme'
import { placementNote } from './placement'
import { kitHome, kitSettings, kitSettingsPath } from './settings'
import type { KitSettings } from './settings'

const PANE = 'mod-check'
const TITLE = 'Mod check'
// Change the tag when a row's fields change: it declines what an earlier
// version stored, which outlives a reload.
const checks = atom({ plugin: 'mod-kit', key: 'checks' } as const, [] as ModCheckRow[], {
  shape: 'checks-2',
})
// $.state outlives a hot reload, so this counts loads in the session.
const loads = atom({ plugin: 'mod-kit', key: 'loads' } as const, 0)
const version = atom({ plugin: 'mod-kit', key: 'version' } as const, '')
// How many check runs are under way, so the pane can draw before they finish.
// A count, not a flag: a press on the Dashboard and the session start can overlap.
const running = atom({ plugin: 'mod-kit', key: 'running' } as const, 0)
// Overlapping runs are coordinated in module variables, not $.state: a hook
// that overlaps another keeps reading its own earlier $.state value (gotchas).
// $.state only carries the count to the pane. A reload starts both afresh.
let inFlight = 0
let lastRun = 0
// Spike evidence (T-01-04): subagent tool calls the mod sees.
const subagents = atom({ plugin: 'mod-kit', key: 'subagents' } as const, {
  count: 0,
  last: '',
} as SubagentCalls)

// Whether the Details lines (the counters) are shown: a person asks for them, they are not for a first look (M1, 2026-12-10).
const detailsOpen = atom({ plugin: 'mod-kit', key: 'detailsOpen' } as const, false as boolean)

const TIMEOUT_MS = 5000

// mod-kit's two settings, from the Dashboard's settings file (settings.ts): the defaults when there is no Dashboard, no file or a file
// that cannot be read. The env names are spelled where they are read.
async function readKit($: EngineInterface): Promise<KitSettings> {
  try {
    const home = kitHome({ override: await $.env.get('MARKETPLACE_DASHBOARD_HOME'), configDir: await $.env.get('CLAUDE_CONFIG_DIR'), home: await $.env.get('HOME') })
    const path = kitSettingsPath(home)
    return kitSettings(path ? String(await $.fs.read(path)) : undefined)
  } catch {
    return kitSettings(undefined)
  }
}

async function runs(
  $: EngineInterface,
  argv: string[],
  label: string,
  failNote?: string,
): Promise<ModCheckRow> {
  const startedAt = await $.clock.now()
  try {
    const { exitCode } = await $.process.run(argv, { timeoutMs: TIMEOUT_MS })
    if (exitCode === 0) return { status: 'pass', label }
    return { status: 'fail', label: failNote ? `${label} (${failNote})` : label }
  } catch {
    // process.run rejects both when the command cannot start and when it is
    // still running at the timeout; only the time taken tells them apart.
    const ranFor = (await $.clock.now()) - startedAt
    return { status: 'fail', label: `${label} (${ranFor >= TIMEOUT_MS ? 'timed out' : 'not installed'})` }
  }
}

// Reads the plugin's own manifest: proves file access without writing into an
// installed plugin's folder, and gives the version for the info line.
async function readsFiles($: EngineInterface): Promise<{ row: ModCheckRow; version: string }> {
  const label = 'Can read files'
  try {
    const text = await $.fs.read(`${$.plugin.root}/.claude-plugin/plugin.json`)
    JSON.parse(String(text))
    return { row: { status: 'pass', label }, version: kitVersion(String(text)) }
  } catch {
    return { row: { status: 'fail', label }, version: '' }
  }
}

const summarise = (rows: ModCheckRow[]) => {
  const passed = rows.filter(row => row.status === 'pass').length
  return `Mod check: ${passed} pass, ${rows.length - passed} fail`
}

const CHECKING = 'checking git, gh and file access'

// Draw first, then check: the pane opens (or the status line says "checking")
// before git and gh run, and fills in when they answer. Every open falls back
// the same way: a pane that is not placed leaves the summary in the status line
// and the engine's reason in one toast once the checks are done. "Could not be
// placed", not "not shown": in a narrow terminal the engine keeps an
// already-open pane docked below the chat yet still answers not placed. A
// placed pane clears that line, so it never shows an older summary than the pane.
// The checks run side by side: the hooks that call this hold up the session
// start, the Skill call or the prompt until they finish.
async function showChecks($: EngineInterface) {
  const run = ++lastRun
  inFlight += 1
  await update($, running, () => inFlight)
  let opened: Awaited<ReturnType<typeof $.ui.open>>
  try {
    // Reading the plugin's own manifest is fast and local, so the first
    // drawing already names the version that loaded.
    const files = await readsFiles($)
    await update($, version, () => files.version)
    opened = await $.ui.open({ id: PANE, title: TITLE })
    $.ui.status(opened.isPlaced ? undefined : `Mod check: ${CHECKING}`)

    const [git, gh] = await Promise.all([
      runs($, ['git', '--version'], 'git'),
      runs($, ['gh', 'auth', 'status'], 'gh', 'not logged in'),
    ])
    // An older, slower run never overwrites a newer result.
    if (run === lastRun) await update($, checks, () => [git, gh, files.row])
  } finally {
    // Cleared even when an open or a write fails, so "checking" never sticks.
    inFlight = Math.max(0, inFlight - 1)
    await update($, running, () => inFlight)
  }

  if (!opened.isPlaced) {
    const summary = summarise(await read($, checks))
    $.ui.status(summary)
    $.ui.toast(`${summary}. Pane could not be placed: ${opened.reason}.`)
  }
}

export const register: Register = on => {
  registerKitNoun(on)
  // Opens the Mod check pane and runs its checks (1.0.0): what the Dashboard's Open button
  // presses, in place of the removed mod-doctor skill. Here, not in registry.ts, because a hook
  // cannot hand $ to a function declared in another file. Answers 0.
  on('modKit.openCheck', async $ => {
    await showChecks($)
    return { value: 0 }
  })

  on('session.start', async ($, e, next) => {
    await update($, loads, n => (n ?? 0) + 1)
    // A reload mid-check never ran its finally; the new module starts at 0.
    await update($, running, () => inFlight)
    // Off by default since 0.8.0 (the owner, 2026-11-18): the pane no longer comes up in every session.
    // $.modKit.openCheck (the Dashboard's Open button) still opens it and runs the checks.
    if ((await readKit($)).openOnStart) await showChecks($)

    return next(e)
  })

  on('tool.call', async ($, e, next) => {
    if (e.agentId !== undefined) {
      const agent = e.agentId
      await update($, subagents, seen => ({ count: (seen?.count ?? 0) + 1, last: agent }))
    }

    return next(e)
  })

  on('ui.render', { component: 'Pane', requestId: PANE }, async ($, e) => {
    const { Box, Button, Text } = $.ui.resolve(e)
    const rows = await read($, checks)
    const isChecking = (await read($, running)) > 0
    const count = await read($, loads)
    const shown = await read($, version)
    const agents = await read($, subagents)
    const detailsShown = await read($, detailsOpen)

    // Pane colours: the one value the Dashboard stores and both panes read.
    const c = palette((await readKit($)).theme)
    // The pane design pattern (references/pane-design.md): headings at column
    // 0, lines inside at column 2, one mark per row (✓ or ✗), and every line
    // wrapped to the pane with a hanging indent.
    const failed = !isChecking && rows.some(row => row.status === 'fail')
    type Line = { text: string; color: string; bold?: boolean }
    const inside = (text: string, color: string, bold?: boolean): Line => ({ text: pad(INDENT.panel) + text, color, bold })
    const lines: Line[] = [{ text: `mod-kit ${shown || '(version unknown)'} loaded`, color: c.heading, bold: true }]
    if (isChecking) lines.push(inside(`${CHECKING}…`, c.muted))
    for (const row of rows) {
      const pass = row.status === 'pass'
      lines.push(inside(`${pass ? '✓' : '✗'} ${row.label}`, isChecking ? c.muted : pass ? c.ok : c.fail, !isChecking && !pass))
    }
    if (failed) lines.push(inside('Fix each ✗ row (see the mod-kit README, Mod check).', c.text))
    // Where the pane goes, only when the terminal's width changes it (e.viewport is the whole surface; the pane's own room is bodyColumns).
    const placement = placementNote(e.viewport?.columns)
    if (placement) lines.push(inside(placement, c.muted))
    // A continuation hangs 2 past its line's start: under a row's text, past the mark.
    const laid = lines.flatMap(line => wrapHang(line.text, e.props.bodyColumns, 2).map(text => ({ ...line, text })))
    // The counters are for someone who asks: a count, never an agent id.
    const details = detailsShown ? [inside(`Loads this session: ${count}`, c.muted), inside(`Subagent tool calls seen: ${agents.count}`, c.muted)] : []
    return (
      <Box flexDirection="column">
        {laid.map(line => (
          <Text color={line.color} bold={line.bold}>
            {line.text}
          </Text>
        ))}
        <Box flexDirection="row" gap={1}>
          <Text color={c.heading} bold>
            Details
          </Text>
          <Button key="details:toggle" onPress={() => void update($, detailsOpen, open => !open)}>
            {detailsShown ? 'Hide' : 'Show'}
          </Button>
        </Box>
        {details.map(line => (
          <Text color={line.color}>{line.text}</Text>
        ))}
      </Box>
    )
  })
}
