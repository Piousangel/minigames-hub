import { describe, it, expect, beforeEach, afterEach, vi } from 'vitest'
import { render, screen, fireEvent, act } from '@testing-library/react'
import { guide } from '@/content/guides/beatline'
import { GameBeatline } from './GameBeatline'

// 카드 751: 연속 기록은 '판 날짜'로 세고, 자정을 넘긴 뒤 Replay Daily·Play again은 오늘 판을 받는다(Snake·Recoil과 같음).
// 리듬 판을 끝까지 치는 대신 엔진 reduce만 감싸, forceWin이 켜진 뒤 첫 레인 입력에서 그 판을 이긴 상태로 만든다
// (판 생성·점수 계산은 실제 엔진 그대로). pressedSeed = 마지막으로 이긴 판의 시드(YYYYMMDD) — 어느 날 판이었는지.
const forceWin = vi.hoisted(() => ({ on: false, pressedSeed: 0 }))
vi.mock('@/lib/games/beatline/engine', async (importOriginal) => {
  const actual = await importOriginal<typeof import('@/lib/games/beatline/engine')>()
  return {
    ...actual,
    reduce: (s: Parameters<typeof actual.reduce>[0], a: Parameters<typeof actual.reduce>[1]) => {
      const next = actual.reduce(s, a)
      if (!(forceWin.on && a.type === 'press')) return next
      forceWin.pressedSeed = s.seed
      return { ...next, won: true, lastEvent: 'win' as const }
    },
  }
})

const STORAGE_KEY = 'best:beatline'
const DAILY_KEY = 'beatline:daily'

function installRaf() {
  vi.spyOn(window, 'requestAnimationFrame').mockImplementation((cb: FrameRequestCallback) => {
    return setTimeout(() => cb(Date.now()), 16) as unknown as number
  })
  vi.spyOn(window, 'cancelAnimationFrame').mockImplementation((id: number) => clearTimeout(id))
}

/** 카운트인(3×700ms)을 지나 판을 움직인 뒤, 첫 레인 입력으로 지금 판을 이긴다. */
async function winCurrentRun() {
  fireEvent.keyDown(window, { key: ' ' })
  await act(async () => {
    vi.advanceTimersByTime(2200)
  })
  forceWin.on = true
  fireEvent.keyDown(window, { key: 'd' })
  forceWin.on = false
}

function savedStreak() {
  return JSON.parse(localStorage.getItem(DAILY_KEY) ?? 'null') as { lastDate: string; streak: number } | null
}

describe('GameBeatline daily streak across UTC midnight (카드 751)', () => {
  beforeEach(() => {
    localStorage.clear()
    // loadSave는 best:beatline이 있어야 연속 기록(beatline:daily)도 읽는다 — 실제 저장은 늘 둘을 함께 쓴다.
    localStorage.setItem(STORAGE_KEY, '100')
    forceWin.on = false
    forceWin.pressedSeed = 0
    vi.useFakeTimers()
    installRaf()
  })
  afterEach(() => {
    vi.useRealTimers()
    vi.restoreAllMocks()
  })

  it("Replay Daily after midnight deals today's chart, so yesterday's chart can never raise today's streak", async () => {
    // 어제(12-16) 데일리를 이미 깨서 연속 3.
    localStorage.setItem(DAILY_KEY, JSON.stringify({ lastDate: '2026-12-16', streak: 3 }))
    vi.setSystemTime(new Date('2026-12-16T23:59:00Z'))
    render(<GameBeatline storageKey={STORAGE_KEY} />)

    vi.setSystemTime(new Date('2026-12-17T00:01:00Z'))
    fireEvent.click(screen.getByRole('button', { name: /Replay Daily/ }))
    await winCurrentRun()

    expect(screen.getByTestId('you-win')).toBeInTheDocument()
    expect(forceWin.pressedSeed).toBe(20261217) // 어제(20261216) 차트가 아니다
    expect(savedStreak()).toMatchObject({ lastDate: '2026-12-17', streak: 4 })
  })

  it('Play again on a tab left open past midnight deals today\'s chart and keeps the streak going (리뷰 B)', async () => {
    localStorage.setItem(DAILY_KEY, JSON.stringify({ lastDate: '2026-12-15', streak: 2 }))
    vi.setSystemTime(new Date('2026-12-16T20:00:00Z'))
    const { unmount } = render(<GameBeatline storageKey={STORAGE_KEY} />)
    await winCurrentRun()
    expect(savedStreak()).toMatchObject({ lastDate: '2026-12-16', streak: 3 })

    // 탭을 닫지 않고 다음 날 밤 결과 화면의 Play again.
    vi.setSystemTime(new Date('2026-12-17T23:00:00Z'))
    fireEvent.click(screen.getAllByRole('button', { name: 'Play again' })[0])
    await winCurrentRun()
    expect(forceWin.pressedSeed).toBe(20261217)
    expect(savedStreak()).toMatchObject({ lastDate: '2026-12-17', streak: 4 })
    unmount()

    // 그다음 날에도 연속이 살아 있다(고치기 전엔 12-16·3에 머물러 12-18에 0).
    vi.setSystemTime(new Date('2026-12-18T09:00:00Z'))
    render(<GameBeatline storageKey={STORAGE_KEY} />)
    expect(screen.getByText(/^Streak/).textContent).toMatch(/Streak\s*4/)
  })

  it("finishing yesterday's chart after midnight counts for yesterday, not today", async () => {
    // 12-15까지 연속 2, 12-16 판을 자정 전에 열고 자정 뒤에 깸 → 그 판 날짜(12-16)로 +1.
    localStorage.setItem(DAILY_KEY, JSON.stringify({ lastDate: '2026-12-15', streak: 2 }))
    vi.setSystemTime(new Date('2026-12-16T23:59:00Z'))
    render(<GameBeatline storageKey={STORAGE_KEY} />)

    vi.setSystemTime(new Date('2026-12-17T00:01:00Z'))
    await winCurrentRun()

    expect(savedStreak()).toMatchObject({ lastDate: '2026-12-16', streak: 3 })
  })

  it('the guide states both rules (a win counts for its chart date; replays after midnight deal the new chart)', () => {
    const text = JSON.stringify(guide)
    expect(text).toMatch(/the win counts for the date of the chart you played/)
    expect(text).toMatch(/Replay Daily or Play again after midnight UTC deals the new day’s chart/)
  })

  it('a same-day daily win still counts once (idempotent)', async () => {
    localStorage.setItem(DAILY_KEY, JSON.stringify({ lastDate: '2026-12-16', streak: 3 }))
    vi.setSystemTime(new Date('2026-12-17T09:00:00Z'))
    render(<GameBeatline storageKey={STORAGE_KEY} />)
    await winCurrentRun()
    expect(savedStreak()).toMatchObject({ lastDate: '2026-12-17', streak: 4 })

    // 같은 날 Play again은 지금처럼 같은 차트(reset)다.
    fireEvent.click(screen.getAllByRole('button', { name: /Play again|Try again/ })[0])
    await winCurrentRun()
    expect(forceWin.pressedSeed).toBe(20261217)
    expect(savedStreak()).toMatchObject({ lastDate: '2026-12-17', streak: 4 })
  })
})
