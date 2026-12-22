import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { act, fireEvent, render, screen, within } from '@testing-library/react'
import { GameCheckers } from './GameCheckers'
import * as engine from '@/lib/games/checkers/engine'
import { CPU_DELAY_MS, OVERLAY_SHIELD_MS } from '@/lib/games/checkers/garden'

// Mock next/link for isolated component tests
vi.mock('next/link', () => ({
  default: ({ children, href, ...props }: { children: React.ReactNode; href: string }) => (
    <a href={href} {...props}>
      {children}
    </a>
  ),
}))

describe('GameCheckers — Garden Wood & Paper Board remaster', () => {
  beforeEach(() => {
    vi.useFakeTimers()
    localStorage.clear()
  })

  afterEach(() => {
    vi.useRealTimers()
  })

  it('renders 1-row HUD, Normal default difficulty, WAI-ARIA grid/rowgroup/row/gridcell, A–H/1–8 coords, accurate labels, and zero OS emojis', () => {
    render(<GameCheckers storageKey="best:checkers" />)

    expect(screen.getByTestId('checkers-red-count')).toHaveTextContent('12')
    expect(screen.getByTestId('checkers-black-count')).toHaveTextContent('12')
    expect(screen.getByTestId('checkers-wins')).toHaveTextContent('0-0')

    // Default difficulty is Normal
    expect(screen.getByTestId('checkers-diff-normal')).toHaveAttribute('aria-pressed', 'true')
    expect(screen.getByTestId('checkers-diff-easy')).toHaveAttribute('aria-pressed', 'false')
    expect(screen.getByTestId('checkers-diff-hard')).toHaveAttribute('aria-pressed', 'false')

    // Strict WAI-ARIA grid -> 2 rowgroups -> 8 columnheaders + 8 rows + 64 gridcells
    const grid = screen.getByTestId('checkers-board')
    expect(grid).toHaveAttribute('role', 'grid')
    const rowgroups = within(grid).getAllByRole('rowgroup')
    expect(rowgroups).toHaveLength(2)
    expect(within(rowgroups[0]).getAllByRole('columnheader')).toHaveLength(8)
    expect(within(rowgroups[0]).getByText('A')).toBeInTheDocument()
    expect(within(rowgroups[0]).getByText('H')).toBeInTheDocument()
    expect(within(rowgroups[1]).getAllByRole('row')).toHaveLength(8)
    expect(within(rowgroups[1]).getAllByRole('gridcell')).toHaveLength(64)

    // Accurate ARIA labels: friendly piece NEVER says "move here"
    const a3 = within(grid).getByRole('gridcell', { name: 'A3, your piece' })
    expect(a3).toBeInTheDocument()
    expect(a3.getAttribute('aria-label')).not.toMatch(/move here/i)

    // Selecting A3 reveals B4 as "B4, valid move"
    fireEvent.click(a3)
    expect(within(grid).getByRole('gridcell', { name: 'B4, valid move' })).toBeInTheDocument()

    // Zero OS emojis inside the checkers board, status bar, action bar, and custom SVG mute button
    const visibleText = [
      screen.getByTestId('checkers-stage').textContent,
      screen.getByTestId('checkers-status-bar').textContent,
      screen.getByTestId('checkers-action-bar').textContent,
      screen.getByTestId('checkers-difficulty-group').textContent,
      screen.getByTestId('checkers-mute-btn').textContent,
    ].join(' ')
    expect(visibleText).not.toMatch(/[👆👑🎉♔🔊🔇]/)
    expect(screen.getByTestId('checkers-mute-btn').querySelector('svg')).not.toBeNull()
  })

  it('retains keyboard focus on the gridcell during CPU turn (aria-disabled, never disabled) and supports Arrow roving nav', () => {
    render(<GameCheckers storageKey="best:checkers" />)

    const grid = screen.getByTestId('checkers-board')
    const a3 = within(grid).getByRole('gridcell', { name: 'A3, your piece' })
    a3.focus()
    expect(document.activeElement).toBe(a3)

    // Enter selects A3
    fireEvent.keyDown(a3, { key: 'Enter' })
    expect(a3).toHaveAttribute('aria-selected', 'true')

    // ArrowUp -> A4, ArrowRight -> B4 (valid move)
    fireEvent.keyDown(a3, { key: 'ArrowUp' })
    const a4 = within(grid).getByRole('gridcell', { name: 'A4, light square' })
    expect(document.activeElement).toBe(a4)

    fireEvent.keyDown(a4, { key: 'ArrowRight' })
    const b4 = within(grid).getByRole('gridcell', { name: 'B4, valid move' })
    expect(document.activeElement).toBe(b4)

    // Enter moves A3 -> B4, starting CPU turn — focus MUST remain on B4 (not document.body!)
    fireEvent.keyDown(b4, { key: 'Enter' })
    expect(screen.getByTestId('checkers-status-bar')).toHaveTextContent(/Computer is thinking/i)
    expect(b4).not.toBeDisabled()
    expect(b4).toHaveAttribute('aria-disabled', 'true')
    expect(document.activeElement).toBe(b4)
    expect(document.activeElement?.tagName).not.toBe('BODY')

    // Last-move highlight marks origin A3 and destination B4
    expect(a3).toHaveAttribute('data-last-move', 'from')
    expect(b4).toHaveAttribute('data-last-move', 'to')

    // Advance CPU delay -> computer moves and returns turn to player
    act(() => {
      vi.advanceTimersByTime(CPU_DELAY_MS + 50)
    })
    expect(screen.getByTestId('checkers-status-bar')).toHaveTextContent(/Your turn|Jump required/i)
  })

  it('supports Hint (H key & button) and Undo (U/Z keys & button) with modifier-key guards', () => {
    render(<GameCheckers storageKey="best:checkers" />)
    const grid = screen.getByTestId('checkers-board')

    // Undo starts disabled
    const undoBtn = screen.getByTestId('checkers-undo-btn')
    expect(undoBtn).toBeDisabled()

    // Ctrl+H must be ignored
    fireEvent.keyDown(window, { key: 'h', ctrlKey: true })
    expect(screen.getByTestId('checkers-status-bar')).not.toHaveTextContent(/^Hint:/)

    // H key triggers Hint highlight and banner
    fireEvent.keyDown(window, { key: 'h' })
    expect(screen.getByTestId('checkers-status-bar')).toHaveTextContent(/^Hint:/)
    expect(grid.querySelector('[data-hint="from"]')).not.toBeNull()
    expect(grid.querySelector('[data-hint="to"]')).not.toBeNull()

    // Make a player move A3 -> B4 and let CPU reply
    fireEvent.click(within(grid).getByRole('gridcell', { name: /^A3, your piece/ }))
    fireEvent.click(within(grid).getByRole('gridcell', { name: 'B4, valid move' }))

    // During CPU turn, Undo and Hint are safely disabled
    expect(undoBtn).toBeDisabled()
    expect(screen.getByTestId('checkers-hint-btn')).toBeDisabled()

    act(() => {
      vi.advanceTimersByTime(CPU_DELAY_MS + 50)
    })

    // After CPU replies, Undo is enabled and rolls back 1 full round (player + CPU move)
    expect(undoBtn).toBeEnabled()
    // Ctrl+Z must be ignored
    fireEvent.keyDown(window, { key: 'z', ctrlKey: true })
    expect(within(grid).getByRole('gridcell', { name: /^A3,/ })).not.toHaveAttribute('data-piece', 'r')

    // Make a second round move to verify multi-step Undo stack consistency
    fireEvent.click(screen.getByTestId('checkers-hint-btn'))
    const secondDest = grid.querySelector<HTMLButtonElement>('[data-dest]')!
    fireEvent.click(secondDest)
    act(() => {
      vi.advanceTimersByTime(CPU_DELAY_MS + 50)
    })

    // First U rolls back round 2 (Undo remains enabled for round 1)
    fireEvent.keyDown(window, { key: 'u' })
    expect(undoBtn).toBeEnabled()
    expect(within(grid).getByRole('gridcell', { name: /^A3,/ })).not.toHaveAttribute('data-piece', 'r')

    // Second U rolls back round 1 to initial opening board and disables Undo
    fireEvent.keyDown(window, { key: 'u' })
    expect(within(grid).getByRole('gridcell', { name: 'A3, your piece' })).toHaveAttribute('data-piece', 'r')
    expect(undoBtn).toBeDisabled()
  })

  it('keeps gridcell inline boxShadow unset on last-move and capture/valid destination squares so :focus-visible dual halo is never overridden', () => {
    render(<GameCheckers storageKey="best:checkers" />)
    fireEvent.click(screen.getByTestId('checkers-diff-easy'))
    const grid = screen.getByTestId('checkers-board')

    // Verify :focus-visible::after paints the 3px gold ring ON TOP of the 5px inner + 2px outer dark separator rings
    const styleText = document.querySelector('[data-checkers-root] style')?.textContent ?? ''
    expect(styleText).toMatch(
      /\.chk-cell:focus-visible\s*\{[^}]*outline:\s*2px solid transparent;/,
    )
    expect(styleText).toMatch(
      /\.chk-cell:focus-visible::after\s*\{[^}]*box-shadow:\s*inset 0 0 0 3px #[0-9a-fA-F]{6},\s*inset 0 0 0 5px #[0-9a-fA-F]{6},\s*0 0 0 2px #[0-9a-fA-F]{6};/,
    )

    // Select A3 -> check valid destination B4 has decorative inner ring, NOT button inline boxShadow
    const a3 = within(grid).getByRole('gridcell', { name: 'A3, your piece' })
    fireEvent.click(a3)
    const b4 = within(grid).getByRole('gridcell', { name: 'B4, valid move' })
    expect(b4.style.boxShadow).toBe('')
    expect(b4.querySelector('[data-square-ring="true"]')).not.toBeNull()

    // Execute move A3 -> B4 -> check last-move cells also keep button inline boxShadow unset
    fireEvent.click(b4)
    expect(a3).toHaveAttribute('data-last-move', 'from')
    expect(b4).toHaveAttribute('data-last-move', 'to')
    expect(a3.style.boxShadow).toBe('')
    expect(b4.style.boxShadow).toBe('')
    expect(a3.querySelector('[data-square-ring="true"]')).not.toBeNull()
    expect(b4.querySelector('[data-square-ring="true"]')).not.toBeNull()

    act(() => {
      vi.advanceTimersByTime(CPU_DELAY_MS + 50)
    })

    // Play forward until a forced capture appears and assert capture destination keeps inline boxShadow unset
    let checkedCaptureDest = false
    for (let turn = 0; turn < 40; turn++) {
      const forcedEl = grid.querySelector<HTMLButtonElement>('[data-forced="true"]')
      if (forcedEl) {
        fireEvent.click(forcedEl)
        const capDest = grid.querySelector<HTMLButtonElement>('[data-dest="capture"]')!
        expect(capDest.style.boxShadow).toBe('')
        expect(capDest.querySelector('[data-square-ring="true"]')).not.toBeNull()
        checkedCaptureDest = true
        break
      }
      const hintBtn = screen.getByTestId('checkers-hint-btn')
      if (hintBtn.hasAttribute('disabled')) break
      fireEvent.click(hintBtn)
      const destEl = grid.querySelector<HTMLButtonElement>('[data-dest]')
      if (!destEl) break
      fireEvent.click(destEl)
      act(() => {
        vi.advanceTimersByTime(CPU_DELAY_MS + 50)
      })
    }
    expect(checkedCaptureDest).toBe(true)
  })

  it('guards mid-game New and Difficulty switches with UX #8 modal, traps Tab, pauses CPU timer, and restores focus on Cancel', () => {
    render(<GameCheckers storageKey="best:checkers" />)
    const grid = screen.getByTestId('checkers-board')

    // On move 0, switching difficulty happens immediately without confirm modal
    fireEvent.click(screen.getByTestId('checkers-diff-easy'))
    expect(screen.queryByTestId('checkers-confirm-dialog')).not.toBeInTheDocument()
    expect(screen.getByTestId('checkers-diff-easy')).toHaveAttribute('aria-pressed', 'true')

    // Make 1 player move -> CPU turn starts
    fireEvent.click(within(grid).getByRole('gridcell', { name: 'A3, your piece' }))
    fireEvent.click(within(grid).getByRole('gridcell', { name: 'B4, valid move' }))
    expect(screen.getByTestId('checkers-status-bar')).toHaveTextContent(/Computer is thinking/i)

    // Before CPU replies, click Hard -> opens UX #8 confirm dialog & pauses CPU timer
    const hardBtn = screen.getByTestId('checkers-diff-hard')
    hardBtn.focus()
    fireEvent.click(hardBtn)
    const dialog = screen.getByTestId('checkers-confirm-dialog')
    const cancelBtn = screen.getByTestId('checkers-confirm-cancel')
    const yesBtn = screen.getByTestId('checkers-confirm-yes')
    expect(dialog).toHaveAttribute('role', 'dialog')
    expect(document.activeElement).toBe(cancelBtn)

    // Tab trap cycles between Cancel and Confirm
    fireEvent.keyDown(dialog, { key: 'Tab', shiftKey: true })
    expect(document.activeElement).toBe(yesBtn)
    fireEvent.keyDown(dialog, { key: 'Tab' })
    expect(document.activeElement).toBe(cancelBtn)

    // Advance well past CPU delay while modal is open -> CPU MUST NOT move behind modal!
    act(() => {
      vi.advanceTimersByTime(3000)
    })
    // Last move is still player's A3 -> B4
    expect(within(grid).getByRole('gridcell', { name: /^B4,/ })).toHaveAttribute('data-last-move', 'to')

    // Escape cancels, restores trigger focus, and resumes CPU turn
    fireEvent.keyDown(window, { key: 'Escape' })
    expect(screen.queryByTestId('checkers-confirm-dialog')).not.toBeInTheDocument()
    act(() => {
      vi.advanceTimersByTime(10)
    })
    expect(document.activeElement).toBe(hardBtn)

    // Now CPU timer finishes and computer moves!
    act(() => {
      vi.advanceTimersByTime(CPU_DELAY_MS + 50)
    })
    expect(screen.getByTestId('checkers-status-bar')).toHaveTextContent(/Your turn|Jump required/i)

    // Mid-game R shortcut also triggers UX #8 confirm modal, and Yes resets board
    fireEvent.keyDown(window, { key: 'r' })
    expect(screen.getByTestId('checkers-confirm-dialog')).toBeInTheDocument()
    fireEvent.click(screen.getByTestId('checkers-confirm-yes'))
    expect(screen.queryByTestId('checkers-confirm-dialog')).not.toBeInTheDocument()
    expect(within(grid).getByRole('gridcell', { name: 'A3, your piece' })).toHaveAttribute('data-piece', 'r')
  })

  it('pauses CPU turn timer when document becomes hidden and resumes when visible again', () => {
    render(<GameCheckers storageKey="best:checkers" />)
    const grid = screen.getByTestId('checkers-board')

    // Trigger CPU turn
    fireEvent.click(within(grid).getByRole('gridcell', { name: 'A3, your piece' }))
    fireEvent.click(within(grid).getByRole('gridcell', { name: 'B4, valid move' }))

    // Hide document before CPU timer fires
    Object.defineProperty(document, 'hidden', { configurable: true, value: true })
    fireEvent(document, new Event('visibilitychange'))

    act(() => {
      vi.advanceTimersByTime(3000)
    })
    // CPU must not have moved while hidden
    expect(within(grid).getByRole('gridcell', { name: /^B4,/ })).toHaveAttribute('data-last-move', 'to')

    // Return to tab -> CPU resumes and moves
    Object.defineProperty(document, 'hidden', { configurable: true, value: false })
    fireEvent(document, new Event('visibilitychange'))

    act(() => {
      vi.advanceTimersByTime(CPU_DELAY_MS + 50)
    })
    expect(screen.getByTestId('checkers-status-bar')).toHaveTextContent(/Your turn|Jump required/i)
  })

  it('guards against 500ms pointer->click double activation while allowing AT detail===0 clicks', () => {
    render(<GameCheckers storageKey="best:checkers" />)
    const grid = screen.getByTestId('checkers-board')
    const a3 = within(grid).getByRole('gridcell', { name: 'A3, your piece' })
    const b4 = within(grid).getByRole('gridcell', { name: 'B4, empty square' })

    // Pointer down + up selects A3; immediate compat click (detail: 1) must not re-fire
    fireEvent.pointerDown(a3, { pointerId: 1, button: 0 })
    fireEvent.pointerUp(a3, { pointerId: 1, button: 0 })
    fireEvent.click(a3, { detail: 1 })
    expect(a3).toHaveAttribute('aria-selected', 'true')

    // AT click (detail: 0) on B4 immediately moves A3 -> B4
    fireEvent.click(b4, { detail: 0 })
    expect(screen.getByTestId('checkers-status-bar')).toHaveTextContent(/Computer is thinking/i)
  })

  it('shows forced-capture guidance, shields end-game overlay for 400ms, and supports View board <-> Show result', () => {
    render(<GameCheckers storageKey="best:checkers" />)
    // Switch to Easy so a fast deterministic sequence reaches captures and game-over cleanly
    fireEvent.click(screen.getByTestId('checkers-diff-easy'))

    const grid = screen.getByTestId('checkers-board')
    let sawForcedCapture = false

    // Drive a real match using the Hint button until a forced capture appears and the game finishes
    for (let turn = 0; turn < 140; turn++) {
      if (
        screen.queryByTestId('checkers-result-win') ||
        screen.queryByTestId('checkers-result-lose')
      ) {
        break
      }

      if (grid.querySelector('[data-forced="true"]')) {
        sawForcedCapture = true
        expect(screen.getByTestId('checkers-status-bar')).toHaveTextContent(/Jump required|Multi-jump/i)
        const forcedEl = grid.querySelector<HTMLButtonElement>('[data-forced="true"]')!
        fireEvent.click(forcedEl)
        expect(grid.querySelector('[data-jump-target="true"]')).not.toBeNull()
        const capDest = grid.querySelector<HTMLButtonElement>('[data-dest="capture"]')!
        fireEvent.click(capDest)
      } else {
        // Click Hint to select best piece, then click its destination
        const hintBtn = screen.getByTestId('checkers-hint-btn')
        if (!hintBtn.hasAttribute('disabled')) {
          fireEvent.click(hintBtn)
          const destEl = grid.querySelector<HTMLButtonElement>('[data-dest]')
          if (destEl) fireEvent.click(destEl)
        }
      }

      // Break before advancing CPU timer if the player's move just ended the game
      // (otherwise advancing CPU_DELAY_MS=560ms would already expire the 400ms shield).
      if (
        screen.queryByTestId('checkers-result-win') ||
        screen.queryByTestId('checkers-result-lose')
      ) {
        break
      }

      act(() => {
        vi.advanceTimersByTime(CPU_DELAY_MS + 50)
      })
    }

    expect(sawForcedCapture).toBe(true)

    const winOverlay = screen.queryByTestId('checkers-result-win')
    const loseOverlay = screen.queryByTestId('checkers-result-lose')
    const overlay = winOverlay ?? loseOverlay
    expect(overlay).toBeInTheDocument()

    // End-game stats present & no duplicate "New Game" button inside overlay
    expect(screen.getByTestId('checkers-end-moves')).toBeInTheDocument()
    expect(screen.getByTestId('checkers-end-captured')).toBeInTheDocument()
    expect(screen.getByTestId('checkers-end-kings')).toBeInTheDocument()
    expect(within(overlay!).queryByRole('button', { name: /^New Game$/i })).not.toBeInTheDocument()
    if (winOverlay) {
      expect(screen.getByTestId('checkers-try-normal-btn')).toBeInTheDocument()
    }

    // 400ms pointer shield blocks detail > 0 click immediately after game end
    const shieldWrapper = overlay!.parentElement!
    expect(shieldWrapper).toHaveAttribute('data-overlay-shield', 'true')
    fireEvent.click(screen.getByTestId('checkers-view-board-btn'), { detail: 1 })
    expect(screen.queryByTestId('checkers-review-bar')).not.toBeInTheDocument()

    // Arrow keys on board cannot move focus while overlay is open
    const a1 = within(grid).getByRole('gridcell', { name: /^A1,/ })
    const b1 = within(grid).getByRole('gridcell', { name: /^B1,/ })
    fireEvent.keyDown(a1, { key: 'ArrowRight' })
    expect(document.activeElement).not.toBe(b1)

    // After 400ms shield clears, View board <-> Show result toggles cleanly
    act(() => {
      vi.advanceTimersByTime(OVERLAY_SHIELD_MS + 20)
    })
    expect(shieldWrapper).not.toHaveAttribute('data-overlay-shield', 'true')
    fireEvent.click(screen.getByTestId('checkers-view-board-btn'), { detail: 1 })
    expect(screen.getByTestId('checkers-review-bar')).toBeInTheDocument()

    fireEvent.click(screen.getByTestId('checkers-show-result-btn'))
    expect(
      screen.queryByTestId('checkers-result-win') ?? screen.queryByTestId('checkers-result-lose'),
    ).toBeInTheDocument()
  })

  it('shows Turn-0 rule hint, unambiguous mobile Cap/Lost badge, dashed disabled Undo, square lastMoveFrom marker, and Active kings label', () => {
    render(<GameCheckers storageKey="best:checkers" />)
    const grid = screen.getByTestId('checkers-board')

    // Turn-0 lightweight rules hint fits in fixed status banner
    expect(screen.getByTestId('checkers-status-bar')).toHaveTextContent(
      'Your turn · Jumps required · Back row = King',
    )

    // Unambiguous mobile captured pill ("Cap 0 · Lost 0" instead of confusing disc + "+0 / +0")
    const mobileCap = screen.getByTestId('checkers-captured-mobile')
    expect(mobileCap).toHaveTextContent('Cap 0')
    expect(mobileCap).toHaveTextContent('Lost 0')
    expect(mobileCap.textContent).not.toMatch(/\+\d/)

    // Sidebar explicitly labels "Active kings" to distinguish from modal "Crowned"
    expect(screen.getByTestId('checkers-active-kings')).toHaveTextContent('Active kings: 0R · 0B')

    // Disabled Undo omits btn-press and uses dashed disabled CSS styling
    const undoBtn = screen.getByTestId('checkers-undo-btn')
    expect(undoBtn).toBeDisabled()
    expect(undoBtn.className).not.toContain('btn-press')
    const styleText = document.querySelector('[data-checkers-root] style')?.textContent ?? ''
    expect(styleText).toContain('border-style: dashed;')

    // Execute A3 -> B4 and verify lastMoveFrom uses neutral square marker (not yellow circle)
    fireEvent.click(within(grid).getByRole('gridcell', { name: 'A3, your piece' }))
    fireEvent.click(within(grid).getByRole('gridcell', { name: 'B4, valid move' }))
    const a3 = within(grid).getByRole('gridcell', { name: /^A3,/ })
    const fromMarker = a3.querySelector('[data-last-move-marker="from"]')
    expect(fromMarker).not.toBeNull()
    expect(fromMarker?.className).toContain('rounded-[3px]')
    expect(fromMarker?.className).not.toContain('rounded-full')

    // After CPU replies, Undo becomes active and regains btn-press
    act(() => {
      vi.advanceTimersByTime(CPU_DELAY_MS + 50)
    })
    expect(undoBtn).toBeEnabled()
    expect(undoBtn.className).toContain('btn-press')
  })

  it('reports blocked win accurately (never "All enemy pieces defeated"), labels CROWNED stat, and renders reduced-motion-safe victory crest', () => {
    // 1-move blocked win: black man at (5,0) blocked once red moves (7,0) -> (6,1) with red anchor at (7,2)
    const emptyBoard = (): engine.Board =>
      Array.from({ length: engine.SIZE }, () => Array<engine.Cell>(engine.SIZE).fill(null))
    const blockedBoard = emptyBoard()
    blockedBoard[5][0] = { color: 'b', king: false }
    blockedBoard[7][0] = { color: 'r', king: false }
    blockedBoard[7][2] = { color: 'r', king: false }

    const spy = vi.spyOn(engine, 'newGame').mockReturnValueOnce({ board: blockedBoard, turn: 'r' })
    render(<GameCheckers storageKey="best:checkers" />)
    spy.mockRestore()

    const grid = screen.getByTestId('checkers-board')
    fireEvent.click(within(grid).getByRole('gridcell', { name: 'A1, your piece' }))
    fireEvent.click(within(grid).getByRole('gridcell', { name: 'B2, valid move' }))

    // Blocked win copy: enemy piece remains (1), so banner & modal report blocked win
    expect(screen.getByTestId('checkers-status-bar')).toHaveTextContent(
      'You win! Opponent blocked — no legal moves left',
    )
    expect(screen.getByTestId('checkers-status-bar')).not.toHaveTextContent(/All enemy pieces defeated/i)
    const winModal = screen.getByTestId('checkers-result-win')
    expect(within(winModal).getByTestId('checkers-end-reason')).toHaveTextContent(
      'Opponent blocked — no legal moves left',
    )
    // Modal stat label is CROWNED (not ambiguous KINGS)
    expect(within(winModal).getByText('Crowned')).toBeInTheDocument()
    expect(within(winModal).queryByText(/^Kings$/i)).not.toBeInTheDocument()
    // Garden victory SVG crest renders with zero OS emojis
    const crest = within(winModal).getByTestId('checkers-victory-crest')
    expect(crest.tagName.toLowerCase()).toBe('svg')
    expect(winModal.textContent).not.toMatch(/[👑🎉🏆✨]/)
  })

  it('reports "All enemy pieces defeated" when the last enemy piece is captured and respects reduced motion on victory crest', () => {
    // Mock prefers-reduced-motion: reduce
    const origMatchMedia = window.matchMedia
    window.matchMedia = vi.fn().mockImplementation((query: string) => ({
      matches: query === '(prefers-reduced-motion: reduce)',
      media: query,
      onchange: null,
      addEventListener: vi.fn(),
      removeEventListener: vi.fn(),
      addListener: vi.fn(),
      removeListener: vi.fn(),
      dispatchEvent: vi.fn(),
    }))

    const elimBoard: engine.Board = Array.from({ length: engine.SIZE }, () =>
      Array<engine.Cell>(engine.SIZE).fill(null),
    )
    elimBoard[4][1] = { color: 'b', king: false }
    elimBoard[5][0] = { color: 'r', king: false }

    const spy = vi.spyOn(engine, 'newGame').mockReturnValueOnce({ board: elimBoard, turn: 'r' })
    try {
      render(<GameCheckers storageKey="best:checkers" />)
      spy.mockRestore()

      const grid = screen.getByTestId('checkers-board')
      fireEvent.click(within(grid).getByRole('gridcell', { name: 'A3, your piece, jump required' }))
      fireEvent.click(within(grid).getByRole('gridcell', { name: 'C5, capture move' }))

      expect(screen.getByTestId('checkers-status-bar')).toHaveTextContent(
        'You win! All enemy pieces defeated',
      )
      const winModal = screen.getByTestId('checkers-result-win')
      expect(within(winModal).getByTestId('checkers-end-reason')).toHaveTextContent(
        'All enemy pieces defeated',
      )
      const crest = within(winModal).getByTestId('checkers-victory-crest')
      expect(crest.getAttribute('style')).toBeNull()
    } finally {
      window.matchMedia = origMatchMedia
    }
  })
})
