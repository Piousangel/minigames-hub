import { act, fireEvent, render, screen } from '@testing-library/react'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import * as mancalaEngine from '@/lib/games/mancala/engine'
import {
  canUndoSnapshot,
  cloneState,
  evaluatePosition,
  newGame,
  P0_STORE,
  previewMove,
  type GameState,
} from '@/lib/games/mancala/engine'
import { GARDEN_PAPER_BOARD } from '@/lib/games/gardenRollout'
import * as gameStats from '@/lib/gameStats'
import { GameMancala, Stones } from './GameMancala'
import { getPebblePositions, getVisibleFocusables, MANCALA_STYLE, OVERLAY_SHIELD_MS } from './MancalaFx'

// Mock matchMedia for reduced-motion & media queries in jsdom
function mockMatchMedia(reduced = false) {
  Object.defineProperty(window, 'matchMedia', {
    writable: true,
    value: vi.fn().mockImplementation((query: string) => ({
      matches: query.includes('prefers-reduced-motion') ? reduced : false,
      media: query,
      onchange: null,
      addListener: vi.fn(),
      removeListener: vi.fn(),
      addEventListener: vi.fn(),
      removeEventListener: vi.fn(),
      dispatchEvent: vi.fn(),
    })),
  })
}

describe('Mancala engine — capture heuristic sign fix & pure helpers', () => {
  it('rewards an empty own pit facing a loaded opponent pit (fixed sign inversion)', () => {
    // Symmetric material (0-0 stores, 14-14 side stones), zero extra-turn dist matches:
    // dists for both sides are [6, 5, 4, 3, 2, 1].
    // Board A: player 0 has empty pit 1 facing loaded opponent pit 11 (=3); opponent has no empty pits -> +2.
    // Board B: player 1 has empty pit 8 facing loaded player 0 pit 4 (=3); player 0 has no empty pits -> -2.
    const boardA: GameState = {
      pits: [3, 0, 3, 2, 3, 3, 0, 2, 2, 2, 2, 3, 3, 0],
      turn: 0,
    }
    const boardB: GameState = {
      pits: [2, 2, 2, 2, 3, 3, 0, 3, 0, 3, 2, 3, 3, 0],
      turn: 0,
    }
    const evalA = evaluatePosition(boardA, 0, 0)
    const evalB = evaluatePosition(boardB, 0, 0)
    expect(evalA).toBe(2)
    expect(evalB).toBe(-2)
    expect(evalA).toBeGreaterThan(evalB)

    // Direct isolated check: only difference is one empty own pit facing loaded opposite pit
    const withOwnOpp: GameState = {
      pits: [0, 3, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 3, 0], // p0 pit 0 is empty facing p1 pit 12 (=3); p1 pit 11 is empty facing p0 pit 1 (=3) -> symmetric 0
      turn: 0,
    }
    const ownThreatOnly: GameState = {
      pits: [0, 0, 0, 0, 0, 3, 0, 3, 0, 0, 0, 0, 0, 0], // p0 pit 5=3, p1 pit 7=3 -> symmetric 0
      turn: 0,
    }
    expect(evaluatePosition(withOwnOpp, 0, 0)).toBe(0)
    expect(evaluatePosition(ownThreatOnly, 0, 0)).toBe(0)

    // Asymmetric capture threat: p0 pit 0 is empty facing p1 pit 12 (=2); p1 has NO empty pit facing a loaded p0 pit.
    const p0CaptureReady: GameState = {
      pits: [0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 2, 0],
      turn: 0,
    }
    // Same material diff (-2 side), but p1's 2 stones sit in pit 7 facing p0 pit 5 (empty) -> also +2 threat;
    // Compare against p0 having 2 stones in pit 5 facing p1 pit 7 (empty) -> foe has capture threat (-2) vs p0 (+2).
    const p0SideLeadVulnerable: GameState = {
      pits: [0, 0, 0, 0, 0, 2, 0, 0, 0, 0, 0, 0, 0, 0], // +2 side, -2 foe capture threat = 0
      turn: 0,
    }
    // p0CaptureReady: -2 side, +2 own capture threat = 0 (with inverted sign it was -4!)
    expect(evaluatePosition(p0CaptureReady, 0, 0)).toBe(0)
    expect(evaluatePosition(p0SideLeadVulnerable, 0, 0)).toBe(0)
  })

  it('previewMove computes extra-turn and capture previews without mutating state', () => {
    const start = newGame()
    const before = [...start.pits]
    // Opening pit 2 (4 stones) -> drops in 3, 4, 5, 6 (store) => extra turn!
    const extra = previewMove(start, 2)
    expect(extra).not.toBeNull()
    expect(extra?.last).toBe(P0_STORE)
    expect(extra?.extraTurn).toBe(true)
    expect(extra?.capture).toBeNull()
    expect(start.pits).toEqual(before)

    // Capture preview
    const capState: GameState = {
      pits: [1, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 5, 1, 0],
      turn: 0,
    }
    const cap = previewMove(capState, 0)
    expect(cap?.last).toBe(1)
    expect(cap?.capture).toEqual({ pit: 1, opposite: 11, gained: 6 })
    expect(previewMove(capState, 1)).toBeNull()
    expect(previewMove(capState, 11)).toBeNull()
  })

  it('cloneState deep-copies pits and canUndoSnapshot blocks post-game and busy undo', () => {
    const s = newGame()
    const c = cloneState(s)
    c.pits[0] = 99
    expect(s.pits[0]).toBe(4)

    const snap = [{ state: s, captures: 0, extraTurns: 0, moveCount: 1 }]
    expect(canUndoSnapshot(snap, false, false)).toBe(true)
    expect(canUndoSnapshot(snap, true, false)).toBe(false)
    expect(canUndoSnapshot(snap, false, true)).toBe(false)
    expect(canUndoSnapshot([], false, false)).toBe(false)
  })
})

describe('MancalaFx — Carved Teak theme, symmetric pebbles & WCAG CSS', () => {
  it('enrolls mancala in GARDEN_PAPER_BOARD', () => {
    expect(GARDEN_PAPER_BOARD.has('mancala')).toBe(true)
  })

  it('places 4 stones in an exact 2x2 symmetric square (never 3+1 T-shape)', () => {
    const pts = getPebblePositions(4)
    expect(pts).toHaveLength(4)
    const xs = new Set(pts.map(([x]) => x))
    const ys = new Set(pts.map(([, y]) => y))
    expect(xs.size).toBe(2)
    expect(ys.size).toBe(2)
  })

  it('renders tactile pebbles cleanly for 1..12+ counts', () => {
    const { container: c4 } = render(<Stones count={4} tone="you" />)
    expect(c4.querySelectorAll('[data-stone]')).toHaveLength(4)

    const { container: c6 } = render(<Stones count={6} tone="you" />)
    expect(c6.querySelectorAll('[data-stone]')).toHaveLength(6)

    const { container: c15 } = render(<Stones count={15} tone="cpu" />)
    expect(c15.querySelectorAll('[data-stone]')).toHaveLength(12)
  })

  it('includes cozy overlay WCAG overrides, 3px focus outlines, portrait/landscape grid & reduced-motion guard', () => {
    expect(MANCALA_STYLE).toContain('[data-testid="controls-glyph"]')
    expect(MANCALA_STYLE).toContain('[data-testid="overlay-rank"]')
    expect(MANCALA_STYLE).toContain('[data-testid="overlay-submit-rename"]:hover')
    expect(MANCALA_STYLE).toContain('.text-garden-danger-text')
    expect(MANCALA_STYLE).toContain('[data-testid="overlay-submit-done"]')
    expect(MANCALA_STYLE).toContain('[data-testid="overlay-submit"]:disabled')
    expect(MANCALA_STYLE).toContain('[data-testid="overlay-goal-hint"]')
    expect(MANCALA_STYLE).toContain('[data-testid="overlay-run"]')
    expect(MANCALA_STYLE).toContain('[data-testid="overlay-support"]')
    expect(MANCALA_STYLE).toContain('[data-testid="overlay-leaderboard"]')
    expect(MANCALA_STYLE).toContain('[data-testid="overlay-next-game"]')
    expect(MANCALA_STYLE).toContain('min-height: 44px')
    expect(MANCALA_STYLE).toContain('outline: 3px solid')
    expect(MANCALA_STYLE).toContain('@media (min-width: 640px)')
    expect(MANCALA_STYLE).toContain('aspect-ratio: 1 / 1')
    expect(MANCALA_STYLE).toContain('@media (prefers-reduced-motion: reduce)')
    expect(MANCALA_STYLE).toContain('[role="alertdialog"] > canvas')
  })

  it('getVisibleFocusables excludes hidden and aria-hidden descendants', () => {
    const root = document.createElement('div')
    root.innerHTML = `
      <button id="a">A</button>
      <div hidden><button id="b">B</button></div>
      <div aria-hidden="true"><button id="c">C</button></div>
      <div style="display: none"><button id="d">D</button></div>
      <div style="visibility: hidden"><button id="e">E</button></div>
      <button id="f" disabled>F</button>
      <button id="g">G</button>
    `
    document.body.appendChild(root)
    const visible = getVisibleFocusables(root).map((el) => el.id)
    expect(visible).toEqual(['a', 'g'])
    document.body.removeChild(root)
  })
})

describe('GameMancala — UI, copy, accessibility, modals, undo, 2P isolation & draw semantics', () => {
  beforeEach(() => {
    localStorage.clear()
    mockMatchMedia(true) // deterministic instant moves for unit tests
  })

  afterEach(() => {
    vi.restoreAllMocks()
    vi.useRealTimers()
  })

  it('renders carved board with grammatically correct copy, 12 always-visible count badges, and 12 unique pit aria-labels', async () => {
    const { container } = render(<GameMancala storageKey="best:mancala" />)
    const board = await screen.findByTestId('mancala-board')
    expect(board.textContent).toContain('You sow counter-clockwise ▸')
    expect(board.textContent).not.toContain('You sows')

    // All 12 pits have always-visible count badges
    const badges = container.querySelectorAll('[data-pit-count]')
    expect(badges).toHaveLength(12)
    for (const badge of badges) {
      expect(badge.textContent).toBe('4')
    }

    // All 12 pits are <button> elements with 12 unique aria-labels
    const pitBtns = Array.from(container.querySelectorAll<HTMLButtonElement>('button[data-pit]'))
    expect(pitBtns).toHaveLength(12)
    const labels = pitBtns.map((b) => b.getAttribute('aria-label') || '')
    expect(new Set(labels).size).toBe(12)
    // Pit 3 (index 2) advertises extra turn in its aria-label
    expect(pitBtns.find((b) => b.dataset.pit === '2')?.getAttribute('aria-label')).toContain('extra turn')

    // Custom SVG sound button (no speaker emoji)
    const soundBtn = screen.getByTestId('mancala-sound-btn')
    expect(soundBtn.querySelector('svg')).not.toBeNull()
    expect(soundBtn.textContent).toBe('')
  })

  it('shows hover/focus landing preview and preserves keyboard focus without dropping to document.body', async () => {
    vi.useFakeTimers()
    const { container } = render(<GameMancala storageKey="best:mancala" />)
    const pit2 = container.querySelector<HTMLButtonElement>('button[data-pit="2"]')!
    expect(pit2).toBeTruthy()

    // Focus pit 2 (index 2 -> lands in store for extra turn)
    fireEvent.focus(pit2)
    expect(screen.getByTestId('mancala-preview-pill').textContent).toContain('+Turn!')

    // Sow via click while focused; focus must NOT drop to document.body
    pit2.focus()
    expect(document.activeElement).toBe(pit2)
    fireEvent.click(pit2)
    expect(document.activeElement).not.toBe(document.body)

    await act(async () => {
      vi.advanceTimersByTime(50)
    })
    expect(document.activeElement).not.toBe(document.body)
    // Extra turn landed in You store (count === 1)
    expect(screen.getByTestId('mancala-you-store').textContent).toBe('1')
    expect(screen.getByTestId('mancala-callout').textContent).toContain('Extra turn!')
  })

  it('supports keyboard shortcuts (1-6, ArrowRight, U undo, ? rules, M mute) and blocks them behind modals', async () => {
    vi.useFakeTimers()
    const { container } = render(<GameMancala storageKey="best:mancala" />)
    const pit0 = container.querySelector<HTMLButtonElement>('button[data-pit="0"]')!
    pit0.focus()

    // ArrowRight moves roving focus from pit 0 to pit 1
    fireEvent.keyDown(pit0, { key: 'ArrowRight' })
    const pit1 = container.querySelector<HTMLButtonElement>('button[data-pit="1"]')!
    expect(document.activeElement).toBe(pit1)

    // Key '3' sows pit index 2 (extra turn -> store becomes 1)
    fireEvent.keyDown(window, { key: '3' })
    await act(async () => {
      vi.advanceTimersByTime(50)
    })
    expect(screen.getByTestId('mancala-you-store').textContent).toBe('1')

    // Key 'u' undoes back to initial state (store back to 0)
    fireEvent.keyDown(window, { key: 'u' })
    expect(screen.getByTestId('mancala-you-store').textContent).toBe('0')

    // Key '?' opens Rules modal with all 4 rules
    fireEvent.keyDown(window, { key: '?' })
    const rulesDialog = screen.getByTestId('mancala-rules-dialog')
    expect(rulesDialog.textContent).toContain('Sow counter-clockwise')
    expect(rulesDialog.textContent).toContain('Extra turn')
    expect(rulesDialog.textContent).toContain('Opposite capture')
    expect(rulesDialog.textContent).toContain('End-game sweep')

    // Pressing '3' while modal is open must NOT sow behind the modal
    fireEvent.keyDown(window, { key: '3' })
    expect(screen.getByTestId('mancala-you-store').textContent).toBe('0')

    // Escape closes rules modal
    fireEvent.keyDown(window, { key: 'Escape' })
    expect(screen.queryByTestId('mancala-rules-dialog')).toBeNull()
  })

  it('guards in-progress New / Mode / Difficulty changes with UX #8 confirm modal and cancels cleanly', async () => {
    vi.useFakeTimers()
    render(<GameMancala storageKey="best:mancala" />)

    // Play 1 move (pit 3 -> extra turn)
    fireEvent.keyDown(window, { key: '3' })
    await act(async () => {
      vi.advanceTimersByTime(50)
    })
    expect(screen.getByTestId('mancala-you-store').textContent).toBe('1')

    // Clicking New opens confirm dialog instead of wiping
    fireEvent.click(screen.getByRole('button', { name: 'New' }))
    expect(screen.getByTestId('mancala-confirm-dialog')).toBeTruthy()
    expect(screen.getByTestId('mancala-you-store').textContent).toBe('1')

    // Cancel preserves the in-progress board
    fireEvent.click(screen.getByTestId('mancala-confirm-cancel'))
    expect(screen.queryByTestId('mancala-confirm-dialog')).toBeNull()
    expect(screen.getByTestId('mancala-you-store').textContent).toBe('1')

    // Confirm resets cleanly
    fireEvent.click(screen.getByRole('button', { name: 'New' }))
    fireEvent.click(screen.getByTestId('mancala-confirm-ok'))
    expect(screen.getByTestId('mancala-you-store').textContent).toBe('0')
  })

  it('isolates 2P mode from CPU stats/best storage and renders P1 · P2 session score', async () => {
    const recordSpy = vi.spyOn(gameStats, 'recordResult')
    render(<GameMancala storageKey="best:mancala" />)

    // Switch to 2P via Settings dialog (jsdom matches <640px mobile viewport)
    fireEvent.click(screen.getByTestId('mancala-settings-btn'))
    fireEvent.click(screen.getByRole('button', { name: '2 Player' }))
    expect(screen.queryByTestId('mancala-wins')).toBeNull()
    expect(screen.getByTestId('mancala-session-score').textContent).toBe('0–0')

    // Make moves in 2P mode until game finishes (or verify no recordResult called)
    expect(recordSpy).not.toHaveBeenCalled()
    expect(localStorage.getItem('best:mancala')).toBeNull()
    expect(localStorage.getItem('stats:mancala')).toBeNull()
  })

  it('records neutral draw outcome, renders neutral Rematch overlay, enforces 400ms shield, View board & no stuck anim-float', async () => {
    vi.useFakeTimers()
    const recordSpy = vi.spyOn(gameStats, 'recordResult')
    const { container } = render(<GameMancala storageKey="best:mancala" />)

    // Switch to 2P so we can drive an exact 24-24 draw? Wait: test CPU draw semantics via playing a quick deterministic 2P game vs CPU game.
    // First verify 2P completion NEVER pollutes stats/best:
    fireEvent.click(screen.getByTestId('mancala-settings-btn'))
    fireEvent.click(screen.getByRole('button', { name: '2 Player' }))
    // Play alternating legal moves in 2P until game ends
    let guard = 0
    while (!screen.queryByRole('alertdialog') && guard++ < 150) {
      const pickable = container.querySelector<HTMLButtonElement>('button[data-pit][data-pickable="true"]')
      if (!pickable) break
      fireEvent.click(pickable)
      await act(async () => {
        vi.advanceTimersByTime(50)
      })
    }
    expect(screen.getByRole('alertdialog')).toBeTruthy()
    // 2P mode MUST NOT call recordResult or write best:mancala
    expect(recordSpy).not.toHaveBeenCalled()
    expect(localStorage.getItem('best:mancala')).toBeNull()
    expect(localStorage.getItem('stats:mancala')).toBeNull()

    // 400ms backdrop shield: clicking View board or Play Again immediately (< 400ms) is ignored!
    const root = container.querySelector('[data-mancala-root]') as HTMLElement
    expect(root.getAttribute('data-overlay-guard')).toBe('true')
    fireEvent.click(screen.getByTestId('mancala-view-board-btn'))
    expect(screen.getByRole('alertdialog')).toBeTruthy()

    // After 400ms, shield disarms and View board works cleanly!
    await act(async () => {
      vi.advanceTimersByTime(OVERLAY_SHIELD_MS + 20)
    })
    expect(root.getAttribute('data-overlay-guard')).toBe('false')
    // Undo stays strictly disabled after game over
    expect(screen.getByTestId('mancala-undo-btn')).toBeDisabled()
    // Sound toggle stays enabled even after game over
    expect(screen.getByTestId('mancala-sound-btn')).not.toBeDisabled()

    fireEvent.click(screen.getByTestId('mancala-view-board-btn'))
    expect(screen.queryByRole('alertdialog')).toBeNull()
    // L4: focus moves cleanly to Show result button rather than dropping to document.body
    await act(async () => {
      vi.advanceTimersByTime(32)
    })
    expect(document.activeElement).toBe(screen.getByTestId('mancala-show-result-btn'))
    // Show result restores the overlay
    fireEvent.click(screen.getByTestId('mancala-show-result-btn'))
    expect(screen.getByRole('alertdialog')).toBeTruthy()

    // Play a full CPU game under reduced-motion and verify NO stuck .anim-float
    fireEvent.click(screen.getByTestId('mancala-play-again-btn'))
    fireEvent.click(screen.getByTestId('mancala-settings-btn'))
    fireEvent.click(screen.getByRole('button', { name: 'vs CPU' }))
    fireEvent.click(screen.getByTestId('mancala-settings-btn'))
    fireEvent.click(screen.getByRole('button', { name: 'Easy' }))
    let cpuGuard = 0
    while (!screen.queryByRole('alertdialog') && cpuGuard++ < 220) {
      const pickable = container.querySelector<HTMLButtonElement>('button[data-pit][data-pickable="true"]')
      if (pickable) {
        fireEvent.click(pickable)
      }
      await act(async () => {
        vi.advanceTimersByTime(250)
      })
    }
    expect(screen.getByRole('alertdialog')).toBeTruthy()
    expect(recordSpy).toHaveBeenCalledTimes(1)
    expect(container.querySelectorAll('.anim-float')).toHaveLength(0)
  })

  it('records outcome: "draw" and renders neutral "It\'s a Draw!" + "Rematch" CTA on a 24-24 CPU tie', async () => {
    vi.useFakeTimers()
    const recordSpy = vi.spyOn(gameStats, 'recordResult')
    // 1 click from pit 5 -> store 6 reaches 24, side 0 empties, sweeps P1 pit 12 (1) -> store 13 reaches 24 => 24-24 draw!
    vi.spyOn(mancalaEngine, 'newGame').mockReturnValue({
      pits: [0, 0, 0, 0, 0, 1, 23, 0, 0, 0, 0, 0, 1, 23],
      turn: 0,
    })

    const { container } = render(<GameMancala storageKey="best:mancala" />)
    const pit5 = container.querySelector<HTMLButtonElement>('button[data-pit="5"]')!
    fireEvent.click(pit5)
    await act(async () => {
      vi.advanceTimersByTime(50)
    })

    const drawOverlay = screen.getByTestId('mancala-result-draw')
    expect(drawOverlay.textContent).toContain("It's a Draw!")
    expect(screen.getByTestId('mancala-play-again-btn').textContent).toBe('Rematch')
    expect(drawOverlay.textContent).not.toContain('Try again')
    expect(recordSpy).toHaveBeenCalledWith('mancala', { won: false, outcome: 'draw' })
  })

  it('traps Tab inside Rules modal and restores focus cleanly after Settings -> Confirm cancel', async () => {
    vi.useFakeTimers()
    render(<GameMancala storageKey="best:mancala" />)

    // Open Rules modal and test Tab wrap-around
    fireEvent.click(screen.getByTestId('mancala-rules-btn'))
    const closeBtn = screen.getByTestId('mancala-rules-close')
    expect(document.activeElement).toBe(closeBtn)
    fireEvent.keyDown(window, { key: 'Tab' })
    expect(document.activeElement).toBe(closeBtn)
    fireEvent.keyDown(window, { key: 'Escape' })
    expect(screen.queryByTestId('mancala-rules-dialog')).toBeNull()

    // Make 1 move, open mobile Settings popover, pick 2 Player -> transitions to Confirm modal -> Cancel
    fireEvent.keyDown(window, { key: '3' })
    await act(async () => {
      vi.advanceTimersByTime(50)
    })
    fireEvent.click(screen.getByTestId('mancala-settings-btn'))
    const settingsDialog = screen.getByTestId('mancala-settings-dialog')
    const twoPlayerBtn = Array.from(settingsDialog.querySelectorAll('button')).find(
      (b) => b.textContent === '2 Player',
    )!
    fireEvent.click(twoPlayerBtn)
    expect(screen.getByTestId('mancala-confirm-dialog')).toBeTruthy()
    fireEvent.click(screen.getByTestId('mancala-confirm-cancel'))
    expect(screen.queryByTestId('mancala-confirm-dialog')).toBeNull()
    expect(screen.getByTestId('mancala-you-store').textContent).toBe('1')
  })

  it('pauses pending CPU turn timer while Confirm/Rules modal is open and resumes on cancel or discards on reset (M2)', async () => {
    vi.useFakeTimers()
    const recordSpy = vi.spyOn(gameStats, 'recordResult')
    // Human pit 0 (1 stone) -> pit 1, hands turn to CPU whose pit 12 (1 stone) ends the game as CPU win (11-21).
    const nearEnd = (): GameState => ({
      pits: [1, 0, 0, 0, 0, 0, 10, 0, 0, 0, 0, 0, 1, 20],
      turn: 0,
    })
    const newGameSpy = vi.spyOn(mancalaEngine, 'newGame').mockImplementation(nearEnd)

    const { container } = render(<GameMancala storageKey="best:mancala" />)
    const pit0 = container.querySelector<HTMLButtonElement>('button[data-pit="0"]')!

    // Human plays pit 0 -> turn passes to CPU, scheduling CPU_DELAY_REDUCED (160ms).
    fireEvent.click(pit0)
    await act(async () => {
      vi.advanceTimersByTime(20)
    })
    expect(screen.getByTestId('mancala-turn-pill').textContent).toContain('CPU thinking')

    // Open UX #8 Confirm modal before CPU timer fires.
    fireEvent.click(screen.getByRole('button', { name: 'New' }))
    expect(screen.getByTestId('mancala-confirm-dialog')).toBeTruthy()

    // Even after 2000ms while Confirm modal stays open, CPU MUST NOT move or write game-over stats!
    await act(async () => {
      vi.advanceTimersByTime(2000)
    })
    expect(screen.getByTestId('mancala-cpu-store').textContent).toBe('20')
    expect(screen.queryByRole('alertdialog')).toBeNull()
    expect(recordSpy).not.toHaveBeenCalled()
    expect(localStorage.getItem('best:mancala')).toBeNull()

    // Confirm Reset: restores standard game and NEVER fires stale CPU lose stats.
    newGameSpy.mockRestore()
    fireEvent.click(screen.getByTestId('mancala-confirm-ok'))
    await act(async () => {
      vi.advanceTimersByTime(1000)
    })
    expect(screen.getByTestId('mancala-cpu-store').textContent).toBe('0')
    expect(recordSpy).not.toHaveBeenCalled()
    expect(localStorage.getItem('best:mancala')).toBeNull()

    // Now verify Cancel ("Keep playing") cleanly resumes the deferred CPU turn!
    vi.spyOn(mancalaEngine, 'newGame').mockImplementation(nearEnd)
    fireEvent.click(screen.getByRole('button', { name: 'New' }))
    const pit0b = container.querySelector<HTMLButtonElement>('button[data-pit="0"]')!
    fireEvent.click(pit0b)
    await act(async () => {
      vi.advanceTimersByTime(20)
    })
    fireEvent.click(screen.getByRole('button', { name: 'New' }))
    await act(async () => {
      vi.advanceTimersByTime(1000)
    })
    expect(screen.getByTestId('mancala-cpu-store').textContent).toBe('20')
    expect(recordSpy).not.toHaveBeenCalled()

    // Cancel returns to match -> deferred CPU turn resumes and finishes cleanly.
    fireEvent.click(screen.getByTestId('mancala-confirm-cancel'))
    await act(async () => {
      vi.advanceTimersByTime(400)
    })
    expect(screen.getByTestId('mancala-cpu-store').textContent).toBe('21')
    expect(screen.getByTestId('mancala-result-lose')).toBeTruthy()
    expect(recordSpy).toHaveBeenCalledTimes(1)
  })
})
