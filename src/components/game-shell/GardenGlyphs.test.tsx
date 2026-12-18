import { describe, it, expect, beforeEach, afterEach, vi } from 'vitest'
import { render, screen, waitFor } from '@testing-library/react'
import { GameOverlay } from './GameOverlay'
import { GameNavProvider } from '@/components/GameNav'
import { NextRail } from '@/components/NextRail'
import { DailyDock } from '@/components/DailyDock'
import { GardenGlyph, GARDEN_GLYPH_NAMES } from '@/components/icons/GardenGlyph'
import { todayUTC } from '@/lib/dailyDate'

/**
 * #291 공용 결과 덮개 정원화: 덮개·점수 칸·다음 게임 레일·Daily 안내가 모든 게임에 공유되므로
 * ① 글자에 이모지·▶·→·★ 글리프가 0개 ② 아이콘은 aria-hidden SVG ③ 접근성 이름·링크 동작은 그대로인지 함께 본다.
 */
const PICTO = /[\p{Extended_Pictographic}▶►→★✓]/u

vi.mock('@/lib/hit', async (orig) => ({ ...(await orig<typeof import('@/lib/hit')>()), sendHit: vi.fn() }))

function overlay(run: number) {
  sessionStorage.setItem('run:count', String(run))
  return render(
    <GameNavProvider slug="snake">
      <GameOverlay show variant="lose" title="Game over" testId="game-over" tone="cozy" />
      <NextRail />
    </GameNavProvider>,
  )
}

describe('GardenGlyph 세트', () => {
  it('모든 글리프가 장식 SVG(aria-hidden·focusable=false)이고 sm·md 두 판이 그려진다', () => {
    for (const name of GARDEN_GLYPH_NAMES) {
      for (const size of ['sm', 'md'] as const) {
        const { container, unmount } = render(<GardenGlyph name={name} size={size} />)
        const svg = container.querySelector('svg')!
        expect(svg.getAttribute('aria-hidden')).toBe('true')
        expect(svg.getAttribute('focusable')).toBe('false')
        expect(svg.getAttribute('data-glyph')).toBe(name)
        expect(svg.childElementCount).toBeGreaterThan(0)
        unmount()
      }
    }
  })

  it('단순판(sm)은 디테일판(md)보다 도형이 많지 않다', () => {
    const count = (size: 'sm' | 'md', name: (typeof GARDEN_GLYPH_NAMES)[number]) => {
      const { container, unmount } = render(<GardenGlyph name={name} size={size} />)
      const n = container.querySelectorAll('svg *').length
      unmount()
      return n
    }
    for (const name of GARDEN_GLYPH_NAMES) expect(count('sm', name)).toBeLessThanOrEqual(count('md', name))
  })
})

describe('결과 덮개 — 이모지 0·접근성 이름 유지 (#291)', () => {
  beforeEach(() => {
    // 고정 시계: 첫 칸 '오늘 판' 후보가 날짜로 바뀐다(Sprout Sums는 12-05부터). 실제 시계로는 12-05부터 깨졌다.
    vi.useFakeTimers({ toFake: ['Date'] })
    vi.setSystemTime(new Date('2026-12-07T12:00:00Z'))
    sessionStorage.clear()
    localStorage.clear()
    // 기존 2장 레일·Next 링크를 본다: 데일리 5종(12-05부터 Sprout Sums 포함) 오늘 판을 끝낸 상태(#392 첫 칸 '오늘 판'은 NextRail.test에서)
    const d = todayUTC()
    localStorage.setItem('best:unblock:daily', JSON.stringify({ date: d, moves: 9 }))
    localStorage.setItem('best:snake:daily', JSON.stringify({ date: d, score: 3 }))
    for (const slug of ['acorn-hop', 'plop-landing']) {
      localStorage.setItem(`garden:done:${d}:${slug}`, JSON.stringify({ slug, day: d, primary: { label: 'x', value: 1 }, streak: 1, bloomed: true }))
    }
    localStorage.setItem('sprout-sums:daily:v1', JSON.stringify({ date: d, found: [], tries: ['w', 'w', 'w'], done: true, won: false, startMs: 1, endMs: 2 }))
  })
  afterEach(() => {
    vi.useRealTimers()
  })

  it('Game Trio 넛지(카드 821, 옛 Daily Three) + Next + 리더보드 + 점수 칸: 글자에 이모지·글리프 0, 아이콘은 정원 SVG', async () => {
    localStorage.setItem(`quest:${todayUTC()}`, JSON.stringify(['tetris']))
    localStorage.setItem('best:snake', '12')
    localStorage.setItem('lb:name', 'Bo')
    overlay(0)
    const over = screen.getByTestId('game-over')
    const hint = await screen.findByTestId('overlay-goal-hint')
    expect(hint).toHaveTextContent(/more games? for Game Trio — one more\?/)
    expect(hint.querySelector('svg[data-glyph="calendar"]')).not.toBeNull()
    await screen.findByTestId('overlay-submit')
    expect(over.textContent).not.toMatch(PICTO)
    // 아이콘이 이름에 끼지 않는다 — 링크·버튼 이름은 글자 그대로
    const next = screen.getByRole('link', { name: /^Next: .+/ })
    expect(next).toBe(screen.getByTestId('overlay-next-game'))
    expect(next.getAttribute('href')).toMatch(/^\/[a-z0-9-]+\?ref=next$/)
    expect(next.querySelector('svg[data-glyph="next"]')).not.toBeNull()
    expect(next.className).toMatch(/\bmin-h-11\b/) // 44px
    expect(next.className).toMatch(/focus-visible:ring-2/)
    expect(screen.getByRole('link', { name: "See this week's leaderboard" })).toHaveAttribute('href', '#leaderboard')
    expect(screen.getByRole('button', { name: 'Submit 12 as Bo' })).toHaveClass('min-h-11')
    for (const svg of over.querySelectorAll('svg')) expect(svg.getAttribute('aria-hidden')).toBe('true')
  })

  it('RUN 마일스톤(25판째, 가까운 목표 없음): 불꽃·찻잔 글리프, 글자는 이모지 없이', () => {
    localStorage.setItem(`quest:${todayUTC()}`, JSON.stringify(['a', 'b', 'c'])) // Game Trio 달성
    localStorage.setItem('played:all', JSON.stringify(Array.from({ length: 30 }, (_, i) => `g${i}`))) // Explorer 달성
    overlay(24) // provider가 25로 올린다(RUN 마일스톤), Marathon은 이미 달성
    const over = screen.getByTestId('game-over')
    expect(screen.getByTestId('overlay-run')).toHaveTextContent('25-game run! Keep it going —')
    expect(screen.getByTestId('overlay-run').querySelector('svg[data-glyph="flame"]')).not.toBeNull()
    expect(screen.getByRole('link', { name: 'On a roll — support the site?' })).toBeInTheDocument()
    expect(over.textContent).not.toMatch(PICTO)
  })

  it('다음 게임 레일: 카드 글자에 이모지·★ 없음, 이름(aria-label)은 그대로', () => {
    overlay(0)
    const rail = screen.getByTestId('next-rail')
    expect(rail.textContent).not.toMatch(PICTO)
    for (const card of [screen.getByTestId('next-rail-same'), screen.getByTestId('next-rail-diff')]) {
      expect(card.getAttribute('href')).toMatch(/\?ref=next$/)
      expect(card.getAttribute('aria-label')).toMatch(/\S/)
      expect(card.querySelector('svg[aria-hidden="true"]')).not.toBeNull()
    }
  })
})

describe('DailyDock — 이모지 0 (#291)', () => {
  beforeEach(() => localStorage.clear())

  it('마일스톤·프리즈: 꽃·눈송이 글리프, 프리즈 수는 스크린리더 글자로', async () => {
    localStorage.setItem('site:streak', JSON.stringify({ lastDate: todayUTC(), streak: 7, freezes: 1 }))
    render(<DailyDock />)
    const dock = await screen.findByTestId('daily-dock')
    expect(dock).toHaveTextContent('7-day visit streak! Open any game tomorrow to keep it going.')
    expect(dock).toHaveTextContent('Streak freezes: 1')
    expect(dock.querySelector('svg[data-glyph="bloom"]')).not.toBeNull()
    expect(dock.textContent).not.toMatch(PICTO)
  })

  it('오늘 데일리 링크: → 대신 꺾쇠 SVG, 이름은 글자 그대로', async () => {
    render(<DailyDock />)
    await waitFor(() => expect(screen.getByTestId('daily-dock')).toBeInTheDocument())
    const link = screen.getByRole('link', { name: "See today's daily games" })
    expect(link).toHaveAttribute('href', '/daily')
    expect(link.querySelector('svg[data-glyph="chevron"]')).not.toBeNull()
    expect(screen.getByTestId('daily-dock').textContent).not.toMatch(PICTO)
  })
})
