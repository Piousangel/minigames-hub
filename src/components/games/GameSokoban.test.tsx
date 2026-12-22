import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { act, fireEvent, render, screen, within } from '@testing-library/react'
import { GameSokoban } from './GameSokoban'
import { OVERLAY_SHIELD_MS, POINTER_COMPAT_CLICK_MS } from '@/lib/games/sokoban/garden'

describe('GameSokoban — Garden Paper Board remaster', () => {
  beforeEach(() => {
    localStorage.clear()
  })

  afterEach(() => {
    vi.useRealTimers()
  })

  it('renders 1-row HUD with Best "—", Par 3, Level 1/18, and zero OS emojis', () => {
    render(<GameSokoban storageKey="best:sokoban" />)
    expect(screen.getByTestId('sokoban-board')).toBeInTheDocument()
    expect(screen.getByTestId('moves')).toHaveTextContent('0')
    expect(screen.getByTestId('sokoban-par')).toHaveTextContent('3')
    expect(screen.getByTestId('sokoban-best')).toHaveTextContent('—')
    expect(screen.getByTestId('sokoban-level-trigger')).toHaveTextContent('1/18')
    expect(screen.getByTestId('sokoban-status-bar')).toHaveTextContent('Lv 1 · Garden Gate')
    expect(screen.getByTestId('sokoban-target-count')).toHaveTextContent('Boxes 0/1')

    // Visible controls use flat SVG icons (GameShell's hidden emoji mute button is CSS-hidden, custom SVG mute is rendered)
    expect(screen.getByTestId('sokoban-mute-btn').querySelector('svg')).not.toBeNull()
    expect(screen.getByTestId('sokoban-undo-mobile').textContent).not.toMatch(/↩/)
    expect(screen.getByTestId('sokoban-dpad').parentElement).toHaveClass('lg:hidden')
  })

  it('solves Lv 1 in 3 moves, shows At Par + New best, blocks Z undo when solved, and updates Best', () => {
    render(<GameSokoban storageKey="best:sokoban" />)

    fireEvent.keyDown(window, { key: 'ArrowRight' })
    expect(screen.getByTestId('moves')).toHaveTextContent('1')
    expect(screen.getByTestId('sokoban-pushes-mobile')).toHaveTextContent('1 push')

    fireEvent.keyDown(window, { key: 'ArrowRight' })
    expect(screen.getByTestId('moves')).toHaveTextContent('2')
    expect(screen.getByTestId('sokoban-pushes-mobile')).toHaveTextContent('2 pushes')

    fireEvent.keyDown(window, { key: 'ArrowRight' })
    expect(screen.getByTestId('moves')).toHaveTextContent('3')
    expect(screen.getByTestId('sokoban-best')).toHaveTextContent('3')
    expect(screen.getByTestId('sokoban-win')).toBeInTheDocument()
    expect(screen.getByTestId('sokoban-at-par-badge')).toHaveTextContent('At Par!')
    expect(screen.getByTestId('sokoban-new-best-badge')).toHaveTextContent('New best!')
    expect(screen.getByTestId('sokoban-solved-summary')).toHaveTextContent(
      'Solved in 3 moves · 3 pushes (Par 3)',
    )

    // Z key MUST NOT undo once solved (matches disabled Undo button).
    expect(screen.getByTestId('sokoban-undo-mobile')).toBeDisabled()
    fireEvent.keyDown(window, { key: 'z' })
    expect(screen.getByTestId('sokoban-win')).toBeInTheDocument()
    expect(screen.getByTestId('moves')).toHaveTextContent('3')
  })

  it('enforces 400ms overlay shield against rapid pointer clicks, then allows Next Level', () => {
    vi.useFakeTimers()
    render(<GameSokoban storageKey="best:sokoban" />)

    fireEvent.keyDown(window, { key: 'ArrowRight' })
    fireEvent.keyDown(window, { key: 'ArrowRight' })
    fireEvent.keyDown(window, { key: 'ArrowRight' })

    const shieldWrap = screen.getByTestId('sokoban-win').parentElement!
    expect(shieldWrap).toHaveAttribute('data-overlay-shield', 'true')

    // Rapid pointer click (detail: 1) inside 400ms is blocked.
    fireEvent.click(screen.getByTestId('sokoban-next-level'), { detail: 1 })
    expect(screen.getByTestId('sokoban-level-trigger')).toHaveTextContent('1/18')

    // After 400ms shield clears, Next Level advances to Level 2.
    act(() => {
      vi.advanceTimersByTime(OVERLAY_SHIELD_MS + 10)
    })
    expect(shieldWrap).not.toHaveAttribute('data-overlay-shield')
    fireEvent.click(screen.getByTestId('sokoban-next-level'), { detail: 1 })
    expect(screen.getByTestId('sokoban-level-trigger')).toHaveTextContent('2/18')
    expect(screen.getByTestId('sokoban-status-bar')).toHaveTextContent('Lv 2 · Seed Bench')
    expect(screen.getByTestId('sokoban-par')).toHaveTextContent('5')
  })

  it('ignores modifier shortcuts (Ctrl+R, Meta+Z, Alt+ArrowRight) and blocked wall bumps', () => {
    render(<GameSokoban storageKey="best:sokoban" />)

    // Wall bump above player at (1,1) -> (0,1) is wall: moves stays 0.
    fireEvent.keyDown(window, { key: 'ArrowUp' })
    expect(screen.getByTestId('moves')).toHaveTextContent('0')

    // Make 1 real move.
    fireEvent.keyDown(window, { key: 'ArrowDown' })
    expect(screen.getByTestId('moves')).toHaveTextContent('1')

    // Ctrl+R, Meta+Z, Alt+ArrowRight must NOT interfere.
    fireEvent.keyDown(window, { key: 'r', ctrlKey: true })
    expect(screen.queryByTestId('sokoban-confirm-dialog')).toBeNull()
    fireEvent.keyDown(window, { key: 'z', metaKey: true })
    expect(screen.getByTestId('moves')).toHaveTextContent('1')
    fireEvent.keyDown(window, { key: 'ArrowRight', altKey: true })
    expect(screen.getByTestId('moves')).toHaveTextContent('1')
  })

  it('detects real-time corner/wall deadlock, highlights Undo, and clears warning on Undo', () => {
    render(<GameSokoban storageKey="best:sokoban" />)
    // On Lv 1:
    // #######
    // #@$  .#
    // #  ## #
    // #     #
    // #######
    // Push box right once to (1,3), walk down-right around to push it? Better: on Lv 2:
    // #######
    // #  .  #
    // #  $  #
    // #@$  .#
    // #  #  #
    // #######
    // Switch to Lv 2 via level picker and push the bottom box down? Wait: on Lv 2:
    // Walk down to (4,1), right to (4,2), wait (4,3) is wall!
    // Even simpler: on Lv 2, player starts at (3,1), box at (3,2). Walk up (2,1), up (1,1), right (1,2), down pushes box at (2,2)? No, box is at (2,3)!
    // Let's switch to Lv 2, walk right -> pushes box (3,2)->(3,3) -> walk up (2,2) -> right pushes (2,3)->(2,4) -> right pushes (2,4)->(2,5) [wall deadlock on right wall with no target!].
    fireEvent.click(screen.getByTestId('sokoban-level-trigger'))
    fireEvent.click(screen.getByTestId('sokoban-pick-lv-2'))
    expect(screen.getByTestId('sokoban-status-bar')).toHaveTextContent('Lv 2 · Seed Bench')

    // Move right (pushes (3,2)->(3,3)), up to (2,2), right (pushes (2,3)->(2,4)), right (pushes (2,4)->(2,5) — right wall has target at (3,5)? Wait (3,5) IS target!).
    // Instead push (2,3) UP to (1,3) [target], or go up to (1,2), right (1,3), down -> pushes (2,3) onto (3,3)?
    // Let's push (3,2) left/down? Wait: walk up (2,1), right (2,2), right pushes (2,3)->(2,4), down (3,3), right pushes (3,2)?
    // Actually on Lv 3 (Stone Alley):
    // #######
    // #  # .#
    // # @$  #
    // # ##$ #
    // #  .  #
    // #######
    // Start (2,2), box at (2,3). Move right -> pushes box (2,3) to (2,4). Move right -> pushes box (2,4) to (2,5) (right wall has target at (1,5)).
    // On Lv 5 (Moss Path):
    // ########
    // # .    #
    // # #$$# #
    // # . @  #
    // #  #   #
    // ########
    // Start (3,4). Move up -> pushes box (2,4) to (1,4) (top wall has target at (1,2)).
    // What about Lv 8 (Potting Shed):
    // #######
    // #  .  #
    // # #$# #
    // #@$   #
    // #  .  #
    // #######
    // Move right -> pushes (3,2) to (3,3), right -> (3,4), right -> (3,5) [right wall has NO target at all! Instant wall deadlock!]
    fireEvent.click(screen.getByTestId('sokoban-level-trigger'))
    fireEvent.click(screen.getByTestId('sokoban-pick-lv-8'))
    expect(screen.getByTestId('sokoban-status-bar')).toHaveTextContent('Lv 8 · Potting Shed')
    expect(screen.queryByTestId('sokoban-deadlock-banner')).toBeNull()

    fireEvent.keyDown(window, { key: 'ArrowRight' })
    fireEvent.keyDown(window, { key: 'ArrowRight' })
    fireEvent.keyDown(window, { key: 'ArrowRight' })

    expect(screen.getByTestId('sokoban-deadlock-banner')).toBeInTheDocument()
    expect(screen.getByTestId('sokoban-deadlock-banner')).toHaveTextContent('Box stuck')
    expect(screen.getByTestId('sokoban-deadlock-badge')).toHaveTextContent('!')

    // Undo recovers cleanly from deadlock!
    fireEvent.keyDown(window, { key: 'z' })
    expect(screen.queryByTestId('sokoban-deadlock-banner')).toBeNull()
    expect(screen.queryByTestId('sokoban-deadlock-badge')).toBeNull()
  })

  it('requires confirmation before restarting mid-level (UX #8) and uses exact singular "1 move"', () => {
    render(<GameSokoban storageKey="best:sokoban" />)

    // At 0 moves, Restart does not open a confirmation modal.
    fireEvent.click(screen.getByTestId('sokoban-restart-desktop'))
    expect(screen.queryByTestId('sokoban-confirm-dialog')).toBeNull()

    // Make 1 move, then press R -> opens confirm dialog with singular "1 move".
    fireEvent.keyDown(window, { key: 'ArrowDown' })
    expect(screen.getByTestId('moves')).toHaveTextContent('1')
    fireEvent.keyDown(window, { key: 'r' })

    const dialog = screen.getByTestId('sokoban-confirm-dialog')
    expect(dialog).toBeInTheDocument()
    expect(dialog).toHaveTextContent('Your 1 move on this level will be reset.')

    // Escape cancels and keeps progress.
    fireEvent.keyDown(window, { key: 'Escape' })
    expect(screen.queryByTestId('sokoban-confirm-dialog')).toBeNull()
    expect(screen.getByTestId('moves')).toHaveTextContent('1')

    // Re-open and confirm restart -> resets to 0.
    fireEvent.keyDown(window, { key: 'r' })
    fireEvent.click(screen.getByTestId('sokoban-confirm-yes'))
    expect(screen.queryByTestId('sokoban-confirm-dialog')).toBeNull()
    expect(screen.getByTestId('moves')).toHaveTextContent('0')
  })

  it('supports tap-to-walk BFS, adjacent box tap-to-push, and 500ms compat-click guard', () => {
    vi.useFakeTimers()
    render(<GameSokoban storageKey="best:sokoban" />)
    // Lv 1:
    // #######
    // #@$  .#
    // #  ## #
    // #     #
    // #######
    const board = screen.getByTestId('sokoban-board')
    const cell = (r: number, c: number) =>
      board.querySelector<HTMLElement>(`[data-row="${r}"][data-col="${c}"]`)!

    // Tap empty floor at (3, 1) -> 2 steps down (AT click detail: 0 passes).
    fireEvent.click(cell(3, 1), { detail: 0 })
    expect(screen.getByTestId('moves')).toHaveTextContent('2')
    expect(cell(3, 1)).toHaveAttribute('data-kind', 'player')

    // Pointer walk back to (1, 1) via pointerDown + pointerUp, followed by compat click (detail: 1) within 500ms.
    fireEvent.pointerDown(cell(1, 1), { pointerType: 'touch', clientX: 10, clientY: 10 })
    fireEvent.pointerUp(cell(1, 1), { pointerType: 'touch', clientX: 10, clientY: 10 })
    expect(screen.getByTestId('moves')).toHaveTextContent('4')
    expect(cell(1, 1)).toHaveAttribute('data-kind', 'player')

    // Compat click arriving immediately with detail: 1 on adjacent box (1,2) MUST be blocked by 500ms guard!
    fireEvent.click(cell(1, 2), { detail: 1 })
    expect(screen.getByTestId('moves')).toHaveTextContent('4')

    // Advance past 500ms compat window -> clicking adjacent box (1,2) pushes it right!
    act(() => {
      vi.advanceTimersByTime(POINTER_COMPAT_CLICK_MS + 10)
    })
    fireEvent.click(cell(1, 2), { detail: 1 })
    expect(screen.getByTestId('moves')).toHaveTextContent('5')
    expect(screen.getByTestId('sokoban-pushes-mobile')).toHaveTextContent('1 push')
    expect(cell(1, 3)).toHaveAttribute('data-kind', 'box')
  })

  it('tracks in-session cleared checkmarks in level picker and separates mobile/desktop copy', () => {
    render(<GameSokoban storageKey="best:sokoban" />)

    // Mobile hint has no keyboard wording; desktop card has no touch wording.
    expect(screen.getByTestId('sokoban-mobile-hint').textContent).not.toMatch(/arrow|wasd|press z|click/i)
    expect(screen.getByTestId('sokoban-shortcuts-card').textContent).not.toMatch(/\btap\b|swipe|use pad/i)

    // Solve Lv 1
    fireEvent.keyDown(window, { key: 'ArrowRight' })
    fireEvent.keyDown(window, { key: 'ArrowRight' })
    fireEvent.keyDown(window, { key: 'ArrowRight' })

    // Open level picker -> Lv 1 shows cleared checkmark
    fireEvent.click(screen.getByTestId('sokoban-level-trigger'))
    const picker = screen.getByTestId('sokoban-level-picker')
    expect(picker).toHaveTextContent('1/18 cleared')
    expect(within(picker).getByTestId('sokoban-pick-lv-1')).toHaveAttribute(
      'aria-label',
      expect.stringContaining('cleared'),
    )
    expect(within(picker).getAllByRole('button').length).toBe(19) // Close + 18 levels
  })
})
