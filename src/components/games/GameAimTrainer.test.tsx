import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest'
import { render, screen, fireEvent, within, act } from '@testing-library/react'
import { GameAimTrainer } from './GameAimTrainer'
import { statsKey } from '@/lib/gameStats'
import { DEFAULT_TARGET_COUNT } from '@/lib/games/aim/engine'
import {
  HIT_FEEDBACK_MS,
  MISS_FEEDBACK_MS,
  OVERLAY_POINTER_GUARD_MS,
  POINTER_COMPAT_CLICK_MS,
} from '@/lib/games/aim/garden'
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

  it('blocks target #30 pointerDown compat click (<500ms) on Play again and overlay links, while allowing click after 500ms and AT/Space immediately', () => {
    vi.useFakeTimers()
    const { container } = render(<GameAimTrainer storageKey={STORAGE_KEY} />)
    startFromBoard()

    // Hit targets 1..29
    for (let i = 0; i < DEFAULT_TARGET_COUNT - 1; i++) {
      fireEvent.pointerDown(screen.getByTestId('aim-target'), {
        isPrimary: true,
        button: 0,
        pointerType: 'touch',
      })
      fireEvent.pointerUp(window, { isPrimary: true, button: 0, pointerType: 'touch' })
    }

    // Target #30 touch pointerDown mounts GameOverlay synchronously under the finger
    fireEvent.pointerDown(screen.getByTestId('aim-target'), {
      isPrimary: true,
      button: 0,
      pointerType: 'touch',
    })
    expect(screen.getByTestId('aim-results')).toBeInTheDocument()
    const root = container.querySelector('[data-aim-root]')
    expect(root).toHaveAttribute('data-overlay-guard', 'true')

    // touchend / pointerUp + compat click (detail: 1) lands on Play again within 500ms -> MUST be blocked
    fireEvent.pointerUp(window, { isPrimary: true, button: 0, pointerType: 'touch' })
    act(() => {
      vi.advanceTimersByTime(35)
    })
    const playAgain = screen.getByRole('button', { name: 'Play again' })
    fireEvent.click(playAgain, { detail: 1 })
    expect(screen.getByTestId('aim-results')).toBeInTheDocument()

    // Synthetic link click inside aim-results within 500ms (e.g. Next link) is also prevented by capture guard
    const fakeNext = document.createElement('a')
    fakeNext.href = '#next-game'
    screen.getByTestId('aim-results').appendChild(fakeNext)
    const linkClick = new MouseEvent('click', { bubbles: true, cancelable: true, detail: 1 })
    fakeNext.dispatchEvent(linkClick)
    expect(linkClick.defaultPrevented).toBe(true)

    // Pointer-events guard attribute clears after OVERLAY_POINTER_GUARD_MS (400ms), while click guard still protects up to 500ms
    act(() => {
      vi.advanceTimersByTime(OVERLAY_POINTER_GUARD_MS)
    })
    expect(root).not.toHaveAttribute('data-overlay-guard')
    fireEvent.click(playAgain, { detail: 1 })
    expect(screen.getByTestId('aim-results')).toBeInTheDocument()

    // After full 500ms window expires, normal pointer tap/click on Play again restarts cleanly
    act(() => {
      vi.advanceTimersByTime(POINTER_COMPAT_CLICK_MS)
    })
    fireEvent.pointerDown(playAgain, { isPrimary: true, button: 0, pointerType: 'touch' })
    fireEvent.click(playAgain, { detail: 1 })
    expect(screen.queryByTestId('aim-results')).not.toBeInTheDocument()
    expect(screen.getByTestId('aim-target')).toBeInTheDocument()

    // Complete another run via pointerDown and verify keyboard/AT click (detail: 0) works IMMEDIATELY
    for (let i = 0; i < DEFAULT_TARGET_COUNT; i++) {
      fireEvent.pointerDown(screen.getByTestId('aim-target'), {
        isPrimary: true,
        button: 0,
        pointerType: 'touch',
      })
    }
    expect(screen.getByTestId('aim-results')).toBeInTheDocument()
    fireEvent.click(screen.getByRole('button', { name: 'Play again' }), { detail: 0 })
    expect(screen.queryByTestId('aim-results')).not.toBeInTheDocument()
    expect(screen.getByTestId('aim-target')).toBeInTheDocument()
  })

  it('differentiates New best! (confetti + NEW PB badge + positive delta) vs regular Complete! (no confetti + negative delta) and shows Max streak & Misses', () => {
    let now = 0
    vi.spyOn(performance, 'now').mockImplementation(() => now)

    // Existing PB of 5.0 t/s
    localStorage.setItem(STORAGE_KEY, '5.0')
    render(<GameAimTrainer storageKey={STORAGE_KEY} />)
    startFromBoard()

    // Hit 10, miss 2, hit remaining 20 -> maxStreak = 20, misses = 2
    for (let i = 0; i < 10; i++) {
      now += 200
      fireEvent.click(screen.getByTestId('aim-target'))
    }
    fireEvent.click(screen.getByTestId('aim-area'))
    fireEvent.click(screen.getByTestId('aim-area'))
    for (let i = 0; i < DEFAULT_TARGET_COUNT - 10; i++) {
      now += 250
      fireEvent.click(screen.getByTestId('aim-target'))
    }
    // Elapsed = 10*200 + 20*250 = 7000ms -> 30 / 7 = 4.285 t/s (floored 4.2, -0.8 t/s to PB)
    const completeOverlay = screen.getByTestId('aim-results')
    expect(screen.getByText('Complete!')).toBeInTheDocument()
    expect(screen.queryByTestId('result-record-badge')).not.toBeInTheDocument()
    // Regular Complete! uses variant="draw" -> NO confetti canvas
    expect(completeOverlay.querySelector('canvas')).toBeNull()
    expect(screen.getByTestId('result-breakdown')).toHaveTextContent('Max streak 20')
    expect(screen.getByTestId('result-breakdown')).toHaveTextContent('Misses 2')
    expect(screen.getByTestId('result-pb-delta')).toHaveTextContent('-0.8 t/s to PB')

    // Now beat PB: finish in 5000ms -> 6.0 t/s (+1.0 t/s vs prev best), 0 misses, maxStreak 30
    fireEvent.click(screen.getByRole('button', { name: 'Play again' }))
    for (let i = 0; i < DEFAULT_TARGET_COUNT - 1; i++) {
      fireEvent.click(screen.getByTestId('aim-target'))
    }
    now += 5000
    fireEvent.click(screen.getByTestId('aim-target'))

    const newBestOverlay = screen.getByTestId('aim-results')
    expect(screen.getByText('New best!')).toBeInTheDocument()
    expect(screen.getByTestId('result-record-badge')).toHaveTextContent('NEW PB')
    // New best! uses variant="win" -> Confetti canvas renders
    expect(newBestOverlay.querySelector('canvas')).not.toBeNull()
    expect(screen.getByTestId('result-breakdown')).toHaveTextContent('Max streak 30')
    expect(screen.getByTestId('result-breakdown')).toHaveTextContent('Misses 0')
    expect(screen.getByTestId('result-pb-delta')).toHaveTextContent('+1.0 t/s vs prev best')
  })

  it('splits mobile Tap vs desktop Click hint copy cleanly and renders start card paper backdrop', () => {
    render(<GameAimTrainer storageKey={STORAGE_KEY} />)

    expect(screen.getByTestId('aim-start-card')).toBeInTheDocument()
    const touchHint = screen.getByTestId('aim-hint-touch')
    const desktopHint = screen.getByTestId('aim-hint-desktop')
    expect(touchHint).toHaveClass('sm:hidden')
    expect(desktopHint).toHaveClass('hidden', 'sm:inline')
    expect(touchHint.textContent).toMatch(/Tap Start/i)
    expect(touchHint.textContent).not.toMatch(/click|space/i)
    expect(desktopHint.textContent).toMatch(/Click Start/i)
    expect(desktopHint.textContent).not.toMatch(/\btap\b/i)

    startFromBoard()
    expect(screen.getByTestId('aim-hint-touch').textContent).toMatch(/Tap targets/i)
    expect(screen.getByTestId('aim-hint-touch').textContent).not.toMatch(/click|space/i)
    expect(screen.getByTestId('aim-hint-desktop').textContent).toMatch(/Click targets/i)
    expect(screen.getByTestId('aim-hint-desktop').textContent).not.toMatch(/\btap\b/i)
  })
})
