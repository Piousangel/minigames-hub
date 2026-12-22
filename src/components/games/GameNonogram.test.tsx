import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest'
import { render, screen, fireEvent, act } from '@testing-library/react'
import { GameNonogram } from './GameNonogram'
import {
  CURATED_PUZZLES,
  NONOGRAM_COLORS,
  OVERLAY_SHIELD_MS,
  POINTER_COMPAT_CLICK_MS,
  puzzleToSolution,
} from '@/lib/games/nonogram/garden'

function mulberry32(seed: number): () => number {
  let a = seed >>> 0
  return () => {
    a |= 0
    a = (a + 0x6d2b79f5) | 0
    let t = Math.imul(a ^ (a >>> 15), 1 | a)
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296
  }
}

const SEED = 4242

function cellAt(r: number, c: number, size: number) {
  return screen.getAllByTestId('nonogram-cell')[r * size + c]
}

function getCurrentPuzzle() {
  const board = screen.getByTestId('nonogram-board')
  const id = board.getAttribute('data-puzzle-id')
  const puzzle = CURATED_PUZZLES.find((p) => p.id === id)
  if (!puzzle) throw new Error(`Unknown puzzle id: ${id}`)
  const solution = puzzleToSolution(puzzle)
  return { puzzle, solution, size: solution.length }
}

function firstBlank(sol: boolean[][]): [number, number] {
  for (let r = 0; r < sol.length; r++) {
    for (let c = 0; c < sol.length; c++) {
      if (!sol[r][c]) return [r, c]
    }
  }
  throw new Error('no blank cell')
}

function firstFilled(sol: boolean[][]): [number, number] {
  for (let r = 0; r < sol.length; r++) {
    for (let c = 0; c < sol.length; c++) {
      if (sol[r][c]) return [r, c]
    }
  }
  throw new Error('no filled cell')
}

describe('GameNonogram', () => {
  beforeEach(() => {
    localStorage.clear()
    vi.useFakeTimers()
    vi.spyOn(Math, 'random').mockImplementation(mulberry32(SEED))
  })

  afterEach(() => {
    vi.useRealTimers()
    vi.restoreAllMocks()
  })

  function mount() {
    render(<GameNonogram storageKey="best:nonogram" />)
    act(() => {
      vi.advanceTimersByTime(1)
    })
    return getCurrentPuzzle()
  }

  it('does not leak the answer: a wrong fill changes no live counter (audit: Mistakes oracle)', () => {
    const { solution, size } = mount()
    const [r, c] = firstBlank(solution)
    expect(screen.queryByTestId('mistakes')).not.toBeInTheDocument()
    fireEvent.pointerDown(cellAt(r, c, size), { button: 0, pointerType: 'mouse', isPrimary: true })
    fireEvent.pointerUp(screen.getByTestId('nonogram-board'))
    expect(cellAt(r, c, size)).toHaveAttribute('data-value', 'filled')
    expect(screen.getByTestId('checks')).toHaveTextContent('0')
    expect(document.querySelector('[data-wrong="true"]')).toBeNull()
  })

  it('Check gives clear toast feedback on 0 errors and marks wrong fills with aria-invalid on errors', () => {
    const { solution, size } = mount()
    // 0 errors -> positive toast
    fireEvent.click(screen.getByTestId('nonogram-check'))
    expect(screen.getByTestId('nonogram-toast')).toHaveTextContent('All filled cells look good!')
    expect(screen.getByTestId('checks')).toHaveTextContent('1')

    // Wrong fill -> warning toast + data-wrong + aria-invalid
    const [r, c] = firstBlank(solution)
    fireEvent.pointerDown(cellAt(r, c, size), { button: 0, pointerType: 'mouse', isPrimary: true })
    fireEvent.pointerUp(screen.getByTestId('nonogram-board'))
    fireEvent.click(screen.getByTestId('nonogram-check'))
    expect(cellAt(r, c, size)).toHaveAttribute('data-wrong', 'true')
    expect(cellAt(r, c, size)).toHaveAttribute('aria-invalid', 'true')
    expect(screen.getByTestId('nonogram-toast')).toHaveTextContent('1 cell needs a second look')
    expect(screen.getByTestId('checks')).toHaveTextContent('2')

    // Painting again hides the stale check result
    fireEvent.pointerDown(cellAt(r, c, size), { button: 0, pointerType: 'mouse', isPrimary: true })
    fireEvent.pointerUp(screen.getByTestId('nonogram-board'))
    expect(document.querySelector('[data-wrong="true"]')).toBeNull()
  })

  it('supports 3 difficulties (5x5, 7x7, 10x10) and UX #8 centered confirm dialog when mid-game', () => {
    const { size } = mount()
    expect(size).toBe(5)
    expect(screen.getAllByTestId('nonogram-cell')).toHaveLength(25)

    // With zero progress, switching to Medium happens immediately
    fireEvent.click(screen.getByTestId('nonogram-diff-medium'))
    act(() => {
      vi.advanceTimersByTime(1)
    })
    expect(screen.getAllByTestId('nonogram-cell')).toHaveLength(49)

    // Switch to Hard 10x10
    fireEvent.click(screen.getByTestId('nonogram-diff-hard'))
    act(() => {
      vi.advanceTimersByTime(1)
    })
    expect(screen.getAllByTestId('nonogram-cell')).toHaveLength(100)

    // Make progress -> clicking Easy opens confirm dialog and disables board tab stops
    fireEvent.pointerDown(cellAt(0, 0, 10), { button: 0, pointerType: 'mouse', isPrimary: true })
    fireEvent.pointerUp(screen.getByTestId('nonogram-board'))
    fireEvent.click(screen.getByTestId('nonogram-diff-easy'))
    expect(screen.getByTestId('nonogram-confirm-dialog')).toHaveAttribute('role', 'dialog')
    for (const cell of screen.getAllByTestId('nonogram-cell')) {
      expect(cell).toHaveAttribute('tabindex', '-1')
    }

    // Escape cancels the confirm dialog
    fireEvent.keyDown(window, { key: 'Escape' })
    expect(screen.queryByTestId('nonogram-confirm-dialog')).not.toBeInTheDocument()
    expect(screen.getAllByTestId('nonogram-cell')).toHaveLength(100)

    // Confirming switches cleanly
    fireEvent.click(screen.getByTestId('nonogram-diff-easy'))
    fireEvent.click(screen.getByTestId('nonogram-confirm-yes'))
    act(() => {
      vi.advanceTimersByTime(1)
    })
    expect(screen.getAllByTestId('nonogram-cell')).toHaveLength(25)
  })

  it('right-click in Fill mode marks X and prevents context menu', () => {
    const { size } = mount()
    const board = screen.getByTestId('nonogram-board')
    const ctxEvent = new MouseEvent('contextmenu', { bubbles: true, cancelable: true })
    board.dispatchEvent(ctxEvent)
    expect(ctxEvent.defaultPrevented).toBe(true)

    fireEvent.pointerDown(cellAt(0, 0, size), { button: 2, pointerType: 'mouse', isPrimary: true })
    fireEvent.pointerUp(board)
    expect(cellAt(0, 0, size)).toHaveAttribute('data-value', 'marked')
  })

  it('supports Auto-X on completed rows, Undo, and Hint', () => {
    const { solution, size } = mount()
    // Find a row with at least one blank cell and fill all its true cells -> Auto-X marks the blanks
    const targetRow = solution.findIndex((row) => row.some((v) => !v) && row.some(Boolean))
    expect(targetRow).toBeGreaterThanOrEqual(0)
    for (let c = 0; c < size; c++) {
      if (solution[targetRow][c]) {
        fireEvent.pointerDown(cellAt(targetRow, c, size), {
          button: 0,
          pointerType: 'mouse',
          isPrimary: true,
        })
        fireEvent.pointerUp(screen.getByTestId('nonogram-board'))
      }
    }
    for (let c = 0; c < size; c++) {
      if (!solution[targetRow][c]) {
        expect(cellAt(targetRow, c, size)).toHaveAttribute('data-value', 'marked')
      }
    }

    // Undo reverts the last fill (and any Auto-X marks applied on that move)
    fireEvent.click(screen.getByTestId('nonogram-undo'))
    const blanksStillMarked = solution[targetRow].some(
      (v, c) => !v && cellAt(targetRow, c, size).getAttribute('data-value') === 'empty',
    )
    expect(blanksStillMarked).toBe(true)

    // Hint fills a solution cell and shows toast
    fireEvent.click(screen.getByTestId('nonogram-hint'))
    expect(screen.getByTestId('nonogram-toast')).toBeInTheDocument()
  })

  it('provides full ARIA grid, keyboard navigation/shortcuts, and modifier guards', () => {
    const { size } = mount()
    expect(screen.getByRole('grid')).toBeInTheDocument()
    expect(screen.getAllByRole('row')).toHaveLength(size + 1) // header row + size board rows
    expect(screen.getAllByRole('gridcell')).toHaveLength(size * size)

    const c00 = cellAt(0, 0, size)
    c00.focus()
    // Modifier key ignored
    fireEvent.keyDown(window, { key: 'ArrowRight', metaKey: true })
    expect(document.activeElement).toBe(c00)

    // ArrowRight moves focus to (0, 1)
    fireEvent.keyDown(window, { key: 'ArrowRight' })
    expect(document.activeElement).toBe(cellAt(0, 1, size))

    // Space applies Fill mode
    fireEvent.keyDown(cellAt(0, 1, size), { key: ' ' })
    expect(cellAt(0, 1, size)).toHaveAttribute('data-value', 'filled')

    // X switches to Mark mode, ArrowDown moves to (1, 1), Enter marks X
    fireEvent.keyDown(window, { key: 'x' })
    expect(screen.getByTestId('nonogram-mode-mark')).toHaveAttribute('aria-pressed', 'true')
    fireEvent.keyDown(window, { key: 'ArrowDown' })
    fireEvent.keyDown(cellAt(1, 1, size), { key: 'Enter' })
    expect(cellAt(1, 1, size)).toHaveAttribute('data-value', 'marked')

    // Z undoes
    fireEvent.keyDown(window, { key: 'z' })
    expect(cellAt(1, 1, size)).toHaveAttribute('data-value', 'empty')
  })

  it('pauses on Pause button, visibilitychange hidden, and window blur without timer drift', () => {
    mount()
    act(() => {
      vi.advanceTimersByTime(3000)
    })
    expect(screen.getByTestId('time')).toHaveTextContent('00:03')

    // Auto-pause on window blur
    act(() => {
      window.dispatchEvent(new Event('blur'))
    })
    expect(screen.getByTestId('nonogram-pause-curtain')).toBeInTheDocument()

    // Time stays frozen while paused
    act(() => {
      vi.advanceTimersByTime(5000)
    })
    expect(screen.getByTestId('time')).toHaveTextContent('00:03')

    // Resume via button -> resumes cleanly from 00:03
    fireEvent.click(screen.getByTestId('nonogram-resume-btn'))
    expect(screen.queryByTestId('nonogram-pause-curtain')).not.toBeInTheDocument()
    act(() => {
      vi.advanceTimersByTime(2000)
    })
    expect(screen.getByTestId('time')).toHaveTextContent('00:05')
  })

  it('guards compat clicks (detail > 0) for 500ms after pointerDown while passing AT clicks (detail === 0)', () => {
    const { solution, size } = mount()
    const [r, c] = firstFilled(solution)
    const cell = cellAt(r, c, size)

    fireEvent.pointerDown(cell, { button: 0, pointerType: 'mouse', isPrimary: true })
    fireEvent.pointerUp(screen.getByTestId('nonogram-board'))
    expect(cell).toHaveAttribute('data-value', 'filled')

    // Immediate compat click (detail: 1) must NOT undo the fill
    fireEvent.click(cell, { detail: 1 })
    expect(cell).toHaveAttribute('data-value', 'filled')

    // AT / programmatic click (detail: 0) toggles cleanly
    fireEvent.click(cell, { detail: 0 })
    expect(cell).toHaveAttribute('data-value', 'empty')

    // After 500ms, pointer click works again if triggered directly
    act(() => {
      vi.advanceTimersByTime(POINTER_COMPAT_CLICK_MS + 10)
    })
    fireEvent.click(cell, { detail: 1 })
    expect(cell).toHaveAttribute('data-value', 'filled')
  })

  it('filling the picture reveals artwork, activates 400ms overlay shield, and supports View picture / Show result', () => {
    const { puzzle, solution, size } = mount()
    for (let r = 0; r < size; r++) {
      for (let c = 0; c < size; c++) {
        if (solution[r][c]) {
          fireEvent.pointerDown(cellAt(r, c, size), {
            button: 0,
            pointerType: 'mouse',
            isPrimary: true,
          })
          fireEvent.pointerUp(screen.getByTestId('nonogram-board'))
        }
      }
    }

    expect(screen.getByTestId('nonogram-board')).toHaveAttribute('data-revealed', 'true')
    expect(screen.getByTestId('you-win')).toBeInTheDocument()
    expect(screen.getByText(`${puzzle.title} revealed!`)).toBeInTheDocument()
    expect(screen.getByTestId('nonogram-overlay-shield')).toHaveAttribute(
      'data-overlay-shield',
      'true',
    )

    // After 400ms shield lifts
    act(() => {
      vi.advanceTimersByTime(OVERLAY_SHIELD_MS + 10)
    })
    expect(screen.getByTestId('nonogram-overlay-shield')).toHaveAttribute(
      'data-overlay-shield',
      'false',
    )

    // Toggle View picture -> hides overlay to admire full-size colored artwork
    fireEvent.click(screen.getByTestId('nonogram-view-picture'))
    expect(screen.queryByTestId('you-win')).not.toBeInTheDocument()
    expect(screen.getByTestId('nonogram-picture-bar')).toBeInTheDocument()
    expect(screen.getByTestId('nonogram-board')).toHaveAttribute('data-viewing-picture', 'true')

    // Toggle Show result -> brings back summary overlay with Try Medium CTA
    fireEvent.click(screen.getByTestId('nonogram-show-result'))
    expect(screen.getByTestId('you-win')).toBeInTheDocument()
    expect(screen.getByTestId('nonogram-next-difficulty')).toHaveTextContent('Try Medium')
  })

  it('renders Check toast in the dedicated inline status slot outside the board with an explicit dismiss button', () => {
    mount()
    fireEvent.click(screen.getByTestId('nonogram-check'))
    const toast = screen.getByTestId('nonogram-toast')
    const statusSlot = screen.getByTestId('nonogram-status-slot')
    const board = screen.getByTestId('nonogram-board')

    expect(statusSlot.contains(toast)).toBe(true)
    expect(board.contains(toast)).toBe(false)

    // Explicit semantic dismiss button closes toast immediately and restores mobile progress slot
    const dismissBtn = screen.getByRole('button', { name: 'Dismiss message' })
    expect(toast.contains(dismissBtn)).toBe(true)
    fireEvent.click(dismissBtn)
    expect(screen.queryByTestId('nonogram-toast')).not.toBeInTheDocument()
    expect(screen.getByTestId('nonogram-mobile-progress')).toBeInTheDocument()
  })

  it('applies explicit disabled styles on Fill, Mark, and Auto-X when solved and omits duplicate No checks used copy', () => {
    const { solution, size } = mount()
    for (let r = 0; r < size; r++) {
      for (let c = 0; c < size; c++) {
        if (solution[r][c]) {
          fireEvent.pointerDown(cellAt(r, c, size), {
            button: 0,
            pointerType: 'mouse',
            isPrimary: true,
          })
          fireEvent.pointerUp(screen.getByTestId('nonogram-board'))
        }
      }
    }

    // Clean badge shown without redundant "No checks used" text
    expect(screen.getByTestId('nonogram-clean-badge')).toHaveTextContent('No checks')
    expect(screen.queryByText(/no checks used/i)).not.toBeInTheDocument()

    // Tool buttons use explicit disabled palette + cursor: not-allowed + aria-disabled
    const fillBtn = screen.getByTestId('nonogram-mode-fill')
    const markBtn = screen.getByTestId('nonogram-mode-mark')
    const autoXBtn = screen.getByTestId('nonogram-autox-toggle')
    const autoXBadge = screen.getByTestId('nonogram-autox-badge')
    for (const btn of [fillBtn, markBtn, autoXBtn]) {
      expect(btn).toBeDisabled()
      expect(btn).toHaveAttribute('aria-disabled', 'true')
      expect(btn).toHaveStyle({
        backgroundColor: NONOGRAM_COLORS.btnDisabledBg,
        borderColor: NONOGRAM_COLORS.btnDisabledBorder,
        color: NONOGRAM_COLORS.btnDisabledInk,
        cursor: 'not-allowed',
      })
    }
    expect(autoXBadge).toHaveStyle({
      backgroundColor: NONOGRAM_COLORS.btnDisabledBadgeBg,
      color: NONOGRAM_COLORS.btnDisabledInk,
    })
  })

  it('highlights active row and column clues on touch tap and updates compact mobile progress', () => {
    const { size } = mount()
    // Initial mobile progress bar shows 0 filled
    expect(screen.getByTestId('nonogram-mobile-progress')).toHaveTextContent('0/')

    // Touch tap cell (2, 3) activates row 2 and col 3 clue highlights (and keeps them after pointerLeave)
    fireEvent.pointerDown(cellAt(2, 3, size), {
      button: 0,
      pointerType: 'touch',
      isPrimary: true,
    })
    fireEvent.pointerUp(screen.getByTestId('nonogram-board'), { pointerType: 'touch' })
    fireEvent.pointerLeave(screen.getByTestId('nonogram-board'), { pointerType: 'touch' })

    const row2Clue = document.querySelector('[data-row-clue="2"]')
    const col3Clue = document.querySelector('[data-col-clue="3"]')
    const row0Clue = document.querySelector('[data-row-clue="0"]')
    expect(row2Clue).toHaveAttribute('data-active-line', 'true')
    expect(col3Clue).toHaveAttribute('data-active-line', 'true')
    expect(row0Clue).toHaveAttribute('data-active-line', 'false')
    expect(screen.getByTestId('nonogram-mobile-progress')).toHaveTextContent('1/')
  })

  it('clears active row/col highlight on touch pointercancel (both edge pan-y scroll and mid-board cancel)', () => {
    const { size } = mount()
    const board = screen.getByTestId('nonogram-board')

    // Edge row (row 0, touch-action: pan-y) pointerdown should not activate highlight before tap confirms, and pointercancel leaves zero active lines
    fireEvent.pointerDown(cellAt(0, 2, size), {
      button: 0,
      pointerType: 'touch',
      isPrimary: true,
    })
    expect(document.querySelector('[data-active-line="true"]')).toBeNull()
    fireEvent.pointerCancel(board, { pointerType: 'touch' })
    expect(document.querySelector('[data-active-line="true"]')).toBeNull()

    // Mid-board touch pointerdown activates row/col highlight, and pointercancel clears it completely
    fireEvent.pointerDown(cellAt(2, 1, size), {
      button: 0,
      pointerType: 'touch',
      isPrimary: true,
    })
    expect(document.querySelector('[data-row-clue="2"]')).toHaveAttribute('data-active-line', 'true')
    expect(document.querySelector('[data-col-clue="1"]')).toHaveAttribute('data-active-line', 'true')
    fireEvent.pointerCancel(board, { pointerType: 'touch' })
    expect(document.querySelector('[data-active-line="true"]')).toBeNull()
  })

  it('hands crosshair cleanly from pointer hover to keyboard arrow navigation, Tab focus, and Escape clear', () => {
    const { size } = mount()
    const board = screen.getByTestId('nonogram-board')

    // Touch tap cell (2, 2) leaves touch hover on row 2 / col 2
    fireEvent.pointerDown(cellAt(2, 2, size), {
      button: 0,
      pointerType: 'touch',
      isPrimary: true,
    })
    fireEvent.pointerUp(board, { pointerType: 'touch' })
    expect(document.querySelector('[data-row-clue="2"]')).toHaveAttribute('data-active-line', 'true')
    expect(document.querySelector('[data-col-clue="2"]')).toHaveAttribute('data-active-line', 'true')

    // ArrowRight immediately clears stale hover and shifts crosshair to (2, 3)
    fireEvent.keyDown(window, { key: 'ArrowRight' })
    expect(document.querySelector('[data-row-clue="2"]')).toHaveAttribute('data-active-line', 'true')
    expect(document.querySelector('[data-col-clue="2"]')).toHaveAttribute('data-active-line', 'false')
    expect(document.querySelector('[data-col-clue="3"]')).toHaveAttribute('data-active-line', 'true')

    // ArrowDown shifts crosshair to (3, 3)
    fireEvent.keyDown(window, { key: 'ArrowDown' })
    expect(document.querySelector('[data-row-clue="2"]')).toHaveAttribute('data-active-line', 'false')
    expect(document.querySelector('[data-row-clue="3"]')).toHaveAttribute('data-active-line', 'true')
    expect(document.querySelector('[data-col-clue="3"]')).toHaveAttribute('data-active-line', 'true')

    // Touch tap (1, 1) again, wait past compat window, then Tab-focus (0, 0) -> hover cleared, keyboard focus wins
    fireEvent.pointerDown(cellAt(1, 1, size), {
      button: 0,
      pointerType: 'touch',
      isPrimary: true,
    })
    fireEvent.pointerUp(board, { pointerType: 'touch' })
    expect(document.querySelector('[data-row-clue="1"]')).toHaveAttribute('data-active-line', 'true')
    act(() => {
      vi.advanceTimersByTime(POINTER_COMPAT_CLICK_MS + 10)
    })
    fireEvent.focus(cellAt(0, 0, size))
    expect(document.querySelector('[data-row-clue="1"]')).toHaveAttribute('data-active-line', 'false')
    expect(document.querySelector('[data-row-clue="0"]')).toHaveAttribute('data-active-line', 'true')
    expect(document.querySelector('[data-col-clue="0"]')).toHaveAttribute('data-active-line', 'true')

    // Touch tap (2, 1) then Escape -> clears hover & keyboard crosshair completely
    fireEvent.pointerDown(cellAt(2, 1, size), {
      button: 0,
      pointerType: 'touch',
      isPrimary: true,
    })
    fireEvent.pointerUp(board, { pointerType: 'touch' })
    expect(document.querySelector('[data-row-clue="2"]')).toHaveAttribute('data-active-line', 'true')
    fireEvent.keyDown(window, { key: 'Escape' })
    expect(document.querySelector('[data-active-line="true"]')).toBeNull()
  })
})
