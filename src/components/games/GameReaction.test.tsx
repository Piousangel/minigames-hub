import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest'
import { render, screen, fireEvent, act } from '@testing-library/react'
import { GameReaction } from './GameReaction'
import { statsKey } from '@/lib/gameStats'
import { MAX_DELAY, MIN_DELAY } from '@/lib/games/reaction/engine'

const STORAGE_KEY = 'best:reaction-time'

function setHidden(hidden: boolean) {
  Object.defineProperty(document, 'hidden', { configurable: true, get: () => hidden })
  act(() => {
    document.dispatchEvent(new Event('visibilitychange'))
  })
}

function mockMatchMedia(reduced: boolean) {
  Object.defineProperty(window, 'matchMedia', {
    writable: true,
    configurable: true,
    value: vi.fn((query: string) => ({
      matches: reduced && query.includes('prefers-reduced-motion'),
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

function installFakeAudioContext() {
  let createdCount = 0
  const closeSpy = vi.fn(() => Promise.resolve())
  const resumeSpy = vi.fn(() => Promise.resolve())
  const suspendSpy = vi.fn(() => Promise.resolve())

  class FakeAudioContext {
    constructor() {
      createdCount += 1
    }
    state: AudioContextState = 'running'
    currentTime = 10
    destination = {} as AudioDestinationNode
    createGain() {
      return {
        gain: {
          value: 1,
          setValueAtTime: vi.fn(),
          exponentialRampToValueAtTime: vi.fn(),
        },
        connect: vi.fn().mockReturnThis(),
      }
    }
    createOscillator() {
      return {
        type: 'triangle',
        frequency: {
          setValueAtTime: vi.fn(),
          exponentialRampToValueAtTime: vi.fn(),
        },
        connect: vi.fn().mockReturnThis(),
        start: vi.fn(),
        stop: vi.fn(),
      }
    }
    resume = resumeSpy
    suspend = suspendSpy
    close = closeSpy
  }

  Object.defineProperty(window, 'AudioContext', {
    writable: true,
    configurable: true,
    value: FakeAudioContext,
  })

  return {
    get createdCount() {
      return createdCount
    },
    closeSpy,
  }
}

const statValue = (label: string) =>
  screen.getByText(label).parentElement!.textContent!.replace(label, '').trim()

describe('GameReaction', () => {
  let audioSpies: ReturnType<typeof installFakeAudioContext>

  beforeEach(() => {
    localStorage.clear()
    mockMatchMedia(false)
    vi.useFakeTimers()
    vi.spyOn(Math, 'random').mockReturnValue(0) // delayMs = MIN_DELAY, deterministic
    audioSpies = installFakeAudioContext()
  })

  afterEach(() => {
    vi.useRealTimers()
    vi.restoreAllMocks()
    setHidden(false)
  })

  function playOneRound(reactionMs: number) {
    const pad = screen.getByTestId('reaction-pad')
    fireEvent.click(pad) // idle -> waiting
    let now = 1000
    vi.spyOn(performance, 'now').mockImplementation(() => now)
    act(() => {
      vi.advanceTimersByTime(MIN_DELAY) // waiting -> ready (green)
    })
    now = 1000 + reactionMs
    fireEvent.click(pad) // ready -> result
  }

  it('records a new best, persists it, and shows the New best overlay on the first attempt', () => {
    render(<GameReaction storageKey={STORAGE_KEY} />)
    playOneRound(180)

    expect(screen.getByTestId('reaction-ms')).toHaveTextContent('180 ms')
    expect(screen.getByTestId('new-best')).toBeInTheDocument()
    expect(localStorage.getItem(STORAGE_KEY)).toBe('180')

    const stats = JSON.parse(localStorage.getItem(statsKey('reaction-time')) ?? '{}')
    expect(stats).toEqual({ plays: 1, wins: 0 })
  })

  it('does not re-show New best on a slower second attempt, but still records the play', () => {
    localStorage.setItem(STORAGE_KEY, '150')
    render(<GameReaction storageKey={STORAGE_KEY} />)
    playOneRound(220)

    expect(screen.getByTestId('reaction-ms')).toHaveTextContent('220 ms')
    expect(screen.queryByTestId('new-best')).not.toBeInTheDocument()
    expect(localStorage.getItem(STORAGE_KEY)).toBe('150') // unchanged — 220ms didn't beat 150ms

    const stats = JSON.parse(localStorage.getItem(statsKey('reaction-time')) ?? '{}')
    expect(stats).toEqual({ plays: 1, wins: 0 }) // recordResult still fires on a non-best round
  })

  it('clicking during the waiting (red) phase fails the attempt as "too soon" without recording a result', () => {
    render(<GameReaction storageKey={STORAGE_KEY} />)
    const pad = screen.getByTestId('reaction-pad')
    fireEvent.click(pad) // idle -> waiting
    fireEvent.click(pad) // waiting -> early (clicked before green)

    expect(screen.getByText('Too soon!')).toBeInTheDocument()
    expect(localStorage.getItem(statsKey('reaction-time'))).toBeNull()
  })

  it('removes 200ms CSS color transitions and measures immediately on pointerDown without double-firing on long-press click', () => {
    render(<GameReaction storageKey={STORAGE_KEY} />)
    const pad = screen.getByTestId('reaction-pad')

    // Zero 200ms CSS color transition class; tactile active: feedback class preserved
    expect(pad.className).not.toMatch(/transition-colors|duration-200/)
    expect(pad.className).toMatch(/active:/)

    // Start via pointerDown + long press + compat click -> must NOT double-fire into "Too soon!"
    fireEvent.pointerDown(pad, { button: 0, isPrimary: true })
    expect(pad).toHaveAttribute('data-phase', 'waiting')
    act(() => {
      vi.advanceTimersByTime(600)
    })
    fireEvent.pointerUp(pad, { button: 0, isPrimary: true })
    fireEvent.click(pad, { detail: 1 })
    expect(pad).toHaveAttribute('data-phase', 'waiting')

    // Arm green at t=2000
    let now = 2000
    vi.spyOn(performance, 'now').mockImplementation(() => now)
    act(() => {
      vi.advanceTimersByTime(MIN_DELAY)
    })
    expect(pad).toHaveAttribute('data-phase', 'ready')

    // React on pointerDown at t=2145, then hold 300ms before pointerUp + click
    now = 2145
    fireEvent.pointerDown(pad, { button: 0, isPrimary: true })
    expect(pad).toHaveAttribute('data-phase', 'result')
    expect(screen.getByTestId('reaction-ms')).toHaveTextContent('145 ms')
    expect(screen.getByTestId('reaction-tier')).toHaveTextContent('Lightning')

    now = 2445
    fireEvent.pointerUp(pad, { button: 0, isPrimary: true })
    fireEvent.click(pad, { detail: 1 })
    // Still result (did NOT double-fire back into waiting!)
    expect(pad).toHaveAttribute('data-phase', 'result')
    expect(screen.getByTestId('reaction-ms')).toHaveTextContent('145 ms')
  })

  it('blocks delayed mobile compat click (50ms after pointerUp), ignores secondary multitouch (isPrimary: false), and allows keyboard/AT click (detail: 0)', () => {
    localStorage.setItem(STORAGE_KEY, '120')
    render(<GameReaction storageKey={STORAGE_KEY} />)
    const pad = screen.getByTestId('reaction-pad')

    // Secondary touch finger (isPrimary: false) must be ignored in idle
    fireEvent.pointerDown(pad, { button: 0, isPrimary: false })
    expect(pad).toHaveAttribute('data-phase', 'idle')

    // Primary touch: pointerDown -> pointerUp -> 50ms mobile delay -> compat click(detail: 1) must NOT double-fire into early
    fireEvent.pointerDown(pad, { button: 0, isPrimary: true })
    expect(pad).toHaveAttribute('data-phase', 'waiting')
    fireEvent.pointerUp(window, { button: 0, isPrimary: true })
    // Secondary pointerUp must not cancel guard either
    fireEvent.pointerUp(window, { button: 0, isPrimary: false })
    act(() => {
      vi.advanceTimersByTime(50)
    })
    fireEvent.click(pad, { detail: 1 })
    expect(pad).toHaveAttribute('data-phase', 'waiting')

    // Secondary touch finger during waiting must NOT trigger "Too soon!"
    fireEvent.pointerDown(pad, { button: 0, isPrimary: false })
    expect(pad).toHaveAttribute('data-phase', 'waiting')

    // Arm green -> primary touch reacts -> pointerUp -> 50ms delay -> compat click(detail: 1) must NOT double-fire back into waiting
    let now = 3000
    vi.spyOn(performance, 'now').mockImplementation(() => now)
    act(() => {
      vi.advanceTimersByTime(MIN_DELAY)
    })
    expect(pad).toHaveAttribute('data-phase', 'ready')

    now = 3190
    fireEvent.pointerDown(pad, { button: 0, isPrimary: true })
    expect(pad).toHaveAttribute('data-phase', 'result')
    expect(screen.getByTestId('reaction-ms')).toHaveTextContent('190 ms')

    fireEvent.pointerUp(window, { button: 0, isPrimary: true })
    act(() => {
      vi.advanceTimersByTime(50)
    })
    fireEvent.click(pad, { detail: 1 })
    expect(pad).toHaveAttribute('data-phase', 'result')

    // Keyboard / assistive technology click (detail: 0) works immediately even within 500ms after a pointerUp with no compat click
    fireEvent.pointerDown(pad, { button: 0, isPrimary: true }) // result -> waiting
    fireEvent.pointerUp(window, { button: 0, isPrimary: true })
    act(() => {
      vi.advanceTimersByTime(20)
    })
    fireEvent.click(pad, { detail: 0 }) // waiting -> early via AT/keyboard click
    expect(pad).toHaveAttribute('data-phase', 'early')
  })

  it('sets tabIndex=-1 on occluded pad while New best overlay is shown and cancels armed waiting timer when Restart confirmation opens', () => {
    render(<GameReaction storageKey={STORAGE_KEY} />)
    const pad = screen.getByTestId('reaction-pad')
    expect(pad).not.toHaveAttribute('tabindex', '-1')

    playOneRound(175)
    expect(screen.getByTestId('new-best')).toBeInTheDocument()
    expect(pad).toHaveAttribute('tabindex', '-1')

    // Start next round -> overlay closes, pad is tabbable again
    fireEvent.click(screen.getByRole('button', { name: 'Play again' }))
    expect(pad).toHaveAttribute('data-phase', 'waiting')
    expect(pad).not.toHaveAttribute('tabindex', '-1')

    // First tap on Restart during waiting cancels pending timer cleanly and stabilizes to idle without wiping attempts
    fireEvent.click(screen.getByRole('button', { name: 'Restart' }))
    expect(screen.getByTestId('reaction-reset-confirm')).toBeInTheDocument()
    expect(pad).toHaveAttribute('data-phase', 'idle')
    expect(statValue('Last')).toBe('175 ms')

    // Advancing past MAX_DELAY must NOT fire green behind the confirmation bar
    act(() => {
      vi.advanceTimersByTime(MAX_DELAY + 1000)
    })
    expect(pad).toHaveAttribute('data-phase', 'idle')
  })

  it('protects all interactive & typing targets, modifiers, repeat, defaultPrevented, and isComposing in global keydown while supporting Space retry after pointer click', () => {
    localStorage.setItem(STORAGE_KEY, '150')
    render(
      <div>
        <input data-testid="ext-input" />
        <textarea data-testid="ext-textarea" />
        <div data-testid="ext-editable" contentEditable suppressContentEditableWarning />
        <a data-testid="ext-link" href="#test">
          Link
        </a>
        <div data-testid="ext-role-btn" role="button" tabIndex={0}>
          RoleBtn
        </div>
        <details>
          <summary data-testid="ext-summary">More</summary>
        </details>
        <GameReaction storageKey={STORAGE_KEY} />
      </div>,
    )

    const pad = screen.getByTestId('reaction-pad')
    expect(pad).toHaveAttribute('data-phase', 'idle')

    // Typing & external interactive targets must NOT trigger pad
    for (const tid of [
      'ext-input',
      'ext-textarea',
      'ext-editable',
      'ext-link',
      'ext-role-btn',
      'ext-summary',
    ]) {
      const el = screen.getByTestId(tid)
      fireEvent.keyDown(el, { key: ' ' })
      fireEvent.keyDown(el, { key: 'Enter' })
      expect(pad, `should ignore keydown on ${tid}`).toHaveAttribute('data-phase', 'idle')
    }

    // Mute button focused + Enter/Space must NOT hijack pad
    const muteBtn = screen.getByRole('button', { name: 'Mute sound' })
    fireEvent.keyDown(muteBtn, { key: 'Enter' })
    fireEvent.keyDown(muteBtn, { key: ' ' })
    expect(pad).toHaveAttribute('data-phase', 'idle')

    // Modifiers, repeat, isComposing, defaultPrevented must be ignored
    fireEvent.keyDown(window, { key: ' ', metaKey: true })
    fireEvent.keyDown(window, { key: ' ', ctrlKey: true })
    fireEvent.keyDown(window, { key: ' ', altKey: true })
    fireEvent.keyDown(window, { key: ' ', repeat: true })
    fireEvent.keyDown(window, { key: ' ', isComposing: true })
    const prevented = new KeyboardEvent('keydown', { key: ' ', cancelable: true })
    prevented.preventDefault()
    window.dispatchEvent(prevented)
    expect(pad).toHaveAttribute('data-phase', 'idle')

    // Normal Space starts waiting; repeated Space must NOT trigger Too soon!
    fireEvent.keyDown(window, { key: ' ' })
    expect(pad).toHaveAttribute('data-phase', 'waiting')
    fireEvent.keyDown(window, { key: ' ', repeat: true })
    expect(pad).toHaveAttribute('data-phase', 'waiting')

    // Finish round with a new best (<150) via pointer click on pad -> auto-blurs pad, Space starts next round
    let now = 5000
    vi.spyOn(performance, 'now').mockImplementation(() => now)
    act(() => {
      vi.advanceTimersByTime(MIN_DELAY)
    })
    now = 5120
    pad.focus()
    expect(document.activeElement).toBe(pad)
    fireEvent.click(pad, { detail: 1 })
    expect(screen.getByTestId('new-best')).toBeInTheDocument()
    expect(document.activeElement).not.toBe(pad)

    // Space after New best starts next round immediately
    fireEvent.keyDown(window, { key: ' ' })
    expect(pad).toHaveAttribute('data-phase', 'waiting')
    expect(screen.queryByTestId('new-best')).not.toBeInTheDocument()
  })

  it('requires 2-tap Restart confirmation (UX #8) with Escape cancel and preserves saved Best', () => {
    localStorage.setItem(STORAGE_KEY, '150')
    render(<GameReaction storageKey={STORAGE_KEY} />)

    const restartBtn = screen.getByRole('button', { name: 'Restart' })
    expect(restartBtn).toBeDisabled()
    expect(statValue('Last')).toBe('—')
    expect(statValue('Avg')).toBe('—')
    expect(statValue('Best')).toBe('150 ms')

    playOneRound(210)
    expect(statValue('Last')).toBe('210 ms')
    expect(statValue('Avg')).toBe('210 ms')
    expect(restartBtn).toBeEnabled()

    // First tap opens confirmation WITHOUT wiping stats
    fireEvent.click(restartBtn)
    expect(screen.getByTestId('reaction-reset-confirm')).toBeInTheDocument()
    expect(statValue('Last')).toBe('210 ms')
    expect(statValue('Avg')).toBe('210 ms')

    // Escape closes confirmation preserving stats
    fireEvent.keyDown(window, { key: 'Escape' })
    expect(screen.queryByTestId('reaction-reset-confirm')).not.toBeInTheDocument()
    expect(statValue('Last')).toBe('210 ms')

    // Re-open and click Confirm -> resets session attempts while preserving Best
    fireEvent.click(restartBtn)
    fireEvent.click(screen.getByRole('button', { name: 'Confirm' }))
    expect(screen.queryByTestId('reaction-reset-confirm')).not.toBeInTheDocument()
    expect(statValue('Last')).toBe('—')
    expect(statValue('Avg')).toBe('—')
    expect(statValue('Best')).toBe('150 ms')
  })

  it('cancels armed waiting timer safely on document visibilitychange hidden without losing attempts', () => {
    localStorage.setItem(STORAGE_KEY, '140')
    render(<GameReaction storageKey={STORAGE_KEY} />)
    playOneRound(205)
    expect(statValue('Last')).toBe('205 ms')

    const pad = screen.getByTestId('reaction-pad')
    fireEvent.click(pad)
    expect(pad).toHaveAttribute('data-phase', 'waiting')

    // Switch tab to hidden -> timer cancelled and phase safely returns to idle
    setHidden(true)
    expect(pad).toHaveAttribute('data-phase', 'idle')
    expect(screen.getByText('Paused')).toBeInTheDocument()

    // Advancing past MAX_DELAY must NEVER arm green in background
    act(() => {
      vi.advanceTimersByTime(MAX_DELAY + 1000)
    })
    expect(pad).toHaveAttribute('data-phase', 'idle')
    expect(statValue('Last')).toBe('205 ms')
  })

  it('tracks 5-try block progress, recent 5 slots, and comparison delta cleanly', () => {
    localStorage.setItem(STORAGE_KEY, '150')
    render(<GameReaction storageKey={STORAGE_KEY} />)
    expect(screen.getByTestId('reaction-block-label')).toHaveTextContent('Set 0/5')

    playOneRound(240)
    expect(screen.getByTestId('reaction-block-label')).toHaveTextContent('Set 1/5')
    expect(screen.getByTestId('reaction-delta')).toHaveTextContent('+90 ms from best (150 ms)')

    playOneRound(195)
    expect(screen.getByTestId('reaction-block-label')).toHaveTextContent('Set 2/5')
    expect(screen.getByTestId('reaction-delta')).toHaveTextContent('45 ms faster than last')

    const slots = screen.getAllByTestId('reaction-slot')
    expect(slots).toHaveLength(5)
    expect(slots.map((s) => s.textContent)).toEqual(['240', '195', '—', '—', '—'])
  })

  it('respects prefers-reduced-motion and cleans up pending timers & AudioContext on unmount', () => {
    mockMatchMedia(true)
    const { unmount } = render(<GameReaction storageKey={STORAGE_KEY} />)
    playOneRound(180)

    expect(screen.getByTestId('reaction-ms').className).not.toContain('anim-pop')
    expect(screen.getByTestId('reaction-pad').className).toMatch(/active:/)
    expect(audioSpies.createdCount).toBeGreaterThanOrEqual(1)

    // Arm a new waiting timer, then unmount -> timer & AudioContext must clean up cleanly
    fireEvent.click(screen.getByRole('button', { name: 'Play again' }))
    expect(screen.getByTestId('reaction-pad')).toHaveAttribute('data-phase', 'waiting')

    unmount()
    expect(audioSpies.closeSpy).toHaveBeenCalledTimes(1)
    act(() => {
      vi.advanceTimersByTime(MAX_DELAY + 1000)
    })
  })

  it('blocks mobile center-tap compat click (<500ms) on Play again after New best mounts, while allowing click after 500ms and AT/keyboard immediately', () => {
    render(<GameReaction storageKey={STORAGE_KEY} />)
    const pad = screen.getByTestId('reaction-pad')

    // Start round -> arm green
    fireEvent.pointerDown(pad, { button: 0, isPrimary: true })
    fireEvent.pointerUp(window, { button: 0, isPrimary: true })
    let now = 4000
    vi.spyOn(performance, 'now').mockImplementation(() => now)
    act(() => {
      vi.advanceTimersByTime(MIN_DELAY)
    })
    expect(pad).toHaveAttribute('data-phase', 'ready')

    // Center tap on mobile: pointerDown triggers New best! synchronously, mounting Play again under the finger
    now = 4185
    fireEvent.pointerDown(pad, { button: 0, isPrimary: true })
    expect(screen.getByTestId('new-best')).toBeInTheDocument()
    expect(pad).toHaveAttribute('data-phase', 'result')

    // touchend/pointerUp + delayed compat click (detail: 1) lands on Play again within 500ms -> MUST be ignored!
    fireEvent.pointerUp(window, { button: 0, isPrimary: true })
    act(() => {
      vi.advanceTimersByTime(35)
    })
    const playAgain = screen.getByRole('button', { name: 'Play again' })
    fireEvent.click(playAgain, { detail: 1 })
    expect(screen.getByTestId('new-best')).toBeInTheDocument()
    expect(pad).toHaveAttribute('data-phase', 'result')

    // Another premature pointer click at 300ms still blocked
    act(() => {
      vi.advanceTimersByTime(265)
    })
    fireEvent.click(playAgain, { detail: 1 })
    expect(screen.getByTestId('new-best')).toBeInTheDocument()
    expect(pad).toHaveAttribute('data-phase', 'result')

    // After 500ms window elapses, normal pointer click starts the next round cleanly
    act(() => {
      vi.advanceTimersByTime(250)
    })
    fireEvent.pointerDown(playAgain, { button: 0, isPrimary: true })
    fireEvent.click(playAgain, { detail: 1 })
    expect(screen.queryByTestId('new-best')).not.toBeInTheDocument()
    expect(pad).toHaveAttribute('data-phase', 'waiting')

    // Arm green again and beat best (165ms) -> AT/keyboard click (detail: 0) works immediately even <500ms
    now = 7000
    act(() => {
      vi.advanceTimersByTime(MIN_DELAY)
    })
    now = 7165
    fireEvent.pointerDown(pad, { button: 0, isPrimary: true })
    fireEvent.pointerUp(window, { button: 0, isPrimary: true })
    expect(screen.getByTestId('new-best')).toBeInTheDocument()
    fireEvent.click(screen.getByRole('button', { name: 'Play again' }), { detail: 0 })
    expect(screen.queryByTestId('new-best')).not.toBeInTheDocument()
    expect(pad).toHaveAttribute('data-phase', 'waiting')
  })

  it('renders SET summary, avg, improvement delta, Last 5 chips, and next tier cutoff inside New best modal', () => {
    render(<GameReaction storageKey={STORAGE_KEY} />)

    // First record (220ms -> Steady, First record, Next: FAST < 200 ms)
    playOneRound(220)
    expect(screen.getByTestId('new-best')).toBeInTheDocument()
    expect(screen.getByTestId('new-best-set-summary')).toHaveTextContent(
      'SET 1/5 · Avg 220 ms · First record',
    )
    expect(screen.getByTestId('new-best-next-tier')).toHaveTextContent('Next: FAST < 200 ms')
    const firstSlots = screen.getAllByTestId('new-best-slot')
    expect(firstSlots).toHaveLength(5)
    expect(firstSlots.map((s) => s.textContent)).toEqual(['220', '—', '—', '—', '—'])

    // Beat previous best (190ms -> Fast, -30 ms vs prev best, Avg 205 ms, Next: LIGHTNING < 150 ms)
    fireEvent.click(screen.getByRole('button', { name: 'Play again' }))
    let now = 9000
    vi.spyOn(performance, 'now').mockImplementation(() => now)
    act(() => {
      vi.advanceTimersByTime(MIN_DELAY)
    })
    now = 9190
    fireEvent.click(screen.getByTestId('reaction-pad'))
    expect(screen.getByTestId('new-best-set-summary')).toHaveTextContent(
      'SET 2/5 · Avg 205 ms · -30 ms vs prev best',
    )
    expect(screen.getByTestId('new-best-next-tier')).toHaveTextContent('Next: LIGHTNING < 150 ms')
    expect(screen.getAllByTestId('new-best-slot').map((s) => s.textContent)).toEqual([
      '220',
      '190',
      '—',
      '—',
      '—',
    ])

    // Top tier (<150ms -> Lightning -> Top tier reached)
    fireEvent.click(screen.getByRole('button', { name: 'Play again' }))
    now = 12000
    act(() => {
      vi.advanceTimersByTime(MIN_DELAY)
    })
    now = 12135
    fireEvent.click(screen.getByTestId('reaction-pad'))
    expect(screen.getByTestId('new-best-set-summary')).toHaveTextContent(
      'SET 3/5 · Avg 182 ms · -55 ms vs prev best',
    )
    expect(screen.getByTestId('new-best-next-tier')).toHaveTextContent('Top tier reached')
  })

  it('deduplicates result phase badge (RESULT + single tier badge + next tier hint), splits mobile Tap / desktop Click copy, and disables Restart in idle', () => {
    localStorage.setItem(STORAGE_KEY, '150')
    render(<GameReaction storageKey={STORAGE_KEY} />)

    // Initial idle: Restart disabled, mobile/desktop hints cleanly split
    const restartBtn = screen.getByRole('button', { name: 'Restart' })
    expect(restartBtn).toBeDisabled()
    expect(screen.getByTestId('reaction-hint-mobile')).toHaveTextContent(/Tap/i)
    expect(screen.getByTestId('reaction-hint-mobile')).not.toHaveTextContent(/Click|Space/i)
    expect(screen.getByTestId('reaction-hint-desktop')).toHaveTextContent(/Click/i)
    expect(screen.getByTestId('reaction-hint-desktop')).not.toHaveTextContent(/\bTap\b/i)

    // Starting a round immediately enables Restart
    const pad = screen.getByTestId('reaction-pad')
    fireEvent.click(pad)
    expect(pad).toHaveAttribute('data-phase', 'waiting')
    expect(restartBtn).toBeEnabled()

    // Non-best Steady result (220ms): top-right badge is RESULT, center tier badge is Steady (once), next tier hint shown
    let now = 2000
    vi.spyOn(performance, 'now').mockImplementation(() => now)
    act(() => {
      vi.advanceTimersByTime(MIN_DELAY)
    })
    now = 2220
    fireEvent.click(pad)
    expect(screen.getByTestId('reaction-phase-badge')).toHaveTextContent('RESULT')
    expect(screen.getByTestId('reaction-tier')).toHaveTextContent('Steady')
    expect(screen.getByTestId('reaction-next-tier')).toHaveTextContent('Next: FAST < 200 ms')
    expect(screen.getAllByText(/^Steady$/i)).toHaveLength(1)
  })
})
