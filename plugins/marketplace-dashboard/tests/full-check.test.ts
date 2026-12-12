import { expect, test } from 'claude-code/testing'

import { RULES_FINGERPRINT, RUNNER_VERSION, cacheKey, checkHash, fnv1a, needsRun, readCheckOutput } from '../hooks/full-check'

// T-03-04a: the background full check (schema plus AIQA rules, run by Python)
// is cached by panel.json hash and runner version, and says "not checked" when
// Python, PyYAML or jsonschema is missing.

test('the same text hashes the same, different text differently', () => {
  expect(fnv1a('{"id":"plan"}')).toBe(fnv1a('{"id":"plan"}'))
  expect(fnv1a('{"id":"plan"}')).not.toBe(fnv1a('{"id":"plat"}'))
})

test('a cached result for the same hash and runner version is reused', () => {
  const cached = { hash: fnv1a('x'), runnerVersion: RUNNER_VERSION, result: { status: 'pass' as const, reasons: [] } }
  expect(needsRun(cached, fnv1a('x'))).toBe(false)
})

test('a changed panel.json or a new runner version runs the check again', () => {
  const cached = { hash: fnv1a('x'), runnerVersion: RUNNER_VERSION, result: { status: 'pass' as const, reasons: [] } }
  expect(needsRun(cached, fnv1a('y'))).toBe(true)
  expect(needsRun({ ...cached, runnerVersion: RUNNER_VERSION + 1 }, fnv1a('x'))).toBe(true)
  expect(needsRun(undefined, fnv1a('x'))).toBe(true)
})

test('the cache key names the plugin and the panel id', () => {
  expect(cacheKey('sample-panel', 'plan')).toBe('full-check:sample-panel:plan')
})

test('the runner output is read as pass, fail or not checked', () => {
  expect(readCheckOutput(0, '{"status":"pass","reasons":[]}')).toEqual({ status: 'pass', reasons: [] })
  expect(readCheckOutput(1, '{"status":"fail","reasons":["title: too long"]}')).toEqual({ status: 'fail', reasons: ['title: too long'] })
  expect(readCheckOutput(0, '{"status":"not-checked","reasons":["PyYAML is not installed"]}')).toEqual({
    status: 'not-checked',
    reasons: ['PyYAML is not installed'],
  })
})

test('an info line from the runner is kept apart from the reasons (PNL-003)', () => {
  expect(readCheckOutput(0, '{"status":"pass","reasons":[],"info":["PNL-003: x"]}')).toEqual({ status: 'pass', reasons: [], info: ['PNL-003: x'] })
  expect(readCheckOutput(0, '{"status":"pass","reasons":[],"info":"nope"}')).toEqual({ status: 'pass', reasons: [] })
})

test('no Python, or output that is not the runner\'s, is "not checked" with the reason', () => {
  expect(readCheckOutput(127, '')).toEqual({ status: 'not-checked', reasons: ['Python 3 is not installed'] })
  expect(readCheckOutput(2, 'Traceback (most recent call last)')).toEqual({
    status: 'not-checked',
    reasons: ['the full check did not run (exit 2)'],
  })
})

test('the cache hash covers the marketplace and the rules, not only panel.json (review finding 2)', () => {
  expect(checkHash('{}', 'home-market')).not.toBe(checkHash('{}', undefined))
  expect(checkHash('{}', 'home-market')).not.toBe(checkHash('{}', 'other'))
  expect(checkHash('{}', 'home-market')).toContain(RULES_FINGERPRINT)
})

// KTLO B-154 (T-B154-02): PNL-003 depends on the Dashboard's own marketplace, so a cached
// result is not reused after the Dashboard moves marketplaces.
test('the cache hash covers the Dashboard\'s own marketplace too', () => {
  expect(checkHash('{}', 'elsewhere', 'home-market')).not.toBe(checkHash('{}', 'elsewhere', 'other-market'))
  expect(checkHash('{}', 'elsewhere', 'home-market')).not.toBe(checkHash('{}', 'elsewhere', undefined))
  expect(checkHash('{}', 'elsewhere', undefined)).toBe(checkHash('{}', 'elsewhere'))
})

test('a timed-out run says it timed out, not that Python is missing (eval TECH-004)', () => {
  expect(readCheckOutput(124, '')).toEqual({ status: 'not-checked', reasons: ['the full check timed out'] })
})
