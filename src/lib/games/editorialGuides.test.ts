import { describe, expect, it } from 'vitest'
import { gamePages } from '@/lib/games/registry'
import { EDITORIAL_GUIDES, getGameFaq } from './editorialGuides'
import { CATALOG_TITLES, licensingHrefForGame } from '@/lib/licensing/catalog'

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
})
