import { beforeEach, describe, expect, it, vi } from 'vitest'
import { fireEvent, render, screen, within } from '@testing-library/react'
import { DAILY_CONFIG, createGame } from '@/lib/games/strata/engine'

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

// solveDaily clicks ~60 cells × 3 renders; give headroom when the suite runs under load.
describe('GameStrata daily integrity', { timeout: 20_000 }, () => {
  beforeEach(() => {
    localStorage.clear()
  })

  it('a first-try daily win bumps the streak and best', () => {
    render(<GameStrata storageKey={STORAGE_KEY} />)
    solveDaily()
    expect(screen.getByTestId('you-win')).toBeInTheDocument()
    expect(JSON.parse(localStorage.getItem('strata:daily') ?? 'null')?.streak).toBe(1)
    expect(Number(localStorage.getItem(STORAGE_KEY))).toBeGreaterThan(1000)
  })

  // Audit 2026-10-10 [bug/S]: losing reveals the answer, then Replay Daily re-solves it for streak + best.
  it('replaying the daily after a loss (answer revealed) does not bump streak or best', () => {
    render(<GameStrata storageKey={STORAGE_KEY} />)
    fireEvent.click(screen.getByRole('button', { name: 'Give Up' }))
    const lost = screen.getByTestId('game-over')
    expect(within(lost).getByTestId('answer-preview')).toBeInTheDocument()
    const bestAfterLoss = Number(localStorage.getItem(STORAGE_KEY) ?? 0)

    fireEvent.click(within(lost).getByRole('button', { name: 'Play again' }))
    solveDaily()

    const win = screen.getByTestId('you-win')
    expect(within(win).getByTestId('daily-replay-note')).toBeInTheDocument()
    expect(localStorage.getItem('strata:daily')).toBeNull()
    expect(Number(localStorage.getItem(STORAGE_KEY) ?? 0)).toBe(bestAfterLoss)
    expect(screen.getByTestId('score')).toHaveTextContent(String(bestAfterLoss))
  })

  // Finishing yesterday's board after UTC midnight must not burn today's daily.
  it("finishing yesterday's daily after midnight does not mark today's daily as done", () => {
    vi.useFakeTimers({ toFake: ['Date'] })
    try {
      vi.setSystemTime(new Date('2026-10-10T23:59:00Z'))
      const { unmount } = render(<GameStrata storageKey={STORAGE_KEY} />)
      vi.setSystemTime(new Date('2026-10-11T00:01:00Z'))
      fireEvent.click(screen.getByRole('button', { name: 'Give Up' }))
      expect(screen.getByTestId('game-over')).toBeInTheDocument()
      unmount()

      render(<GameStrata storageKey={STORAGE_KEY} />)
      solveDaily()
      expect(within(screen.getByTestId('you-win')).queryByTestId('daily-replay-note')).not.toBeInTheDocument()
      expect(JSON.parse(localStorage.getItem('strata:daily') ?? 'null')?.streak).toBe(1)
    } finally {
      vi.useRealTimers()
    }
  })

  // #708: the 150-point wrong-submit penalty used to be clamped away (the in-play score is 0).
  it('a wrong submit before the daily win costs 150 off the saved best and is shown on the win card', () => {
    render(<GameStrata storageKey={STORAGE_KEY} />)
    fireEvent.click(screen.getByTestId('submit-guess')) // empty guess: wrong, 2 tries left
    expect(screen.queryByTestId('you-win')).not.toBeInTheDocument()
    solveDaily()
    const win = screen.getByTestId('you-win')
    // no slices used → 1000 + 1000 bonus, minus one wrong submission
    expect(Number(localStorage.getItem(STORAGE_KEY))).toBe(2000 - 150)
    expect(within(win).getByTestId('wrong-submit-penalty')).toHaveTextContent('−150')
  })

  it('a second daily win the same day does not count either', () => {
    const { unmount } = render(<GameStrata storageKey={STORAGE_KEY} />)
    solveDaily()
    const bestAfterWin = localStorage.getItem(STORAGE_KEY)
    unmount()

    render(<GameStrata storageKey={STORAGE_KEY} />)
    solveDaily()
    expect(within(screen.getByTestId('you-win')).getByTestId('daily-replay-note')).toBeInTheDocument()
    expect(localStorage.getItem(STORAGE_KEY)).toBe(bestAfterWin)
  })
})
