import { expect, test } from 'claude-code/testing'
import type { EngineInterface } from 'claude-code'

import { FUTURE_SLACK_MS, cleanText, kitProblem, lockHeld, unshape } from '../hooks/guest'

// The shared guest helpers. Each guest carries a byte-for-byte
// copy (tests/test_guest_copies.py keeps them in step), so this is the one place they are tested.

test('a shaped value reads under any tag, a plain value reads as itself', () => {
  expect(unshape({ shape: 'plan-5', value: { a: 1 } })).toEqual({ a: 1 })
  expect(unshape({ shape: 'plan-9', value: 3 })).toBe(3)
  expect(unshape({ a: 1 })).toEqual({ a: 1 })
  expect(unshape(undefined)).toBeUndefined()
  expect(unshape(null)).toBeNull()
  expect(unshape('text')).toBe('text')
  // A shape tag with no value is not a shaped value.
  expect(unshape({ shape: 'x' })).toEqual({ shape: 'x' })
})

test('a lock is held from now back to the stale time, and from the future only within the slack', () => {
  const now = 1_000_000
  const stale = 130_000
  expect(lockHeld(undefined, now, stale)).toBe(false)
  expect(lockHeld({ at: 'x' }, now, stale)).toBe(false)
  expect(lockHeld({ at: now }, now, stale)).toBe(true)
  expect(lockHeld({ at: now + FUTURE_SLACK_MS }, now, stale)).toBe(true)
  expect(lockHeld({ at: now + FUTURE_SLACK_MS + 1 }, now, stale)).toBe(false)
  expect(lockHeld({ at: now - stale + 1 }, now, stale)).toBe(true)
  expect(lockHeld({ at: now - stale }, now, stale)).toBe(false)
})

test('error text loses ANSI sequences, control, separator, zero-width and bidi characters', () => {
  expect(cleanText('bad\u001b[31m thing‮ evil⁦x‏\n y​z﻿')).toBe('bad thing evilxyz')
  // OSC, 8-bit CSI, two-character escapes, invisible joiners and tag characters go with their payload.
  expect(cleanText('a\u001b]0;title\u0007b\u009b31mc\u001bMd⁠e­f\u{E0041}g')).toBe('abcdefg')
  // An invisible character inside an escape sequence does not hide its payload.
  expect(cleanText('a\u001b​[31mb\u001b\u{E0041}]0;evil\u0007c')).toBe('abc')
  // An unterminated OSC loses its introducer only, never the rest of the message.
  expect(cleanText('failed\u001b]0;then more text')).toBe('failed0;then more text')
  expect(cleanText('a\u3164b\u034fc\uffa0d')).toBe('abcd')
  expect(cleanText('ok')).toBe('ok')
  expect(cleanText('x'.repeat(300), 120).length).toBe(120)
  // A cut never leaves half a surrogate pair.
  expect(cleanText('ab\u{1F600}', 3)).toBe('ab')
})

const engineWith = (contractVersion: () => Promise<unknown>): EngineInterface =>
  ({ plugin: { name: 'some-guest' }, modKit: { contractVersion } }) as unknown as EngineInterface

test('a kit that answers at or above the contract is no problem', async () => {
  expect(await kitProblem(engineWith(async () => 2), { title: 'Last eval', contract: 1 })).toEqual({ problem: '', say: false })
  expect(await kitProblem(engineWith(async () => 1), { title: 'Last eval', contract: 1 })).toEqual({ problem: '', say: false })
})

test('a kit that is missing, or gives no number, says nothing', async () => {
  const gone = async () => {
    throw new Error('no kit')
  }
  expect(await kitProblem(engineWith(gone), { title: 'Last eval', contract: 1 })).toEqual({ problem: 'mod-kit is not installed', say: false })
  expect(await kitProblem(engineWith(async () => undefined), { title: 'Last eval', contract: 1 })).toEqual({ problem: 'mod-kit is not installed', say: false })
  // No $.modKit at all (the guest loaded without the kit): the call throws and is caught.
  const none = { plugin: { name: 'some-guest' } } as unknown as EngineInterface
  expect(await kitProblem(none, { title: 'Last eval', contract: 1 })).toEqual({ problem: 'mod-kit is not installed', say: false })
})

test('a kit too old is said, naming the guest, the panel and both contracts', async () => {
  expect(await kitProblem(engineWith(async () => 0), { title: 'Git status', contract: 1 })).toEqual({
    problem: 'some-guest: mod-kit is too old for the Git status panel (contract 0, needs 1)',
    say: true,
  })
})
