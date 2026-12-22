import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { act, fireEvent, render, screen, within } from '@testing-library/react'
import { GameDotsAndBoxes } from './GameDotsAndBoxes'
import { CAPTURE_POP_MS, CORE_RULE_HINT, CPU_FIRST_DELAY_MS, OVERLAY_SHIELD_MS } from '@/lib/games/dotsandboxes/garden'

vi.mock('next/link', () => ({
  default: ({ children, href, ...props }: { children: React.ReactNode; href: string }) => (
    <a href={href} {...props}>
      {children}
    </a>
  ),
}))

describe('GameDotsAndBoxes — Garden Notebook Paper Board remaster', () => {
  beforeEach(() => {
    vi.useFakeTimers()
    localStorage.clear()
  })

  afterEach(() => {
    vi.useRealTimers()
  })

  it('renders 4×4 default board with 40 edges, 44px hit slabs, 1-row HUD, and zero OS emojis', () => {
    render(<GameDotsAndBoxes storageKey="best:dots-and-boxes" />)

    const board = screen.getByTestId('dab-board')
    expect(board).toBeInTheDocument()
    expect(screen.getByTestId('dab-you-score')).toHaveTextContent('0')
    expect(screen.getByTestId('dab-cpu-score')).toHaveTextContent('0')
    expect(screen.getByTestId('dab-wld')).toHaveTextContent('0-0-0')

    const edgeButtons = within(board).getAllByRole('button')
    expect(edgeButtons).toHaveLength(40)

    const hEdge = board.querySelector<HTMLButtonElement>('button[data-edge="h0-0"]')!
    const vEdge = board.querySelector<HTMLButtonElement>('button[data-edge="v0-0"]')!
    expect(hEdge.style.height).toBe('44px')
    expect(vEdge.style.width).toBe('44px')
    expect(hEdge).toHaveAttribute('aria-label', 'Horizontal edge row 1 col 1, available')
    expect(vEdge).toHaveAttribute('aria-label', 'Vertical edge row 1 col 1, available')

    // Zero OS emojis rendered in board, status bar, mute button, or strategy panel
    const visibleText = [
      board.textContent ?? '',
      screen.getByTestId('dab-status-bar').textContent ?? '',
      screen.getByTestId('dab-strategy-panel').textContent ?? '',
      screen.getByTestId('dab-mute-btn').textContent ?? '',
    ].join(' ')
    expect(visibleText).not.toMatch(/[🔊🔇👆🎉]/u)
    expect(screen.getByTestId('dab-mute-btn').textContent?.trim()).toBe('')
  })

  it('tracks per-edge ownership, last-move highlight, box emblems, and Undo (U/Z) in CPU & 2P modes', () => {
    render(<GameDotsAndBoxes storageKey="best:dots-and-boxes" />)

    const board = screen.getByTestId('dab-board')
    const h00 = board.querySelector<HTMLButtonElement>('button[data-edge="h0-0"]')!

    // Player draws h0-0 -> marked owned by 0 and last-edge; turn passes to CPU
    fireEvent.click(h00)
    expect(h00).toHaveAttribute('data-drawn', 'true')
    expect(h00).toHaveAttribute('data-owner', '0')
    expect(h00).toHaveAttribute('data-last-edge', 'true')
    expect(h00).toHaveAttribute('aria-label', 'Horizontal edge row 1 col 1, drawn by you')

    // Advance CPU turn -> CPU draws an edge owned by 1 and moves last-edge marker
    act(() => {
      vi.advanceTimersByTime(CPU_FIRST_DELAY_MS + 50)
    })
    const cpuEdge = board.querySelector<HTMLButtonElement>('button[data-owner="1"]')
    expect(cpuEdge).not.toBeNull()
    expect(cpuEdge).toHaveAttribute('data-last-edge', 'true')
    expect(h00).not.toHaveAttribute('data-last-edge')

    // Modifier-keyed U is ignored
    fireEvent.keyDown(window, { key: 'u', ctrlKey: true })
    expect(h00).toHaveAttribute('data-drawn', 'true')

    // Plain U rewinds back before the human's last move (both CPU edge and human edge undone)
    fireEvent.keyDown(window, { key: 'u' })
    expect(h00).toHaveAttribute('data-drawn', 'false')
    expect(board.querySelector('button[data-owner="1"]')).toBeNull()
  })

  it('supports 3×3 / 4×4 / 5×5 sizes and 2P Pass & Play with dual-encoded boxes and single-step Undo', () => {
    render(<GameDotsAndBoxes storageKey="best:dots-and-boxes" />)

    // Switch immediately when no moves made (no confirm modal needed)
    fireEvent.click(screen.getByTestId('dab-mode-2p'))
    fireEvent.click(screen.getByTestId('dab-size-3x3'))

    const board = screen.getByTestId('dab-board')
    expect(within(board).getAllByRole('button')).toHaveLength(24)

    // Complete box (0,0) in 2P: P1(h0-0), P2(v0-0), P1(v0-1), P2(h1-0 -> claims box 0,0!)
    const draw = (k: string) => fireEvent.click(board.querySelector<HTMLButtonElement>(`button[data-edge="${k}"]`)!)
    draw('h0-0') // P1
    draw('v0-0') // P2
    draw('v0-1') // P1
    draw('h1-0') // P2 claims box (0,0)!

    const claimedBox = screen.getByTestId('dab-box-0-0')
    expect(claimedBox).toHaveAttribute('data-owner', '1')
    expect(claimedBox).toHaveTextContent('P2')
    expect(screen.getByTestId('dab-cpu-score')).toHaveTextContent('1')
    expect(screen.getByTestId('dab-status-bar')).toHaveTextContent(/\+1|Player 2 goes again/)

    // Single-step Undo via Z undoes only P2's box capture
    fireEvent.keyDown(window, { key: 'z' })
    expect(screen.queryByTestId('dab-box-0-0')).not.toBeInTheDocument()
    expect(screen.getByTestId('dab-cpu-score')).toHaveTextContent('0')

    // Confirm 5×5 has 60 edges (mid-game triggers UX #8 confirm modal)
    fireEvent.click(screen.getByTestId('dab-size-5x5'))
    expect(screen.getByTestId('dab-confirm-dialog')).toBeInTheDocument()
    fireEvent.click(screen.getByTestId('dab-confirm-yes'))
    expect(within(screen.getByTestId('dab-board')).getAllByRole('button')).toHaveLength(60)
  })

  it('retains keyboard focus on the drawn edge during CPU turn (no body focus drop) and navigates with Arrows', () => {
    render(<GameDotsAndBoxes storageKey="best:dots-and-boxes" />)

    const board = screen.getByTestId('dab-board')
    const h00 = board.querySelector<HTMLButtonElement>('button[data-edge="h0-0"]')!
    h00.focus()
    expect(document.activeElement).toBe(h00)

    // ArrowRight -> h0-1, ArrowDown -> v0-1
    fireEvent.keyDown(h00, { key: 'ArrowRight' })
    const h01 = board.querySelector<HTMLButtonElement>('button[data-edge="h0-1"]')!
    expect(document.activeElement).toBe(h01)

    fireEvent.keyDown(h01, { key: 'ArrowDown' })
    const v01 = board.querySelector<HTMLButtonElement>('button[data-edge="v0-1"]')!
    expect(document.activeElement).toBe(v01)

    // Press Enter -> draws v0-1 and starts CPU turn; focus MUST stay on v0-1 (aria-disabled, NOT disabled!)
    fireEvent.keyDown(v01, { key: 'Enter' })
    expect(v01).toHaveAttribute('data-drawn', 'true')
    expect(v01).not.toBeDisabled()
    expect(v01).toHaveAttribute('aria-disabled', 'true')
    expect(document.activeElement).toBe(v01)
    expect(document.activeElement?.tagName).not.toBe('BODY')
  })

  it('guards mid-game switches with UX #8 modal, traps Tab, pauses CPU timer, and resumes cleanly on Cancel', () => {
    render(<GameDotsAndBoxes storageKey="best:dots-and-boxes" />)

    const board = screen.getByTestId('dab-board')
    fireEvent.click(board.querySelector<HTMLButtonElement>('button[data-edge="h0-0"]')!)
    expect(board.querySelector('button[data-owner="1"]')).toBeNull()

    // Open confirm modal via Difficulty Hard before CPU moves
    const hardBtn = screen.getByTestId('dab-diff-hard')
    hardBtn.focus()
    fireEvent.click(hardBtn)

    const dialog = screen.getByTestId('dab-confirm-dialog')
    const cancelBtn = screen.getByTestId('dab-confirm-cancel')
    const yesBtn = screen.getByTestId('dab-confirm-yes')
    expect(dialog).toBeInTheDocument()
    expect(document.activeElement).toBe(cancelBtn)

    // Tab trap cycles cleanly between Cancel and Confirm
    fireEvent.keyDown(dialog, { key: 'Tab', shiftKey: true })
    expect(document.activeElement).toBe(yesBtn)
    fireEvent.keyDown(dialog, { key: 'Tab' })
    expect(document.activeElement).toBe(cancelBtn)

    // Advance well past CPU delay while modal is open -> CPU MUST NOT move behind modal
    act(() => {
      vi.advanceTimersByTime(2500)
    })
    expect(board.querySelector('button[data-owner="1"]')).toBeNull()

    // Escape closes modal, restores trigger focus, and resumes CPU turn
    fireEvent.keyDown(window, { key: 'Escape' })
    expect(screen.queryByTestId('dab-confirm-dialog')).not.toBeInTheDocument()
    act(() => {
      vi.advanceTimersByTime(10)
    })
    expect(document.activeElement).toBe(hardBtn)

    act(() => {
      vi.advanceTimersByTime(CPU_FIRST_DELAY_MS + 60)
    })
    expect(board.querySelector('button[data-owner="1"]')).not.toBeNull()
  })

  it('blocks compat-click within 500ms after pointerUp while permitting AT detail===0 clicks', () => {
    render(<GameDotsAndBoxes storageKey="best:dots-and-boxes" />)
    fireEvent.click(screen.getByTestId('dab-mode-2p'))

    const board = screen.getByTestId('dab-board')
    const h00 = board.querySelector<HTMLButtonElement>('button[data-edge="h0-0"]')!
    const h01 = board.querySelector<HTMLButtonElement>('button[data-edge="h0-1"]')!

    fireEvent.pointerDown(h00, { pointerId: 1, button: 0 })
    fireEvent.pointerUp(h00, { pointerId: 1, button: 0 })
    expect(h00).toHaveAttribute('data-drawn', 'true')

    // Synthetic mouse compat-click (detail: 1) inside 500ms on another edge is suppressed
    fireEvent.click(h01, { detail: 1 })
    expect(h01).toHaveAttribute('data-drawn', 'false')

    // Assistive technology click (detail: 0) passes through immediately
    fireEvent.click(h01, { detail: 0 })
    expect(h01).toHaveAttribute('data-drawn', 'true')
  })

  it('shows neutral Tie game! modal (not lose) on 8-8 draw, enforces 400ms overlay shield, and toggles View board', () => {
    render(<GameDotsAndBoxes storageKey="best:dots-and-boxes" />)
    fireEvent.click(screen.getByTestId('dab-mode-2p'))

    // Play a deterministic 4×4 (16-box) tie game (8–8):
    // First draw all horizontal edges (20) and vertical edges (20) in controlled order:
    // Actually: draw all 20 horizontal edges first (0 boxes completed, alternating P1/P2 -> P1's turn),
    // then draw outer verticals v(r,0) and v(r,4) (8 edges -> 0 boxes completed, still P1's turn!).
    // Now each row r=0..3 has 4 boxes connected in a 4-box horizontal chain!
    // Leftover edges: v(r,1), v(r,2), v(r,3) for r=0..3 (12 edges).
    // If P1 draws v(0,1) -> closes box(0,0) (1 box -> P1 stays!) -> wait: v(0,0) + h(0,0) + h(1,0) = 3 sides!
    // So drawing v(0,1) closes box(0,0), then v(0,2) closes (0,1), then v(0,3) closes (0,2)&(0,3) = 4 boxes for P1!
    // Let's keep P1=8, P2=8:
    // - Draw all 20 horizontal edges (20 moves -> even, P1's turn).
    // - Draw v(0,0), v(0,4), v(1,0), v(1,4) -> 4 moves (still P1's turn).
    //   Now Row 0 & Row 1 have 3-sided end boxes!
    //   Wait: give Row 0 (4 boxes) and Row 2 (4 boxes) to P1, and Row 1 (4 boxes) and Row 3 (4 boxes) to P2!
    //   After all 20 horizontals + v(0,0), v(1,0), v(2,0), v(3,0), v(0,4), v(1,4), v(2,4), v(3,4):
    //   Wait: v(0,0) has 3 sides immediately? No, top h(0,0) + bottom h(1,0) + v(0,0) = 3 sides!
    //   So the moment we draw v(0,0) (P1), box(0,0) has 3 sides and turn passes to P2!
    //   Let's use that cleanly!
    const board = screen.getByTestId('dab-board')
    const draw = (k: string) => {
      const btn = board.querySelector<HTMLButtonElement>(`button[data-edge="${k}"]`)!
      fireEvent.click(btn, { detail: 0 })
    }

    // 1. All 20 horizontal edges (even count -> P1's turn next, 0 boxes)
    for (let r = 0; r < 5; r++) {
      for (let c = 0; c < 4; c++) {
        draw(`h${r}-${c}`)
      }
    }
    // 2. For rows 0..3: draw left border v(r,0) -> makes box(r,0) 3-sided -> turn passes to OTHER player!
    //    That player sweeps all 4 boxes of row r (v(r,1), v(r,2), v(r,3), v(r,4)) and KEEPS the turn!
    //    Then that SAME player draws the left border of row r+1 -> passes to the OTHER player!
    //    Row 0: P1 opens v(0,0) -> P2 sweeps 4 boxes (P2=4, P2's turn)
    //    Row 1: P2 opens v(1,0) -> P1 sweeps 4 boxes (P1=4, P1's turn)
    //    Row 2: P1 opens v(2,0) -> P2 sweeps 4 boxes (P2=8, P2's turn)
    //    Row 3: P2 opens v(3,0) -> P1 sweeps 4 boxes (P1=8, GAME OVER 8–8 TIE!!)
    for (let r = 0; r < 4; r++) {
      draw(`v${r}-0`) // opens row r -> passes turn
      draw(`v${r}-1`) // claims (r,0) -> extra turn
      draw(`v${r}-2`) // claims (r,1) -> extra turn
      draw(`v${r}-3`) // claims (r,2) -> extra turn
      draw(`v${r}-4`) // claims (r,3) -> extra turn (or ends game on r=3)
    }

    const tieOverlay = screen.getByTestId('dab-result-tie')
    expect(tieOverlay).toBeInTheDocument()
    expect(tieOverlay).toHaveAttribute('aria-label', 'Tie game!')
    expect(screen.getByTestId('dab-end-score')).toHaveTextContent('8–8')
    expect(screen.getByTestId('dab-end-chain')).toHaveTextContent('P1 ×4')
    expect(screen.getByTestId('dab-end-opp-chain')).toHaveTextContent('P2 ×4')
    // Top status banner immediately switches to final Draw summary and never retains Extra turn! / CHAIN!
    const statusBar = screen.getByTestId('dab-status-bar')
    expect(statusBar).toHaveTextContent('Draw · 8–8')
    expect(statusBar.textContent).not.toMatch(/Extra turn|CHAIN/i)

    // 400ms pointer shield is active immediately
    const shieldWrapper = tieOverlay.parentElement!
    expect(shieldWrapper).toHaveAttribute('data-overlay-shield', 'true')
    fireEvent.click(screen.getByTestId('dab-view-board-btn'), { detail: 1 })
    expect(screen.queryByTestId('dab-review-bar')).not.toBeInTheDocument()

    // After 400ms shield clears -> View board and Show result toggle cleanly
    act(() => {
      vi.advanceTimersByTime(OVERLAY_SHIELD_MS + 20)
    })
    expect(shieldWrapper).not.toHaveAttribute('data-overlay-shield', 'true')

    fireEvent.click(screen.getByTestId('dab-view-board-btn'), { detail: 1 })
    expect(screen.getByTestId('dab-review-bar')).toBeInTheDocument()
    expect(screen.queryByTestId('dab-result-tie')).not.toBeInTheDocument()

    fireEvent.click(screen.getByTestId('dab-show-result-btn'))
    expect(screen.getByTestId('dab-result-tie')).toBeInTheDocument()
  })

  it('paints .dab-edge-focus above the drawn stroke and isLast outline with non-overlapping bounds', () => {
    render(<GameDotsAndBoxes storageKey="best:dots-and-boxes" />)
    fireEvent.click(screen.getByTestId('dab-mode-2p'))

    const board = screen.getByTestId('dab-board')
    const assertFocusOnTop = (edgeKey: string, expectedClasses: readonly string[]) => {
      const btn = board.querySelector<HTMLButtonElement>(`button[data-edge="${edgeKey}"]`)!
      btn.focus()
      fireEvent.keyDown(btn, { key: 'Enter' })
      expect(btn).toHaveAttribute('data-drawn', 'true')
      expect(btn).toHaveAttribute('data-last-edge', 'true')

      const stroke = btn.querySelector<HTMLElement>('[data-edge-stroke="true"]')!
      const focusRing = btn.querySelector<HTMLElement>('[data-edge-focus="true"]')!
      expect(stroke).toBeInTheDocument()
      expect(focusRing).toBeInTheDocument()

      // Focus ring MUST follow the drawn stroke in DOM paint order AND sit on a higher z-index layer
      expect(stroke.compareDocumentPosition(focusRing) & Node.DOCUMENT_POSITION_FOLLOWING).toBeTruthy()
      expect(stroke.className).toContain('z-[1]')
      expect(focusRing.className).toContain('z-[5]')
      for (const cls of expectedClasses) {
        expect(focusRing.className).toContain(cls)
      }
    }

    assertFocusOnTop('h0-0', ['top-[9px]', 'bottom-[9px]', 'inset-x-[12px]'])
    assertFocusOnTop('v0-0', ['left-[9px]', 'right-[9px]', 'inset-y-[12px]'])
  })

  it('clears Extra turn! banner on game over and attributes YOUR BEST CHAIN vs CPU chain unambiguously on a 0–9 loss', () => {
    render(<GameDotsAndBoxes storageKey="best:dots-and-boxes" />)
    // Switch to 3×3 (9 boxes) on Hard CPU
    fireEvent.click(screen.getByTestId('dab-size-3x3'))
    fireEvent.click(screen.getByTestId('dab-diff-hard'))

    const board = screen.getByTestId('dab-board')
    // Play until game over by always picking the first undrawn edge when it's player's turn
    let guard = 40
    while (!screen.queryByTestId('dab-result-win') && !screen.queryByTestId('dab-result-lose') && !screen.queryByTestId('dab-result-tie') && guard-- > 0) {
      const openEdge = board.querySelector<HTMLButtonElement>('button[data-drawn="false"]')
      if (!openEdge) break
      fireEvent.click(openEdge, { detail: 0 })
      act(() => {
        vi.advanceTimersByTime(4000)
      })
    }

    const statusBar = screen.getByTestId('dab-status-bar')
    expect(statusBar.textContent).not.toMatch(/Extra turn|CHAIN/i)
    expect(statusBar.textContent).toMatch(/^(You win!|CPU wins ·|Draw ·) \d+–\d+$/)

    // Result modal explicitly labels "Your best chain" separately from "CPU ×N"
    expect(screen.getByTestId('dab-end-chain-label')).toHaveTextContent(/Your best chain/i)
    expect(screen.getByTestId('dab-end-chain')).toHaveTextContent(/^×\d+$/)
    expect(screen.getByTestId('dab-end-opp-chain')).toHaveTextContent(/^CPU ×\d+$/)
  })

  it('separates mobile [CPU][2P] mode group from [3×3][4×4][5×5] size group and isolates Undo from difficulty buttons', () => {
    render(<GameDotsAndBoxes storageKey="best:dots-and-boxes" />)

    const modeGroup = screen.getByTestId('dab-mobile-mode-group')
    const sizeGroup = screen.getByTestId('dab-mobile-size-group')
    const diffGroup = screen.getByTestId('dab-mobile-diff-group')
    const undoBtn = screen.getByTestId('dab-mobile-undo-btn')

    expect(modeGroup).toHaveAttribute('role', 'group')
    expect(sizeGroup).toHaveAttribute('role', 'group')
    expect(diffGroup).toHaveAttribute('role', 'group')

    // Mode group has ONLY CPU & 2P; Size group has ONLY 3×3, 4×4, 5×5
    expect(within(modeGroup).getAllByRole('button')).toHaveLength(2)
    expect(within(sizeGroup).getAllByRole('button')).toHaveLength(3)
    expect(modeGroup.contains(sizeGroup)).toBe(false)
    expect(sizeGroup.contains(modeGroup)).toBe(false)

    // Difficulty group has ONLY Easy/Normal/Hard; Undo sits outside it and starts disabled
    expect(within(diffGroup).getAllByRole('button')).toHaveLength(3)
    expect(diffGroup.contains(undoBtn)).toBe(false)
    expect(undoBtn).toBeDisabled()
  })

  it('enforces 1:1 square board & cell geometry, shows mobile 1-line rule + Y/C legend, and renders on-board +N capture pop', () => {
    render(<GameDotsAndBoxes storageKey="best:dots-and-boxes" />)

    // 1:1 square board & playfield + equal width/height cell boxes
    const board = screen.getByTestId('dab-board')
    const playfield = screen.getByTestId('dab-playfield')
    expect(board.style.aspectRatio).toBe('1 / 1')
    expect(playfield.style.aspectRatio).toBe('1 / 1')
    const cell00 = screen.getByTestId('dab-cell-0-0')
    expect(cell00.style.width).toBe('25%')
    expect(cell00.style.height).toBe('25%')
    expect(board.querySelectorAll('[data-edge-guide="true"]')).toHaveLength(40)

    // Mobile 1-line rule + Y/C mini legend visible initially
    const legend = screen.getByTestId('dab-mobile-legend')
    expect(legend).toHaveTextContent(CORE_RULE_HINT)
    expect(legend).toHaveTextContent('Y')
    expect(legend).toHaveTextContent('C')

    // Switch to 2P 3×3 and complete 1 box -> on-board "+1" capture pop renders inside playfield then clears
    fireEvent.click(screen.getByTestId('dab-mode-2p'))
    fireEvent.click(screen.getByTestId('dab-size-3x3'))
    expect(screen.getByTestId('dab-mobile-legend')).toHaveTextContent('P1')
    expect(screen.getByTestId('dab-mobile-legend')).toHaveTextContent('P2')

    const draw = (k: string) =>
      fireEvent.click(screen.getByTestId('dab-board').querySelector<HTMLButtonElement>(`button[data-edge="${k}"]`)!)
    draw('h0-0')
    draw('v0-0')
    draw('v0-1')
    draw('h1-0')

    const pop = screen.getByTestId('dab-capture-pop')
    expect(pop).toBeInTheDocument()
    expect(pop).toHaveTextContent('+1')
    expect(screen.getByTestId('dab-playfield').contains(pop)).toBe(true)

    act(() => {
      vi.advanceTimersByTime(CAPTURE_POP_MS + 50)
    })
    expect(screen.queryByTestId('dab-capture-pop')).not.toBeInTheDocument()
  })
})
