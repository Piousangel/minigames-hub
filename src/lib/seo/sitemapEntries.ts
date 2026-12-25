import { gamePages } from '@/lib/games/registry'
import { COLLECTION_SLUGS } from '@/lib/games/collections'
import { siteConfig } from '@/lib/siteConfig'
import { allContent } from '@/content'

/**
 * 사이트맵 색인 대상 URL 목록(순수 — git·fs를 부르지 않는다). sitemap XML 라우트와 llms.txt가 같은 목록을 쓴다.
 * lastmod는 여기서 정하지 않고 `rule`만 적는다 — 빌드 때 gitLastmod.ts가 git 이력으로 날짜를 푼다.
 *
 * 규칙(빌드 날짜로 전부 덮지 않는다 — 공용 틀·레이아웃 변경은 콘텐츠 변경으로 치지 않는다):
 * - game: registry.ts의 그 slug 항목 + gameIntros.ts의 그 slug 문단 + 그 게임 컴포넌트와 그 게임 전용 모듈이 마지막으로 바뀐 날
 * - paths: 그 페이지 자신의 파일(·그 페이지가 보여 주는 데이터 파일)이 마지막으로 바뀐 날
 * - paths + of: 위 + 그 페이지가 나열하는 묶음(가이드 목록 등) 중 가장 최근
 */
export type SitemapGroup = 'pages' | 'games' | 'guides'

export type LastmodRule =
  | { kind: 'game'; slug: string; game: string }
  | { kind: 'paths'; paths: string[]; of?: SitemapGroup }

export interface SitemapEntry {
  url: string
  group: SitemapGroup
  rule: LastmodRule
  changeFrequency: 'daily' | 'weekly' | 'monthly'
  priority: number
}

/** 하위 사이트맵 파일 이름(사이트 루트). /sitemap.xml은 이 셋을 가리키는 sitemap index다. */
export const SITEMAP_FILES: Record<SitemapGroup, string> = {
  pages: 'sitemap-pages.xml',
  games: 'sitemap-games.xml',
  guides: 'sitemap-guides.xml',
}

const page = (
  path: string,
  paths: string[],
  changeFrequency: SitemapEntry['changeFrequency'],
  priority: number,
  of?: SitemapGroup,
): SitemapEntry => ({
  url: `${siteConfig.url}${path}`,
  group: 'pages',
  rule: { kind: 'paths', paths, ...(of ? { of } : {}) },
  changeFrequency,
  priority,
})

/**
 * 얇은 목록/허브 페이지 — siteConfig.thinPagesNoindex가 켜져 있으면(AdSense 심사 기간)
 * 해당 페이지들이 robots noindex이므로 sitemap에서도 뺀다. 플래그를 false로 돌리면 복구.
 */
export function thinListPages(): SitemapEntry[] {
  // 게임을 나열하는 허브라 registry(문구)·gameMeta(분류·아이콘)도 근거
  const games = ['src/lib/games/registry.ts', 'src/lib/games/gameMeta.ts']
  const collections = 'src/lib/games/collections.ts'
  return [
    page('/collections', ['src/app/collections/', collections, ...games], 'weekly', 0.6),
    page('/unblocked', ['src/app/unblocked/', ...games], 'weekly', 0.7),
    page('/leaderboards', ['src/app/leaderboards/', ...games], 'daily', 0.7),
    ...['puzzle', 'arcade', 'classic', 'skill'].map((c) => page(`/category/${c}`, ['src/app/category/', ...games], 'weekly', 0.7)),
    ...COLLECTION_SLUGS.map((c) => page(`/collection/${c}`, ['src/app/collection/', collections, ...games], 'weekly', 0.6)),
  ]
}

export function sitemapEntries(): SitemapEntry[] {
  return [
    // 홈: 자기 화면 + 홈이 그리는 게임 카드 데이터(registry 문구·gameMeta 아이콘/분류)
    page(
      '',
      [
        'src/app/page.tsx',
        'src/components/home/',
        'src/lib/home/',
        'src/components/GameBrowser.tsx',
        'src/components/SpotlightReveal.tsx',
        'src/lib/games/registry.ts',
        'src/lib/games/gameMeta.ts',
      ],
      'daily',
      1,
    ),
    // /daily: 자기 화면 + 그리는 허브 틀·카운트다운 + 데일리 게임 목록 데이터
    page(
      '/daily',
      ['src/app/daily/', 'src/components/garden-hub/', 'src/components/DailyCountdown.tsx', 'src/lib/games/registry.ts', 'src/lib/games/gameMeta.ts'],
      'daily',
      0.8,
    ),
    page('/guides', ['src/app/guides/page.tsx'], 'weekly', 0.8, 'guides'),
    ...allContent().map(
      (c): SitemapEntry => ({
        url: `${siteConfig.url}/guides/${c.entry.slug}`,
        group: 'guides',
        rule: { kind: 'paths', paths: [`src/content/${c.type === 'guide' ? 'guides' : 'articles'}/${c.entry.slug}.ts`] },
        changeFrequency: 'monthly',
        priority: 0.7,
      }),
    ),
    ...(siteConfig.thinPagesNoindex ? [] : thinListPages()),
    ...gamePages.map(
      (g): SitemapEntry => ({
        url: `${siteConfig.url}/${g.slug}`,
        group: 'games',
        rule: { kind: 'game', slug: g.slug, game: g.game },
        changeFrequency: 'weekly',
        priority: 0.8,
      }),
    ),
    page('/licensing', ['src/app/licensing/', 'src/components/licensing/', 'src/lib/licensing/'], 'monthly', 0.6),
    ...(['about', 'privacy', 'terms', 'contact'] as const).map((p) => page(`/${p}`, [`src/app/${p}/`], 'monthly', 0.3)),
  ]
}
