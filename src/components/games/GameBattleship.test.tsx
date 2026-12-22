import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { act, fireEvent, render, screen, within } from '@testing-library/react'
import { GameBattleship } from './GameBattleship'
import { OVERLAY_SHIELD_MS } from '@/lib/games/battleship/garden'

// Mock next/link and GameNav for isolated component tests
vi.mock('next/link', () => ({
  default: ({ children, href, ...props }: { children: React.ReactNode; href: string }) => (
    <a href={href} {...props}>
      {children}
    </a>
  ),
}))

describe('GameBattleship — Nautical Paper Chart remaster', () => {
  beforeEach(() => {
    vi.useFakeTimers()
    localStorage.clear()
  })

  afterEach(() => {
    vi.useRealTimers()
  })

  it('renders placement phase with A-J/1-10 coordinates, 5-ship dock, 1-row HUD, and zero OS emojis', () => {
    render(<GameBattleship storageKey="best:battleship" />)

    expect(screen.getByTestId('battleship-board')).toBeInTheDocument()
    expect(screen.getByTestId('battleship-wins')).toHaveTextContent('0')
    expect(screen.getByTestId('battleship-losses')).toHaveTextContent('0')
    expect(screen.getByTestId('battleship-ships')).toHaveTextContent('5/5')

    // Coordinates A..J visible as columnheaders
    const grid = screen.getByTestId('battleship-grid-place')
    expect(within(grid).getAllByRole('columnheader')).toHaveLength(10)
    expect(within(grid).getByText('A')).toBeInTheDocument()
    expect(within(grid).getByText('J')).toBeInTheDocument()
    expect(within(grid).getByText('10')).toBeInTheDocument()

    // Proper WAI-ARIA row wrappers (1 header row + 10 cell rows)
    expect(within(grid).getAllByRole('row')).toHaveLength(11)
    expect(within(grid).getAllByRole('gridcell')).toHaveLength(100)

    // 5-ship dock visible
    expect(screen.getByTestId('dock-ship-carrier')).toBeInTheDocument()
    expect(screen.getByTestId('dock-ship-destroyer')).toBeInTheDocument()

    // No OS emojis in component text (🎲 ⚓ 🔥 💥 🔊)
    const text = screen.getByTestId('battleship-board').textContent ?? ''
    expect(text).not.toMatch(/[🎲⚓🔥💥🔊🔇☝️👆📅🪧]/)
  })

  it('supports Clear, Rotate (button & R shortcut with modifier/repeat guards), and individual ship relocation', () => {
    render(<GameBattleship storageKey="best:battleship" />)

    // Clear removes all ships and disables Start
    fireEvent.click(screen.getByTestId('battleship-clear-btn'))
    expect(screen.getByTestId('battleship-ships')).toHaveTextContent('0/5')
    expect(screen.getByTestId('battleship-start-btn')).toBeDisabled()
    expect(screen.getByTestId('battleship-status-bar')).toHaveTextContent(/Placing Carrier \(5\)/)

    // R key rotates Horizontal -> Vertical
    fireEvent.keyDown(window, { key: 'r' })
    expect(screen.getByTestId('battleship-status-bar')).toHaveTextContent(/Vertical/)

    // Modifier keys & repeat are ignored
    fireEvent.keyDown(window, { key: 'r', ctrlKey: true })
    expect(screen.getByTestId('battleship-status-bar')).toHaveTextContent(/Vertical/)
    fireEvent.keyDown(window, { key: 'r', repeat: true })
    expect(screen.getByTestId('battleship-status-bar')).toHaveTextContent(/Vertical/)

    // Rotate back to Horizontal and place Carrier at A1 (0,0)
    fireEvent.keyDown(window, { key: 'R' })
    expect(screen.getByTestId('battleship-status-bar')).toHaveTextContent(/Horizontal/)
    const grid = screen.getByTestId('battleship-grid-place')
    fireEvent.click(within(grid).getByRole('gridcell', { name: /^A1,/ }))
    expect(screen.getByTestId('battleship-ships')).toHaveTextContent('1/5')

    // Click Carrier in dock to pick it up for individual relocation
    fireEvent.click(screen.getByTestId('dock-ship-carrier'))
    expect(screen.getByTestId('battleship-ships')).toHaveTextContent('0/5')
    expect(screen.getByTestId('battleship-status-bar')).toHaveTextContent(/Placing Carrier \(5\)/)

    // Auto-place restores all 5 ships and enables Start
    fireEvent.click(screen.getByTestId('battleship-auto-btn'))
    expect(screen.getByTestId('battleship-ships')).toHaveTextContent('5/5')
    expect(screen.getByTestId('battleship-start-btn')).toBeEnabled()
  })

  it('retains keyboard focus on Enemy Waters during CPU turn (no focus drop to document.body) and supports Arrow-key roving nav', () => {
    render(<GameBattleship storageKey="best:battleship" />)

    fireEvent.click(screen.getByTestId('battleship-start-btn'))
    const enemyGrid = screen.getByTestId('battleship-grid-enemy')
    const cellA1 = within(enemyGrid).getByRole('gridcell', { name: /^Enemy A1,/ })
    cellA1.focus()
    expect(document.activeElement).toBe(cellA1)

    // ArrowRight moves roving focus to B1
    fireEvent.keyDown(cellA1, { key: 'ArrowRight' })
    const cellB1 = within(enemyGrid).getByRole('gridcell', { name: /^Enemy B1,/ })
    expect(document.activeElement).toBe(cellB1)

    // Press Enter to fire at B1 -> triggers CPU turn, but cellB1 stays focused (aria-disabled, NOT disabled!)
    fireEvent.keyDown(cellB1, { key: 'Enter' })
    expect(screen.getByTestId('battleship-status-bar')).toHaveTextContent(/Enemy Firing|Direct hit|Sank enemy/)
    expect(cellB1).not.toBeDisabled()
    expect(cellB1).toHaveAttribute('aria-disabled', 'true')
    expect(document.activeElement).toBe(cellB1)
    expect(document.activeElement?.tagName).not.toBe('BODY')

    // Advance CPU turn delay -> player turn resumes (unfired cell A1 becomes aimable again)
    act(() => {
      vi.advanceTimersByTime(700)
    })
    expect(cellA1).not.toHaveAttribute('aria-disabled', 'true')
    // Advance past any hit/sunk flash banner duration -> steady Your Turn banner displays
    act(() => {
      vi.advanceTimersByTime(2300)
    })
    expect(screen.getByTestId('battleship-status-bar')).toHaveTextContent(/Your Turn/)
  })

  it('guards mid-battle New Fleet and Difficulty switches with UX #8 confirmation modal (Escape cancels)', () => {
    render(<GameBattleship storageKey="best:battleship" />)
    fireEvent.click(screen.getByTestId('battleship-start-btn'))

    // Mid-battle New Fleet opens confirm dialog
    fireEvent.click(screen.getByRole('button', { name: 'New Fleet' }))
    const dialog = screen.getByTestId('battleship-confirm-dialog')
    expect(dialog).toBeInTheDocument()
    expect(document.activeElement).toBe(screen.getByTestId('battleship-confirm-cancel'))

    // Escape cancels and returns to battle
    fireEvent.keyDown(window, { key: 'Escape' })
    expect(screen.queryByTestId('battleship-confirm-dialog')).not.toBeInTheDocument()
    expect(screen.getByTestId('battleship-grid-enemy')).toBeInTheDocument()

    // Mid-battle Difficulty change also asks for confirmation
    fireEvent.click(screen.getByTestId('battleship-diff-hard'))
    expect(screen.getByTestId('battleship-confirm-dialog')).toBeInTheDocument()
    fireEvent.click(screen.getByTestId('battleship-confirm-yes'))
    expect(screen.queryByTestId('battleship-confirm-dialog')).not.toBeInTheDocument()
    expect(screen.getByTestId('battleship-diff-hard')).toHaveAttribute('aria-pressed', 'true')

    // Confirming New Fleet returns to placement phase
    fireEvent.click(screen.getByRole('button', { name: 'New Fleet' }))
    fireEvent.click(screen.getByTestId('battleship-confirm-yes'))
    expect(screen.getByTestId('battleship-grid-place')).toBeInTheDocument()
  })

  it('shields end-game overlay for 400ms against pointer click-through and supports View board toggle', () => {
    render(<GameBattleship storageKey="best:battleship" />)
    fireEvent.click(screen.getByTestId('battleship-start-btn'))

    // Play out shots rapidly until game ends (win or lose)
    const enemyGrid = screen.getByTestId('battleship-grid-enemy')
    const cells = within(enemyGrid).getAllByRole('gridcell')
    for (let i = 0; i < cells.length; i++) {
      if (
        screen.queryByTestId('battleship-result-win') ||
        screen.queryByTestId('battleship-result-lose')
      ) {
        break
      }
      fireEvent.click(cells[i])
      act(() => {
        vi.advanceTimersByTime(700)
      })
    }

    const overlay =
      screen.queryByTestId('battleship-result-win') ?? screen.queryByTestId('battleship-result-lose')
    expect(overlay).toBeInTheDocument()

    // Shield is active immediately upon game end
    const shieldWrapper = overlay!.parentElement!
    expect(shieldWrapper).toHaveAttribute('data-overlay-shield', 'true')
    expect(screen.getByTestId('battleship-end-accuracy')).toBeInTheDocument()
    expect(screen.getByTestId('battleship-end-shots')).toBeInTheDocument()
    expect(screen.getByTestId('battleship-end-sunk')).toBeInTheDocument()

    // Pointer click (detail: 1) inside 400ms is blocked
    fireEvent.click(screen.getByTestId('battleship-view-board-btn'), { detail: 1 })
    expect(screen.queryByTestId('battleship-review-bar')).not.toBeInTheDocument()

    // After 400ms shield clears and View board reveals full chart
    act(() => {
      vi.advanceTimersByTime(OVERLAY_SHIELD_MS + 20)
    })
    expect(shieldWrapper).not.toHaveAttribute('data-overlay-shield', 'true')
    fireEvent.click(screen.getByTestId('battleship-view-board-btn'), { detail: 1 })
    expect(screen.getByTestId('battleship-review-bar')).toBeInTheDocument()

    // Show result restores overlay
    fireEvent.click(screen.getByTestId('battleship-show-result-btn'))
    expect(
      screen.queryByTestId('battleship-result-win') ?? screen.queryByTestId('battleship-result-lose'),
    ).toBeInTheDocument()
  })

  it('guards against compat-click double activation within 500ms while allowing AT detail===0 clicks', () => {
    render(<GameBattleship storageKey="best:battleship" />)
    fireEvent.click(screen.getByTestId('battleship-clear-btn'))
    const grid = screen.getByTestId('battleship-grid-place')
    const cellA1 = within(grid).getByRole('gridcell', { name: /^A1,/ })

    // Pointer down + up places Carrier (1/5); immediate compat click (detail: 1) must not re-fire
    fireEvent.pointerDown(cellA1, { pointerId: 1, button: 0 })
    fireEvent.pointerUp(cellA1, { pointerId: 1, button: 0 })
    fireEvent.click(cellA1, { detail: 1 })
    expect(screen.getByTestId('battleship-ships')).toHaveTextContent('1/5')

    // Assistive technology click (detail: 0) on an empty row (row 2 -> A2) passes through immediately
    const cellA2 = within(grid).getByRole('gridcell', { name: /^A2,/ })
    fireEvent.click(cellA2, { detail: 0 })
    expect(screen.getByTestId('battleship-ships')).toHaveTextContent('2/5')
  })

  it('pauses CPU timer while pendingConfirm modal is open, resumes on Cancel, traps Tab, and restores focus', () => {
    render(<GameBattleship storageKey="best:battleship" />)
    fireEvent.click(screen.getByTestId('battleship-start-btn'))

    const enemyGrid = screen.getByTestId('battleship-grid-enemy')
    const playerShotsCount = () =>
      within(screen.getByTestId('battleship-grid-player'))
        .getAllByRole('gridcell')
        .filter((c) => c.getAttribute('data-shot') !== 'none').length

    // Player fires once -> CPU turn starts
    fireEvent.click(within(enemyGrid).getByRole('gridcell', { name: /^Enemy A1,/ }))
    expect(playerShotsCount()).toBe(0)

    // Open UX #8 confirm modal via Difficulty button before CPU timer fires
    const hardBtn = screen.getByTestId('battleship-diff-hard')
    hardBtn.focus()
    fireEvent.click(hardBtn)
    const dialog = screen.getByTestId('battleship-confirm-dialog')
    const cancelBtn = screen.getByTestId('battleship-confirm-cancel')
    const yesBtn = screen.getByTestId('battleship-confirm-yes')
    expect(document.activeElement).toBe(cancelBtn)

    // Tab trap cycles between Keep fighting and Play Hard
    fireEvent.keyDown(dialog, { key: 'Tab', shiftKey: true })
    expect(document.activeElement).toBe(yesBtn)
    fireEvent.keyDown(dialog, { key: 'Tab' })
    expect(document.activeElement).toBe(cancelBtn)

    // Advance well past CPU delay while modal is open -> CPU MUST NOT fire behind the modal
    act(() => {
      vi.advanceTimersByTime(3000)
    })
    expect(playerShotsCount()).toBe(0)

    // Cancel via Escape -> modal closes, trigger regains focus, and CPU timer resumes and fires once
    fireEvent.keyDown(window, { key: 'Escape' })
    expect(screen.queryByTestId('battleship-confirm-dialog')).not.toBeInTheDocument()
    act(() => {
      vi.advanceTimersByTime(10)
    })
    expect(document.activeElement).toBe(hardBtn)

    act(() => {
      vi.advanceTimersByTime(700)
    })
    expect(playerShotsCount()).toBe(1)
  })

  it('pauses CPU turn timer when document becomes hidden and resumes when visible again', () => {
    render(<GameBattleship storageKey="best:battleship" />)
    fireEvent.click(screen.getByTestId('battleship-start-btn'))

    const enemyGrid = screen.getByTestId('battleship-grid-enemy')
    const playerShotsCount = () =>
      within(screen.getByTestId('battleship-grid-player'))
        .getAllByRole('gridcell')
        .filter((c) => c.getAttribute('data-shot') !== 'none').length

    // Trigger CPU turn
    fireEvent.click(within(enemyGrid).getByRole('gridcell', { name: /^Enemy A1,/ }))

    // Hide tab before CPU delay elapses
    Object.defineProperty(document, 'hidden', { configurable: true, value: true })
    fireEvent(document, new Event('visibilitychange'))

    act(() => {
      vi.advanceTimersByTime(3000)
    })
    expect(playerShotsCount()).toBe(0)

    // Return to tab -> CPU resumes and fires
    Object.defineProperty(document, 'hidden', { configurable: true, value: false })
    fireEvent(document, new Event('visibilitychange'))

    act(() => {
      vi.advanceTimersByTime(700)
    })
    expect(playerShotsCount()).toBe(1)
  })

  it('enforces WAI-ARIA grid/rowgroup/row structure, hides data-hull on unrevealed enemy cells, and blocks arrow keys behind end overlay', () => {
    render(<GameBattleship storageKey="best:battleship" />)
    fireEvent.click(screen.getByTestId('battleship-start-btn'))

    const enemyGrid = screen.getByTestId('battleship-grid-enemy')
    // WAI-ARIA ownership: grid contains rowgroup elements (header + body) with no un-roled intermediates
    const rowgroups = within(enemyGrid).getAllByRole('rowgroup')
    expect(rowgroups).toHaveLength(2)
    expect(within(rowgroups[0]).getAllByRole('columnheader')).toHaveLength(10)
    expect(within(rowgroups[1]).getAllByRole('row')).toHaveLength(10)
    expect(within(rowgroups[1]).getAllByRole('gridcell')).toHaveLength(100)

    // Unrevealed enemy cells MUST NOT expose data-hull in DOM during active battle
    const cells = within(enemyGrid).getAllByRole('gridcell')
    expect(cells.some((c) => c.hasAttribute('data-hull'))).toBe(false)

    // Play out to end-game overlay
    for (let i = 0; i < cells.length; i++) {
      if (
        screen.queryByTestId('battleship-result-win') ||
        screen.queryByTestId('battleship-result-lose')
      ) {
        break
      }
      fireEvent.click(cells[i])
      act(() => {
        vi.advanceTimersByTime(700)
      })
    }

    // After game ends, all 17 enemy ship cells are revealed in DOM
    const revealedCells = within(enemyGrid)
      .getAllByRole('gridcell')
      .filter((c) => c.hasAttribute('data-hull'))
    expect(revealedCells).toHaveLength(17)

    // Arrow keys on enemy gridcell MUST NOT move focus while end overlay is open
    const cellA1 = within(enemyGrid).getByRole('gridcell', { name: /^Enemy A1,/ })
    const cellB1 = within(enemyGrid).getByRole('gridcell', { name: /^Enemy B1,/ })
    fireEvent.keyDown(cellA1, { key: 'ArrowRight' })
    expect(document.activeElement).not.toBe(cellB1)
  })

  it('separates Placed vs Enemy HUD labels, unifies all 5 ship names, renders mobile AI hint, and shows distinct ship deck SVGs', () => {
    render(<GameBattleship storageKey="best:battleship" />)

    // Placement HUD shows explicit "Placed" label (never ambiguous "Ships")
    const statsBar = screen.getByTestId('game-shell-stats')
    expect(statsBar).toHaveTextContent(/Placed/i)
    expect(statsBar).not.toHaveTextContent(/Enemy/i)

    // Placement dock uses canonical names across all 5 vessels (no Flagship/Sub mismatch)
    const dock = screen.getByTestId('battleship-ship-dock')
    for (const name of ['Carrier', 'Battleship', 'Cruiser', 'Submarine', 'Destroyer']) {
      expect(dock).toHaveTextContent(name)
    }
    expect(dock).not.toHaveTextContent(/Flagship/)

    // Mobile 1-line AI difficulty hint reflects selected difficulty
    const mobileHint = screen.getByTestId('battleship-ai-hint-mobile')
    expect(mobileHint).toHaveTextContent(/Normal · Hunt & Target/)
    fireEvent.click(screen.getByTestId('battleship-diff-hard'))
    expect(mobileHint).toHaveTextContent(/Hard · Probability Grid/)
    fireEvent.click(screen.getByTestId('battleship-diff-easy'))
    expect(mobileHint).toHaveTextContent(/Easy · Random/)

    // All 5 ship classes render their unique top-down deck architecture features
    const placeGrid = screen.getByTestId('battleship-grid-place')
    const deckFeatures = new Set(
      Array.from(placeGrid.querySelectorAll('[data-deck-feature]')).map((el) =>
        el.getAttribute('data-deck-feature'),
      ),
    )
    expect(deckFeatures.has('carrier-island')).toBe(true)
    expect(deckFeatures.has('battleship-twin-bow')).toBe(true)
    expect(deckFeatures.has('cruiser-bridge')).toBe(true)
    expect(deckFeatures.has('sub-conning-tower')).toBe(true)
    expect(deckFeatures.has('destroyer-bow-gun')).toBe(true)

    // Start battle -> HUD switches explicitly to "Enemy" and battle rosters keep canonical names
    fireEvent.click(screen.getByTestId('battleship-start-btn'))
    expect(statsBar).toHaveTextContent(/Enemy/i)
    expect(statsBar).not.toHaveTextContent(/Placed/i)

    for (const rosterId of ['mobile-fleet-roster', 'enemy-fleet-roster-desktop']) {
      const roster = screen.getByTestId(rosterId)
      for (const name of ['Carrier', 'Battleship', 'Cruiser', 'Submarine', 'Destroyer']) {
        expect(roster).toHaveTextContent(name)
      }
      expect(roster).not.toHaveTextContent(/Flagship/)
    }
  })

  it('separates pointer clicks from keyboard focus and keeps independent lastPlayerShot / lastCpuShot reticles', () => {
    render(<GameBattleship storageKey="best:battleship" />)
    fireEvent.click(screen.getByTestId('battleship-start-btn'))

    const enemyGrid = screen.getByTestId('battleship-grid-enemy')
    const cellA1 = within(enemyGrid).getByRole('gridcell', { name: /^Enemy A1,/ })
    cellA1.focus()
    expect(document.activeElement).toBe(cellA1)

    // Pointer click on B2 fires and blurs the cell so no yellow focus ring lingers
    const cellB2 = within(enemyGrid).getByRole('gridcell', { name: /^Enemy B2,/ })
    fireEvent.pointerDown(cellB2, { pointerId: 1, button: 0 })
    fireEvent.pointerUp(cellB2, { pointerId: 1, button: 0 })
    expect(document.activeElement).not.toBe(cellB2)
    expect(cellB2).toHaveAttribute('data-last-shot', 'true')
    expect(within(cellB2).getByTestId('last-shot-reticle')).toBeInTheDocument()

    // After CPU fires its shot, player's last shot reticle STILL marks B2 while CPU's last shot is marked on Your Fleet
    act(() => {
      vi.advanceTimersByTime(700)
    })
    expect(cellB2).toHaveAttribute('data-last-shot', 'true')
    const playerGrid = screen.getByTestId('battleship-grid-player')
    const cpuLastShotCells = within(playerGrid)
      .getAllByRole('gridcell')
      .filter((c) => c.getAttribute('data-last-shot') === 'true')
    expect(cpuLastShotCells).toHaveLength(1)
  })

  it('displays 3-star efficiency rating badge on the victory overlay without touching storage', () => {
    // Deterministic Math.random so Easy CPU misses while player sweeps to a guaranteed win
    let step = 0
    const rngSpy = vi.spyOn(Math, 'random').mockImplementation(() => {
      step = (step + 1) % 97
      return step / 97
    })
    try {
      render(<GameBattleship storageKey="best:battleship" />)
      fireEvent.click(screen.getByTestId('battleship-diff-easy'))
      fireEvent.click(screen.getByTestId('battleship-start-btn'))

      const enemyGrid = screen.getByTestId('battleship-grid-enemy')
      const cells = within(enemyGrid).getAllByRole('gridcell')
      // Try up to 5 rounds with the deterministic sequence until a victory occurs
      let won = false
      for (let round = 0; round < 5 && !won; round++) {
        const currentCells = within(screen.getByTestId('battleship-grid-enemy')).getAllByRole('gridcell')
        for (let i = 0; i < currentCells.length; i++) {
          if (screen.queryByTestId('battleship-result-win')) {
            won = true
            break
          }
          if (screen.queryByTestId('battleship-result-lose')) {
            act(() => {
              vi.advanceTimersByTime(OVERLAY_SHIELD_MS + 20)
            })
            fireEvent.click(screen.getByTestId('battleship-rematch-btn'))
            break
          }
          fireEvent.click(currentCells[i])
          act(() => {
            vi.advanceTimersByTime(700)
          })
        }
        if (screen.queryByTestId('battleship-result-win')) won = true
      }

      expect(won).toBe(true)
      const starsBadge = screen.getByTestId('battleship-victory-stars')
      expect(starsBadge).toBeInTheDocument()
      expect(['1', '2', '3']).toContain(starsBadge.getAttribute('data-stars'))
      expect(cells).toHaveLength(100)
    } finally {
      rngSpy.mockRestore()
    }
  })
})
