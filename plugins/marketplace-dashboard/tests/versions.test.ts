import { expect, test } from 'claude-code/testing'

import { manifestVersion, updateNotice, versionLine } from '../hooks/versions'

// T-04-07: every pane and panel shows its plugin's version, so a reload or a
// refresh is visible on screen (the owner, 2026-11-07).

test('the version comes from plugin.json text, and anything else reads as unknown', () => {
  expect(manifestVersion('{"name":"good-guest","version":"0.1.0"}')).toBe('0.1.0')
  expect(manifestVersion('{"name":"good-guest"}')).toBe('')
  expect(manifestVersion('not json')).toBe('')
  expect(manifestVersion('{"version": 3}')).toBe('')
})

test('the first line names the dashboard and the kit, each with its version', () => {
  expect(versionLine('0.2.0', '0.4.0')).toBe('marketplace-dashboard 0.2.0 · mod-kit 0.4.0')
  expect(versionLine('0.2.0', '')).toBe('marketplace-dashboard 0.2.0 · mod-kit version unknown')
})

test('a version that is not semver reads as unknown, so no control text reaches the pane', () => {
  expect(manifestVersion('{"version":"1.2.3-rc.1"}')).toBe('1.2.3-rc.1')
  expect(manifestVersion('{"version":"1.0.0\\u001b[31m"}')).toBe('')
  expect(manifestVersion('{"version":"latest"}')).toBe('')
  expect(manifestVersion(`{"version":"${'1'.repeat(80)}.0.0"}`)).toBe('')
})

// The refresh button (the owner, 2026-11-07): when a newer copy is installed than
// the one this session runs, the pane says so and points at Reload plugins.
test('a newer installed copy than the running one is named, with the way to load it', () => {
  expect(updateNotice('marketplace-dashboard', '0.2.0', '0.2.1')).toBe('marketplace-dashboard 0.2.1 is installed, this session runs 0.2.0: press Reload plugins (u), then Enter')
  expect(updateNotice('mod-kit', '0.4.0', '0.4.0')).toBe('')
  expect(updateNotice('mod-kit', '0.4.0', '')).toBe('')
  expect(updateNotice('mod-kit', '', '0.4.1')).toBe('')
  // An older install (a --plugin-dir copy ahead of it) is not an update.
  expect(updateNotice('mod-kit', '0.5.0', '0.4.1')).toBe('')
  expect(updateNotice('mod-kit', '0.4.9', '0.4.10')).toBe('mod-kit 0.4.10 is installed, this session runs 0.4.9: press Reload plugins (u), then Enter')
})
