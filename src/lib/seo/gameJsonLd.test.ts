import { describe, expect, it } from 'vitest'
import { gamePages } from '@/lib/games/registry'
import { getGameFaq } from '@/lib/games/editorialGuides'
import { buildGameJsonLd } from './gameJsonLd'
import { siteConfig } from '@/lib/siteConfig'

describe('buildGameJsonLd', () => {
  it('produces schema-consistent VideoGame, FAQPage, and BreadcrumbList for every game without duplicates', () => {
    for (const page of gamePages) {
      const { videoGame, faqPage, breadcrumbList } = buildGameJsonLd(page)

      expect(videoGame['@type']).toBe('VideoGame')
      expect(videoGame.name).toBe(page.h1)
      expect(videoGame.url).toBe(`${siteConfig.url}/${page.slug}`)
      expect(typeof videoGame.genre).toBe('string')
      expect((videoGame.genre as string).length).toBeGreaterThan(0)
      expect(videoGame.operatingSystem).toBe('Web Browser')
      expect(videoGame.inLanguage).toBe('en')
      expect(videoGame.isAccessibleForFree).toBe(true)
      expect(videoGame.author).toEqual({
        '@type': 'Person',
        name: siteConfig.author,
        url: `${siteConfig.url}/about`,
      })
      expect(videoGame.publisher).toEqual({
        '@type': 'Organization',
        name: siteConfig.name,
        url: siteConfig.url,
      })

      expect(faqPage['@type']).toBe('FAQPage')
      const expectedFaq = getGameFaq(page)
      const mainEntity = faqPage.mainEntity as { '@type': string; name: string; acceptedAnswer: { '@type': string; text: string } }[]
      expect(mainEntity).toHaveLength(expectedFaq.length)
      for (let i = 0; i < expectedFaq.length; i++) {
        expect(mainEntity[i].name).toBe(expectedFaq[i].q)
        expect(mainEntity[i].acceptedAnswer.text).toBe(expectedFaq[i].a)
      }

      expect(breadcrumbList['@type']).toBe('BreadcrumbList')
      const items = breadcrumbList.itemListElement as { position: number; name: string; item: string }[]
      expect(items).toHaveLength(2)
      expect(items[0].item).toBe(siteConfig.url)
      expect(items[1].item).toBe(`${siteConfig.url}/${page.slug}`)
    }
  })

  it('sets accurate genre and player counts for flagship single-player and multi-player originals', () => {
    const sunflower = gamePages.find((g) => g.slug === 'sunflower-drop')!
    const turf = gamePages.find((g) => g.slug === 'garden-turf')!

    const sfLd = buildGameJsonLd(sunflower)
    expect(sfLd.videoGame.genre).toBe('Physics Tower Puzzle')
    expect(sfLd.videoGame.numberOfPlayers).toEqual({ '@type': 'QuantitativeValue', minValue: 1, maxValue: 1 })

    const turfLd = buildGameJsonLd(turf)
    expect(turfLd.videoGame.numberOfPlayers).toEqual({ '@type': 'QuantitativeValue', minValue: 1, maxValue: 2 })
  })

  it('enriches VideoGame genre and 1:1 FAQPage parity for top-8 high-search classic/puzzle slugs', () => {
    const expectedGenres: Record<string, string> = {
      '2048': 'Sliding Tile Number Puzzle',
      tetris: 'Falling Block Puzzle Arcade',
      minesweeper: 'Logic Deduction Puzzle',
      sudoku: 'Number Placement Logic Puzzle',
      solitaire: 'Klondike Card Solitaire',
      'word-search': 'Word Find Grid Puzzle',
      snake: 'Classic Grid Arcade',
      checkers: 'Two-Player Strategy Board Game',
    }
    for (const [slug, expectedGenre] of Object.entries(expectedGenres)) {
      const page = gamePages.find((g) => g.slug === slug)!
      const { videoGame, faqPage } = buildGameJsonLd(page)
      expect(videoGame.genre, slug).toBe(expectedGenre)
      expect(videoGame.operatingSystem).toBe('Web Browser')
      expect(videoGame.inLanguage).toBe('en')
      expect(videoGame.isAccessibleForFree).toBe(true)
      const mainEntity = faqPage.mainEntity as { name: string; acceptedAnswer: { text: string } }[]
      expect(mainEntity.length, slug).toBe(getGameFaq(page).length)
      expect(mainEntity.length, `${slug} should include extra FAQ`).toBeGreaterThan(page.faq.length)
    }
  })
})
