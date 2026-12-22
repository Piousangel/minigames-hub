import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { act, cleanup, fireEvent, render, screen } from '@testing-library/react'
import { GamePong } from './GamePong'
import * as garden from '@/lib/games/pong/garden'

function mockCanvasContext() {
  const ctx = {
    setTransform: vi.fn(),
    scale: vi.fn(),
    translate: vi.fn(),
    rotate: vi.fn(),
    clearRect: vi.fn(),
    createLinearGradient: vi.fn(() => ({ addColorStop: vi.fn() })),
    fillRect: vi.fn(),
    strokeRect: vi.fn(),
    beginPath: vi.fn(),
    moveTo: vi.fn(),
    lineTo: vi.fn(),
    arcTo: vi.fn(),
    arc: vi.fn(),
    ellipse: vi.fn(),
    closePath: vi.fn(),
    clip: vi.fn(),
    fill: vi.fn(),
    stroke: vi.fn(),
    setLineDash: vi.fn(),
    save: vi.fn(),
    restore: vi.fn(),
    fillText: vi.fn(),
    measureText: vi.fn((t: string) => ({ width: t.length * 8 })),
    fillStyle: '',
    strokeStyle: '',
    lineWidth: 1,
    lineCap: 'butt',
    lineJoin: 'miter',
    globalAlpha: 1,
    font: '',
    textAlign: 'left',
    textBaseline: 'alphabetic',
  } as unknown as CanvasRenderingContext2D

  vi.spyOn(HTMLCanvasElement.prototype, 'getContext').mockReturnValue(ctx)
  return ctx
}

describe('GamePong — Garden Table-Tennis Court remaster verification', () => {
  let rafQueue: Map<number, FrameRequestCallback>
  let nextRafId: number
  let rafCalls: number
  let cancelCalls: number
  let nowTs: number

  beforeEach(() => {
    vi.useFakeTimers()
    localStorage.clear()
    mockCanvasContext()

    rafQueue = new Map()
    nextRafId = 1
    rafCalls = 0
    cancelCalls = 0
    nowTs = 1000

    vi.spyOn(window, 'requestAnimationFrame').mockImplementation((cb) => {
      rafCalls++
      const id = nextRafId++
      rafQueue.set(id, cb)
      return id
    })
    vi.spyOn(window, 'cancelAnimationFrame').mockImplementation((id) => {
      cancelCalls++
      rafQueue.delete(id)
    })
    vi.spyOn(window, 'matchMedia').mockImplementation((query: string) => ({
      matches: false,
      media: query,
      onchange: null,
      addListener: vi.fn(),
      removeListener: vi.fn(),
      addEventListener: vi.fn(),
      removeEventListener: vi.fn(),
      dispatchEvent: vi.fn(),
    }))
    Object.defineProperty(document, 'hidden', { configurable: true, value: false })
    Object.defineProperty(document, 'visibilityState', { configurable: true, value: 'visible' })
  })

  afterEach(() => {
    cleanup()
    vi.restoreAllMocks()
    vi.useRealTimers()
  })

  function flushFrames(count: number, stepMs = 16.67) {
    for (let i = 0; i < count; i++) {
      nowTs += stepMs
      const entries = [...rafQueue.entries()]
      rafQueue.clear()
      act(() => {
        for (const [, cb] of entries) cb(nowTs)
      })
    }
  }

  it('initial render: 1-row HUD, inline SVGs (0 OS emojis), Normal default AI, 0-spin rAF in ready', () => {
    localStorage.setItem('best:pong', '4')
    const { container } = render(<GamePong storageKey="best:pong" />)

    expect(screen.getByTestId('pong-board')).toBeInTheDocument()
    expect(screen.getByTestId('gate-ready')).toBeInTheDocument()
    expect(screen.getByTestId('score')).toHaveTextContent('0')
    expect(screen.getByTestId('cpu-score')).toHaveTextContent('0')
    expect(screen.getByTestId('wins')).toHaveTextContent('4')
    expect(screen.getByTestId('game-shell-stats').textContent).toContain('CPU 0')

    // Default difficulty is Normal (Club) with unified garden active color across desktop & mobile
    const desktopNormal = screen.getByTestId('pong-diff-normal')
    const mobileNormal = screen.getByTestId('pong-mobile-diff-normal')
    expect(desktopNormal).toHaveAttribute('aria-pressed', 'true')
    expect(mobileNormal).toHaveAttribute('aria-pressed', 'true')
    expect(desktopNormal.style.backgroundColor).toBe(mobileNormal.style.backgroundColor)

    // Disabled pause button uses crisp solid border (not wireframe dashed)
    const styleText = container.querySelector('style')?.textContent ?? ''
    expect(styleText).toMatch(/\.pg-hud-btn:disabled\s*\{[^}]*border-style:\s*solid/)
    expect(styleText).not.toMatch(/\.pg-hud-btn:disabled\s*\{[^}]*border-style:\s*dashed/)

    // Zero OS emojis; inline SVGs for Mute, Pause, and Ready Serve CTA
    expect(container.textContent).not.toMatch(/[⏸🔊🔇↔▶🏓]/u)
    expect(screen.getByTestId('pong-mute-btn').querySelector('svg')).not.toBeNull()
    expect(screen.getByTestId('gate-pause').querySelector('svg')).not.toBeNull()
    expect(screen.getByTestId('gate-ready').querySelector('svg')).not.toBeNull()

    // 0-spin rAF in ready state!
    expect(rafCalls).toBe(0)
    expect(rafQueue.size).toBe(0)
  })

  it('inset dual :focus-visible ring inside overflow-hidden stage has 0 clipping', () => {
    const { container } = render(<GamePong storageKey="best:pong" />)
    const canvas = screen.getByTestId('pong-board')
    const focusRing = screen.getByTestId('pong-canvas-focus-ring')
    const stage = canvas.parentElement as HTMLElement
    const styleText = container.querySelector('style')?.textContent ?? ''

    expect(canvas.className).toContain('pg-canvas-focus')
    expect(stage.className).toContain('pg-board-stage')
    expect(stage.contains(focusRing)).toBe(true)
    expect(focusRing.className).toContain('z-[15]')
    expect(focusRing.className).toContain('pointer-events-none')
    expect(styleText).toMatch(/\.pg-canvas-focus:focus-visible\s*\{[^}]*outline-offset:\s*-\d+px/)
    expect(styleText).toMatch(
      /\.pg-board-stage:has\(canvas:focus-visible\)\s+\.pg-canvas-focus-ring\s*\{[^}]*inset 0 0 0 3px[^}]*inset 0 0 0 6px/,
    )
  })

  it('guards Ctrl/Meta/Alt/IME/repeat and typing inputs while normal ArrowUp starts match', () => {
    const { container } = render(<GamePong storageKey="best:pong" />)

    fireEvent.keyDown(window, { key: 'ArrowUp', ctrlKey: true })
    fireEvent.keyDown(window, { key: 'ArrowUp', metaKey: true })
    fireEvent.keyDown(window, { key: 'ArrowUp', altKey: true })
    fireEvent.keyDown(window, { key: 'ArrowUp', repeat: true })
    fireEvent.keyDown(window, { key: ' ', isComposing: true })
    expect(rafCalls).toBe(0)
    expect(screen.getByTestId('gate-ready')).toBeInTheDocument()

    const input = document.createElement('input')
    container.appendChild(input)
    fireEvent.keyDown(input, { key: 'ArrowUp' })
    fireEvent.keyDown(input, { key: ' ' })
    expect(rafCalls).toBe(0)
    input.remove()

    fireEvent.keyDown(window, { key: 'ArrowUp' })
    expect(screen.queryByTestId('gate-ready')).not.toBeInTheDocument()
    expect(rafCalls).toBe(1)
    expect(rafQueue.size).toBe(1)
  })

  it('P/Escape/blur/visibilitychange pause stops rAF (0-spin), Resume runs 3-2-1 countdown, unmount cleans up', () => {
    const { unmount } = render(<GamePong storageKey="best:pong" />)
    const playZone = document.querySelector('[data-play-zone]') as HTMLElement

    fireEvent.pointerDown(playZone)
    expect(rafQueue.size).toBe(1)

    // P pauses → rAF stops immediately, Pause button stays mounted (switches to Resume)
    fireEvent.keyDown(window, { key: 'p', code: 'KeyP' })
    expect(screen.getByTestId('gate-paused')).toBeInTheDocument()
    expect(screen.getByTestId('gate-pause')).toBeInTheDocument()
    expect(document.activeElement).toBe(screen.getByTestId('gate-resume'))
    expect(rafQueue.size).toBe(0)
    expect(cancelCalls).toBeGreaterThanOrEqual(1)

    // Click Resume → countdown runs on setTimeout (rAF still 0-spin during countdown!), then starts rAF
    fireEvent.click(screen.getByTestId('gate-resume'))
    expect(screen.getByTestId('gate-countdown')).toBeInTheDocument()
    expect(rafQueue.size).toBe(0)
    act(() => {
      vi.advanceTimersByTime(1500)
    })
    expect(screen.queryByTestId('gate-countdown')).not.toBeInTheDocument()
    expect(rafQueue.size).toBe(1)

    // window.blur → auto-pause + 0-spin rAF
    fireEvent(window, new Event('blur'))
    expect(screen.getByTestId('gate-paused')).toBeInTheDocument()
    expect(rafQueue.size).toBe(0)

    // Resume then visibilitychange hidden → auto-pause + 0-spin rAF
    fireEvent.click(screen.getByTestId('gate-resume'))
    act(() => {
      vi.advanceTimersByTime(1500)
    })
    expect(rafQueue.size).toBe(1)
    Object.defineProperty(document, 'hidden', { configurable: true, value: true })
    Object.defineProperty(document, 'visibilityState', { configurable: true, value: 'hidden' })
    fireEvent(document, new Event('visibilitychange'))
    expect(screen.getByTestId('gate-paused')).toBeInTheDocument()
    expect(rafQueue.size).toBe(0)
    Object.defineProperty(document, 'hidden', { configurable: true, value: false })
    Object.defineProperty(document, 'visibilityState', { configurable: true, value: 'visible' })

    // Resume then unmount → 0 leaked rAF
    fireEvent.click(screen.getByTestId('gate-resume'))
    act(() => {
      vi.advanceTimersByTime(1500)
    })
    expect(rafQueue.size).toBe(1)
    unmount()
    expect(rafQueue.size).toBe(0)
  })

  it('UX #8: opens confirmation modal when resetting or changing mode/difficulty mid-match, Escape cancels cleanly', () => {
    const stepSpy = vi.spyOn(garden, 'stepGardenPong').mockImplementation((state) => ({
      ...state,
      playerScore: 2,
      cpuScore: 1,
      rally: 3,
      bestRally: 4,
      totalHits: 7,
      serveHoldMs: 0,
      events: { paddleHit: 'player', wallHit: false, scored: null, serveLaunched: false },
    }))

    render(<GamePong storageKey="best:pong" />)
    fireEvent.keyDown(window, { key: 'ArrowUp' })
    flushFrames(1)
    expect(screen.getByTestId('score')).toHaveTextContent('2')

    // Click New Game mid-match → UX #8 confirmation dialog opens, rAF stops
    fireEvent.click(screen.getByTestId('pong-new-btn'))
    expect(screen.getByTestId('pong-confirm-dialog')).toBeInTheDocument()
    expect(rafQueue.size).toBe(0)
    expect(document.activeElement).toBe(screen.getByTestId('pong-confirm-cancel'))

    // Escape cancels → match continues without losing score
    fireEvent.keyDown(window, { key: 'Escape' })
    expect(screen.queryByTestId('pong-confirm-dialog')).not.toBeInTheDocument()
    expect(screen.getByTestId('score')).toHaveTextContent('2')
    expect(rafQueue.size).toBe(1)

    // Switch difficulty mid-match → confirm resets to 0-0 and switches to Hard
    stepSpy.mockRestore()
    fireEvent.click(screen.getByTestId('pong-diff-hard'))
    expect(screen.getByTestId('pong-confirm-dialog')).toBeInTheDocument()
    fireEvent.click(screen.getByTestId('pong-confirm-accept'))
    expect(screen.queryByTestId('pong-confirm-dialog')).not.toBeInTheDocument()
    expect(screen.getByTestId('pong-diff-hard')).toHaveAttribute('aria-pressed', 'true')
    expect(screen.getByTestId('score')).toHaveTextContent('0')
  })

  it('end-of-match: 0-spin rAF, 400ms overlay shield (50ms blocked / 450ms allowed / AT detail=0 allowed), View court & step-up CTA', () => {
    const stepSpy = vi.spyOn(garden, 'stepGardenPong').mockImplementationOnce((state) => ({
      ...state,
      playerScore: 7,
      cpuScore: 4,
      rally: 0,
      bestRally: 9,
      totalHits: 23,
      over: true,
      winner: 'player',
      events: { paddleHit: null, wallHit: false, scored: 'player', serveLaunched: false },
    }))

    const { container } = render(<GamePong storageKey="best:pong" />)
    // Start via keyboard (no recent board pointer) to isolate 400ms shield timing
    fireEvent.keyDown(window, { key: 'ArrowUp' })
    flushFrames(1)

    expect(screen.getByTestId('game-over')).toBeInTheDocument()
    // Game physics loop stops immediately on match end (even if Confetti runs its brief win burst)
    const callsAtOver = stepSpy.mock.calls.length
    flushFrames(3)
    expect(stepSpy.mock.calls.length).toBe(callsAtOver)
    expect(screen.getByTestId('pong-end-mode-badge')).toHaveTextContent(/vs CPU · Normal \(Club\)/)
    expect(screen.getByTestId('pong-end-win-badge')).toHaveTextContent('Win #1')
    expect(screen.getByTestId('pong-end-score')).toHaveTextContent('7 – 4')
    expect(screen.getByTestId('pong-end-best-rally')).toHaveTextContent('9')
    expect(screen.getByTestId('pong-end-best-rally').parentElement).toHaveAttribute('data-highlight', 'true')
    expect(screen.getByTestId('pong-end-hits')).toHaveTextContent('23')
    expect(screen.getByTestId('pong-play-again-btn')).toHaveTextContent('Play again')
    // Normal win promotes to Hard
    expect(screen.getByTestId('pong-step-up-btn')).toHaveTextContent(/Try Hard/i)
    expect(localStorage.getItem('best:pong')).toBe('1')

    const root = container.querySelector('[data-pong-root]') as HTMLElement
    expect(root.getAttribute('data-overlay-guard')).toBe('true')

    // 50ms: shielded pointer click (detail: 1) is blocked
    act(() => {
      vi.advanceTimersByTime(50)
    })
    fireEvent.click(screen.getByTestId('pong-play-again-btn'), { detail: 1 })
    expect(screen.getByTestId('game-over')).toBeInTheDocument()

    // 450ms total: shield clears; View court toggles cleanly
    act(() => {
      vi.advanceTimersByTime(400)
    })
    expect(root.getAttribute('data-overlay-guard')).toBeNull()
    fireEvent.click(screen.getByTestId('pong-view-court-btn'), { detail: 1 })
    expect(screen.queryByTestId('game-over')).not.toBeInTheDocument()
    expect(screen.getByTestId('pong-review-bar')).toBeInTheDocument()

    // Show result then click step-up CTA → promotes to Hard and starts fresh match
    fireEvent.click(screen.getByTestId('pong-show-result-btn'))
    expect(screen.getByTestId('game-over')).toBeInTheDocument()
    fireEvent.click(screen.getByTestId('pong-step-up-btn'), { detail: 1 })
    expect(screen.queryByTestId('game-over')).not.toBeInTheDocument()
    expect(screen.getByTestId('pong-diff-hard')).toHaveAttribute('aria-pressed', 'true')
    expect(screen.getByTestId('score')).toHaveTextContent('0')

    // Loss ends with 0 active rAF callbacks immediately
    stepSpy.mockImplementationOnce((state) => ({
      ...state,
      playerScore: 3,
      cpuScore: 7,
      bestRally: 4,
      totalHits: 12,
      over: true,
      winner: 'cpu',
      events: { paddleHit: null, wallHit: false, scored: 'cpu', serveLaunched: false },
    }))
    flushFrames(1)
    expect(screen.getByTestId('game-over')).toBeInTheDocument()
    expect(screen.getByTestId('pong-play-again-btn')).toHaveTextContent('Play again')
    expect(rafQueue.size).toBe(0)
  })

  it('2P local mode switches HUD labels to P1/P2 and supports Easy → Normal step-up CTA in CPU mode', () => {
    render(<GamePong storageKey="best:pong" />)

    // Switch to 2P Local while in ready (0 progress → instant switch)
    fireEvent.click(screen.getByTestId('pong-mode-2p'))
    expect(screen.getByTestId('pong-mode-2p')).toHaveAttribute('aria-pressed', 'true')
    expect(screen.getByTestId('game-shell-stats').textContent).toContain('P1 0')
    expect(screen.getByTestId('game-shell-stats').textContent).toContain('P2 0')

    // Switch back to CPU Easy and simulate win → shows Try Normal CTA
    fireEvent.click(screen.getByTestId('pong-mode-cpu'))
    fireEvent.click(screen.getByTestId('pong-diff-easy'))
    expect(screen.getByTestId('pong-diff-easy')).toHaveAttribute('aria-pressed', 'true')

    vi.spyOn(garden, 'stepGardenPong').mockImplementationOnce((state) => ({
      ...state,
      playerScore: 7,
      cpuScore: 2,
      bestRally: 5,
      totalHits: 14,
      over: true,
      winner: 'player',
      events: { paddleHit: null, wallHit: false, scored: 'player', serveLaunched: false },
    }))
    fireEvent.keyDown(window, { key: ' ' })
    flushFrames(1)
    expect(screen.getByTestId('pong-step-up-btn')).toHaveTextContent(/Try Normal/i)
    // Keyboard/AT click (detail: 0) bypasses 400ms shield immediately
    fireEvent.click(screen.getByTestId('pong-step-up-btn'), { detail: 0 })
    expect(screen.queryByTestId('game-over')).not.toBeInTheDocument()
    expect(screen.getByTestId('pong-diff-normal')).toHaveAttribute('aria-pressed', 'true')
  })

  it('shows live in-court Rally badge tiers, Match Point badge at 6 points, and dims mobile mode strip during live rally', () => {
    let rallyCount = 3
    let playerPts = 2
    vi.spyOn(garden, 'stepGardenPong').mockImplementation((state) => ({
      ...state,
      playerScore: playerPts,
      cpuScore: 2,
      rally: rallyCount,
      bestRally: Math.max(state.bestRally, rallyCount),
      totalHits: state.totalHits + 1,
      serveHoldMs: 0,
      events: { paddleHit: 'player', wallHit: false, scored: null, serveLaunched: false },
    }))

    render(<GamePong storageKey="best:pong" />)
    expect(screen.queryByTestId('pong-live-rally-badge')).not.toBeInTheDocument()
    expect(screen.getByTestId('pong-mobile-mode-strip')).not.toHaveAttribute('data-live-dimmed')

    // Start match -> mobile mode strip dims and rally badge appears at warm tier (3)
    fireEvent.keyDown(window, { key: 'ArrowUp' })
    flushFrames(1)
    expect(screen.getByTestId('pong-mobile-mode-strip')).toHaveAttribute('data-live-dimmed', 'true')
    expect(screen.getByTestId('pong-live-rally-badge')).toHaveTextContent('RALLY ×3')
    expect(screen.getByTestId('pong-live-rally-badge')).toHaveAttribute('data-rally-tier', 'warm')
    expect(screen.queryByTestId('pong-match-point-badge')).not.toBeInTheDocument()

    // Milestone 5 + Match Point (6 points)
    rallyCount = 5
    playerPts = 6
    flushFrames(1)
    expect(screen.getByTestId('pong-live-rally-badge')).toHaveTextContent('RALLY ×5')
    expect(screen.getByTestId('pong-live-rally-badge')).toHaveAttribute('data-rally-tier', 'milestone')
    expect(screen.getByTestId('pong-match-point-badge')).toHaveTextContent(/Match Point/i)

    // Milestone 10+ hot tier
    rallyCount = 10
    flushFrames(1)
    expect(screen.getByTestId('pong-live-rally-badge')).toHaveTextContent('RALLY ×10')
    expect(screen.getByTestId('pong-live-rally-badge')).toHaveAttribute('data-rally-tier', 'hot')
  })
})
