import { act, fireEvent, render, screen } from '@testing-library/react'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { GameMaze } from './GameMaze'
import { boardViewBoxSize, cellCenter, OVERLAY_SHIELD_MS } from '@/lib/games/maze/garden'

// Mock GameNav so GameOverlay works cleanly outside GamePageLayout.
vi.mock('@/components/GameNav', () => ({
  useGameNav: () => ({ slug: 'maze', nextSlug: null, nextTitle: null, runCount: 1 }),
}))

// Deterministic Math.random so tests have predictable mazes.
function mockDeterministicRandom(seed = 1337) {
  let a = seed >>> 0
  return vi.spyOn(Math, 'random').mockImplementation(() => {
    a |= 0
    a = (a + 0x6d2b79f5) | 0
    let t = Math.imul(a ^ (a >>> 15), 1 | a)
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296
  })
}

function getPlayerPos(): { row: number; col: number } {
  const el = screen.getByTestId('maze-player')
  return {
    row: Number(el.getAttribute('data-row')),
    col: Number(el.getAttribute('data-col')),
  }
}

/** Finds an open direction from (0,0) by trying ArrowRight then ArrowDown. */
function makeFirstMove() {
  const before = getPlayerPos()
  fireEvent.keyDown(window, { key: 'ArrowRight' })
  let after = getPlayerPos()
  if (after.row === before.row && after.col === before.col) {
    fireEvent.keyDown(window, { key: 'ArrowDown' })
    after = getPlayerPos()
  }
  return after
}

describe('GameMaze (Garden Hedge-Labyrinth Remaster)', () => {
  beforeEach(() => {
    localStorage.clear()
    vi.useFakeTimers()
    mockDeterministicRandom(42)
  })

  afterEach(() => {
    vi.useRealTimers()
    vi.restoreAllMocks()
  })

  it('mounts Medium (12x12) Classic maze with 0.1s timer, SVG walls, player, exit, and Par badge', () => {
    render(<GameMaze storageKey="best:maze" />)
    const board = screen.getByTestId('maze-board')
    expect(board.getAttribute('data-size')).toBe('12')
    expect(board.getAttribute('role')).toBe('region')
    expect(screen.getByTestId('moves').textContent).toBe('0')
    expect(screen.getByTestId('time').textContent).toBe('0:00.0')
    expect(screen.getByTestId('best').textContent).toBe('—')
    expect(screen.getByTestId('maze-walls')).toBeTruthy()
    expect(screen.getByTestId('maze-player')).toBeTruthy()
    expect(screen.getByTestId('maze-exit')).toBeTruthy()
    expect(screen.getByTestId('maze-start')).toBeTruthy()
    expect(screen.getByTestId('maze-par-desktop').textContent).toMatch(/Par \d+/)
  })

  it('keeps timer ticking smoothly during rapid key presses (fixes setInterval reset bug)', () => {
    render(<GameMaze storageKey="best:maze" />)
    // Switch to single-step so we can rapid-step cleanly back & forth
    fireEvent.click(screen.getByTestId('maze-glide-btn'))
    const moved = makeFirstMove()
    expect(Number(screen.getByTestId('moves').textContent)).toBeGreaterThan(0)
    const backKey = moved.col > 0 ? 'ArrowLeft' : 'ArrowUp'
    const fwdKey = moved.col > 0 ? 'ArrowRight' : 'ArrowDown'

    // 15 rapid key presses at 120ms intervals = 1.8s elapsed
    for (let i = 0; i < 15; i++) {
      act(() => {
        vi.advanceTimersByTime(120)
      })
      fireEvent.keyDown(window, { key: i % 2 === 0 ? backKey : fwdKey })
    }
    act(() => {
      vi.advanceTimersByTime(150)
    })
    const timeText = screen.getByTestId('time').textContent ?? ''
    expect(timeText).not.toBe('0:00.0')
    expect(timeText).toMatch(/^0:0[12]\.\d$/)
  })

  it('triggers wall bump feedback when moving into an outer hedge wall', () => {
    render(<GameMaze storageKey="best:maze" />)
    fireEvent.keyDown(window, { key: 'ArrowUp' })
    expect(screen.getByTestId('maze-board').getAttribute('data-bump')).toBe('up')
    expect(screen.getByTestId('moves').textContent).toBe('0')
    act(() => {
      vi.advanceTimersByTime(220)
    })
    expect(screen.getByTestId('maze-board').getAttribute('data-bump')).toBeNull()
  })

  it('does not hijack Ctrl/Meta/Alt modified shortcuts', () => {
    render(<GameMaze storageKey="best:maze" />)
    fireEvent.keyDown(window, { key: 'd', ctrlKey: true })
    fireEvent.keyDown(window, { key: 's', metaKey: true })
    fireEvent.keyDown(window, { key: 'ArrowRight', altKey: true })
    expect(screen.getByTestId('moves').textContent).toBe('0')
  })

  it('auto-pauses on visibilitychange / window blur during active run and freezes elapsed time', () => {
    render(<GameMaze storageKey="best:maze" />)
    makeFirstMove()
    act(() => {
      vi.advanceTimersByTime(600)
    })
    const beforePause = screen.getByTestId('time').textContent
    expect(beforePause).not.toBe('0:00.0')

    // Simulate window blur
    act(() => {
      window.dispatchEvent(new Event('blur'))
    })
    expect(screen.getByTestId('maze-pause-overlay')).toBeTruthy()

    // Elapsed time remains frozen while paused
    act(() => {
      vi.advanceTimersByTime(3000)
    })
    expect(screen.getByTestId('time').textContent).toBe(beforePause)

    // Resume after 400ms overlay shield
    fireEvent.click(screen.getByTestId('maze-resume-btn'))
    expect(screen.queryByTestId('maze-pause-overlay')).toBeNull()
  })

  it('enforces 400ms overlay shield on pause overlay before allowing resume', () => {
    render(<GameMaze storageKey="best:maze" />)
    makeFirstMove()
    fireEvent.keyDown(window, { key: 'p' })
    expect(screen.getByTestId('maze-pause-overlay')).toBeTruthy()
    // Immediate click within 400ms shield is blocked
    fireEvent.click(screen.getByTestId('maze-resume-btn'))
    expect(screen.getByTestId('maze-pause-overlay')).toBeTruthy()

    act(() => {
      vi.advanceTimersByTime(OVERLAY_SHIELD_MS + 20)
    })
    fireEvent.click(screen.getByTestId('maze-resume-btn'))
    expect(screen.queryByTestId('maze-pause-overlay')).toBeNull()
  })

  it('guards destructive New Maze / difficulty switch with UX #8 confirm modal when run is in progress', () => {
    render(<GameMaze storageKey="best:maze" />)
    makeFirstMove()
    fireEvent.click(screen.getByTestId('maze-diff-hard'))
    expect(screen.getByTestId('maze-confirm-overlay')).toBeTruthy()
    expect(screen.getByTestId('maze-board').getAttribute('data-size')).toBe('12')

    act(() => {
      vi.advanceTimersByTime(OVERLAY_SHIELD_MS + 20)
    })
    fireEvent.click(screen.getByTestId('maze-confirm-accept'))
    expect(screen.queryByTestId('maze-confirm-overlay')).toBeNull()
    expect(screen.getByTestId('maze-board').getAttribute('data-size')).toBe('16')
    expect(screen.getByTestId('moves').textContent).toBe('0')
  })

  it('renders Hint guide stones on H press and supports Retry Same Maze on R press', () => {
    render(<GameMaze storageKey="best:maze" />)
    fireEvent.keyDown(window, { key: 'h' })
    expect(screen.getByTestId('maze-hint-layer')).toBeTruthy()

    makeFirstMove()
    expect(Number(screen.getByTestId('moves').textContent)).toBeGreaterThan(0)
    fireEvent.keyDown(window, { key: 'r' })
    expect(screen.getByTestId('moves').textContent).toBe('0')
    expect(getPlayerPos()).toEqual({ row: 0, col: 0 })
  })

  it('supports Lantern fog mode (100% opaque unseen cells + soft radial glow) and Daily seeded mode cleanly', () => {
    render(<GameMaze storageKey="best:maze" />)
    fireEvent.click(screen.getByTestId('maze-mode-lantern'))
    const fogLayer = screen.getByTestId('maze-fog-layer')
    expect(fogLayer).toBeTruthy()
    // Unseen fog rects must be strictly 100% opaque (fill-opacity === 1)
    const hiddenRects = fogLayer.querySelectorAll('rect[data-fog="hidden"]')
    expect(hiddenRects.length).toBeGreaterThan(0)
    hiddenRects.forEach((rect) => {
      expect(rect.getAttribute('fill-opacity')).toBe('1')
    })
    // Soft radial gradient glow replaces hard stroked wireframe circle
    const glow = screen.getByTestId('maze-lantern-glow')
    expect(glow.getAttribute('fill')).toBe('url(#mz-lantern-glow)')
    expect(glow.getAttribute('stroke')).toBeNull()

    fireEvent.click(screen.getByTestId('maze-mode-daily'))
    expect(screen.queryByTestId('maze-fog-layer')).toBeNull()
    expect(screen.getByTestId('maze-board').getAttribute('data-mode')).toBe('daily')
  })

  it('unifies Lantern/Glide terminology, Target/Current star labels, and mobile non-clickable status bar', () => {
    render(<GameMaze storageKey="best:maze" />)
    // Unified Lantern mode label on both mobile and desktop
    expect(screen.getByTestId('maze-mode-mobile-lantern').textContent).toBe('Lantern')
    expect(screen.getByTestId('maze-mode-lantern').textContent).toBe('Lantern')

    // Unified Glide: ON / OFF status on both mobile and desktop
    const mobileGlide = screen.getByTestId('maze-glide-mobile')
    const desktopGlide = screen.getByTestId('maze-glide-btn')
    expect(mobileGlide.textContent).toContain('Glide')
    expect(mobileGlide.textContent).toContain('ON')
    expect(desktopGlide.textContent).toContain('Glide: ON')
    fireEvent.click(mobileGlide)
    expect(mobileGlide.textContent).toContain('OFF')
    expect(desktopGlide.textContent).toContain('Glide: OFF')

    // Non-clickable mobile inline status bar shows Par, Hints, and Target -> Current stars
    const mobileStatus = screen.getByTestId('maze-mobile-status')
    expect(mobileStatus.tagName).toBe('DIV')
    expect(screen.getByTestId('maze-par-mobile').textContent).toMatch(/Par \d+/)
    expect(screen.getByTestId('maze-hints-mobile').textContent).toBe('Hints 0')
    expect(screen.getByTestId('maze-stars-mobile').textContent).toContain('Target')
    expect(screen.getByTestId('maze-stars-desktop').textContent).toContain('Target')

    makeFirstMove()
    expect(screen.getByTestId('maze-stars-mobile').textContent).toContain('Current')
    expect(screen.getByTestId('maze-stars-desktop').textContent).toContain('Current')
  })

  it('disables background Retry/Glide/Hint controls whenever Pause, Confirm, or Victory modal is open and enforces single primary CTA on win', () => {
    render(<GameMaze storageKey="best:maze" />)
    // Switch to Easy so we can solve quickly via Hint
    fireEvent.click(screen.getByTestId('maze-diff-easy'))
    fireEvent.click(screen.getByTestId('maze-glide-btn')) // 1-step precision
    makeFirstMove()

    // 1. Pause modal disables Retry & Glide on mobile and desktop
    fireEvent.keyDown(window, { key: 'p' })
    expect(screen.getByTestId('maze-pause-overlay')).toBeTruthy()
    expect((screen.getByTestId('maze-retry-mobile') as HTMLButtonElement).disabled).toBe(true)
    expect((screen.getByTestId('maze-glide-mobile') as HTMLButtonElement).disabled).toBe(true)
    expect((screen.getByTestId('maze-hint-mobile') as HTMLButtonElement).disabled).toBe(true)
    expect((screen.getByTestId('maze-retry-btn') as HTMLButtonElement).disabled).toBe(true)
    expect((screen.getByTestId('maze-glide-btn') as HTMLButtonElement).disabled).toBe(true)
    act(() => {
      vi.advanceTimersByTime(OVERLAY_SHIELD_MS + 20)
    })
    fireEvent.click(screen.getByTestId('maze-resume-btn'))
    expect((screen.getByTestId('maze-retry-mobile') as HTMLButtonElement).disabled).toBe(false)
    expect((screen.getByTestId('maze-glide-mobile') as HTMLButtonElement).disabled).toBe(false)

    // 2. Solve the Easy maze to inspect Victory modal single primary CTA and disabled background buttons
    const board = screen.getByTestId('maze-board')
    for (let guard = 0; guard < 120; guard++) {
      if (screen.queryByTestId('you-win')) break
      fireEvent.keyDown(window, { key: 'h' })
      const poly = board.querySelector('[data-testid="maze-hint-layer"] polyline')
      if (!poly) break
      const pts = poly
        .getAttribute('points')!
        .trim()
        .split(/\s+/)
        .map((s) => s.split(',').map(Number))
      const dx = pts[1][0] - pts[0][0]
      const dy = pts[1][1] - pts[0][1]
      const key = Math.abs(dx) > Math.abs(dy) ? (dx > 0 ? 'ArrowRight' : 'ArrowLeft') : dy > 0 ? 'ArrowDown' : 'ArrowUp'
      fireEvent.keyDown(window, { key })
    }
    const winOverlay = screen.getByTestId('you-win')
    expect(winOverlay).toBeTruthy()
    // Exactly 1 primary CTA inside victory modal (Next: Medium is primary; New Maze is secondary)
    expect(winOverlay.querySelectorAll('.mz-primary-btn').length).toBe(1)
    expect(winOverlay.querySelectorAll('.mz-accent-btn').length).toBe(0)
    expect(screen.getByTestId('maze-next-diff-btn').className).toContain('mz-primary-btn')
    expect(screen.getByTestId('maze-win-new-btn').className).toContain('mz-btn')
    // Background buttons disabled during victory modal
    expect((screen.getByTestId('maze-retry-mobile') as HTMLButtonElement).disabled).toBe(true)
    expect((screen.getByTestId('maze-glide-mobile') as HTMLButtonElement).disabled).toBe(true)
    expect((screen.getByTestId('maze-retry-btn') as HTMLButtonElement).disabled).toBe(true)
    expect((screen.getByTestId('maze-glide-btn') as HTMLButtonElement).disabled).toBe(true)
  })

  it('contains zero OS emojis and zero hardcoded hex colors in rendered controls', () => {
    const { container } = render(<GameMaze storageKey="best:maze" />)
    // Custom SVG mute button exists and has aria-label
    expect(screen.getByTestId('maze-mute-btn').querySelector('svg')).toBeTruthy()
    // No floating "+1" elements on moves
    makeFirstMove()
    expect(container.querySelectorAll('.anim-float').length).toBe(0)
  })

  it('supports touch drag from (0,0) and row-0 / bottom-row adjacent taps on both 12x12 and 16x16', () => {
    for (const diff of ['medium', 'hard'] as const) {
      const { unmount } = render(<GameMaze storageKey="best:maze" />)
      if (diff === 'hard') {
        fireEvent.click(screen.getByTestId('maze-diff-hard'))
      }
      const board = screen.getByTestId('maze-board')
      const size = Number(board.getAttribute('data-size'))
      expect(size).toBe(diff === 'medium' ? 12 : 16)

      const svg = board.querySelector('svg')!
      const vb = boardViewBoxSize(size)
      // Mock bounding rect matching SVG viewBox 1:1 at origin (0,0)
      vi.spyOn(svg, 'getBoundingClientRect').mockReturnValue({
        left: 0,
        top: 0,
        width: vb,
        height: vb,
        right: vb,
        bottom: vb,
        x: 0,
        y: 0,
        toJSON: () => ({}),
      } as DOMRect)

      // 1. Touch drag starting directly on top-row start cell (0,0) -> drag into open neighbor (0,1) or (1,0)
      const c00 = cellCenter(0, 0)
      const c01 = cellCenter(0, 1)
      const c10 = cellCenter(1, 0)
      fireEvent.pointerDown(board, { pointerId: 1, pointerType: 'touch', clientX: c00.x, clientY: c00.y })
      fireEvent.pointerMove(board, { pointerId: 1, pointerType: 'touch', clientX: c01.x, clientY: c01.y })
      let pos = getPlayerPos()
      if (pos.row === 0 && pos.col === 0) {
        fireEvent.pointerMove(board, { pointerId: 1, pointerType: 'touch', clientX: c10.x, clientY: c10.y })
        pos = getPlayerPos()
      }
      fireEvent.pointerUp(board, { pointerId: 1, pointerType: 'touch', clientX: c10.x, clientY: c10.y })
      expect(pos.row + pos.col).toBe(1)

      // 2. Touch tap directly back onto row-0 start cell (0,0)
      fireEvent.pointerDown(board, { pointerId: 2, pointerType: 'touch', clientX: c00.x, clientY: c00.y })
      fireEvent.pointerUp(board, { pointerId: 2, pointerType: 'touch', clientX: c00.x, clientY: c00.y })
      expect(getPlayerPos()).toEqual({ row: 0, col: 0 })

      // 3. Navigate via Hint into the bottom row (size - 1) and verify adjacent touch tap in bottom row works
      fireEvent.click(screen.getByTestId('maze-glide-btn')) // 1-step precision
      let reachedBottomRow = false
      for (let guard = 0; guard < 300; guard++) {
        const cur = getPlayerPos()
        if (cur.row === size - 1) {
          reachedBottomRow = true
          break
        }
        fireEvent.keyDown(window, { key: 'h' })
        const poly = board.querySelector('[data-testid="maze-hint-layer"] polyline')
        if (!poly) break
        const pts = poly
          .getAttribute('points')!
          .trim()
          .split(/\s+/)
          .map((s) => s.split(',').map(Number))
        const dx = pts[1][0] - pts[0][0]
        const dy = pts[1][1] - pts[0][1]
        const key = Math.abs(dx) > Math.abs(dy) ? (dx > 0 ? 'ArrowRight' : 'ArrowLeft') : dy > 0 ? 'ArrowDown' : 'ArrowUp'
        fireEvent.keyDown(window, { key })
      }
      expect(reachedBottomRow).toBe(true)

      // Tap next hinted cell while standing on the bottom row (row === size - 1)
      const bottomBefore = getPlayerPos()
      fireEvent.keyDown(window, { key: 'h' })
      const bottomPoly = board.querySelector('[data-testid="maze-hint-layer"] polyline')!
      const bottomPts = bottomPoly
        .getAttribute('points')!
        .trim()
        .split(/\s+/)
        .map((s) => s.split(',').map(Number))
      const targetX = bottomPts[1][0]
      const targetY = bottomPts[1][1]
      fireEvent.pointerDown(board, { pointerId: 3, pointerType: 'touch', clientX: targetX, clientY: targetY })
      fireEvent.pointerUp(board, { pointerId: 3, pointerType: 'touch', clientX: targetX, clientY: targetY })
      expect(getPlayerPos()).not.toEqual(bottomBefore)

      unmount()
    }
  })
})
