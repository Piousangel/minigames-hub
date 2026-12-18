import { gamePages } from '@/lib/games/registry'
import { gameMeta } from '@/lib/games/gameMeta'
import { CARD_SLUGS, LEAD_SLUG } from '@/lib/home/lead'
import { HeroMasthead } from './HeroMasthead'
import { TodayCard, type TodayCardGame } from './TodayCard'
import { HeroTickets, type TicketGame } from './HeroTickets'
import { HeroNewLink, type HeroNewGame } from './HeroNewLink'
import { HERO_NEW_OVERRIDE, latestSlug } from '@/lib/newGames'

/** 키아트 크기(파일 실제 픽셀). width·height 속성으로 자리를 먼저 잡아 CLS 0. */
export const HERO_ART = {
  // 4친구판(오너 11-20). 모바일은 폭별 3단(600·720·896w, 28·34·54KB) — 896w 하나면 1.75x 기기(라이트하우스 모바일)도 다 받는다
  mobile: {
    src: '/art/hub-hero-mobile-4f-a.webp',
    srcSet: '/art/hub-hero-mobile-4f-a-600.webp 600w, /art/hub-hero-mobile-4f-a-720.webp 720w, /art/hub-hero-mobile-4f-a.webp 896w',
    sizes: '(min-width: 640px) 640px, 100vw',
    width: 896,
    height: 1200,
  },
  desktop: { src: '/art/hub-hero-desktop-4f-d3.webp', width: 1376, height: 768 },
} as const

/**
 * 홈 히어로(리디자인 v2 R3) — 노을 고정 하늘 + H1 2단(D1) + 마스트헤드 + 키아트(D10) + 오늘 호 카드(D2, 첫 권유 = 꽃담 오늘의 정원 #643).
 * - 하늘은 헤더 뒤까지 이어진다(섹션을 크롬 높이만큼 위로 당김, globals.css .home-hero). 헤더 크림 .86이 하늘 위에 얹힌다.
 * - 키아트는 CSS 배경이 아니라 <picture>/<img fetchpriority="high"> — LCP 후보가 HTML에서 바로 보이게(리뷰 B8).
 *   키아트는 마스코트 4친구(해씨·말랑·토리·보미)판. 넷이 그림 폭 62%를 차지해 cover로 덮지 않는다(globals.css 주석).
 *   768 미만: 모바일 전용판이 글 아래로 이어지고 위쪽을 그라데이션 div로 하늘에 녹인다.
 *   768~1023: 데스크톱판이 글 아래 전체 폭. 1024 이상: 데스크톱판을 오른쪽에 붙여 넷이 카드 오른쪽에 온다.
 *   1440 넘는 화면은 1440 틀 안에 두고 바깥은 그림 색에 맞춘 하늘 그라데이션으로 잇는다.
 * - 숫자(게임 수)는 gamePages에서 계산(D4).
 */
// 티켓 세 번째 칸 'Continue'와 오늘 카드 재방문 줄(카드 822)이 최근 게임 이름을 찾는 목록(slug·제목만, 약 4KB).
// 두 컴포넌트에 같은 배열을 넘긴다 — RSC 페이로드는 같은 객체를 한 번만 싣는다.
const ticketGames: TicketGame[] = gamePages.map((g) => ({ slug: g.slug, title: g.h1 }))
const dailyCount = gamePages.filter((g) => gameMeta[g.slug]?.daily).length
// 마스트헤드 'New' 슬롯(#326): addedDate가 가장 늦은 게임. 새 게임을 등록하면 손대지 않아도 이 자리가 바뀐다.
// registry에 없는 meta(비공개 게임)는 빼고 고른다(gameMeta 선언 순서는 유지 — 동률 규칙이 그 순서를 본다).
const registered = new Set(gamePages.map((g) => g.slug))
const newest = latestSlug(Object.fromEntries(Object.entries(gameMeta).filter(([slug]) => registered.has(slug))))
const heroGame = (slug: string | null): HeroNewGame | null => {
  const page = slug ? gamePages.find((g) => g.slug === slug) : undefined
  const addedDate = slug ? gameMeta[slug]?.addedDate : undefined
  return page && addedDate ? { slug: page.slug, title: page.h1, addedDate } : null
}
const newGame = heroGame(newest)
// #549(D-1209-05 ⑤): 12-10~16 KST에만 이 칸을 꽃담으로 덮어쓴다. 고르기는 HeroNewLink가 빌드 시각·클라이언트 시계로 한다(12-17 자동 복귀).
// #643: 오늘 호 카드가 꽃담을 첫 권유로 맡으므로, 카드와 같은 게임을 가리키는 덮어쓰기는 히어로에 넘기지 않는다 — New 칸은 latestSlug 규칙,
// 한 화면에서 같은 게임 링크가 두 번 나오지 않는다(#648 리뷰). 덮어쓰기 표·HeroNewLink 기간 로직은 그대로.
const overrideGame = HERO_NEW_OVERRIDE.slug === LEAD_SLUG ? null : heroGame(HERO_NEW_OVERRIDE.slug)

export function HomeHero() {
  // 카드가 권할 수 있는 게임: 꽃담 오늘의 정원(첫 권유, #643) + 정원 3종
  const games: TodayCardGame[] = CARD_SLUGS.map((slug) => ({
    slug,
    title: gamePages.find((g) => g.slug === slug)?.h1 ?? slug,
  }))
  return (
    <section className="home-hero" data-testid="home-hero" aria-labelledby="home-h1">
      <div className="home-hero__inner">
        <div className="home-hero__copy font-ui">
          <HeroMasthead>{newGame && <HeroNewLink latest={newGame} override={overrideGame} builtAt={Date.now()} />}</HeroMasthead>
          <h1 id="home-h1" className="mt-4 text-garden-ink lg:mt-7">
            <span className="block text-[18px] leading-6 font-semibold text-garden-ink-deep">Free online mini games</span>{' '}
            <span className="font-display mt-1 block text-[36px] leading-10 font-semibold tracking-[-0.02em] lg:mt-2 lg:text-[56px] lg:leading-[60px] lg:tracking-[-0.025em]">
              A small garden{' '}
              <em className="font-display-italic block italic">that blooms daily.</em>
            </span>
          </h1>
          <p className="mt-2 text-[16px] leading-6 text-garden-ink-deep lg:mt-4 lg:text-[18px] lg:leading-7">
            {gamePages.length} and growing. No sign-up.
          </p>
        </div>

        <div className="home-hero__art">
          <picture>
            <source media="(min-width: 768px)" srcSet={HERO_ART.desktop.src} width={HERO_ART.desktop.width} height={HERO_ART.desktop.height} />
            {/* 정적 export라 next/image 대신 <picture> 아트 디렉션·fetchpriority를 직접 제어 */}
            <img
              src={HERO_ART.mobile.src}
              srcSet={HERO_ART.mobile.srcSet}
              sizes={HERO_ART.mobile.sizes}
              width={HERO_ART.mobile.width}
              height={HERO_ART.mobile.height}
              alt="Haessi the sunflower seed, Mallang the jelly, Tori the squirrel and Bomi the bee on a floating sunflower island at sunset"
              fetchPriority="high"
              decoding="async"
              className="home-hero__img"
            />
          </picture>
          {/* 키아트 위쪽을 하늘에 녹이는 페이드(모바일). 768 이상은 그림 자체 마스크로 녹인다(globals.css) */}
          <div aria-hidden="true" className="home-hero__fade" />
        </div>

        <div className="home-hero__card">
          <TodayCard games={games} titles={ticketGames} />
        </div>

        {/* 1280 이상: 바닥 라벤더 띠 위 '오늘 호' 티켓 3장(R5, R4 이월). 그 아래 폭에선 display:none */}
        <HeroTickets games={ticketGames} dailyCount={dailyCount} />
      </div>
    </section>
  )
}
