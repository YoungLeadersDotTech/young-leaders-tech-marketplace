import { expect, test } from 'claude-code/testing'

import { DEFAULT_STICKY, STRAY_PANEL_REASON, rowHang, checkPanelJson, checkView, copiesNote, isBlankLine, isIdleRow, isIdleText, orderPanels, panelHeading, panelRows, plainNote, rowLines, safeText, slotKey, oneCopyEach, swapRow, verifyGuests, viewUnchanged, withoutHostPanels } from '../hooks/host-logic'
import { cellWidth } from '../hooks/layout'

// Readability (user feedback 2026-11-12): a row whose long value (a PR link) does
// not fit beside its label put the link on a line of its own at column 0, apart
// from its label. It now goes under the label, indented.
test('a row that fits stays on one line', () => {
  expect(rowLines('', 'Plan', 'short', 60)).toEqual(['  Plan  short'])
  expect(rowLines('✓ ', 'Done', undefined, 60)).toEqual(['  ✓ Done'])
})

test('a long link goes under its label, indented only as far as it fits, and is never cut', () => {
  const url = 'https://github.com/YoungLeadersDotTech/homemarket/pull/74' // 57 columns
  // The indent is pulled back so the link ends inside the pane: a link that ends
  // past the edge is hard-wrapped, and its last characters (the PR number) land at column 0.
  expect(rowLines('', 'Phase 6', url, 60)).toEqual(['  Phase 6', `   ${url}`])
  expect(rowLines('✓ ', 'Phase 6', url, 60)).toEqual(['  ✓ Phase 6', `   ${url}`])
  // A pane with a little more room keeps the indent that lines up under the label.
  expect(rowLines('', 'Phase 6', url, 64)).toEqual(['  Phase 6', `      ${url}`])
  // With room for the label and the link on one line, they stay on one.
  expect(rowLines('', 'Phase 6', url, 100)).toEqual([`  Phase 6  ${url}`])
})

test('as the pane calls it (a two-space mark, 62 columns) every line fits', () => {
  const url = 'https://github.com/YoungLeadersDotTech/homemarket/pull/74'
  // 59 is the narrowest a 57 column link can sit in with its 2 column margin; every
  // width here is too narrow for label and link together, so the link is split off.
  for (const width of [59, 60, 62, 64]) {
    const lines = rowLines('  ', 'Phase 6', url, width)
    expect(lines).toHaveLength(2)
    expect(lines.every(l => l.length <= width)).toBe(true)
    expect(lines[1]?.trim()).toBe(url)
  }
})

test('a link longer than the pane keeps a two column indent and is still whole', () => {
  const url = `https://github.example.com/org/marketplace/pull/${'1'.repeat(20)}`
  expect(rowLines('  ', 'PR', url, 40)).toEqual(['    PR', `  ${url}`])
})

test('a long value with spaces stays on the label line, for the terminal to wrap at words', () => {
  const text = 'a value with several words that goes well past the width of this narrow pane'
  expect(rowLines('', 'Note', text, 40)).toEqual([`  Note  ${text}`])
})

test('a missing or odd width never splits a row that was fine', () => {
  expect(rowLines('', 'Plan', 'short', Number.NaN)).toEqual(['  Plan  short'])
})

// T-03-03a: the host's checks, as plain logic. claude plugin test cannot reach
// a plugin noun (D-06 finding 8), so what the host decides is tested here and
// the live $.modKit path is checked in a tmux-driven session (T-03-SEE).

const PANEL = {
  id: 'plan',
  title: 'Plan',
  contractVersion: 1,
  requiredState: ['helper-plugin.activePlan'],
  sourceMarketplace: 'home-market',
}
const VIEW = { title: 'Plan', sections: [{ rows: [{ label: 'T-03-03a', value: 'red tests', status: 'ok' }] }] }

test('a valid panel.json passes the shape check', () => {
  expect(checkPanelJson(PANEL)).toEqual({ ok: true, panel: PANEL })
})

test('a panel.json missing a key fails with the key named', () => {
  const { requiredState: _gone, ...rest } = PANEL
  expect(checkPanelJson(rest)).toEqual({ ok: false, reason: 'panel.json is missing requiredState' })
})

test('a bad id, a non-integer contract version and an unknown key each fail with a reason', () => {
  expect(checkPanelJson({ ...PANEL, id: 'Has Spaces' })).toEqual({ ok: false, reason: 'panel.json id must be lowercase letters, digits and hyphens' })
  expect(checkPanelJson({ ...PANEL, contractVersion: '1' })).toEqual({ ok: false, reason: 'panel.json contractVersion must be a whole number of 1 or more' })
  expect(checkPanelJson({ ...PANEL, render: 'x' })).toEqual({ ok: false, reason: 'panel.json has an unknown key: render' })
})

test('panel.json that is not an object fails', () => {
  expect(checkPanelJson('nope')).toEqual({ ok: false, reason: 'panel.json is not a JSON object' })
})

test('a valid view passes, a bad one fails with a reason', () => {
  expect(checkView(VIEW)).toEqual({ ok: true })
  expect(checkView({ sections: [] })).toEqual({ ok: false, reason: 'view is missing title' })
  expect(checkView({ ...VIEW, sections: [{ rows: [{ value: 'no label' }] }] })).toEqual({ ok: false, reason: 'view row 1 in section 1 has no label' })
  expect(checkView({ ...VIEW, status: { level: 'purple', text: 'x' } })).toEqual({ ok: false, reason: 'view status level must be ok, warn, fail or info' })
})

const DECLARED = [{ plugin: 'sample-panel', result: checkPanelJson(PANEL) }]

test('declared and registered with a valid view: pass, carrying the view', () => {
  const rows = panelRows(DECLARED, [{ id: 'plan', plugin: 'sample-panel', view: VIEW }], 1)
  expect(rows).toEqual([{ id: 'plan', title: 'Plan', plugin: 'sample-panel', state: 'pass', view: VIEW }])
})

test('declared but never registered: "declared, not registered"', () => {
  const rows = panelRows(DECLARED, [], 1)
  expect(rows).toEqual([{ id: 'plan', title: 'Plan', plugin: 'sample-panel', state: 'declared-not-registered', reason: 'its panel did not load: reload plugins, or turn mods on' }])
})

test('registered with a bad view: greyed out with the reason', () => {
  const rows = panelRows(DECLARED, [{ id: 'plan', plugin: 'sample-panel', view: { sections: [] } }], 1)
  expect(rows[0]).toMatchObject({ id: 'plan', state: 'fail', reason: 'view is missing title' })
})

test('a broken panel.json shows greyed out under its plugin name', () => {
  const rows = panelRows([{ plugin: 'broken-guest', result: checkPanelJson({ id: 'broken' }) }], [], 1)
  expect(rows).toEqual([{ id: 'broken-guest', title: 'broken-guest', plugin: 'broken-guest', state: 'fail', reason: 'panel.json is missing title' }])
})

test('registered with no panel.json: fail, in plain words, since panel.json is the only source of an id', () => {
  const rows = panelRows([], [{ id: 'stray', view: VIEW }], 1)
  expect(rows).toEqual([{ id: 'stray', title: 'stray', plugin: undefined, state: 'fail', reason: STRAY_PANEL_REASON }])
  expect(STRAY_PANEL_REASON).toBe('a plugin registered this panel, but no installed plugin lists it, so it is not shown')
})

// S1 (2026-12-10): sample-plugin renamed its panel "old-plan" to "plan" in 2.31.0. An older copy of the plugin still in the plugin
// cache registered the old name earlier in the same session, and a reload does not clear that: the Dashboard drew a red row for it.
test('a registration under an id its plugin no longer declares is a leftover of an older copy, and draws no row', () => {
  const declared = [{ plugin: 'sample-plugin', result: checkPanelJson({ ...PANEL, id: 'plan', title: 'Plan' }) }]
  const rows = panelRows(declared, [{ id: 'old-plan', plugin: 'sample-plugin', view: VIEW }, { id: 'plan', plugin: 'sample-plugin', view: VIEW }], 1)
  expect(rows.map(r => [r.id, r.state])).toEqual([['plan', 'pass']])
})

test('two leftovers of renamed panels still draw nothing, and the current panel is judged on its own', () => {
  const declared = [{ plugin: 'sample-plugin', result: checkPanelJson({ ...PANEL, id: 'plan', title: 'Plan' }) }]
  const rows = panelRows(declared, [{ id: 'old-a', plugin: 'sample-plugin', view: VIEW }, { id: 'old-b', plugin: 'sample-plugin', view: VIEW }], 1)
  expect(rows.map(r => [r.id, r.state])).toEqual([['plan', 'declared-not-registered']])
})

test('a registration from a plugin that declares nothing, or from no plugin, is still said plainly', () => {
  const declared = [{ plugin: 'sample-plugin', result: checkPanelJson({ ...PANEL, id: 'plan', title: 'Plan' }) }]
  const rows = panelRows(declared, [{ id: 'other', plugin: 'someone-else', view: VIEW }, { id: 'nobody', view: VIEW }], 1)
  expect(rows.filter(r => r.state === 'fail').map(r => [r.id, r.reason])).toEqual([['nobody', STRAY_PANEL_REASON], ['other', STRAY_PANEL_REASON]])
})

test('a plugin whose panel.json is broken keeps explaining its own registrations, not the stray words', () => {
  const rows = panelRows([{ plugin: 'broken-guest', result: checkPanelJson({ id: 'broken' }) }], [{ id: 'old', plugin: 'broken-guest', view: VIEW }], 1)
  expect(rows.map(r => r.reason)).toEqual(['panel.json is missing title'])
})

test('a panel written for a newer contract than the kit: fail with both versions', () => {
  const rows = panelRows([{ plugin: 'sample-panel', result: checkPanelJson({ ...PANEL, contractVersion: 2 }) }], [{ id: 'plan', view: VIEW }], 1)
  expect(rows[0]).toMatchObject({ state: 'fail', reason: 'needs panel contract 2, mod-kit has 1' })
})

test('an own-pane guest passes on its directory entry alone', () => {
  const declared = [{ plugin: 'tree', result: checkPanelJson({ ...PANEL, id: 'tree', title: 'Tree', paneId: 'sample-tree' }) }]
  const rows = panelRows(declared, [{ id: 'tree', plugin: 'tree', paneId: 'sample-tree' }], 1)
  expect(rows).toEqual([{ id: 'tree', title: 'Tree', plugin: 'tree', state: 'pass', paneId: 'sample-tree' }])
})

test('rows come back in a stable order: passing first, then by title', () => {
  const declared = [
    { plugin: 'b', result: checkPanelJson({ ...PANEL, id: 'b', title: 'Bravo' }) },
    { plugin: 'a', result: checkPanelJson({ ...PANEL, id: 'a', title: 'Alpha' }) },
    { plugin: 'c', result: checkPanelJson({ ...PANEL, id: 'c', title: 'Charlie' }) },
  ]
  const rows = panelRows(declared, [{ id: 'c', plugin: 'c', view: VIEW }], 1)
  expect(rows.map(r => r.id)).toEqual(['c', 'a', 'b'])
})

test('a guest whose own panel.json is broken shows once, under its plugin name', () => {
  const declared = [{ plugin: 'broken-guest', result: checkPanelJson({ id: 'broken' }) }]
  const rows = panelRows(declared, [{ id: 'broken', plugin: 'broken-guest', view: VIEW }], 1)
  expect(rows).toEqual([{ id: 'broken-guest', title: 'broken-guest', plugin: 'broken-guest', state: 'fail', reason: 'panel.json is missing title' }])
})

test('a panel is only matched by the plugin that declared it (review finding 1)', () => {
  const rows = panelRows(DECLARED, [{ id: 'plan', plugin: 'intruder', view: VIEW }], 1)
  expect(rows[0]).toMatchObject({ id: 'plan', state: 'fail', reason: 'registered by another plugin (intruder)' })
})

test('the declaring plugin\'s own registration still passes when another plugin reuses the id', () => {
  const rows = panelRows(DECLARED, [{ id: 'plan', plugin: 'intruder', view: { title: 'Fake', sections: [] } }, { id: 'plan', plugin: 'sample-panel', view: VIEW }], 1)
  expect(rows.find(r => r.plugin === 'sample-panel')).toMatchObject({ state: 'pass', view: VIEW })
})

test('a guest claiming an installed plugin\'s name from another folder is marked unverified', () => {
  const installed = [{ name: 'sample-panel', root: '/real/sample-panel' }]
  expect(verifyGuests([{ id: 'plan', plugin: 'sample-panel', root: '/tmp/fake' }], installed)).toEqual([
    { id: 'plan', plugin: 'sample-panel (unverified: /tmp/fake)', root: '/tmp/fake' },
  ])
  expect(verifyGuests([{ id: 'plan', plugin: 'sample-panel', root: '/real/sample-panel' }], installed)).toEqual([
    { id: 'plan', plugin: 'sample-panel', root: '/real/sample-panel' },
  ])
  expect(verifyGuests([{ id: 'x', plugin: 'local-guest', root: '/dev/local-guest' }], installed)[0]?.plugin).toBe('local-guest')
})

test('an older version folder of the same installed plugin is a version gap, not an impostor', () => {
  const cache = '/Users/u/.claude/plugins/cache/home-market/search'
  const installed = [{ name: 'search', root: `${cache}/0.11.1` }]
  // Read as the installed copy, so the refresh declares it once, from the installed folder.
  expect(verifyGuests([{ id: 'search', plugin: 'search', root: `${cache}/0.11.0` }], installed)[0]).toEqual({ id: 'search', plugin: 'search', root: `${cache}/0.11.1` })
  expect(verifyGuests([{ id: 'search', plugin: 'search', root: `${cache}/0.11.0/` }], installed)[0]?.root).toBe(`${cache}/0.11.1`)
  // Another marketplace's cache, another plugin's folder, a dev folder, the plugin folder itself, `.` and `..` are still relabelled.
  for (const root of ['/Users/u/.claude/plugins/cache/other/search/0.11.0', `/Users/u/.claude/plugins/cache/home-market/evil/0.1.0`, '/dev/search', `${cache}/../evil`, `${cache}/..`, `${cache}/.`, cache]) {
    expect(verifyGuests([{ id: 'search', plugin: 'search', root }], installed)[0]?.plugin).toBe(`search (unverified: ${root})`)
  }
})

test('a view\'s status text, row values and headings are checked (review finding 4)', () => {
  expect(checkView({ ...VIEW, status: { level: 'ok' } })).toEqual({ ok: false, reason: 'view status needs text' })
  expect(checkView({ title: 'T', sections: [{ rows: [{ label: 'a', value: { x: 1 } }] }] })).toEqual({ ok: false, reason: 'view row 1 in section 1 has a value that is not text' })
  expect(checkView({ title: 'T', sections: [{ heading: 3, rows: [] }] })).toEqual({ ok: false, reason: 'view section 1 has a heading that is not text' })
})

test('an entry with no id next to a failing row never throws (eval ADV-001)', () => {
  const rows = panelRows([{ plugin: 'broken-guest', result: checkPanelJson({ id: 'broken' }) }], [{ id: undefined as unknown as string, plugin: 'x' }], 1)
  expect(rows.map(r => r.state)).toEqual(['fail', 'fail'])
})

test('guest text is cleaned of control characters and bidi overrides before drawing (eval SEC-004)', () => {
  expect(safeText('ok\u001b[31m red‮\u0007 done')).toBe('ok[31m red done')
  expect(safeText('a\nb')).toBe('a b')
})

test('when two entries claim the same plugin and id, the one from the declaring folder wins, whatever the order', () => {
  const declared = [{ plugin: 'sample-panel', root: '/real', result: checkPanelJson(PANEL) }]
  const spoof = { id: 'plan', plugin: 'sample-panel', root: '/fake', view: { title: 'FAKE', sections: [] } }
  const real = { id: 'plan', plugin: 'sample-panel', root: '/real', view: VIEW }
  expect(panelRows(declared, [spoof, real], 1)[0]).toMatchObject({ state: 'pass', view: VIEW })
  expect(panelRows(declared, [spoof], 1)[0]).toMatchObject({ state: 'fail', reason: 'registered by another plugin (sample-panel from /fake)' })
})

// T-05b-03a (decision D-13): panel order. Pinned (sticky) panels first, in the
// order pinned; Session control starts pinned and can be unpinned. Then moving
// panels, most recently used first, so a newly used plugin pushes the one before
// it down one place. Panels never used sit last, working before the rest,
// alphabetically, as today. Panels that fail their checks stay below.
const slot = (key: string, title: string, plugins: string[], state: 'pass' | 'fail' | 'declared-not-registered' = 'pass') => ({ key, title, plugins, state })
const SESS = slot('sessions', 'Session control', [])
const MOD = slot('zz-extra', 'Zz extra', ['zz-extra'])
const SEARCH = slot('search', 'Search', ['search'])
const GUEST = slot('guest-one', 'Guest one', ['guest-one'])
const BROKEN = slot('broken', 'Broken', ['broken'], 'fail')
const LATE = slot('late', 'Late', ['late'], 'declared-not-registered')
const ALL = [SEARCH, BROKEN, GUEST, LATE, MOD, SESS]

test('with nothing used, Session control is pinned first and the rest are alphabetical, failing last', () => {
  expect(DEFAULT_STICKY).toEqual(['sessions'])
  expect(orderPanels(ALL, DEFAULT_STICKY, [])).toEqual(['sessions', 'guest-one', 'search', 'zz-extra', 'late', 'broken'])
})

test('the most recently used plugin comes first and pushes the one before it down one place', () => {
  expect(orderPanels(ALL, DEFAULT_STICKY, ['search'])).toEqual(['sessions', 'search', 'guest-one', 'zz-extra', 'late', 'broken'])
  expect(orderPanels(ALL, DEFAULT_STICKY, ['guest-one', 'search'])).toEqual(['sessions', 'guest-one', 'search', 'zz-extra', 'late', 'broken'])
})

test('pinned panels stay at the top in the order pinned, and use never moves them', () => {
  expect(orderPanels(ALL, ['search', 'sessions'], ['guest-one', 'search'])).toEqual(['search', 'sessions', 'guest-one', 'zz-extra', 'late', 'broken'])
})

test('an unpinned Session control sits among the panels never used, and use of a plugin moves its panel above it', () => {
  expect(orderPanels(ALL, [], ['search'])).toEqual(['search', 'guest-one', 'sessions', 'zz-extra', 'late', 'broken'])
})

test('a failing or not-registered panel stays below the working ones even when pinned or used', () => {
  expect(orderPanels(ALL, ['broken', 'sessions'], ['late', 'broken'])).toEqual(['sessions', 'guest-one', 'search', 'zz-extra', 'late', 'broken'])
})

test('a pin naming no panel is skipped', () => {
  expect(orderPanels([SEARCH, MOD], ['ghost', 'search'], [])).toEqual(['search', 'zz-extra'])
})

// Eval review of T-05b-03/04: the built-in keys are reserved, and a key is drawn once.
test('a guest plugin named sessions or next-steps gets its own key, never a built-in one', () => {
  expect(slotKey({ builtin: true, id: 'next-steps', plugin: undefined })).toBe('next-steps')
  expect(slotKey({ id: 'x', plugin: 'search' })).toBe('search')
  expect(slotKey({ id: 'x', plugin: 'sessions' })).toBe('guest:sessions')
  expect(slotKey({ id: 'x', plugin: 'next-steps' })).toBe('guest:next-steps')
  expect(slotKey({ id: 'loose' })).toBe('loose')
})

test('a key given twice is ordered once', () => {
  const twice = [slot('a', 'A', ['a']), slot('a', 'A again', ['a'])]
  expect(orderPanels(twice, [], [])).toEqual(['a'])
})

// Final polish D4: a pinned heading that already has a count carries one bracketed note, not two.
test('a pinned heading with a count says it once: (3, pinned), not (3) (pinned)', () => {
  expect(panelHeading('Session control (3)', true, 60, 10)).toMatch(/^── Session control \(3, pinned\) ─+$/)
  expect(panelHeading('Session control (3): 1 waiting on you, 1 busy', true, 80, 10)).toMatch(/^── Session control \(3, pinned\): 1 waiting on you, 1 busy ─+$/)
  expect(panelHeading('Next steps', true, 40, 10)).toMatch(/^── Next steps \(pinned\) ─+$/)
  expect(panelHeading('Session control (3)', false, 60, 10)).toMatch(/^── Session control \(3\) ─+$/)
})

// D-14 polish: a panel heading is a rule filled to the pane width, leaving room
// for its one toggle button.
test('a panel heading is a ruled line that fits beside its button', () => {
  expect(panelHeading('Plan', true, 40, 10)).toBe('── Plan (pinned) ' + '─'.repeat(12))
  expect(panelHeading('Mod check', false, 40, 8)).toBe('── Mod check ' + '─'.repeat(18))
  // Review 2026-12-07: a title too long for the pane used to keep a 2-column rule anyway, so the heading and its
  // [ Unpin ] wrapped onto two more lines at 120 columns. Now the title gives way: (pinned) first, then a shorter
  // title, then a cut, so the title, a rule of at least 2 and the button always fit on one line.
  expect(panelHeading('A very long panel title that will not fit', false, 30, 8)).toBe('── A very long pa… ──')
  const long = 'Session control (17): 1 waiting on you, 1 busy'
  const short = 'Session control (17): 1 waiting, 1 busy'
  for (const width of [40, 62, 100, 120, 150]) {
    for (const pinned of [true, false]) {
      const h = panelHeading(long, pinned, width, 9, [short])
      expect(cellWidth(h) + 1 + 9).toBeLessThanOrEqual(width)
      expect(h.endsWith('──')).toBe(true)
    }
  }
  // Room enough: the full title and (pinned). Less room: (pinned) goes first, then the short title.
  expect(panelHeading(long, true, 80, 9, [short])).toMatch(/^── Session control \(17, pinned\): 1 waiting on you, 1 busy ─+$/)
  expect(panelHeading(long, true, 62, 9, [short])).toBe(`── ${long} ──`)
  expect(panelHeading(long, true, 56, 9, [short])).toBe(`── ${short} ${'─'.repeat(56 - 10 - (short.length + 4))}`)
})

// Code review (PR 704): under 7 columns of room the shortest heading ('── … ──') still overflowed and wrapped. There
// the title is dropped and the heading is a rule of exactly the room it has.
test('a heading with less than 7 columns of room is a rule of that room, so it never wraps', () => {
  const unpin = '[ Unpin ]'.length
  const h = panelHeading('Session control (17): 1 waiting', true, 14, unpin)
  expect(h).toBe('─'.repeat(14 - unpin - 1))
  expect(cellWidth(h) + 1 + unpin).toBeLessThanOrEqual(14)
  for (const width of [10, 11, 12, 13, 14, 16, 17]) {
    expect(cellWidth(panelHeading('Plan', false, width, unpin)) + 1 + unpin).toBeLessThanOrEqual(width)
  }
  expect(panelHeading('Plan', false, 9, unpin)).toBe('')
  // At 7 columns of room the cut title still fits.
  expect(panelHeading('Session control', false, 17, unpin)).toBe('── … ──')
})

// User report 2026-11-17: the footer said "(marketplace-dashboard): declared, not registered". The Dashboard draws its own panels
// and never registers one through the kit, so it must never be read as a guest, whatever folder it runs from.
test('the Dashboard is never a guest, by name or from its own folder', () => {
  const ok = { ok: true as const, panel: { id: 'first', title: 'First', contractVersion: 1, requiredState: ['marketplace-dashboard.pane'], sourceMarketplace: 'shop' } }
  const declared = [
    { plugin: 'marketplace-dashboard', root: '/c/shop/marketplace-dashboard/0.13.1', result: ok },
    { plugin: 'renamed-copy', root: '/c/self', result: ok },
    { plugin: 'search', root: '/c/search', result: { ...ok, panel: { ...ok.panel, id: 'search-panel' } } },
    { plugin: 'marketplace-dashboard-extras', root: '/c/x', result: { ...ok, panel: { ...ok.panel, id: 'extras' } } },
  ]
  const guests = withoutHostPanels(declared, '/c/self')
  expect(guests.map(d => d.plugin)).toEqual(['search', 'marketplace-dashboard-extras'])
  const rows = panelRows(guests, [], 1)
  expect(rows.map(r => `${r.plugin}: ${r.reason}`)).not.toContain('marketplace-dashboard: its panel did not load: reload plugins, or turn mods on')
})

// KTLO B-154 (T-B154-01, MOD-202): a guest's setPanel with a view the registry already
// holds must not make the host do a full refresh. The registry, not a guest-side cache,
// is the source of truth: a reloaded host reads the registry on its own session start.
test('a view the registry already holds for that guest is unchanged', () => {
  const held = [{ id: 'search', plugin: 'search', root: '/r/search', view: { title: 'Search', sections: [] } }]
  expect(viewUnchanged(held, { id: 'search', plugin: 'search', root: '/r/search', view: { title: 'Search', sections: [] } })).toBe(true)
})

test('a different view, another guest, another folder, or nothing held is a change', () => {
  const held = [{ id: 'search', plugin: 'search', root: '/r/search', view: { title: 'Search', sections: [] } }]
  expect(viewUnchanged(held, { id: 'search', plugin: 'search', root: '/r/search', view: { title: 'Search', sections: [{ rows: [] }] } })).toBe(false)
  expect(viewUnchanged(held, { id: 'git', plugin: 'search', root: '/r/search', view: { title: 'Search', sections: [] } })).toBe(false)
  expect(viewUnchanged(held, { id: 'search', plugin: 'other', root: '/r/search', view: { title: 'Search', sections: [] } })).toBe(false)
  expect(viewUnchanged(held, { id: 'search', plugin: 'search', root: '/elsewhere', view: { title: 'Search', sections: [] } })).toBe(false)
  expect(viewUnchanged([], { id: 'search', plugin: 'search', root: '/r/search', view: {} })).toBe(false)
})

test('a registered pane, or a call with no view, is never unchanged', () => {
  const pane = [{ id: 'search', plugin: 'search', root: '/r/search', paneId: 'p' }]
  expect(viewUnchanged(pane, { id: 'search', plugin: 'search', root: '/r/search', view: {} })).toBe(false)
  const held = [{ id: 'search', plugin: 'search', root: '/r/search', view: {} }]
  expect(viewUnchanged(held, { id: 'search', plugin: 'search', root: '/r/search' })).toBe(false)
})

test('a view that cannot be compared counts as changed, never as a throw', () => {
  const loop: Record<string, unknown> = {}
  loop.self = loop
  expect(viewUnchanged([{ id: 'a', plugin: 'a', view: loop }], { id: 'a', plugin: 'a', view: loop })).toBe(false)
  expect(viewUnchanged('nope' as never, { id: 'a', plugin: 'a', view: {} })).toBe(false)
})

// T-12-14, T-12-16 (a): one panel per plugin, however many copies of it are installed.
test('a plugin installed once is untouched, and a copy under another name is another plugin', () => {
  expect(oneCopyEach([{ plugin: 'search' }]).dropped).toEqual([])
  expect(oneCopyEach([{ plugin: 'search' }, { plugin: 'other-search' }]).kept.length).toBe(2)
})

test('several identical copies of one plugin fold into one, and the heading can say how many', () => {
  const r = oneCopyEach([{ plugin: 'search' }, { plugin: 'search' }, { plugin: 'search' }, { plugin: 'lint' }])
  expect(r.kept.map(d => d.plugin)).toEqual(['search', 'lint'])
  expect(r.copies).toEqual({ search: 3 })
  expect(oneCopyEach([{ plugin: 'search' }]).copies).toEqual({})
})

test('a plugin\'s second panel folds apart from its first: the fold is per plugin name and panel id', () => {
  const r = oneCopyEach([{ plugin: 'a' }, { plugin: 'a', panel: 'second' }, { plugin: 'a', panel: 'second' }])
  expect(r.kept.length).toBe(2)
  expect(r.copies).toEqual({ 'a/second': 2 })
})

test('identical copies keep the one that registered from its own folder', () => {
  const copy = (plugin: string, root: string) => ({ plugin, root })
  const list = [copy('x', '/a'), copy('x', '/b'), copy('x', '/c')]
  const r = oneCopyEach(list, new Set(['x\n/b']))
  expect(r.kept).toEqual([copy('x', '/b')])
  expect(r.copies).toEqual({ x: 3 })
  // With nothing registered from a folder, the first copy stays.
  expect(oneCopyEach([copy('x', '/1'), copy('x', '/2')]).kept).toEqual([copy('x', '/1')])
})

test('only the copy that registered is left to be matched, so the panel is drawn once', () => {
  const decl = (plugin: string, root: string) => ({ plugin, root, result: { ok: true as const, panel: { id: 'le', title: 'Last eval', contractVersion: 1, requiredState: [], sourceMarketplace: 'shop' } } })
  const reg = [{ id: 'le', plugin: 'eval', root: '/b', view: { title: 'Last eval', sections: [] } }]
  const kept = oneCopyEach([decl('eval', '/a'), decl('eval', '/b')], new Set(['eval\n/b'])).kept
  expect(panelRows(kept, reg as never, 1).map(r => r.state)).toEqual(['pass'])
})

test('a panel heading says how many copies were folded into it', () => {
  expect(copiesNote('Last eval', 3)).toBe('Last eval (3 copies)')
  expect(copiesNote('Last eval', 1)).toBe('Last eval')
  expect(copiesNote('Last eval', undefined)).toBe('Last eval')
})

// T-12-16 (b): a line that is only buttons is not a blank line.
test('a spacer is blank; a button-only line is not, so the next heading gets its gap', () => {
  expect(isBlankLine({ text: '' })).toBe(true)
  expect(isBlankLine({ text: '', buttons: [] })).toBe(true)
  expect(isBlankLine({ text: '', buttons: [{}] })).toBe(false)
  expect(isBlankLine({ text: '', indent: 4, buttons: [{}] })).toBe(false)
  expect(isBlankLine({ text: 'x' })).toBe(false)
  expect(isBlankLine(undefined)).toBe(false)
})

// T-12-16 (c): rule codes are for the validator; the pane says the sentence.
test('a panel note drops its rule code', () => {
  expect(plainNote("PNL-002: A panel reads only its own plugin's state.")).toBe("A panel reads only its own plugin's state.")
  expect(plainNote('PNL-003: reads the Dashboard')).toBe('reads the Dashboard')
  expect(plainNote('title: must be 40 characters or fewer')).toBe('title: must be 40 characters or fewer')
  expect(plainNote('plain words')).toBe('plain words')
})

// T-12-16 (e): empty and waiting lines are muted; the words that make them so.
test('empty and waiting words are told apart from real status text', () => {
  for (const t of ['No plan in this session yet: /helper-plugin:continue-plan starts one', 'no tasks', 'Checking git status...', 'Searching…', 'Waiting for the Dashboard to say which plan this session is on', '(3 more options in the question box)', 'Search needs a plan to relate things to']) expect(isIdleText(t), t).toBe(true)
  for (const t of ['in_progress, 3 of 10 tasks done, from ~/x', 'Branch: main', 'Live board, from ~/b', 'A long real status that was clipped to fit…']) expect(isIdleText(t), t).toBe(false)
})

test('a row is muted only when it says there is nothing, not when it merely starts with a word like that', () => {
  for (const t of ['no tasks', 'No sessions', '(3 more options in the question box)']) expect(isIdleRow(t), t).toBe(true)
  for (const t of ['Reading list review', 'More than 3 PRs failing', 'No em dashes anywhere in the pane text', 'T-01: a task that was clipped…']) expect(isIdleRow(t), t).toBe(false)
})

// T-12-18: one calm screen. Panels with content first, then Next steps, then the Tools band (Config). A person's own saved order and pins still win, and a panel that failed stays after the working ones.
test('built-in tools sit after the panels with content, in the order Next steps, Config', () => {
  const slot = (key: string, title: string) => ({ key, title, plugins: [key], state: 'pass' as const })
  const slots = [slot('config', 'Config'), slot('next-steps', 'Next steps'), slot('search', 'Search'), slot('git', 'Git status')]
  expect(orderPanels(slots, [], [])).toEqual(['git', 'search', 'next-steps', 'config'])
  // Pinned and recently used panels keep their place above the tools.
  expect(orderPanels(slots, ['next-steps'], [])).toEqual(['next-steps', 'git', 'search', 'config'])
  // A saved preferred order wins over the default tail.
  expect(orderPanels(slots, [], [], ['config', 'search'])).toEqual(['config', 'search', 'git', 'next-steps'])
})

// T-B155-04: after a gh run only the Next steps row is redrawn, swapped in place by id among the built-in rows.
test('swapRow replaces the one built-in row with that id and leaves every other row the same object', () => {
  const a = { builtin: true as const, id: 'mod-check', n: 1 }
  const next = { builtin: true as const, id: 'next-steps', n: 2 }
  const guest = { id: 'next-steps', plugin: 'search', n: 3 }
  const fresh = { builtin: true as const, id: 'next-steps', n: 9 }
  const list = [a, next, guest]
  const out = swapRow(list, fresh)
  expect(out).toEqual([a, fresh, guest])
  expect(out[0]).toBe(a)
  expect(out[2]).toBe(guest)
  expect(list[1]).toBe(next)
})

test('swapRow with no such row hands the very same list back, so the caller draws in full', () => {
  const list = [{ builtin: true as const, id: 'mod-check' }]
  expect(swapRow(list, { builtin: true as const, id: 'next-steps' })).toBe(list)
})

// Fault 5: an idle message ("Not checked yet: press Open ...") carries on under its own start, as the plan's status line does;
// a row with a value or a label that says something keeps its 2-column hang.
test('an idle message has no hang, any other row keeps 2', () => {
  const idle = ['Not checked yet: press Open to see whether this session can run mods', 'No sessions recorded yet: each one appears here after its first turn']
  for (const m of idle) expect(rowHang(m, undefined, idle), m).toBe(0)
  expect(rowHang(idle[0]!, 'a value', idle)).toBe(2)
  expect(rowHang('Reading list review', undefined, idle)).toBe(2)
  // A real item that says "yet" is not an idle message (review 2026-12-09).
  expect(rowHang('Q1 Release: Can we ship yet? (3 options in the question box)', undefined, idle)).toBe(2)
  expect(rowHang('T-04: docs not-yet-reviewed', undefined, idle)).toBe(2)
})
