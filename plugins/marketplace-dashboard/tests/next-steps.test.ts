import { expect, test } from 'claude-code/testing'

import { checkView, slotKey } from '../hooks/host-logic'
import { NEXT_STEPS_FAILED } from '../hooks/design'
import {
  PR_EVERY_MS,
  PR_RETRY_MS,
  configDirOf,
  fetchDue,
  ghArgv,
  manifestName,
  manifestPlugins,
  marketplaceFolder,
  marketplaceHosts,
  ghProblem,
  keepEnv,
  noStepsView,
  withoutUnticked,
  recordedRepo,
  sourceRepo,
  nextStepsBroken,
  nextStepsView,
  parseApprovalPrs,
  parseCopyPrefixes,
  parseSteps,
  parseStepsCounted,
  pendingPrs,
  repoParts,
  stepNames,
} from '../hooks/next-steps'
import type { Inputs, Pr } from '../hooks/next-steps'

// T-07-02a, T-12-26f: the Next steps panel as plain data. The steps come from the next-steps file of
// the marketplace the Dashboard was installed from, so the names here are made up: the Dashboard
// holds no marketplace, plugin or host name. Each step shows the skill to copy when its plugin is
// installed, the install command when the marketplace lists it, or the PR waiting on approval there:
// one adding the plugin ("Help approve"), or one that updates a listed plugin.

const STEPS_JSON = JSON.stringify({
  version: 1,
  copyPrefixes: ['corp-'],
  steps: [
    { id: 'plan-work', title: 'Plan a piece of work', skill: 'alpha:create', plugin: 'alpha', group: 'core' },
    { id: 'ship-plan', title: 'Test, review and open a pull request', skill: 'alpha:ship', plugin: 'alpha', group: 'core' },
    { id: 'committee-review', title: 'Get a scored committee review', skill: 'beta:review', plugin: 'beta', group: 'core' },
    { id: 'templates', title: 'Analyse the templates', skill: 'gamma:analyse', plugin: 'gamma', group: 'discovery' },
    { id: 'build-skill', title: 'Build or edit a skill', skill: 'delta:build', plugin: 'delta', group: 'authors' },
  ],
})
const STEPS = parseSteps(STEPS_JSON)
const MARKET = 'corp-market'
const REPO = 'git.corp.example/corp/market'
const PRS = 'https://git.corp.example/corp/market/pull/'
const pr = (number: number, files: string[], extra: Record<string, unknown> = {}) => ({
  number,
  url: `${PRS}${number}`,
  isDraft: false,
  isCrossRepository: false,
  baseRefName: 'main',
  author: { login: 'some-author' },
  files: files.map(path => ({ path })),
  ...extra,
})
const inputs = (over: Partial<Inputs>): Inputs => ({
  steps: STEPS,
  marketplace: MARKET,
  installed: new Set(),
  listed: new Set(),
  pending: new Map(),
  prCheck: 'ok',
  ...over,
})
const ALL = new Set(['alpha', 'beta', 'gamma', 'delta'])

test('steps are read from the next-steps file and a bad entry is dropped, not drawn', () => {
  expect(STEPS.map(s => s.id)).toEqual(['plan-work', 'ship-plan', 'committee-review', 'templates', 'build-skill'])
  const bad = JSON.stringify({
    version: 1,
    steps: [
      { id: 'ok', title: 'Fine', skill: 'a-b:c', plugin: 'a-b', group: 'core' },
      { id: 'no-skill', title: 'Missing skill', plugin: 'a-b', group: 'core' },
      { id: 'odd-plugin', title: 'Bad name', skill: 'x:y', plugin: 'Bad Name', group: 'core' },
      { id: 'skill-elsewhere', title: 'Skill of another plugin', skill: 'other:y', plugin: 'a-b', group: 'core' },
      { id: 'odd-group', title: 'Unknown group', skill: 'a-b:c', plugin: 'a-b', group: 'nope' },
    ],
  })
  expect(parseSteps(bad).map(s => s.id)).toEqual(['ok'])
  expect(parseStepsCounted(bad)).toMatchObject({ dropped: 4 })
  expect(parseStepsCounted(STEPS_JSON).dropped).toBe(0)
  expect(parseStepsCounted('not json')).toEqual({ steps: [], dropped: 0 })
  expect(parseSteps('not json')).toEqual([])
  expect(parseSteps(JSON.stringify({ version: 2, steps: [] }))).toEqual([])
  expect(parseSteps('')).toEqual([])
})

test('the file may name prefixes other marketplaces give the same plugins; one out of shape is dropped', () => {
  expect(parseCopyPrefixes(STEPS_JSON)).toEqual(['corp-'])
  expect(parseCopyPrefixes(JSON.stringify({ version: 1, copyPrefixes: ['ok-', 'Caps-', 'x', '', 'a b-', 7, 'ok-'], steps: [] }))).toEqual(['ok-'])
  expect(parseCopyPrefixes(JSON.stringify({ version: 1, steps: [] }))).toEqual([])
  expect(parseCopyPrefixes(JSON.stringify({ version: 1, copyPrefixes: 'corp-' }))).toEqual([])
  expect(parseCopyPrefixes('not json')).toEqual([])
  expect(repoParts('o/r')).toEqual({ host: 'github.com', owner: 'o', name: 'r' })
  expect(repoParts('-o/r')).toBe(undefined)
  expect(repoParts('h/o/r/x')).toBe(undefined)
  expect(repoParts('evil host/o/r')).toBe(undefined)
})

test('the marketplace folder is where Claude Code recorded it, else the conventional one', () => {
  const known = {
    here: { source: { source: 'github', repo: 'o/r' }, installLocation: '/cfg/plugins/marketplaces/here' },
    local: { source: { source: 'directory', path: '/work/market' }, installLocation: '/work/market/' },
    odd: { installLocation: '/cfg/../etc' },
    rel: { installLocation: 'plugins/marketplaces/rel' },
    ctl: { installLocation: '/cfg/x\u0007y' },
  }
  expect(marketplaceFolder(known, 'here', '/cfg')).toBe('/cfg/plugins/marketplaces/here')
  expect(marketplaceFolder(known, 'local', '/cfg')).toBe('/work/market')
  expect(marketplaceFolder(known, 'odd', '/cfg')).toBe('/cfg/plugins/marketplaces/odd')
  expect(marketplaceFolder(known, 'rel', '/cfg')).toBe('/cfg/plugins/marketplaces/rel')
  expect(marketplaceFolder(known, 'ctl', '/cfg')).toBe('/cfg/plugins/marketplaces/ctl')
  // A record that does not list the name means the marketplace was removed: a folder left behind is not read.
  expect(marketplaceFolder(known, 'unlisted', '/cfg')).toBe(undefined)
  // No record at all (unreadable or missing): the usual folder is the best there is.
  expect(marketplaceFolder(undefined, 'here', '/cfg')).toBe('/cfg/plugins/marketplaces/here')
  expect(marketplaceFolder(null, 'here', '/cfg')).toBe('/cfg/plugins/marketplaces/here')
  expect(marketplaceFolder('not an object', 'here', '/cfg')).toBe('/cfg/plugins/marketplaces/here')
  // A name that could climb out of the folder is not looked up.
  expect(marketplaceFolder(known, '../x', '/cfg')).toBe(undefined)
  expect(marketplaceFolder({ constructor: {} }, 'constructor', '/cfg')).toBe('/cfg/plugins/marketplaces/constructor')
})

test('the marketplace manifest gives the listed plugin names, or nothing when unreadable or not that marketplace', () => {
  const text = JSON.stringify({ name: 'm', plugins: [{ name: 'alpha' }, { name: 'beta-two' }, { source: 'x' }] })
  const names = manifestPlugins(text)
  expect(names && [...names].sort()).toEqual(['alpha', 'beta-two'])
  expect(manifestPlugins(text, 'm')?.size).toBe(2)
  // A manifest that names itself something else is not the marketplace asked about (TECH-707).
  expect(manifestPlugins(text, MARKET)).toBe(undefined)
  expect(manifestName(text)).toBe('m')
  expect(manifestPlugins('{')).toBe(undefined)
  expect(manifestPlugins(JSON.stringify({ plugins: 'x' }))).toBe(undefined)
})

test('a waiting PR is same-repo, not a draft, to the default branch, a link into this repo, and changes the manifest and the plugin version', () => {
  const manifest = '.claude-plugin/marketplace.json'
  const prs = [
    pr(5, [manifest, 'plugins/alpha/VERSION', 'plugins/beta/.claude-plugin/plugin.json']),
    pr(10, [manifest, 'plugins/gamma/VERSION']),
    pr(3, ['plugins/delta/VERSION']),
    pr(6, [manifest, 'plugins/one/VERSION'], { isCrossRepository: true }),
    pr(7, [manifest, 'plugins/two/VERSION'], { isDraft: true }),
    pr(8, [manifest, 'plugins/three/VERSION'], { baseRefName: 'feature' }),
    pr(9, [manifest, 'plugins/four/VERSION'], { url: 'https://evil.example/pull/9' }),
    pr(11, [manifest, 'plugins/five/VERSION'], { url: 'https://x:token@git.corp.example/corp/market/pull/11' }),
    // A README edit is not an update (MOD-712).
    pr(4, [manifest, 'plugins/six/README.md']),
  ]
  const got = pendingPrs(prs, REPO, 'main')
  expect([...got.keys()].sort()).toEqual(['alpha', 'beta', 'gamma'])
  expect(got.get('alpha')).toEqual({ number: 5, url: `${PRS}5`, login: 'some-author' })
  // The oldest waiting PR is shown for a plugin.
  const two = pendingPrs([pr(14, [manifest, 'plugins/x/VERSION']), pr(13, [manifest, 'plugins/x/VERSION'])], REPO, 'main')
  expect(two.get('x')?.number).toBe(13)
  expect(pendingPrs(prs, REPO, '')).toEqual(new Map())
  expect(pendingPrs('not a list', REPO, 'main')).toEqual(new Map())
  // A login out of shape is not printed, and the PR says so (SEC-713).
  expect(pendingPrs([pr(12, [manifest, 'plugins/x/VERSION'], { author: { login: '-bad' } })], REPO, 'main').get('x')).toEqual({ number: 12, url: `${PRS}12`, unverified: true })
  // A PR at gh's 100-file cap may list only part of its files, so it is left out (TECH-706).
  const big = Array.from({ length: 98 }, (_, i) => `docs/${i}.md`)
  expect(pendingPrs([pr(15, [manifest, 'plugins/x/VERSION', ...big])], REPO, 'main').size).toBe(0)
  expect(pendingPrs([pr(15, [manifest, 'plugins/x/VERSION', ...big.slice(1)])], REPO, 'main').size).toBe(1)
})

const rowsOf = (view: ReturnType<typeof nextStepsView>) => view.sections.flatMap(s => s.rows)
const rowNamed = (view: ReturnType<typeof nextStepsView>, label: string) => rowsOf(view).find(r => r.label === label)

for (const surface of ['terminal', 'desktop'] as const) {
  test(`a ready step is one row with its skill command and a mark, and there is no separate command list (${surface})`, () => {
    const view = nextStepsView(inputs({ installed: ALL, listed: new Set(['gamma']) }))
    expect(checkView(view).ok).toBe(true)
    expect(view.title).toBe('Next steps')
    expect(view.status).toEqual({ level: 'ok', text: '5 of 5 steps ready' })
    expect(view.commands).toBeUndefined()
    expect(view.sections.map(s => s.heading)).toEqual(['Everyday tools', 'Discovery and PM', 'Authors: tools for building plugins'])
    expect(rowNamed(view, 'Plan a piece of work')).toEqual({ label: 'Plan a piece of work', command: '/alpha:create', status: 'ok' })
    expect(rowsOf(view)).toHaveLength(5)
  })

  test(`a copy installed under a prefix another marketplace gives counts as ready, and its own name is copied (${surface})`, () => {
    // ADV-003: the steps name beta, but this machine has corp-beta.
    const view = nextStepsView(inputs({ marketplace: 'home-market', installed: new Set(['corp-beta']), copyPrefixes: ['corp-'], listed: undefined, prCheck: 'off' }))
    expect(rowNamed(view, 'Get a scored committee review')?.command).toBe('/corp-beta:review')
    expect(rowsOf(view).some(r => r.command === '/plugin install beta@home-market')).toBe(false)
    expect(view.status?.text).toBe("1 of 5 steps ready; 4 not installed (could not read home-market's manifest)")
    // Without the prefixes it would offer to install a second copy.
    const without = nextStepsView(inputs({ marketplace: 'home-market', installed: new Set(['corp-beta']), listed: undefined, prCheck: 'off' }))
    expect(rowsOf(without).some(r => r.command === '/plugin install beta@home-market')).toBe(true)
  })

  test(`an installed copy this session did not load (turned off) is not ready and offers no install (${surface})`, () => {
    // ADV-004: corp-beta is in the install file but turned off in settings.
    const view = nextStepsView(inputs({ marketplace: 'home-market', installed: new Set(['corp-beta', 'corp-gamma']), loaded: new Set(['corp-gamma']), copyPrefixes: ['corp-'], listed: undefined, prCheck: 'off' }))
    expect(rowNamed(view, 'Get a scored committee review')).toEqual({ label: 'Get a scored committee review', value: 'corp-beta is installed but turned off: turn it on in /plugin', status: 'info' })
    expect(rowsOf(view).some(r => (r.command ?? '').includes('beta'))).toBe(false)
    expect(rowNamed(view, 'Analyse the templates')?.command).toBe('/corp-gamma:analyse')
    // A loaded copy wins over one only installed.
    const both = nextStepsView(inputs({ marketplace: 'home-market', installed: new Set(['beta', 'corp-beta']), loaded: new Set(['corp-beta']), copyPrefixes: ['corp-'], listed: undefined, prCheck: 'off' }))
    expect(rowNamed(both, 'Get a scored committee review')?.command).toBe('/corp-beta:review')
  })

  test(`every step is drawn under its group, and the ready ones carry the ok mark so the person sees which they are (${surface})`, () => {
    const view = nextStepsView(inputs({ installed: new Set(['alpha']), listed: new Set(['gamma']) }))
    const core = view.sections.find(s => s.heading === 'Everyday tools')
    expect(core?.rows.map(r => [r.label, r.status])).toEqual([['Plan a piece of work', 'ok'], ['Test, review and open a pull request', 'ok'], ['Get a scored committee review', 'info']])
    expect(view.status?.text).toBe('2 of 5 steps ready; 1 not installed')
  })

  test(`while gh has not answered, the status line says it is checking (${surface})`, () => {
    expect(nextStepsView(inputs({ installed: ALL, prCheck: 'waiting' })).status?.text).toBe(`5 of 5 steps ready; checking open PRs in ${MARKET}`)
    expect(nextStepsView(inputs({ installed: ALL, prCheck: 'ok' })).status?.text).toBe('5 of 5 steps ready')
  })

  test(`a listed plugin not installed is one row with its install command, from the marketplace the steps came from, and the headline counts it (${surface})`, () => {
    const view = nextStepsView(inputs({ installed: new Set(['alpha']), listed: new Set(['gamma']) }))
    expect(checkView(view).ok).toBe(true)
    // The command is drawn once, in the step's own row (a title, the command and one Copy button): no per-step "not installed: copy ... below".
    expect(view.sections.find(s => s.heading === 'Discovery and PM')?.rows[0]).toEqual({ label: 'Analyse the templates', command: `/plugin install gamma@${MARKET}`, status: 'info' })
    expect(rowsOf(view).some(r => /not installed|below/.test(r.value ?? ''))).toBe(false)
    expect(view.status?.text).toBe('2 of 5 steps ready; 1 not installed')
    // That marketplace is added here, since its file was read from this machine: no "Add" command.
    expect(rowsOf(view).some(r => (r.command ?? '').startsWith('/plugin marketplace add'))).toBe(false)
  })

  test(`a step to open this Dashboard is never drawn or counted, since the panel is only seen inside the open Dashboard (${surface})`, () => {
    const steps = parseSteps(JSON.stringify({ version: 1, steps: [
      { id: 'open', title: 'Open the Dashboard beside the chat', skill: 'marketplace-dashboard:show-dashboard', plugin: 'marketplace-dashboard', group: 'core' },
      { id: 'plan-work', title: 'Plan a piece of work', skill: 'alpha:create', plugin: 'alpha', group: 'core' },
    ] }))
    const view = nextStepsView(inputs({ steps, installed: new Set(['marketplace-dashboard', 'alpha']) }))
    expect(rowsOf(view).map(r => r.label)).toEqual(['Plan a piece of work'])
    expect(view.status?.text).toBe('1 of 1 steps ready')
    // A file with nothing else in it draws the failure line, not an empty card.
    expect(nextStepsView(inputs({ steps: steps.slice(0, 1) })).status?.level).toBe('fail')
  })

  test(`a plugin a PR would add shows "Help approve", and the PR is listed once with its link (${surface})`, () => {
    const pending = new Map<string, Pr>([
      ['beta', { number: 5, url: `${PRS}5`, login: 'some-author' }],
      ['alpha', { number: 5, url: `${PRS}5`, login: 'some-author' }],
    ])
    const view = nextStepsView(inputs({ listed: new Set(['gamma']), pending }))
    expect(checkView(view).ok).toBe(true)
    expect(view.sections[0]?.rows[2]).toEqual({ label: 'Get a scored committee review', value: 'Help approve: PR #5 by @some-author (below)', status: 'warn' })
    expect(rowsOf(view).some(r => (r.command ?? '').includes('beta'))).toBe(false)
    const waiting = view.sections.find(s => s.heading === `Waiting on approval in ${MARKET}`)
    expect(waiting?.rows).toEqual([{ label: 'PR #5 by @some-author: adds alpha, beta', value: `${PRS}5`, status: 'warn' }])
    expect(view.status).toEqual({ level: 'warn', text: `0 of 5 steps ready; 1 not installed; 1 PR waiting on approval in ${MARKET}` })
  })

  test(`an update waiting on approval is information, not a warning, and the step stays ready (${surface})`, () => {
    const pending = new Map<string, Pr>([['gamma', { number: 10, url: `${PRS}10`, login: 'some-author' }]])
    const view = nextStepsView(inputs({ installed: ALL, listed: new Set(['gamma']), pending }))
    expect(rowNamed(view, 'Analyse the templates')?.command).toBe('/gamma:analyse')
    expect(view.sections.at(-1)).toEqual({ heading: `Waiting on approval in ${MARKET}`, rows: [{ label: 'PR #10 by @some-author: updates gamma', value: `${PRS}10`, status: 'info' }] })
    expect(view.status).toEqual({ level: 'ok', text: `5 of 5 steps ready; 1 PR waiting on approval in ${MARKET}` })
    // Not installed: the install still shows, and the PR is still information.
    const missing = nextStepsView(inputs({ listed: new Set(['gamma']), pending }))
    expect(rowNamed(missing, 'Analyse the templates')?.command).toBe(`/plugin install gamma@${MARKET}`)
    expect(missing.sections.at(-1)?.rows[0]?.status).toBe('info')
  })

  test(`an installed plugin a PR would add to the marketplace is ready, with the PR listed below (${surface})`, () => {
    const pending = new Map<string, Pr>([['alpha', { number: 5, url: `${PRS}5`, unverified: true }]])
    const view = nextStepsView(inputs({ installed: new Set(['alpha']), listed: new Set(), pending }))
    expect(view.sections[0]?.rows[0]).toEqual({ label: 'Plan a piece of work', command: '/alpha:create', status: 'ok' })
    expect(view.sections.at(-1)?.rows[0]).toEqual({ label: 'PR #5 by an unverified author: adds alpha', value: `${PRS}5`, status: 'info' })
  })

  test(`a plugin neither listed nor waiting says so, and says why PRs could not be checked (${surface})`, () => {
    const view = nextStepsView(inputs({ listed: new Set() }))
    expect(view.sections[2]?.rows[0]).toEqual({ label: 'Build or edit a skill', value: `Not in ${MARKET} yet`, status: 'info' })
    const failed = nextStepsView(inputs({ listed: new Set(), prCheck: 'failed', prReason: 'gh is not logged in to git.corp.example: run gh auth login --hostname git.corp.example' }))
    expect(failed.sections[2]?.rows[0]?.value).toBe(`Not in ${MARKET} yet (open PRs could not be checked)`)
    expect(failed.status).toEqual({ level: 'warn', text: '0 of 5 steps ready; open PRs could not be checked: gh is not logged in to git.corp.example: run gh auth login --hostname git.corp.example' })
    expect(nextStepsView(inputs({ listed: new Set(), prCheck: 'waiting' })).sections[2]?.rows[0]?.value).toBe(`Not in ${MARKET} yet (checking open PRs)`)
  })

  test(`a marketplace whose list could not be read offers the install but says once, in the headline, it could not check (${surface})`, () => {
    const hint = `(could not read ${MARKET}'s manifest)`
    for (const prCheck of ['failed', 'waiting', 'off'] as const) {
      const view = nextStepsView(inputs({ listed: undefined, prCheck }))
      // The hint is about the manifest on this machine, whatever gh is doing: it is not tied to the PR check.
      expect(view.sections[2]?.rows[0]).toEqual({ label: 'Build or edit a skill', command: `/plugin install delta@${MARKET}`, status: 'info' })
      expect(view.status?.text).toContain(`5 not installed ${hint}`)
    }
    // A manifest that was read adds nothing.
    expect(nextStepsView(inputs({ listed: new Set(['delta']), prCheck: 'waiting' })).status?.text).not.toContain('could not read')
  })

  test(`the test-only override is said in the status line (${surface})`, () => {
    const view = nextStepsView(inputs({ treatedMissing: ['beta'] }))
    expect(view.status?.level).toBe('warn')
    expect(view.status?.text).toContain('test: treating beta as not installed')
  })

  test(`every ready step keeps its row and command, however many there are, and the view stays within the contract (${surface})`, () => {
    const many = JSON.stringify({
      version: 1,
      steps: Array.from({ length: 14 }, (_, i) => ({ id: `s-${i}`, title: `Step ${i}`, skill: `p-${i}:go`, plugin: `p-${i}`, group: 'core' })),
    })
    const steps = parseSteps(many)
    const view = nextStepsView(inputs({ steps, installed: new Set(steps.map(s => s.plugin)) }))
    expect(checkView(view).ok).toBe(true)
    expect(view.commands).toBeUndefined()
    expect(view.sections.map(s => s.heading)).toEqual(['Everyday tools'])
    expect(rowsOf(view).map(r => r.command)).toEqual(steps.map((_, i) => `/p-${i}:go`))
  })

  test(`every install is one row with its own command: no Copy list past a cap, no "also ready" block (${surface})`, () => {
    const many = JSON.stringify({
      version: 1,
      steps: Array.from({ length: 12 }, (_, i) => ({ id: `s-${i}`, title: `Step ${i}`, skill: `p-${i}:go`, plugin: `p-${i}`, group: 'core' })),
    })
    const steps = parseSteps(many)
    const view = nextStepsView(inputs({ steps, listed: new Set(steps.map(s => s.plugin)) }))
    expect(view.commands).toBeUndefined()
    expect(rowsOf(view).map(r => r.command)).toEqual(steps.map((_, i) => `/plugin install p-${i}@${MARKET}`))
    expect(view.status?.text).toBe('0 of 12 steps ready; 12 not installed')
  })

  test(`a marketplace's open pull requests are checked only when its file asks for it: a public one never lists them (${surface})`, () => {
    expect(parseApprovalPrs(JSON.stringify({ version: 1, approvalPrs: true, steps: [] }))).toBe(true)
    for (const bad of [JSON.stringify({ version: 1, steps: [] }), JSON.stringify({ version: 1, approvalPrs: 'yes', steps: [] }), JSON.stringify({ version: 1, approvalPrs: false, steps: [] }), 'not json', '']) {
      expect(parseApprovalPrs(bad)).toBe(false)
    }
  })

  test(`with no pull request check, the panel draws no PR line and no gh warning, whatever the marketplace is named (${surface})`, () => {
    const view = nextStepsView(inputs({ marketplace: 'public-market', listed: new Set(['alpha', 'beta', 'gamma', 'delta']), prCheck: 'off' }))
    const text = JSON.stringify(view)
    expect(text).not.toMatch(/PR|gh |approval|turned off/)
    expect(rowsOf(view).every(r => (r.command ?? '').endsWith('@public-market'))).toBe(true)
  })

  test(`with no steps the panel says why instead of drawing an empty card (${surface})`, () => {
    const view = nextStepsView(inputs({ steps: [] }))
    expect(checkView(view).ok).toBe(true)
    // A failure to read is a fail state in fixed words (0.41.0), not a warning.
    expect(view.status?.level).toBe('fail')
    expect(view.sections).toEqual([])
  })
}

test('steps the file holds that could not be read are counted in the status line, and warn', () => {
  const some = nextStepsView(inputs({ installed: ALL, dropped: 2 }))
  expect(some.status).toEqual({ level: 'warn', text: '5 of 5 steps ready; 2 steps in the file could not be read' })
  expect(nextStepsView(inputs({ installed: ALL, dropped: 1 })).status?.text).toBe('5 of 5 steps ready; 1 step in the file could not be read')
  expect(nextStepsView(inputs({ installed: ALL })).status).toEqual({ level: 'ok', text: '5 of 5 steps ready' })
})

test('a marketplace with no next steps file, or none to read from, says so in fixed words and is not a failure', () => {
  const none = noStepsView('no-file', 'some-market')
  expect(checkView(none).ok).toBe(true)
  expect(none.status).toEqual({ level: 'info', text: 'some-market has no next steps: nothing to suggest from it' })
  expect(none.sections).toEqual([])
  const source = noStepsView('no-source')
  expect(checkView(source).ok).toBe(true)
  expect(source.status?.level).toBe('info')
  expect(source.status?.text).toBe('This Dashboard was not installed from a marketplace: tick one in the Config panel (Marketplaces to read and trust)')
  expect(source.title).toBe('Next steps')
})

test('an unticked marketplace is never read for Next steps, whether it is the install one, a ticked one or an old nextSteps name', () => {
  expect(withoutUnticked(['install-market', 'ticked-market', 'old-market'], ['install-market'])).toEqual(['ticked-market', 'old-market'])
  expect(withoutUnticked(['install-market', 'ticked-market', 'old-market'], ['old-market'])).toEqual(['install-market', 'ticked-market'])
  expect(withoutUnticked(['install-market'], ['install-market'])).toEqual([])
  expect(withoutUnticked(['install-market', 'ticked-market'], [])).toEqual(['install-market', 'ticked-market'])
})

test('every marketplace unticked is a plain state, and an unreadable settings file is a warning, both in fixed words', () => {
  const all = noStepsView('all-unticked')
  expect(checkView(all).ok).toBe(true)
  expect(all.status?.level).toBe('info')
  expect(all.status?.text).toBe('Every marketplace this Dashboard reads is unticked: tick one under Show panels from these marketplaces in the Config panel')
  const bad = noStepsView('unreadable')
  expect(checkView(bad).ok).toBe(true)
  expect(bad.status?.level).toBe('warn')
  expect(bad.status?.text).toBe("Next steps is held back: the Dashboard's settings file could not be read. Fix it and press Refresh")
  expect(bad.sections).toEqual([])
})

test('a gh failure is named in fixed words, never with gh output', () => {
  const host = 'git.corp.example'
  expect(ghProblem({ threw: 'spawn gh ENOENT' }, host)).toBe('gh is not installed')
  expect(ghProblem({ threw: 'process timed out after 20000ms' }, host)).toBe('gh timed out')
  expect(ghProblem({ exitCode: 4, stderr: 'To get started with GitHub CLI, please run:  gh auth login' }, host)).toBe(`gh is not logged in to ${host}: run gh auth login --hostname ${host}`)
  expect(ghProblem({ exitCode: 1, stderr: 'HTTP 404: Not Found' }, host)).toBe(`gh cannot see the repo on ${host}`)
  // Not logged in is told by gh's documented exit code 4, not by its wording (MOD-804): exit 4 with
  // any stderr, even none, and a stderr that only mentions auth under another exit code is not a login problem.
  const login = `gh is not logged in to ${host}: run gh auth login --hostname ${host}`
  expect(ghProblem({ exitCode: 4, stderr: '' }, host)).toBe(login)
  expect(ghProblem({ exitCode: 4, stderr: 'something new gh words differently' }, host)).toBe(login)
  expect(ghProblem({ exitCode: 1, stderr: 'authentication failed for the proxy' }, host)).toBe('gh exited 1')
  expect(ghProblem({ exitCode: 1, stderr: 'set the GH_TOKEN environment variable' }, host)).toBe(login)
  // A 401 over the API is exit 1 with the status in the text: still a login problem.
  expect(ghProblem({ exitCode: 1, stderr: 'gh: Bad credentials (HTTP 401)' }, host)).toBe(login)
  const odd = ghProblem({ exitCode: 1, stderr: '\u001b[31m<evil>‮' }, host)
  expect(odd).toBe('gh exited 1')
  expect(ghProblem(undefined, host)).toBe('gh did not run')
  // The engine's timeout is exit 1 with no output: told by the time taken.
  expect(ghProblem({ exitCode: 1, stderr: '', timedOut: true }, host)).toBe('gh timed out')
})

test('the step names are each plugin once, in step order', () => {
  expect(stepNames(STEPS)).toEqual(['alpha', 'beta', 'gamma', 'delta'])
})

test('gh is run with an argument list on the marketplace host, and PRs only to the default branch', () => {
  const a = ghArgv(REPO)
  expect(a?.repo).toEqual(['gh', 'api', '--hostname', 'git.corp.example', '--jq', '.default_branch', 'repos/corp/market'])
  expect(a?.prs('main')).toContain('--base=main')
  expect(a?.prs('main')).not.toContain('--base')
  expect(a?.prs('main')).toContain(REPO)
  expect(ghArgv('some/repo')?.repo).toContain('github.com')
  expect(ghArgv('-o/r')).toBe(undefined)
  // The manifest comes from the folder on this machine, never from gh.
  expect(a).not.toHaveProperty('manifest')
})

test('a fetch is due after 30 minutes, 2 after a failure, on a new marketplace, or when the clock stepped back', () => {
  expect(fetchDue(undefined, MARKET, 1000)).toBe(true)
  expect(fetchDue({ target: MARKET, at: 0, ok: true }, MARKET, PR_EVERY_MS - 1)).toBe(false)
  expect(fetchDue({ target: MARKET, at: 0, ok: true }, MARKET, PR_EVERY_MS)).toBe(true)
  expect(fetchDue({ target: MARKET, at: 0, ok: false }, MARKET, PR_RETRY_MS - 1)).toBe(false)
  expect(fetchDue({ target: MARKET, at: 0, ok: false }, MARKET, PR_RETRY_MS)).toBe(true)
  expect(fetchDue({ target: 'other-market', at: 0, ok: true }, MARKET, 1)).toBe(true)
  expect(fetchDue({ target: MARKET, at: 5000, ok: true }, MARKET, 1000)).toBe(true)
})

test('next-steps is a reserved key, so a guest of that name never takes the built-in slot', () => {
  expect(slotKey({ builtin: true, id: 'next-steps' })).toBe('next-steps')
  expect(slotKey({ id: 'x', plugin: 'next-steps' })).toBe('guest:next-steps')
})

test('the config folder is found from the install path, then the env, then home', () => {
  expect(configDirOf('/u/.claude/plugins/cache/some-market/some-plugin/0.6.0', '', '/u')).toBe('/u/.claude')
  expect(configDirOf('/repo/plugins/some-plugin', '/cfg', '/u')).toBe('/cfg')
  expect(configDirOf('/repo/plugins/some-plugin', '', '/u')).toBe('/u/.claude')
  expect(configDirOf('/repo/plugins/some-plugin', '', '')).toBe(undefined)
})

// Code review (Phase 8): the plan tree has no host for a branch lookup, and the message must still read.
test('a gh failure with no known host reads without a dangling "on"', () => {
  expect(ghProblem({ exitCode: 1, stderr: 'HTTP 404: Not Found' }, '')).toBe('gh cannot see the repo')
  expect(ghProblem({ exitCode: 4, stderr: 'gh auth login' }, '')).toBe('gh is not logged in: run gh auth login')
})

// KTLO B-155 (T-B155-03, TECH-008). A Next steps view that warns (gh failed, Help approve)
// still draws and is not a problem: it is advice or a degraded check, and the view says
// why. A Next steps panel that could not be built at all is a problem the pane counts and
// lists under Not shown, so it is `fail`, not a `pass` with a warning inside.
test('a Next steps panel that could not be built is a failed row that says why, and counts as a problem', () => {
  const row = nextStepsBroken('boom')
  expect([row.builtin, row.id, row.title, row.state, row.reason]).toEqual([true, 'next-steps', 'Next steps', 'fail', 'could not be drawn: boom'])
  expect(row.plugin).toBeUndefined()
})

test('the failed row keeps control text and long messages out of the pane', () => {
  const row = nextStepsBroken(`bad\u001b[31m\ntext${'x'.repeat(400)}`)
  expect(row.reason).not.toMatch(/[\u0000-\u001f\u007f]/)
  expect((row.reason ?? '').length).toBeLessThanOrEqual(200)
  expect(nextStepsBroken('').reason).toBe('could not be drawn: unknown error')
})

// TECH-707 (T-12-26f): where a marketplace was added from is read from known_marketplaces.json, a github repo
// or a git url. That is the repo gh asks about and the host a plan's PR link may name: never a name or a host
// the marketplace's own file gives, so a file in a marketplace can send nothing anywhere.
test('a marketplace source names a repo gh may ask about: github.com as owner/name, any other host with its host', () => {
  expect(sourceRepo({ source: 'github', repo: 'o/r' })).toBe('o/r')
  expect(sourceRepo({ source: 'git', url: 'git@github.com:o/r.git' })).toBe('o/r')
  expect(sourceRepo({ source: 'git', url: 'https://git.corp.example/corp/market.git' })).toBe(REPO)
  expect(sourceRepo({ source: 'git', url: 'git@git.corp.example:corp/market' })).toBe(REPO)
  // An ssh url with a port is still the same repo.
  expect(sourceRepo({ source: 'git', url: 'ssh://git@git.corp.example:22/corp/market.git' })).toBe(REPO)
  // Case is kept as written.
  expect(sourceRepo({ source: 'github', repo: 'Some-Owner/Some-Repo' })).toBe('Some-Owner/Some-Repo')
  // A source we cannot read as one repo says nothing.
  expect(sourceRepo(undefined)).toBe(undefined)
  expect(sourceRepo({ source: 'directory', path: '/x' })).toBe(undefined)
  expect(sourceRepo('github:x/y')).toBe(undefined)
  expect(sourceRepo({ source: 'git', url: 'git@git.corp.example:a/b/c.git' })).toBe(undefined)
  expect(sourceRepo({ source: 'github', repo: '-x/y' })).toBe(undefined)
  expect(sourceRepo({ source: 'git', url: 'https://evil host/o/r' })).toBe(undefined)
})

test('the repo gh asks about is the one the named marketplace was recorded as added from', () => {
  const known = {
    here: { source: { source: 'git', url: 'git@git.corp.example:corp/market.git' } },
    local: { source: { source: 'directory', path: '/work/market' } },
  }
  expect(recordedRepo(known, 'here')).toBe(REPO)
  expect(recordedRepo(known, 'local')).toBe(undefined)
  expect(recordedRepo(known, 'unlisted')).toBe(undefined)
  expect(recordedRepo(known, 'constructor')).toBe(undefined)
  expect(recordedRepo(undefined, 'here')).toBe(undefined)
})

test('the hosts a plan PR link may name are the hosts the person added marketplaces from, once each', () => {
  const known = {
    a: { source: { source: 'github', repo: 'o/r' } },
    b: { source: { source: 'git', url: 'git@git.corp.example:corp/market.git' } },
    c: { source: { source: 'git', url: 'https://git.corp.example/corp/other.git' } },
    d: { source: { source: 'directory', path: '/x' } },
    e: 'not an entry',
  }
  expect(marketplaceHosts(known)).toEqual(['github.com', 'git.corp.example'])
  expect(marketplaceHosts(undefined)).toEqual([])
  expect(marketplaceHosts([])).toEqual([])
})

// MOD-803: the environment is readable only inside a hook. A draw that a gh run starts after the hook
// returned reads nothing, which would make the folder flip between draws.
test('an environment read that comes back empty keeps the last one that did not', () => {
  const read = { configDir: '/c', home: '/h' }
  const none = { configDir: '', home: '' }
  expect(keepEnv(undefined, read)).toEqual(read)
  expect(keepEnv(read, none)).toEqual(read)
  expect(keepEnv(undefined, none)).toEqual(none)
  // A real change is taken.
  expect(keepEnv(read, { configDir: '/d', home: '/h' })).toEqual({ configDir: '/d', home: '/h' })
  // Half a read is still a read: the missing half is what the person has set to empty.
  expect(keepEnv(read, { configDir: '', home: '/h' })).toEqual({ configDir: '', home: '/h' })
})

// 0.41.0: a next steps file that cannot be read is a fail state in fixed words, like the plan failures, not a lower-case warning that names a file.
test('no readable steps is a fail status in fixed words', () => {
  const view = nextStepsView(inputs({ steps: [] }))
  expect(view.status).toEqual({ level: 'fail', text: NEXT_STEPS_FAILED })
  expect(NEXT_STEPS_FAILED).toBe('The next steps could not be read: update the marketplace, then press Refresh')
  expect(view.sections).toEqual([])
})
