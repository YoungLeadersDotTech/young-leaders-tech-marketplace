// The Next steps panel as
// plain data: what to try next from the next-steps file of the marketplace this
// Dashboard was installed from, and for each step whether its plugin is
// installed, can be installed from that marketplace, or is waiting on a pull
// request there (one that adds or updates it). The Dashboard names no
// marketplace, plugin or host of its own: the steps and the plugin names are the
// marketplace's, and where gh asks is where Claude Code recorded the marketplace
// was added from. No engine here, so claude plugin test drives it directly;
// register.tsx feeds it the installed plugins, the marketplace's manifest and its
// open PRs.

import { NEXT_STEPS_ALL_UNTICKED, NEXT_STEPS_FAILED, NEXT_STEPS_NO_SOURCE, NEXT_STEPS_UNREADABLE, nextStepsNone } from './design'
import { safeText } from './host-logic'
import type { View, ViewRow } from './host-logic'
import { LIMITS, clip } from './view-limits'
import type { DashboardRow } from '../types'

export type StepGroup = 'core' | 'discovery' | 'authors'
// `marketplace` is set when steps of several marketplaces are drawn together: the one the step came from.
export type Step = { id: string; title: string; skill: string; plugin: string; group: StepGroup; marketplace?: string }
export type Pr = { number: number; url: string; login?: string; unverified?: true }
export type PrCheck = 'ok' | 'failed' | 'waiting' | 'off'

export const PANEL_ID = 'next-steps'
export const TITLE = 'Next steps'

const GROUPS: { group: StepGroup; heading: string }[] = [
  { group: 'core', heading: 'Everyday tools' },
  { group: 'discovery', heading: 'Discovery and PM' },
  { group: 'authors', heading: 'Authors: tools for building plugins' },
]
const NAME_OK = /^[a-z0-9][a-z0-9-]{0,62}$/
export const MARKETPLACE_OK = /^[A-Za-z0-9][A-Za-z0-9._-]{0,99}$/
// The marketplaces the "Marketplaces to read and trust" setting offers: every one Claude Code has added on this machine (the names
// in known_marketplaces.json, parsed), plus any an installed plugin or panel came from, once each and sorted. A name that is not a
// plain marketplace name is dropped, and an unreadable file gives only the installed ones.
export function marketplaceChoices(known: unknown, installedFrom: readonly (string | undefined)[]): string[] {
  const added = known && typeof known === 'object' && !Array.isArray(known) ? Object.keys(known) : []
  return [...new Set([...added, ...installedFrom].filter((m): m is string => typeof m === 'string' && MARKETPLACE_OK.test(m)))].sort()
}
const COPY_PREFIX_OK = /^[a-z0-9][a-z0-9-]{0,30}-$/
const HOST_OK = /^[a-z0-9][a-z0-9.-]{0,252}$/
const PART_OK = /^[A-Za-z0-9][A-Za-z0-9._-]{0,99}$/
const LOGIN_OK = /^[A-Za-z0-9][A-Za-z0-9-]{0,38}$/
const MANIFEST = '.claude-plugin/marketplace.json'

// The view contract's limits and `clip` are shared with the host's view check: see view-limits.ts.
const isObject = (v: unknown): v is Record<string, unknown> => typeof v === 'object' && v !== null && !Array.isArray(v)
const isGroup = (g: unknown): g is StepGroup => GROUPS.some(x => x.group === g)

function parseFile(text: string): Record<string, unknown> | undefined {
  try {
    const parsed = JSON.parse(text) as unknown
    return isObject(parsed) && parsed.version === 1 ? parsed : undefined
  } catch {
    return undefined
  }
}

// The steps from a marketplace's own next-steps.json (any marketplace's, so a bad entry is not
// ours to fix). A step whose skill is not "<its plugin>:<skill>", or with any field out of shape,
// is dropped, never drawn; `dropped` counts them so the panel's status line says so.
export function parseStepsCounted(text: string): { steps: Step[]; dropped: number } {
  const parsed = parseFile(text)
  if (!parsed || !Array.isArray(parsed.steps)) return { steps: [], dropped: 0 }
  const seen = new Set<string>()
  const steps = parsed.steps.flatMap((s): Step[] => {
    if (!isObject(s)) return []
    const { id, title, skill, plugin, group } = s
    if (typeof id !== 'string' || !NAME_OK.test(id) || seen.has(id)) return []
    if (typeof title !== 'string' || !title.trim() || title.length > LIMITS.label) return []
    if (typeof plugin !== 'string' || !NAME_OK.test(plugin)) return []
    if (typeof skill !== 'string') return []
    const [owner, name, ...rest] = skill.split(':')
    if (rest.length || owner !== plugin || !name || !NAME_OK.test(name)) return []
    if (!isGroup(group)) return []
    seen.add(id)
    return [{ id, title, skill, plugin, group }]
  })
  return { steps, dropped: parsed.steps.length - steps.length }
}

export const parseSteps = (text: string): Step[] => parseStepsCounted(text).steps

// The repo's parts, or undefined when the text is not "owner/repo" or
// "host/owner/repo" with safe parts (none may start with "-", so gh never
// reads one as a flag).
export function repoParts(repo: string): { host: string; owner: string; name: string } | undefined {
  const parts = repo.split('/')
  const [host, owner, name] = parts.length === 2 ? ['github.com', parts[0], parts[1]] : parts.length === 3 ? parts : []
  if (!host || !owner || !name || !HOST_OK.test(host) || !PART_OK.test(owner) || !PART_OK.test(name)) return undefined
  return { host, owner, name }
}

// Whether the marketplace's file asks for its open pull requests to be listed ("approvalPrs": true). A marketplace that reviews
// plugins before listing them opts in; every other, a public one included, has no PR line and no gh run, so a reader who only
// installs plugins is shown nothing about its maintainers' queue.
export function parseApprovalPrs(text: string): boolean {
  return parseFile(text)?.approvalPrs === true
}

// The name prefixes other marketplaces give the same plugins, as the file lists them ("copyPrefixes"): an
// installed copy under one of them counts as the step's plugin, and is the one whose skill is copied. Each is
// checked like a step; one out of shape is dropped.
export function parseCopyPrefixes(text: string): string[] {
  const list = parseFile(text)?.copyPrefixes
  if (!Array.isArray(list)) return []
  return [...new Set(list.filter((p): p is string => typeof p === 'string' && COPY_PREFIX_OK.test(p)))]
}

// The marketplaces Next steps reads: the one this Dashboard was installed from first, then each one ticked in the Config panel, each once.
// A name that is not a marketplace name is never used, since it becomes part of a folder name.
export function chooseMarketplaces(ticked: readonly string[], installedFrom: string | undefined): string[] {
  const own = installedFrom !== undefined && MARKETPLACE_OK.test(installedFrom) ? [installedFrom] : []
  return [...new Set([...own, ...ticked.filter(n => typeof n === 'string' && MARKETPLACE_OK.test(n))])]
}

// An absolute path with no control character and no `..` step; the folder Claude Code recorded for a marketplace.
function plainFolder(path: unknown): string | undefined {
  if (typeof path !== 'string' || !path.startsWith('/') || path.length > 1000 || /[\u0000-\u001f\u007f]/.test(path)) return undefined
  return path.split('/').includes('..') ? undefined : path.replace(/\/+$/, '') || undefined
}

// Where a marketplace's own files are on this machine: the folder known_marketplaces.json records for it, else
// the one Claude Code keeps marketplaces in, but only when the record lists the name (a leftover folder of a removed
// marketplace is never read) or the record could not be read at all (`known` is not an object). undefined when
// `name` is not a marketplace name or the record does not list it.
export function marketplaceFolder(known: unknown, name: string, configDir: string): string | undefined {
  if (!MARKETPLACE_OK.test(name)) return undefined
  const usual = `${configDir.replace(/\/+$/, '')}/plugins/marketplaces/${name}`
  if (!isObject(known)) return usual
  if (!Object.prototype.hasOwnProperty.call(known, name)) return undefined
  const entry = known[name]
  return (isObject(entry) ? plainFolder(entry.installLocation) : undefined) ?? usual
}

// The repo a recorded marketplace source names, as gh takes it: "owner/name" on github.com, "host/owner/name"
// elsewhere. undefined for a source we cannot read as one repo with safe parts (a local folder, a url, a
// group path). The repo gh asks about is only ever this, never anything a marketplace's own file says.
export function sourceRepo(source: unknown): string | undefined {
  const where = sourceWhere(source)
  if (!where) return undefined
  const [host = '', ...path] = where.replace(/\.git$/i, '').replace(/\/+$/, '').split('/')
  if (path.length !== 2) return undefined
  const repo = host.toLowerCase() === 'github.com' ? path.join('/') : `${host.toLowerCase()}/${path.join('/')}`
  return repoParts(repo) ? repo : undefined
}

// The repo the named marketplace was added from, read from known_marketplaces.json (parsed): see `sourceRepo`.
export function recordedRepo(known: unknown, name: string): string | undefined {
  const entry = isObject(known) && Object.prototype.hasOwnProperty.call(known, name) ? known[name] : undefined
  return isObject(entry) ? sourceRepo(entry.source) : undefined
}

// The hosts marketplaces were added from (known_marketplaces.json parsed), each once: the hosts a plan's PR link
// may name besides github.com, since gh is already trusted with those.
export function marketplaceHosts(known: unknown): string[] {
  if (!isObject(known)) return []
  const hosts = Object.values(known).flatMap(entry => {
    const host = (isObject(entry) ? sourceWhere(entry.source) : undefined)?.split('/')[0]?.toLowerCase()
    return host && HOST_OK.test(host) ? [host] : []
  })
  return [...new Set(hosts)]
}

function parseManifest(text: string): Record<string, unknown> | undefined {
  try {
    const parsed = JSON.parse(text) as unknown
    return isObject(parsed) && Array.isArray(parsed.plugins) ? parsed : undefined
  } catch {
    return undefined
  }
}

// The plugin names a marketplace lists, or undefined when its manifest cannot
// be read: then nothing is known about approval. When `name` is given, a
// manifest naming itself anything else is not that marketplace (TECH-707).
export function manifestPlugins(text: string, name?: string): Set<string> | undefined {
  const parsed = parseManifest(text)
  if (!parsed) return undefined
  if (name !== undefined && parsed.name !== name) return undefined
  return new Set((parsed.plugins as unknown[]).flatMap(p => (isObject(p) && typeof p.name === 'string' && NAME_OK.test(p.name) ? [p.name] : [])))
}

// A recorded source (a known_marketplaces.json entry's `source`) as host/path, or undefined when it is not a
// github repo or a git url.
function sourceWhere(source: unknown): string | undefined {
  if (!isObject(source)) return undefined
  if (source.source === 'github' && typeof source.repo === 'string') return `github.com/${source.repo}`
  if (source.source === 'git' && typeof source.url === 'string') {
    // ssh://git@host:22/owner/name, https://host/owner/name, git@host:owner/name: the host, never a port.
    const m = /^(?:[a-z+]+:\/\/(?:[^@/]+@)?([^/:\s]+)(?::\d+)?\/|[^@/\s]+@([^/:\s]+):)(.+)$/i.exec(source.url.trim())
    if (m) return `${m[1] ?? m[2]}/${m[3]}`
  }
  return undefined
}

// The two environment values the folder comes from. Only a hook can read them: a draw started after
// one returned gets empty text, so an empty read keeps the last real one (MOD-803).
export type SeenEnv = { configDir: string; home: string }
export function keepEnv(prev: SeenEnv | undefined, now: SeenEnv): SeenEnv {
  return now.configDir || now.home ? now : (prev ?? now)
}

// The name a manifest gives itself, for saying why it was not trusted.
export function manifestName(text: string): string | undefined {
  const n = parseManifest(text)?.name
  return typeof n === 'string' && MARKETPLACE_OK.test(n) ? n : undefined
}

// gh lists at most 100 files a PR: a PR at that cap may change more, so it is
// left out rather than read from a partial list (TECH-706).
const FILES_CAP = 100

// The open PRs that would add or update each plugin in the target: same repo
// (not a fork), not a draft, against the default branch, a link into this very
// repo, changing the manifest and the plugin's own VERSION or plugin.json.
// prs is gh pr list --json number,url,isDraft,isCrossRepository,baseRefName,
// author,files. The lowest number wins for a plugin, so the oldest is shown.
export function pendingPrs(prs: unknown, repo: string, base: string): Map<string, Pr> {
  const out = new Map<string, Pr>()
  const r = repoParts(repo)
  if (!r || !Array.isArray(prs) || !base) return out
  const prefix = `https://${r.host}/${r.owner}/${r.name}/pull/`
  for (const pr of prs) {
    if (!isObject(pr) || pr.isDraft !== false || pr.isCrossRepository !== false || pr.baseRefName !== base) continue
    const { number, url } = pr
    if (typeof number !== 'number' || !Number.isInteger(number) || number < 1 || typeof url !== 'string' || url !== `${prefix}${number}`) continue
    const raw = isObject(pr.author) ? pr.author.login : undefined
    const login = typeof raw === 'string' && LOGIN_OK.test(raw) ? raw : undefined
    const paths = Array.isArray(pr.files) ? pr.files.flatMap(f => (isObject(f) && typeof f.path === 'string' ? [f.path] : [])) : []
    if (paths.length >= FILES_CAP || !paths.includes(MANIFEST)) continue
    for (const path of paths) {
      const m = /^plugins\/([a-z0-9][a-z0-9-]{0,62})\/(?:VERSION|\.claude-plugin\/plugin\.json)$/.exec(path)
      const name = m?.[1]
      if (!name) continue
      const had = out.get(name)
      if (!had || had.number > number) out.set(name, { number, url, ...(login ? { login } : { unverified: true }) })
    }
  }
  return out
}

export const skillCommand = (step: Step, as?: string) => `/${as ?? step.plugin}:${step.skill.split(':')[1]}`
export const installCommand = (name: string, marketplace: string) => `/plugin install ${name}@${marketplace}`
const byText = (pr: Pr) => (pr.login ? ` by @${pr.login}` : pr.unverified ? ' by an unverified author' : '')

export type Inputs = {
  steps: Step[]
  // The marketplace the steps came from: install commands name it, and its PRs are the ones listed.
  marketplace: string
  // Steps in the file that were out of shape and so not drawn.
  dropped?: number
  // Installed plugin names, as installed (prefixed or not).
  installed: Set<string>
  // The file's copyPrefixes, so a copy installed from a marketplace that prefixes its plugins counts.
  copyPrefixes?: string[]
  // Plugins loaded in this session (from its command list). When given, an
  // installed copy that is not loaded (turned off) is not ready (ADV-004).
  loaded?: Set<string>
  // undefined: the marketplace's manifest could not be read.
  listed: Set<string> | undefined
  // With steps of several marketplaces: each one's own listed plugins (undefined: its manifest could not be read), by marketplace.
  listedBy?: Map<string, Set<string> | undefined>
  // Plugin name -> the PR that would add or update it.
  pending: Map<string, Pr>
  prCheck: PrCheck
  // Why the PR check failed, in our own words (never gh's output).
  prReason?: string
  // Test only: plugins treated as not installed, said in the status line.
  treatedMissing?: string[]
}

type Kind = 'ready' | 'off' | 'install' | 'approve' | 'unlisted'

// The name this step's plugin is installed under: its own name first, then
// the name under any prefix the file lists (a copy from another marketplace
// runs the same skill; ADV-003). A copy loaded in this session wins over one
// that is only installed.
export function installedAs(step: Step, p: Pick<Inputs, 'installed' | 'copyPrefixes' | 'loaded'>): string | undefined {
  const names = [step.plugin, ...(p.copyPrefixes ?? []).map(x => `${x}${step.plugin}`)].filter(n => p.installed.has(n))
  return names.find(n => !p.loaded || p.loaded.has(n)) ?? names[0]
}

// The plugins the step's own marketplace lists: its manifest's when several marketplaces are drawn together, else the one's.
const listedFor = (step: Step, p: Inputs): Set<string> | undefined => (step.marketplace && p.listedBy?.has(step.marketplace) ? p.listedBy.get(step.marketplace) : p.listed)

function kindOf(step: Step, p: Inputs): Kind {
  const as = installedAs(step, p)
  if (as) return !p.loaded || p.loaded.has(as) ? 'ready' : 'off'
  const listed = listedFor(step, p)
  if (!listed || listed.has(step.plugin)) return 'install'
  return p.pending.has(step.plugin) ? 'approve' : 'unlisted'
}

// The plugins whose PRs matter: every step's plugin, once.
export const stepNames = (steps: Step[]) => [...new Set(steps.map(s => s.plugin))]

// The skill that opens this pane. A step for it is never drawn: the panel is only ever seen inside the open Dashboard, so "open the
// Dashboard" would offer what the reader is already looking at, and it would count as a step that is ready.
export const OPEN_SELF_SKILL = 'marketplace-dashboard:show-dashboard'

// One row a step: its title with the command that does it, and the Copy button beside it (the host draws a row's `command` as a title,
// the command and one Copy button, for this panel's own rows only). A step that is ready carries its skill command, one that is not
// installed carries the install command, and nothing is drawn twice or in a separate block. The per-step "not installed" wording is gone:
// the headline counts them once ("8 not installed"). A step that needs more than a command (turned off, waiting on approval, not listed)
// has a short line saying so.
export function nextStepsView(p: Inputs): View {
  const steps = p.steps.filter(s => s.skill !== OPEN_SELF_SKILL)
  if (!steps.length) return { title: TITLE, status: { level: 'fail', text: NEXT_STEPS_FAILED }, sections: [] }
  const where = p.marketplace
  const kinds = new Map(steps.map(s => [s.id, kindOf(s, p)] as const))
  const unsure = !p.listed ? ` (could not read ${where}'s manifest)` : ''
  const unchecked = p.prCheck === 'failed' ? ' (open PRs could not be checked)' : p.prCheck === 'waiting' ? ' (checking open PRs)' : ''
  const row = (step: Step): ViewRow => {
    const name = step.plugin
    const kind = kinds.get(step.id)
    const pr = p.pending.get(name)
    const label = clip(step.title, LIMITS.label)
    if (kind === 'ready') return { label, command: clip(skillCommand(step, installedAs(step, p)), LIMITS.command), status: 'ok' }
    if (kind === 'off') return { label, value: clip(`${installedAs(step, p)} is installed but turned off: turn it on in /plugin`, LIMITS.value), status: 'info' }
    if (kind === 'install') return { label, command: clip(installCommand(name, step.marketplace ?? where), LIMITS.command), status: 'info' }
    if (kind === 'approve' && pr) return { label, value: clip(`Help approve: PR #${pr.number}${byText(pr)} (below)`, LIMITS.value), status: 'warn' }
    return { label, value: clip(`Not in ${step.marketplace ?? where} yet${unchecked}`, LIMITS.value), status: 'info' }
  }
  let budget = LIMITS.rows - 20
  const sections: View['sections'] = GROUPS.flatMap(({ group, heading }) => {
    const rows = steps.filter(s => s.group === group).map(row).slice(0, Math.max(0, budget))
    budget -= rows.length
    return rows.length ? [{ heading, rows }] : []
  })
  // Each waiting PR once, naming the step plugins it adds or updates. One that
  // adds a plugin this session lacks is a warning; an update is information.
  const prs = new Map<number, { pr: Pr; adds: string[]; updates: string[] }>()
  for (const name of stepNames(steps)) {
    const pr = p.pending.get(name)
    if (!pr) continue
    const entry = prs.get(pr.number) ?? { pr, adds: [], updates: [] }
    ;(p.listed?.has(name) ? entry.updates : entry.adds).push(name)
    prs.set(pr.number, entry)
  }
  const helps = new Set(steps.filter(s => kinds.get(s.id) === 'approve').map(s => s.plugin))
  if (prs.size) {
    const rows = [...prs.values()]
      .sort((x, y) => x.pr.number - y.pr.number)
      .slice(0, 20)
      .map(({ pr, adds, updates }): ViewRow => {
        const what = [adds.length ? `adds ${adds.join(', ')}` : '', updates.length ? `updates ${updates.join(', ')}` : ''].filter(Boolean).join('; ')
        return { label: clip(`PR #${pr.number}${byText(pr)}: ${what}`, LIMITS.label), value: pr.url, status: adds.some(a => helps.has(a)) ? 'warn' : 'info' }
      })
    sections.push({ heading: `Waiting on approval in ${where}`, rows })
  }
  const ready = steps.filter(s => kinds.get(s.id) === 'ready').length
  const toInstall = steps.filter(s => kinds.get(s.id) === 'install').length
  // One count line: which are ready is read from the marks on the rows below it.
  const parts = [`${ready} of ${steps.length} steps ready`]
  if (toInstall) parts.push(`${toInstall} not installed${unsure}`)
  if (prs.size) parts.push(`${prs.size} PR${prs.size === 1 ? '' : 's'} waiting on approval in ${where}`)
  if (p.prCheck === 'failed') parts.push(`open PRs could not be checked${p.prReason ? `: ${p.prReason}` : ''}`)
  // Until the PR check answers, say so: a full house and an unchecked one must not read the same (ADV-006).
  if (p.prCheck === 'waiting') parts.push(`checking open PRs in ${where}`)
  if (p.dropped) parts.push(`${p.dropped} step${p.dropped === 1 ? '' : 's'} in the file could not be read`)
  if (p.treatedMissing?.length) parts.push(`test: treating ${p.treatedMissing.join(', ')} as not installed`)
  const level = p.prCheck === 'failed' || p.treatedMissing?.length || p.dropped || helps.size ? 'warn' : ready === steps.length ? 'ok' : 'info'
  return { title: TITLE, status: { level, text: clip(parts.join('; '), LIMITS.status) }, sections }
}

// What the panel says when there are no steps to draw because there is nowhere to read them from, the
// marketplace has none, everything is unticked (plain states in fixed words, level info) or the settings file
// cannot be read (a warning, held back like the guest panels). A file that is there but
// holds no readable step is the failure `nextStepsView` draws.
export function noStepsView(kind: 'no-source' | 'no-file' | 'all-unticked' | 'unreadable', marketplace = ''): View {
  const text = kind === 'no-source' ? NEXT_STEPS_NO_SOURCE : kind === 'all-unticked' ? NEXT_STEPS_ALL_UNTICKED : kind === 'unreadable' ? NEXT_STEPS_UNREADABLE : nextStepsNone(marketplace)
  // An unreadable settings file is a fault the person can fix, so it is drawn as a warning; the other states are plain.
  return { title: TITLE, status: { level: kind === 'unreadable' ? 'warn' : 'info', text: clip(text, LIMITS.status) }, sections: [] }
}

// The marketplaces Next steps may read: the wanted ones less any unticked in "Show panels from these marketplaces" (the install marketplace and
// an old nextSteps name included), in their order.
export function withoutUnticked(wanted: readonly string[], unticked: readonly string[]): string[] {
  return wanted.filter(n => !unticked.includes(n))
}

// The gh runs for a marketplace's repo (the one it was added from), in order: its default branch, then its open
// PRs to that branch. Its manifest is read from the marketplace's folder on this machine, never through gh.
export function ghArgv(repo: string): { repo: string[]; prs: (base: string) => string[] } | undefined {
  const r = repoParts(repo)
  if (!r) return undefined
  return {
    repo: ['gh', 'api', '--hostname', r.host, '--jq', '.default_branch', `repos/${r.owner}/${r.name}`],
    prs: base => ['gh', 'pr', 'list', '--repo', repo, '--state', 'open', `--base=${base}`, '--limit', '100', '--json', 'number,url,isDraft,isCrossRepository,baseRefName,author,files'],
  }
}

// Why a gh run failed, in our own words: never gh's own text, which could
// carry anything into the pane (MOD-701).
export function ghProblem(r: { threw?: string; exitCode?: number; stderr?: string; timedOut?: boolean } | undefined, host: string): string {
  if (!r) return 'gh did not run'
  // The engine ends a run at its limit as exit 1 with no output, so the time
  // taken says it timed out, not the text (gotcha 31, ADV-006).
  if (r.timedOut) return 'gh timed out'
  if (r.threw !== undefined) return /timed? ?out|timeout/i.test(r.threw) ? 'gh timed out' : /ENOENT|not found|spawn/i.test(r.threw) ? 'gh is not installed' : 'gh did not run'
  const err = r.stderr ?? ''
  // gh's own exit code for "needs authentication" is 4; a 401 from the API arrives as exit 1 with the status in the text (MOD-804).
  if (r.exitCode === 4 || /\b401\b|bad credentials|gh auth login|GH_TOKEN/i.test(err)) return host ? `gh is not logged in to ${host}: run gh auth login --hostname ${host}` : 'gh is not logged in: run gh auth login'
  if (/404|not found|could not resolve to a repository/i.test(err)) return host ? `gh cannot see the repo on ${host}` : 'gh cannot see the repo'
  return `gh exited ${r.exitCode ?? 'with an error'}`
}

// When to fetch again: 30 minutes after a good fetch, 2 after a failed one.
export const PR_EVERY_MS = 30 * 60_000
export const PR_RETRY_MS = 2 * 60_000
export function fetchDue(cache: { target: string; at: number; ok: boolean } | undefined, target: string, now: number): boolean {
  if (!cache || cache.target !== target) return true
  // A clock that stepped back counts as due.
  if (now < cache.at) return true
  return now - cache.at >= (cache.ok ? PR_EVERY_MS : PR_RETRY_MS)
}

// The Claude Code config folder: above the host's /plugins/cache/ install
// path, else CLAUDE_CONFIG_DIR, else ~/.claude.
const CACHE_MARK = '/plugins/cache/'
export function configDirOf(root: string, configDir: string, home: string): string | undefined {
  const at = root.indexOf(CACHE_MARK)
  if (at > 0) return root.slice(0, at)
  if (configDir) return configDir
  return home ? `${home}/.claude` : undefined
}

// A Next steps panel that could not be built at all (T-B155-03). It is a failed row, so the
// pane counts it and lists it under Not shown with the reason, rather than drawing a `pass`
// row with a warning inside. A view that merely warns (gh failed, Help approve) still draws
// and is not a problem: it is advice or a degraded check, and its status line says which.
export function nextStepsBroken(why: string): DashboardRow {
  const text = clip(safeText(why).trim() || 'unknown error', 150)
  return { builtin: true, id: PANEL_ID, title: TITLE, plugin: undefined, state: 'fail', reason: `could not be drawn: ${text}` }
}
