import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest'
import { render, screen, fireEvent, act } from '@testing-library/react'
import { GameLightsOut } from './GameLightsOut'
import { emptyGrid, toggle } from '@/lib/games/lightsout/engine'
import * as garden from '@/lib/games/lightsout/garden'
import { CONFIRM_TIMEOUT_MS, POINTER_COMPAT_CLICK_MS } from '@/lib/games/lightsout/garden'
import { statsKey } from '@/lib/gameStats'

const STORAGE_KEY = 'best:lights-out'

/** 2-move deterministic puzzle: pressing (0,0) then (4,4) solves it cleanly (Par = 2). */
function makeTwoMovePuzzle(difficulty: garden.LightsOutDifficulty): garden.GeneratedPuzzle {
  let grid = emptyGrid()
  grid = toggle(grid, 0, 0) // lights (0,0), (0,1), (1,0) — 3 lit
  grid = toggle(grid, 4, 4) // lights (4,4), (4,3), (3,4) — 6 lit total
  return { grid, par: 2, difficulty }
}

/** 1-move deterministic puzzle: pressing (2,2) solves it immediately (Par = 1, 5 lit). */
function makeOneMovePuzzle(difficulty: garden.LightsOutDifficulty): garden.GeneratedPuzzle {
  const grid = toggle(emptyGrid(), 2, 2)
  return { grid, par: 1, difficulty }
}

/** 1-move corner puzzle: pressing (0,0) solves it immediately (Par = 1, 3 lit → low-lit!). */
function makeLowLitPuzzle(difficulty: garden.LightsOutDifficulty): garden.GeneratedPuzzle {
  const grid = toggle(emptyGrid(), 0, 0)
  return { grid, par: 1, difficulty }
}

function getCell(r: number, c: number): HTMLButtonElement {
  const cell = document.querySelector<HTMLButtonElement>(`[data-row="${r}"][data-col="${c}"]`)
  if (!cell) throw new Error(`Missing cell (${r},${c})`)
  return cell
}

function renderWithPuzzle(
  factory: (d: garden.LightsOutDifficulty) => garden.GeneratedPuzzle = makeTwoMovePuzzle,
) {
  vi.spyOn(garden, 'generateLightsOutPuzzle').mockImplementation((d) => factory(d))
  return render(<GameLightsOut storageKey={STORAGE_KEY} />)
}

describe('GameLightsOut — 정원 종이 판 Ha·Hb·Hc 동작·접근성·가드 검증', () => {
  beforeEach(() => {
    localStorage.clear()
  })

  afterEach(() => {
    vi.useRealTimers()
    vi.restoreAllMocks()
  })

  it('ARIA role="grid"/5×row/25×gridcell·aria-pressed·roving tabIndex·미플레이 Best "—"·LIT<=3 강조를 제공한다', () => {
    renderWithPuzzle(makeLowLitPuzzle)

    const board = screen.getByRole('grid', { name: 'Lights Out board' })
    expect(board.querySelectorAll('[role="row"]')).toHaveLength(5)
    expect(screen.getAllByRole('gridcell')).toHaveLength(25)
    const cells = screen.getAllByTestId('lightsout-cell')
    expect(cells).toHaveLength(25)

    // Roving tabIndex: exactly 1 cell button is tabbable while active
    expect(cells.filter((el) => el.getAttribute('tabindex') === '0')).toHaveLength(1)

    // Unplayed Best must show "—", NEVER "0"
    expect(screen.getByTestId('best')).toHaveTextContent('—')
    expect(screen.getByTestId('moves')).toHaveTextContent('0')
    expect(screen.getByTestId('par')).toHaveTextContent('1')
    expect(screen.getByTestId('lit')).toHaveTextContent('3')

    // LIT <= 3 highlights the root data-low-lit attribute
    const root = document.querySelector('[data-lightsout-root]')
    expect(root).toHaveAttribute('data-low-lit', 'true')

    // aria-pressed matches lit state
    expect(getCell(0, 0)).toHaveAttribute('aria-pressed', 'true')
    expect(getCell(0, 0)).toHaveAttribute('aria-label', 'Light row 1, column 1: on')
    expect(getCell(4, 4)).toHaveAttribute('aria-pressed', 'false')
    expect(getCell(4, 4)).toHaveAttribute('aria-label', 'Light row 5, column 5: off')
  })

  it('호버/포커스 시 십자(+) 영향 프리뷰를 표시하고 보드 이탈 시 해제한다', () => {
    renderWithPuzzle(makeTwoMovePuzzle)

    // Mouse hover over (2,2) previews (2,2) + 4 neighbors
    fireEvent.pointerEnter(getCell(2, 2), { pointerType: 'mouse' })
    for (const [r, c] of [
      [2, 2],
      [1, 2],
      [3, 2],
      [2, 1],
      [2, 3],
    ]) {
      expect(getCell(r, c)).toHaveAttribute('data-preview', 'true')
    }
    expect(getCell(0, 0)).not.toHaveAttribute('data-preview')

    // Leaving the board clears preview
    fireEvent.pointerLeave(screen.getByTestId('lightsout-board'))
    expect(getCell(2, 2)).not.toHaveAttribute('data-preview')

    // Touch pointerEnter must NOT leave a phantom hover preview
    fireEvent.pointerEnter(getCell(2, 2), { pointerType: 'touch' })
    expect(getCell(2, 2)).not.toHaveAttribute('data-preview')
  })

  it('Undo·같은 판 Reset(UX #8 2탭 확인)·GF(2) Hint가 정확히 동작한다', () => {
    renderWithPuzzle(makeTwoMovePuzzle)

    const undoBtn = screen.getByTestId('lightsout-undo-btn')
    const resetBtn = screen.getByTestId('lightsout-reset-btn')
    const hintBtn = screen.getByTestId('lightsout-hint-btn')

    // Initially Undo and Reset are disabled
    expect(undoBtn).toBeDisabled()
    expect(resetBtn).toBeDisabled()
    expect(screen.getByTestId('lit')).toHaveTextContent('6')

    // Request Hint → highlights optimal cell (0,0)
    fireEvent.click(hintBtn)
    expect(getCell(0, 0)).toHaveAttribute('data-hint', 'true')
    expect(screen.getByTestId('lightsout-hint-badge')).toBeInTheDocument()

    // Click hinted cell (0,0) → clears hint, moves=1, lit=3, enables Undo & Reset
    fireEvent.click(getCell(0, 0))
    expect(getCell(0, 0)).not.toHaveAttribute('data-hint')
    expect(screen.getByTestId('moves')).toHaveTextContent('1')
    expect(screen.getByTestId('lit')).toHaveTextContent('3')
    expect(undoBtn).not.toBeDisabled()
    expect(resetBtn).not.toBeDisabled()

    // Make an extra wrong move at (2,2) → moves=2, lit=8
    fireEvent.click(getCell(2, 2))
    expect(screen.getByTestId('moves')).toHaveTextContent('2')
    expect(screen.getByTestId('lit')).toHaveTextContent('8')

    // Undo restores moves=1, lit=3
    fireEvent.click(undoBtn)
    expect(screen.getByTestId('moves')).toHaveTextContent('1')
    expect(screen.getByTestId('lit')).toHaveTextContent('3')

    // First click on Reset opens UX #8 confirm without resetting yet
    fireEvent.click(resetBtn)
    expect(screen.getByTestId('lightsout-confirm-bar')).toBeInTheDocument()
    expect(screen.getByTestId('moves')).toHaveTextContent('1')

    // Second click on Reset restores the SAME initial board to 0 moves (lit=6, par=2)
    fireEvent.click(resetBtn)
    expect(screen.queryByTestId('lightsout-confirm-bar')).not.toBeInTheDocument()
    expect(screen.getByTestId('moves')).toHaveTextContent('0')
    expect(screen.getByTestId('lit')).toHaveTextContent('6')
    expect(screen.getByTestId('par')).toHaveTextContent('2')
    expect(undoBtn).toBeDisabled()
    expect(resetBtn).toBeDisabled()
  })

  it('진행 중 New/난이도 전환 시 UX #8 2탭 확인·Cancel·3.5초 자동 해제를 적용한다', () => {
    vi.useFakeTimers()
    const spy = vi.spyOn(garden, 'generateLightsOutPuzzle').mockImplementation((d) => makeTwoMovePuzzle(d))
    render(<GameLightsOut storageKey={STORAGE_KEY} />)
    expect(spy).toHaveBeenCalledTimes(1)

    // With 0 moves, switching difficulty executes immediately without confirm
    fireEvent.click(screen.getByTestId('lightsout-diff-medium'))
    expect(spy).toHaveBeenCalledTimes(2)
    expect(spy).toHaveBeenLastCalledWith('medium', Math.random)
    expect(screen.queryByTestId('lightsout-confirm-bar')).not.toBeInTheDocument()

    // Make 1 move → now in progress!
    fireEvent.click(getCell(0, 0))
    expect(screen.getByTestId('moves')).toHaveTextContent('1')

    // 1st click on Hard asks for confirmation, does NOT reset yet
    fireEvent.click(screen.getByTestId('lightsout-diff-hard'))
    expect(screen.getByTestId('lightsout-confirm-bar')).toHaveTextContent('Switch to Hard?')
    expect(spy).toHaveBeenCalledTimes(2)

    // Auto-dismisses after CONFIRM_TIMEOUT_MS
    act(() => {
      vi.advanceTimersByTime(CONFIRM_TIMEOUT_MS + 50)
    })
    expect(screen.queryByTestId('lightsout-confirm-bar')).not.toBeInTheDocument()
    expect(screen.getByTestId('moves')).toHaveTextContent('1')

    // 1st click on New asks for confirmation; Cancel dismisses it
    fireEvent.click(screen.getByRole('button', { name: 'New' }))
    expect(screen.getByTestId('lightsout-confirm-bar')).toHaveTextContent('Start a fresh puzzle?')
    fireEvent.click(screen.getByTestId('lightsout-confirm-cancel'))
    expect(screen.queryByTestId('lightsout-confirm-bar')).not.toBeInTheDocument()
    expect(spy).toHaveBeenCalledTimes(2)

    // 1st click on Hard + clicking Confirm switches immediately
    fireEvent.click(screen.getByTestId('lightsout-diff-hard'))
    fireEvent.click(screen.getByTestId('lightsout-confirm-yes'))
    expect(spy).toHaveBeenCalledTimes(3)
    expect(spy).toHaveBeenLastCalledWith('hard', Math.random)
    expect(screen.getByTestId('moves')).toHaveTextContent('0')
  })

  it('화살표 탐색·Space/Enter 토글·u/r/h 단축키 및 Ctrl/Meta/Alt/IME/repeat/입력창/solved 차단 가드가 동작한다', () => {
    renderWithPuzzle(makeTwoMovePuzzle)

    const cell00 = getCell(0, 0)
    cell00.focus()

    // ArrowRight moves focus to (0,1), ArrowDown moves to (1,1)
    fireEvent.keyDown(window, { key: 'ArrowRight' })
    expect(document.activeElement).toBe(getCell(0, 1))
    expect(getCell(0, 1)).toHaveAttribute('tabindex', '0')

    fireEvent.keyDown(window, { key: 'ArrowDown' })
    expect(document.activeElement).toBe(getCell(1, 1))

    // Space on focused cell toggles it (moves=1)
    fireEvent.keyDown(getCell(1, 1), { key: ' ' })
    expect(screen.getByTestId('moves')).toHaveTextContent('1')

    // Modifier keys, repeat, and IME composing MUST be blocked
    fireEvent.keyDown(window, { key: 'u', ctrlKey: true })
    expect(screen.getByTestId('moves')).toHaveTextContent('1')

    fireEvent.keyDown(window, { key: 'r', metaKey: true })
    expect(screen.queryByTestId('lightsout-confirm-bar')).not.toBeInTheDocument()

    fireEvent.keyDown(window, { key: 'h', altKey: true })
    expect(screen.queryByTestId('lightsout-hint-badge')).not.toBeInTheDocument()

    fireEvent.keyDown(window, { key: 'u', repeat: true })
    expect(screen.getByTestId('moves')).toHaveTextContent('1')

    fireEvent.keyDown(window, { key: 'u', isComposing: true })
    expect(screen.getByTestId('moves')).toHaveTextContent('1')

    // Typing target guard: keydown from an <input> must NOT trigger shortcuts
    const input = document.createElement('input')
    document.body.appendChild(input)
    fireEvent.keyDown(input, { key: 'u' })
    expect(screen.getByTestId('moves')).toHaveTextContent('1')
    document.body.removeChild(input)

    // Plain 'u' triggers Undo → moves back to 0
    fireEvent.keyDown(window, { key: 'u' })
    expect(screen.getByTestId('moves')).toHaveTextContent('0')

    // Plain 'h' highlights hint
    fireEvent.keyDown(window, { key: 'h' })
    expect(screen.getByTestId('lightsout-hint-badge')).toBeInTheDocument()

    // Non-primary pointer is ignored
    fireEvent.pointerDown(getCell(2, 2), { isPrimary: false, pointerType: 'touch' })
    expect(screen.getByTestId('moves')).toHaveTextContent('0')
  })

  it('Solved 시 25셀 tabIndex=-1·New 비활성·500ms compat-click 차단·Par 등급·New best·Streak·다음 난이도 CTA·저장 키 보존을 보장한다', () => {
    vi.useFakeTimers()
    vi.setSystemTime(new Date('2026-12-22T12:00:00Z'))
    const spy = vi.spyOn(garden, 'generateLightsOutPuzzle').mockImplementation((d) => makeOneMovePuzzle(d))
    render(<GameLightsOut storageKey={STORAGE_KEY} />)

    // Focus cell (2,2) and press Enter to solve in 1 move (Par 1 → Perfect + New best!)
    getCell(2, 2).focus()
    fireEvent.keyDown(getCell(2, 2), { key: 'Enter' })

    // Overlay visible
    expect(screen.getByTestId('game-over')).toBeInTheDocument()
    expect(screen.getByTestId('lightsout-par-rating')).toHaveTextContent('★ Perfect · At Par!')
    expect(screen.getByTestId('lightsout-new-best-badge')).toHaveTextContent('New best!')
    expect(screen.getByTestId('lightsout-solved-summary')).toHaveTextContent('Easy · 1 move · Par 1 · Streak ×1')

    // All 25 cell buttons MUST have tabIndex=-1 and focus blurred out of board
    const cells = screen.getAllByTestId('lightsout-cell')
    expect(cells.every((el) => el.getAttribute('tabindex') === '-1')).toBe(true)
    expect(screen.getByTestId('lightsout-board').contains(document.activeElement)).toBe(false)

    // Header New button is disabled while Solved modal is open
    expect(screen.getByRole('button', { name: 'New' })).toBeDisabled()

    // Storage keys preserved: best:lights-out and stats:lights-out
    expect(localStorage.getItem(STORAGE_KEY)).toBe('1')
    const rawStats = localStorage.getItem(statsKey('lights-out'))
    expect(rawStats).not.toBeNull()
    const parsedStats = JSON.parse(rawStats!)
    expect(parsedStats.plays).toBe(1)
    expect(parsedStats.wins).toBe(1)
    expect(parsedStats.dist['1']).toBe(1)

    // Global shortcuts blocked while solved
    fireEvent.keyDown(window, { key: 'u' })
    expect(screen.getByTestId('game-over')).toBeInTheDocument()

    // 500ms compat-click guard: clicking Play again or Try Medium within 500ms is ignored!
    fireEvent.click(screen.getByTestId('lightsout-play-again-btn'))
    fireEvent.click(screen.getByTestId('lightsout-next-difficulty-btn'))
    expect(screen.getByTestId('game-over')).toBeInTheDocument()
    expect(spy).toHaveBeenCalledTimes(1)

    // After 500ms, Try Medium upgrades to Medium cleanly
    act(() => {
      vi.advanceTimersByTime(POINTER_COMPAT_CLICK_MS + 20)
    })
    fireEvent.click(screen.getByTestId('lightsout-next-difficulty-btn'))
    expect(spy).toHaveBeenCalledTimes(2)
    expect(spy).toHaveBeenLastCalledWith('medium', Math.random)
    expect(screen.queryByTestId('game-over')).not.toBeInTheDocument()

    // Solve Medium in 2 moves (extra move + fix → 3 moves vs Par 1 = Cleared, or let's make 1 wrong move + undo? No, 1 extra + 1 undo? Wait: press (0,0) then (0,0) then (2,2) = 3 moves vs Par 1 → Great · +2!)
    // Actually pressing (0,0) twice + (2,2) = 3 moves vs Par 1 → Great · +2, no New best (best is already 1), Streak ×2, Try Hard visible!
    vi.advanceTimersByTime(POINTER_COMPAT_CLICK_MS + 20)
    fireEvent.click(getCell(0, 0))
    fireEvent.click(getCell(0, 0))
    fireEvent.click(getCell(2, 2))
    expect(screen.getByTestId('game-over')).toBeInTheDocument()
    expect(screen.getByTestId('lightsout-par-rating')).toHaveTextContent('Great · +2')
    expect(screen.queryByTestId('lightsout-new-best-badge')).not.toBeInTheDocument()
    expect(screen.getByTestId('lightsout-solved-summary')).toHaveTextContent('Medium · 3 moves · Par 1 · Streak ×2')
    expect(screen.getByTestId('lightsout-next-difficulty-btn')).toHaveTextContent('Try Hard')

    // Upgrade to Hard and solve → no next-difficulty button on Hard
    act(() => {
      vi.advanceTimersByTime(POINTER_COMPAT_CLICK_MS + 20)
    })
    fireEvent.click(screen.getByTestId('lightsout-next-difficulty-btn'))
    expect(spy).toHaveBeenLastCalledWith('hard', Math.random)
    fireEvent.click(getCell(2, 2))
    expect(screen.getByTestId('game-over')).toBeInTheDocument()
    expect(screen.queryByTestId('lightsout-next-difficulty-btn')).not.toBeInTheDocument()
    expect(screen.getByTestId('lightsout-play-again-btn')).toHaveTextContent('Play again')
  })

  it('타일 ≥500ms 롱프레스 릴리스 후속 compat click(detail:1)을 차단하고 AT click(detail:0)은 보존한다', () => {
    vi.useFakeTimers()
    vi.setSystemTime(new Date('2026-12-22T12:10:00Z'))
    renderWithPuzzle(makeTwoMovePuzzle)

    const cell = getCell(0, 0)
    expect(cell).toHaveAttribute('aria-pressed', 'true')
    expect(screen.getByTestId('moves')).toHaveTextContent('0')

    // pointerDown toggles once (moves=1, (0,0) becomes off)
    fireEvent.pointerDown(cell, { isPrimary: true, pointerType: 'touch' })
    expect(screen.getByTestId('moves')).toHaveTextContent('1')
    expect(cell).toHaveAttribute('aria-pressed', 'false')

    // Hold for 700ms (>= 500ms), release, then browser emits compat click(detail: 1)
    act(() => {
      vi.advanceTimersByTime(700)
    })
    fireEvent.pointerUp(cell, { isPrimary: true, pointerType: 'touch' })
    fireEvent.click(cell, { detail: 1 })

    // Must remain toggled exactly once — NO XOR revert, NO +2 moves, NO Undo pollution
    expect(screen.getByTestId('moves')).toHaveTextContent('1')
    expect(cell).toHaveAttribute('aria-pressed', 'false')

    // Single Undo returns directly to moves=0 and restores (0,0)=on
    fireEvent.click(screen.getByTestId('lightsout-undo-btn'))
    expect(screen.getByTestId('moves')).toHaveTextContent('0')
    expect(cell).toHaveAttribute('aria-pressed', 'true')

    // AT / keyboard synthetic click(detail: 0) passes through even within 500ms of pointerUp
    fireEvent.pointerDown(cell, { isPrimary: true, pointerType: 'touch' })
    fireEvent.pointerUp(cell, { isPrimary: true, pointerType: 'touch' })
    expect(screen.getByTestId('moves')).toHaveTextContent('1')
    fireEvent.click(cell, { detail: 0 })
    expect(screen.getByTestId('moves')).toHaveTextContent('2')
    expect(cell).toHaveAttribute('aria-pressed', 'true')
  })

  it('25셀 .lo-tile:focus-visible 포커스 링이 인라인 box-shadow와 충돌하지 않는 outline으로 정의된다', () => {
    renderWithPuzzle(makeTwoMovePuzzle)

    const styleEl = document.querySelector('[data-lightsout-root] style')
    expect(styleEl).not.toBeNull()
    const css = styleEl!.textContent ?? ''
    const match = css.match(/\.lo-tile:focus-visible\s*\{([^}]*)\}/)
    expect(match).not.toBeNull()
    const ruleBody = match![1]
    expect(ruleBody).toContain(`outline: 3px solid ${garden.LIGHTSOUT_COLORS.focusRing}`)
    expect(ruleBody).toContain('outline-offset: 2px')
    expect(ruleBody).not.toContain('outline: none')

    // Every one of the 25 cells has the .lo-tile class and no inline outline override
    const cells = screen.getAllByTestId('lightsout-cell')
    expect(cells).toHaveLength(25)
    for (const cell of cells) {
      expect(cell.className).toContain('lo-tile')
      expect(cell.style.outline).toBe('')
    }
  })
})
