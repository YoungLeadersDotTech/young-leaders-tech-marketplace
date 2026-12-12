import { expect, test } from 'claude-code/testing'

import { buttonWidth, cellWidth, clipCells, rowLines, wrapHang } from '../hooks/layout'

// User feedback 2026-11-12: long lines wrapped back to column 0 (the plan title,
// the Continue command, Tool calls), so nothing lined up.

test('a pane no wider than the indent draws no blank lines', () => {
  const out = wrapHang('    abcdef', 3)
  expect(out.every(l => l.trim() !== '')).toBe(true)
  expect(out.join('').replace(/ /g, '')).toBe('abcdef')
})

test('a line that fits is left alone', () => {
  expect(wrapHang('  Open tasks  31', 40)).toEqual(['  Open tasks  31'])
  expect(wrapHang('  anything', Number.NaN)).toEqual(['  anything'])
})

test('a long line wraps at a space and hangs at its own indent, never at column 0', () => {
  const out = wrapHang('  Marketplace Dashboard - see-it-early mod kit, host pane for plugin panels', 40)
  expect(out.length).toBeGreaterThan(1)
  for (const l of out) expect(l.length).toBeLessThanOrEqual(40)
  for (const l of out.slice(1)) expect(l.startsWith('  ') && !l.startsWith('   ')).toBe(true)
  expect(out.join(' ').replace(/\s+/g, ' ').trim()).toBe('Marketplace Dashboard - see-it-early mod kit, host pane for plugin panels')
})

test('extra indents the continuation further, as under a label', () => {
  const out = wrapHang('  Tool calls: main 136 · subagent ab2c840ef27b 20 · subagent a28d8468cb43 16', 44, 2)
  for (const l of out.slice(1)) expect(/^ {4}\S/.test(l)).toBe(true)
})

test('a word longer than the line is cut hard, and nothing is lost', () => {
  const url = 'https://github.com/YoungLeadersDotTech/acme-works/pull/100'
  const out = wrapHang(`    ${url}`, 30)
  for (const l of out) expect(l.length).toBeLessThanOrEqual(30)
  expect(out.map(l => l.trim()).join('')).toBe(url)
})

test('a pane too narrow for the hang still leaves 12 columns of text', () => {
  const out = wrapHang(`${' '.repeat(10)}alpha beta gamma delta epsilon`, 14)
  for (const l of out) expect(l.length).toBeLessThanOrEqual(14)
  for (const l of out.slice(1)) expect(l.trim().length).toBeGreaterThan(0)
})

test('an action button takes its label, its hotkey and 4 columns of brackets', () => {
  expect(buttonWidth('Copy', 'c')).toBe('[ Copy (c) ]'.length)
  expect(buttonWidth('Pin')).toBe('[ Pin ]'.length)
})

// T-11-16 (5), wide-character widths: the wrap, pad and clip helpers counted UTF-16 units, so a CJK line of 30
// characters drew 60 columns wide and the terminal wrapped it back to column 0.
test('a CJK character or an emoji takes 2 columns, a combining mark none', () => {
  expect(cellWidth('abc')).toBe(3)
  expect(cellWidth('日本語')).toBe(6)
  expect(cellWidth('😀')).toBe(2)
  expect(cellWidth('é')).toBe(1)
  expect(cellWidth('Ａ')).toBe(2)
})

test('clipCells cuts at a column count and never inside a character', () => {
  expect(clipCells('日本語です', 7)).toBe('日本語…')
  expect(clipCells('short', 7)).toBe('short')
  expect(clipCells('a😀b😀c', 4)).toBe('a😀…')
})

test('wrapHang wraps wide text by columns, not by characters, and loses nothing', () => {
  const text = `  ${'日本語 '.repeat(12).trim()}`
  const out = wrapHang(text, 20)
  expect(out.length).toBeGreaterThan(2)
  for (const l of out) expect(cellWidth(l)).toBeLessThanOrEqual(20)
  expect(out.join(' ').replace(/\s+/g, ' ').trim()).toBe(text.trim())
  // An unbroken wide word is cut hard, whole characters only.
  const hard = wrapHang(`    ${'日'.repeat(30)}`, 21)
  for (const l of hard) expect(cellWidth(l)).toBeLessThanOrEqual(21)
  expect(hard.map(l => l.trim()).join('')).toBe('日'.repeat(30))
})

test('a pane one column wide still makes progress through a wide character', () => {
  expect(wrapHang('日本', 1).join('')).toBe('日本')
})

test('an action button counts a wide label in columns', () => {
  expect(buttonWidth('日本')).toBe(8)
})

// rowLines moved here from the Dashboard's host-logic (T-11-16 (7)): a view row as its screen lines.
test('rowLines: a row that fits stays on one line', () => {
  expect(rowLines('', 'Plan', 'short', 60)).toEqual(['  Plan  short'])
  expect(rowLines('✓ ', 'Done', undefined, 60)).toEqual(['  ✓ Done'])
  expect(rowLines('', 'Plan', 'short', Number.NaN)).toEqual(['  Plan  short'])
})

test('rowLines: a long link goes under its label, indented only as far as it fits, and is never cut', () => {
  const url = 'https://github.com/YoungLeadersDotTech/acme-works/pull/74'
  expect(rowLines('', 'Phase 6', url, 60)).toEqual(['  Phase 6', `   ${url}`])
  expect(rowLines('', 'Phase 6', url, 64)).toEqual(['  Phase 6', `      ${url}`])
  expect(rowLines('', 'Phase 6', url, 100)).toEqual([`  Phase 6  ${url}`])
  expect(rowLines('  ', 'PR', `https://example.com/${'1'.repeat(40)}`, 40)[0]).toBe('    PR')
  expect(rowLines('', 'Note', 'a value with several words that goes well past the width of this narrow pane', 40)).toHaveLength(1)
})

test('rowLines: a wide label is counted in columns when deciding whether the value fits', () => {
  const url = 'https://example.com/a/b/c'
  expect(rowLines('', '日本語日本語', url, 40)).toHaveLength(2)
  expect(rowLines('', 'abcdef', url, 40)).toHaveLength(1)
})

// Second fix pass (design): an install command is one long word at a narrow pane. It is cut after a hyphen, an @ or a slash inside it
// when that keeps at least a third of the line, so a name is not cut in the middle of a word.
test('a word longer than the line is cut after a hyphen, @ or slash inside it, not in the middle of a name', () => {
  expect(wrapHang('    terminal-setup-macos@acme-shared-plugins-marketplace', 54)).toEqual(['    terminal-setup-macos@acme-shared-plugins-', '    marketplace'])
  expect(wrapHang('  /opt/some/very/long/folder/name/that/goes/on', 20)).toEqual(['  /opt/some/very/', '  long/folder/name/', '  that/goes/on'])
})

test('a word with no boundary, or only a very early one, is still cut hard so the line is used', () => {
  expect(wrapHang('  abcdefghijklmnopqrstuvwxyz', 16)).toEqual(['  abcdefghijklmn', '  opqrstuvwxyz'])
  expect(wrapHang('  a-bcdefghijklmnopqrstuvwxyz', 16)).toEqual(['  a-bcdefghijklm', '  nopqrstuvwxyz'])
})
