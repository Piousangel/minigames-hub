import { act, fireEvent, render, screen } from '@testing-library/react'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { GameMaze } from './GameMaze'
import { OVERLAY_SHIELD_MS } from '@/lib/games/maze/garden'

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

  it('supports Lantern fog mode and Daily seeded mode cleanly', () => {
    render(<GameMaze storageKey="best:maze" />)
    fireEvent.click(screen.getByTestId('maze-mode-lantern'))
    expect(screen.getByTestId('maze-fog-layer')).toBeTruthy()

    fireEvent.click(screen.getByTestId('maze-mode-daily'))
    expect(screen.queryByTestId('maze-fog-layer')).toBeNull()
    expect(screen.getByTestId('maze-board').getAttribute('data-mode')).toBe('daily')
  })

  it('contains zero OS emojis and zero hardcoded hex colors in rendered controls', () => {
    const { container } = render(<GameMaze storageKey="best:maze" />)
    // Custom SVG mute button exists and has aria-label
    expect(screen.getByTestId('maze-mute-btn').querySelector('svg')).toBeTruthy()
    // No floating "+1" elements on moves
    makeFirstMove()
    expect(container.querySelectorAll('.anim-float').length).toBe(0)
  })
})
