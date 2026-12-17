import { describe, it, expect, beforeEach, afterEach, vi } from 'vitest'
import { render, screen, fireEvent, act } from '@testing-library/react'
import { guide } from '@/content/guides/beatline'
import { GameBeatline } from './GameBeatline'

// 카드 751: 연속 기록은 '판 날짜'로 센다. 리듬 판을 끝까지 치는 대신 엔진 reduce만 감싸,
// forceWin이 켜진 뒤 첫 레인 입력에서 그 판을 이긴 상태로 만든다(판 생성·점수 계산은 실제 엔진 그대로).
const forceWin = vi.hoisted(() => ({ on: false }))
vi.mock('@/lib/games/beatline/engine', async (importOriginal) => {
  const actual = await importOriginal<typeof import('@/lib/games/beatline/engine')>()
  return {
    ...actual,
    reduce: (s: Parameters<typeof actual.reduce>[0], a: Parameters<typeof actual.reduce>[1]) => {
      const next = actual.reduce(s, a)
      return forceWin.on && a.type === 'press' ? { ...next, won: true, lastEvent: 'win' as const } : next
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
    vi.useFakeTimers()
    installRaf()
  })
  afterEach(() => {
    vi.useRealTimers()
    vi.restoreAllMocks()
  })

  it("Replay Daily after midnight replays yesterday's chart and does not raise today's streak", async () => {
    // 어제(12-16) 데일리를 이미 깨서 연속 3.
    localStorage.setItem(DAILY_KEY, JSON.stringify({ lastDate: '2026-12-16', streak: 3 }))
    vi.setSystemTime(new Date('2026-12-16T23:59:00Z'))
    render(<GameBeatline storageKey={STORAGE_KEY} />)

    vi.setSystemTime(new Date('2026-12-17T00:01:00Z'))
    fireEvent.click(screen.getByRole('button', { name: /Replay Daily/ })) // 같은 시드(12-16)로 다시
    await winCurrentRun()

    expect(screen.getByTestId('you-win')).toBeInTheDocument()
    expect(savedStreak()).toMatchObject({ lastDate: '2026-12-16', streak: 3 })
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

  it("today's chart still raises the streak after a replay of yesterday's", async () => {
    localStorage.setItem(DAILY_KEY, JSON.stringify({ lastDate: '2026-12-16', streak: 3 }))
    vi.setSystemTime(new Date('2026-12-16T23:59:00Z'))
    render(<GameBeatline storageKey={STORAGE_KEY} />)

    vi.setSystemTime(new Date('2026-12-17T00:01:00Z'))
    fireEvent.click(screen.getByRole('button', { name: /Replay Daily/ }))
    await winCurrentRun()
    expect(savedStreak()).toMatchObject({ lastDate: '2026-12-16', streak: 3 })

    // 모드를 바꿔 들어오면 오늘(12-17) 판을 받는다.
    fireEvent.click(screen.getByRole('button', { name: 'Practice' }))
    fireEvent.click(screen.getByRole('button', { name: 'Daily' }))
    await winCurrentRun()
    expect(savedStreak()).toMatchObject({ lastDate: '2026-12-17', streak: 4 })
  })

  it('the guide states that a win counts for the date of the chart played', () => {
    expect(JSON.stringify(guide)).toMatch(/the win counts for the date of the chart you played/)
  })

  it('a same-day daily win still counts once (idempotent)', async () => {
    localStorage.setItem(DAILY_KEY, JSON.stringify({ lastDate: '2026-12-16', streak: 3 }))
    vi.setSystemTime(new Date('2026-12-17T09:00:00Z'))
    render(<GameBeatline storageKey={STORAGE_KEY} />)
    await winCurrentRun()
    expect(savedStreak()).toMatchObject({ lastDate: '2026-12-17', streak: 4 })

    fireEvent.click(screen.getAllByRole('button', { name: /Play again|Try again/ })[0])
    await winCurrentRun()
    expect(savedStreak()).toMatchObject({ lastDate: '2026-12-17', streak: 4 })
  })
})
