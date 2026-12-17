import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest'
import { render, screen, fireEvent, within } from '@testing-library/react'
import { GameAimTrainer } from './GameAimTrainer'
import { statsKey } from '@/lib/gameStats'
import { DEFAULT_TARGET_COUNT } from '@/lib/games/aim/engine'
import { formatBoardScore } from '@/lib/leaderboard'
import { readBestScore } from '@/components/game-shell/OverlayScoreSubmit'

const STORAGE_KEY = 'best:aim-trainer'

describe('GameAimTrainer', () => {
  beforeEach(() => {
    localStorage.clear()
    vi.spyOn(Math, 'random').mockReturnValue(0.5) // deterministic target placement
    let now = 0
    vi.spyOn(performance, 'now').mockImplementation(() => now++)
  })

  afterEach(() => {
    vi.restoreAllMocks()
  })

  function completeRun() {
    fireEvent.click(screen.getAllByRole('button', { name: 'Start' })[0])
    for (let i = 0; i < DEFAULT_TARGET_COUNT; i++) {
      fireEvent.click(screen.getByTestId('aim-target'))
    }
  }

  it('records a completed run as a neutral finish (endless: no win), regardless of best', () => {
    render(<GameAimTrainer storageKey={STORAGE_KEY} />)
    completeRun()

    expect(screen.getByTestId('aim-results')).toBeInTheDocument()
    expect(screen.getByTestId('hits')).toHaveTextContent(String(DEFAULT_TARGET_COUNT))

    const stats = JSON.parse(localStorage.getItem(statsKey('aim-trainer')) ?? '{}')
    expect(stats).toEqual({ plays: 1, wins: 0 })
  })

  it('sets a new best and persists it as a plain number on the first completed run', () => {
    render(<GameAimTrainer storageKey={STORAGE_KEY} />)
    completeRun()

    expect(screen.getByText('New best!')).toBeInTheDocument()
    const saved = Number(localStorage.getItem(STORAGE_KEY))
    expect(Number.isFinite(saved)).toBe(true)
    expect(saved).toBeGreaterThan(0)
  })

  // #708: the result line and Best stat used Math.round while the score-submit overlay floors
  // (SCORE_SCALE 10) — 8.883 t/s read 8.9 on the result screen and 8.8 on "Your best".
  it('shows targets/sec exactly as the leaderboard submit does (floor to 0.1), without changing the saved value', () => {
    let now = 0
    vi.spyOn(performance, 'now').mockImplementation(() => now)
    render(<GameAimTrainer storageKey={STORAGE_KEY} />)
    fireEvent.click(screen.getAllByRole('button', { name: 'Start' })[0])
    for (let i = 0; i < DEFAULT_TARGET_COUNT - 1; i++) fireEvent.click(screen.getByTestId('aim-target'))
    now = 3377 // 30 targets in 3.377 s = 8.8836… t/s
    fireEvent.click(screen.getByTestId('aim-target'))

    const saved = Number(localStorage.getItem(STORAGE_KEY))
    expect(saved).toBeCloseTo(30 / 3.377, 10) // the raw value is still what gets stored
    const submitShows = formatBoardScore('aim-trainer', readBestScore('aim-trainer'))
    expect(submitShows).toBe('8.8')
    expect(screen.getByTestId('aim-results')).toHaveTextContent(`${submitShows} targets/sec`)
    expect(screen.getByTestId('best')).toHaveTextContent(submitShows)
  })

  it('an existing best loads with the same 0.1 floor as the submit overlay', () => {
    localStorage.setItem(STORAGE_KEY, '8.96') // round → 9.0, floor → 8.9
    render(<GameAimTrainer storageKey={STORAGE_KEY} />)
    expect(screen.getByTestId('best')).toHaveTextContent(formatBoardScore('aim-trainer', readBestScore('aim-trainer')))
    expect(screen.getByTestId('best')).toHaveTextContent('8.9')
  })

  // #744: the in-board Start button sits inside the play area, so its click bubbled up to the area's
  // miss handler after start() had already switched the status to running — every run began with 1 miss.
  function startFromBoard() {
    fireEvent.click(within(screen.getByTestId('aim-area')).getByRole('button', { name: 'Start' }))
  }

  it('the Start click inside the play area is not a miss (1 hit after Start = 100% accuracy)', () => {
    render(<GameAimTrainer storageKey={STORAGE_KEY} />)
    startFromBoard()
    fireEvent.click(screen.getByTestId('aim-target'))
    expect(screen.getByTestId('accuracy').textContent).toBe('100') // 1 hit, 0 misses
  })

  it('an empty-space click during play still counts as exactly 1 miss', () => {
    render(<GameAimTrainer storageKey={STORAGE_KEY} />)
    startFromBoard()
    fireEvent.click(screen.getByTestId('aim-target'))
    fireEvent.click(screen.getByTestId('aim-area'))
    expect(screen.getByTestId('accuracy').textContent).toBe('50') // 1 hit, 1 miss
  })

  it('a perfect run started from the in-board Start shows 100% accuracy on the result screen', () => {
    render(<GameAimTrainer storageKey={STORAGE_KEY} />)
    startFromBoard()
    for (let i = 0; i < DEFAULT_TARGET_COUNT; i++) fireEvent.click(screen.getByTestId('aim-target'))
    expect(screen.getByTestId('aim-results')).toHaveTextContent('100% accuracy')
  })

  it('does not overwrite a higher existing best, but still records the play', () => {
    localStorage.setItem(STORAGE_KEY, '999999') // effectively unbeatable tps
    render(<GameAimTrainer storageKey={STORAGE_KEY} />)
    completeRun()

    expect(screen.getByText('Complete!')).toBeInTheDocument()
    expect(screen.queryByText('New best!')).not.toBeInTheDocument()
    expect(localStorage.getItem(STORAGE_KEY)).toBe('999999')

    const stats = JSON.parse(localStorage.getItem(statsKey('aim-trainer')) ?? '{}')
    expect(stats).toEqual({ plays: 1, wins: 0 })
  })
})
