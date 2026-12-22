import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { act, fireEvent, render, screen } from '@testing-library/react'
import { GameSimon } from './GameSimon'

const STORAGE_KEY = 'best:simon'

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
  const stopTimes: { start: number; stop: number; freq: number }[] = []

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
      let freq = 0
      let startAt = 0
      return {
        type: 'triangle',
        frequency: {
          setValueAtTime: vi.fn((f: number) => {
            freq = f
          }),
          exponentialRampToValueAtTime: vi.fn(),
        },
        connect: vi.fn().mockReturnThis(),
        start: vi.fn((t = 0) => {
          startAt = t
        }),
        stop: vi.fn((t = 0) => {
          stopTimes.push({ start: startAt, stop: t, freq })
        }),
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
    resumeSpy,
    suspendSpy,
    stopTimes,
  }
}

describe('GameSimon baseline contract', () => {
  beforeEach(() => {
    localStorage.clear()
    mockMatchMedia(false)
    vi.useFakeTimers()
    // Math.random() = 0 → always picks pad 0 (green)
    vi.spyOn(Math, 'random').mockReturnValue(0)
    installFakeAudioContext()
  })

  afterEach(() => {
    vi.useRealTimers()
    vi.restoreAllMocks()
  })

  it('renders board with 4 pads, starts playback, advances round on correct tap, and persists best:simon & stats:simon on game over', () => {
    render(<GameSimon storageKey={STORAGE_KEY} />)

    expect(screen.getByTestId('simon-board')).toBeInTheDocument()
    const pads = screen.getAllByTestId('simon-pad')
    expect(pads).toHaveLength(4)

    // Click Start (there may be one or more Start buttons in baseline)
    fireEvent.click(screen.getAllByRole('button', { name: 'Start' })[0])

    // Round 1 playback: 420ms lead + 560ms light + 260ms gap = 1240ms
    act(() => {
      vi.advanceTimersByTime(1300)
    })
    expect(screen.getByTestId('round')).toHaveTextContent('1')
    expect(screen.getByTestId('score')).toHaveTextContent('0')

    // Tap pad 0 (green) — completes round 1
    fireEvent.click(pads[0])
    expect(screen.getByTestId('score')).toHaveTextContent('1')
    expect(localStorage.getItem(STORAGE_KEY)).toBe('1')

    // Wait for roundwait (700ms) + round 2 playback (420 + 2*(530+245) = 1970ms)
    act(() => {
      vi.advanceTimersByTime(2800)
    })
    expect(screen.getByTestId('round')).toHaveTextContent('2')

    // Tap wrong pad 1 (red) instead of pad 0 (green)
    fireEvent.click(pads[1])
    act(() => {
      vi.advanceTimersByTime(700)
    })

    // New best overlay shown, best:simon and stats:simon recorded, no extra game storage keys
    expect(screen.getByTestId('you-win')).toBeInTheDocument()
    expect(localStorage.getItem(STORAGE_KEY)).toBe('1')
    expect(JSON.parse(localStorage.getItem('stats:simon') ?? 'null')).toEqual({
      plays: 1,
      wins: 0,
    })
    const gameKeys = Object.keys(localStorage)
      .filter((k) => k !== 'vid')
      .sort()
    expect(gameKeys).toEqual(['best:simon', 'stats:simon'])
  })

  it('restores saved Best on mount and shows Game over when score does not beat saved best', () => {
    localStorage.setItem(STORAGE_KEY, '5')
    render(<GameSimon storageKey={STORAGE_KEY} />)

    fireEvent.click(screen.getAllByRole('button', { name: 'Start' })[0])
    act(() => {
      vi.advanceTimersByTime(1300)
    })

    // Tap wrong pad immediately (score = 0 < best 5)
    fireEvent.click(screen.getAllByTestId('simon-pad')[2])
    act(() => {
      vi.advanceTimersByTime(700)
    })

    expect(screen.getByTestId('game-over')).toBeInTheDocument()
    expect(localStorage.getItem(STORAGE_KEY)).toBe('5')
  })
})

describe('GameSimon garden remaster (Ha · Hb · Hc)', () => {
  let audioSpies: ReturnType<typeof installFakeAudioContext>

  beforeEach(() => {
    localStorage.clear()
    mockMatchMedia(false)
    vi.useFakeTimers()
    vi.spyOn(Math, 'random').mockReturnValue(0)
    audioSpies = installFakeAudioContext()
  })

  afterEach(() => {
    vi.useRealTimers()
    vi.restoreAllMocks()
  })

  it('shows a single Start button on idle, opaque live hub (no static SEQUENCE), and dual-encoded 4 pads', () => {
    render(<GameSimon storageKey={STORAGE_KEY} />)

    // Single Start button (no duplicate Start in header + overlay)
    expect(screen.getAllByRole('button', { name: /Start/i })).toHaveLength(1)
    const hub = screen.getByTestId('simon-hub')
    expect(hub).toHaveTextContent(/READY/i)
    expect(hub).not.toHaveTextContent('SEQUENCE')

    // 4 pads carry distinct botanical/geometric dual-encoding cues + key hints 1-4
    const pads = screen.getAllByTestId('simon-pad')
    expect(pads.map((p) => p.getAttribute('data-pad'))).toEqual(['green', 'red', 'yellow', 'blue'])
    expect(pads.map((p) => p.getAttribute('data-key-hint'))).toEqual(['1', '2', '3', '4'])
    expect(new Set(pads.map((p) => p.getAttribute('data-motif'))).size).toBe(4)

    // Start → hub transitions to WATCH then GO! with k/N progress
    fireEvent.click(screen.getByTestId('simon-start'))
    expect(hub).toHaveTextContent(/WATCH/i)

    act(() => {
      vi.advanceTimersByTime(1300)
    })
    expect(hub).toHaveTextContent(/GO!/i)
    expect(hub).toHaveTextContent('0/1')
  })

  it('clears wrong pad lit state on GameOver, displays mistake recap, removes stale Press Start hint, and supports View board / Show result', () => {
    render(<GameSimon storageKey={STORAGE_KEY} />)

    fireEvent.click(screen.getByTestId('simon-start'))
    act(() => {
      vi.advanceTimersByTime(1300)
    })
    // Complete round 1 (pad 0)
    fireEvent.click(screen.getAllByTestId('simon-pad')[0])
    act(() => {
      vi.advanceTimersByTime(2800)
    })

    // Round 2 sequence is [0, 0]. Press correct step 1 (0), then wrong step 2 (1 = Red, expected Green)
    fireEvent.click(screen.getAllByTestId('simon-pad')[0])
    expect(screen.getByTestId('simon-hub')).toHaveTextContent('1/2')

    fireEvent.click(screen.getAllByTestId('simon-pad')[1])
    act(() => {
      vi.advanceTimersByTime(700)
    })

    // Wrong pad must NOT remain stuck lit behind overlay
    const pads = screen.getAllByTestId('simon-pad')
    for (const p of pads) {
      expect(p).toHaveAttribute('data-lit', 'false')
    }

    // Mistake recap clearly states step, pressed color, and expected color
    const mistake = screen.getByTestId('simon-mistake')
    expect(mistake).toHaveTextContent(/Step 2\/2/i)
    expect(mistake).toHaveTextContent(/Red/i)
    expect(mistake).toHaveTextContent(/Green/i)

    // No stale "Press Start" text on GameOver
    expect(screen.queryByText(/Press Start/i)).not.toBeInTheDocument()

    // View board / Show result toggle
    const overlay = screen.getByTestId('you-win')
    fireEvent.click(screen.getByTestId('simon-view-board'))
    expect(screen.getByTestId('simon-reopen-bar')).toBeInTheDocument()
    expect(overlay.closest('[hidden]')).not.toBeNull()

    fireEvent.click(screen.getByTestId('simon-show-result'))
    expect(screen.queryByTestId('simon-reopen-bar')).not.toBeInTheDocument()
    expect(overlay.closest('[hidden]')).toBeNull()
  })

  it('enforces UX #8 2-tap confirmation on New Game while a run is active', () => {
    render(<GameSimon storageKey={STORAGE_KEY} />)

    fireEvent.click(screen.getByTestId('simon-start'))
    act(() => {
      vi.advanceTimersByTime(1300)
    })
    fireEvent.click(screen.getAllByTestId('simon-pad')[0])
    expect(screen.getByTestId('score')).toHaveTextContent('1')

    // 1st tap opens confirmation without wiping run
    fireEvent.click(screen.getByRole('button', { name: 'New Game' }))
    expect(screen.getByTestId('simon-reset-confirm')).toBeInTheDocument()
    expect(screen.getByTestId('score')).toHaveTextContent('1')

    // Cancel keeps progress intact
    fireEvent.click(screen.getByRole('button', { name: 'Cancel' }))
    expect(screen.queryByTestId('simon-reset-confirm')).not.toBeInTheDocument()
    expect(screen.getByTestId('score')).toHaveTextContent('1')

    // Confirm resets to fresh round 1 / score 0
    fireEvent.click(screen.getByRole('button', { name: 'New Game' }))
    fireEvent.click(screen.getByRole('button', { name: 'Confirm' }))
    expect(screen.queryByTestId('simon-reset-confirm')).not.toBeInTheDocument()
    expect(screen.getByTestId('score')).toHaveTextContent('0')
  })

  it('supports global keyboard controls (Space to start/restart, 1-4 and arrows to press pads)', () => {
    render(<GameSimon storageKey={STORAGE_KEY} />)

    // Space starts the run from idle
    fireEvent.keyDown(window, { key: ' ' })
    expect(screen.getByTestId('simon-hub')).toHaveTextContent(/WATCH/i)

    act(() => {
      vi.advanceTimersByTime(1300)
    })
    // Press '1' (Green / pad 0) to clear Round 1
    fireEvent.keyDown(window, { key: '1' })
    expect(screen.getByTestId('score')).toHaveTextContent('1')

    act(() => {
      vi.advanceTimersByTime(2800)
    })
    // Press ArrowUp (pad 0) then '2' (wrong pad 1)
    fireEvent.keyDown(window, { key: 'ArrowUp' })
    fireEvent.keyDown(window, { key: '2' })
    act(() => {
      vi.advanceTimersByTime(700)
    })
    expect(screen.getByTestId('you-win')).toBeInTheDocument()

    // Escape on GameOver peeks at the board, Show result restores overlay, then Space restarts
    fireEvent.keyDown(window, { key: 'Escape' })
    expect(screen.getByTestId('simon-reopen-bar')).toBeInTheDocument()
    fireEvent.click(screen.getByTestId('simon-show-result'))
    expect(screen.queryByTestId('simon-reopen-bar')).not.toBeInTheDocument()

    fireEvent.keyDown(window, { key: ' ' })
    expect(screen.getByTestId('simon-hub')).toHaveTextContent(/WATCH/i)
    expect(screen.getByTestId('score')).toHaveTextContent('0')
  })

  it('guards global keyboard shortcuts against typing/interactive targets, IME composing, modifiers, defaultPrevented, and key repeat', () => {
    render(
      <div>
        <input data-testid="ext-input" />
        <textarea data-testid="ext-textarea" />
        <div data-testid="ext-editable" contentEditable suppressContentEditableWarning />
        <a href="#test" data-testid="ext-link">
          <span data-testid="ext-link-child">Link</span>
        </a>
        <button type="button" data-testid="ext-button">
          Other button
        </button>
        <div role="button" tabIndex={0} data-testid="ext-role-btn">
          Role button
        </div>
        <details>
          <summary data-testid="ext-summary">More</summary>
        </details>
        <GameSimon storageKey={STORAGE_KEY} />
      </div>,
    )

    const hub = screen.getByTestId('simon-hub')

    // Typing targets, interactive elements, modifiers, composing, repeat, and defaultPrevented must NOT start from idle
    const blockedTargets = [
      screen.getByTestId('ext-input'),
      screen.getByTestId('ext-textarea'),
      screen.getByTestId('ext-editable'),
      screen.getByTestId('ext-link'),
      screen.getByTestId('ext-link-child'),
      screen.getByTestId('ext-button'),
      screen.getByTestId('ext-role-btn'),
      screen.getByTestId('ext-summary'),
    ]
    for (const el of blockedTargets) {
      fireEvent.keyDown(el, { key: ' ' })
      fireEvent.keyDown(el, { key: 'Enter' })
      expect(hub).toHaveTextContent(/READY/i)
    }

    fireEvent.keyDown(window, { key: ' ', isComposing: true })
    fireEvent.keyDown(window, { key: ' ', repeat: true })
    fireEvent.keyDown(window, { key: ' ', metaKey: true })
    fireEvent.keyDown(window, { key: ' ', ctrlKey: true })
    fireEvent.keyDown(window, { key: ' ', altKey: true })
    const prevented = new KeyboardEvent('keydown', { key: ' ', cancelable: true })
    prevented.preventDefault()
    window.dispatchEvent(prevented)
    expect(hub).toHaveTextContent(/READY/i)

    // Start normally, advance to Round 2 input phase (sequence [0, 0])
    fireEvent.keyDown(window, { key: ' ' })
    act(() => {
      vi.advanceTimersByTime(1300)
    })
    fireEvent.keyDown(window, { key: '1' })
    act(() => {
      vi.advanceTimersByTime(2800)
    })
    expect(screen.getByTestId('simon-board')).toHaveAttribute('data-phase', 'input')

    // Escape closes active UX #8 reset confirmation bar
    fireEvent.click(screen.getByRole('button', { name: 'New Game' }))
    expect(screen.getByTestId('simon-reset-confirm')).toBeInTheDocument()
    fireEvent.keyDown(window, { key: 'Escape' })
    expect(screen.queryByTestId('simon-reset-confirm')).not.toBeInTheDocument()

    // Holding a wrong key (repeat: true), composing, typing targets, modifiers, or defaultPrevented must NOT trigger pad press / GameOver
    fireEvent.keyDown(window, { key: '2', repeat: true })
    fireEvent.keyDown(window, { key: '2', isComposing: true })
    fireEvent.keyDown(window, { key: '2', ctrlKey: true })
    fireEvent.keyDown(window, { key: '2', metaKey: true })
    fireEvent.keyDown(window, { key: '2', altKey: true })
    fireEvent.keyDown(screen.getByTestId('ext-input'), { key: '2' })
    fireEvent.keyDown(screen.getByTestId('ext-textarea'), { key: '2' })
    fireEvent.keyDown(screen.getByTestId('ext-editable'), { key: '2' })
    const preventedPad = new KeyboardEvent('keydown', { key: '2', cancelable: true })
    preventedPad.preventDefault()
    window.dispatchEvent(preventedPad)

    expect(screen.getByTestId('simon-board')).toHaveAttribute('data-phase', 'input')
    expect(screen.queryByTestId('you-win')).not.toBeInTheDocument()
  })

  it('closes AudioContext on unmount and avoids stuck .anim-float badges under prefers-reduced-motion', () => {
    mockMatchMedia(true)
    const { container, unmount } = render(<GameSimon storageKey={STORAGE_KEY} />)

    fireEvent.click(screen.getByTestId('simon-start'))
    act(() => {
      vi.advanceTimersByTime(1300)
    })
    // Complete round 1
    fireEvent.click(screen.getAllByTestId('simon-pad')[0])
    act(() => {
      vi.advanceTimersByTime(2800)
    })

    // Zero stuck .anim-float badges under prefers-reduced-motion
    expect(container.querySelectorAll('.anim-float')).toHaveLength(0)

    // Wrong tap shows GameOver immediately without beat delay under prefers-reduced-motion
    fireEvent.click(screen.getAllByTestId('simon-pad')[1])
    expect(screen.getByTestId('you-win')).toBeInTheDocument()

    // Unmount closes every created AudioContext (both useGameSound and useSimonTones — zero leaks)
    unmount()
    expect(audioSpies.createdCount).toBeGreaterThanOrEqual(2)
    expect(audioSpies.closeSpy).toHaveBeenCalledTimes(audioSpies.createdCount)
  })

  it('syncs Web Audio tone duration <= lightMs(round) even at Round 12+ high speed', () => {
    render(<GameSimon storageKey={STORAGE_KEY} />)
    fireEvent.click(screen.getByTestId('simon-start'))

    // Play through 11 rounds (all pad 0) to enter Round 12 (lightMs = 240ms)
    for (let r = 1; r <= 11; r++) {
      act(() => {
        vi.advanceTimersByTime(15_000)
      })
      for (let step = 0; step < r; step++) {
        fireEvent.click(screen.getAllByTestId('simon-pad')[0])
      }
    }

    audioSpies.stopTimes.length = 0
    // Trigger Round 12 playback (round index 11 → lightMs = 240ms)
    act(() => {
      vi.advanceTimersByTime(15_000)
    })

    const padTones = audioSpies.stopTimes.filter((t) => Math.abs(t.freq - 415.3) < 0.5)
    expect(padTones.length).toBeGreaterThanOrEqual(12)
    for (const tone of padTones) {
      expect((tone.stop - tone.start) * 1000).toBeLessThanOrEqual(240)
    }
  })

  it('uses neutral espresso WATCH progress dots, hides keyboard hints on mobile via sm:inline, separates Round 0 New Game, and tones board under open overlay', () => {
    render(<GameSimon storageKey={STORAGE_KEY} />)

    // Round 0 idle: New Game is disabled, mobile hint has no keyboard copy, desktop suffix is hidden sm:inline
    expect(screen.getByRole('button', { name: 'New Game' })).toBeDisabled()
    const idleHintKbd = screen.getByTestId('simon-hint-kbd')
    expect(idleHintKbd.className).toContain('hidden')
    expect(idleHintKbd.className).toContain('sm:inline')
    expect(idleHintKbd).toHaveTextContent(/Space/i)
    const idleBase = screen.getByTestId('simon-hint').firstElementChild
    expect(idleBase).not.toHaveTextContent(/Space|1[–-]4|press/i)

    // Start → WATCH flashes first step and fills dot with neutral espresso (#3a2410, rgb(58, 36, 16)), never green pad (#227d44)
    fireEvent.click(screen.getByTestId('simon-start'))
    act(() => {
      vi.advanceTimersByTime(450)
    })
    const dots = screen.getAllByTestId('simon-progress-dot')
    expect(dots).toHaveLength(1)
    expect(dots[0]).toHaveAttribute('data-done', 'true')
    expect(dots[0].style.backgroundColor).toBe('rgb(58, 36, 16)')

    // Advance to input phase: desktop keyboard suffix (1–4) is hidden sm:inline, base has no keyboard copy
    act(() => {
      vi.advanceTimersByTime(900)
    })
    const inputHintKbd = screen.getByTestId('simon-hint-kbd')
    expect(inputHintKbd.className).toContain('hidden')
    expect(inputHintKbd.className).toContain('sm:inline')
    expect(inputHintKbd).toHaveTextContent(/1–4/)
    expect(screen.getByTestId('simon-hint').firstElementChild).not.toHaveTextContent(/Space|1[–-]4|press/i)

    // Wrong pad → GameOver sets data-overlay-open="true" on board, mistake banner renders phrase-grouped nowrap spans
    fireEvent.click(screen.getAllByTestId('simon-pad')[1])
    act(() => {
      vi.advanceTimersByTime(700)
    })
    expect(screen.getByTestId('simon-board')).toHaveAttribute('data-overlay-open', 'true')
    const mistake = screen.getByTestId('simon-mistake')
    expect(mistake).toHaveTextContent('Step 1/1: pressed ● Red, expected ▲ Green')
    expect(mistake.querySelectorAll('span.whitespace-nowrap')).toHaveLength(3)

    // View board clears data-overlay-open so full vivid board returns
    fireEvent.click(screen.getByTestId('simon-view-board'))
    expect(screen.getByTestId('simon-board')).not.toHaveAttribute('data-overlay-open')
  })
})

