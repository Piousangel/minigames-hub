import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest'
import { render, screen, fireEvent, act } from '@testing-library/react'
import { GameLightsOut } from './GameLightsOut'
import { emptyGrid, toggle } from '@/lib/games/lightsout/engine'
import * as garden from '@/lib/games/lightsout/garden'
import { OVERLAY_SHIELD_MS, POINTER_COMPAT_CLICK_MS } from '@/lib/games/lightsout/garden'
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

    // First click on Reset opens centered garden paper confirm dialog without resetting yet
    fireEvent.click(resetBtn)
    const resetDialog = screen.getByRole('dialog', { name: 'Reset this board?' })
    expect(resetDialog).toBeInTheDocument()
    expect(resetBtn).toHaveTextContent('Reset')
    expect(screen.getByTestId('moves')).toHaveTextContent('1')

    // Confirming via dialog button restores the SAME initial board to 0 moves (lit=6, par=2)
    fireEvent.click(screen.getByTestId('lightsout-confirm-yes'))
    expect(screen.queryByRole('dialog')).not.toBeInTheDocument()
    expect(screen.getByTestId('moves')).toHaveTextContent('0')
    expect(screen.getByTestId('lit')).toHaveTextContent('6')
    expect(screen.getByTestId('par')).toHaveTextContent('2')
    expect(undoBtn).toBeDisabled()
    expect(resetBtn).toBeDisabled()
  })

  it('진행 중 New/난이도 전환 시 보드 중앙 정원 종이 확인 모달(role="dialog")·Escape/Keep playing 취소·25셀 tabIndex=-1·상단 New 단일 문구를 보장한다', () => {
    const spy = vi.spyOn(garden, 'generateLightsOutPuzzle').mockImplementation((d) => makeTwoMovePuzzle(d))
    render(<GameLightsOut storageKey={STORAGE_KEY} />)
    expect(spy).toHaveBeenCalledTimes(1)

    // With 0 moves, switching difficulty executes immediately without confirm
    fireEvent.click(screen.getByTestId('lightsout-diff-medium'))
    expect(spy).toHaveBeenCalledTimes(2)
    expect(spy).toHaveBeenLastCalledWith('medium', Math.random)
    expect(screen.queryByRole('dialog')).not.toBeInTheDocument()

    // Make 1 move → now in progress!
    fireEvent.click(getCell(0, 0))
    expect(screen.getByTestId('moves')).toHaveTextContent('1')

    // Click New → opens centered role="dialog", top New button stays "New" (never "Confirm?")
    const newBtn = screen.getByRole('button', { name: 'New' })
    fireEvent.click(newBtn)
    const dialog = screen.getByRole('dialog', { name: 'Start a fresh puzzle?' })
    expect(dialog).toBeInTheDocument()
    expect(screen.queryByTestId('lightsout-confirm-bar')).not.toBeInTheDocument()
    expect(newBtn).toHaveTextContent('New')
    expect(screen.getByTestId('lightsout-confirm-cancel')).toHaveTextContent('Keep playing')
    expect(screen.getByTestId('lightsout-confirm-yes')).toHaveTextContent('New puzzle')

    // While dialog is open, ALL 25 board cells must have tabIndex=-1 and board shortcuts blocked
    const cells = screen.getAllByTestId('lightsout-cell')
    expect(cells.every((el) => el.getAttribute('tabindex') === '-1')).toBe(true)
    fireEvent.keyDown(window, { key: 'u' })
    expect(screen.getByTestId('moves')).toHaveTextContent('1')

    // Escape dismisses dialog and restores roving tabIndex
    fireEvent.keyDown(window, { key: 'Escape' })
    expect(screen.queryByRole('dialog')).not.toBeInTheDocument()
    expect(cells.filter((el) => el.getAttribute('tabindex') === '0')).toHaveLength(1)
    expect(spy).toHaveBeenCalledTimes(2)

    // Clicking New again + Keep playing dismisses without resetting
    fireEvent.click(newBtn)
    expect(screen.getByRole('dialog', { name: 'Start a fresh puzzle?' })).toBeInTheDocument()
    fireEvent.click(screen.getByTestId('lightsout-confirm-cancel'))
    expect(screen.queryByRole('dialog')).not.toBeInTheDocument()
    expect(spy).toHaveBeenCalledTimes(2)

    // Clicking New again + New puzzle starts fresh board
    fireEvent.click(newBtn)
    fireEvent.click(screen.getByTestId('lightsout-confirm-yes'))
    expect(screen.queryByRole('dialog')).not.toBeInTheDocument()
    expect(spy).toHaveBeenCalledTimes(3)
    expect(screen.getByTestId('moves')).toHaveTextContent('0')

    // Make 1 move, click Hard → confirm dialog opens; confirming switches to Hard
    fireEvent.click(getCell(0, 0))
    fireEvent.click(screen.getByTestId('lightsout-diff-hard'))
    expect(screen.getByRole('dialog', { name: 'Switch to Hard?' })).toBeInTheDocument()
    fireEvent.click(screen.getByTestId('lightsout-confirm-yes'))
    expect(spy).toHaveBeenCalledTimes(4)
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
    expect(screen.queryByRole('dialog')).not.toBeInTheDocument()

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

  it('Solved 시 400ms 오버레이 차폐·25셀 tabIndex=-1·New 비활성·500ms compat-click 차단·난이도별 BEST 격리·Streak·저장 키 보존을 보장한다', () => {
    vi.useFakeTimers()
    vi.setSystemTime(new Date('2026-12-22T12:00:00Z'))
    const spy = vi.spyOn(garden, 'generateLightsOutPuzzle').mockImplementation((d) => makeOneMovePuzzle(d))
    render(<GameLightsOut storageKey={STORAGE_KEY} />)

    // Before first clear, mobile streak badge is not shown
    expect(screen.queryByTestId('lightsout-mobile-streak')).not.toBeInTheDocument()

    // Focus cell (2,2) and press Enter to solve Easy in 1 move (Par 1 → Perfect + New best!)
    getCell(2, 2).focus()
    fireEvent.keyDown(getCell(2, 2), { key: 'Enter' })

    // Overlay visible + 400ms pointer-events-none shield immediately armed!
    expect(screen.getByTestId('game-over')).toBeInTheDocument()
    const shield = screen.getByTestId('lightsout-overlay-shield')
    expect(shield).toHaveAttribute('data-overlay-shield', 'true')
    expect(shield.className).toContain('pointer-events-none')

    // Synthetic trailing pointer click (detail: 1) inside overlay during 400ms is intercepted
    const shieldedClick = new MouseEvent('click', { bubbles: true, cancelable: true, detail: 1 })
    screen.getByTestId('game-over').dispatchEvent(shieldedClick)
    expect(shieldedClick.defaultPrevented).toBe(true)

    expect(screen.getByTestId('lightsout-par-rating')).toHaveTextContent('★ Perfect · At Par!')
    expect(screen.getByTestId('lightsout-new-best-badge')).toHaveTextContent('New best!')
    expect(screen.getByTestId('lightsout-solved-summary')).toHaveTextContent('Easy · 1 move · Par 1 · Streak ×1')
    expect(screen.getByTestId('best')).toHaveTextContent('1')
    expect(screen.getByTestId('lightsout-mobile-streak')).toHaveTextContent('×1')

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

    // Shield stays active at 350ms, clears after 400ms
    act(() => {
      vi.advanceTimersByTime(OVERLAY_SHIELD_MS - 50)
    })
    expect(shield).toHaveAttribute('data-overlay-shield', 'true')
    act(() => {
      vi.advanceTimersByTime(60)
    })
    expect(shield).toHaveAttribute('data-overlay-shield', 'false')
    expect(shield.className).toContain('pointer-events-auto')

    // 500ms compat-click guard still active at 410ms: Play again / Try Medium blocked until 500ms
    fireEvent.click(screen.getByTestId('lightsout-play-again-btn'))
    fireEvent.click(screen.getByTestId('lightsout-next-difficulty-btn'))
    expect(screen.getByTestId('game-over')).toBeInTheDocument()
    expect(spy).toHaveBeenCalledTimes(1)

    // After 500ms, Try Medium upgrades to Medium cleanly — BEST MUST be "—" (NO Easy=1 leak!)
    act(() => {
      vi.advanceTimersByTime(POINTER_COMPAT_CLICK_MS)
    })
    fireEvent.click(screen.getByTestId('lightsout-next-difficulty-btn'))
    expect(spy).toHaveBeenCalledTimes(2)
    expect(spy).toHaveBeenLastCalledWith('medium', Math.random)
    expect(screen.queryByTestId('game-over')).not.toBeInTheDocument()
    expect(screen.getByTestId('best')).toHaveTextContent('—')
    expect(screen.getByTestId('lightsout-mobile-streak')).toHaveTextContent('×1')

    // First clear on Medium in 3 moves → Great · +2 AND New best! (per-difficulty!), Medium BEST=3
    fireEvent.click(getCell(0, 0))
    fireEvent.click(getCell(0, 0))
    fireEvent.click(getCell(2, 2))
    expect(screen.getByTestId('game-over')).toBeInTheDocument()
    expect(screen.getByTestId('lightsout-par-rating')).toHaveTextContent('Great · +2')
    expect(screen.getByTestId('lightsout-new-best-badge')).toHaveTextContent('New best!')
    expect(screen.getByTestId('best')).toHaveTextContent('3')
    expect(screen.getByTestId('lightsout-solved-summary')).toHaveTextContent('Medium · 3 moves · Par 1 · Streak ×2')
    expect(screen.getByTestId('lightsout-next-difficulty-btn')).toHaveTextContent('Try Hard')

    // Play Medium again and clear in 3 moves (not better than 3) → NO New best! badge
    act(() => {
      vi.advanceTimersByTime(POINTER_COMPAT_CLICK_MS + 20)
    })
    fireEvent.click(screen.getByTestId('lightsout-play-again-btn'))
    fireEvent.click(getCell(0, 0))
    fireEvent.click(getCell(0, 0))
    fireEvent.click(getCell(2, 2))
    expect(screen.queryByTestId('lightsout-new-best-badge')).not.toBeInTheDocument()
    expect(screen.getByTestId('best')).toHaveTextContent('3')

    // Upgrade to Hard → BEST is "—", and after solving Hard there is NO next-difficulty CTA
    act(() => {
      vi.advanceTimersByTime(POINTER_COMPAT_CLICK_MS + 20)
    })
    fireEvent.click(screen.getByTestId('lightsout-next-difficulty-btn'))
    expect(spy).toHaveBeenLastCalledWith('hard', Math.random)
    expect(screen.getByTestId('best')).toHaveTextContent('—')
    fireEvent.click(getCell(2, 2))
    expect(screen.getByTestId('game-over')).toBeInTheDocument()
    expect(screen.queryByTestId('lightsout-next-difficulty-btn')).not.toBeInTheDocument()
    expect(screen.getByTestId('lightsout-play-again-btn')).toHaveTextContent('Play again')

    // Switching back to Easy restores Easy BEST=1 without overwriting it
    act(() => {
      vi.advanceTimersByTime(POINTER_COMPAT_CLICK_MS + 20)
    })
    fireEvent.click(screen.getByTestId('lightsout-diff-easy'))
    expect(screen.getByTestId('best')).toHaveTextContent('1')
  })

  it('언마운트 시 400ms 오버레이 차폐 타이머를 clearTimeout으로 정리한다', () => {
    vi.useFakeTimers()
    const clearSpy = vi.spyOn(window, 'clearTimeout')
    const { unmount } = renderWithPuzzle(makeOneMovePuzzle)
    fireEvent.click(getCell(2, 2))
    expect(screen.getByTestId('lightsout-overlay-shield')).toHaveAttribute('data-overlay-shield', 'true')
    unmount()
    expect(clearSpy).toHaveBeenCalled()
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

  it('플랫 SVG 사운드 아이콘·비활성 실선 테두리(점선 0건)·꺼진 정원 등불 SVG·데스크톱 중복 Par/Lit 및 단축키 제거를 검증한다', () => {
    renderWithPuzzle(makeTwoMovePuzzle)

    // Flat inline SVG sound button replaces OS 3D emoji
    const muteBtn = screen.getByTestId('lightsout-mute-btn')
    expect(muteBtn.querySelector('svg')).not.toBeNull()
    expect(muteBtn.textContent).not.toMatch(/🔊|🔇/)

    // GameShell's emoji MuteButton is hidden via scoped CSS
    const styleEl = document.querySelector('[data-lightsout-root] style')
    const css = styleEl?.textContent ?? ''
    expect(css).toContain('button[title="Mute"]')
    expect(css).toContain('display: none')

    // Disabled buttons use SOLID border, NEVER dashed (dashed is reserved exclusively for hint/preview rings)
    expect(css).not.toContain('border-style: dashed')
    expect(css).toMatch(/\.lo-tool-btn:disabled[\s\S]*?border-style:\s*solid/)

    // Unlit cell renders hollow garden lantern outline SVG (<rect> glass body, no minus-circle)
    const offCell = getCell(2, 2)
    expect(offCell).toHaveAttribute('data-on', 'false')
    expect(offCell.querySelector('svg rect')).not.toBeNull()

    // Desktop sidebar shows Streak + tier range, NEVER duplicates top HUD Par/Lit labels
    const sidebar = screen.getByTestId('lightsout-desktop-status')
    expect(sidebar).toHaveTextContent('Streak')
    expect(sidebar.textContent).not.toMatch(/\bPar\b/)
    expect(sidebar.textContent).not.toMatch(/\bLit\b/)

    // Desktop shortcuts live in single card, bottom hint is mobile-only
    expect(screen.getByTestId('lightsout-shortcuts-card')).toHaveTextContent('Arrows move')
    expect(screen.getByTestId('lightsout-mobile-hint').className).toContain('sm:hidden')
  })
})
