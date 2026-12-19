import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { act, fireEvent, render, screen, within } from '@testing-library/react'
import { renderToStaticMarkup, renderToString } from 'react-dom/server'
import { hydrateRoot } from 'react-dom/client'

vi.mock('next/navigation', () => ({ useRouter: () => ({ push: vi.fn() }), usePathname: () => '/' }))
const sendHit = vi.fn()
vi.mock('@/lib/hit', async (orig) => ({ ...(await orig<typeof import('@/lib/hit')>()), sendHit: (...a: unknown[]) => sendHit(...a) }))

import { entryTag } from '@/lib/hit'
import { HomeHero } from './HomeHero'
import { HOME_RESUME_REF, STREAK_MIN, returnView } from './TodayCard'

// 카드 822 — 재방문자 홈 첫 화면: 오늘 카드 맨 아래 칸(h-11) 안에서만 연속 일수·마지막 게임 링크.
// 시계 2026-11-19 12:00 UTC 고정(HomeHero.test와 같은 날). '어제' = 11-18.
const NOW = new Date('2026-11-19T12:00:00Z')
const Y = '2026-11-18'

/** 12-18 리텐션 점검 S2와 같은 키·형식(.work/hub-retention-1218/scripts/state.js) — 날짜만 이 테스트의 '어제'. */
function seedS2({ streak = 4, recent = ['sunflower-drop', '2048', 'snake', 'fence-garden'] }: { streak?: number; recent?: string[] } = {}) {
  localStorage.setItem('recent:games', JSON.stringify(recent))
  localStorage.setItem('site:streak', JSON.stringify({ lastDate: Y, streak, freezes: 0, maxStreak: streak }))
  localStorage.setItem('best:snake:streak', JSON.stringify({ lastDate: Y, streak: 3, freezes: 0, maxStreak: 3 }))
  localStorage.setItem('garden:streak:acorn-hop', JSON.stringify({ last: Y, n: 3 }))
}

const SEED = /toss a random seed/i

beforeEach(() => {
  vi.useFakeTimers({ toFake: ['Date'] })
  vi.setSystemTime(NOW)
  localStorage.clear()
  sendHit.mockClear()
})
afterEach(() => {
  vi.useRealTimers()
  localStorage.clear()
})

describe('returnView(순수) — 카드 822', () => {
  const titles = new Map([
    ['sunflower-drop', 'Sunflower Drop'],
    ['2048', '2048'],
    ['fence-garden', 'Fence Garden'],
  ])

  // 히어로에 이미 링크가 있는 게임(노란 Play·티켓 줄) — 첫 방문 기본 = 꽃담 + 정원 3종
  const linked = new Set(['fence-garden', 'slime-slide', 'plop-landing', 'acorn-hop'])

  it('recent가 비어 있으면 연속 기록이 있어도 null — 첫 방문 화면 그대로(0일·숫자 노출 0)', () => {
    expect(returnView([], 10, linked, titles)).toBeNull()
    expect(returnView([], 0, linked, titles)).toBeNull()
  })

  it(`연속 ${STREAK_MIN}일 이상 + 최근 게임 → 둘 다, 링크는 ?ref=${HOME_RESUME_REF}`, () => {
    expect(returnView(['sunflower-drop', '2048'], 4, linked, titles)).toEqual({
      streak: 4,
      resume: { slug: 'sunflower-drop', title: 'Sunflower Drop', href: '/sunflower-drop?ref=home-resume' },
    })
  })

  it('연속 1일 이하는 연속 줄 없음(링크만)', () => {
    for (const n of [0, 1]) expect(returnView(['2048'], n, linked, titles)).toEqual({ streak: null, resume: { slug: '2048', title: '2048', href: '/2048?ref=home-resume' } })
  })

  it('히어로에 이미 링크가 있는 게임(노란 Play·티켓 줄)은 건너뛰고 다음 최근 게임 — 같은 게임 링크 두 번 0', () => {
    expect(returnView(['fence-garden', 'plop-landing', '2048'], 3, linked, titles)?.resume?.slug).toBe('2048')
    // 카드가 정원 다음 칸으로 넘어갔으면(꽃담이 Play·티켓 어디에도 없음) 꽃담도 링크가 된다
    expect(returnView(['fence-garden', '2048'], 3, new Set(['slime-slide', 'plop-landing', 'acorn-hop']), titles)?.resume?.slug).toBe('fence-garden')
  })

  it('registry에 없는 slug(내린·비공개 게임)는 건너뛴다', () => {
    expect(returnView(['gone-game', '2048'], 0, linked, titles)?.resume?.slug).toBe('2048')
  })

  it('이어 할 게임이 없고 연속도 1일 이하면 null(지금 화면), 연속만 있으면 연속 줄만', () => {
    expect(returnView(['fence-garden'], 1, linked, titles)).toBeNull()
    expect(returnView(['gone-game'], 0, linked, titles)).toBeNull()
    expect(returnView(['fence-garden'], 5, linked, titles)).toEqual({ streak: 5, resume: null })
  })

  it(`새 유입 태그 '${HOME_RESUME_REF}'는 entryTag 20자 규칙을 통과한다(지표 '유입 태그별 사람'에 그대로 잡힌다)`, () => {
    expect(entryTag(`?ref=${HOME_RESUME_REF}`)).toBe(HOME_RESUME_REF)
    expect(HOME_RESUME_REF).not.toBe('home-continue')
  })
})

describe('홈 오늘 카드 재방문 줄 — 카드 822', () => {
  it('빈 저장소(첫 방문): 지금 화면 그대로 — random seed 링크, 재방문 줄·연속 글 0', () => {
    render(<HomeHero />)
    const card = screen.getByTestId('today-card')
    expect(within(card).getByRole('link', { name: SEED })).toBeInTheDocument()
    expect(screen.queryByTestId('today-return')).toBeNull()
    expect(card).not.toHaveTextContent(/streak/i)
  })

  it('S2(어제까지 4일 연속, 최근 Sunflower Drop): 카드 안에 "Visit streak 4 days" + "Back to Sunflower Drop"(?ref=home-resume), random seed 링크는 빠진다', () => {
    seedS2()
    render(<HomeHero />)
    const card = screen.getByTestId('today-card')
    expect(within(card).getByTestId('today-streak')).toHaveTextContent(/^Visit streak 4 days$/)
    const link = within(card).getByRole('link', { name: 'Back to Sunflower Drop' })
    expect(link).toHaveAttribute('href', '/sunflower-drop?ref=home-resume')
    expect(link).toHaveAttribute('data-testid', 'today-resume')
    expect(within(card).queryByRole('link', { name: SEED })).toBeNull()
    // 노란 Play는 그대로 하나(오늘 카드 권유는 바뀌지 않는다). 새 줄은 행동 색 sun(#ffc933)을 쓰지 않는다(불꽃 안쪽도 해바라기색)
    expect(screen.getByTestId('today-play')).toHaveAttribute('href', '/fence-garden?ref=hero-today&daily=1')
    expect(screen.getByTestId('today-return').innerHTML).not.toMatch(/#ffc933|bg-garden-sun/i)
    fireEvent.click(link)
    expect(sendHit).toHaveBeenCalledWith('sunflower-drop', 'home_resume')
  })

  it('연속 1일 재방문자: 연속 줄 없음, 마지막 게임 링크만', () => {
    seedS2({ streak: 1 })
    render(<HomeHero />)
    expect(screen.queryByTestId('today-streak')).toBeNull()
    expect(screen.getByTestId('today-resume')).toHaveAttribute('href', '/sunflower-drop?ref=home-resume')
    expect(screen.getByTestId('today-card')).not.toHaveTextContent(/streak/i)
  })

  it('끊긴 연속(마지막 방문 3일 전, 프리즈 0)은 0일 — 연속 줄 없음', () => {
    seedS2()
    localStorage.setItem('site:streak', JSON.stringify({ lastDate: '2026-11-16', streak: 9, freezes: 0, maxStreak: 9 }))
    render(<HomeHero />)
    expect(screen.queryByTestId('today-streak')).toBeNull()
    expect(screen.getByTestId('today-resume')).toBeInTheDocument()
  })

  it('recent:games가 비어 있으면 연속 기록이 있어도 지금 화면 그대로', () => {
    seedS2({ recent: [] })
    render(<HomeHero />)
    expect(screen.queryByTestId('today-return')).toBeNull()
    expect(screen.getByRole('link', { name: SEED })).toBeInTheDocument()
  })

  it('최근 게임이 노란 Play와 같은 꽃담뿐이면: 연속 줄만(같은 게임 링크 두 번 0, 좁은 폭에서 두 글이 한 줄에 안 들어가 random seed도 뺀다)', () => {
    seedS2({ recent: ['fence-garden'] })
    render(<HomeHero />)
    const card = screen.getByTestId('today-card')
    expect(within(card).getByTestId('today-streak')).toHaveTextContent('Visit streak 4 days')
    expect(within(card).queryByTestId('today-resume')).toBeNull()
    expect(within(card).queryByRole('link', { name: SEED })).toBeNull()
    expect(card.querySelectorAll('a[href^="/fence-garden"]')).toHaveLength(1)
  })

  it('데스크톱 티켓 줄에 있는 게임은 건너뛴다: 최근 = Plop(정원 티켓) → Back to 2048', () => {
    seedS2({ recent: ['plop-landing', '2048'] })
    render(<HomeHero />)
    expect(screen.getByTestId('hero-ticket-1')).toHaveAttribute('data-slug', 'plop-landing')
    expect(screen.getByTestId('today-resume')).toHaveAttribute('href', '/2048?ref=home-resume')
  })

  it('꽃담을 끝내 티켓 세 번째가 Continue 2048이면 카드 링크는 2048이 아니다(hero-ticket·home-resume가 한 게임을 나누지 않는다)', () => {
    localStorage.setItem('best:fence-garden:daily', JSON.stringify({ date: '2026-11-19', turns: 5 }))
    seedS2({ recent: ['2048', 'snake'] })
    render(<HomeHero />)
    expect(screen.getByTestId('today-card')).toHaveAttribute('data-pick', 'slime-slide')
    expect(screen.getByTestId('hero-ticket-2')).toHaveAttribute('data-slug', '2048')
    expect(screen.getByTestId('today-resume')).toHaveAttribute('href', '/snake?ref=home-resume')
    const hero = screen.getByTestId('home-hero')
    for (const slug of ['2048', 'snake', 'slime-slide']) expect(hero.querySelectorAll(`a[href^="/${slug}?"]`), slug).toHaveLength(1)
  })

  it('깨진 recent·streak 값: 예외 없이 지금 화면 그대로', () => {
    localStorage.setItem('recent:games', '{broken')
    localStorage.setItem('site:streak', 'nope')
    render(<HomeHero />)
    expect(screen.queryByTestId('today-return')).toBeNull()
    expect(screen.getByRole('link', { name: SEED })).toBeInTheDocument()
  })

  it('저장소 접근이 던지는 환경: 예외 없이 지금 화면 그대로', () => {
    const desc = Object.getOwnPropertyDescriptor(window, 'localStorage')!
    Object.defineProperty(window, 'localStorage', {
      configurable: true,
      get() {
        throw new DOMException('denied', 'SecurityError')
      },
    })
    try {
      render(<HomeHero />)
      expect(screen.queryByTestId('today-return')).toBeNull()
    } finally {
      Object.defineProperty(window, 'localStorage', desc)
    }
  })

  it('정적 HTML은 저장 상태와 무관하게 같다(첫 방문 모양) — random seed 링크, 재방문 줄·home-resume 0', () => {
    const empty = renderToStaticMarkup(<HomeHero />)
    seedS2()
    const seeded = renderToStaticMarkup(<HomeHero />)
    expect(seeded).toBe(empty)
    expect(empty).toContain('or toss a random seed')
    expect(empty).not.toContain('today-return')
    expect(empty).not.toContain(HOME_RESUME_REF)
  })

  it('카드 칸 구조(고정 높이 클래스)는 첫 방문과 같고, 바뀐 칸 안의 줄·링크도 h-11 — 카드 높이 그대로', () => {
    const shape = (root: Element) =>
      [...root.querySelectorAll(':scope > *')].map((el) => (el.getAttribute('class') ?? '').match(/\b(h-\[?[\w.]+\]?|mt-\d)\b/g)?.join(' ') ?? '').join('|')
    const first = render(<HomeHero />)
    const a = shape(screen.getByTestId('today-card'))
    first.unmount()
    seedS2()
    render(<HomeHero />)
    const card = screen.getByTestId('today-card')
    expect(shape(card)).toBe(a)
    const slot = screen.getByTestId('today-return').parentElement!
    expect(slot.className).toBe('mt-1 flex h-11 items-center justify-center')
    expect(screen.getByTestId('today-return').className).toMatch(/\bh-11\b/)
    expect(screen.getByTestId('today-resume').className).toMatch(/\bh-11\b/)
  })

  it('S2 저장소 위 하이드레이션: 경고·복구 오류 0, 마운트 뒤 같은 칸에 재방문 줄', async () => {
    const html = renderToString(<HomeHero />)
    seedS2()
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
      expect(container.querySelector('[data-testid="today-resume"]')).toHaveAttribute('href', '/sunflower-drop?ref=home-resume')
      expect(container.querySelector('[data-testid="today-streak"]')).toHaveTextContent('Visit streak 4 days')
    } finally {
      await act(async () => root?.unmount())
      errors.mockRestore()
      container.remove()
    }
  })
})
