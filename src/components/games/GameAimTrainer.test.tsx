import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest'
import { render, screen, fireEvent, within, act } from '@testing-library/react'
import { GameAimTrainer } from './GameAimTrainer'
import { statsKey } from '@/lib/gameStats'
import { DEFAULT_TARGET_COUNT } from '@/lib/games/aim/engine'
import { HIT_FEEDBACK_MS, MISS_FEEDBACK_MS, POINTER_COMPAT_CLICK_MS } from '@/lib/games/aim/garden'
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
    vi.useRealTimers()
    vi.restoreAllMocks()
    Object.defineProperty(document, 'hidden', { configurable: true, value: false })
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
    expect(screen.getByTestId('accuracy').textContent).toBe('100%') // 1 hit, 0 misses
  })

  it('an empty-space click during play still counts as exactly 1 miss', () => {
    render(<GameAimTrainer storageKey={STORAGE_KEY} />)
    startFromBoard()
    fireEvent.click(screen.getByTestId('aim-target'))
    fireEvent.click(screen.getByTestId('aim-area'))
    expect(screen.getByTestId('accuracy').textContent).toBe('50%') // 1 hit, 1 miss
  })

  it('a perfect run started from the in-board Start shows 100% accuracy on the result screen', () => {
    render(<GameAimTrainer storageKey={STORAGE_KEY} />)
    startFromBoard()
    for (let i = 0; i < DEFAULT_TARGET_COUNT; i++) fireEvent.click(screen.getByTestId('aim-target'))
    expect(screen.getByTestId('aim-results')).toHaveTextContent('100% accuracy')
  })

  it('does not overwrite a higher existing best, but still records the play with Complete! win metrics', () => {
    localStorage.setItem(STORAGE_KEY, '999999') // effectively unbeatable tps
    render(<GameAimTrainer storageKey={STORAGE_KEY} />)
    completeRun()

    expect(screen.getByText('Complete!')).toBeInTheDocument()
    expect(screen.queryByText('New best!')).not.toBeInTheDocument()
    expect(screen.getByTestId('result-tps')).toHaveTextContent('targets/sec')
    expect(screen.getByTestId('result-time')).toHaveTextContent('s')
    expect(screen.getByTestId('result-avg-ms')).toHaveTextContent('ms avg')
    expect(screen.getByTestId('result-coaching').textContent?.length).toBeGreaterThan(0)
    // Complete! is rendered in cozy win style, never red neon lose tone
    const overlay = screen.getByTestId('aim-results')
    expect(overlay.innerHTML).not.toContain('var(--neon-red)')
    expect(localStorage.getItem(STORAGE_KEY)).toBe('999999')

    const stats = JSON.parse(localStorage.getItem(statsKey('aim-trainer')) ?? '{}')
    expect(stats).toEqual({ plays: 1, wins: 0 })
  })

  it('blocks the 131 t/s Enter/Space keyboard cheat completely (target is pointer-only and never retains focus)', () => {
    vi.useFakeTimers()
    render(<GameAimTrainer storageKey={STORAGE_KEY} />)
    startFromBoard()

    const firstTarget = screen.getByTestId('aim-target')
    expect(firstTarget).toHaveAttribute('tabindex', '-1')
    fireEvent.pointerDown(firstTarget, { isPrimary: true, button: 0, pointerType: 'mouse' })
    expect(screen.getByTestId('hits')).toHaveTextContent('1/30')
    expect(document.activeElement).not.toBe(screen.getByTestId('aim-target'))

    // Expire pointer compat window so the Enter/Space click guard (lastBlockedTargetKeyAtRef) is directly tested
    act(() => {
      vi.advanceTimersByTime(POINTER_COMPAT_CLICK_MS + 10)
    })

    // Even if focused programmatically, Enter / Space + synthesized click on target or window must NEVER hit targets
    const secondTarget = screen.getByTestId('aim-target')
    secondTarget.focus()
    for (let i = 0; i < DEFAULT_TARGET_COUNT; i++) {
      fireEvent.keyDown(secondTarget, { key: 'Enter' })
      fireEvent.click(secondTarget)
      fireEvent.keyDown(secondTarget, { key: ' ' })
      fireEvent.click(secondTarget)
      fireEvent.keyDown(window, { key: 'Enter' })
      fireEvent.keyDown(window, { key: ' ' })
    }
    expect(screen.getByTestId('hits')).toHaveTextContent('1/30')
    expect(screen.queryByTestId('aim-results')).not.toBeInTheDocument()
  })

  it('guards non-primary multi-touch pointers and deduplicates 500ms compat click on target & area', () => {
    vi.useFakeTimers()
    render(<GameAimTrainer storageKey={STORAGE_KEY} />)
    startFromBoard()

    // Non-primary finger tap must be ignored on target and area
    fireEvent.pointerDown(screen.getByTestId('aim-target'), { isPrimary: false, button: 0, pointerType: 'touch' })
    fireEvent.pointerDown(screen.getByTestId('aim-area'), { isPrimary: false, button: 0, pointerType: 'touch' })
    expect(screen.getByTestId('hits')).toHaveTextContent('0/30')
    expect(screen.getByTestId('accuracy')).toHaveTextContent('0%')

    // Right-click on mouse must be ignored
    fireEvent.pointerDown(screen.getByTestId('aim-target'), { isPrimary: true, button: 2, pointerType: 'mouse' })
    expect(screen.getByTestId('hits')).toHaveTextContent('0/30')

    // Primary pointer hit registers 1 hit; follow-up compat click within 500ms on target OR area is ignored
    fireEvent.pointerDown(screen.getByTestId('aim-target'), { isPrimary: true, button: 0, pointerType: 'touch' })
    expect(screen.getByTestId('hits')).toHaveTextContent('1/30')
    fireEvent.click(screen.getByTestId('aim-target'))
    fireEvent.click(screen.getByTestId('aim-area'))
    expect(screen.getByTestId('hits')).toHaveTextContent('1/30')
    expect(screen.getByTestId('accuracy')).toHaveTextContent('100%')

    // Long-press (>=500ms) on empty aim-area followed by pointerUp + compat click must count as exactly 1 miss
    fireEvent.pointerDown(screen.getByTestId('aim-area'), { isPrimary: true, button: 0, pointerType: 'touch' })
    expect(screen.getByTestId('accuracy')).toHaveTextContent('50%')
    act(() => {
      vi.advanceTimersByTime(POINTER_COMPAT_CLICK_MS + 100)
    })
    fireEvent.pointerUp(screen.getByTestId('aim-area'), { isPrimary: true, button: 0, pointerType: 'touch' })
    fireEvent.click(screen.getByTestId('aim-area'))
    expect(screen.getByTestId('accuracy')).toHaveTextContent('50%')

    // After 500ms compat window expires from pointerUp, click works again
    act(() => {
      vi.advanceTimersByTime(POINTER_COMPAT_CLICK_MS + 10)
    })
    fireEvent.click(screen.getByTestId('aim-target'))
    expect(screen.getByTestId('hits')).toHaveTextContent('2/30')
  })

  it('enforces global keyboard focus guards (typing target, external button, modifiers, repeat) and supports Space start/restart', () => {
    const { container } = render(
      <div>
        <button type="button" data-testid="external-btn">
          External
        </button>
        <input type="text" data-testid="external-input" aria-label="Name" />
        <GameAimTrainer storageKey={STORAGE_KEY} />
      </div>,
    )

    // External interactive button or typing input must block Space start
    const extBtn = screen.getByTestId('external-btn')
    const extInput = screen.getByTestId('external-input')
    fireEvent.keyDown(extBtn, { key: ' ' })
    fireEvent.keyDown(extInput, { key: ' ' })
    fireEvent.keyDown(window, { key: ' ', repeat: true })
    fireEvent.keyDown(window, { key: ' ', ctrlKey: true })
    fireEvent.keyDown(window, { key: ' ', metaKey: true })
    fireEvent.keyDown(window, { key: ' ', altKey: true })
    expect(screen.queryByTestId('aim-target')).not.toBeInTheDocument()

    // Plain Space on window starts the run cleanly
    fireEvent.keyDown(window, { key: ' ' })
    expect(screen.getByTestId('aim-target')).toBeInTheDocument()

    // Complete run and verify Space restarts cleanly from done
    for (let i = 0; i < DEFAULT_TARGET_COUNT; i++) {
      fireEvent.click(screen.getByTestId('aim-target'))
    }
    expect(screen.getByTestId('aim-results')).toBeInTheDocument()
    expect(container.querySelector('[data-aim-root]')?.contains(document.activeElement)).toBe(false)

    fireEvent.keyDown(window, { key: ' ' })
    expect(screen.queryByTestId('aim-results')).not.toBeInTheDocument()
    expect(screen.getByTestId('aim-target')).toBeInTheDocument()
  })

  it('shows visual hit ms & miss X feedback and auto-cleans timers even under prefers-reduced-motion', () => {
    vi.useFakeTimers()
    const origMatchMedia = window.matchMedia
    window.matchMedia = vi.fn().mockImplementation((query: string) => ({
      matches: query.includes('prefers-reduced-motion'),
      media: query,
      addEventListener: vi.fn(),
      removeEventListener: vi.fn(),
      addListener: vi.fn(),
      removeListener: vi.fn(),
      dispatchEvent: vi.fn(),
      onchange: null,
    })) as unknown as typeof window.matchMedia

    try {
      render(<GameAimTrainer storageKey={STORAGE_KEY} />)
      startFromBoard()

      // Hit feedback appears immediately (static under reduced-motion) and auto-cleans
      fireEvent.click(screen.getByTestId('aim-target'))
      expect(screen.getByTestId('aim-hit-feedback')).toBeInTheDocument()
      expect(screen.getByTestId('aim-hit-ms')).toHaveTextContent('ms')

      // Miss X marker appears on empty-space click and auto-cleans
      fireEvent.click(screen.getByTestId('aim-area'))
      expect(screen.getByTestId('aim-miss-marker')).toBeInTheDocument()

      act(() => {
        vi.advanceTimersByTime(HIT_FEEDBACK_MS + 20)
      })
      expect(screen.queryByTestId('aim-hit-feedback')).not.toBeInTheDocument()

      act(() => {
        vi.advanceTimersByTime(MISS_FEEDBACK_MS + 20)
      })
      expect(screen.queryByTestId('aim-miss-marker')).not.toBeInTheDocument()
    } finally {
      window.matchMedia = origMatchMedia
    }
  })

  it('implements UX #8 2-tap Restart confirmation with Escape cancel and disabled idle/done Restart', () => {
    render(<GameAimTrainer storageKey={STORAGE_KEY} />)
    const restartBtn = screen.getByRole('button', { name: 'Restart' })
    expect(restartBtn).toBeDisabled()

    startFromBoard()
    expect(restartBtn).toBeEnabled()
    fireEvent.click(screen.getByTestId('aim-target'))
    expect(screen.getByTestId('hits')).toHaveTextContent('1/30')

    // First tap opens confirmation without losing progress
    fireEvent.click(restartBtn)
    expect(screen.getByTestId('aim-reset-confirm')).toBeInTheDocument()
    expect(screen.getByTestId('hits')).toHaveTextContent('1/30')

    // Escape cancels confirmation and preserves progress
    fireEvent.keyDown(window, { key: 'Escape' })
    expect(screen.queryByTestId('aim-reset-confirm')).not.toBeInTheDocument()
    expect(screen.getByTestId('hits')).toHaveTextContent('1/30')

    // Second tap -> Confirm resets to idle (0/30) and disables Restart again
    fireEvent.click(restartBtn)
    fireEvent.click(screen.getByRole('button', { name: 'Confirm' }))
    expect(screen.getByTestId('hits')).toHaveTextContent('0/30')
    expect(screen.getByRole('button', { name: 'Restart' })).toBeDisabled()
  })

  it('pauses the timer on visibilitychange hidden and resumes cleanly without counting hidden time', () => {
    let now = 1000
    vi.spyOn(performance, 'now').mockImplementation(() => now)

    render(<GameAimTrainer storageKey={STORAGE_KEY} />)
    startFromBoard()
    now = 1500 // 500ms elapsed
    Object.defineProperty(document, 'hidden', { configurable: true, value: true })
    fireEvent(document, new Event('visibilitychange'))

    expect(screen.getByTestId('aim-resume')).toBeInTheDocument()
    // 10 seconds pass while tab is hidden
    now = 11500
    fireEvent.click(screen.getByTestId('aim-resume'))
    // Finish 500ms after resume -> total time should be 1000ms (1.0s), NOT 11.0s
    now = 12000
    for (let i = 0; i < DEFAULT_TARGET_COUNT; i++) {
      fireEvent.click(screen.getByTestId('aim-target'))
    }
    expect(screen.getByTestId('result-time')).toHaveTextContent('1.0s')
  })

  it('cleans up pending timers, rAF, and AudioContext on unmount without errors', () => {
    vi.useFakeTimers()
    const closeSpy = vi.fn().mockResolvedValue(undefined)
    const fakeCtx = {
      state: 'running',
      currentTime: 0,
      destination: {},
      resume: vi.fn().mockResolvedValue(undefined),
      close: closeSpy,
      createGain: () => ({
        gain: { value: 0, setValueAtTime: vi.fn(), exponentialRampToValueAtTime: vi.fn() },
        connect: vi.fn().mockReturnThis(),
      }),
      createOscillator: () => ({
        type: 'sine',
        frequency: { setValueAtTime: vi.fn(), exponentialRampToValueAtTime: vi.fn() },
        connect: vi.fn().mockReturnThis(),
        start: vi.fn(),
        stop: vi.fn(),
      }),
    }
    const origAC = window.AudioContext
    // @ts-expect-error test mock
    window.AudioContext = vi.fn(() => fakeCtx)

    try {
      const clearTimeoutSpy = vi.spyOn(window, 'clearTimeout')
      const { unmount } = render(<GameAimTrainer storageKey={STORAGE_KEY} />)
      startFromBoard()
      fireEvent.click(screen.getByTestId('aim-target'))
      fireEvent.click(screen.getByTestId('aim-area'))

      unmount()
      expect(clearTimeoutSpy).toHaveBeenCalled()
      expect(closeSpy).toHaveBeenCalled()
    } finally {
      window.AudioContext = origAC
    }
  })
})
