import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { render, screen } from '@testing-library/react'
import { DailyDock } from './DailyDock'
import { GameNavProvider } from '@/components/GameNav'
import { RecordPlay } from '@/components/RecordPlay'

vi.mock('@/lib/hit', () => ({ sendHit: () => {}, visitorId: () => 'v' }))

describe('DailyDock', () => {
  beforeEach(() => {
    localStorage.clear()
    sessionStorage.clear()
  })

  it("includes tomorrow's spotlight teaser below the daily progress", () => {
    render(
      <GameNavProvider slug="snake">
        <DailyDock />
      </GameNavProvider>,
    )
    expect(screen.getByTestId('daily-dock')).toBeInTheDocument()
    expect(screen.getByTestId('daily-dock')).toContainElement(screen.getByTestId('spotlight-teaser'))
  })
})

// 카드 821: 글이 실제 규칙을 말한다(규칙·저장은 그대로). 고정 시계(2026-12-18)로 라이브 실측 1·3·4를 다시 돈다.
describe('DailyDock — 카드 821 문구·이름표·카운트다운', () => {
  const prevTZ = process.env.TZ
  beforeEach(() => {
    localStorage.clear()
    sessionStorage.clear()
  })
  afterEach(() => {
    vi.useRealTimers()
    if (prevTZ === undefined) delete process.env.TZ
    else process.env.TZ = prevTZ
  })

  const at = (iso: string, tz?: string) => {
    if (tz) process.env.TZ = tz
    vi.useFakeTimers({ toFake: ['Date'] })
    vi.setSystemTime(new Date(iso))
  }
  const dockAt = (slug: string) => {
    render(
      <GameNavProvider slug={slug}>
        <RecordPlay slug={slug} />
        <DailyDock />
      </GameNavProvider>,
    )
    return screen.getByTestId('daily-dock')
  }
  const labelOf = (testId: string) => screen.getByTestId(testId).previousElementSibling?.textContent

  it('실측 1: 어제 4일 → /2048을 열기만 함 → "Visit streak 5", 여는 것만으로 셌다고 말한다', () => {
    at('2026-12-18T04:20:00Z')
    localStorage.setItem('site:streak', JSON.stringify({ lastDate: '2026-12-17', streak: 4, freezes: 0, maxStreak: 4 }))
    const dock = dockAt('2048')
    expect(screen.getByTestId('dock-streak').textContent).toBe('5')
    expect(labelOf('dock-streak')).toBe('Visit streak')
    expect(dock).toHaveTextContent('Opening a game counts as today’s visit — your visit streak is safe.')
    // 옛 문구(데일리를 해야 이어진다고 읽힘)로 되돌리면 실패
    expect(dock.textContent).not.toMatch(/Streak safe for today|Play a daily game today/)
    // 게임별 결과 시트의 이름('days in a row')을 쓰지 않는다
    expect(dock.textContent).not.toMatch(/in a row/)
  })

  it('실측 4: 오늘 연 게임 수는 "Daily Three"(결과 넛지와 같은 업적 이름, D-1209-06 ③) — 머리 pill의 "Today x/3"(정원)과 다른 이름', () => {
    at('2026-12-18T04:20:00Z')
    dockAt('acorn-hop')
    expect(screen.getByTestId('dock-quest').textContent).toBe('1/3')
    expect(labelOf('dock-quest')).toBe('Daily Three')
  })

  it('방문하지 않은 날 문구: 아무 게임이나 열면 이어진다', () => {
    at('2026-12-18T04:20:00Z')
    localStorage.setItem('site:streak', JSON.stringify({ lastDate: '2026-12-17', streak: 2 }))
    render(
      <GameNavProvider slug="snake">
        <DailyDock />
      </GameNavProvider>,
    )
    expect(screen.getByTestId('daily-dock')).toHaveTextContent('Open any game today to keep your visit streak.')
  })

  it('Daily Three를 채운 날 문구', () => {
    at('2026-12-18T04:20:00Z')
    localStorage.setItem('quest:2026-12-18', JSON.stringify(['a', 'b']))
    dockAt('snake')
    expect(screen.getByTestId('daily-dock')).toHaveTextContent('Daily Three done — 3 different games today.')
  })

  // 실측 3: 말랑 쪽 'Next daily'가 말랑의 실제 다음 판(현지 자정)을 센다. 다른 게임 쪽은 UTC 자정 그대로.
  it.each([
    ['Asia/Seoul 23:30 KST', '2026-12-18T14:30:00Z', 'Asia/Seoul', '00:30:00', '09:30:00'],
    ['Asia/Seoul 00:30 KST', '2026-12-18T15:30:00Z', 'Asia/Seoul', '23:30:00', '08:30:00'],
    ['America/Los_Angeles 17:00 PST', '2026-12-19T01:00:00Z', 'America/Los_Angeles', '07:00:00', '23:00:00'],
  ])('실측 3 %s: 말랑 쪽 = 현지 자정까지, 다른 게임 쪽 = UTC 자정까지', (_label, iso, tz, slime, other) => {
    at(iso, tz)
    const { unmount } = render(
      <GameNavProvider slug="slime-slide">
        <DailyDock />
      </GameNavProvider>,
    )
    expect(screen.getByTestId('dock-countdown').textContent).toBe(slime)
    unmount()
    render(
      <GameNavProvider slug="snake">
        <DailyDock />
      </GameNavProvider>,
    )
    expect(screen.getByTestId('dock-countdown').textContent).toBe(other)
  })
})
