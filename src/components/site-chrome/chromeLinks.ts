import { gamePages } from '@/lib/games/registry'
import { ALL_GAMES_ANCHOR } from './anchors'

/**
 * 사이트 크롬(헤더·푸터) 링크 표. 컴포넌트와 테스트가 같은 표를 본다 —
 * 링크를 빼면 SiteChrome.test가 "지금 있던 링크를 잃었다"로 실패한다(R2: 내부 링크 감소 0).
 * 목적지는 지금 실제로 있는 라우트만(scripts/check-routes.mjs 대상).
 */
export type HeaderNavIcon = 'isle' | 'packet' | 'well'
export type ChromeLink = { href: string; label: string }

// chromeFocus·TODAY_PILL은 클라이언트 섬(TodayPill)도 쓰므로 registry 없는 chromeBase.ts에 둔다.
export { TODAY_PILL, chromeFocus } from './chromeBase'


// 크롬은 색인 대상(noindex 아님)으로만 보낸다(#662). 예전 Originals(/collection/original-games)·Leaderboards·푸터의
// Collections·카테고리 4는 noindex 쪽이라 모든 쪽의 크롤이 그리로 샜다(#661: 게임 쪽 내부 링크의 37%).
// 그 쪽들은 그대로 있고(slug 유지) 홈 '정원 안내판'에서 계속 링크한다. 크롬에 다시 넣지 않는다 — SiteChrome.test가 막는다.

// D12 3칸 그대로: Guides · All games (N) · 인기 게임 하나(홈 '인기 4' 큐레이션 1순위). N은 항상 계산(D4).
export const HEADER_NAV: (ChromeLink & { icon: HeaderNavIcon })[] = [
  { href: '/guides', label: 'Guides', icon: 'isle' },
  { href: `/#${ALL_GAMES_ANCHOR}`, label: `All games (${gamePages.length})`, icon: 'packet' },
  { href: '/solitaire', label: 'Solitaire', icon: 'well' },
]


// 푸터 '정원 안내판'. AdSense 필수 페이지 About·Privacy·Terms·Contact는 늘 포함한다.
export const FOOTER_GROUPS: { id: string; title: string; links: ChromeLink[]; inline?: boolean }[] = [
  {
    id: 'play',
    title: 'Play today',
    links: [
      { href: '/daily', label: 'Daily games' },
      { href: '/chess', label: 'Chess' },
      { href: '/guides', label: 'All guides' },
    ],
  },
  {
    // 대표 가이드 4(#661 측정 대표 2 + 인기 게임 공략 2) — 모든 쪽에서 링크된다
    id: 'guides',
    title: 'Strategy guides',
    links: [
      { href: '/guides/2048', label: '2048 strategy' },
      { href: '/guides/connect-four-first-player-vs-our-ai', label: 'Four in a Row odds' },
      { href: '/guides/minesweeper', label: 'Minesweeper strategy' },
      { href: '/guides/sudoku', label: 'Sudoku techniques' },
    ],
  },
  {
    id: 'site',
    title: 'About the site',
    inline: true,
    links: [
      { href: '/about', label: 'About' },
      { href: '/licensing', label: 'Licensing' },
      { href: '/privacy', label: 'Privacy' },
      { href: '/terms', label: 'Terms' },
      { href: '/contact', label: 'Contact' },
      // 구글 로그인(#418) 텍스트 링크 — 꺼진 빌드에는 없다
      // 조건을 그 자리에 그대로 써야 꺼진 빌드에서 상수로 접혀 '/account' 문자열이 번들에 남지 않는다(lazy.tsx 주석)
      ...(process.env.NEXT_PUBLIC_AUTH_ENABLED === 'true' ? [{ href: '/account', label: 'Account' }] : []),
    ],
  },
]
