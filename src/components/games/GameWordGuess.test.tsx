import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { act, fireEvent, render, screen } from '@testing-library/react'
import { VALID_GUESSES, dailySeed, mulberry32, newGame } from '@/lib/games/wordguess/engine'
import { todayUTC } from '@/lib/dailyDate'
import { GameWordGuess } from './GameWordGuess'

const STORAGE_KEY = 'best:word-guess'

const dailyAnswer = () => newGame(mulberry32(dailySeed(todayUTC()))).answer

/** Valid words that are not today's answer (so they never win). */
function wrongWords(n: number): string[] {
  const answer = dailyAnswer()
  const out: string[] = []
  for (const w of VALID_GUESSES) {
    if (w !== answer) out.push(w)
    if (out.length === n) break
  }
  return out
}

function type(word: string) {
  for (const ch of word) fireEvent.keyDown(window, { key: ch })
  fireEvent.keyDown(window, { key: 'Enter' })
  act(() => {
    vi.advanceTimersByTime(3000) // past the flip reveal
  })
}

const rowText = (i: number) => screen.getAllByTestId('wordguess-row')[i].textContent
const wins = () => screen.getByText('Wins').parentElement?.textContent ?? ''

describe('GameWordGuess daily integrity', () => {
  beforeEach(() => {
    localStorage.clear()
    vi.useFakeTimers({ toFake: ['setTimeout', 'clearTimeout'] })
  })
  afterEach(() => {
    vi.useRealTimers()
    vi.restoreAllMocks()
  })

  it('a lost daily cannot be replayed and re-won for streak/wins (no Replay Daily; remount restores the loss)', () => {
    const { unmount } = render(<GameWordGuess storageKey={STORAGE_KEY} />)
    for (const w of wrongWords(6)) type(w)
    expect(screen.getByTestId('wordguess-lose')).toBeInTheDocument()
    expect(screen.queryByRole('button', { name: 'Replay Daily' })).not.toBeInTheDocument()

    // Header "new game" in daily mode leads to practice — it never resets today's daily.
    unmount()
    render(<GameWordGuess storageKey={STORAGE_KEY} />)
    expect(screen.getByTestId('wordguess-lose')).toBeInTheDocument()
    expect(rowText(5)?.toLowerCase()).toBe(wrongWords(6)[5])
    // The board is finished — typing the answer now does nothing.
    type(dailyAnswer())
    expect(screen.queryByTestId('wordguess-win')).not.toBeInTheDocument()
    expect(screen.getByTestId('day-streak')).toHaveTextContent('0')
  })

  it('in-progress daily guesses survive a reload and a Practice round-trip', () => {
    const [a, b] = wrongWords(2)
    const { unmount } = render(<GameWordGuess storageKey={STORAGE_KEY} />)
    type(a)
    type(b)
    unmount()
    render(<GameWordGuess storageKey={STORAGE_KEY} />)
    expect(rowText(0)?.toLowerCase()).toBe(a)
    expect(rowText(1)?.toLowerCase()).toBe(b)

    fireEvent.click(screen.getByRole('button', { name: 'practice' }))
    expect(rowText(0)).toBe('')
    fireEvent.click(screen.getByRole('button', { name: 'daily' }))
    expect(rowText(0)?.toLowerCase()).toBe(a)
    expect(rowText(1)?.toLowerCase()).toBe(b)
    expect(rowText(2)).toBe('')
  })

  it('a daily win counts once: streak 1 / wins 1, and a reload does not count it again', () => {
    const { unmount } = render(<GameWordGuess storageKey={STORAGE_KEY} />)
    type(dailyAnswer())
    expect(screen.getByTestId('wordguess-win')).toBeInTheDocument()
    expect(screen.getByTestId('day-streak')).toHaveTextContent('1')
    expect(wins()).toContain('1')
    unmount()
    render(<GameWordGuess storageKey={STORAGE_KEY} />)
    expect(screen.getByTestId('wordguess-win')).toBeInTheDocument()
    expect(JSON.parse(localStorage.getItem(STORAGE_KEY)!)).toEqual({ wins: 1, streak: 1 })
    expect(screen.getByTestId('day-streak')).toHaveTextContent('1')
  })

  it('a daily finished mid-reveal (reload before the flip ends) is still recorded exactly once', () => {
    const { unmount } = render(<GameWordGuess storageKey={STORAGE_KEY} />)
    for (const ch of dailyAnswer()) fireEvent.keyDown(window, { key: ch })
    fireEvent.keyDown(window, { key: 'Enter' })
    unmount() // reveal timers cleared before finishEnd ran
    render(<GameWordGuess storageKey={STORAGE_KEY} />)
    expect(JSON.parse(localStorage.getItem(STORAGE_KEY)!)).toEqual({ wins: 1, streak: 1 })
    expect(screen.getByTestId('day-streak')).toHaveTextContent('1')
    render(<GameWordGuess storageKey={STORAGE_KEY} />)
    expect(JSON.parse(localStorage.getItem(STORAGE_KEY)!)).toEqual({ wins: 1, streak: 1 })
  })

  it('Practice round-trip after a lost daily (overlay button, header button, mode toggle) never reopens it', () => {
    render(<GameWordGuess storageKey={STORAGE_KEY} />)
    for (const w of wrongWords(6)) type(w)
    expect(screen.getByTestId('wordguess-lose')).toBeInTheDocument()
    const before = localStorage.getItem(STORAGE_KEY)

    fireEvent.click(screen.getByRole('button', { name: 'Play Practice' }))
    expect(screen.queryByTestId('wordguess-lose')).not.toBeInTheDocument()
    fireEvent.click(screen.getByRole('button', { name: 'daily' }))
    expect(screen.getByTestId('wordguess-lose')).toBeInTheDocument()

    // Unified Practice mode toggle switches to practice, never resets the daily (no duplicate header Practice CTA).
    expect(screen.queryByRole('button', { name: 'Practice' })).not.toBeInTheDocument()
    fireEvent.click(screen.getByRole('button', { name: 'practice' }))
    expect(screen.getByRole('button', { name: 'practice' })).toHaveAttribute('aria-pressed', 'true')
    fireEvent.click(screen.getByRole('button', { name: 'daily' }))
    expect(screen.getByTestId('wordguess-lose')).toBeInTheDocument()
    type(dailyAnswer())
    expect(screen.queryByTestId('wordguess-win')).not.toBeInTheDocument()
    expect(localStorage.getItem(STORAGE_KEY)).toBe(before)
  })

  it('switching to Practice mid-reveal of a winning daily still counts it exactly once on return', () => {
    render(<GameWordGuess storageKey={STORAGE_KEY} />)
    for (const ch of dailyAnswer()) fireEvent.keyDown(window, { key: ch })
    fireEvent.keyDown(window, { key: 'Enter' })
    fireEvent.click(screen.getByRole('button', { name: 'practice' })) // cancels the reveal timers
    act(() => {
      vi.advanceTimersByTime(3000)
    })
    // Counted at the switch (the cancelled reveal is flushed), not deferred to a return visit.
    expect(JSON.parse(localStorage.getItem(STORAGE_KEY)!)).toEqual({ wins: 1, streak: 1 })
    fireEvent.click(screen.getByRole('button', { name: 'daily' }))
    expect(screen.getByTestId('wordguess-win')).toBeInTheDocument()
    expect(JSON.parse(localStorage.getItem(STORAGE_KEY)!)).toEqual({ wins: 1, streak: 1 })
    expect(screen.getByTestId('day-streak')).toHaveTextContent('1')
    fireEvent.click(screen.getByRole('button', { name: 'practice' }))
    fireEvent.click(screen.getByRole('button', { name: 'daily' }))
    expect(JSON.parse(localStorage.getItem(STORAGE_KEY)!)).toEqual({ wins: 1, streak: 1 })
  })

  it('leaving a lost daily mid-reveal (to Practice, never returning) still records the loss', () => {
    localStorage.setItem(STORAGE_KEY, JSON.stringify({ wins: 3, streak: 3 }))
    render(<GameWordGuess storageKey={STORAGE_KEY} />)
    const words = wrongWords(6)
    for (const w of words.slice(0, 5)) type(w)
    for (const ch of words[5]) fireEvent.keyDown(window, { key: ch })
    fireEvent.keyDown(window, { key: 'Enter' })
    fireEvent.click(screen.getByRole('button', { name: 'practice' })) // mid-reveal of the losing guess
    act(() => {
      vi.advanceTimersByTime(3000)
    })
    expect(JSON.parse(localStorage.getItem(STORAGE_KEY)!)).toEqual({ wins: 3, streak: 0 })
    expect(JSON.parse(localStorage.getItem(`${STORAGE_KEY}:daily`)!).recorded).toBe(true)
  })

  it('a practice loss cut short by New Game mid-reveal still resets the streak', () => {
    localStorage.setItem(STORAGE_KEY, JSON.stringify({ wins: 2, streak: 2 }))
    render(<GameWordGuess storageKey={STORAGE_KEY} />)
    vi.spyOn(Math, 'random').mockReturnValue(0)
    const answer = newGame(() => 0).answer
    fireEvent.click(screen.getByRole('button', { name: 'practice' }))
    const words = [...VALID_GUESSES].filter((w) => w !== answer).slice(0, 6)
    for (const w of words.slice(0, 5)) type(w)
    for (const ch of words[5]) fireEvent.keyDown(window, { key: ch })
    fireEvent.keyDown(window, { key: 'Enter' })
    fireEvent.click(screen.getByRole('button', { name: 'New Game' })) // mid-reveal of the losing guess
    act(() => {
      vi.advanceTimersByTime(3000)
    })
    expect(JSON.parse(localStorage.getItem(STORAGE_KEY)!)).toEqual({ wins: 2, streak: 0 })
  })

  it("yesterday's save is ignored (fresh board today)", () => {
    localStorage.setItem(
      `${STORAGE_KEY}:daily`,
      JSON.stringify({ date: '2000-01-01', answer: dailyAnswer(), guesses: wrongWords(1), recorded: true }),
    )
    render(<GameWordGuess storageKey={STORAGE_KEY} />)
    expect(rowText(0)).toBe('')
  })

  it('practice keeps unlimited New Game', () => {
    // 연습 판 정답은 Math.random — wrongWords(6)(ANSWERS 앞 6개)와 겹치면(≈1%) 지지 않고 이겨 버린다(CI #428 03:41 재현).
    // 마지막 정답으로 고정해 '틀린 6개'가 정말 틀리게 한다.
    vi.spyOn(Math, 'random').mockReturnValue(0.999999)
    render(<GameWordGuess storageKey={STORAGE_KEY} />)
    fireEvent.click(screen.getByRole('button', { name: 'practice' }))
    for (const w of wrongWords(6)) type(w)
    expect(screen.getByTestId('wordguess-lose')).toBeInTheDocument()
    fireEvent.click(screen.getByRole('button', { name: 'Try again' }))
    expect(screen.queryByTestId('wordguess-lose')).not.toBeInTheDocument()
    expect(rowText(0)).toBe('')
  })
})

describe('GameWordGuess baseline compatibility (storage, virtual keys, invalid words)', () => {
  beforeEach(() => {
    localStorage.clear()
    vi.useFakeTimers({ toFake: ['setTimeout', 'clearTimeout'] })
  })
  afterEach(() => {
    vi.useRealTimers()
    vi.restoreAllMocks()
  })

  it('renders 6x5 board and full QWERTY virtual keyboard, supports virtual key typing and backspace', () => {
    render(<GameWordGuess storageKey={STORAGE_KEY} />)
    expect(screen.getAllByTestId('wordguess-row')).toHaveLength(6)
    expect(screen.getAllByTestId('wordguess-tile')).toHaveLength(30)
    expect(screen.getByTestId('wordguess-key-enter')).toBeInTheDocument()
    expect(screen.getByTestId('wordguess-key-back')).toBeInTheDocument()

    fireEvent.click(screen.getByTestId('wordguess-key-c'))
    fireEvent.click(screen.getByTestId('wordguess-key-r'))
    fireEvent.click(screen.getByTestId('wordguess-key-a'))
    expect(rowText(0)).toBe('CRA')
    fireEvent.click(screen.getByTestId('wordguess-key-back'))
    expect(rowText(0)).toBe('CR')
  })

  it('rejects short words and non-dictionary words without advancing the row', () => {
    render(<GameWordGuess storageKey={STORAGE_KEY} />)
    type('abc')
    expect(rowText(0)).toBe('ABC')
    expect(rowText(1)).toBe('')

    // Clear and try an invalid 5-letter string
    for (let i = 0; i < 3; i++) fireEvent.keyDown(window, { key: 'Backspace' })
    type('zzzzz')
    expect(rowText(0)).toBe('ZZZZZ')
    expect(rowText(1)).toBe('')
  })

  it('preserves exact storage keys on Daily win and adds zero new storage keys', () => {
    render(<GameWordGuess storageKey={STORAGE_KEY} />)
    type(dailyAnswer())
    expect(screen.getByTestId('wordguess-win')).toBeInTheDocument()

    const keys = Object.keys(localStorage)
      .filter((k) => k !== 'vid')
      .sort()
    expect(keys).toEqual([
      'best:word-guess',
      'best:word-guess:daily',
      'best:word-guess:streak',
      'stats:word-guess',
    ])
    expect(JSON.parse(localStorage.getItem('best:word-guess')!)).toEqual({ wins: 1, streak: 1 })
    expect(JSON.parse(localStorage.getItem('stats:word-guess')!)).toMatchObject({
      plays: 1,
      wins: 1,
      dist: { '1': 1 },
    })
  })

  it('Practice win updates best:word-guess and stats:word-guess without touching daily keys', () => {
    vi.spyOn(Math, 'random').mockReturnValue(0)
    const practiceAnswer = newGame(() => 0).answer
    render(<GameWordGuess storageKey={STORAGE_KEY} />)
    fireEvent.click(screen.getByRole('button', { name: 'practice' }))
    type(practiceAnswer)
    expect(screen.getByTestId('wordguess-win')).toBeInTheDocument()

    const keys = Object.keys(localStorage)
      .filter((k) => k !== 'vid')
      .sort()
    expect(keys).toEqual(['best:word-guess', 'stats:word-guess'])
    expect(JSON.parse(localStorage.getItem('best:word-guess')!)).toEqual({ wins: 1, streak: 1 })
    expect(JSON.parse(localStorage.getItem('stats:word-guess')!)).toMatchObject({
      plays: 1,
      wins: 1,
      dist: { '1': 1 },
    })
  })
})

describe('GameWordGuess garden remaster (Ha · Hb · Hc)', () => {
  beforeEach(() => {
    localStorage.clear()
    vi.useFakeTimers({ toFake: ['setTimeout', 'clearTimeout'] })
  })
  afterEach(() => {
    vi.useRealTimers()
    vi.restoreAllMocks()
  })

  it('displays 2-pass duplicate-letter states with non-color cues, tile/key aria-labels, and active cursor', () => {
    // Fix Practice answer to "pilot" (index of 'pilot' in ANSWERS)
    vi.spyOn(Math, 'random').mockReturnValue(0)
    const firstAnswer = newGame(() => 0).answer // 'about'
    render(<GameWordGuess storageKey={STORAGE_KEY} />)
    fireEvent.click(screen.getByRole('button', { name: 'practice' }))

    // Initial active cursor is on tile 0
    const initialTiles = screen.getAllByTestId('wordguess-tile')
    expect(initialTiles[0]).toHaveAttribute('data-cursor', 'true')
    expect(initialTiles[0]).toHaveAttribute('aria-label', 'Next letter')

    // Submit a duplicate-letter guess against 'about': 'taint' -> t:absent (2-pass!), a:present, i:absent, n:absent, t:correct
    expect(firstAnswer).toBe('about')
    type('taint')

    const tiles = screen.getAllByTestId('wordguess-tile')
    expect(tiles[0]).toHaveAttribute('data-state', 'absent')
    expect(tiles[0]).toHaveAttribute('aria-label', 'T, not in word')
    expect(tiles[1]).toHaveAttribute('data-state', 'present')
    expect(tiles[1]).toHaveAttribute('aria-label', 'A, wrong spot')
    expect(tiles[2]).toHaveAttribute('data-state', 'absent')
    expect(tiles[2]).toHaveAttribute('aria-label', 'I, not in word')
    expect(tiles[3]).toHaveAttribute('data-state', 'absent')
    expect(tiles[4]).toHaveAttribute('data-state', 'correct')
    expect(tiles[4]).toHaveAttribute('aria-label', 'T, correct spot')

    // Non-color SVG cue inside evaluated tiles without polluting row textContent
    expect(tiles[4].querySelector('svg')).not.toBeNull()
    expect(rowText(0)).toBe('TAINT')

    // Keyboard reflects highest-rank state ('t' stays correct, 'a' present, 'i' absent)
    expect(screen.getByTestId('wordguess-key-t')).toHaveAttribute('aria-label', 'T, correct spot')
    expect(screen.getByTestId('wordguess-key-a')).toHaveAttribute('aria-label', 'A, wrong spot')
    expect(screen.getByTestId('wordguess-key-i')).toHaveAttribute('aria-label', 'I, not in word')
  })

  it('shows inline status toast for short words and invalid dictionary words and auto-clears', () => {
    render(<GameWordGuess storageKey={STORAGE_KEY} />)
    for (const ch of 'abc') fireEvent.keyDown(window, { key: ch })
    fireEvent.keyDown(window, { key: 'Enter' })
    expect(screen.getByTestId('wordguess-toast')).toHaveTextContent('Need 5 letters')
    expect(screen.getByTestId('wordguess-toast')).toHaveAttribute('role', 'status')

    for (let i = 0; i < 3; i++) fireEvent.keyDown(window, { key: 'Backspace' })
    for (const ch of 'zzzzz') fireEvent.keyDown(window, { key: ch })
    fireEvent.keyDown(window, { key: 'Enter' })
    expect(screen.getByTestId('wordguess-toast')).toHaveTextContent('Not in word list')

    act(() => {
      vi.advanceTimersByTime(2500)
    })
    expect(screen.queryByTestId('wordguess-toast')).not.toBeInTheDocument()
  })

  it('does not hijack Enter or Space when focus is on a button or link', () => {
    render(<GameWordGuess storageKey={STORAGE_KEY} />)
    for (const ch of 'zzzzz') fireEvent.keyDown(window, { key: ch })

    const practiceBtn = screen.getByRole('button', { name: 'practice' })
    practiceBtn.focus()
    const enterOnBtn = new KeyboardEvent('keydown', { key: 'Enter', bubbles: true, cancelable: true })
    practiceBtn.dispatchEvent(enterOnBtn)
    expect(enterOnBtn.defaultPrevented).toBe(false)
    expect(screen.queryByTestId('wordguess-toast')).not.toBeInTheDocument()

    const anchor = document.createElement('a')
    anchor.href = '#test'
    document.body.appendChild(anchor)
    anchor.focus()
    const spaceOnLink = new KeyboardEvent('keydown', { key: ' ', bubbles: true, cancelable: true })
    anchor.dispatchEvent(spaceOnLink)
    expect(spaceOnLink.defaultPrevented).toBe(false)
    document.body.removeChild(anchor)
  })

  it('requires 2-tap confirmation before resetting an in-progress Practice game and Escape cancels', () => {
    vi.spyOn(Math, 'random').mockReturnValue(0.999999) // 'zebra'
    render(<GameWordGuess storageKey={STORAGE_KEY} />)
    fireEvent.click(screen.getByRole('button', { name: 'practice' }))
    type('crane')
    expect(rowText(0)).toBe('CRANE')

    // First tap opens inline confirm without wiping the board
    fireEvent.click(screen.getByRole('button', { name: 'New Game' }))
    expect(screen.getByTestId('wg-reset-confirm')).toBeInTheDocument()
    expect(rowText(0)).toBe('CRANE')

    // Escape cancels
    fireEvent.keyDown(window, { key: 'Escape' })
    expect(screen.queryByTestId('wg-reset-confirm')).not.toBeInTheDocument()
    expect(rowText(0)).toBe('CRANE')

    // Second tap + Confirm resets the board
    fireEvent.click(screen.getByRole('button', { name: 'New Game' }))
    fireEvent.click(screen.getByRole('button', { name: 'Confirm' }))
    expect(screen.queryByTestId('wg-reset-confirm')).not.toBeInTheDocument()
    expect(rowText(0)).toBe('')
  })

  it('shows answer chip, mini guess grid, next goal coaching, and View board / Show result toggle on win and lose', () => {
    render(<GameWordGuess storageKey={STORAGE_KEY} />)
    const ans = dailyAnswer()
    type(ans)

    const winOverlay = screen.getByTestId('wordguess-win')
    expect(winOverlay).toBeVisible()
    expect(screen.getByTestId('wordguess-answer-chip')).toHaveTextContent(ans.toUpperCase())
    expect(screen.getByTestId('wordguess-result-grid')).toBeInTheDocument()
    expect(screen.getByTestId('wordguess-next-goal')).toBeInTheDocument()

    // View board hides the overlay and reveals Show result bar
    fireEvent.click(screen.getByTestId('wordguess-view-board'))
    expect(winOverlay).not.toBeVisible()
    expect(screen.getByTestId('wordguess-show-result')).toBeInTheDocument()

    // Show result re-opens the overlay
    fireEvent.click(screen.getByTestId('wordguess-show-result'))
    expect(winOverlay).toBeVisible()
  })

  it('unifies Streak/Day Streak in Daily mode without duplicate Practice header button', () => {
    render(<GameWordGuess storageKey={STORAGE_KEY} />)
    expect(screen.getByTestId('day-streak')).toBeInTheDocument()
    expect(screen.queryByText('Streak')).not.toBeInTheDocument()
  })

  it('places invalid-word toast inside dedicated non-overlapping slot between mode toggle and board', () => {
    render(<GameWordGuess storageKey={STORAGE_KEY} />)
    const slot = screen.getByTestId('wordguess-toast-slot')
    const board = screen.getByTestId('wordguess-board')
    const modeToggle = screen.getByTestId('wordguess-mode-toggle')

    expect(board.contains(slot)).toBe(false)
    expect(modeToggle.contains(slot)).toBe(false)
    expect(screen.queryByTestId('wordguess-toast')).not.toBeInTheDocument()

    for (const ch of 'zzzzz') fireEvent.keyDown(window, { key: ch })
    fireEvent.keyDown(window, { key: 'Enter' })

    const toast = screen.getByTestId('wordguess-toast')
    expect(slot.contains(toast)).toBe(true)
    expect(toast).toHaveTextContent('Not in word list')
  })

  it('shows contextual coaching and Share result (X/6) in balanced 1+2 action grid on lose', async () => {
    const writeText = vi.fn().mockResolvedValue(undefined)
    Object.defineProperty(navigator, 'clipboard', {
      value: { writeText },
      configurable: true,
    })

    // Fix Practice answer to 'about' (index 0) and open with 'audio' (3 hits: a:correct, u:present, o:present)
    vi.spyOn(Math, 'random').mockReturnValue(0)
    render(<GameWordGuess storageKey={STORAGE_KEY} />)
    fireEvent.click(screen.getByRole('button', { name: 'practice' }))

    for (const w of ['audio', 'crane', 'slate', 'pilot', 'crown', 'flame']) {
      type(w)
    }

    const loseOverlay = screen.getByTestId('wordguess-lose')
    expect(loseOverlay).toBeVisible()
    // Contextual coaching should NOT advise opening with common vowels/consonants after 'audio' hit 3 clues
    const coach = screen.getByTestId('wordguess-next-goal')
    expect(coach.textContent).not.toMatch(/opening with common vowels/i)
    expect(coach.textContent).toMatch(/remaining slots|repeated letters/i)

    // Balanced 2-column action grid with primary full-width CTA + Share result + View board
    const actions = screen.getByTestId('wordguess-result-actions')
    expect(actions.className).toContain('grid-cols-2')
    const shareBtn = screen.getByRole('button', { name: /Share result/i })
    expect(actions.contains(shareBtn)).toBe(true)

    await act(async () => {
      fireEvent.click(shareBtn)
    })
    expect(writeText).toHaveBeenCalledTimes(1)
    expect(writeText.mock.calls[0][0]).toContain('X/6')
  })

  it('indents QWERTY row 2 symmetrically, insets keycap cue icon, and aligns bottom legend symbols', () => {
    vi.spyOn(Math, 'random').mockReturnValue(0) // 'about'
    render(<GameWordGuess storageKey={STORAGE_KEY} />)
    fireEvent.click(screen.getByRole('button', { name: 'practice' }))
    type('taint')

    // Row 2 (A-L) has symmetric QWERTY padding while Row 1 (Q-P) does not
    const row0 = screen.getByTestId('wordguess-key-row-0')
    const row1 = screen.getByTestId('wordguess-key-row-1')
    expect(row0.className).not.toContain('px-[4.4%]')
    expect(row1.className).toContain('px-[4.4%]')

    // Evaluated keycap cue uses inset top-1 right-1
    const keyT = screen.getByTestId('wordguess-key-t')
    const cue = keyT.querySelector('[data-key-cue]')
    expect(cue).not.toBeNull()
    expect(cue?.className).toContain('right-1')
    expect(cue?.className).toContain('top-1')

    // Bottom legend matches tile/keyboard symbols and concise labels
    const legend = screen.getByTestId('wordguess-legend')
    expect(legend.textContent).toContain('✓ Spot on')
    expect(legend.textContent).toContain('○ Wrong spot')
    expect(legend.textContent).toContain('× Not in word')
    expect(legend.querySelectorAll('svg')).toHaveLength(3)
  })
})
