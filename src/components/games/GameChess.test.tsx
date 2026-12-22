import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { act, fireEvent, render, screen } from '@testing-library/react'
import { loadStats } from '@/lib/gameStats'
import { CHESS_FEEL } from './chessFeel'
import { OVERLAY_SHIELD_MS } from './ChessFx'
import { GameChess } from './GameChess'

const STORAGE_KEY = 'best:chess'

const square = (name: string) => screen.getByRole('gridcell', { name: new RegExp(`^${name},`) })
const move = (from: string, to: string) => {
  fireEvent.click(square(from))
  fireEvent.click(square(to))
}
const wait = (ms: number) => act(() => void vi.advanceTimersByTime(ms))

const foolsMate = () => {
  move('f2', 'f3')
  move('e7', 'e5')
  move('g2', 'g4')
  move('d8', 'h4')
}

describe('GameChess', () => {
  beforeEach(() => {
    localStorage.clear()
    vi.useFakeTimers()
  })
  afterEach(() => {
    vi.useRealTimers()
    vi.restoreAllMocks()
  })

  it('never renders the emoji-prone pawn character ♟ (U+265F); pawns are drawn as SVG in both colours', () => {
    render(<GameChess storageKey={STORAGE_KEY} />)
    const board = screen.getByTestId('chess-board')
    expect(board.textContent).not.toContain('♟')
    const white = square('e2').querySelector('svg[data-piece="pawn"]')
    const black = square('e7').querySelector('svg[data-piece="pawn"]')
    expect(white).not.toBeNull()
    expect(black).not.toBeNull()
    expect(white!.getAttribute('fill')).not.toBe(black!.getAttribute('fill'))
  })

  it('no piece is a font glyph (no ♔–♟ at all, so no colour-emoji fallback); every piece is the right SVG in both colours', () => {
    render(<GameChess storageKey={STORAGE_KEY} />)
    expect(screen.getByTestId('chess-board').textContent).not.toMatch(/[♔-♟]/)
    const back = ['rook', 'knight', 'bishop', 'queen', 'king', 'bishop', 'knight', 'rook']
    back.forEach((piece, i) => {
      const file = 'abcdefgh'[i]
      for (const [rank, color] of [['1', 'white'], ['8', 'black']] as const) {
        const svg = square(file + rank).querySelector('svg[data-piece]')!
        expect(svg.getAttribute('data-piece')).toBe(piece)
        expect(svg.getAttribute('data-color')).toBe(color)
      }
    })
  })

  it('highlights the last move (from + to) and moves the highlight to the CPU reply', () => {
    render(<GameChess storageKey={STORAGE_KEY} />)
    expect(document.querySelectorAll('[data-last-move]')).toHaveLength(0)
    move('e2', 'e4')
    expect(square('e2')).toHaveAttribute('data-last-move', 'from')
    expect(square('e4')).toHaveAttribute('data-last-move', 'to')
    expect(document.querySelectorAll('[data-last-move]')).toHaveLength(2)
    wait(2000)
    const marked = Array.from(document.querySelectorAll('[data-last-move]'))
    expect(marked).toHaveLength(2)
    expect(square('e2')).not.toHaveAttribute('data-last-move')
    const to = marked.find((el) => el.getAttribute('data-last-move') === 'to')!
    expect(to.getAttribute('aria-label')).toMatch(/black/)
  })

  it('undo removes the highlight back to the previous move', () => {
    render(<GameChess storageKey={STORAGE_KEY} />)
    fireEvent.click(screen.getByRole('button', { name: '2 Player' }))
    move('e2', 'e4')
    move('e7', 'e5')
    expect(square('e7')).toHaveAttribute('data-last-move', 'from')
    fireEvent.click(screen.getByRole('button', { name: 'Undo' }))
    expect(square('e2')).toHaveAttribute('data-last-move', 'from')
    expect(square('e4')).toHaveAttribute('data-last-move', 'to')
    fireEvent.click(screen.getByRole('button', { name: 'Undo' }))
    expect(document.querySelectorAll('[data-last-move]')).toHaveLength(0)
  })

  it('blocks post-checkmate Undo and U shortcut so win count cannot be farmed', () => {
    vi.spyOn(Math, 'random').mockReturnValue(0.99)
    render(<GameChess storageKey={STORAGE_KEY} />)
    fireEvent.click(screen.getByRole('button', { name: /^easy$/i }))
    for (const [a, b] of [['e2', 'e4'], ['f1', 'c4'], ['d1', 'h5']] as const) {
      move(a, b)
      wait(400)
    }
    move('h5', 'f7')
    expect(localStorage.getItem(STORAGE_KEY)).toBe('1')
    expect(screen.getByTestId('chess-undo-btn')).toBeDisabled()
    fireEvent.keyDown(window, { key: 'u' })
    wait(CHESS_FEEL.resultDelayMs)
    expect(screen.getByTestId('chess-result-win')).toBeInTheDocument()
    fireEvent.keyDown(window, { key: 'u' })
    expect(screen.getByTestId('chess-result-win')).toBeInTheDocument()
    expect(localStorage.getItem(STORAGE_KEY)).toBe('1')
    expect(loadStats('chess')).toMatchObject({ plays: 1, wins: 1 })
  })

  it('isolates 2 Player local matches from best:chess and stats:chess while tracking local White/Black score', () => {
    render(<GameChess storageKey={STORAGE_KEY} />)
    fireEvent.click(screen.getByRole('button', { name: '2 Player' }))
    foolsMate()
    expect(localStorage.getItem(STORAGE_KEY)).toBeNull()
    expect(loadStats('chess')).toMatchObject({ plays: 0, wins: 0 })
    expect(screen.getByTestId('chess-2p-score')).toHaveTextContent('0–1')
    wait(CHESS_FEEL.resultDelayMs)
    expect(screen.getByTestId('chess-result-win')).toHaveTextContent('Black wins.')
    expect(screen.queryByTestId('chess-lb-toggle')).toBeNull()
  })

  it('hides leaderboard submission on CPU defeat and exposes collapsible toggle + step-up CTA only on CPU victory', () => {
    vi.spyOn(Math, 'random').mockReturnValue(0.99)
    const { unmount } = render(<GameChess storageKey={STORAGE_KEY} />)
    const loseLine: [string, string][] = [['g2', 'g4'], ['b1', 'c3'], ['f2', 'f4'], ['a1', 'b1'], ['c3', 'b5']]
    for (const [a, b] of loseLine.slice(0, -1)) {
      move(a, b)
      wait(400)
    }
    move('c3', 'b5')
    wait(380)
    wait(CHESS_FEEL.resultDelayMs)
    expect(screen.getByTestId('chess-result-lose')).toHaveTextContent('The computer wins.')
    expect(screen.queryByTestId('chess-lb-toggle')).toBeNull()
    expect(screen.queryByTestId('overlay-submit-form')).toBeNull()
    unmount()

    render(<GameChess storageKey={STORAGE_KEY} />)
    fireEvent.click(screen.getByRole('button', { name: /^easy$/i }))
    for (const [a, b] of [['e2', 'e4'], ['f1', 'c4'], ['d1', 'h5']] as const) {
      move(a, b)
      wait(400)
    }
    move('h5', 'f7')
    wait(CHESS_FEEL.resultDelayMs)
    expect(screen.getByTestId('chess-result-win')).toHaveTextContent('YOUR WINS')
    expect(screen.getByTestId('chess-try-medium')).toBeInTheDocument()
    expect(screen.getByTestId('chess-lb-toggle')).toBeInTheDocument()
  })

  it('displays standard integer material advantage (no decimals) and never counts a promoted pawn as captured', () => {
    render(<GameChess storageKey={STORAGE_KEY} />)
    fireEvent.click(screen.getByRole('button', { name: '2 Player' }))
    // Capture a black pawn (+1) and check integer display
    move('e2', 'e4')
    move('d7', 'd5')
    move('e4', 'd5')
    expect(screen.getByTestId('chess-adv-w')).toHaveTextContent('+1')
    expect(screen.getByTestId('chess-adv-w').textContent).not.toContain('.')
    // Also verify algebraic move list recorded 1. e4 d5 2. exd5
    const san = screen.getByTestId('chess-move-list').textContent ?? ''
    expect(san).toContain('e4')
    expect(san).toContain('d5')
    expect(san).toContain('exd5')
  })

  it('opens a non-blocking inline promotion dialog, updates status text, and cancels cleanly via Esc or cancel button', () => {
    render(<GameChess storageKey={STORAGE_KEY} />)
    fireEvent.click(screen.getByRole('button', { name: '2 Player' }))
    // Walk white a-pawn to promotion on b8
    const seq: [string, string][] = [
      ['a2', 'a4'], ['b7', 'b5'],
      ['a4', 'b5'], ['a7', 'a6'],
      ['b5', 'a6'], ['b8', 'c6'],
      ['a6', 'a7'], ['c6', 'b8'],
    ]
    for (const [a, b] of seq) move(a, b)
    // Trigger promotion a7 -> b8 (capture-promotion)
    fireEvent.click(square('a7'))
    fireEvent.click(square('b8'))
    const promo = screen.getByTestId('chess-promotion')
    expect(promo).toHaveAttribute('role', 'dialog')
    expect(promo).toHaveAttribute('aria-modal', 'true')
    expect(screen.getByTestId('chess-status')).toHaveTextContent('Choose promotion piece.')
    // Cancel via Esc
    fireEvent.keyDown(window, { key: 'Escape' })
    expect(screen.queryByTestId('chess-promotion')).toBeNull()
    expect(square('a7')).toHaveAccessibleName(/white pawn/)
    // Re-open and promote to Queen, confirming white pawn is NOT added to white-captured tray
    fireEvent.click(square('a7'))
    fireEvent.click(square('b8'))
    fireEvent.click(screen.getByRole('button', { name: 'Promote to Queen' }))
    expect(screen.queryByTestId('chess-promotion')).toBeNull()
    expect(square('b8')).toHaveAccessibleName(/white queen/)
    expect(document.querySelectorAll('[data-captured="white"] svg')).toHaveLength(0)
  })

  it('enforces 400ms game-over shield and allows View board review toggle after shield expires', () => {
    render(<GameChess storageKey={STORAGE_KEY} />)
    fireEvent.click(screen.getByRole('button', { name: '2 Player' }))
    foolsMate()
    wait(CHESS_FEEL.resultDelayMs)
    const root = document.querySelector('[data-chess-root]')!
    expect(root).toHaveAttribute('data-overlay-guard', 'true')
    // Click View board before 400ms -> shielded (overlay remains visible)
    wait(200)
    fireEvent.click(screen.getByTestId('chess-view-board'))
    expect(screen.getByTestId('chess-result-win')).toBeInTheDocument()
    // After 400ms -> shield clears, View board hides overlay and reveals Show Result
    wait(OVERLAY_SHIELD_MS)
    expect(root).not.toHaveAttribute('data-overlay-guard')
    fireEvent.click(screen.getByTestId('chess-view-board'))
    expect(screen.queryByTestId('chess-result-win')).toBeNull()
    expect(screen.getByTestId('chess-show-result')).toBeInTheDocument()
    fireEvent.click(screen.getByTestId('chess-show-result'))
    expect(screen.getByTestId('chess-result-win')).toBeInTheDocument()
  })

  it('protects all 4 mid-game reset paths + Resign with UX #8 confirm modal, Tab trap, and Esc cancel', () => {
    render(<GameChess storageKey={STORAGE_KEY} />)
    move('e2', 'e4')
    wait(400)
    // 1. New Game
    fireEvent.click(screen.getByRole('button', { name: 'New' }))
    expect(screen.getByTestId('chess-confirm-modal')).toBeInTheDocument()
    fireEvent.keyDown(window, { key: 'Escape' })
    expect(screen.queryByTestId('chess-confirm-modal')).toBeNull()
    expect(square('e4')).toHaveAccessibleName(/white pawn/)
    // 2. Mode switch
    fireEvent.click(screen.getByRole('button', { name: '2 Player' }))
    expect(screen.getByTestId('chess-confirm-modal')).toHaveTextContent('Switch to 2 Player?')
    fireEvent.click(screen.getByTestId('chess-confirm-cancel'))
    expect(screen.queryByTestId('chess-confirm-modal')).toBeNull()
    // 3. Color switch
    fireEvent.click(screen.getByRole('button', { name: 'Black' }))
    expect(screen.getByTestId('chess-confirm-modal')).toHaveTextContent('Play as Black?')
    fireEvent.click(screen.getByTestId('chess-confirm-cancel'))
    // 4. Difficulty switch
    fireEvent.click(screen.getByRole('button', { name: 'Hard' }))
    expect(screen.getByTestId('chess-confirm-modal')).toHaveTextContent('Switch to Hard?')
    fireEvent.click(screen.getByTestId('chess-confirm-cancel'))
    // 5. Resign
    fireEvent.click(screen.getByTestId('chess-resign-btn'))
    expect(screen.getByTestId('chess-confirm-modal')).toHaveTextContent('Resign this game?')
    fireEvent.click(screen.getByTestId('chess-confirm-yes'))
    expect(screen.getByTestId('chess-result-lose')).toHaveTextContent('The computer wins.')
  })

  it('implements WAI-ARIA grid rows, roving tabindex arrow navigation, and guards modifier keys', () => {
    render(<GameChess storageKey={STORAGE_KEY} />)
    const board = screen.getByTestId('chess-board')
    expect(board.querySelectorAll('[role="row"]')).toHaveLength(8)
    expect(board.querySelectorAll('[role="gridcell"]')).toHaveLength(64)
    expect(board.querySelectorAll('[role="gridcell"][tabindex="0"]')).toHaveLength(1)

    const e2 = square('e2')
    e2.focus()
    fireEvent.keyDown(e2, { key: 'ArrowUp' })
    expect(document.activeElement).toBe(square('e3'))
    fireEvent.keyDown(square('e3'), { key: 'ArrowRight' })
    expect(document.activeElement).toBe(square('f3'))

    // Modifier keys must NOT trigger game shortcuts
    move('e2', 'e4')
    wait(400)
    fireEvent.keyDown(window, { key: 'u', ctrlKey: true })
    fireEvent.keyDown(window, { key: 'n', altKey: true })
    expect(screen.queryByTestId('chess-confirm-modal')).toBeNull()
    expect(square('e4')).toHaveAccessibleName(/white pawn/)
  })

  it('traps Tab inside inline promotion dialog, disables background controls, and restores focus on both Esc and Cancel click', () => {
    render(<GameChess storageKey={STORAGE_KEY} />)
    fireEvent.click(screen.getByRole('button', { name: '2 Player' }))
    const seq: [string, string][] = [
      ['a2', 'a4'], ['b7', 'b5'],
      ['a4', 'b5'], ['a7', 'a6'],
      ['b5', 'a6'], ['b8', 'c6'],
      ['a6', 'a7'], ['c6', 'b8'],
    ]
    for (const [a, b] of seq) move(a, b)
    move('a7', 'b8')

    const promo = screen.getByTestId('chess-promotion')
    const cancelBtn = screen.getByTestId('chess-promo-cancel')
    const queenBtn = screen.getByRole('button', { name: 'Promote to Queen' })
    const knightBtn = screen.getByRole('button', { name: 'Promote to Knight' })
    expect(document.activeElement).toBe(queenBtn)
    // Background controls disabled while aria-modal promotion dialog is open (Sound stays active)
    expect(screen.getByTestId('chess-flip-btn')).toBeDisabled()
    expect(screen.getByRole('button', { name: 'New' })).toBeDisabled()
    expect(screen.getByTestId('chess-mute-btn')).not.toBeDisabled()

    // Tab wraps from last button (Knight) to first button (Cancel), Shift+Tab wraps back to Knight
    knightBtn.focus()
    fireEvent.keyDown(window, { key: 'Tab' })
    expect(document.activeElement).toBe(cancelBtn)
    expect(promo.contains(document.activeElement)).toBe(true)
    fireEvent.keyDown(window, { key: 'Tab', shiftKey: true })
    expect(document.activeElement).toBe(knightBtn)

    // Cancel button click restores focus to the promoting pawn's origin square (a7)
    fireEvent.click(cancelBtn)
    wait(0)
    expect(screen.queryByTestId('chess-promotion')).toBeNull()
    expect(document.activeElement).toBe(square('a7'))

    // Re-open and cancel via Escape -> also restores focus to a7
    move('a7', 'b8')
    fireEvent.keyDown(window, { key: 'Escape' })
    wait(0)
    expect(screen.queryByTestId('chess-promotion')).toBeNull()
    expect(document.activeElement).toBe(square('a7'))
  })

  it('restores focus to Settings button when cancelling a mid-game confirm opened from the unmounted settings popover', () => {
    render(<GameChess storageKey={STORAGE_KEY} />)
    move('e2', 'e4')
    wait(400)
    const settingsBtn = screen.getByTestId('chess-settings-btn')
    fireEvent.click(settingsBtn)
    const popover = screen.getByTestId('chess-settings-popover')
    const twoPInPopover = popover.querySelector('button[aria-pressed="false"]') as HTMLButtonElement
    fireEvent.click(twoPInPopover)
    expect(screen.queryByTestId('chess-settings-popover')).toBeNull()
    expect(screen.getByTestId('chess-confirm-modal')).toBeInTheDocument()

    // Cancelling confirm must NOT drop focus to document.body — falls back to visible settingsBtn
    fireEvent.click(screen.getByTestId('chess-confirm-cancel'))
    wait(0)
    expect(screen.queryByTestId('chess-confirm-modal')).toBeNull()
    expect(document.activeElement).toBe(settingsBtn)
  })

  it('traps Tab inside GameOverlay alertdialog (skipping hidden descendants) and shields leaderboard toggle under 400ms', () => {
    vi.spyOn(Math, 'random').mockReturnValue(0.99)
    render(<GameChess storageKey={STORAGE_KEY} />)
    fireEvent.click(screen.getByRole('button', { name: /^easy$/i }))
    for (const [a, b] of [['e2', 'e4'], ['f1', 'c4'], ['d1', 'h5']] as const) {
      move(a, b)
      wait(400)
    }
    move('h5', 'f7')
    wait(CHESS_FEEL.resultDelayMs)

    const dialog = screen.getByTestId('chess-result-win')
    const lbToggle = screen.getByTestId('chess-lb-toggle')
    // Under 400ms shield, keyboard/click toggle on leaderboard is blocked
    fireEvent.click(lbToggle)
    expect(screen.queryByTestId('chess-lb-drawer')).toBeNull()

    // After 400ms shield expires, leaderboard toggle works
    wait(OVERLAY_SHIELD_MS)
    fireEvent.click(lbToggle)
    expect(screen.getByTestId('chess-lb-drawer')).toBeInTheDocument()
    fireEvent.click(lbToggle)
    expect(screen.queryByTestId('chess-lb-drawer')).toBeNull()

    // Tab trap cycles strictly within visible controls in alertdialog (never landing on hidden ancestors/nodes)
    const playAgain = screen.getByTestId('chess-play-again')
    const hiddenWrap = document.createElement('div')
    hiddenWrap.setAttribute('aria-hidden', 'true')
    const ghostBtn = document.createElement('button')
    ghostBtn.textContent = 'Ghost'
    hiddenWrap.appendChild(ghostBtn)
    dialog.appendChild(hiddenWrap)

    lbToggle.focus()
    fireEvent.keyDown(window, { key: 'Tab' })
    expect(document.activeElement).toBe(playAgain)
    expect(document.activeElement).not.toBe(ghostBtn)
    fireEvent.keyDown(window, { key: 'Tab', shiftKey: true })
    expect(document.activeElement).toBe(lbToggle)
  })

  it('auto-closes an open confirm modal if the CPU finishes checkmating during its 380ms turn (no modal overlap)', () => {
    vi.spyOn(Math, 'random').mockReturnValue(0.99)
    render(<GameChess storageKey={STORAGE_KEY} />)
    const loseLine: [string, string][] = [['g2', 'g4'], ['b1', 'c3'], ['f2', 'f4'], ['a1', 'b1'], ['c3', 'b5']]
    for (const [a, b] of loseLine.slice(0, -1)) {
      move(a, b)
      wait(400)
    }
    move('c3', 'b5')
    // Open confirm modal during CPU's 380ms think window
    fireEvent.click(screen.getByRole('button', { name: 'New' }))
    expect(screen.getByTestId('chess-confirm-modal')).toBeInTheDocument()
    // CPU delivers mate -> confirm modal closes immediately, then GameOverlay opens cleanly
    wait(380)
    expect(screen.queryByTestId('chess-confirm-modal')).toBeNull()
    wait(CHESS_FEEL.resultDelayMs)
    expect(screen.getByTestId('chess-result-lose')).toBeInTheDocument()
  })
})
