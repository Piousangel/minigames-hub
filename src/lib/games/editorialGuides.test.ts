import { describe, expect, it } from 'vitest'
import { gamePages } from '@/lib/games/registry'
import { EDITORIAL_GUIDES, getDailyCrossLinks, getGameFaq } from './editorialGuides'
import { CATALOG_TITLES, licensingHrefForGame } from '@/lib/licensing/catalog'

const TOP_8_CLASSIC_SLUGS = [
  '2048',
  'tetris',
  'minesweeper',
  'sudoku',
  'solitaire',
  'word-search',
  'snake',
  'checkers',
] as const

function wordsOf(text: string): string[] {
  return text
    .toLowerCase()
    .split(/\s+/)
    .map((w) => w.replace(/^[^\p{L}\p{N}]+|[^\p{L}\p{N}]+$/gu, ''))
    .filter((w) => /[\p{L}\p{N}]/u.test(w))
}

function shingles5(ws: string[]): Set<string> {
  const out = new Set<string>()
  for (let i = 0; i + 5 <= ws.length; i++) out.add(ws.slice(i, i + 5).join(' '))
  return out
}

function jaccard(a: Set<string>, b: Set<string>): number {
  let inter = 0
  for (const x of a) if (b.has(x)) inter++
  return a.size + b.size - inter === 0 ? 0 : inter / (a.size + b.size - inter)
}

describe('EDITORIAL_GUIDES', () => {
  it('covers every live licensable hub original and maps only to real registered games', () => {
    const validSlugs = new Set(gamePages.map((g) => g.slug))
    const liveHubCatalog = CATALOG_TITLES.filter((c) => Boolean(c.demoHref))

    for (const item of liveHubCatalog) {
      expect(EDITORIAL_GUIDES[item.id], `missing editorial guide for ${item.id}`).toBeDefined()
      expect(licensingHrefForGame(item.id)).toBe(`/licensing?game=${item.id}`)
    }

    for (const slug of Object.keys(EDITORIAL_GUIDES)) {
      expect(validSlugs.has(slug), `unknown slug in EDITORIAL_GUIDES: ${slug}`).toBe(true)
    }
  })

  it('provides substantial, unique, Trust-Nothing-free editorial prose with near-zero cross-game overlap', () => {
    const entries = Object.entries(EDITORIAL_GUIDES)
    const shingleSets: [string, Set<string>][] = []

    for (const [slug, g] of entries) {
      const full = [
        g.controlsTitle,
        g.controls,
        g.mechanicsTitle,
        g.mechanics,
        g.accessibilityTitle,
        g.accessibility,
        ...(g.extraFaq ?? []).flatMap((f) => [f.q, f.a]),
      ].join(' ')

      expect(full).not.toMatch(/trust nothing/i)
      const ws = wordsOf(full)
      expect(ws.length, `${slug} editorial guide too short`).toBeGreaterThanOrEqual(150)
      shingleSets.push([slug, shingles5(ws)])

      const page = gamePages.find((p) => p.slug === slug)!
      const mergedFaq = getGameFaq(page)
      const questions = mergedFaq.map((f) => f.q.toLowerCase())
      expect(new Set(questions).size, `duplicate FAQ question in ${slug}`).toBe(questions.length)
      expect(mergedFaq.length, `${slug} should have >= 3 FAQs`).toBeGreaterThanOrEqual(3)
    }

    for (let i = 0; i < shingleSets.length; i++) {
      for (let j = i + 1; j < shingleSets.length; j++) {
        const [a, sa] = shingleSets[i]
        const [b, sb] = shingleSets[j]
        expect(jaccard(sa, sb), `editorial overlap too high between ${a} and ${b}`).toBeLessThan(0.08)
      }
    }
  })

  it('covers top-8 high-search classic/puzzle games with +180..+350 word guides, valid daily cross-links, and zero Hangul or trademarks', () => {
    const validSlugs = new Set(gamePages.map((g) => g.slug))
    const hangulRe = /[\u3131-\u318e\uac00-\ud7a3]/
    const bannedTrademarkRe = /\b(tetris|tetromino|wordle|nerdle|othello|rush hour|hasbro|nintendo|microsoft)\b/i

    for (const slug of TOP_8_CLASSIC_SLUGS) {
      const g = EDITORIAL_GUIDES[slug]
      expect(g, `missing guide for ${slug}`).toBeDefined()
      expect(typeof g.genre).toBe('string')
      expect((g.genre ?? '').length).toBeGreaterThan(4)

      const full = [
        g.controlsTitle,
        g.controls,
        g.mechanicsTitle,
        g.mechanics,
        g.accessibilityTitle,
        g.accessibility,
        ...(g.extraFaq ?? []).flatMap((f) => [f.q, f.a]),
      ].join(' ')

      const count = wordsOf(full).length
      expect(count, `${slug} word delta (${count}) should be >= 180`).toBeGreaterThanOrEqual(180)
      expect(count, `${slug} word delta (${count}) should be <= 350`).toBeLessThanOrEqual(350)
      expect(full, `${slug} contains Hangul`).not.toMatch(hangulRe)
      expect(full, `${slug} contains banned trademark`).not.toMatch(bannedTrademarkRe)
      expect(full, `${slug} contains Trust Nothing`).not.toMatch(/trust nothing/i)

      const crossLinks = getDailyCrossLinks(slug)
      expect(crossLinks.length, `${slug} should have >= 3 daily cross-links`).toBeGreaterThanOrEqual(3)
      expect(crossLinks.some((l) => l.href === '/daily'), `${slug} should link to /daily`).toBe(true)
      for (const link of crossLinks) {
        if (link.href !== '/daily') {
          const targetSlug = link.href.replace(/^\//, '')
          expect(validSlugs.has(targetSlug), `${slug} cross-link target not registered: ${link.href}`).toBe(true)
        }
        expect(`${link.label} ${link.note}`).not.toMatch(hangulRe)
        expect(`${link.label} ${link.note}`).not.toMatch(/trust nothing/i)
      }
    }
  })
})
