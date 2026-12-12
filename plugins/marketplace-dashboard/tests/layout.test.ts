import { expect, test } from 'claude-code/testing'

import { buttonWidth, wrapHang } from '../hooks/layout'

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
  const url = 'https://github.com/YoungLeadersDotTech/homemarket/pull/100'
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
