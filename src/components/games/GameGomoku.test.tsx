import { describe, it, expect, beforeEach, afterEach, vi } from 'vitest'
import { render, screen, fireEvent, waitFor, act } from '@testing-library/react'
import { GameGomoku } from './GameGomoku'
import { loadStats } from '@/lib/gameStats'
import { mulberry32, newGame, place, SIZE, type Difficulty } from '@/lib/games/gomoku/engine'
import {
  formatCoord,
  KAYA_COLORS,
  KAYA_EDGE_UNITS,
  KAYA_FRAME,
  KAYA_STONE_PCT,
  kayaBoardUnits,
  kayaPointPct,
  nearestKayaPoint,
  OVERLAY_SHIELD_MS,
  stepGridIndex,
} from './gomokuArt'

// Keep real aiMove accessible for engine separation assertions while mocking it for deterministic UI win tests.
let useRealAi = false
vi.mock('@/lib/games/gomoku/engine', async (importOriginal) => {
  const real = await importOriginal<typeof import('@/lib/games/gomoku/engine')>()
  return {
    ...real,
    aiMove: (state: Parameters<typeof real.aiMove>[0], player: Parameters<typeof real.aiMove>[1], diff: Difficulty, rng: Parameters<typeof real.aiMove>[3]) => {
      if (useRealAi) return real.aiMove(state, player, diff, rng)
      const start = (real.SIZE - 1) * real.SIZE
      for (let i = start; i < start + real.SIZE; i++) if (state.board[i] === 0) return i
      return -1
    },
  }
})

const cell = (r: number, c: number) => {
  const el = document.querySelector<HTMLButtonElement>(`button[aria-label^="Row ${r}, column ${c},"]`)
  if (!el) throw new Error(`no cell ${r},${c}`)
  return el
}

const wins = () => screen.getByTestId('gomoku-wins').textContent

describe('GameGomoku record integrity', { timeout: 20000 }, () => {
  beforeEach(() => {
    useRealAi = false
    localStorage.clear()
  })

  it('a finished vs-CPU win cannot be undone and replayed for extra wins', async () => {
    render(<GameGomoku storageKey="best:gomoku" />)
    for (let c = 1; c <= 5; c++) {
      await waitFor(() => expect((cell(1, c) as HTMLButtonElement).disabled).toBe(false))
      fireEvent.click(cell(1, c))
    }
    expect(screen.getByTestId('gomoku-win-line')).toBeTruthy()
    expect(screen.queryByTestId('gomoku-result-win')).toBeNull()
    expect(wins()).toContain('1')
    await screen.findByTestId('gomoku-result-win', {}, { timeout: 4000 })
    expect(wins()).toContain('1')
    expect(loadStats('gomoku').plays).toBe(1)

    expect((screen.getByRole('button', { name: 'Undo' }) as HTMLButtonElement).disabled).toBe(true)
    act(() => {
      fireEvent.keyDown(window, { key: 'u' })
    })
    expect(screen.getByTestId('gomoku-result-win')).toBeTruthy()
    expect(cell(1, 5).getAttribute('aria-label')).toContain('Black stone')
    expect(wins()).toContain('1')
    expect(localStorage.getItem('best:gomoku')).toBe('1')
    expect(loadStats('gomoku').plays).toBe(1)
  })

  it('a 2-player win does not count toward vs-CPU Wins, the leaderboard, or stats', async () => {
    render(<GameGomoku storageKey="best:gomoku" />)
    await screen.findByTestId('gomoku-board')
    fireEvent.click(screen.getByRole('button', { name: '2 Player' }))
    for (let c = 1; c <= 5; c++) {
      fireEvent.click(cell(1, c))
      if (c < 5) fireEvent.click(cell(SIZE, c))
    }
    await screen.findByTestId('gomoku-result-win', {}, { timeout: 4000 })
    expect(wins()).toContain('0')
    expect(localStorage.getItem('best:gomoku')).toBeNull()
    expect(loadStats('gomoku').plays).toBe(0)
  })
})

describe('Garden Kaya Tea-House Board geometry & AI quality', () => {
  it('outer stones never clip the walnut wooden frame (positive Kaya clearance)', () => {
    const stoneRadius = KAYA_STONE_PCT / 200
    const outerStoneEdge = KAYA_EDGE_UNITS - stoneRadius
    expect(outerStoneEdge).toBeGreaterThan(KAYA_FRAME + 0.15)
    expect(kayaBoardUnits(SIZE)).toBeCloseTo(SIZE - 1 + 2 * KAYA_EDGE_UNITS)
    expect(formatCoord(0, SIZE)).toBe('A1')
    expect(formatCoord(7 * SIZE + 7, SIZE)).toBe('H8')
    expect(formatCoord(SIZE * SIZE - 1, SIZE)).toBe('O15')
    expect(stepGridIndex(0, -1, 0, SIZE)).toBe(0)
    expect(stepGridIndex(7 * SIZE + 7, 0, 1, SIZE)).toBe(7 * SIZE + 8)
    expect(nearestKayaPoint(2, 2, 360, 360, SIZE)).toBe(0)
    expect(nearestKayaPoint(358, 358, 360, 360, SIZE)).toBe(SIZE * SIZE - 1)
  })

  it('upgraded AI cleanly separates Hard from Easy and eliminates excessive Hard-vs-Hard draw bias', async () => {
    const { aiMove } = await import('@/lib/games/gomoku/engine')
    useRealAi = true
    let hardVsEasyWins = 0
    for (let g = 0; g < 10; g++) {
      let s = newGame()
      const rng = mulberry32(500 + g * 31)
      while (s.status === 'playing') {
        const m = aiMove(s, s.turn, s.turn === 1 ? 'hard' : 'easy', rng)
        s = place(s, m)
      }
      if (s.winner === 1) hardVsEasyWins++
    }
    expect(hardVsEasyWins).toBeGreaterThanOrEqual(9)

    let hardDraws = 0
    const offsets = [-16, -15, -14, -1, 1, 14, 15, 16, -30, 30]
    for (let g = 0; g < 10; g++) {
      let s = place(place(newGame(), 112), 112 + offsets[g])
      const rng = mulberry32(900 + g * 19)
      while (s.status === 'playing') {
        s = place(s, aiMove(s, s.turn, 'hard', rng))
      }
      if (s.status === 'draw') hardDraws++
    }
    expect(hardDraws).toBeLessThanOrEqual(2)

    // Easy AI defends imminent open-4 threats (opponent's open-3 _XXX_) instead of letting 5-in-a-row walk in
    const openThreeBoard = new Array<number>(SIZE * SIZE).fill(0)
    openThreeBoard[7 * SIZE + 5] = 1
    openThreeBoard[7 * SIZE + 6] = 1
    openThreeBoard[7 * SIZE + 7] = 1
    openThreeBoard[0] = 2
    const openThreeState = {
      board: openThreeBoard,
      turn: 2 as const,
      status: 'playing' as const,
      winner: null,
      winLine: null,
      moves: 4,
      last: 7 * SIZE + 7,
    }
    for (let seed = 1; seed <= 10; seed++) {
      const reply = aiMove(openThreeState, 2, 'easy', mulberry32(seed * 97))
      expect([7 * SIZE + 4, 7 * SIZE + 8]).toContain(reply)
    }
    useRealAi = false
  })
})

describe('GameGomoku Ha·Hb·Hc UX, keyboard a11y, confirm modal, 400ms shield & View board', { timeout: 20000 }, () => {
  beforeEach(() => {
    useRealAi = false
    localStorage.clear()
    vi.useFakeTimers({ toFake: ['setTimeout', 'clearTimeout', 'Date', 'performance'] })
  })
  afterEach(() => {
    vi.useRealTimers()
    vi.restoreAllMocks()
  })

  it('roving tabindex has 1 tab stop, Arrow keys move focus, and Ctrl+N / Ctrl+U are ignored', () => {
    render(<GameGomoku storageKey="best:gomoku" />)
    const boardButtons = [...document.querySelectorAll<HTMLButtonElement>('[data-testid="gomoku-board"] button')]
    expect(boardButtons.filter((b) => b.tabIndex === 0)).toHaveLength(1)

    const center = cell(8, 8)
    center.focus()
    fireEvent.keyDown(center, { key: 'ArrowRight' })
    expect(document.activeElement).toBe(cell(8, 9))
    fireEvent.keyDown(cell(8, 9), { key: 'ArrowDown' })
    expect(document.activeElement).toBe(cell(9, 9))

    // Place a stone, then verify Ctrl+N and Ctrl+U do NOT restart or undo.
    fireEvent.click(cell(8, 8))
    act(() => {
      vi.advanceTimersByTime(360)
    })
    expect(cell(8, 8).getAttribute('aria-label')).toContain('Black stone')
    fireEvent.keyDown(window, { key: 'n', ctrlKey: true })
    fireEvent.keyDown(window, { key: 'u', ctrlKey: true })
    expect(screen.queryByTestId('gomoku-confirm-modal')).toBeNull()
    expect(cell(8, 8).getAttribute('aria-label')).toContain('Black stone')
  })

  it('UX#8 confirm modal guards mid-game New/Mode/Difficulty changes, traps Tab, and restores focus on Esc', () => {
    render(<GameGomoku storageKey="best:gomoku" />)
    fireEvent.click(cell(8, 8))
    act(() => {
      vi.advanceTimersByTime(360)
    })

    const twoBtn = screen.getByRole('button', { name: '2 Player' })
    twoBtn.focus()
    fireEvent.click(twoBtn)
    expect(screen.getByTestId('gomoku-confirm-modal')).toBeTruthy()
    // Board must remain intact until confirmed
    expect(cell(8, 8).getAttribute('aria-label')).toContain('Black stone')

    // Esc cancels and preserves board
    fireEvent.keyDown(window, { key: 'Escape' })
    expect(screen.queryByTestId('gomoku-confirm-modal')).toBeNull()
    expect(cell(8, 8).getAttribute('aria-label')).toContain('Black stone')

    // Mid-game difficulty switch also requires confirmation
    fireEvent.click(screen.getByRole('button', { name: 'Hard' }))
    expect(screen.getByTestId('gomoku-confirm-modal')).toBeTruthy()
    fireEvent.click(screen.getByTestId('gomoku-confirm-yes'))
    expect(screen.queryByTestId('gomoku-confirm-modal')).toBeNull()
    expect(cell(8, 8).getAttribute('aria-label')).toContain('empty')
  })

  it('400ms game-over shield blocks early dismissal, View board toggles cleanly, and leaderboard starts collapsed', () => {
    render(<GameGomoku storageKey="best:gomoku" />)
    for (let c = 1; c <= 5; c++) {
      fireEvent.click(cell(1, c))
      if (c < 5) {
        act(() => {
          vi.advanceTimersByTime(360)
        })
      }
    }
    // During 1000ms reveal delay, pressing N must NOT wipe the winning board
    fireEvent.keyDown(window, { key: 'n' })
    expect(cell(1, 5).getAttribute('aria-label')).toContain('Black stone')

    // At 1000ms overlay appears with 400ms shield active
    act(() => {
      vi.advanceTimersByTime(1000)
    })
    const root = document.querySelector('[data-gomoku-root]')!
    expect(screen.getByTestId('gomoku-result-win')).toBeTruthy()
    expect(root.getAttribute('data-overlay-guard')).toBe('true')
    // Still shielded at 350ms
    act(() => {
      vi.advanceTimersByTime(350)
    })
    expect(root.getAttribute('data-overlay-guard')).toBe('true')
    // Released at >= 400ms
    act(() => {
      vi.advanceTimersByTime(OVERLAY_SHIELD_MS - 350 + 10)
    })
    expect(root.getAttribute('data-overlay-guard')).toBeNull()

    // Leaderboard submit starts collapsed (no cut-off form at bottom of mobile screen)
    expect(screen.queryByTestId('gomoku-lb-drawer')).toBeNull()
    fireEvent.click(screen.getByTestId('gomoku-lb-toggle'))
    expect(screen.getByTestId('gomoku-lb-drawer')).toBeTruthy()

    // View board hides overlay so player can inspect 5-in-a-row, Show Result restores it
    fireEvent.click(screen.getByTestId('gomoku-view-board'))
    expect(screen.queryByTestId('gomoku-result-win')).toBeNull()
    expect(screen.getByTestId('gomoku-win-line')).toBeTruthy()
    fireEvent.click(screen.getByTestId('gomoku-show-result'))
    expect(screen.getByTestId('gomoku-result-win')).toBeTruthy()
  })

  it('mobile 2-step touch confirm button places stone & settings toggles coords and move numbers', () => {
    render(<GameGomoku storageKey="best:gomoku" />)
    const board = screen.getByTestId('gomoku-board')
    vi.spyOn(board, 'getBoundingClientRect').mockReturnValue({
      x: 0,
      y: 0,
      left: 0,
      top: 0,
      width: 360,
      height: 360,
      right: 360,
      bottom: 360,
      toJSON: () => ({}),
    } as DOMRect)
    const x = (kayaPointPct(7, SIZE) / 100) * 360
    const y = (kayaPointPct(7, SIZE) / 100) * 360

    fireEvent.pointerDown(board, { pointerType: 'touch', isPrimary: true, clientX: x, clientY: y })
    fireEvent.pointerUp(board, { pointerType: 'touch', isPrimary: true, clientX: x, clientY: y })
    fireEvent.click(board, { detail: 1, clientX: x, clientY: y })
    expect(cell(8, 8).getAttribute('aria-label')).toContain('empty')
    fireEvent.click(screen.getByTestId('gomoku-confirm-place'))
    expect(cell(8, 8).getAttribute('aria-label')).toContain('Black stone')

    // Coordinates are ON by default; Settings popover toggles Coordinates and Move Numbers
    expect(screen.getByTestId('gomoku-coords')).toBeTruthy()
    fireEvent.click(screen.getByTestId('gomoku-settings-btn'))
    fireEvent.click(screen.getByTestId('gomoku-toggle-coords'))
    expect(screen.queryByTestId('gomoku-coords')).toBeNull()
    fireEvent.click(screen.getByTestId('gomoku-toggle-numbers'))
    expect(document.querySelectorAll('[data-testid="gomoku-move-num"]').length).toBeGreaterThanOrEqual(1)
  })

  it('pauses CPU timer when tab is hidden and resumes when visible', () => {
    render(<GameGomoku storageKey="best:gomoku" />)
    fireEvent.click(cell(8, 8))
    expect(screen.getByTestId('gomoku-thinking')).toBeTruthy()

    Object.defineProperty(document, 'hidden', { configurable: true, value: true })
    act(() => {
      document.dispatchEvent(new Event('visibilitychange'))
      vi.advanceTimersByTime(1000)
    })
    // CPU must NOT have played while hidden
    expect(screen.getByTestId('gomoku-thinking')).toBeTruthy()
    expect(document.querySelectorAll('[data-testid="gomoku-stone"]')).toHaveLength(1)

    Object.defineProperty(document, 'hidden', { configurable: true, value: false })
    act(() => {
      document.dispatchEvent(new Event('visibilitychange'))
      vi.advanceTimersByTime(360)
    })
    expect(screen.queryByTestId('gomoku-thinking')).toBeNull()
    expect(document.querySelectorAll('[data-testid="gomoku-stone"]')).toHaveLength(2)
  })

  it('audit fixes (H1/M1/L2/L3): confirm modal locks pending touch buttons & traps outside Tab, game-over closes settings, CSS overrides danger text and preserves nope gm-still', () => {
    render(<GameGomoku storageKey="best:gomoku" />)
    const css = Array.from(document.querySelectorAll('style'), (el) => el.textContent ?? '').join('\n')
    expect(css).toContain('[role="alertdialog"] .text-garden-danger-text')
    expect(css).toContain('[data-gomoku-root] *:not([data-fx="nope"])')

    // Make 1 move, then stage a pending touch target so gomoku-confirm-place / gomoku-cancel-place mount
    fireEvent.click(cell(8, 8))
    act(() => {
      vi.advanceTimersByTime(360)
    })
    const board = screen.getByTestId('gomoku-board')
    vi.spyOn(board, 'getBoundingClientRect').mockReturnValue({
      x: 0,
      y: 0,
      left: 0,
      top: 0,
      width: 360,
      height: 360,
      right: 360,
      bottom: 360,
      toJSON: () => ({}),
    } as DOMRect)
    const x = (kayaPointPct(6, SIZE) / 100) * 360
    const y = (kayaPointPct(6, SIZE) / 100) * 360
    fireEvent.pointerDown(board, { pointerType: 'touch', isPrimary: true, clientX: x, clientY: y })
    fireEvent.pointerUp(board, { pointerType: 'touch', isPrimary: true, clientX: x, clientY: y })
    fireEvent.click(board, { detail: 1, clientX: x, clientY: y })
    expect(screen.getByTestId('gomoku-confirm-place')).toBeTruthy()

    // Open UX#8 confirm modal -> pending place/cancel buttons MUST be disabled & cannot place stones
    fireEvent.click(screen.getByRole('button', { name: '2 Player' }))
    expect(screen.getByTestId('gomoku-confirm-modal')).toBeTruthy()
    const placeBtn = screen.getByTestId('gomoku-confirm-place') as HTMLButtonElement
    const cancelBtn = screen.getByTestId('gomoku-cancel-place') as HTMLButtonElement
    expect(placeBtn.disabled).toBe(true)
    expect(cancelBtn.disabled).toBe(true)
    fireEvent.click(placeBtn)
    expect(cell(7, 7).getAttribute('aria-label')).toContain('empty')

    // L3: If focus escapes outside the confirm modal, Tab / Shift+Tab pulls it right back inside
    ;(document.activeElement as HTMLElement | null)?.blur()
    expect(document.activeElement).toBe(document.body)
    fireEvent.keyDown(window, { key: 'Tab' })
    expect(document.activeElement).toBe(screen.getByTestId('gomoku-confirm-cancel'))
    ;(document.activeElement as HTMLElement | null)?.blur()
    fireEvent.keyDown(window, { key: 'Tab', shiftKey: true })
    expect(document.activeElement).toBe(screen.getByTestId('gomoku-confirm-yes'))

    // Switch to 2P, open settings popover, then win -> settings popover auto-closes on game over
    fireEvent.click(screen.getByTestId('gomoku-confirm-yes'))
    fireEvent.click(screen.getByTestId('gomoku-settings-btn'))
    expect(screen.getByTestId('gomoku-settings-popover')).toBeTruthy()
    for (let c = 1; c <= 5; c++) {
      fireEvent.click(cell(1, c))
      if (c < 5) fireEvent.click(cell(SIZE, c))
    }
    expect(screen.queryByTestId('gomoku-settings-popover')).toBeNull()
  })

  it('blind polish fixes: YOUR WINS label, active sound button on game over, unified 2P scoreboard, translucent dashed preview & win-line glow', () => {
    render(<GameGomoku storageKey="best:gomoku" />)

    // Hover/focus preview stone uses translucent alpha (0.40/0.42) + dashed aim ring
    expect(KAYA_COLORS.hoverBlack).toBe('rgba(24, 20, 17, 0.40)')
    expect(KAYA_COLORS.hoverWhite).toBe('rgba(255, 254, 249, 0.42)')
    const preview = cell(8, 8).querySelector<HTMLElement>('[data-testid="gomoku-hover-preview"]')!
    expect(preview).toBeTruthy()
    expect(preview.style.borderStyle).toBe('dashed')

    // 2 Player mode removes duplicate header B·W pill and shows single unified gomoku-2p-board
    fireEvent.click(screen.getByRole('button', { name: '2 Player' }))
    expect(screen.queryByTestId('gomoku-2p-score')).toBeNull()
    expect(screen.getByTestId('gomoku-2p-board')).toBeTruthy()
    fireEvent.click(screen.getByRole('button', { name: 'vs CPU' }))

    // Play a CPU loss (let mocked CPU build 5 on last row while player clicks row 2 non-contiguously)
    const nonLineCols = [1, 3, 5, 7, 9]
    for (const c of nonLineCols) {
      fireEvent.click(cell(2, c))
      act(() => {
        vi.advanceTimersByTime(360)
      })
    }
    expect(screen.getByTestId('gomoku-win-glow')).toBeTruthy()
    expect(screen.getByTestId('gomoku-win-line')).toBeTruthy()
    act(() => {
      vi.advanceTimersByTime(1000)
    })

    // Loss modal displays 'Your Wins' (NOT 'CPU Wins')
    const loseOverlay = screen.getByTestId('gomoku-result-lose')
    expect(loseOverlay.textContent).toContain('Your Wins')
    expect(loseOverlay.textContent).not.toContain('CPU Wins')

    // Sound toggle button stays enabled & functional during game-over modal
    const muteBtn = screen.getByTestId('gomoku-mute-btn') as HTMLButtonElement
    expect(muteBtn.disabled).toBe(false)
    const beforePressed = muteBtn.getAttribute('aria-pressed')
    fireEvent.click(muteBtn)
    expect(muteBtn.getAttribute('aria-pressed')).not.toBe(beforePressed)
    // Other header buttons (settings/New) stay disabled while overlay is open
    expect((screen.getByTestId('gomoku-settings-btn') as HTMLButtonElement).disabled).toBe(true)
  })
})
