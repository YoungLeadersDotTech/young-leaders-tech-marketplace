import { expect, test } from 'claude-code/testing'

import { isStyled, labelRuns, runsText, splitRuns, type Run } from '../hooks/runs'
import { wrapHang } from '../hooks/layout'

// T-12-17: a line can carry styled runs (a bold label, a plain value, italic hints). Width and wrapping are
// measured on the joined text, so the styled line wraps exactly where the plain one did.
const bold = (text: string): Run => ({ text, bold: true })
const plain = (text: string): Run => ({ text })

test('the joined text of the runs is the line the layout measures', () => {
  expect(runsText([plain('  '), bold('Plan'), plain('  short')])).toBe('  Plan  short')
  expect(runsText([])).toBe('')
})

test('a label row gets a bold label and a plain value, mark and indent plain', () => {
  expect(labelRuns('  Plan  short', '', 'Plan')).toEqual([plain('  '), bold('Plan'), plain('  short')])
  expect(labelRuns('  ✓ Done', '✓ ', 'Done')).toEqual([plain('  ✓ '), bold('Done')])
  // A text that does not start with the label (a wrapped continuation) stays one plain run.
  expect(labelRuns('      https://example.test/x', '', 'Phase 6')).toEqual([plain('      https://example.test/x')])
})

test('wrapped pieces each carry the runs that fall inside them, and nothing is lost or invented', () => {
  const runs: Run[] = [plain('  '), bold('Label'), plain('  one two three four five six seven')]
  const joined = runsText(runs)
  const pieces = wrapHang(joined, 22, 2)
  expect(pieces.length).toBeGreaterThan(1)
  const per = splitRuns(pieces, runs)
  expect(per.length).toBe(pieces.length)
  // Every piece's runs join back to exactly that piece.
  per.forEach((rs, i) => expect(runsText(rs)).toBe(pieces[i]))
  // The bold label stays bold on the first line only.
  expect(per[0]?.some(r => r.bold && r.text === 'Label')).toBe(true)
  expect(per.slice(1).some(rs => rs.some(r => r.bold))).toBe(false)
})

test('a run cut by the wrap keeps its style on both sides', () => {
  const runs: Run[] = [{ text: '  aaaa bbbb cccc dddd', italic: true }]
  const pieces = wrapHang(runsText(runs), 12, 0)
  const per = splitRuns(pieces, runs)
  per.forEach((rs, i) => {
    expect(runsText(rs)).toBe(pieces[i])
    for (const r of rs) if (r.text.trim() !== '') expect(r.italic).toBe(true)
  })
})

test('pieces that are not in the runs fall back to plain text rather than throwing', () => {
  expect(splitRuns(['zzz'], [plain('abc')])).toEqual([[plain('zzz')]])
})

test('inverse counts as styled, so the active tab survives a wrap', () => {
  expect(isStyled({ text: 'Feed', inverse: true })).toBe(true)
  expect(isStyled({ text: 'x', bold: true })).toBe(true)
  expect(isStyled({ text: 'plain' })).toBe(false)
})
