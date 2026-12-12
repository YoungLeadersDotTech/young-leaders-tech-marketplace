import { expect, test } from 'claude-code/testing'

import { replyLine } from '../hooks/messages'
import { REDACT_OFF, knownNames, maskSessions, notSentProblem, redactFrom, redactLabel, redactOn, redactReply, redactText, renameChoiceLabel, renameSuggestedToast, renamedToast } from '../hooks/redact'

// T-12-31 (decision 2A): redact mode hides the names the Dashboard draws, so a screenshot is safe to share.
const S = (n: number, label: string) => ({
  sessionId: `id-${n}`, short: `id${n}`, name: label, label, cwd: `/Users/someone/work/${label}`, folder: label, repo: `${label}-repo`, isThis: n === 1,
})

test('redact is off unless the setting is exactly true', () => {
  expect(REDACT_OFF).toBe(false)
  expect(redactOn(undefined)).toBe(false)
  expect(redactOn(false)).toBe(false)
  expect(redactOn('false')).toBe(false)
  expect(redactOn('')).toBe(false)
  expect(redactOn(true)).toBe(true)
  expect(redactOn('true')).toBe(true)
})

test('a session is called Session N by its place in the list, and this one says so', () => {
  expect(redactLabel(0, true)).toBe('This session')
  expect(redactLabel(0, false)).toBe('Session 1')
  expect(redactLabel(2, false)).toBe('Session 3')
})

// Mods eval 2026-12-10 (M1): every line the Dashboard says about a session goes through one helper.
const T = (n: number, label: string, extra: Record<string, unknown> = {}) => ({ ...S(n, label), tmux: '', ...extra })

test('redactText swaps a session\'s label, name, folder, working folder and tmux name for its drawn name', () => {
  const list = [T(1, 'dash'), T(2, 'checkout-health', { name: 'checkout-health (Recommended)', folder: 'repo-x', cwd: '/Users/someone/Projects/repo-x', tmux: 'sat-d2' })]
  const out = redactText(true, list, 'Went to the tab of checkout-health in /Users/someone/Projects/repo-x via tmux session sat-d2, folder repo-x')
  expect(out).toBe('Went to the tab of Session 2 in Session 2 via tmux session Session 2, folder Session 2')
  expect(redactText(true, list, 'Cannot open dash: x')).toBe('Cannot open This session: x')
})

test('redactText leaves the text alone when redact is off', () => {
  expect(redactText(false, [T(1, 'dash')], 'Cannot open dash')).toBe('Cannot open dash')
})

test('redactText never cuts a word: a short label does not corrupt words that contain it', () => {
  const list = [T(1, 'x'), T(2, 'dev'), T(3, 'dev-server')]
  const out = redactText(true, list, 'the device and development of dev-server and dev, not dev_x or my-dev')
  expect(out).toBe('the device and development of Session 3 and Session 2, not dev_x or my-dev')
})

test('redactText takes the longest name first, so one name inside another is not left half swapped', () => {
  const list = [T(1, 'plan'), T(2, 'plan-b')]
  expect(redactText(true, list, 'plan-b and plan')).toBe('Session 2 and This session')
})

test('the rename flow says no suggested name with redact on, and each choice is Option N', () => {
  expect(renameSuggestedToast(true, 'my-plan')).toBe('Rename suggested. Answer it in the Dashboard')
  expect(renameSuggestedToast(false, 'my-plan')).toBe('Rename suggested: my-plan. Answer it in the Dashboard')
  expect(renamedToast(true, 'my-plan')).toBe('This session is renamed when you next send a prompt')
  expect(renamedToast(false, 'my-plan')).toBe('This session is renamed my-plan when you next send a prompt')
  expect(renameChoiceLabel(true, 1, 'my-plan')).toBe('Option 2')
  expect(renameChoiceLabel(false, 1, 'my-plan')).toBe('my-plan')
})

test('masked sessions keep their ids and states but lose name, label, folder, repo and cwd', () => {
  const list = [S(1, 'secret-project'), S(2, 'client-acme')]
  const out = maskSessions(list)
  expect(out.map(s => s.label)).toEqual(['This session', 'Session 2'])
  expect(out.map(s => s.name)).toEqual(['This session', 'Session 2'])
  expect(out.every(s => s.cwd === '' && s.folder === '' && s.repo === '')).toBe(true)
  expect(out.map(s => s.sessionId)).toEqual(['id-1', 'id-2'])
  expect(JSON.stringify(out)).not.toMatch(/secret|acme|someone/)
  // The original list is left alone: presses still act on the real sessions.
  expect(list[0]?.label).toBe('secret-project')
})

// Second fix pass (public-ready polish): redact fails closed, swaps only findable keys, and masks by shape what the list does not know.
test('an unreadable /config keeps redact on: only a list that was read and says otherwise turns it off', () => {
  expect(redactFrom(undefined)).toBe(true)
  expect(redactFrom([])).toBe(false)
  expect(redactFrom([{ key: 'marketplace-dashboard.redact', value: 'false' }])).toBe(false)
  expect(redactFrom([{ key: 'marketplace-dashboard.other', value: true }])).toBe(false)
  expect(redactFrom([{ key: 'marketplace-dashboard.redact', value: true }])).toBe(true)
})

test('a short or all-digit key (tmux 0, 1, a folder called tab) is not swapped, so unrelated words are not corrupted', () => {
  const list = [T(1, 'dash', { tmux: '0', folder: 'tab', cwd: '/h/a' }), T(2, 'be', { tmux: '12' })]
  const text = 'The tab 0 of 12 items: be quick'
  expect(redactText(true, list, text)).toBe(text)
})

test('a name the list does not know is masked by the shape of the line it is in', () => {
  expect(redactText(true, [], 'Sent to brand-new-thing (sid:abcd1234). Its reply shows')).toBe('Sent to a session (sid:abcd1234). Its reply shows')
  expect(redactText(true, [], 'Cannot open ab: its terminal is not known')).toBe('Cannot open a session: its terminal is not known')
  expect(redactText(true, [], 'Went to the tab showing tmux session sat-d2')).toBe('Went to the tab showing tmux session a session')
  expect(redactText(true, [], 'Opened tmux session sat-d2 in a new Terminal tab')).toBe('Opened a session in a new Terminal tab')
  expect(redactText(true, [], 'Went to the only Terminal tab in secret-repo')).toBe('Went to the only Terminal tab in a session')
  expect(redactText(true, [], 'Not typed into secret-thing: it is busy')).toBe('Not typed into a session: it is busy')
  expect(redactText(true, [], 'Typed /reload-plugins into secret-thing')).toBe('Typed /reload-plugins into a session')
  expect(redactText(true, [], 'Copied /reload-plugins: paste it into secret-thing and press Enter. To have it typed')).toBe('Copied /reload-plugins: paste it into a session and press Enter. To have it typed')
  expect(redactText(true, [], 'Type your message to secret-thing and press Enter')).toBe('Type your message to a session and press Enter')
  expect(redactText(true, [], 'could not open /Users/someone/Projects/secret-repo for it')).toBe('could not open a folder for it')
  // What is already drawn as a drawn name stays as it is, and a plain line is not touched.
  expect(redactText(true, [], 'Sent to Session 2 (sid:abcd1234)')).toBe('Sent to Session 2 (sid:abcd1234)')
  expect(redactText(true, [], 'Typed /reload-plugins into This session')).toBe('Typed /reload-plugins into This session')
  expect(redactText(true, [], 'That session has ended')).toBe('That session has ended')
})

test('knownNames adds the fresh read to the table list: a renamed session keeps its number and a new one is "a session", never a number the table may not give it', () => {
  const table = [T(1, 'dash', { sessionId: 'a' }), T(2, 'old-name', { sessionId: 'b' })]
  const fresh = [T(1, 'dash', { sessionId: 'a' }), T(2, 'renamed-since', { sessionId: 'b' }), T(3, 'just-started', { sessionId: 'c' })]
  expect(redactText(true, knownNames(table, fresh), 'old-name, renamed-since and just-started and dash')).toBe('Session 2, Session 2 and a session and This session')
  // An empty table (after --resume) still takes every name from the fresh read, and says no number the table could later contradict.
  expect(redactText(true, knownNames([], fresh), 'renamed-since and dash')).toBe('a session and This session')
})

// Final polish F8: a number said in a toast must be the number the table draws, so a session only the fresh read has is never numbered.
test('a toast never numbers a session the table does not hold: the same name is the same words however the list re-sorts', () => {
  const table = [T(1, 'dash', { sessionId: 'a' }), T(2, 'old', { sessionId: 'b' })]
  const sorted = (rows: ReturnType<typeof T>[]) => redactText(true, knownNames(table, rows), 'Opened new-one in a new Ghostty tab')
  const c = T(3, 'new-one', { sessionId: 'c' })
  const first = sorted([T(1, 'dash', { sessionId: 'a' }), c])
  const second = sorted([c, T(1, 'dash', { sessionId: 'a' }), T(2, 'old', { sessionId: 'b' })])
  expect(first).toBe(second)
  expect(first).not.toMatch(/Session \d/)
})

test('a folder called app does not corrupt the line that tells the person to allow the app running Claude Code', () => {
  const list = [T(1, 'dash'), T(2, 'app', { folder: 'app' })]
  const line = 'macOS refused. Allow the app running Claude Code to control Ghostty in System Settings, Privacy & Security, Automation'
  expect(redactText(true, list, line)).toBe(line)
})

test('a name no list knows is masked after "found for" and "Opened ... in a new"', () => {
  expect(redactText(true, [], 'No Ghostty tab found for secret-thing: looked for its name, its session id and its folder in the tab titles.')).toBe('No Ghostty tab found for a session: looked for its name, its session id and its folder in the tab titles.')
  expect(redactText(true, [], 'Opened secret-thing in a new Ghostty tab')).toBe('Opened a session in a new Ghostty tab')
  expect(redactText(true, [], 'Opened tmux session secret-tmux in a new Terminal tab')).toBe('Opened a session in a new Terminal tab')
  expect(redactText(true, [], 'Opened Session 2 in a new Ghostty tab')).toBe('Opened Session 2 in a new Ghostty tab')
})

// Final polish F3: the Doing and Needs of a reply are free text from another session, which scrub (known names only) cannot clean.
const REPLY = { short: 'abcd1234', from: 'secret-thing', status: 'blocked', doing: 'fixing the secret-client invoice export', needs: 'a decision from acme-bank', reload: 'no' }

test('with redact on a reply says its status and that there are details, never its Doing or Needs text', () => {
  const out = replyLine(redactReply(true, REPLY), '09:12').text
  expect(out).toBe('09:12 blocked: details hidden, needs details hidden')
  expect(out).not.toMatch(/secret|invoice|acme/)
  expect(replyLine(redactReply(true, { ...REPLY, needs: 'nothing' }), '09:12').text).toBe('09:12 blocked: details hidden')
  expect(replyLine(redactReply(true, { ...REPLY, doing: '', needs: '', status: 'done' }), '09:12').text).toBe('09:12 done: no detail')
  expect(replyLine(redactReply(true, { ...REPLY, reload: 'yes', needs: 'none. ping me' }), '09:12').text).toBe('09:12 blocked: details hidden, needs a reload')
})

test('with redact off a reply is untouched', () => {
  expect(redactReply(false, REPLY)).toBe(REPLY)
})

// Final polish F3: "Not sent" echoed the name or id the person typed.
test('with redact on a Not sent problem never repeats what was typed', () => {
  expect(notSentProblem(true, 'no live session secret-thing')).toBe('no live session matches what you typed')
  expect(notSentProblem(true, 'more than one session is named secret-thing')).toBe('more than one session matches what you typed')
  expect(notSentProblem(true, 'that is this session')).toBe('that is this session')
  expect(notSentProblem(false, 'no live session secret-thing')).toBe('no live session secret-thing')
})
