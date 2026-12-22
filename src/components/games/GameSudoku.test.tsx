import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest'
import { render, screen, fireEvent, act } from '@testing-library/react'
import { GameSudoku } from './GameSudoku'
import * as sudokuEngine from '@/lib/games/sudoku/engine'
import { CONFIRM_TIMEOUT_MS, POINTER_COMPAT_CLICK_MS, SUDOKU_COLORS } from '@/lib/games/sudoku/garden'
import { statsKey } from '@/lib/gameStats'

const STORAGE_KEY = 'best:sudoku'

/** Valid complete 9x9 Sudoku solution for deterministic component tests. */
const BASE_SOLUTION: sudokuEngine.Grid = [
  [5, 3, 4, 6, 7, 8, 9, 1, 2],
  [6, 7, 2, 1, 9, 5, 3, 4, 8],
  [1, 9, 8, 3, 4, 2, 5, 6, 7],
  [8, 5, 9, 7, 6, 1, 4, 2, 3],
  [4, 2, 6, 8, 5, 3, 7, 9, 1],
  [7, 1, 3, 9, 2, 4, 8, 5, 6],
  [9, 6, 1, 5, 3, 7, 2, 8, 4],
  [2, 8, 7, 4, 1, 9, 6, 3, 5],
  [3, 4, 5, 2, 8, 6, 1, 7, 9],
]

/**
 * Deterministic puzzle with 7 empty cells:
 * - (0,0) solution = 5  (peers: row 0 has (0,2)=4, col 0 has (2,0)=1, box 0 has (1,1)=7)
 * - (0,1) solution = 3
 * - (1,0) solution = 6
 * - (2,2) solution = 8  (same box as (0,0))
 * - (0,5) solution = 8  (same row as (0,0))
 * - (5,0) solution = 7  (same col as (0,0))
 * - (8,8) solution = 9  (non-peer of (0,0))
 */
function makeDeterministicGame(difficulty: sudokuEngine.Difficulty): sudokuEngine.SudokuGame {
  const puzzle = BASE_SOLUTION.map((row) => [...row])
  const blanks: Array<[number, number]> = [
    [0, 0],
    [0, 1],
    [0, 5],
    [1, 0],
    [2, 2],
    [5, 0],
    [8, 8],
  ]
  for (const [r, c] of blanks) puzzle[r][c] = 0
  return { puzzle, solution: BASE_SOLUTION.map((row) => [...row]), difficulty }
}

/** Deterministic almost-solved puzzle with ONLY (0,0) empty (solution = 5). */
function makeOneLeftGame(difficulty: sudokuEngine.Difficulty): sudokuEngine.SudokuGame {
  const puzzle = BASE_SOLUTION.map((row) => [...row])
  puzzle[0][0] = 0
  return { puzzle, solution: BASE_SOLUTION.map((row) => [...row]), difficulty }
}

function getCell(r: number, c: number): HTMLElement {
  const cell = document.querySelector<HTMLElement>(`[data-row="${r}"][data-col="${c}"]`)
  if (!cell) throw new Error(`Missing cell (${r},${c})`)
  return cell
}

function renderReady(gameFactory: (d: sudokuEngine.Difficulty) => sudokuEngine.SudokuGame = makeDeterministicGame) {
  vi.spyOn(sudokuEngine, 'newGame').mockImplementation((d) => gameFactory(d))
  vi.useFakeTimers()
  const utils = render(<GameSudoku storageKey={STORAGE_KEY} />)
  act(() => {
    vi.advanceTimersByTime(10)
  })
  return utils
}

describe('GameSudoku — 정원 종이 판 Ha·Hb·Hc 동작·접근성·가드 검증', () => {
  beforeEach(() => {
    localStorage.clear()
    Object.defineProperty(document, 'hidden', { configurable: true, value: false })
  })

  afterEach(() => {
    vi.useRealTimers()
    vi.restoreAllMocks()
    Object.defineProperty(document, 'hidden', { configurable: true, value: false })
  })

  it('ARIA role="grid" / 9×role="row" / 81×role="gridcell"·roving tabIndex·피어/동일숫자 하이라이트를 제공한다', () => {
    renderReady()

    const board = screen.getByRole('grid', { name: 'Sudoku board' })
    expect(board.querySelectorAll('[role="row"]')).toHaveLength(9)
    const cells = screen.getAllByRole('gridcell')
    expect(cells).toHaveLength(81)

    // Initially only 1 cell is tabbable (roving tabIndex)
    expect(cells.filter((el) => el.getAttribute('tabindex') === '0')).toHaveLength(1)

    // Select a given cell (0,2) with value 4
    fireEvent.click(getCell(0, 2))
    expect(getCell(0, 2)).toHaveAttribute('aria-selected', 'true')
    expect(getCell(0, 2)).toHaveAttribute('aria-readonly', 'true')
    expect(getCell(0, 2)).toHaveAttribute('tabindex', '0')
    expect(cells.filter((el) => el.getAttribute('tabindex') === '0')).toHaveLength(1)

    // Same row, same col, same 3x3 box are marked as peers; (8,8) is not
    expect(getCell(0, 8)).toHaveAttribute('data-peer', 'true')
    expect(getCell(7, 2)).toHaveAttribute('data-peer', 'true')
    expect(getCell(1, 1)).toHaveAttribute('data-peer', 'true')
    expect(getCell(8, 8)).not.toHaveAttribute('data-peer')

    // Another cell with value 4 (e.g. (1,7)=4) gets same-number highlight
    expect(getCell(1, 7)).toHaveAttribute('data-same-number', 'true')

    // Given cell is immutable
    fireEvent.click(screen.getByTestId('numpad-9'))
    expect(getCell(0, 2)).toHaveTextContent('4')
  })

  it('비중복 오답을 즉시 감지(aria-invalid + Mistakes 증가 + 남은 숫자 미차감)하고 충돌 시 고정숫자 볼드·선택 링을 보존한다', () => {
    const nonDupFactory = (d: sudokuEngine.Difficulty): sudokuEngine.SudokuGame => {
      const puzzle = BASE_SOLUTION.map((row) => [...row])
      // Clear (0,0)=5, (0,1)=3, (8,0)=3 → 3 does NOT appear in row 0, col 0, or box 0!
      // Also clear (4,0)=4 so digit 4 still has 1 remaining on the numpad while given (0,2)=4 stays in row 0.
      puzzle[0][0] = 0
      puzzle[0][1] = 0
      puzzle[8][0] = 0
      puzzle[4][0] = 0
      return { puzzle, solution: BASE_SOLUTION.map((row) => [...row]), difficulty: d }
    }
    renderReady(nonDupFactory)

    // Non-duplicate wrong entry: enter 3 at (0,0) where solution is 5 (no 3 exists in row 0, col 0, or box 0!)
    fireEvent.click(getCell(0, 0))
    fireEvent.click(screen.getByTestId('numpad-3'))
    expect(screen.getByTestId('mistakes')).toHaveTextContent('1')
    expect(getCell(0, 0)).toHaveAttribute('aria-invalid', 'true')
    expect(getCell(0, 0)).toHaveAttribute('data-error', 'true')
    // Selection ring MUST remain on selected error cell
    expect(getCell(0, 0)).toHaveAttribute('aria-selected', 'true')
    expect(getCell(0, 0).style.boxShadow).toContain('inset 0 0 0 2px')
    // Remaining count for 3 must still be 2 (wrong entry must NOT count as placed!)
    expect(screen.getByTestId('numpad-rem-3')).toHaveTextContent('2')

    // Duplicate conflict with given: enter 4 at (0,0) which duplicates given (0,2)=4
    fireEvent.click(screen.getByTestId('numpad-4'))
    expect(screen.getByTestId('mistakes')).toHaveTextContent('2')
    expect(getCell(0, 0)).toHaveAttribute('data-conflict', 'true')
    expect(getCell(0, 2)).toHaveAttribute('data-conflict', 'true')
    // Conflicting given (0,2) preserves font-extrabold & given attribute
    expect(getCell(0, 2)).toHaveAttribute('data-given', 'true')
    expect(getCell(0, 2).className).toContain('font-extrabold')
    // Selected cell (0,0) preserves selection ring
    expect(getCell(0, 0)).toHaveAttribute('aria-selected', 'true')
    expect(getCell(0, 0).style.boxShadow).toContain('inset 0 0 0 2px')
  })

  it('동료 셀 메모 자동 소거, 채워진 셀 뒤 메모 변이 차단, Undo 일괄 복원을 정확히 수행한다', () => {
    renderReady()

    // Turn Notes ON
    const notesBtn = screen.getByTestId('sudoku-notes-btn')
    expect(screen.getByTestId('notes-state-badge')).toHaveTextContent('OFF')
    fireEvent.click(notesBtn)
    expect(notesBtn).toHaveAttribute('aria-pressed', 'true')
    expect(screen.getByTestId('notes-state-badge')).toHaveTextContent('ON')

    // Add note "5" and "8" to peers of (0,0): row peer (0,5), col peer (5,0), box peer (2,2), and non-peer (8,8)
    for (const [r, c] of [
      [0, 5],
      [5, 0],
      [2, 2],
      [8, 8],
    ]) {
      fireEvent.click(getCell(r, c))
      fireEvent.click(screen.getByTestId('numpad-5'))
      fireEvent.click(screen.getByTestId('numpad-8'))
    }
    expect(getCell(0, 5).textContent).toContain('5')
    expect(getCell(5, 0).textContent).toContain('5')
    expect(getCell(2, 2).textContent).toContain('5')
    expect(getCell(8, 8).textContent).toContain('5')

    // Turn Notes OFF and place valid 5 at (0,0)
    fireEvent.click(notesBtn)
    fireEvent.click(getCell(0, 0))
    fireEvent.click(screen.getByTestId('numpad-5'))

    // Peer notes for 5 auto-cleared, while note 8 in peers & note 5 in non-peer (8,8) remain!
    expect(getCell(0, 5).textContent).not.toContain('5')
    expect(getCell(0, 5).textContent).toContain('8')
    expect(getCell(5, 0).textContent).not.toContain('5')
    expect(getCell(2, 2).textContent).not.toContain('5')
    expect(getCell(8, 8).textContent).toContain('5')

    // Guard: toggling Notes ON and entering a digit on ALREADY-FILLED (0,0) must NOT silently mutate hidden notes!
    fireEvent.click(notesBtn)
    fireEvent.click(getCell(0, 0))
    fireEvent.click(screen.getByTestId('numpad-9'))
    // Turn Notes OFF and erase (0,0) — cell must be completely empty (no hidden note 9!)
    fireEvent.click(notesBtn)
    fireEvent.click(screen.getByTestId('sudoku-erase-btn'))
    expect(getCell(0, 0).textContent).toBe('')

    // Undo the erase → restores 5 at (0,0)
    fireEvent.click(screen.getByTestId('sudoku-undo-btn'))
    expect(getCell(0, 0)).toHaveTextContent('5')

    // Undo the placement of 5 → restores empty (0,0) AND restores ALL auto-cleared peer notes for 5!
    fireEvent.click(screen.getByTestId('sudoku-undo-btn'))
    expect(getCell(0, 0).textContent).toBe('')
    expect(getCell(0, 5).textContent).toContain('5')
    expect(getCell(5, 0).textContent).toContain('5')
    expect(getCell(2, 2).textContent).toContain('5')
  })

  it('비중복 오답 입력 시 동료 셀의 정상 후보 메모를 보존하고, 정답 입력 시 동료 셀 메모를 자동 소거한다', () => {
    const nonDupNoteFactory = (d: sudokuEngine.Difficulty): sudokuEngine.SudokuGame => {
      const puzzle = BASE_SOLUTION.map((row) => [...row])
      // Clear (0,0)=5, (0,1)=3, (8,0)=3 → 3 has NO duplicate in row 0, col 0, or box 0
      puzzle[0][0] = 0
      puzzle[0][1] = 0
      puzzle[8][0] = 0
      return { puzzle, solution: BASE_SOLUTION.map((row) => [...row]), difficulty: d }
    }
    renderReady(nonDupNoteFactory)

    // Add valid candidate note "3" and "5" into peer cell (0,1) (row & box peer of (0,0), solution=3)
    const notesBtn = screen.getByTestId('sudoku-notes-btn')
    fireEvent.click(notesBtn)
    fireEvent.click(getCell(0, 1))
    fireEvent.click(screen.getByTestId('numpad-3'))
    fireEvent.click(screen.getByTestId('numpad-5'))
    expect(getCell(0, 1).textContent).toContain('3')
    expect(getCell(0, 1).textContent).toContain('5')

    // Turn Notes OFF and enter non-duplicate WRONG digit 3 at (0,0) (solution is 5)
    fireEvent.click(notesBtn)
    fireEvent.click(getCell(0, 0))
    fireEvent.click(screen.getByTestId('numpad-3'))
    expect(screen.getByTestId('mistakes')).toHaveTextContent('1')
    expect(getCell(0, 0)).toHaveAttribute('aria-invalid', 'true')
    // Peer cell (0,1) MUST preserve its valid candidate note "3"!
    expect(getCell(0, 1).textContent).toContain('3')
    expect(getCell(0, 1).textContent).toContain('5')

    // Now enter CORRECT digit 5 at (0,0) → peer cell (0,1) auto-clears note "5" while keeping "3"!
    fireEvent.click(screen.getByTestId('numpad-5'))
    expect(getCell(0, 1).textContent).toContain('3')
    expect(getCell(0, 1).textContent).not.toContain('5')
  })

  it('UX #8: 진행 중 New 및 난이도 전환은 1탭 즉시 초기화하지 않고 2탭/확인 바를 요구하며 타임아웃/취소로 해제된다', () => {
    renderReady()

    // Make 1 move so puzzle has progress
    fireEvent.click(getCell(0, 0))
    fireEvent.click(screen.getByTestId('numpad-5'))
    expect(getCell(0, 0)).toHaveTextContent('5')

    // 1st click on New opens confirm bar without resetting
    const newBtn = screen.getByRole('button', { name: 'New' })
    fireEvent.click(newBtn)
    expect(screen.getByTestId('sudoku-confirm-bar')).toHaveTextContent('Reset current puzzle?')
    expect(getCell(0, 0)).toHaveTextContent('5')

    // Auto-dismiss after CONFIRM_TIMEOUT_MS
    act(() => {
      vi.advanceTimersByTime(CONFIRM_TIMEOUT_MS + 50)
    })
    expect(screen.queryByTestId('sudoku-confirm-bar')).not.toBeInTheDocument()
    expect(getCell(0, 0)).toHaveTextContent('5')

    // 1st click on Hard asks confirmation without switching
    const hardBtn = screen.getByRole('button', { name: 'Hard' })
    fireEvent.click(hardBtn)
    expect(screen.getByTestId('sudoku-confirm-bar')).toHaveTextContent('Switch to Hard?')
    expect(hardBtn).toHaveAttribute('aria-pressed', 'false')

    // Escape cancels confirmation
    fireEvent.keyDown(window, { key: 'Escape' })
    expect(screen.queryByTestId('sudoku-confirm-bar')).not.toBeInTheDocument()

    // 2-tap on Hard confirms switch
    fireEvent.click(hardBtn)
    fireEvent.click(hardBtn)
    act(() => {
      vi.advanceTimersByTime(10)
    })
    expect(hardBtn).toHaveAttribute('aria-pressed', 'true')
    expect(getCell(0, 0).textContent).toBe('')
  })

  it('키보드 가드(Ctrl+N 차단, Mute 포커스 차단, Solved/Paused 중 차단)와 visibilitychange 타이머 일시정지가 동작한다', () => {
    renderReady()

    // Select (0,0)
    fireEvent.click(getCell(0, 0))

    // Ctrl+N / Meta+N / Alt+N must NEVER toggle Notes
    fireEvent.keyDown(window, { key: 'n', ctrlKey: true })
    fireEvent.keyDown(window, { key: 'n', metaKey: true })
    fireEvent.keyDown(window, { key: 'n', altKey: true })
    expect(screen.getByTestId('sudoku-notes-btn')).toHaveAttribute('aria-pressed', 'false')

    // External interactive focus guard: focusing Mute button blocks digits & N from leaking to board
    const muteBtn = screen.getByRole('button', { name: /mute sound/i })
    muteBtn.focus()
    fireEvent.keyDown(muteBtn, { key: '5' })
    fireEvent.keyDown(muteBtn, { key: 'n' })
    expect(getCell(0, 0).textContent).toBe('')
    expect(screen.getByTestId('sudoku-notes-btn')).toHaveAttribute('aria-pressed', 'false')

    // Timer ticks while visible
    act(() => {
      vi.advanceTimersByTime(2100)
    })
    expect(screen.getByTestId('time')).toHaveTextContent('00:02')

    // visibilitychange → document.hidden=true auto-pauses and freezes timer + hides board with curtain
    Object.defineProperty(document, 'hidden', { configurable: true, value: true })
    act(() => {
      document.dispatchEvent(new Event('visibilitychange'))
    })
    expect(screen.getByTestId('sudoku-pause-curtain')).toBeInTheDocument()
    // All gridcells have tabIndex=-1 while paused
    const pausedTabbables = screen.getAllByRole('gridcell').filter((c) => c.getAttribute('tabindex') === '0')
    expect(pausedTabbables).toHaveLength(0)

    // Keyboard input blocked while paused; time does NOT advance
    fireEvent.keyDown(window, { key: '5' })
    expect(getCell(0, 0).textContent).toBe('')
    act(() => {
      vi.advanceTimersByTime(5000)
    })
    expect(screen.getByTestId('time')).toHaveTextContent('00:02')

    // Resume via button — verify timer was NOT double-accumulated on visibilitychange!
    Object.defineProperty(document, 'hidden', { configurable: true, value: false })
    fireEvent.click(screen.getByTestId('sudoku-resume-btn'))
    expect(screen.queryByTestId('sudoku-pause-curtain')).not.toBeInTheDocument()
    act(() => {
      vi.advanceTimersByTime(300)
    })
    expect(screen.getByTestId('time')).toHaveTextContent('00:02')
    act(() => {
      vi.advanceTimersByTime(1000)
    })
    expect(screen.getByTestId('time')).toHaveTextContent('00:03')

    // Non-primary pointerDown on a cell must be ignored
    fireEvent.pointerDown(getCell(0, 5), { isPrimary: false, button: 0, pointerType: 'touch' })
    expect(getCell(0, 5)).toHaveAttribute('aria-selected', 'false')
  })

  it('완주 시 best:sudoku/stats:sudoku 저장, Flawless/New best 배지, 500ms compat-click 가드, 다음 난이도 승격 CTA, Solved 뒤 키보드 차단을 검증한다', () => {
    renderReady(makeOneLeftGame)

    act(() => {
      vi.advanceTimersByTime(3100)
    })

    // Use Hint or enter 5 at (0,0) to solve
    fireEvent.click(screen.getByTestId('sudoku-hint-btn'))

    // Solved overlay appears with Flawless + New best badges and Try Medium CTA
    const overlay = screen.getByTestId('you-win')
    expect(overlay).toBeInTheDocument()
    expect(screen.getByTestId('sudoku-flawless-badge')).toHaveTextContent('Flawless · 0 mistakes')
    expect(screen.getByTestId('sudoku-new-best-badge')).toHaveTextContent('New best!')
    expect(screen.getByTestId('sudoku-next-difficulty-btn')).toHaveTextContent('Try Medium')

    // Storage persisted under unchanged keys & format
    expect(JSON.parse(localStorage.getItem(STORAGE_KEY) ?? '{}')).toEqual({ easy: 3 })
    expect(JSON.parse(localStorage.getItem(statsKey('sudoku')) ?? '{}')).toEqual({ plays: 1, wins: 1 })

    // All cells have tabIndex=-1 while Solved overlay is open
    const solvedTabbables = screen.getAllByRole('gridcell').filter((c) => c.getAttribute('tabindex') === '0')
    expect(solvedTabbables).toHaveLength(0)

    // Keyboard shortcuts behind Solved overlay must NOT toggle Notes
    fireEvent.keyDown(window, { key: 'n' })
    expect(screen.getByTestId('sudoku-notes-btn')).toHaveAttribute('aria-pressed', 'false')

    // 500ms compat-click guard: clicking Try Medium immediately (<500ms) is ignored
    fireEvent.click(screen.getByTestId('sudoku-next-difficulty-btn'))
    expect(screen.getByTestId('you-win')).toBeInTheDocument()

    // After 500ms, clicking Try Medium advances to Medium!
    act(() => {
      vi.advanceTimersByTime(POINTER_COMPAT_CLICK_MS + 10)
    })
    fireEvent.click(screen.getByTestId('sudoku-next-difficulty-btn'))
    act(() => {
      vi.advanceTimersByTime(10)
    })
    expect(screen.queryByTestId('you-win')).not.toBeInTheDocument()
    expect(screen.getByRole('button', { name: 'Medium' })).toHaveAttribute('aria-pressed', 'true')
  })

  it('블라인드 폴리시: 데스크톱 중복 단축키 제거·Notes 넉넉한 폭·선택 셀 메모 패딩 분리·비활성 버튼 시각 통일을 검증한다', () => {
    renderReady(makeOneLeftGame)

    // 1) Bottom hint is mobile-only (sm:hidden, zero Click/Space); desktop shortcuts live in single card (hidden sm:block, zero Tap)
    const mobileHint = screen.getByTestId('sudoku-mobile-hint')
    expect(mobileHint.className).toContain('sm:hidden')
    expect(mobileHint.textContent ?? '').not.toMatch(/click|space/i)
    const shortcutsCard = screen.getByTestId('sudoku-shortcuts-card')
    expect(shortcutsCard.className).toContain('hidden')
    expect(shortcutsCard.className).toContain('sm:block')
    expect(shortcutsCard.textContent ?? '').not.toMatch(/\btap\b/i)

    // 2) Action toolbar allocates wider column to Notes and prevents wrapping
    const toolbar = screen.getByRole('group', { name: 'Board tools' })
    expect(toolbar.className).toContain('minmax(0,1.5fr)')
    const notesBtn = screen.getByTestId('sudoku-notes-btn')
    expect(notesBtn.className).toContain('whitespace-nowrap')
    expect(notesBtn.className).toContain('px-2.5')

    // 3) Selected cell candidate notes have generous inset padding separated from 2px inset ring
    fireEvent.click(notesBtn)
    expect(shortcutsCard.textContent ?? '').toContain('Notes ON')
    expect(shortcutsCard.textContent ?? '').not.toMatch(/\btap\b/i)
    fireEvent.click(getCell(0, 0))
    fireEvent.keyDown(window, { key: '1' })
    fireEvent.keyDown(window, { key: '2' })
    fireEvent.keyDown(window, { key: '3' })
    fireEvent.click(screen.getByTestId('numpad-5'))
    const notesGrid = getCell(0, 0).querySelector('[data-testid="cell-notes"]')
    expect(notesGrid).not.toBeNull()
    expect(notesGrid?.className).toContain('box-border')
    expect(notesGrid?.className).toContain('p-[4px]')
    expect(notesGrid?.className).toContain('sm:p-[5px]')
    expect(notesGrid?.className).toContain('leading-none')
    expect(getCell(0, 0).style.boxShadow).toContain('inset 0 0 0 2px')
    expect(getCell(0, 0).style.boxShadow).toContain('0 0 0 1px')

    // 4) Solved state disables Pause, New, Undo, Notes, Hint, Erase with unified disabled tokens (including Notes badge)
    fireEvent.click(notesBtn) // exit notes
    fireEvent.click(screen.getByTestId('sudoku-hint-btn')) // solves puzzle
    expect(screen.getByTestId('you-win')).toBeInTheDocument()
    expect(screen.getByTestId('sudoku-pause-btn')).toBeDisabled()
    expect(screen.getByRole('button', { name: 'New' })).toBeDisabled()
    expect(screen.getByTestId('sudoku-undo-btn')).toBeDisabled()
    expect(screen.getByTestId('sudoku-notes-btn')).toBeDisabled()
    expect(screen.getByTestId('sudoku-hint-btn')).toBeDisabled()
    expect(screen.getByTestId('sudoku-erase-btn')).toBeDisabled()

    // Check unified disabled badge & button inline color tokens
    const badgeStyle = screen.getByTestId('notes-state-badge').style
    expect(badgeStyle.backgroundColor).toBeTruthy()
    expect(screen.getByTestId('sudoku-undo-btn').style.backgroundColor).toBe(
      screen.getByTestId('sudoku-notes-btn').style.backgroundColor,
    )
    expect(screen.getByTestId('sudoku-hint-btn').style.backgroundColor).toBe(
      screen.getByTestId('sudoku-erase-btn').style.backgroundColor,
    )
    expect(SUDOKU_COLORS.btnDisabledBg).toBe('#efe6d4')
  })
})
