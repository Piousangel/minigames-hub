import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { act, render, screen, within } from '@testing-library/react'
import { renderToStaticMarkup, renderToString } from 'react-dom/server'
import { hydrateRoot } from 'react-dom/client'

let pathname = '/'
vi.mock('next/navigation', () => ({ useRouter: () => ({ push: vi.fn() }), usePathname: () => pathname }))
vi.mock('@/lib/hit', () => ({ sendHit: vi.fn() }))

import { gamePages } from '@/lib/games/registry'
import { gameMeta } from '@/lib/games/gameMeta'
import { isNew, latestSlug, NEW_WINDOW_DAYS, newSlugs } from '@/lib/newGames'
import { GARDEN_DONE_EVENT, doneKey } from '@/lib/daily/result'
import { GARDEN_SLUGS } from '@/lib/home/garden'
import { HomeHero } from './HomeHero'
import { HeroNewLink, type HeroNewGame } from './HeroNewLink'
import { SiteHeader } from '@/components/site-chrome/SiteHeader'
import { NewBadge } from '@/components/NewBadge'

// 시계를 2026-11-19 12:00 UTC로 고정(호수 No.125). toFake는 Date만 — 타이머는 진짜로 둔다.
const NOW = new Date('2026-11-19T12:00:00Z')

/** R5 완료 기록(결과 시트가 남기는 것). 말랑은 현지 날짜, 나머지는 UTC 날짜 키. */
function markDone(slug: string, value = 58) {
  const day = slug === 'slime-slide' ? localDay(NOW) : '2026-11-19'
  localStorage.setItem(doneKey(day, slug), JSON.stringify({ slug, day, primary: { label: 'points', value }, streak: 1, bloomed: true }))
}

/** 꽃담 오늘 판을 푼 기록(게임이 남기는 `best:fence-garden:daily` = { date(UTC), turns }, 턴 5 = 그날 최소 3·4 어느 쪽이든 범위 안) — 홈은 읽기만(#643). */
function markFence(date = '2026-11-19') {
  localStorage.setItem('best:fence-garden:daily', JSON.stringify({ date, turns: 5 }))
}

/** 꽃담 오늘의 정원 한 판이 끝난 R5 완료 기록(결과 무관 — fenced 0 = 턴을 다 써 못 풂). #649가 게임에서 남긴다. */
function markFenceEnded(day = '2026-11-19', fenced = 0) {
  localStorage.setItem(doneKey(day, 'fence-garden'), JSON.stringify({ slug: 'fence-garden', day, primary: { label: 'fenced', value: fenced }, streak: 1, bloomed: true }))
}

/** 테스트 환경의 현지 날짜(말랑 키는 현지 자정 기준) */
function localDay(d: Date) {
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`
}

beforeEach(() => {
  vi.useFakeTimers({ toFake: ['Date'] })
  vi.setSystemTime(NOW)
  localStorage.clear()
})
afterEach(() => {
  vi.useRealTimers()
  localStorage.clear()
})

/**
 * 노란색(sun) 면을 쓰는 요소 = bg-garden-sun 클래스 또는 인라인 #ffc933 배경.
 * 기준: '행동 색 sun(#ffc933)은 Play 하나'. 꽃 아이콘의 해바라기색(#ffd966, --garden-sunflower)은 장식 아이콘이라 세지 않는다.
 */
function sunSurfaces(root: HTMLElement) {
  return [...root.querySelectorAll<HTMLElement>('*')].filter(
    (el) => /(^|\s)bg-garden-sun(\s|$)/.test(el.getAttribute('class') ?? '') || /#ffc933|var\(--garden-sun\)/i.test(el.getAttribute('style') ?? ''),
  )
}

describe('홈 히어로(R3)', () => {
  it('H1 2단: 키워드 "Free online mini games" + 세계관 문장(둘째 구절 italic)', () => {
    render(<HomeHero />)
    const h1 = screen.getByRole('heading', { level: 1 })
    expect(h1).toHaveTextContent('Free online mini games A small garden that blooms daily.')
    expect(within(h1).getByText('that blooms daily.').tagName).toBe('EM')
  })

  it('부제의 게임 수는 gamePages에서 계산한다(D4)', () => {
    render(<HomeHero />)
    expect(screen.getByText(`${gamePages.length} and growing. No sign-up.`)).toBeInTheDocument()
  })

  it('정적 HTML(SSR) = first: 날짜 없는 마스트헤드, Fence Garden 오늘의 정원, 꽃 0/3, Play → /fence-garden(#643)', () => {
    const html = renderToStaticMarkup(<HomeHero />)
    expect(html).toContain('Today’s edition')
    expect(html).not.toContain('rel="preload"') // 썸네일이 LCP 키아트와 preload로 다투지 않는다
    expect(html).not.toMatch(/No\. \d+/)
    expect(html).toContain('data-state="first"')
    expect(html).toContain('data-pick="fence-garden"')
    expect(html).toContain('Today’s puzzle · 3 min')
    expect(html).toContain('Play today’s Fence Garden')
    expect(html).toContain('href="/fence-garden?ref=hero-today&amp;daily=1"')
    expect(html).toContain('src="/art/thumb-fence-garden-144.webp"')
    expect(html).not.toContain('Play today’s Slime Slide') // 오답 검사: 히어로에 말랑 CTA 0회
    expect(html).toContain('Today&#x27;s garden: 0 of 3 bloomed')
  })

  it('키아트: <picture> + <img fetchpriority="high"> + 크기 속성(CSS 배경 아님)', () => {
    const html = renderToStaticMarkup(<HomeHero />)
    expect(html).toMatch(/<picture><source media="\(min-width: 768px\)" srcSet="\/art\/hub-hero-desktop-4f-d3\.webp" width="1376" height="768"\/>/i)
    expect(html).toMatch(/<img[^>]*src="\/art\/hub-hero-mobile-4f-a\.webp"[^>]*srcSet="[^"]*hub-hero-mobile-4f-a-720\.webp 720w[^"]*"[^>]*width="896"[^>]*height="1200"[^>]*fetchPriority="high"[^>]*decoding="async"/i)
    expect(html).not.toMatch(/background(-image)?:\s*url/i)
  })

  it('마운트 뒤 마스트헤드 "No. 125 · Thu, Nov 19"', () => {
    render(<HomeHero />)
    expect(screen.getByTestId('hero-masthead')).toHaveTextContent('No. 125 · Thu, Nov 19')
  })

  it('first: 꽃 3칸 빈칸, 카드 = Fence Garden, 노란 버튼 하나', () => {
    const { container } = render(<HomeHero />)
    const card = screen.getByTestId('today-card')
    expect(card).toHaveAttribute('data-state', 'first')
    expect(within(card).getByLabelText("Today's garden: 0 of 3 bloomed")).toBeInTheDocument()
    expect(within(card).getByRole('heading', { level: 2 })).toHaveTextContent('Fence Garden')
    expect(screen.getByTestId('today-play')).toHaveAttribute('href', '/fence-garden?ref=hero-today&daily=1')
    expect(screen.getByTestId('today-play')).toHaveTextContent('Play today’s Fence Garden')
    expect(sunSurfaces(container)).toHaveLength(1)
  })

  it('in-progress: 말랑을 끝냈어도 꽃담 오늘 판을 안 했으면 카드는 그대로 Fence Garden, 꽃 1/3', () => {
    markDone('slime-slide')
    render(<HomeHero />)
    const card = screen.getByTestId('today-card')
    expect(card).toHaveAttribute('data-state', 'in-progress')
    expect(within(card).getByLabelText("Today's garden: 1 of 3 bloomed")).toBeInTheDocument()
    expect(within(card).getByRole('heading', { level: 2 })).toHaveTextContent('Fence Garden')
    expect(screen.getByTestId('today-play')).toHaveAttribute('href', '/fence-garden?ref=hero-today&daily=1')
  })

  it('꽃담 오늘 판을 풀었으면 정원 첫 칸: Slime Slide("Start today’s garden" — 꽃 0/3 옆에 "Next"를 쓰지 않는다), daily=1 없음', () => {
    markFence()
    const { container } = render(<HomeHero />)
    const card = screen.getByTestId('today-card')
    expect(card).toHaveAttribute('data-pick', 'slime-slide')
    expect(within(card).getByText(/^Start today’s garden · 2 min$/)).toBeInTheDocument()
    expect(within(card).queryByText(/Next in/)).toBeNull()
    expect(within(card).getByLabelText("Today's garden: 0 of 3 bloomed")).toBeInTheDocument()
    expect(within(card).getByRole('heading', { level: 2 })).toHaveTextContent('Slime Slide')
    expect(screen.getByTestId('today-play')).toHaveAttribute('href', '/slime-slide?ref=hero-today')
    expect(screen.getByTestId('today-play')).toHaveTextContent('Play today’s Slime Slide')
    expect(sunSurfaces(container)).toHaveLength(1)
  })

  it('꽃담 오늘의 정원을 못 풀고 끝냈어도(턴 소진, R5 완료 기록 fenced 0) 정원 첫 칸으로 넘어간다 — 정원 3종과 같은 정의', () => {
    markFenceEnded('2026-11-19', 0)
    render(<HomeHero />)
    expect(screen.getByTestId('today-card')).toHaveAttribute('data-pick', 'slime-slide')
    expect(screen.getByTestId('today-play')).toHaveAttribute('href', '/slime-slide?ref=hero-today')
  })

  it('세트 판만 깬 사람(오늘의 정원 기록 없음)은 카드 = Fence Garden 오늘 판(연습 판은 세지 않음)', () => {
    localStorage.setItem('best:fence-garden:set', JSON.stringify({ v: 1, cur: 1, best: [3, null, null, null, null, null, null, null, null, null, null, null] }))
    render(<HomeHero />)
    expect(screen.getByTestId('today-play')).toHaveAttribute('href', '/fence-garden?ref=hero-today&daily=1')
  })

  it('턴이 그날 범위 밖인 꽃담 기록(손댄 값)은 게임처럼 무시한다 — 카드는 Fence Garden', () => {
    localStorage.setItem('best:fence-garden:daily', JSON.stringify({ date: '2026-11-19', turns: 99 }))
    render(<HomeHero />)
    expect(screen.getByTestId('today-play')).toHaveAttribute('href', '/fence-garden?ref=hero-today&daily=1')
  })

  it('어제 꽃담 기록은 오늘 끝낸 것이 아니다 — 카드는 Fence Garden', () => {
    markFence('2026-11-18')
    render(<HomeHero />)
    expect(screen.getByTestId('today-play')).toHaveAttribute('href', '/fence-garden?ref=hero-today&daily=1')
  })

  it('꽃담 + 말랑을 끝냈으면 다음 권할 게임은 Plop Landing, 같은 칸 구조', () => {
    markFence()
    markDone('slime-slide')
    const { container } = render(<HomeHero />)
    const card = screen.getByTestId('today-card')
    expect(card).toHaveAttribute('data-state', 'in-progress')
    expect(within(card).getByLabelText("Today's garden: 1 of 3 bloomed")).toBeInTheDocument()
    expect(within(card).getByRole('heading', { level: 2 })).toHaveTextContent('Plop Landing')
    expect(within(card).getByText(/^Next in today’s garden · 1 min$/)).toBeInTheDocument()
    expect(screen.getByTestId('today-play')).toHaveAttribute('href', '/plop-landing?ref=hero-today')
    expect(screen.getByTestId('today-play')).toHaveTextContent('Play today’s Plop Landing')
    expect(sunSurfaces(container)).toHaveLength(1)
  })

  it('complete: 세 송이가 피어도 꽃담을 안 했으면 카드는 Fence Garden — 머리글은 "Bonus puzzle"(3/3 옆에 "Today’s puzzle"을 쓰지 않는다)', () => {
    markDone('slime-slide')
    markDone('plop-landing'); markDone('acorn-hop')
    render(<HomeHero />)
    const card = screen.getByTestId('today-card')
    expect(card).toHaveAttribute('data-state', 'complete')
    expect(within(card).getByText(/^Bonus puzzle · 3 min$/)).toBeInTheDocument()
    expect(within(card).queryByText(/Today’s puzzle/)).toBeNull()
    expect(screen.getByTestId('today-play')).toHaveAttribute('href', '/fence-garden?ref=hero-today&daily=1')
  })

  it('complete + 꽃담 끝냄: 세 송이 → "All three bloomed", Play는 /daily로', () => {
    markFence()
    markDone('slime-slide')
    markDone('plop-landing'); markDone('acorn-hop')
    const { container } = render(<HomeHero />)
    const card = screen.getByTestId('today-card')
    expect(card).toHaveAttribute('data-state', 'complete')
    expect(within(card).getByLabelText("Today's garden: 3 of 3 bloomed")).toBeInTheDocument()
    expect(within(card).getByRole('heading', { level: 2 })).toHaveTextContent('All three bloomed')
    expect(screen.getByTestId('today-play')).toHaveAttribute('href', '/daily?ref=hero-today')
    expect(sunSurfaces(container)).toHaveLength(1)
  })

  it('손상된 저장값이어도 카드는 first(Fence Garden)로 그려진다', () => {
    localStorage.setItem(doneKey(localDay(NOW), 'slime-slide'), '{broken')
    localStorage.setItem(doneKey('2026-11-19', 'plop-landing'), 'nope')
    localStorage.setItem('best:fence-garden:daily', '{broken')
    render(<HomeHero />)
    expect(screen.getByTestId('today-card')).toHaveAttribute('data-state', 'first')
    expect(screen.getByTestId('today-play')).toHaveAttribute('href', '/fence-garden?ref=hero-today&daily=1')
  })

  it('모든 상태의 카드 칸 구조(고정 높이 클래스)는 같다 — 높이 예약', () => {
    const shape = () =>
      [...screen.getByTestId('today-card').querySelectorAll('*')]
        .map((el) => (el.getAttribute('class') ?? '').match(/\b(h-\[?[\w.]+\]?|mt-\d)\b/g)?.join(' ') ?? '')
        .filter(Boolean)
        .join('|')
    const first = render(<HomeHero />)
    const a = shape()
    first.unmount()
    markDone('plop-landing')
    const mid = render(<HomeHero />)
    const b = shape()
    mid.unmount()
    markFence()
    const next = render(<HomeHero />)
    const n = shape()
    next.unmount()
    markDone('slime-slide')
    markDone('plop-landing'); markDone('acorn-hop')
    render(<HomeHero />)
    const c = shape()
    expect(b).toBe(a)
    expect(n).toBe(a)
    // complete는 썸네일 대신 꽃 아이콘(같은 72px 칸 안) — 칸 바깥 구조는 같다
    expect(c.replace('|h-10', '')).toBe(a)
  })
})

describe('오늘 호 카드 — 저장소 막힘·하이드레이션(#648 리뷰 ④)', () => {
  it('window.localStorage 접근이 던지는 환경: 예외 없이 카드 = Fence Garden', () => {
    const desc = Object.getOwnPropertyDescriptor(window, 'localStorage')!
    Object.defineProperty(window, 'localStorage', {
      configurable: true,
      get() {
        throw new DOMException('denied', 'SecurityError')
      },
    })
    try {
      render(<HomeHero />)
      expect(screen.getByTestId('today-card')).toHaveAttribute('data-pick', 'fence-garden')
    } finally {
      Object.defineProperty(window, 'localStorage', desc)
    }
  })

  it('꽃담을 끝낸 기록이 있어도 정적 HTML 위 하이드레이션 경고·복구 오류 0, 마운트 뒤 정원 첫 칸', async () => {
    const html = renderToString(<HomeHero />)
    expect(html).toContain('data-pick="fence-garden"') // 서버 HTML은 늘 꽃담(D2)
    markFence()
    const container = document.createElement('div')
    container.innerHTML = html
    document.body.appendChild(container)
    const recoverable: unknown[] = []
    const errors = vi.spyOn(console, 'error').mockImplementation(() => {})
    let root: ReturnType<typeof hydrateRoot> | undefined
    try {
      await act(async () => {
        root = hydrateRoot(container, <HomeHero />, { onRecoverableError: (e) => recoverable.push(e) })
      })
      expect(recoverable).toEqual([])
      expect(errors.mock.calls.filter((c) => /hydrat/i.test(String(c[0])))).toEqual([])
      expect(container.querySelector('[data-testid="today-card"]')).toHaveAttribute('data-pick', 'slime-slide')
    } finally {
      await act(async () => root?.unmount())
      errors.mockRestore()
      container.remove()
    }
  })
})

describe('데스크톱 히어로 티켓 줄(R5, R4 이월)', () => {
  const ticketSlugs = () => [0, 1, 2].map((i) => screen.getByTestId(`hero-ticket-${i}`).getAttribute('data-slug'))

  it('정적 HTML = first: Slime · Plop · Acorn(Also in today’s edition), 노란 Play(Fence Garden)와 겹치지 않는다(#643)', () => {
    const html = renderToStaticMarkup(<HomeHero />)
    expect(html).toContain('href="/slime-slide?ref=hero-ticket"')
    expect(html).toContain('href="/plop-landing?ref=hero-ticket"')
    expect(html).toContain('href="/acorn-hop?ref=hero-ticket"')
    expect(html).not.toContain('href="/fence-garden?ref=hero-ticket"')
  })

  it('first + 최근 플레이가 있어도 꽃담을 안 했으면 티켓은 정원 3종', () => {
    localStorage.setItem('recent:games', JSON.stringify(['plop-landing', '2048']))
    render(<HomeHero />)
    expect(ticketSlugs()).toEqual(['slime-slide', 'plop-landing', 'acorn-hop'])
  })

  it('꽃담을 끝낸 first(카드 = Slime) + 최근 플레이 → 세 번째 = Continue(정원 밖 최근 게임)', () => {
    markFence()
    localStorage.setItem('recent:games', JSON.stringify(['plop-landing', '2048']))
    render(<HomeHero />)
    expect(ticketSlugs()).toEqual(['plop-landing', 'acorn-hop', '2048'])
  })

  it('in-progress(카드 = Fence Garden): Slime(Bloomed · best N) · Plop · Acorn', () => {
    markDone('slime-slide', 820)
    render(<HomeHero />)
    expect(screen.getByTestId('today-play')).toHaveAttribute('href', '/fence-garden?ref=hero-today&daily=1')
    expect(ticketSlugs()).toEqual(['slime-slide', 'plop-landing', 'acorn-hop'])
    expect(screen.getByTestId('hero-ticket-status-0')).toHaveTextContent('Bloomed · best 820')
    expect(screen.getByTestId('hero-ticket-status-1')).toHaveTextContent('Unplayed')
  })

  it('꽃담 끝냄 + in-progress(카드 = Plop): 첫 티켓이 Play CTA와 같지 않다 — Slime · Acorn · Daily', () => {
    markFence()
    markDone('slime-slide', 820)
    render(<HomeHero />)
    expect(screen.getByTestId('today-play')).toHaveAttribute('href', '/plop-landing?ref=hero-today')
    expect(ticketSlugs()).toEqual(['slime-slide', 'acorn-hop', 'daily'])
    expect(screen.getByTestId('hero-ticket-status-0')).toHaveTextContent('Bloomed · best 820')
    expect(screen.getByTestId('hero-ticket-status-1')).toHaveTextContent('Unplayed')
  })

  it('complete: 세 정원 게임 모두 Bloomed, 노란 면은 여전히 하나', () => {
    markDone('slime-slide'); markDone('plop-landing', 58); markDone('acorn-hop', 31)
    const { container } = render(<HomeHero />)
    expect(ticketSlugs()).toEqual(['slime-slide', 'plop-landing', 'acorn-hop'])
    expect(screen.getByTestId('hero-ticket-status-1')).toHaveTextContent('Bloomed · best 58')
    expect(sunSurfaces(container)).toHaveLength(1)
  })
})

describe('마스트헤드 New 슬롯(#326 — 새 게임이 390 첫 화면 안에)', () => {
  // 슬롯 게임 = registry에 있는 게임 중 addedDate가 가장 늦은 것(동률이면 gameMeta에서 나중 선언)
  const expected = () => {
    const reg = new Set(gamePages.map((g) => g.slug))
    return latestSlug(Object.fromEntries(Object.entries(gameMeta).filter(([s]) => reg.has(s))))!
  }

  it('정적 HTML에 최신 게임 링크(?ref=hero-new)가 마스트헤드 줄 안에 있다 — 호수 글자(testid)와 분리', () => {
    const html = renderToStaticMarkup(<HomeHero />)
    const slug = expected()
    expect(html).toContain(`href="/${slug}?ref=hero-new"`)
    render(<HomeHero />)
    const link = screen.getByTestId('hero-new')
    expect(link).toHaveAttribute('data-slug', slug)
    expect(link).toHaveTextContent(gamePages.find((g) => g.slug === slug)!.h1)
    expect(screen.getByTestId('hero-masthead')).not.toHaveTextContent(gamePages.find((g) => g.slug === slug)!.h1)
    expect(link.parentElement).toBe(screen.getByTestId('hero-masthead').parentElement)
  })

  it('NEW 창 안이면 "New", 지나면 "Latest"(클라이언트 시계로 다시 판정)', () => {
    const added = gameMeta[expected()]!.addedDate!
    vi.setSystemTime(new Date(`${added}T12:00:00Z`))
    const { unmount } = render(<HomeHero />)
    expect(screen.getByTestId('hero-new-label')).toHaveTextContent('New')
    unmount()
    vi.setSystemTime(new Date(Date.parse(`${added}T12:00:00Z`) + (NEW_WINDOW_DAYS + 1) * 86_400_000))
    render(<HomeHero />)
    expect(screen.getByTestId('hero-new-label')).toHaveTextContent('Latest')
  })

  it('새 게임이 들어오면 자동으로 바뀐다(latestSlug 규칙) — fence-garden(12-01)보다 늦은 날짜가 이긴다', () => {
    const meta = { ...Object.fromEntries(Object.entries(gameMeta)), zz: { addedDate: '2099-01-01' } }
    expect(latestSlug(meta)).toBe('zz')
    expect(latestSlug(Object.fromEntries(Object.entries(gameMeta).filter(([s]) => s !== 'zz')))).not.toBe('zz')
  })
})

// #549(D-1209-05 ⑤): 가짜 시계 KST 4시점. #643부터 오늘 호 카드가 꽃담을 권하므로 히어로는 같은 꽃담 덮어쓰기를 New 칸에 넘기지 않는다 —
// 기간 안팎 모두 New 칸 = 기존 latestSlug, 꽃담 링크는 카드 한 곳(#648 리뷰 ②). 기간 로직 자체는 아래 HeroNewLink 두 테스트·newGames.test가 그대로 본다.
describe('New 슬롯 꽃담 기간 한정(#549, KST 12-10~16)', () => {
  const latest = () => {
    const reg = new Set(gamePages.map((g) => g.slug))
    return latestSlug(Object.fromEntries(Object.entries(gameMeta).filter(([s]) => reg.has(s))))!
  }
  const cases: [string, string, boolean][] = [
    ['12-09 23:59', '2026-12-09T23:59:00+09:00', false],
    ['12-10 00:00', '2026-12-10T00:00:00+09:00', true],
    ['12-16 23:59', '2026-12-16T23:59:00+09:00', true],
    ['12-17 00:00', '2026-12-17T00:00:00+09:00', false],
  ]
  for (const [label, iso, inside] of cases) {
    // latestSlug는 시각을 보지 않고 addedDate 최대(동률이면 나중 선언)를 고른다 — Meadow 2048(addedDate 12-27)이 들어와 clover-klondike → meadow-2048.
    it(`${label} KST(기간 ${inside ? '안' : '밖'}) → New 칸 = 기존 latestSlug(meadow-2048), 꽃담 링크는 카드 한 곳 — 정적 HTML·마운트 모두`, () => {
      vi.setSystemTime(new Date(iso))
      const slug = latest()
      expect(slug).toBe('meadow-2048')
      const html = renderToStaticMarkup(<HomeHero />)
      expect(html).toContain(`href="/${slug}?ref=hero-new"`)
      expect(html).not.toContain('href="/fence-garden?ref=hero-new"')
      expect(html.match(/href="\/fence-garden\?/g)).toHaveLength(1) // 카드 Play 하나
      render(<HomeHero />)
      const link = screen.getByTestId('hero-new')
      expect(link).toHaveAttribute('data-slug', slug)
      expect(link).toHaveAttribute('href', `/${slug}?ref=hero-new`)
      expect(link).toHaveTextContent(gamePages.find((g) => g.slug === slug)!.h1)
      expect(screen.getByTestId('today-play')).toHaveAttribute('href', '/fence-garden?ref=hero-today&daily=1')
    })
  }

  // 정적 export라 HTML은 빌드 시각 기준 — 마운트 뒤 클라이언트 시계로 다시 고른다(12-17 되돌림 배포·커밋 0).
  const game = (slug: string): HeroNewGame => ({ slug, title: gamePages.find((g) => g.slug === slug)!.h1, addedDate: gameMeta[slug]!.addedDate! })

  it('빌드가 기간 안(12-16 23:59)이어도 12-17 00:00 KST 방문이면 마운트 뒤 기존 규칙으로 돌아간다', () => {
    const builtAt = Date.parse('2026-12-16T23:59:00+09:00')
    const props = { latest: game(latest()), override: game('fence-garden'), builtAt }
    expect(renderToStaticMarkup(<HeroNewLink {...props} />)).toContain('href="/fence-garden?ref=hero-new"')
    vi.setSystemTime(new Date('2026-12-17T00:00:00+09:00'))
    render(<HeroNewLink {...props} />)
    expect(screen.getByTestId('hero-new')).toHaveAttribute('data-slug', latest())
  })

  it('빌드가 기간 전(12-09 23:59)이어도 12-10 00:00 KST 방문이면 마운트 뒤 꽃담을 가리킨다', () => {
    const builtAt = Date.parse('2026-12-09T23:59:00+09:00')
    const props = { latest: game(latest()), override: game('fence-garden'), builtAt }
    expect(renderToStaticMarkup(<HeroNewLink {...props} />)).toContain(`href="/${latest()}?ref=hero-new"`)
    vi.setSystemTime(new Date('2026-12-10T00:00:00+09:00'))
    render(<HeroNewLink {...props} />)
    expect(screen.getByTestId('hero-new')).toHaveAttribute('data-slug', 'fence-garden')
  })
})

describe('Continue 티켓 그림(#326)', () => {
  it('썸네일 아트가 있는 게임(fence-garden)은 그림, 없는 게임(2048)은 아이콘(img 없음 → 404 0)', () => {
    markFence() // 꽃담 오늘 판을 끝낸 날만 세 번째 티켓이 Continue(#643)
    localStorage.setItem('recent:games', JSON.stringify(['fence-garden']))
    const { unmount } = render(<HomeHero />)
    expect(screen.getByTestId('hero-ticket-2')).toHaveAttribute('data-slug', 'fence-garden')
    expect(screen.getByTestId('hero-ticket-thumb-2')).toHaveAttribute('src', '/art/thumb-fence-garden-144.webp')
    unmount()
    localStorage.setItem('recent:games', JSON.stringify(['2048']))
    render(<HomeHero />)
    expect(screen.getByTestId('hero-ticket-2')).toHaveAttribute('data-slug', '2048')
    expect(screen.queryByTestId('hero-ticket-thumb-2')).toBeNull()
    expect(screen.getByTestId('hero-ticket-2').querySelector('img')).toBeNull()
  })
})

describe('헤더 오늘 pill(R3 진행 상태)', () => {
  it('first: "3 free daily puzzles"(R2 문구 유지)', () => {
    render(<SiteHeader />)
    expect(screen.getByTestId('today-pill')).toHaveAccessibleName('3 free daily puzzles')
  })

  it('in-progress: "Today 2/3"', () => {
    markDone('slime-slide')
    markDone('acorn-hop')
    render(<SiteHeader />)
    const pill = screen.getByTestId('today-pill')
    expect(pill).toHaveTextContent('Today 2/3')
    expect(pill.getAttribute('aria-label')).toMatch(/^Today 2\/3/)
    expect(pill).toHaveAttribute('href', '/daily')
  })

  it('complete: "Garden full"', () => {
    markDone('slime-slide')
    markDone('acorn-hop'); markDone('plop-landing')
    render(<SiteHeader />)
    expect(screen.getByTestId('today-pill')).toHaveTextContent('Garden full')
  })

  it('다른 탭에서 기록이 생기면(storage 이벤트) pill이 따라 바뀐다', () => {
    render(<SiteHeader />)
    expect(screen.getByTestId('today-pill')).toHaveAttribute('data-state', 'first')
    act(() => {
      markDone('acorn-hop')
      window.dispatchEvent(new StorageEvent('storage'))
    })
    expect(screen.getByTestId('today-pill')).toHaveTextContent('Today 1/3')
  })

  it('같은 탭 클라이언트 이동(경로 변경) 뒤에도 pill이 다시 읽는다 — storage 이벤트 없이', async () => {
    pathname = '/'
    const { rerender } = render(<SiteHeader />)
    expect(screen.getByTestId('today-pill')).toHaveAttribute('data-state', 'first')
    markDone('plop-landing') // 게임 페이지 결과 시트가 쓴 것
    pathname = '/plop-landing'
    rerender(<SiteHeader />)
    expect(await screen.findByText('Today 1/3')).toBeInTheDocument()
  })

  it('같은 탭에서 결과 시트가 완료를 남기면(garden:done 이벤트) pill이 바로 바뀐다(R5)', () => {
    render(<SiteHeader />)
    act(() => {
      markDone('acorn-hop')
      window.dispatchEvent(new CustomEvent(GARDEN_DONE_EVENT))
    })
    expect(screen.getByTestId('today-pill')).toHaveTextContent('Today 1/3')
  })

  it('페이지를 열기만 한 기록(quest)이나 말랑 시도 기록으로는 피지 않는다(R3 약한 신호 폐기, R5)', () => {
    localStorage.setItem('quest:2026-11-19', JSON.stringify(['plop-landing', 'acorn-hop', 'slime-slide']))
    localStorage.setItem(`slime:daily2:${localDay(NOW)}`, JSON.stringify([[{ outcome: 'nest', stars: 2, score: 120, hint: false }]]))
    render(<SiteHeader />)
    expect(screen.getByTestId('today-pill')).toHaveAttribute('data-state', 'first')
  })

  it('2행 내비에 게임 페이지 숨김 표식(data-site-nav-row)이 있다', () => {
    const { container } = render(<SiteHeader />)
    expect(container.querySelector('nav[data-site-nav-row]')).not.toBeNull()
  })
})

// #655(D-1212-03): 공개 뒤 홈 노출 = New 칸 1개(기간 한정 — 21일 NEW 창이 지나면 'Latest') + NEW 뱃지·GameNav 새 게임 우선.
// 시계는 addedDate가 아니라 실제 공개일에 고정한다 — addedDate가 자리표시(12-17)로 남으면 공개 당일 NEW가 안 붙는 걸 잡는다(리뷰 #665 ①).
// 공개일 12-14는 꽃담 덮어쓰기 기간(#549, 12-10~16 KST) 안이라 이 PR만으로는 New 칸이 꽃담이고, #649(덮어쓰기를 히어로에 안 넘김) 머지 뒤
// sunflower-drop이 된다. 그래서 New 칸은 두 경우 모두 참인 12-17 00:00 KST(덮어쓰기 끝)에 본다.
// 오늘 카드(정원 3종)·티켓과 같은 게임 중복 0 — 같은 게임이 첫 화면 두 칸을 차지하면 New 칸이 신작 노출 칸 구실을 못 한다.
describe('New 칸 Sunflower Drop(#655) — 오늘 카드와 중복 0', () => {
  const RELEASE_MORNING = new Date('2026-12-14T09:00:00+09:00') // 공개 머지 예정(12-14 KST 오전)
  const OVERRIDE_END = new Date('2026-12-17T00:00:00+09:00') // #549 꽃담 덮어쓰기가 끝나는 첫 순간

  it('공개 당일 12-14 09:00 KST: sunflower-drop에 NEW 뱃지, 새 게임 목록(newSlugs → GameNav 우선) 맨 앞', () => {
    vi.setSystemTime(RELEASE_MORNING)
    expect(isNew(gameMeta['sunflower-drop']!.addedDate, RELEASE_MORNING.getTime())).toBe(true)
    expect(newSlugs(RELEASE_MORNING.getTime())[0]).toBe('sunflower-drop')
    render(<NewBadge slug="sunflower-drop" variant="garden" />)
    expect(screen.getByTestId('new-badge')).toHaveTextContent('New')
  })

  // #680: latestSlug(addedDate 최대, 시각 무관)가 Moss Isle(12-19)로 바뀌어 New 칸 slug를 고정하면 깨진다(카드 #680 PR-B) —
  // New 칸 = latestSlug(gameMeta) 파생값, Sunflower Drop은 NEW 목록(newSlugs)에 남아 있는지로 본다. 홈 NEW 2칸 UI는 범위 밖.
  // 시계 = 덮어쓰기 끝(12-17 00:00 KST)과 New 칸 게임 공개일(addedDate 00:00 UTC) 중 늦은 쪽 — 공개 전 시각에 미래 신작이 New 칸에 'Latest'로 뜨는 가짜 상황을 피한다.
  it('덮어쓰기 끝 뒤·New 칸 게임 공개일: New 칸 = latestSlug 파생값 · 라벨 New, sunflower-drop ∈ newSlugs, 오늘 카드·티켓과 중복 0', () => {
    const slug = latestSlug(gameMeta)!
    const at = new Date(Math.max(OVERRIDE_END.getTime(), Date.parse(`${gameMeta[slug]!.addedDate!}T00:00:00Z`)))
    vi.setSystemTime(at)
    expect(newSlugs(at.getTime())).toContain('sunflower-drop')
    render(<HomeHero />)
    expect(screen.getByTestId('hero-new')).toHaveAttribute('data-slug', slug)
    expect(screen.getByTestId('hero-new')).toHaveAttribute('href', `/${slug}?ref=hero-new`)
    expect(screen.getByTestId('hero-new-label')).toHaveTextContent('New')
    expect(screen.getByTestId('today-play').getAttribute('href')!.startsWith(`/${slug}`)).toBe(false)
    expect((GARDEN_SLUGS as readonly string[]).includes(slug)).toBe(false)
    for (const i of [0, 1, 2]) expect(screen.getByTestId(`hero-ticket-${i}`).getAttribute('data-slug')).not.toBe(slug)
  })

  it('NEW 창(21일)이 지나면 라벨은 Latest — 기간 한정(New 칸 게임의 addedDate 기준)', () => {
    const added = Date.parse(`${gameMeta[latestSlug(gameMeta)!]!.addedDate!}T12:00:00Z`)
    vi.setSystemTime(new Date(added + (NEW_WINDOW_DAYS + 1) * 86_400_000))
    render(<HomeHero />)
    expect(screen.getByTestId('hero-new-label')).toHaveTextContent('Latest')
  })
})

// #680(D-1214-01) + Halve It(12-26) + True Hue·Dead Level·Tile Bloom·Nectar Pour·Petal Stack·Meadow Peaks·Nonogram Bloom·Vine Link·Honeycomb Hexa·Dewdrop Pop·Bloom Cascade·Botanical Mahjong·Meadow FreeCell·Spider Bloom·Meadow Sudoku·Clover Klondike·Meadow 2048(12-27): Meadow 2048 공개 — New 칸 = latestSlug(meadow-2048), 같은 주 신작들도 NEW 목록에 남는다.
describe('New 칸 Meadow 2048 & Trilogy — 공개 당일, 오늘 카드와 중복 0', () => {
  const RELEASE = new Date('2026-12-27T10:07:00+09:00')
  it('12-27 10:07 KST: New 칸 = meadow-2048 · 라벨 New · NEW 뱃지 · newSlugs 안, clover-klondike·meadow-sudoku·spider-bloom·meadow-freecell·botanical-mahjong·bloom-cascade·dewdrop-pop·honeycomb-hexa·vine-link·nonogram-bloom·meadow-peaks·petal-stack·nectar-pour·tile-bloom·dead-level·true-hue·halve-it·moss-isle·sunflower-drop도 newSlugs 안', () => {
    vi.setSystemTime(RELEASE)
    expect(isNew(gameMeta['meadow-2048']!.addedDate, RELEASE.getTime())).toBe(true)
    expect(isNew(gameMeta['clover-klondike']!.addedDate, RELEASE.getTime())).toBe(true)
    expect(isNew(gameMeta['meadow-sudoku']!.addedDate, RELEASE.getTime())).toBe(true)
    expect(isNew(gameMeta['spider-bloom']!.addedDate, RELEASE.getTime())).toBe(true)
    expect(isNew(gameMeta['meadow-freecell']!.addedDate, RELEASE.getTime())).toBe(true)
    expect(isNew(gameMeta['botanical-mahjong']!.addedDate, RELEASE.getTime())).toBe(true)
    expect(isNew(gameMeta['bloom-cascade']!.addedDate, RELEASE.getTime())).toBe(true)
    expect(isNew(gameMeta['dewdrop-pop']!.addedDate, RELEASE.getTime())).toBe(true)
    expect(isNew(gameMeta['honeycomb-hexa']!.addedDate, RELEASE.getTime())).toBe(true)
    expect(isNew(gameMeta['vine-link']!.addedDate, RELEASE.getTime())).toBe(true)
    expect(isNew(gameMeta['nonogram-bloom']!.addedDate, RELEASE.getTime())).toBe(true)
    expect(isNew(gameMeta['meadow-peaks']!.addedDate, RELEASE.getTime())).toBe(true)
    expect(isNew(gameMeta['petal-stack']!.addedDate, RELEASE.getTime())).toBe(true)
    expect(isNew(gameMeta['nectar-pour']!.addedDate, RELEASE.getTime())).toBe(true)
    expect(isNew(gameMeta['tile-bloom']!.addedDate, RELEASE.getTime())).toBe(true)
    expect(isNew(gameMeta['dead-level']!.addedDate, RELEASE.getTime())).toBe(true)
    expect(isNew(gameMeta['true-hue']!.addedDate, RELEASE.getTime())).toBe(true)
    expect(isNew(gameMeta['halve-it']!.addedDate, RELEASE.getTime())).toBe(true)
    expect(isNew(gameMeta['moss-isle']!.addedDate, RELEASE.getTime())).toBe(true)
    expect(newSlugs(RELEASE.getTime())).toContain('meadow-2048')
    expect(newSlugs(RELEASE.getTime())).toContain('clover-klondike')
    expect(newSlugs(RELEASE.getTime())).toContain('meadow-sudoku')
    expect(newSlugs(RELEASE.getTime())).toContain('spider-bloom')
    expect(newSlugs(RELEASE.getTime())).toContain('meadow-freecell')
    expect(newSlugs(RELEASE.getTime())).toContain('botanical-mahjong')
    expect(newSlugs(RELEASE.getTime())).toContain('bloom-cascade')
    expect(newSlugs(RELEASE.getTime())).toContain('dewdrop-pop')
    expect(newSlugs(RELEASE.getTime())).toContain('honeycomb-hexa')
    expect(newSlugs(RELEASE.getTime())).toContain('vine-link')
    expect(newSlugs(RELEASE.getTime())).toContain('nonogram-bloom')
    expect(newSlugs(RELEASE.getTime())).toContain('meadow-peaks')
    expect(newSlugs(RELEASE.getTime())).toContain('petal-stack')
    expect(newSlugs(RELEASE.getTime())).toContain('nectar-pour')
    expect(newSlugs(RELEASE.getTime())).toContain('tile-bloom')
    expect(newSlugs(RELEASE.getTime())).toContain('dead-level')
    expect(newSlugs(RELEASE.getTime())).toContain('true-hue')
    expect(newSlugs(RELEASE.getTime())).toContain('halve-it')
    expect(newSlugs(RELEASE.getTime())).toContain('moss-isle')
    expect(newSlugs(RELEASE.getTime())).toContain('sunflower-drop')
    render(<HomeHero />)
    expect(screen.getByTestId('hero-new')).toHaveAttribute('data-slug', 'meadow-2048')
    expect(screen.getByTestId('hero-new')).toHaveAttribute('href', '/meadow-2048?ref=hero-new')
    expect(screen.getByTestId('hero-new-label')).toHaveTextContent('New')
    expect(screen.getByTestId('today-play').getAttribute('href')!.startsWith('/meadow-2048')).toBe(false)
    for (const i of [0, 1, 2]) expect(screen.getByTestId(`hero-ticket-${i}`).getAttribute('data-slug')).not.toBe('meadow-2048')
    render(<NewBadge slug="meadow-2048" variant="garden" />)
    expect(screen.getAllByTestId('new-badge').at(-1)).toHaveTextContent('New')
  })
})
