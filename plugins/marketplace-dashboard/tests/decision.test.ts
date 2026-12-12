import { expect, test } from 'claude-code/testing'

import { checkView } from '../hooks/host-logic'
import { CAPS, cellWidth, cleanText, clipCells, contentLines, decisionFileId, decisionFloor, decisionPath, decisionView, parseDecision, parseDecisionFile, rowCost, sha256Hex, viewCost, wordWrap, wrapLine } from '../hooks/decision'

// The Decision panel as plain data: parsing the decision file another plugin's
// hook writes, and the View the host draws from it. Read-only, never throws.

const SID = '5884e6d5-aa30-4e30-b645-e7503575ab3c'
const NOW = Date.UTC(2026, 10, 16, 12, 0, 0)
const MIN = 60_000
const at = (msAgo: number) => new Date(NOW - msAgo).toISOString()
const QUESTION = { header: 'Pick', question: 'Which draft?', options: [{ label: 'A', description: 'the short one' }, { label: 'B', description: 'the long one' }], multiSelect: false }
const file = (over: Record<string, unknown> = {}) =>
  JSON.stringify({ version: 1, session_id: SID, tool_use_id: 'toolu_1', written_at: at(MIN), content: 'Here is the table.', questions: [QUESTION], ...over })

for (const surface of ['terminal', 'desktop'] as const) {
  test(`a valid file parses to a typed decision (${surface})`, () => {
    const d = parseDecision(file(), NOW, SID)
    expect(d).toBeDefined()
    expect(d?.content).toBe('Here is the table.')
    expect(d?.toolUseId).toBe('toolu_1')
    expect(d?.questions).toEqual([{ header: 'Pick', question: 'Which draft?', options: QUESTION.options, multiSelect: false }])
  })

  test(`a file 31 minutes old is stale and 29 minutes old is fresh (${surface})`, () => {
    expect(parseDecision(file({ written_at: at(31 * MIN) }), NOW, SID)).toBeUndefined()
    expect(parseDecision(file({ written_at: at(29 * MIN) }), NOW, SID)).toBeDefined()
    // A date far ahead of the clock never stays fresh for ever.
    expect(parseDecision(file({ written_at: at(-60 * MIN) }), NOW, SID)).toBeUndefined()
    expect(parseDecision(file({ written_at: 'not a date' }), NOW, SID)).toBeUndefined()
    expect(parseDecision(file({ written_at: 5 }), NOW, SID)).toBeUndefined()
  })

  test(`another session's file, another version and malformed text show nothing (${surface})`, () => {
    expect(parseDecision(file({ session_id: 'other' }), NOW, SID)).toBeUndefined()
    expect(parseDecision(file({ version: 2 }), NOW, SID)).toBeUndefined()
    expect(parseDecision(file({ version: '1' }), NOW, SID)).toBeUndefined()
    for (const bad of ['', '{', 'null', '[]', '"x"', '42', '{"version":1}', '\u0000\u0001']) expect(parseDecision(bad, NOW, SID)).toBeUndefined()
    expect(parseDecision(file(), NOW, '')).toBeUndefined()
    expect(parseDecision(undefined as unknown as string, NOW, SID)).toBeUndefined()
    // Wrong types inside never throw: the junk is dropped.
    const odd = parseDecision(file({ content: 7, questions: [null, 3, 'x', { question: { a: 1 } }, { question: 'Q?', options: 'no' }] }), NOW, SID)
    expect(odd?.content).toBe('')
    expect(odd?.questions).toEqual([{ header: '', question: 'Q?', options: [], multiSelect: false }])
    expect(parseDecision(file({ content: '', questions: [] }), NOW, SID)).toBeUndefined()
  })

  test(`empty content with questions still shows the question (${surface})`, () => {
    const d = parseDecision(file({ content: '' }), NOW, SID)
    expect(d?.content).toBe('')
    const view = decisionView(d!, 80)
    expect(view.sections).toHaveLength(1)
    expect(view.sections[0]?.heading).toBe('Question (open now): Pick')
    expect(checkView(view)).toEqual({ ok: true })
  })

  test(`escape sequences and control characters are stripped everywhere (${surface})`, () => {
    const esc = '\u001b'
    const evil = `${esc}[31mred${esc}[0m ${esc}]0;title\u0007x ${esc}]8;;http://a${esc}\\link\u009b2Jy bell\u0007 nul\u0000 bidi‮!`
    const d = parseDecision(file({ content: `line ${evil}\nsecond\u0008`, questions: [{ header: `H${evil}`, question: `Q${evil}`, options: [{ label: `L${evil}`, description: `D${evil}` }] }] }), NOW, SID)
    const everything = JSON.stringify(d)
    // eslint-disable-next-line no-control-regex
    expect(/[\u0000-\u0009\u000b-\u001f\u007f-\u009f‮]/.test(everything.replace(/\\n/g, ''))).toBe(false)
    expect(d?.content.startsWith('line red')).toBe(true)
    expect(d?.content).toContain('second')
    const text = decisionView(d!, 100).sections.flatMap(s => [s.heading ?? '', ...s.rows.flatMap(r => [r.label, r.value ?? ''])]).join('\n')
    expect(text).not.toContain(esc)
    expect(text).not.toContain('\u0007')
  })

  test(`options and questions are capped, and multiSelect is shown (${surface})`, () => {
    const options = Array.from({ length: 10 }, (_, i) => ({ label: `opt${i}`, description: `d${i}` }))
    const questions = Array.from({ length: 12 }, (_, i) => ({ header: `h${i}`, question: `q${i}`, options, multiSelect: i === 1 }))
    const d = parseDecision(file({ questions }), NOW, SID)
    expect(d?.questions).toHaveLength(CAPS.questions)
    expect(d?.questions[0]?.options).toHaveLength(CAPS.options)
    const view = decisionView(d!, 80)
    const q1 = view.sections.find(s => s.heading?.startsWith('Question 1 of 8'))
    const q2 = view.sections.find(s => s.heading?.startsWith('Question 2 of 8'))
    expect(q1?.heading).toBe('Question 1 of 8 (open now): h0')
    expect(q2?.heading).toBe('Question 2 of 8 (next): h1')
    expect(q1?.rows.map(r => r.label)).toContain('Choose one of these')
    expect(q2?.rows.map(r => r.label)).toContain('Choose any number of these')
    expect(q1?.rows.filter(r => /^\d+\. /.test(r.label))).toHaveLength(6)
    const at1 = q1!.rows.findIndex(r => r.label === '2. opt1')
    expect(q1?.rows[at1 + 1]?.label).toBe('  d1')
    expect(view.status?.text).toBe('Waiting for your answer (8 questions)')
    expect(checkView(view)).toEqual({ ok: true })
  })

  test(`a long content is cut at 400 lines with a more-lines row, and is itself capped at 200000 characters (${surface})`, () => {
    const content = Array.from({ length: 450 }, (_, i) => `line ${i}`).join('\n')
    const view = decisionView(parseDecision(file({ content }), NOW, SID)!, 80)
    const rows = view.sections.find(s => s.heading === 'Context')!.rows
    expect(rows).toHaveLength(401)
    expect(rows[0]?.label).toBe('line 0')
    expect(rows[399]?.label).toBe('line 399')
    expect(rows[400]?.label).toBe('(50 more lines in the chat)')
    expect(checkView(view)).toEqual({ ok: true })
    // Exactly 400 lines: no more-lines row.
    const exact = decisionView(parseDecision(file({ content: Array.from({ length: 400 }, (_, i) => `l${i}`).join('\n') }), NOW, SID)!, 80)
    expect(exact.sections.find(s => s.heading === 'Context')!.rows).toHaveLength(400)
    const huge = parseDecision(file({ content: 'x'.repeat(250_000) }), NOW, SID)
    expect(huge?.content.length).toBe(CAPS.content)
  })

  test(`a row that fits stays byte for byte, a wider one is hard-cut with a visible marker and its leading spaces (${surface})`, () => {
    for (const fits of ['| a | b |', '  | a  |   b |  ', '    code    aligned', '']) expect(wrapLine(fits, 40)).toEqual([fits])
    // Table alignment: the cut is at the width, not at a space, and nothing is lost or reordered.
    const row = '| name        | value       | note                  |'
    const cut = wrapLine(row, 20)
    expect(cut.every(l => cellWidth(l) <= 20)).toBe(true)
    expect(cut[0]).toBe('| name        | val»')
    expect(cut.slice(0, -1).every(l => l.endsWith('»'))).toBe(true)
    expect(cut.map(l => l.replace(/»$/, '')).join('')).toBe(row)
    const indented = wrapLine('    indented words that go on and on and on', 20)
    expect(indented[0]?.startsWith('    indented')).toBe(true)
    expect(indented.slice(1).every(l => l.startsWith('    '))).toBe(true)
    expect(indented.every(l => cellWidth(l) <= 20)).toBe(true)
  })

  // Fault 2: prose was cut mid-word at a hard marker ("as»" then "k for"). Prose wraps at spaces with a hang; table rows keep the hard cut.
  test(`prose wraps at spaces with no marker and a hang, and a table row keeps its hard cut (${surface})`, () => {
    const prose = "You're right. The hook offers a stash as the safe route, and it doesn't ask for git restore."
    const out = contentLines(prose, 30).rows
    expect(out.length).toBeGreaterThan(2)
    expect(out.every(l => cellWidth(l) <= 30 && !l.includes('»'))).toBe(true)
    expect(out.join(' ')).toBe(prose)
    // A bullet's continuation hangs under its text; an indented line keeps its indent.
    const bullet = contentLines('- The edit now sits in one stash entry, so nothing depends on it at all.', 30).rows
    expect(bullet[0]?.startsWith('- The')).toBe(true)
    expect(bullet.slice(1).every(l => l.startsWith('  ') && !l.startsWith('   '))).toBe(true)
    const indented = contentLines('    indented words that go on and on and on and on', 24).rows
    expect(indented.every(l => l.startsWith('    '))).toBe(true)
    // A table row and aligned columns are still hard-cut, nothing lost.
    const table = '| name        | value       | note                  |'
    const cut = contentLines(table, 20).rows
    expect(cut.slice(0, -1).every(l => l.endsWith('»'))).toBe(true)
    expect(cut.map(l => l.replace(/»$/, '')).join('')).toBe(table)
    // A long word with no space is cut, never lost.
    const url = 'https://github.com/example/sam/pull/24/files#diff-0123456789abcdef'
    const u = contentLines(url, 24).rows
    expect(u.every(l => cellWidth(l) <= 24)).toBe(true)
    expect(u.map(l => l.replace(/»$/, '')).join('')).toBe(url)
  })

  // The same long line twice ("Checking whether each of the 19 branches...") is shown once, when the file is read. Short lines, list items,
  // code and table rules may repeat: dropping them would change what the person decides on.
  test(`a repeated long line is dropped when the file is read, and lists, code and rules keep their repeats (${surface})`, () => {
    const status = 'Checking whether each of the 19 branches are already on main.'
    const content = [status, '', 'Something else.', '', status, '- done', '- done', '|---|---|', '|---|---|', '```', 'return result value', 'return result value', '```', status].join('\n')
    const d = parseDecision(file({ content }), NOW, SID)!
    const rows = contentLines(d.content, 80).rows
    expect(rows.filter(l => l === status)).toHaveLength(1)
    expect(rows.filter(l => l === '- done')).toHaveLength(2)
    expect(rows.filter(l => l === '|---|---|')).toHaveLength(2)
    expect(rows.filter(l => l === 'return result value')).toHaveLength(2)
  })

  // Review of the PR: a double space inside prose is not a table, and a wide character is not lost at 4 columns or more.
  test(`prose with a double space still wraps at spaces, and a wide word round-trips (${surface})`, () => {
    const prose = 'Done.  Next sentence here and it keeps going on for a good while longer than the pane.'
    const out = contentLines(prose, 30).rows
    expect(out.every(l => cellWidth(l) <= 30 && !l.includes('»'))).toBe(true)
    expect(out.join(' ').replace(/ +/g, ' ')).toBe(prose.replace(/ +/g, ' '))
    for (const width of [4, 5, 8, 20]) {
      const wide = contentLines('日本語のテキスト😀😀😀 日本語のテキスト😀😀😀 end', width).rows
      expect(wide.every(l => cellWidth(l) <= width)).toBe(true)
      expect(wide.map(l => l.replace(/»$/, '')).join('').replace(/ /g, '')).toBe('日本語のテキスト😀😀😀日本語のテキスト😀😀😀end')
    }
    // Two or more gaps or a leading pipe is a table (cleanText has already turned a tab into two spaces), which keeps its columns.
    for (const table of ['name      value      note that is long enough to wrap', 'a  b  c  d and more words to pass the width', '| a | b | c | and more text to pass it |']) {
      expect(contentLines(table, 20).rows.slice(0, -1).every(l => l.endsWith('»'))).toBe(true)
    }
  })

  // Second review of the PR: marker lines, fences and the floor.
  test(`dedupe: a bold repeated line is dropped, a number or flag is not a list item, and ~~~ fences and one-line fences are read right (${surface})`, () => {
    const bold = '**Status:** the build is running on the shared runner now.'
    const num = '3.5 million rows were checked in the second pass of the job.'
    const flag = '-flag is passed twice here to prove it is not a list marker.'
    const c = [bold, bold, num, num, flag, flag, '~~~', 'return the same long line of code twice here', 'return the same long line of code twice here', '~~~', '```x```', num].join('\n')
    const rows = contentLines(parseDecision(file({ content: c }), NOW, SID)!.content, 120).rows
    expect(rows.filter(l => l === bold)).toHaveLength(1)
    expect(rows.filter(l => l === num)).toHaveLength(1)
    expect(rows.filter(l => l === flag)).toHaveLength(1)
    expect(rows.filter(l => l === 'return the same long line of code twice here')).toHaveLength(2)
  })

  test(`a line inside a code fence is never re-flowed: it keeps its spacing and is hard-cut (${surface})`, () => {
    const code = '    const total = compute(alpha,  beta, gamma, delta, epsilon, zeta)'
    const rows = contentLines(['```', code, '```'].join('\n'), 30).rows
    expect(rows[1]).toBe('    const total = compute(alp»')
    expect(rows.every(l => cellWidth(l) <= 30)).toBe(true)
    expect(rows.filter(l => l.endsWith('»')).map(l => l.replace(/»$/, '')).join('').replace(/^ +/, '')).toContain('const total = compute(alp')
  })

  test(`the floor counts the more-lines row as the view draws it, and a lone question never gets a (0 more questions) row (${surface})`, () => {
    const d = mk({ content: Array.from({ length: 120 }, (_, i) => `line number ${i}`).join('\n') })
    for (const cols of [14, 20, 30, 54]) {
      expect(viewCost(decisionView(d, cols, 0), cols)).toBeLessThanOrEqual(decisionFloor(d, cols))
      for (const budget of [1, 2, 3, 4, 5]) expect(text(decisionView(d, cols, budget))).not.toMatch(/\(0 more question/)
    }
  })

  // Third review of the PR.
  test(`dedupe keeps headings, rules and box borders, and a nested or longer fence does not close early (${surface})`, () => {
    const head = '### Risks and open questions for this change'
    const rule = '+--------------------+--------------------+'
    const box = '├──────────────────────┼──────────────────────┤'
    const inner = 'return the same long line of code twice here'
    const c = [head, 'text', head, rule, 'x', rule, box, 'y', box, '````', '```js', inner, inner, '```', inner, inner, '````'].join('\n')
    const rows = contentLines(parseDecision(file({ content: c }), NOW, SID)!.content, 120).rows
    expect(rows.filter(l => l === head)).toHaveLength(2)
    expect(rows.filter(l => l === rule)).toHaveLength(2)
    expect(rows.filter(l => l === box)).toHaveLength(2)
    expect(rows.filter(l => l === inner)).toHaveLength(4)
  })

  test(`two sentence breaks typed with two spaces are prose, a task item hangs under its text and extra spaces after a bullet do not widen the hang (${surface})`, () => {
    const prose = 'Done.  Tests pass.  Next we deploy the change to the shared runner and watch the logs for a while.'
    const out = contentLines(prose, 30).rows
    expect(out.every(l => cellWidth(l) <= 30 && !l.includes('»'))).toBe(true)
    const task = contentLines('- [ ] write the long task text that has to wrap over rows', 24).rows
    expect(task[0]?.startsWith('- [ ] write')).toBe(true)
    expect(task.slice(1).every(l => l.startsWith('      ') && !l.startsWith('       '))).toBe(true)
    const spaced = contentLines('-   long item text that has to wrap over a few rows here', 24).rows
    expect(spaced.slice(1).every(l => l.startsWith('  ') && !l.startsWith('   '))).toBe(true)
  })

  test(`the Context heading is costed as the host draws it, even in a pane too narrow for it on one row (${surface})`, () => {
    const d = mk({ content: LONG })
    for (const cols of [8, 9, 12, 54]) {
      expect(viewCost(decisionView(d, cols, 0), cols)).toBe(decisionFloor(d, cols))
      expect(viewCost(decisionView(d, cols, 12), cols)).toBeLessThanOrEqual(Math.max(12, decisionFloor(d, cols)))
    }
  })

  test(`width is terminal cells: CJK and emoji count two, combining marks none, and no pair is ever split (${surface})`, () => {
    expect(cellWidth('abc')).toBe(3)
    expect(cellWidth('日本語')).toBe(6)
    expect(cellWidth('😀')).toBe(2)
    expect(cellWidth('e\u0301')).toBe(1)
    expect(cellWidth('Ａ')).toBe(2)
    for (const text of ['日本語のテキストがここにとても長く続きます', '😀'.repeat(30), 'e\u0301'.repeat(40), 'a😀b日c'.repeat(8)]) {
      for (const width of [2, 3, 5, 7, 12, 21]) {
        const rows = wrapLine(text, width)
        for (const r of rows) {
          expect(cellWidth(r)).toBeLessThanOrEqual(width)
          // No lone surrogate: every row round-trips through code points.
          expect(Array.from(r).join('')).toBe(r)
          expect(/[\ud800-\udbff](?![\udc00-\udfff])|(?<![\ud800-\udbff])[\udc00-\udfff]/.test(r)).toBe(false)
        }
        if (width >= 4) expect(rows.map(r => r.replace(/»$/, '')).join('')).toBe(text)
      }
    }
    expect(clipCells('日本語です', 7)).toBe('日本語…')
    expect(cellWidth(clipCells('日本語です', 7))).toBeLessThanOrEqual(7)
    expect(wordWrap('aaaa bbbb cccc', 9)).toEqual(['aaaa bbbb', 'cccc'])
    expect(wordWrap('日本語 日本語 日本語', 13)).toEqual(['日本語 日本語', '日本語'])
    expect(wordWrap('x'.repeat(25), 10).every(l => l.length <= 10)).toBe(true)
  })

  test(`no row is wider than the pane at any column count, narrow ones included (${surface})`, () => {
    const content = `${'word '.repeat(40)}\n| a | b |\n日本語のテキスト😀😀😀 ${'x'.repeat(100)}\n\n\n${'z'.repeat(300)}`
    const d = parseDecision(file({ content, questions: [{ header: '日本語'.repeat(40), question: 'Q '.repeat(80), options: [{ label: '😀'.repeat(60), description: 'd' }], multiSelect: true }] }), NOW, SID)!
    for (const cols of [1, 4, 6, 8, 12, 16, 23, 24, 30, 60, 80, 200]) {
      const width = Math.max(2, Math.min(cols - 4, 116))
      const view = decisionView(d, cols)
      for (const sec of view.sections) {
        for (const r of sec.rows) expect(cellWidth(r.label)).toBeLessThanOrEqual(width)
        if (sec.heading) expect(cellWidth(sec.heading)).toBeLessThanOrEqual(Math.min(80, width))
      }
      expect(checkView(view)).toEqual({ ok: true })
      // Blank runs fold to one blank row.
      expect(view.sections.at(-1)!.rows.filter(r => r.label.trim() === '').length).toBe(1)
    }
    expect(decisionView(d, 30).sections.at(-1)!.rows.length).toBeGreaterThan(decisionView(d, 200).sections.at(-1)!.rows.length)
  })

  test(`work stops at the 400-line cap, and the count is the source lines not drawn (${surface})`, () => {
    // One huge line: only 400 rows are ever built.
    const huge = contentLines('x'.repeat(190_000), 20)
    expect(huge.rows).toHaveLength(400)
    expect(huge.more).toBe(1)
    const many = contentLines(Array.from({ length: 5000 }, (_, i) => `l${i}`).join('\n'), 20)
    expect(many.rows).toHaveLength(400)
    expect(many.more).toBe(4600)
    expect(contentLines('a\n\n\nb', 20)).toMatchObject({ rows: ['a', '', 'b'], more: 0 })
  })

  test(`a file over 600000 characters is not parsed at all (${surface})`, () => {
    expect(parseDecisionFile(file({ content: 'ok' }), SID)).toBeDefined()
    expect(parseDecisionFile(file({ content: 'x'.repeat(1000), pad: 'y'.repeat(CAPS.fileChars) }), SID)).toBeUndefined()
    expect(parseDecision(file({ content: 'x'.repeat(1000), pad: 'y'.repeat(CAPS.fileChars) }), NOW, SID)).toBeUndefined()
  })

  test(`an unterminated introducer cannot delete the lines after it, and more invisible characters go (${surface})`, () => {
    const esc = '\u001b'
    for (const intro of [`${esc}]0;never closed`, `${esc}P1$r never closed`, '\u009dnever closed', '\u0090never closed']) {
      expect(cleanText(`before ${intro}\nsecond line\nthird line`, true)).toBe('before \nsecond line\nthird line')
    }
    expect(cleanText(`a${esc}[31`, true)).toBe('a')
    expect(cleanText('a\u061cb\u2028c\u2029d\ufeffe\u200bf\u200cg\u200dh', true)).toBe('abcdefgh')
    const d = parseDecision(file({ content: `x ${esc}]8;;http://evil\nkeep this line\n\u2028and this` }), NOW, SID)
    expect(d?.content).toBe('x \nkeep this line\nand this')
  })

  // The design evaluation of 2026-12-09, faults 1 and 4: the question first, the pasted context under a "Context" heading,
  // each option on a line of its own with its description at the detail column.
  test(`the view reads as the question first, then a Context section, and sends nothing (${surface})`, () => {
    const view = decisionView(parseDecision(file(), NOW, SID)!, 80)
    expect(view.title).toBe('Decision')
    expect(view.commands).toBeUndefined()
    expect(view.sections.map(s => s.heading)).toEqual(['Question (open now): Pick', 'Context'])
    expect(view.sections[0]?.rows).toEqual([
      { label: 'Which draft?' },
      { label: 'Choose one of these', status: 'info' },
      { label: '1. A' },
      { label: '  the short one' },
      { label: '2. B' },
      { label: '  the long one' },
    ])
    expect(view.sections[1]?.rows).toEqual([{ label: 'Here is the table.' }])
    expect(checkView(view)).toEqual({ ok: true })
  })

  test(`with no content there is no Context section, and a long option description wraps at the detail column (${surface})`, () => {
    const long = 'a description with many words that cannot fit on the same line as its label in a narrow pane'
    const q = { header: 'Pick', question: 'Which?', options: [{ label: 'One', description: long }], multiSelect: false }
    const view = decisionView(mk({ content: '', questions: [q] }), 54)
    expect(view.sections.map(s => s.heading)).toEqual(['Question (open now): Pick'])
    const rows = view.sections[0]!.rows.map(r => r.label)
    expect(rows.slice(2)).toEqual(['1. One', ...rows.slice(3)])
    expect(rows.slice(3).length).toBeGreaterThan(1)
    expect(rows.slice(3).every(l => l.startsWith('  ') && !l.startsWith('   ') && cellWidth(l) <= 50)).toBe(true)
    expect(rows.slice(3).map(l => l.trim()).join(' ')).toBe(long)
  })

  test(`the file name follows the writer's rule: safe ids as they are, any other hashed (${surface})`, () => {
    expect(decisionFileId(SID)).toBe(SID)
    expect(decisionFileId('')).toBe('')
    // The writer's Python pattern also matches one trailing newline, and uses the id as it is.
    expect(decisionFileId('abc\n')).toBe('abc\n')
    expect(decisionPath('/h/d', 'abc\n')).toBe('/h/d/decision/abc\n.json')
    expect(decisionFileId('a'.repeat(128) + '\n')).toBe('a'.repeat(128) + '\n')
    // Anything else is hashed: two newlines, a leading newline, an inner one, 129 characters and a newline.
    expect(decisionFileId('abc\n\n')).toBe(`h-${sha256Hex('abc\n\n').slice(0, 40)}`)
    expect(decisionFileId('\nabc')).toBe(`h-${sha256Hex('\nabc').slice(0, 40)}`)
    expect(decisionFileId('a\nb')).toBe(`h-${sha256Hex('a\nb').slice(0, 40)}`)
    expect(decisionFileId('a'.repeat(129) + '\n')).toBe(`h-${sha256Hex('a'.repeat(129) + '\n').slice(0, 40)}`)
    expect(decisionFileId('\n')).toBe(`h-${sha256Hex('\n').slice(0, 40)}`)
    expect(decisionFileId('a'.repeat(128))).toBe('a'.repeat(128))
    // Values from Python: 'h-' + hashlib.sha256(id.encode('utf-8', 'replace')).hexdigest()[:40].
    expect(decisionFileId('a'.repeat(129))).toBe('h-c12cb024a2e5551cca0e08fce8f1c5e314555cc3')
    expect(decisionFileId('has space/é😀')).toBe('h-2facfcb1e68e63ed87926cec5bb9afb3d9428736')
    expect(sha256Hex('')).toBe('e3b0c44298fc1c149afbf4c8996fb92427ae41e4649b934ca495991b7852b855')
    expect(sha256Hex('abc')).toBe('ba7816bf8f01cfea414140de5dae2223b00361a396177a9cb410ff61f20015ad')
    expect(sha256Hex('a'.repeat(200))).toBe('c2a908d98f5df987ade41b5fce213067efbcc21ef2240212a41e54b5e7c28ae5')
    expect(decisionPath('/h/.claude/marketplace-dashboard', SID)).toBe(`/h/.claude/marketplace-dashboard/decision/${SID}.json`)
    expect(decisionPath('/h/d/', SID)).toBe(`/h/d/decision/${SID}.json`)
    expect(decisionPath('', SID)).toBe('')
    expect(decisionPath('/h/d', '')).toBe('')
  })
}

// ---- the pane's row budget (0.13.1) ------------------------------------------
// While the question box is open the dialog holds the keyboard and the pane cannot be scrolled, so the
// view is fitted to the rows given. Rows are counted by the production cost function (viewCost, the
// host's own wrapping), never by a copy of it here.

const LONG = Array.from({ length: 100 }, (_, i) => `line ${i}`).join('\n')
const MORE = /^\((\d+) more lines? in the chat above/
const mk = (over: Record<string, unknown> = {}) => parseDecision(file(over), NOW, SID)!
const manyQuestions = (n: number, opts = 6) => Array.from({ length: n }, (_, i) => ({ header: `H${i}`, question: `Question number ${i}?`, options: Array.from({ length: opts }, (_, k) => ({ label: `opt${k}`, description: 'a description' })), multiSelect: false }))
const contentRows = (v: ReturnType<typeof decisionView>) => v.sections.find(s => s.heading === 'Context')?.rows ?? []
const text = (v: ReturnType<typeof decisionView>) => v.sections.flatMap(s => [s.heading ?? '', ...s.rows.flatMap(r => [r.label, r.value ?? ''])]).join('\n')

for (const surface of ['terminal', 'desktop'] as const) {
  test(`one question and a long content stays within every budget from 3 to 40, shows the start and counts what is cut (${surface})`, () => {
    const d = mk({ content: LONG })
    for (const budget of [3, 4, 6, 8, 10, 12, 20, 40]) {
      for (const cols of [50, 80]) {
        const v = decisionView(d, cols, budget)
        expect(checkView(v)).toEqual({ ok: true })
        // Never over the budget, or over the documented floor when the budget is below it.
        expect(viewCost(v, cols)).toBeLessThanOrEqual(Math.max(budget, decisionFloor(d, cols)))
        // Every question header (or its collapsed row) is still there.
        expect(text(v)).toContain('Pick')
        const rows = contentRows(v)
        // The content is cut at every budget here, so the last content row always says how many lines are cut.
        expect(rows.length).toBeGreaterThan(0)
        const m = MORE.exec(rows.at(-1)!.label)
        expect(m).not.toBeNull()
        // Counted over source lines: shown plus cut is all 100, and what is shown is the start.
        expect(rows.length - 1 + Number(m![1])).toBe(100)
        if (rows.length > 1) expect(rows[0]?.label).toBe('line 0')
      }
    }
    // More room shows more of the start.
    expect(contentRows(decisionView(d, 80, 40)).length).toBeGreaterThan(contentRows(decisionView(d, 80, 12)).length)
  })

  test(`content shorter than the room shows whole with no more-lines row, and exactly the budget fits (${surface})`, () => {
    const d = mk({ content: 'one\ntwo\nthree' })
    const whole = decisionView(d, 80)
    const need = viewCost(whole, 80)
    for (const budget of [need, need + 5, 40]) {
      const v = decisionView(d, 80, budget)
      expect(contentRows(v).map(r => r.label)).toEqual(['one', 'two', 'three'])
      expect(viewCost(v, 80)).toBeLessThanOrEqual(budget)
      expect(text(v)).not.toMatch(/more option/)
    }
    // Too little room for the options as well: they go (a row says so) before a header does, content kept whole.
    const tight = decisionView(d, 80, need - 1)
    expect(viewCost(tight, 80)).toBeLessThanOrEqual(need - 1)
    expect(text(tight)).toMatch(/more options? in the question box/)
    // A longer content is cut first and every option stays.
    const longer = mk({ content: Array.from({ length: 20 }, (_, i) => `c${i}`).join('\n') })
    const needLonger = viewCost(decisionView(longer, 80), 80)
    const cutFirst = decisionView(longer, 80, needLonger - 1)
    expect(viewCost(cutFirst, 80)).toBeLessThanOrEqual(needLonger - 1)
    expect(text(cutFirst)).not.toContain('more option')
    expect(contentRows(cutFirst).some(r => MORE.test(r.label))).toBe(true)
    // Content of exactly the room: 12 lines, budget leaves exactly 12.
    const twelve = mk({ content: Array.from({ length: 12 }, (_, i) => `c${i}`).join('\n') })
    const n12 = viewCost(decisionView(twelve, 80), 80)
    expect(contentRows(decisionView(twelve, 80, n12)).map(r => r.label)).toHaveLength(12)
    expect(contentRows(decisionView(twelve, 80, n12 - 1)).some(r => MORE.test(r.label))).toBe(true)
  })

  test(`a description that wraps at width 50 is costed by the rows the host draws (${surface})`, () => {
    const long = 'a description with many words that cannot fit on the same line as its label in a narrow pane'
    const q = { header: 'Pick', question: 'Which?', options: [{ label: 'One', description: long }, { label: 'Two', description: long }], multiSelect: false }
    const d = mk({ content: LONG, questions: [q] })
    expect(rowCost('1. One', long, 50)).toBeGreaterThan(1)
    for (const budget of [10, 12, 14, 20]) {
      const v = decisionView(d, 54, budget)
      expect(viewCost(v, 54)).toBeLessThanOrEqual(budget)
    }
  })

  test(`8 questions of 6 options never exceed 6, 10 or 20 rows, never drop a header and degrade in order (${surface})`, () => {
    const d = mk({ content: LONG, questions: manyQuestions(8) })
    for (const budget of [6, 10, 20]) {
      const v = decisionView(d, 80, budget)
      expect(checkView(v)).toEqual({ ok: true })
      expect(viewCost(v, 80)).toBeLessThanOrEqual(budget)
      // The more-lines row is kept at every budget, since the content is cut.
      expect(v.sections[0]!.rows.some(r => MORE.test(r.label)) || v.sections.some(s => s.rows.some(r => MORE.test(r.label)))).toBe(true)
    }
    // 20: options are cut, not collapsed (every header still a heading); 10: collapsed rows with a notice of the rest.
    const v20 = decisionView(d, 80, 20)
    expect(v20.sections.filter(s => s.heading && s.heading !== 'Context')).toHaveLength(0)
    // 11: status, the Context heading, the more-lines row and the 8 collapsed rows are exactly 11. 9: five rows and a notice of the other three.
    const joined11 = text(decisionView(d, 80, 11))
    expect(joined11).toMatch(/Q1 H0: Question number 0\? \(6 options in the question box\)/)
    expect(joined11).toContain('Q8 H7')
    const joined9 = text(decisionView(d, 80, 9))
    expect(joined9).toContain('(3 more questions in the question box)')
    expect(viewCost(decisionView(d, 80, 9), 80)).toBeLessThanOrEqual(9)
    // A budget that holds every collapsed row shows all 8 and no notice.
    const v14 = decisionView(mk({ content: '', questions: manyQuestions(8) }), 80, 14)
    expect(text(v14)).toContain('Q8 H7')
    expect(text(v14)).not.toMatch(/more questions/)
    // With room, options are cut evenly and the note says where they are.
    const v40 = decisionView(mk({ content: LONG, questions: manyQuestions(3) }), 80, 30)
    expect(viewCost(v40, 80)).toBeLessThanOrEqual(30)
    expect(text(v40)).toContain('in the question box)')
    expect(text(v40)).not.toContain('options in the chat above')
    expect(v40.sections.filter(s => s.heading && s.heading !== 'Context')).toHaveLength(3)
  })

  test(`the floor is the status rows, one question row, the more row and the questions notice, and a roomy pane is not shrunk (${surface})`, () => {
    const d = mk({ content: LONG })
    const floor = decisionFloor(d, 80)
    // One question: status, its one row, the Context heading and the more-lines row.
    expect(floor).toBe(4)
    expect(decisionView(d, 80, 0)).toEqual(decisionView(d, 80, floor))
    expect(decisionView(d, 80, -5)).toEqual(decisionView(d, 80, floor))
    expect(viewCost(decisionView(d, 80, floor), 80)).toBe(floor)
    // Several questions add the notice row.
    expect(decisionFloor(mk({ content: LONG, questions: manyQuestions(8) }), 80)).toBe(5)
    // Plenty of room: nothing cut.
    const roomy = decisionView(mk({ content: 'x' }), 80, 100)
    expect(text(roomy)).not.toMatch(/more (lines|option)/)
  })

  test(`8 questions at budgets 3, 4 and 5 always say how many questions are in the question box (${surface})`, () => {
    const d = mk({ content: LONG, questions: manyQuestions(8) })
    for (const budget of [3, 4, 5]) {
      const v = decisionView(d, 80, budget)
      expect(checkView(v)).toEqual({ ok: true })
      expect(viewCost(v, 80)).toBeLessThanOrEqual(Math.max(budget, decisionFloor(d, 80)))
      const all = text(v)
      expect(all).toMatch(/\((\d+) more questions in the question box\)/)
      const left = Number(/\((\d+) more questions/.exec(all)![1])
      const shown = (all.match(/^Q\d+ /gm) ?? []).length
      expect(shown).toBeGreaterThanOrEqual(1)
      expect(shown + left).toBe(8)
      expect(contentRows(v).some(r => MORE.test(r.label))).toBe(true)
    }
  })

  test(`a narrow pane wraps the status line and collapsed rows, and they are costed as drawn (${surface})`, () => {
    const d = mk({ content: LONG, questions: manyQuestions(3).map(q => ({ ...q, question: 'a rather long question that cannot fit on one line of a very narrow pane at all' })) })
    for (const cols of [24, 30, 40]) {
      for (const budget of [3, 5, 8, 12]) {
        const v = decisionView(d, cols, budget)
        expect(viewCost(v, cols)).toBeLessThanOrEqual(Math.max(budget, decisionFloor(d, cols)))
        expect(text(v)).toContain('H0')
      }
    }
    // The floor counts the wrapped status line: a narrow pane's floor is higher than a wide one's.
    expect(decisionFloor(d, 24)).toBeGreaterThan(decisionFloor(d, 80))
  })

  test(`wide, emoji and zero-width characters are costed the way the host wraps them (${surface})`, () => {
    // A table row with zero-width marks: more UTF-16 units than columns, but it fits in columns, so it is one row.
    const marks = '\u0300'.repeat(10) + '\ufe0f'.repeat(10)
    const row = `| ${'a'.repeat(50)}${marks} |`
    const content = ['| head | head |', row, '| \u4e2d\u6587 | \u2705 |', ...Array.from({ length: 30 }, (_, i) => `| r${i} | ${i} |`)].join('\n')
    const q = { header: 'Pick', question: 'Which?', options: [{ label: 'One', description: '\u4e2d\u6587\u4e2d\u6587\u4e2d\u6587\u4e2d\u6587\u4e2d\u6587\u4e2d\u6587\u4e2d\u6587\u4e2d\u6587 \u{1F600}\u{1F600}\u{1F600} a long description of the option' }, { label: 'Two', description: 'short' }], multiSelect: false }
    const d = mk({ content, questions: [q] })
    for (const cols of [40, 64, 80]) {
      for (const budget of [6, 10, 16, 25, 60]) {
        const v = decisionView(d, cols, budget)
        expect(checkView(v)).toEqual({ ok: true })
        expect(viewCost(v, cols)).toBeLessThanOrEqual(Math.max(budget, decisionFloor(d, cols)))
      }
    }
    // The host's wrap counts terminal columns since layout.ts got cell widths (T-11-16 item 5): the marked row is one
    // row of cells, so it is one row as drawn (it was counted as two while the wrap counted UTF-16 units).
    expect(rowCost(`| ${'a'.repeat(50)}${marks} |`, undefined, 66)).toBe(1)
    // A wide row is the other way: 31 CJK characters are 62 columns, two rows in a 66 column pane with its margin.
    expect(rowCost(`| ${'中'.repeat(31)} |`, undefined, 66)).toBe(2)
    // And the fitted view counts rows as drawn: it never costs less than its row count.
    const v = decisionView(d, 66, 100)
    expect(viewCost(v, 66)).toBeGreaterThanOrEqual(v.sections.reduce((n, sec) => n + (sec.heading ? 1 : 0) + sec.rows.length, 1))
  })

  test(`a 50-row paragraph in a 12-row budget shows its start and says the rest is in the chat (${surface})`, () => {
    // One source line that wraps to many rows (a long unbroken line, so it is cut by cells and not at words).
    const one = mk({ content: 'x'.repeat(76 * 50) })
    const v = decisionView(one, 80, 12)
    expect(viewCost(v, 80)).toBeLessThanOrEqual(12)
    const rows = contentRows(v)
    expect(rows.length).toBeGreaterThan(2)
    expect(rows[0]!.label.startsWith('x')).toBe(true)
    expect(MORE.exec(rows.at(-1)!.label)?.[1]).toBe('1')
  })

  test(`a line the 400-row cap stops inside counts as cut, and a tall line cut for room counts as cut too (${surface})`, () => {
    // 399 short lines then one line of 20 rows: the cap stops inside it.
    const c = Array.from({ length: 399 }, (_, i) => `s${i}`).join('\n') + '\n' + 'y'.repeat(20 * 76)
    const capped = contentLines(c, 80)
    expect(capped.rows).toHaveLength(400)
    expect(capped.fullTo).toBe(399)
    expect(capped.more).toBe(1)
    // A single tall line cut for room: shown in part, and a more-lines row still says the rest is in the chat.
    const tall = mk({ content: 'x'.repeat(76 * 50) })
    const v = decisionView(tall, 80, 12)
    expect(viewCost(v, 80)).toBeLessThanOrEqual(12)
    expect(contentRows(v).length).toBeGreaterThan(1)
    expect(MORE.exec(contentRows(v).at(-1)!.label)?.[1]).toBe('1')
    // A tall line after a short one: cut at the line boundary, so only the short line shows (documented).
    const after = decisionView(mk({ content: `short\n${'z'.repeat(76 * 50)}` }), 80, 12)
    expect(contentRows(after).map(r => r.label)[0]).toBe('short')
    expect(MORE.exec(contentRows(after).at(-1)!.label)?.[1]).toBe('1')
  })

  test(`an unknown budget behaves as before (${surface})`, () => {
    const d = mk({ content: LONG })
    expect(decisionView(d, 80, undefined)).toEqual(decisionView(d, 80))
    expect(decisionView(d, 80, Number.NaN)).toEqual(decisionView(d, 80))
    expect(decisionView(d, 80).sections.find(s => s.heading === 'Context')!.rows).toHaveLength(100)
  })
}
