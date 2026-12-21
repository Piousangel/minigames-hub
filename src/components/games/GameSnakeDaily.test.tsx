import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { act, fireEvent, render, screen } from '@testing-library/react'

vi.mock('@/lib/hit', () => ({ sendHit: vi.fn() }))

import { GameSnake } from './GameSnake'
import { dailyShareText } from '@/lib/games/snake/daily'

const KEY = 'best:snake'
const DAILY = 'best:snake:daily'
const STREAK = 'best:snake:streak'

/** 오른쪽으로 출발해 벽에 부딪힐 때까지 돌린다(130ms × 최대 20틱 + 결과 지연). */
function runRightToWall() {
  act(() => {
    fireEvent.keyDown(window, { key: 'ArrowRight' })
  })
  for (let i = 0; i < 30; i++) {
    act(() => {
      vi.advanceTimersByTime(130)
    })
  }
  act(() => {
    vi.advanceTimersByTime(1000)
  })
}

describe('GameSnake 오늘의 사과 (#311)', () => {
  beforeEach(() => {
    localStorage.clear()
    vi.useFakeTimers()
    vi.setSystemTime(new Date('2026-12-02T10:00:00Z'))
  })
  afterEach(() => {
    vi.useRealTimers()
  })

  it('Classic이 기본: Best 칸·Daily 버튼(오늘 안 했으면 점)', () => {
    localStorage.setItem(KEY, '7')
    render(<GameSnake storageKey={KEY} />)
    expect(screen.getByTestId('daily-toggle').textContent).toContain('Daily')
    expect(screen.getByTestId('daily-dot')).toBeTruthy()
    expect(screen.queryByTestId('daily-best')).toBeNull()
  })

  it('Daily 한 판: best:snake 불변, 오늘 기록·연속 1 저장, 결과에 연속·카운트다운', () => {
    localStorage.setItem(KEY, '7')
    render(<GameSnake storageKey={KEY} />)
    fireEvent.click(screen.getByTestId('daily-toggle'))
    expect(screen.getByTestId('daily-toggle').getAttribute('aria-pressed')).toBe('true')
    expect(screen.getByTestId('snake-daily-line').textContent).toContain('Daily #1')
    runRightToWall()
    expect(screen.getByTestId('snake-daily-result')).toBeTruthy()
    expect(localStorage.getItem(KEY)).toBe('7')
    const rec = JSON.parse(localStorage.getItem(DAILY)!)
    expect(rec.date).toBe('2026-12-02')
    expect(Number.isInteger(rec.score)).toBe(true)
    expect(JSON.parse(localStorage.getItem(STREAK)!)).toMatchObject({ lastDate: '2026-12-02', streak: 1 })
    expect(screen.getByTestId('daily-streak').textContent).toBe('1')
    expect(screen.getByTestId('daily-countdown').textContent).toMatch(/Tomorrow’s apples in 13:59:\d\d/)
    // 같은 날 다시 해도 연속은 1
    fireEvent.click(screen.getByText('Try again'))
    runRightToWall()
    expect(JSON.parse(localStorage.getItem(STREAK)!).streak).toBe(1)
    expect(localStorage.getItem(KEY)).toBe('7')
    // Classic으로 돌아가면 점 없음(오늘 했으니까)
    fireEvent.click(screen.getByTestId('daily-toggle'))
    expect(screen.queryByTestId('daily-dot')).toBeNull()
  })

  it('Daily에서 사과를 먹어도(점수 ≥1) best:snake는 그대로, 오늘 기록에만 남는다', () => {
    // 2026-12-24 첫 사과는 머리와 같은 줄 x=17 — 오른쪽으로만 가도 먹는다
    vi.setSystemTime(new Date('2026-12-24T10:00:00Z'))
    localStorage.setItem(KEY, '0')
    render(<GameSnake storageKey={KEY} />)
    fireEvent.click(screen.getByTestId('daily-toggle'))
    runRightToWall()
    const rec = JSON.parse(localStorage.getItem(DAILY)!)
    expect(rec).toMatchObject({ date: '2026-12-24' })
    expect(rec.score).toBeGreaterThanOrEqual(1)
    expect(localStorage.getItem(KEY)).toBe('0')
    expect(screen.getByTestId('game-over').textContent).toContain('Today’s best!')
    expect(screen.getByTestId('daily-best').textContent).toBe(String(rec.score))
  })

  it('#314 자정을 넘긴 뒤 Try again: 머리 Today·연속이 새 날짜 기준으로 다시 읽힌다(전날 값이 남지 않음)', () => {
    // 2026-12-24 첫 사과는 오른쪽으로만 가도 먹는다 → 그날 기록 ≥1, 연속 1
    vi.setSystemTime(new Date('2026-12-24T23:58:00Z'))
    render(<GameSnake storageKey={KEY} />)
    fireEvent.click(screen.getByTestId('daily-toggle'))
    runRightToWall()
    expect(Number(screen.getByTestId('daily-best').textContent)).toBeGreaterThanOrEqual(1)
    expect(screen.getByTestId('daily-streak').textContent).toBe('1')
    // 이틀 뒤 자정 직후(12-25를 건너뜀 → 연속은 끊김 0, 오늘 기록 없음)
    vi.setSystemTime(new Date('2026-12-26T00:01:00Z'))
    fireEvent.click(screen.getByText('Try again'))
    expect(screen.getByTestId('daily-best').textContent).toBe('–')
    expect(screen.getByTestId('streak').textContent).toBe('0')
    expect(screen.getByTestId('snake-daily-line').textContent).toContain('Daily #25')
  })

  it('어제 연속 3 → 오늘 Daily 끝내면 4', () => {
    localStorage.setItem(STREAK, JSON.stringify({ lastDate: '2026-12-01', streak: 3 }))
    render(<GameSnake storageKey={KEY} />)
    fireEvent.click(screen.getByTestId('daily-toggle'))
    expect(screen.getByTestId('streak').textContent).toBe('3')
    runRightToWall()
    expect(screen.getByTestId('daily-streak').textContent).toBe('4')
    expect(screen.getByTestId('game-over').textContent).toContain('4-day streak!')
  })

  it('손상된 새 키({garbage, "nope")여도 던지지 않고 기록 없음으로 시작', () => {
    localStorage.setItem(DAILY, '{garbage')
    localStorage.setItem(STREAK, '"nope"')
    render(<GameSnake storageKey={KEY} />)
    expect(screen.getByTestId('daily-dot')).toBeTruthy()
    fireEvent.click(screen.getByTestId('daily-toggle'))
    expect(screen.getByTestId('daily-best').textContent).toBe('–')
    expect(screen.getByTestId('streak').textContent).toBe('0')
    runRightToWall()
    expect(JSON.parse(localStorage.getItem(DAILY)!).date).toBe('2026-12-02')
    expect(JSON.parse(localStorage.getItem(STREAK)!).streak).toBe(1)
  })

  // 오답 검사(#344·카드 820): 데일리 결과 공유 링크에 daily=1 + 유입 태그. 경로가 /snake가 아니거나 daily=1·ref가 빠지면 실패.
  it('#344·카드 820 결과 공유: 복사 = 글 그대로 + /snake?daily=1&ref=share-copy, 시스템 공유 = ?daily=1&ref=share-native', async () => {
    const { entryTag } = await vi.importActual<typeof import('@/lib/hit')>('@/lib/hit')
    render(<GameSnake storageKey={KEY} />)
    fireEvent.click(screen.getByTestId('daily-toggle'))
    runRightToWall()
    const text = dailyShareText('2026-12-02', JSON.parse(localStorage.getItem(DAILY)!).score, 1)
    const writeText = vi.fn().mockResolvedValue(undefined)
    Object.defineProperty(navigator, 'clipboard', { value: { writeText }, configurable: true })
    await act(async () => {
      fireEvent.click(screen.getByTestId('daily-share'))
    })
    expect(writeText).toHaveBeenCalledTimes(1)
    expect(writeText.mock.calls[0][0]).toBe(`${text}\nhttps://quickminigames.site/snake?daily=1&ref=share-copy`)
    const copied = new URL(writeText.mock.calls[0][0].split('\n').at(-1))
    expect(copied.pathname).toBe('/snake')
    expect(copied.searchParams.get('daily')).toBe('1')
    expect(entryTag(copied.search)).toBe('share-copy')

    const share = vi.fn().mockResolvedValue(undefined)
    Object.defineProperty(navigator, 'share', { value: share, configurable: true })
    try {
      await act(async () => {
        fireEvent.click(screen.getByTestId('daily-share'))
      })
    } finally {
      Reflect.deleteProperty(navigator, 'share')
    }
    expect(share).toHaveBeenCalledWith({ text, url: 'https://quickminigames.site/snake?daily=1&ref=share-native' })
    const nativeUrl = new URL(share.mock.calls[0][0].url)
    expect(nativeUrl.pathname).toBe('/snake')
    expect(nativeUrl.searchParams.get('daily')).toBe('1')
    expect(entryTag(nativeUrl.search)).toBe('share-native')
    expect(writeText).toHaveBeenCalledTimes(1)
  })

  it('같은 날 Daily 첫 사과 자리는 두 번 열어도 같다', () => {
    const { unmount } = render(<GameSnake storageKey={KEY} />)
    fireEvent.click(screen.getByTestId('daily-toggle'))
    const first = screen.getByTestId('snake-food').parentElement!.innerHTML.length
    const idx = [...screen.getByTestId('snake-board').children].indexOf(screen.getByTestId('snake-food'))
    unmount()
    render(<GameSnake storageKey={KEY} />)
    fireEvent.click(screen.getByTestId('daily-toggle'))
    expect([...screen.getByTestId('snake-board').children].indexOf(screen.getByTestId('snake-food'))).toBe(idx)
    expect(first).toBeGreaterThan(0)
  })
})

describe('Play next 오늘 판 링크(?daily=1, #392)', () => {
  beforeEach(() => localStorage.clear())
  afterEach(() => window.history.replaceState(null, '', '/'))

  it('?daily=1로 들어오면 Daily(오늘의 사과)로 열리고, 저장은 건드리지 않는다', () => {
    window.history.replaceState(null, '', '/snake?ref=next&daily=1')
    render(<GameSnake storageKey={KEY} />)
    expect(screen.getByTestId('daily-toggle').getAttribute('aria-pressed')).toBe('true')
    expect(localStorage.length).toBe(0)
  })

  it('파라미터가 없으면 Classic 그대로', () => {
    window.history.replaceState(null, '', '/snake?ref=next')
    render(<GameSnake storageKey={KEY} />)
    expect(screen.getByTestId('daily-toggle').getAttribute('aria-pressed')).toBe('false')
  })
})
