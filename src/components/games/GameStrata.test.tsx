import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { act, fireEvent, render, screen, within } from '@testing-library/react'
import { DAILY_CONFIG, createGame } from '@/lib/games/strata/engine'
import { RESULT_ARM_MS } from './endReveal'
import { RESULT_DELAY_MS } from './strataFeel'

vi.mock('@/lib/hit', () => ({ sendHit: vi.fn() }))

import { GameStrata } from './GameStrata'

const STORAGE_KEY = 'best:strata'

function todaySeed(): number {
  const d = new Date()
  return d.getUTCFullYear() * 10000 + (d.getUTCMonth() + 1) * 100 + d.getUTCDate()
}

/** Paints today's daily answer layer by layer (default view: Z axis, layer 0) and submits it. */
function solveDaily() {
  const { voxels, size } = createGame(DAILY_CONFIG, todaySeed())
  for (let z = 0; z < size; z++) {
    const cells = screen.getAllByTestId('guess-cell')
    for (let row = 0; row < size; row++) {
      for (let col = 0; col < size; col++) {
        if (voxels[col + row * size + z * size * size]) fireEvent.click(cells[row * size + col])
      }
    }
    if (z < size - 1) fireEvent.click(screen.getByRole('button', { name: 'Next layer' }))
  }
  fireEvent.click(screen.getByTestId('submit-guess'))
}

/**
 * 카드 825: 결과 창은 끝 장면(판 위 도장·칸 고리) 뒤 RESULT_DELAY_MS에 뜨고, 그 뒤 RESULT_ARM_MS부터 누를 수 있다.
 * 그 사이엔 결과 창이 없고 판 위 끝 도장만 있다 — 확인한 뒤 가짜 시계를 넘긴다.
 */
function passEndScene() {
  expect(screen.queryByTestId('you-win')).not.toBeInTheDocument()
  expect(screen.queryByTestId('game-over')).not.toBeInTheDocument()
  expect(screen.getByTestId('strata-end-mark')).toBeInTheDocument()
  act(() => {
    vi.advanceTimersByTime(RESULT_DELAY_MS + RESULT_ARM_MS)
  })
}

// solveDaily clicks ~60 cells × 3 renders; give headroom when the suite runs under load.
describe('GameStrata daily integrity', { timeout: 20_000 }, () => {
  beforeEach(() => {
    localStorage.clear()
    vi.useFakeTimers({ toFake: ['setTimeout', 'clearTimeout'] })
  })
  afterEach(() => {
    vi.useRealTimers()
  })

  it('a first-try daily win bumps the streak and best', () => {
    render(<GameStrata storageKey={STORAGE_KEY} />)
    solveDaily()
    expect(screen.getByTestId('strata-end-mark')).toHaveTextContent('Shape found!')
    passEndScene()
    expect(screen.getByTestId('you-win')).toBeInTheDocument()
    expect(JSON.parse(localStorage.getItem('strata:daily') ?? 'null')?.streak).toBe(1)
    expect(Number(localStorage.getItem(STORAGE_KEY))).toBeGreaterThan(1000)
  })

  // Audit 2026-10-10 [bug/S]: losing reveals the answer, then Replay Daily re-solves it for streak + best.
  it('replaying the daily after a loss (answer revealed) does not bump streak or best', () => {
    render(<GameStrata storageKey={STORAGE_KEY} />)
    fireEvent.click(screen.getByRole('button', { name: 'Give Up' }))
    passEndScene()
    const lost = screen.getByTestId('game-over')
    expect(within(lost).getByTestId('answer-preview')).toBeInTheDocument()
    const bestAfterLoss = Number(localStorage.getItem(STORAGE_KEY) ?? 0)

    fireEvent.click(within(lost).getByRole('button', { name: 'Play again' }))
    solveDaily()
    passEndScene()

    const win = screen.getByTestId('you-win')
    expect(within(win).getByTestId('daily-replay-note')).toBeInTheDocument()
    expect(localStorage.getItem('strata:daily')).toBeNull()
    expect(Number(localStorage.getItem(STORAGE_KEY) ?? 0)).toBe(bestAfterLoss)
    expect(screen.getByTestId('score')).toHaveTextContent(String(bestAfterLoss))
  })

  // Finishing yesterday's board after UTC midnight must not burn today's daily.
  it("finishing yesterday's daily after midnight does not mark today's daily as done", () => {
    vi.useRealTimers() // beforeEach의 가짜 시계(setTimeout만)를 풀고 Date까지 가짜로 다시 건다
    vi.useFakeTimers({ toFake: ['Date', 'setTimeout', 'clearTimeout'] })
    try {
      vi.setSystemTime(new Date('2026-10-10T23:59:00Z'))
      const { unmount } = render(<GameStrata storageKey={STORAGE_KEY} />)
      vi.setSystemTime(new Date('2026-10-11T00:01:00Z'))
      fireEvent.click(screen.getByRole('button', { name: 'Give Up' }))
      passEndScene()
      expect(screen.getByTestId('game-over')).toBeInTheDocument()
      unmount()

      render(<GameStrata storageKey={STORAGE_KEY} />)
      solveDaily()
      passEndScene()
      expect(within(screen.getByTestId('you-win')).queryByTestId('daily-replay-note')).not.toBeInTheDocument()
      expect(JSON.parse(localStorage.getItem('strata:daily') ?? 'null')?.streak).toBe(1)
    } finally {
      vi.useRealTimers()
    }
  })

  it('a second daily win the same day does not count either', () => {
    const { unmount } = render(<GameStrata storageKey={STORAGE_KEY} />)
    solveDaily()
    const bestAfterWin = localStorage.getItem(STORAGE_KEY)
    unmount()

    render(<GameStrata storageKey={STORAGE_KEY} />)
    solveDaily()
    passEndScene()
    expect(within(screen.getByTestId('you-win')).getByTestId('daily-replay-note')).toBeInTheDocument()
    expect(localStorage.getItem(STORAGE_KEY)).toBe(bestAfterWin)
  })
})
