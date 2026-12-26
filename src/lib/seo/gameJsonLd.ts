import type { GamePage } from '@/lib/games/registry'
import { gameMeta } from '@/lib/games/gameMeta'
import { EDITORIAL_GUIDES, getGameFaq } from '@/lib/games/editorialGuides'
import { resolveLicensableTitle } from '@/lib/licensing/catalog'
import { ogImage } from '@/lib/og/ogImage'
import { siteConfig } from '@/lib/siteConfig'

export interface GameJsonLdBundle {
  videoGame: Record<string, unknown>
  faqPage: Record<string, unknown>
  breadcrumbList: Record<string, unknown>
}

/**
 * 게임 페이지용 VideoGame · FAQPage · BreadcrumbList JSON-LD를 단일 순수 함수로 생성한다.
 * - 기존 3개 스크립트 구조(중복 @type 0)를 유지하면서 VideoGame 스키마 필드(genre·author·publisher·
 *   operatingSystem·inLanguage·isAccessibleForFree·numberOfPlayers)를 정합 보강한다.
 * - FAQPage는 GamePageLayout과 동일한 `getGameFaq(page)`를 사용해 가시 FAQ와 100% 일치시킨다.
 */
export function buildGameJsonLd(page: GamePage): GameJsonLdBundle {
  const url = `${siteConfig.url}/${page.slug}`
  const catalogEntry = resolveLicensableTitle(page.slug)
  const editorialEntry = EDITORIAL_GUIDES[page.slug]
  const genre = catalogEntry?.genre ?? editorialEntry?.genre ?? gameMeta[page.slug]?.category ?? 'Browser Game'
  const playMode = page.playMode ?? 'SinglePlayer'
  const supportsMulti = Array.isArray(playMode) ? playMode.includes('MultiPlayer') : playMode === 'MultiPlayer'
  const faqItems = getGameFaq(page)

  const videoGame: Record<string, unknown> = {
    '@context': 'https://schema.org',
    '@type': 'VideoGame',
    name: page.h1,
    url,
    image: `${siteConfig.url}${ogImage(page.slug)[0].url}`,
    description: page.metaDescription,
    genre,
    playMode,
    applicationCategory: 'Game',
    gamePlatform: 'Web browser',
    operatingSystem: 'Web Browser',
    inLanguage: 'en',
    isAccessibleForFree: true,
    numberOfPlayers: {
      '@type': 'QuantitativeValue',
      minValue: 1,
      maxValue: supportsMulti ? 2 : 1,
    },
    author: {
      '@type': 'Person',
      name: siteConfig.author,
      url: `${siteConfig.url}/about`,
    },
    publisher: {
      '@type': 'Organization',
      name: siteConfig.name,
      url: siteConfig.url,
    },
    offers: { '@type': 'Offer', price: '0', priceCurrency: 'USD' },
  }

  const faqPage: Record<string, unknown> = {
    '@context': 'https://schema.org',
    '@type': 'FAQPage',
    mainEntity: faqItems.map(({ q, a }) => ({
      '@type': 'Question',
      name: q,
      acceptedAnswer: { '@type': 'Answer', text: a },
    })),
  }

  const breadcrumbList: Record<string, unknown> = {
    '@context': 'https://schema.org',
    '@type': 'BreadcrumbList',
    itemListElement: [
      { '@type': 'ListItem', position: 1, name: 'Home', item: siteConfig.url },
      { '@type': 'ListItem', position: 2, name: page.h1, item: url },
    ],
  }

  return { videoGame, faqPage, breadcrumbList }
}
