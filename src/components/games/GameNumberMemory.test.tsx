import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest'
import { render, screen, fireEvent, act } from '@testing-library/react'
import { GameNumberMemory } from './GameNumberMemory'

const STORAGE_KEY = 'best:number-memory'
const STATS_KEY = 'stats:number-memory'

// Fake-timer render loops are cheap but slow under heavy CI/dev load.
const TEST_TIMEOUT_MS = 20_000

function mockMatchMedia(reduced: boolean, desktop = false) {
  Object.defineProperty(window, 'matchMedia', {
    writable: true,
    configurable: true,
    value: vi.fn().mockImplementation((query: string) => ({
      matches:
        query === '(prefers-reduced-motion: reduce)'
          ? reduced
          : query === '(min-width: 640px)'
            ? desktop
            : false,
      media: query,
      onchange: null,
      addEventListener: vi.fn(),
      removeEventListener: vi.fn(),
      addListener: vi.fn(),
      removeListener: vi.fn(),
      dispatchEvent: vi.fn(),
    })),
  })
}

describe('GameNumberMemory', () => {
  beforeEach(() => {
    localStorage.clear()
    vi.useFakeTimers()
    mockMatchMedia(false, false)
    // rng 0 → every generated number is "1", then "10", "100", …
    vi.spyOn(Math, 'random').mockReturnValue(0)
  })

  afterEach(() => {
    vi.useRealTimers()
    vi.restoreAllMocks()
  })

  function startAndWaitForInput() {
    render(<GameNumberMemory storageKey={STORAGE_KEY} />)
    fireEvent.click(screen.getAllByRole('button', { name: 'Start' })[0])
    expect(screen.getByTestId('numbermemory-number')).toHaveTextContent('1')
    act(() => {
      vi.advanceTimersByTime(1300) // level 1 show window
    })
    expect(screen.getByTestId('numbermemory-input')).toBeInTheDocument()
  }

  function advanceToLevel2Input() {
    startAndWaitForInput()
    fireEvent.click(screen.getByRole('button', { name: 'Digit 1' }))
    fireEvent.click(screen.getByRole('button', { name: 'Submit answer' }))
    act(() => {
      vi.advanceTimersByTime(320) // 300ms correct flash → level 2 show
    })
    expect(screen.getByTestId('numbermemory-number')).toHaveTextContent('10')
    act(() => {
      vi.advanceTimersByTime(1600) // level 2 show window (1000 + 2*300)
    })
    expect(screen.getByTestId('numbermemory-input')).toBeInTheDocument()
  }

  it('shows a single Start CTA on idle with no duplicate Start buttons', () => {
    render(<GameNumberMemory storageKey={STORAGE_KEY} />)
    const startButtons = screen.getAllByRole('button', { name: 'Start' })
    expect(startButtons).toHaveLength(1)
  }, TEST_TIMEOUT_MS)

  it('does not re-flash the just-answered number as "Remember this" after a correct answer', () => {
    startAndWaitForInput()
    fireEvent.click(screen.getByRole('button', { name: 'Digit 1' }))
    fireEvent.click(screen.getByRole('button', { name: 'Submit answer' }))

    // Inside the 300ms correct-flash window: the old number must NOT be shown again.
    act(() => {
      vi.advanceTimersByTime(120)
    })
    expect(screen.queryByTestId('numbermemory-number')).not.toBeInTheDocument()
    expect(screen.queryByText('Remember this')).not.toBeInTheDocument()
    expect(screen.getByTestId('numbermemory-correct')).toBeInTheDocument()
    expect(screen.getByTestId('numbermemory-correct')).toHaveTextContent('Level 1 Cleared · Next: 2 digits')
    expect(screen.getByTestId('nm-plus-one')).toHaveTextContent('+1 Level')

    // After the flash, the NEW (2-digit) number is revealed.
    act(() => {
      vi.advanceTimersByTime(200)
    })
    expect(screen.getByTestId('numbermemory-number')).toHaveTextContent('10')
  }, TEST_TIMEOUT_MS)

  it('gives the board a fixed height with no aspect-[4/3] jump on game over', () => {
    startAndWaitForInput()
    fireEvent.click(screen.getByRole('button', { name: 'Digit 9' }))
    fireEvent.click(screen.getByRole('button', { name: 'Submit answer' }))
    expect(screen.getByTestId('game-over')).toBeInTheDocument()
    const board = screen.getByTestId('numbermemory-board')
    expect(board.className).not.toMatch(/aspect-\[4\/3\]/)
    expect(board.className).toMatch(/min-h-\[/)
  }, TEST_TIMEOUT_MS)

  it('renders digit-by-digit diff, cognitive benchmark, and saves best & stats keys', () => {
    advanceToLevel2Input()
    // Target is "10"; answer "19" (digit 1 match, digit 2 mismatch)
    fireEvent.keyDown(window, { key: '1' })
    fireEvent.keyDown(window, { key: '9' })
    fireEvent.keyDown(window, { key: 'Enter' })

    expect(screen.getByTestId('you-win')).toBeInTheDocument()
    expect(screen.getByTestId('nm-benchmark')).toBeInTheDocument()
    const diff = screen.getByTestId('nm-diff')
    expect(diff).toBeInTheDocument()
    expect(diff.querySelectorAll('[data-diff-status="match"]')).toHaveLength(1)
    expect(diff.querySelectorAll('[data-diff-status="mismatch"]')).toHaveLength(1)
    expect(diff).toHaveTextContent('Missed digit 2 (typed 9, expected 0)')

    // Backward-compatible storage contract
    expect(localStorage.getItem(STORAGE_KEY)).toBe('1')
    const statsRaw = localStorage.getItem(STATS_KEY)
    expect(statsRaw).not.toBeNull()
    const stats = JSON.parse(statsRaw!) as { plays: number; wins: number }
    expect(stats.plays).toBe(1)
    expect(stats.wins).toBe(0)
  }, TEST_TIMEOUT_MS)

  it('blocks Enter hijacking when focus is on a button (Mute / New / Keypad)', () => {
    startAndWaitForInput()
    fireEvent.keyDown(window, { key: '9' })
    const muteBtn = screen.getByTestId('nm-mute-btn')
    muteBtn.focus()

    // Pressing Enter while focused on Mute button must NOT submit or trigger game over
    fireEvent.keyDown(muteBtn, { key: 'Enter' })
    expect(screen.queryByTestId('game-over')).not.toBeInTheDocument()
    expect(screen.getByTestId('numbermemory-input')).toHaveTextContent('9')
  }, TEST_TIMEOUT_MS)

  it('blocks Ctrl / Meta / Alt digit combos and e.repeat key holds', () => {
    advanceToLevel2Input()
    fireEvent.keyDown(window, { key: '1', ctrlKey: true })
    fireEvent.keyDown(window, { key: '2', metaKey: true })
    fireEvent.keyDown(window, { key: '3', altKey: true })
    fireEvent.keyDown(window, { key: '4', repeat: true })
    expect(screen.getByTestId('numbermemory-input')).not.toHaveTextContent('1')
    expect(screen.getByTestId('numbermemory-input')).not.toHaveTextContent('2')
    expect(screen.getByTestId('numbermemory-input')).not.toHaveTextContent('3')
    expect(screen.getByTestId('numbermemory-input')).not.toHaveTextContent('4')

    // Plain single press works
    fireEvent.keyDown(window, { key: '1' })
    expect(screen.getByTestId('numbermemory-input')).toHaveTextContent('1')
  }, TEST_TIMEOUT_MS)

  it('enforces 400ms post-game-over shield against accidental Enter/Space/R and button taps', () => {
    startAndWaitForInput()
    fireEvent.keyDown(window, { key: '9' })
    fireEvent.keyDown(window, { key: 'Enter' })
    expect(screen.getByTestId('game-over')).toBeInTheDocument()

    // Within 400ms shield: Play Again click and Enter/Space/R must be blocked
    act(() => {
      vi.advanceTimersByTime(250)
    })
    fireEvent.click(screen.getByTestId('nm-play-again-btn'))
    fireEvent.keyDown(window, { key: 'Enter' })
    fireEvent.keyDown(window, { key: ' ' })
    fireEvent.keyDown(window, { key: 'r' })
    expect(screen.getByTestId('game-over')).toBeInTheDocument()

    // After 400ms shield lifts: Enter starts a fresh run
    act(() => {
      vi.advanceTimersByTime(200)
    })
    fireEvent.keyDown(window, { key: 'Enter' })
    expect(screen.queryByTestId('game-over')).not.toBeInTheDocument()
    expect(screen.getByTestId('numbermemory-number')).toHaveTextContent('1')
  }, TEST_TIMEOUT_MS)

  it('UX #8: asks confirmation before resetting during level >= 2, exposes modal dialog semantics, and blurs New button focus', () => {
    advanceToLevel2Input()
    const newBtn = screen.getByRole('button', { name: 'New' })
    newBtn.focus()
    expect(document.activeElement).toBe(newBtn)
    fireEvent.click(newBtn)

    // Keyboard-triggered New must immediately blur residual button focus to prevent Enter hijacking.
    expect(document.activeElement).not.toBe(newBtn)

    const dialog = screen.getByRole('dialog', { name: 'Restart game confirmation' })
    expect(dialog).toHaveAttribute('data-testid', 'nm-reset-confirm')
    expect(dialog).toHaveAttribute('aria-modal', 'true')

    // Cancel keeps current level 2 run intact
    fireEvent.click(screen.getByTestId('nm-reset-cancel'))
    expect(screen.queryByTestId('nm-reset-confirm')).not.toBeInTheDocument()
    expect(screen.getByTestId('level')).toHaveTextContent('2')

    // Confirm restarts cleanly to level 1 and clears residual button focus
    const newBtnAgain = screen.getByRole('button', { name: 'New' })
    newBtnAgain.focus()
    fireEvent.click(newBtnAgain)
    const acceptBtn = screen.getByTestId('nm-reset-accept')
    acceptBtn.focus()
    fireEvent.click(acceptBtn)
    expect(document.activeElement).not.toBe(acceptBtn)
    expect(screen.queryByTestId('nm-reset-confirm')).not.toBeInTheDocument()
    expect(screen.getByTestId('level')).toHaveTextContent('1')
    expect(screen.getByTestId('numbermemory-number')).toHaveTextContent('1')
  }, TEST_TIMEOUT_MS)

  it('blurs focused New button on direct level-1 restart so subsequent Enter submits cleanly', () => {
    startAndWaitForInput()
    const newBtn = screen.getByRole('button', { name: 'New' })
    newBtn.focus()
    expect(document.activeElement).toBe(newBtn)
    fireEvent.click(newBtn)
    expect(document.activeElement).not.toBe(newBtn)
    expect(screen.getByTestId('numbermemory-number')).toHaveTextContent('1')
  }, TEST_TIMEOUT_MS)

  it('pauses memorize countdown on window blur / visibilitychange and resumes cleanly on focus', () => {
    render(<GameNumberMemory storageKey={STORAGE_KEY} />)
    fireEvent.click(screen.getByTestId('nm-start-btn'))
    expect(screen.getByTestId('numbermemory-number')).toHaveTextContent('1')

    // Advance 400ms out of 1300ms, then blur window
    act(() => {
      vi.advanceTimersByTime(400)
      window.dispatchEvent(new Event('blur'))
    })
    expect(screen.getByTestId('numbermemory-board')).toHaveAttribute('data-paused', 'true')
    expect(screen.getByTestId('nm-paused-veil')).toBeInTheDocument()

    // While paused, advancing 5000ms must NOT transition to input
    act(() => {
      vi.advanceTimersByTime(5000)
    })
    expect(screen.queryByTestId('numbermemory-input')).not.toBeInTheDocument()

    // Focus resumes remaining ~900ms countdown
    act(() => {
      window.dispatchEvent(new Event('focus'))
    })
    expect(screen.getByTestId('numbermemory-board')).toHaveAttribute('data-paused', 'false')
    act(() => {
      vi.advanceTimersByTime(950)
    })
    expect(screen.getByTestId('numbermemory-input')).toBeInTheDocument()
  }, TEST_TIMEOUT_MS)

  it('respects prefers-reduced-motion: uses stepped non-animated bar and no stuck animations', () => {
    mockMatchMedia(true, false)
    render(<GameNumberMemory storageKey={STORAGE_KEY} />)
    fireEvent.click(screen.getByTestId('nm-start-btn'))
    const fill = screen.getByTestId('nm-countdown-fill')
    expect(fill.className).not.toContain('nm-bar-run')
    act(() => {
      vi.advanceTimersByTime(1300)
    })
    expect(screen.getByTestId('numbermemory-input')).toBeInTheDocument()
  }, TEST_TIMEOUT_MS)
})
