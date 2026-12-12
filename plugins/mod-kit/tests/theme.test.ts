import { expect, test } from 'claude-code/testing'

import { MARKS, PALETTES, palette } from '../hooks/theme'

test('claude-code is the default palette and an unknown name falls back to it', () => {
  expect(palette(undefined)).toEqual(PALETTES['claude-code'])
  expect(palette('neon')).toEqual(PALETTES['claude-code'])
})

test('no palette uses an ansi: colour, which a pane refuses', () => {
  for (const p of Object.values(PALETTES)) expect(Object.values(p).some(c => c.startsWith('ansi:'))).toBe(false)
})

test('claude-code uses theme keys, which follow the person\'s own theme', () => {
  expect(palette('claude-code')).toMatchObject({ ok: 'success', fail: 'error', warn: 'warning', muted: 'subtle' })
})

// WCAG contrast of a #rrggbb colour on Dracula's own background (T-12-16 e: #6272a4 was 3.03:1).
function contrast(fg: string, bg: string): number {
  const lum = (hex: string) => {
    const [r, g, b] = [1, 3, 5].map(i => parseInt(hex.slice(i, i + 2), 16) / 255).map(c => (c <= 0.03928 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4)) as [number, number, number]
    return 0.2126 * r + 0.7152 * g + 0.0722 * b
  }
  const [hi, lo] = [lum(fg), lum(bg)].sort((a, b) => b - a) as [number, number]
  return (hi + 0.05) / (lo + 0.05)
}

test('Dracula muted text reads at 4.5:1 or better on its own background', () => {
  expect(PALETTES.dracula.muted).toBe('#9aa5ce')
  expect(contrast(PALETTES.dracula.muted, '#282a36')).toBeGreaterThanOrEqual(4.5)
  // Still quieter than body text, so muted keeps its meaning.
  expect(contrast(PALETTES.dracula.muted, '#282a36')).toBeLessThan(contrast(PALETTES.dracula.text, '#282a36'))
})

test('every palette paints every role, and every level has a mark', () => {
  for (const p of Object.values(PALETTES)) expect(Object.keys(p).sort()).toEqual(['command', 'fail', 'heading', 'info', 'muted', 'ok', 'text', 'warn'])
  expect(Object.keys(MARKS).sort()).toEqual(['fail', 'info', 'ok', 'warn'])
})
