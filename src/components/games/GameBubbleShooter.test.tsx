import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { act, cleanup, fireEvent, render, screen } from '@testing-library/react'
import { GameBubbleShooter } from './GameBubbleShooter'
import * as garden from '@/lib/games/bubbleshooter/garden'

function mockCanvasContext() {
  const ctx = {
    setTransform: vi.fn(),
    scale: vi.fn(),
    translate: vi.fn(),
    rotate: vi.fn(),
    clearRect: vi.fn(),
    createLinearGradient: vi.fn(() => ({ addColorStop: vi.fn() })),
    createRadialGradient: vi.fn(() => ({ addColorStop: vi.fn() })),
    fillRect: vi.fn(),
    strokeRect: vi.fn(),
    beginPath: vi.fn(),
    moveTo: vi.fn(),
    lineTo: vi.fn(),
    bezierCurveTo: vi.fn(),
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

describe('GameBubbleShooter — Garden Dewdrop Greenhouse remaster verification', () => {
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

  function mockCanvasRect(width = 480, height = 524) {
    const canvas = screen.getByTestId('bubble-board')
    vi.spyOn(canvas, 'getBoundingClientRect').mockReturnValue({
      x: 0,
      y: 0,
      left: 0,
      top: 0,
      right: width,
      bottom: height,
      width,
      height,
      toJSON: () => ({}),
    })
    return canvas
  }

  it('initial render: 1-row 44px HUD, inline SVGs (0 OS emojis), 0-spin rAF in ready state', () => {
    localStorage.setItem('best:bubble-shooter', '12500')
    const { container } = render(<GameBubbleShooter storageKey="best:bubble-shooter" />)

    expect(screen.getByTestId('bubble-board')).toBeInTheDocument()
    expect(screen.getByTestId('score')).toHaveTextContent('0')
    expect(screen.getByTestId('best')).toHaveTextContent('12500')
    expect(screen.getByTestId('bubble-swap-btn')).toBeInTheDocument()
    expect(screen.getByTestId('bubble-side-panel')).toBeInTheDocument()
    expect(screen.getByTestId('bubble-mobile-telemetry')).toBeInTheDocument()
    expect(screen.getByTestId('bubble-mobile-misses')).toHaveTextContent(`6/${garden.MISSES_PER_DROP}`)
    expect(screen.getByTestId('bubble-mobile-combo')).toHaveTextContent('COMBO ×1')

    // Zero OS emojis & zero developer jargon (no "CVD-Safe"); natural Dewdrop Legend label
    expect(container.textContent).not.toMatch(/[🔊🔇⏸▶🏆📅🪧🫧]/u)
    expect(container.textContent).not.toMatch(/CVD-Safe/i)
    expect(screen.getByTestId('bubble-side-panel').textContent).toContain('Dewdrop Legend')
    expect(screen.getByTestId('bubble-mute-btn').querySelector('svg')).not.toBeNull()
    expect(screen.getByTestId('gate-pause').querySelector('svg')).not.toBeNull()
    expect(screen.getByTestId('bubble-swap-btn').querySelector('svg')).not.toBeNull()

    // Strict 0-spin rAF on initial idle mount!
    expect(rafCalls).toBe(0)
    expect(rafQueue.size).toBe(0)
  })

  it('mobile touch drag-aim-release: pointerdown aims without firing, dragging below shooter cancels, pointerup above fires', () => {
    render(<GameBubbleShooter storageKey="best:bubble-shooter" />)
    mockCanvasRect(480, 524)
    const playZone = document.querySelector('[data-play-zone]') as HTMLElement

    // 1. Touch down aims only — MUST NOT launch shot yet (0 rAF!)
    fireEvent.pointerDown(playZone, { pointerId: 1, pointerType: 'touch', clientX: 300, clientY: 200 })
    expect(rafCalls).toBe(0)

    // 2. Dragging below shooter cancels aim -> releasing MUST NOT launch shot!
    fireEvent.pointerMove(playZone, { pointerId: 1, pointerType: 'touch', clientX: 300, clientY: 512 })
    expect(screen.getByTestId('bubble-hint').textContent).toMatch(/cancel/i)
    fireEvent.pointerUp(playZone, { pointerId: 1, pointerType: 'touch', clientX: 300, clientY: 512 })
    expect(rafCalls).toBe(0)

    // 3. Drag upward and release -> launches shot (rAF starts), then settles back to 0-spin rAF!
    fireEvent.pointerDown(playZone, { pointerId: 2, pointerType: 'touch', clientX: 240, clientY: 160 })
    expect(rafCalls).toBe(0)
    fireEvent.pointerMove(playZone, { pointerId: 2, pointerType: 'touch', clientX: 280, clientY: 160 })
    expect(rafCalls).toBe(0)
    fireEvent.pointerUp(playZone, { pointerId: 2, pointerType: 'touch', clientX: 280, clientY: 160 })
    expect(rafCalls).toBeGreaterThanOrEqual(1)
    expect(rafQueue.size).toBe(1)

    // Settle flight + effects -> returns to strict 0-spin rAF!
    flushFrames(120)
    expect(rafQueue.size).toBe(0)
  })

  it('Swap button and S key swap current/next dewdrops without firing or spinning rAF', () => {
    render(<GameBubbleShooter storageKey="best:bubble-shooter" />)
    const swapBtn = screen.getByTestId('bubble-swap-btn')
    const beforeLabel = swapBtn.getAttribute('aria-label')

    fireEvent.click(swapBtn)
    const afterClickLabel = swapBtn.getAttribute('aria-label')
    expect(afterClickLabel).not.toBe(beforeLabel)
    expect(rafCalls).toBe(0)

    // Pressing S swaps back
    fireEvent.keyDown(window, { key: 's' })
    expect(swapBtn.getAttribute('aria-label')).toBe(beforeLabel)
    expect(rafCalls).toBe(0)
  })

  it('guards 7/7 keyboard edge cases (Ctrl/Meta/Alt/IME/repeat/typing/paused) while Space fires normally', () => {
    const { container } = render(<GameBubbleShooter storageKey="best:bubble-shooter" />)

    fireEvent.keyDown(window, { key: ' ', ctrlKey: true })
    fireEvent.keyDown(window, { key: ' ', metaKey: true })
    fireEvent.keyDown(window, { key: ' ', altKey: true })
    fireEvent.keyDown(window, { key: ' ', repeat: true })
    fireEvent.keyDown(window, { key: ' ', isComposing: true })
    expect(rafCalls).toBe(0)

    const input = document.createElement('input')
    container.appendChild(input)
    fireEvent.keyDown(input, { key: ' ' })
    fireEvent.keyDown(input, { key: 's' })
    expect(rafCalls).toBe(0)
    input.remove()

    // Normal Space fires a shot
    fireEvent.keyDown(window, { key: ' ' })
    expect(rafCalls).toBeGreaterThanOrEqual(1)
  })

  it('auto-pauses on P/blur/visibilitychange (0-spin rAF), UX #8 confirms mid-run New Game, unmount cleans up', () => {
    const { unmount } = render(<GameBubbleShooter storageKey="best:bubble-shooter" />)

    // Fire 1 shot so game is in active playing state with progress
    fireEvent.keyDown(window, { key: ' ' })
    flushFrames(120)
    expect(rafQueue.size).toBe(0)

    // P pauses & focuses Resume
    fireEvent.keyDown(window, { key: 'p', code: 'KeyP' })
    expect(screen.getByTestId('gate-paused')).toBeInTheDocument()
    expect(document.activeElement).toBe(screen.getByTestId('gate-resume'))
    expect(rafQueue.size).toBe(0)

    // Space is blocked while paused
    const callsWhilePaused = rafCalls
    fireEvent.keyDown(window, { key: ' ' })
    expect(rafCalls).toBe(callsWhilePaused)

    // Resume returns to playing
    fireEvent.click(screen.getByTestId('gate-resume'))
    expect(screen.queryByTestId('gate-paused')).not.toBeInTheDocument()

    // window.blur auto-pauses
    fireEvent(window, new Event('blur'))
    expect(screen.getByTestId('gate-paused')).toBeInTheDocument()
    fireEvent.click(screen.getByTestId('gate-resume'))

    // visibilitychange hidden auto-pauses
    Object.defineProperty(document, 'hidden', { configurable: true, value: true })
    Object.defineProperty(document, 'visibilityState', { configurable: true, value: 'hidden' })
    fireEvent(document, new Event('visibilitychange'))
    expect(screen.getByTestId('gate-paused')).toBeInTheDocument()
    Object.defineProperty(document, 'hidden', { configurable: true, value: false })
    Object.defineProperty(document, 'visibilityState', { configurable: true, value: 'visible' })
    fireEvent.click(screen.getByTestId('gate-resume'))

    // UX #8: clicking New Game mid-run opens confirmation dialog, Escape cancels, Confirm resets
    fireEvent.click(screen.getByTestId('bubble-new-btn'))
    expect(screen.getByTestId('bubble-confirm-dialog')).toBeInTheDocument()
    expect(document.activeElement).toBe(screen.getByTestId('bubble-confirm-cancel'))
    fireEvent.keyDown(window, { key: 'Escape' })
    expect(screen.queryByTestId('bubble-confirm-dialog')).not.toBeInTheDocument()

    fireEvent.click(screen.getByTestId('bubble-new-btn'))
    fireEvent.click(screen.getByTestId('bubble-confirm-accept'))
    expect(screen.queryByTestId('bubble-confirm-dialog')).not.toBeInTheDocument()
    expect(screen.getByTestId('score')).toHaveTextContent('0')

    // Launch a shot then unmount -> cancels active rAF with 0 leaks
    fireEvent.keyDown(window, { key: ' ' })
    expect(rafQueue.size).toBe(1)
    unmount()
    expect(cancelCalls).toBeGreaterThanOrEqual(1)
    expect(rafQueue.size).toBe(0)
  })

  it('win clears board with New best!, 400ms overlay shield blocks premature clicks, and View board toggles cleanly', () => {
    // Deterministic 1-shot clear setup
    const grid = garden.emptyGardenGrid(0)
    grid[0][4] = 0
    grid[0][5] = 0
    const winnable = garden.gardenStateFromGrid(grid, 0, 1)
    vi.spyOn(garden, 'createGardenBubbleGame').mockReturnValue(winnable)

    const { container } = render(<GameBubbleShooter storageKey="best:bubble-shooter" />)
    fireEvent.keyDown(window, { key: ' ' })
    flushFrames(120)

    // Win overlay displays Cleared! title + separate New Best! badge + celebration confetti and saves best + stats
    const overlay = screen.getByTestId('game-over')
    expect(overlay).toBeInTheDocument()
    expect(overlay.getAttribute('aria-label')).toBe('Cleared!')
    expect(screen.getByTestId('bubble-new-best-badge')).toHaveTextContent('New Best!')
    expect(overlay.querySelector('canvas')).not.toBeNull()
    expect(localStorage.getItem('best:bubble-shooter')).toBe(String(3 * garden.POP_SCORE + garden.CLEAR_BONUS))
    expect(localStorage.getItem('stats:bubble-shooter')).toBeTruthy()

    // 400ms shield is armed right after win -> pointer click (detail=1) is blocked
    const root = container.querySelector('[data-bubble-root]') as HTMLElement
    expect(root.getAttribute('data-overlay-guard')).toBe('true')
    fireEvent.click(screen.getByTestId('bubble-play-again-btn'), { detail: 1 })
    expect(screen.getByTestId('game-over')).toBeInTheDocument()

    // After 500ms shield clears -> View board hides overlay and reveals review bar, then Show result restores
    act(() => {
      vi.advanceTimersByTime(520)
    })
    expect(root.getAttribute('data-overlay-guard')).toBeNull()
    fireEvent.click(screen.getByTestId('bubble-view-board-btn'), { detail: 1 })
    expect(screen.queryByTestId('game-over')).not.toBeInTheDocument()
    expect(screen.getByTestId('bubble-review-bar')).toBeInTheDocument()

    fireEvent.click(screen.getByTestId('bubble-show-result-btn'), { detail: 1 })
    expect(screen.getByTestId('game-over')).toBeInTheDocument()
  })

  it('preserves mid-run new best flag so subsequent non-scoring game-over displays New best!', () => {
    // Prior best is 10; Shot 1 pops 3 bubbles (score=30 > 10 mid-run!), Shot 2 lands on DEATH_ROW without scoring
    localStorage.setItem('best:bubble-shooter', '10')
    const grid = garden.emptyGardenGrid(0)
    grid[0][0] = 2 // anchor keeps board non-empty after Shot 1
    grid[0][4] = 0
    grid[0][5] = 0
    // Column 0 vertical chain down to row 9 so firing straight left/down-ish or ceiling drop triggers death
    for (let r = 1; r <= 9; r++) grid[r][0] = (r % 2) + 2
    // Start with missesLeft=1 so Shot 2 (non-matching) pushes ceiling -> row 9 shifts to DEATH_ROW (10) -> game over!
    const startState = garden.gardenStateFromGrid(grid, 0, 1, { missesLeft: 1 })
    vi.spyOn(garden, 'createGardenBubbleGame').mockReturnValue(startState)

    render(<GameBubbleShooter storageKey="best:bubble-shooter" />)

    // Shot 1: straight up pops (0,4)+(0,5)+shot -> score 30 beats best 10 mid-run (game still playing!)
    fireEvent.keyDown(window, { key: ' ' })
    flushFrames(120)
    expect(screen.getByTestId('score')).toHaveTextContent('30')
    expect(screen.getByTestId('best')).toHaveTextContent('30')
    expect(screen.queryByTestId('game-over')).not.toBeInTheDocument()

    // Shot 2: color 1 misses match -> missesLeft hits 0 -> ceiling drops -> row 9 moves to DEATH_ROW -> game over!
    fireEvent.keyDown(window, { key: ' ' })
    flushFrames(120)

    const overlay = screen.getByTestId('game-over')
    expect(overlay).toBeInTheDocument()
    // Loss with new best MUST show "Game Over" as main title, separate "New Best!" badge, and ZERO celebration confetti!
    expect(overlay.getAttribute('aria-label')).toBe('Game Over')
    expect(screen.getByTestId('bubble-new-best-badge')).toHaveTextContent('New Best!')
    expect(overlay.querySelector('canvas')).toBeNull()
    // Desktop sidebar switches away from playing copy to game-over status
    const ceilingCopy = screen.getByTestId('bubble-panel-ceiling-copy')
    expect(ceilingCopy.textContent).not.toMatch(/Next non-matching shot lowers/i)
    expect(screen.getByTestId('bubble-panel-ceiling').textContent).toContain('Round Over')
  })

  it('blurs New Game button immediately on click so focus ring never sticks during play', () => {
    render(<GameBubbleShooter storageKey="best:bubble-shooter" />)
    const newBtn = screen.getByTestId('bubble-new-btn')
    newBtn.focus()
    expect(document.activeElement).toBe(newBtn)
    fireEvent.click(newBtn, { detail: 1 })
    expect(document.activeElement).not.toBe(newBtn)
  })

  it('clears decorative popups immediately under prefers-reduced-motion so 0 extra rAF frames spin after landing', () => {
    vi.spyOn(window, 'matchMedia').mockImplementation((query: string) => ({
      matches: query === '(prefers-reduced-motion: reduce)',
      media: query,
      onchange: null,
      addListener: vi.fn(),
      removeListener: vi.fn(),
      addEventListener: vi.fn(),
      removeEventListener: vi.fn(),
      dispatchEvent: vi.fn(),
    }))

    const grid = garden.emptyGardenGrid(0)
    grid[0][0] = 2
    grid[0][4] = 0
    grid[0][5] = 0
    vi.spyOn(garden, 'createGardenBubbleGame').mockReturnValue(garden.gardenStateFromGrid(grid, 0, 1))

    render(<GameBubbleShooter storageKey="best:bubble-shooter" />)
    fireEvent.keyDown(window, { key: ' ' })
    // Flight takes ~20 frames; immediately on landing frame, rAF must stop (no floating popup loop!)
    flushFrames(35)
    expect(screen.getByTestId('score')).toHaveTextContent('30')
    expect(rafQueue.size).toBe(0)
  })
})
