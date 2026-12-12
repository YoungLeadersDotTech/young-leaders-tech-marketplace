import { expect, test } from 'claude-code/testing'

import { BRAND_ARROW, BRAND_LINKS, BRAND_REPO_URL, BRAND_SITE_URL, BRAND_TITLE } from '../hooks/brand'

// the owner, 2026-11-28: the title is "Marketplace Dashboard" (no slash); the site and the GitHub marketplace are
// hyperlinks of one word and the open-link arrow (top right).
test('the title fits one row at the narrowest pane and has no slash', () => {
  expect(BRAND_TITLE).toBe('Marketplace Dashboard')
  expect(BRAND_TITLE.length).toBeLessThanOrEqual(24)
  expect(BRAND_TITLE).not.toContain('/')
})

test('the footer links are one word and the arrow each, to the site and the public marketplace', () => {
  expect(BRAND_ARROW).toBe('\u2197')
  expect(BRAND_SITE_URL).toBe('https://youngleaders.tech')
  expect(BRAND_REPO_URL.startsWith('https://github.com/YoungLeadersDotTech/')).toBe(true)
  const links = [...BRAND_LINKS.matchAll(/\[([^\]]+)\]\(([^)]+)\)/g)].map(m => [m[1], m[2]])
  expect(links).toEqual([[`Website ${BRAND_ARROW}`, BRAND_SITE_URL], [`Marketplace ${BRAND_ARROW}`, BRAND_REPO_URL]])
  for (const [label] of links) expect(label?.split(' ')).toHaveLength(2)
  expect(BRAND_LINKS).not.toMatch(/[\u2014]/)
})
