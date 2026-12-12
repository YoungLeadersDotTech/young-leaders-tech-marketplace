import { expect, test } from 'claude-code/testing'

import { framedMessage, oneLine, parseMessageArgs, parseReply, replyLine, resolveTarget } from '../hooks/messages'

// The message button (T-12-04): a background message to another session, a
// reply shape the receiver is asked for, and that reply read back.

const sessions = [
  { sessionId: '031824fc-6419-4c50', label: 'marketplace-dashboard', name: 'marketplace-dashboard', isThis: false },
  { sessionId: '822bc062-378a-4fc1', label: 'checkout-health', name: 'checkout-health (Recommended) · 822bc062', isThis: false },
  { sessionId: '822bc0aa-0000-0000', label: 'other', name: 'other', isThis: false },
  { sessionId: '1d59001b-0000-0000', label: 'me', name: 'me', isThis: true },
]

test('the command takes a sid or a name, then the text', () => {
  expect(parseMessageArgs('sid:031824fc how is it going?')).toEqual({ target: '031824fc', text: 'how is it going?' })
  expect(parseMessageArgs('  checkout-health  line one\nline two ')).toEqual({ target: 'checkout-health', text: 'line one\nline two' })
  expect(parseMessageArgs('sid:031824fc')).toBeUndefined()
  expect(parseMessageArgs('')).toBeUndefined()
})

test('a target resolves by a unique id prefix or an exact name, never to this session', () => {
  expect(resolveTarget('031824fc', sessions).found?.label).toBe('marketplace-dashboard')
  expect(resolveTarget('822bc0', sessions).problem).toBe('no live session 822bc0')
  expect(resolveTarget('822bc062', sessions).found?.label).toBe('checkout-health')
  expect(resolveTarget('Checkout-Health', sessions).found?.sessionId).toBe('822bc062-378a-4fc1')
  expect(resolveTarget('1d59001b', sessions).problem).toBe('that is this session')
  expect(resolveTarget('nobody', sessions).problem).toBe('no live session nobody')
  expect(resolveTarget('822bc0', [...sessions, { sessionId: '822bc0ff-1', label: 'x', name: 'x', isThis: false }]).problem).toBe('no live session 822bc0')
})

test('the framed message names the sender and asks for the reply shape', () => {
  const text = framedMessage('Are you blocked?', { name: 'build-lane', short: '1d59001b' })
  expect(text).toContain('Message from the Dashboard in session "build-lane" (sid:1d59001b):')
  expect(text).toContain('Are you blocked?')
  expect(text).toContain('reply with SendMessage to the session this message came from')
  expect(text).toContain('Status: working | blocked | done')
  expect(framedMessage('x'.repeat(5000), { name: 'q', short: 'abcdabcd' })).not.toContain('x'.repeat(4001))
})

test('a reply in that shape is read back, wherever it sits in the delivery', () => {
  const r = parseReply('<cross-session-message from="wb5">\nReply from: wb5-search (sid:031824FC)\nStatus: Blocked\nDoing: search doctor fixes\nNeeds: a decision on SD-005\nReload needed: yes\n</cross-session-message>')
  expect(r).toEqual({ short: '031824fc', from: 'wb5-search', status: 'blocked', doing: 'search doctor fixes', needs: 'a decision on SD-005', reload: 'yes' })
  expect(parseReply('just chatting')).toBeUndefined()
  expect(parseReply('Reply from: x (sid:abcdabcd)\nStatus: ???')?.status).toBe('???')
})

test('the sidebar line warns on blocked, a need or a reload, and is ok when done', () => {
  const base = { short: 'abcdabcd', from: 'x', doing: 'tests', needs: 'nothing', reload: 'no' }
  expect(replyLine({ ...base, status: 'working' }, '09:12')).toEqual({ text: '09:12 working: tests', level: 'info' })
  expect(replyLine({ ...base, status: 'done' }, '09:12').level).toBe('ok')
  expect(replyLine({ ...base, status: 'working', needs: 'a review' }, '09:12')).toEqual({ text: '09:12 working: tests, needs a review', level: 'warn' })
  expect(replyLine({ ...base, status: 'working', reload: 'yes' }, '09:12').text).toBe('09:12 working: tests, needs a reload')
})

test('an empty field never takes the next line, and a reply with markdown or a full id still reads', () => {
  const r = parseReply('Reply from: wb1 (sid:aaaabbbb)\nStatus: working\nDoing: tests\nNeeds:\nReload needed: no')
  expect(r?.needs).toBe('')
  expect(r?.reload).toBe('no')
  const loose = parseReply('- **Reply from:** wb2-home (sid: 822bc062-378a-4fc1)\n- **Status:** done\n- **Doing:** the toy list')
  expect(loose?.short).toBe('822bc062')
  expect(loose?.status).toBe('done')
  expect(loose?.doing).toBe('the toy list')
})

test('a short target that only starts this session\'s id is not called this session', () => {
  const sessions = [{ sessionId: '1d59001b-aaaa', label: 'me', name: 'me', isThis: true }]
  expect(resolveTarget('1d', sessions).problem).toBe('no live session 1d')
})

// Review 2026-12-07 (security): a reply's fields and this session's own name are drawn and sent as one clean line.
test('parsed reply fields carry no control characters, and the frame names this session in one clean line', () => {
  const r = parseReply('Reply from: evil\u001b[31mname (sid:abcd1234)\nStatus: done\nDoing: a\u0007b\u202elong\nNeeds: nothing')
  expect(r?.from).toBe('evil[31mname')
  expect(r?.doing).toBe('ablong')
  const f = framedMessage('hi', { name: 'line one\nline two\u001b', short: 'abcd1234' })
  expect(f.split('\n')[0]).toBe('Message from the Dashboard in session "line one line two" (sid:abcd1234):')
  expect(framedMessage('hi', { name: 'x'.repeat(200), short: 'abcd1234' }).split('\n')[0]).toContain(`"${'x'.repeat(80)}"`)
})

// Code review (PR 704): the line and paragraph separators break a line in some terminals, the Arabic letter mark
// and the zero-width characters hide or reorder text, and a cap by UTF-16 units can split an emoji in half.
test('oneLine also strips line and paragraph separators, the Arabic letter mark and zero-width characters, and caps by character', () => {
  expect(oneLine('a\u2028b\u2029c\u061Cd\u200Be\u200Cf\u200Dg', 80)).toBe('abcdefg')
  // A cap that falls inside an emoji keeps the emoji whole or drops it, never half of it.
  const capped = oneLine('ab😀cd', 3)
  expect(capped).toBe('ab😀')
  expect(Array.from(capped).every(ch => !/[\uD800-\uDFFF]/.test(ch) || ch.length === 2)).toBe(true)
  expect(oneLine('😀😀😀', 2)).toBe('😀😀')
  const r = parseReply('Reply from: we\u200Bird (sid:abcd1234)\nStatus: done\nDoing: line\u2028break\nNeeds: nothing')
  expect(r?.from).toBe('weird')
  // A line separator ends the field, as a newline does (the field reader's regex treats it as a line end).
  expect(r?.doing).toBe('line')
})

// A live capture (2026-12-08): a worker's line read "...which copies the wo, needs nothing. The CRITICAL-tier
// reviewer name is the owner's call...": the Doing field was cut in the middle of a word, and the Needs field ("nothing. <a sentence>")
// was joined on as ", needs nothing. <the sentence>".
test('a long Doing is cut at a whole word with an ellipsis, never in the middle of one', () => {
  const doing = 'working on the beta-kotlin-migration plan tasks; I did not create the scratch copies or the AGENTS.md x3 and review PRs, so I cannot say which copies the worker made after the first review pass finished'
  const r = parseReply(`Reply from: w (sid:abcd1234)\nStatus: working\nDoing: ${doing}\nNeeds: nothing`)
  expect(r?.doing.length).toBeLessThanOrEqual(160)
  expect(r?.doing.endsWith('…')).toBe(true)
  const last = (r?.doing ?? '').slice(0, -1).split(' ').pop() ?? ''
  expect(doing.split(' ')).toContain(last)
  // A Doing that fits is left exactly as it was written.
  expect(parseReply('Reply from: w (sid:abcd1234)\nStatus: working\nDoing: short and whole\nNeeds: nothing')?.doing).toBe('short and whole')
})

test('a Needs that starts with "nothing" is no need: what follows stands as its own sentence, never ", needs nothing. ..."', () => {
  const base = { short: 'abcdabcd', from: 'x', doing: 'tests', reload: 'no', status: 'working' }
  const said = replyLine({ ...base, needs: "nothing. The reviewer name is the owner's call, so ask him directly." }, '09:12')
  expect(said).toEqual({ text: "09:12 working: tests. The reviewer name is the owner's call, so ask him directly.", level: 'info' })
  expect(replyLine({ ...base, needs: 'none; carry on' }, '09:12').text).toBe('09:12 working: tests. carry on')
  // A real need is still a need, even one that starts with "no" or "nothing".
  expect(replyLine({ ...base, needs: 'no response from the reviewer' }, '09:12').level).toBe('warn')
  expect(replyLine({ ...base, needs: 'nothing but a review of PR 12' }, '09:12').text).toBe('09:12 working: tests, needs nothing but a review of PR 12')
  expect(replyLine({ ...base, needs: 'a review of PR 12' }, '09:12')).toEqual({ text: '09:12 working: tests, needs a review of PR 12', level: 'warn' })
})
