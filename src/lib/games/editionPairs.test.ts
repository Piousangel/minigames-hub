import { describe, expect, it } from 'vitest'
import { gamePages } from './registry'
import { CLASSIC_BOTANICAL_PAIRS, getEditionInfo } from './editionPairs'

describe('CLASSIC_BOTANICAL_PAIRS edition differentiation', () => {
  it('defines all 7 Classic <-> Botanical pairs with valid registered slugs and mutual links', () => {
    expect(CLASSIC_BOTANICAL_PAIRS).toHaveLength(7)
    const slugSet = new Set(gamePages.map((g) => g.slug))

    for (const pair of CLASSIC_BOTANICAL_PAIRS) {
      expect(slugSet.has(pair.classicSlug), pair.classicSlug).toBe(true)
      expect(slugSet.has(pair.botanicalSlug), pair.botanicalSlug).toBe(true)

      const classicInfo = getEditionInfo(pair.classicSlug)!
      const botanicalInfo = getEditionInfo(pair.botanicalSlug)!

      expect(classicInfo.currentEdition).toBe('Classic Edition')
      expect(classicInfo.counterpartEdition).toBe('Botanical Edition')
      expect(classicInfo.counterpartSlug).toBe(pair.botanicalSlug)
      expect(classicInfo.note).not.toMatch(/trust nothing/i)

      expect(botanicalInfo.currentEdition).toBe('Botanical Edition')
      expect(botanicalInfo.counterpartEdition).toBe('Classic Edition')
      expect(botanicalInfo.counterpartSlug).toBe(pair.classicSlug)
      expect(botanicalInfo.note).not.toMatch(/trust nothing/i)
    }

    expect(getEditionInfo('snake')).toBeUndefined()
  })
})
