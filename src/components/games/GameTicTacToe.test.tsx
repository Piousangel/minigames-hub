import { act, fireEvent, render, screen } from '@testing-library/react'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { RESULT_DELAY_MS, TTT_COLORS } from '@/lib/games/tictactoe/garden'

const playSpy = vi.fn()
const warmSpy = vi.fn()
let reducedFlag = false

vi.mock('@/lib/sound/useGameSound', () => ({
  useGameSound: () => ({
    play: playSpy,
    muted: false,
    toggleMuted: vi.fn(),
    warm: warmSpy,
  }),
}))

vi.mock('@/lib/useReducedMotion', () => ({
  useReducedMotion: () => ({
    reduced: reducedFlag,
    reducedRef: { current: reducedFlag },
  }),
}))

vi.mock('@/lib/hit', () => ({
  sendHit: vi.fn(),
}))

import { GameTicTacToe } from './GameTicTacToe'

function cells() {
  return screen.getAllByTestId('ttt-cell')
}

function clickCell(idx: number) {
  fireEvent.click(cells()[idx])
}

/** Hard AI (deterministic bestMove) vs optimal player sequence -> 9-ply Draw:
 * X:0 -> O:4 -> X:8 -> O:1 -> X:7 -> O:6 -> X:2 -> O:5 -> X:3 (draw) */
function playHardDraw() {
  for (const idx of [0, 8, 7, 2, 3]) {
    clickCell(idx)
    act(() => {
      vi.advanceTimersByTime(500)
    })
  }
}

/** Hard AI vs losing player sequence -> O wins diagonal 0,4,8:
 * X:1 -> O:0 -> X:2 -> O:4 -> X:5 -> O:8 */
function playHardLose() {
  for (const idx of [1, 2, 5]) {
    clickCell(idx)
    act(() => {
      vi.advanceTimersByTime(500)
    })
  }
}

/** Easy AI with Math.random = 0 picks first empty cell each turn:
 * X:6 -> O:0 -> X:7 -> O:1 -> X:8 (X wins bottom row 6,7,8) */
function playEasyWin() {
  fireEvent.click(screen.getByRole('button', { name: /easy/i }))
  for (const idx of [6, 7, 8]) {
    clickCell(idx)
    act(() => {
      vi.advanceTimersByTime(500)
    })
  }
}

describe('GameTicTacToe — 호환 회귀 (초기 렌더·착수·AI 응수·승/무/패·저장 형식 보존)', () => {
  const origRandom = Math.random

  beforeEach(() => {
    vi.useFakeTimers()
    localStorage.clear()
    playSpy.mockClear()
    warmSpy.mockClear()
    reducedFlag = false
    Math.random = () => 0
    if (typeof globalThis.ResizeObserver === 'undefined') {
      globalThis.ResizeObserver = class {
        observe() {}
        unobserve() {}
        disconnect() {}
      } as unknown as typeof ResizeObserver
    }
  })

  afterEach(() => {
    Math.random = origRandom
    vi.useRealTimers()
  })

  it('초기 렌더 시 9칸 보드와 기본 Hard 난이도를 표시하고 착수 후 AI가 응수한다', () => {
    render(<GameTicTacToe storageKey="best:tic-tac-toe" />)
    expect(screen.getByTestId('ttt-board')).toBeInTheDocument()
    expect(cells()).toHaveLength(9)
    expect(screen.getByRole('button', { name: /hard/i })).toHaveAttribute('aria-pressed', 'true')
    expect(screen.getByRole('button', { name: /easy/i })).toHaveAttribute('aria-pressed', 'false')

    clickCell(0)
    expect(cells()[0]).toHaveTextContent('X')
    // AI delay(420ms) 전에는 O 미배치
    expect(cells()[4]).toHaveTextContent('')
    act(() => {
      vi.advanceTimersByTime(420)
    })
    // Hard AI 결정적 첫 응수: X:0 -> O:4
    expect(cells()[4]).toHaveTextContent('O')
  })

  it('Easy 승리 시 best:tic-tac-toe {wins,losses,draws} 및 stats:tic-tac-toe를 보존하고 새 저장 키를 추가하지 않는다', () => {
    localStorage.setItem('best:tic-tac-toe', JSON.stringify({ wins: 2, losses: 1, draws: 3 }))
    render(<GameTicTacToe storageKey="best:tic-tac-toe" />)
    expect(screen.getByTestId('wins')).toHaveTextContent('2')

    playEasyWin()
    act(() => {
      vi.advanceTimersByTime(1200)
    })
    expect(screen.getByTestId('you-win')).toBeInTheDocument()
    expect(JSON.parse(localStorage.getItem('best:tic-tac-toe')!)).toEqual({ wins: 3, losses: 1, draws: 3 })
    expect(JSON.parse(localStorage.getItem('stats:tic-tac-toe')!)).toEqual({ plays: 1, wins: 1 })
    expect(Object.keys(localStorage).sort()).toEqual(['best:tic-tac-toe', 'stats:tic-tac-toe'])
  })

  it('Hard 무승부·패배 종료 시 기존 저장 형식과 오버레이 testId(draw·you-lose)를 유지한다', () => {
    render(<GameTicTacToe storageKey="best:tic-tac-toe" />)
    playHardDraw()
    act(() => {
      vi.advanceTimersByTime(1200)
    })
    expect(screen.getByTestId('draw')).toBeInTheDocument()
    expect(JSON.parse(localStorage.getItem('best:tic-tac-toe')!)).toEqual({ wins: 0, losses: 0, draws: 1 })

    fireEvent.click(screen.getByRole('button', { name: 'Play again' }))
    playHardLose()
    act(() => {
      vi.advanceTimersByTime(1200)
    })
    expect(screen.getByTestId('you-lose')).toBeInTheDocument()
    expect(JSON.parse(localStorage.getItem('best:tic-tac-toe')!)).toEqual({ wins: 0, losses: 1, draws: 1 })
    expect(Object.keys(localStorage).sort()).toEqual(['best:tic-tac-toe', 'stats:tic-tac-toe'])
  })

  it('prefers-reduced-motion에서는 AI가 지연 없이 즉시 응수한다', () => {
    reducedFlag = true
    render(<GameTicTacToe storageKey="best:tic-tac-toe" />)
    clickCell(0)
    expect(cells()[0]).toHaveTextContent('X')
    expect(cells()[4]).toHaveTextContent('O')
  })
})

describe('GameTicTacToe — 정원 리마스터 Ha·Hb·Hc', () => {
  const origRandom = Math.random

  beforeEach(() => {
    vi.useFakeTimers()
    localStorage.clear()
    playSpy.mockClear()
    warmSpy.mockClear()
    reducedFlag = false
    Math.random = () => 0
    if (typeof globalThis.ResizeObserver === 'undefined') {
      globalThis.ResizeObserver = class {
        observe() {}
        unobserve() {}
        disconnect() {}
      } as unknown as typeof ResizeObserver
    }
  })

  afterEach(() => {
    Math.random = origRandom
    vi.useRealTimers()
  })

  it('[Ha] 손그림 SVG X/O 기물, 직전 수 하이라이트, 실시간 턴 배지, Draws 복수 라벨을 표시한다', () => {
    render(<GameTicTacToe storageKey="best:tic-tac-toe" />)
    const statsBox = screen.getByTestId('game-shell-stats')
    expect(statsBox).toHaveTextContent('Wins')
    expect(statsBox).toHaveTextContent('Losses')
    expect(statsBox).toHaveTextContent('Draws')
    expect(screen.getByTestId('ttt-turn-status')).toHaveTextContent('Your turn')

    clickCell(0)
    expect(cells()[0].querySelector('svg[data-ttt-glyph="X"]')).not.toBeNull()
    expect(cells()[0]).toHaveAttribute('data-last-move', 'true')
    expect(screen.getByTestId('ttt-turn-status')).toHaveTextContent('Thinking…')
    expect(screen.getByTestId('ttt-hint-text')).toHaveTextContent('Computer (O) is thinking…')

    act(() => {
      vi.advanceTimersByTime(420)
    })
    expect(cells()[4].querySelector('svg[data-ttt-glyph="O"]')).not.toBeNull()
    expect(cells()[0]).not.toHaveAttribute('data-last-move')
    expect(cells()[4]).toHaveAttribute('data-last-move', 'true')
    expect(screen.getByTestId('ttt-turn-status')).toHaveTextContent('Your turn')
  })

  it('[Hb] 1줄 컴팩트 헤더·분리된 ≥44px 난이도 토글·9칸 눌림 피드백 클래스를 갖춘다', () => {
    render(<GameTicTacToe storageKey="best:tic-tac-toe" />)
    expect(screen.getByTestId('game-shell-header')).toHaveClass('flex-nowrap')
    const newGameBtn = screen.getByRole('button', { name: 'New Game' })
    expect(newGameBtn.className).toContain('whitespace-nowrap')

    // 난이도 토글이 헤더 스탯 밖 보드 상단에 분리되고 ≥44px(min-h-11) + 피드백 클래스를 갖는다
    const statsBox = screen.getByTestId('game-shell-stats')
    const easyBtn = screen.getByRole('button', { name: /easy/i })
    const hardBtn = screen.getByRole('button', { name: /hard/i })
    expect(statsBox.contains(easyBtn)).toBe(false)
    expect(statsBox.contains(hardBtn)).toBe(false)
    for (const btn of [easyBtn, hardBtn, ...cells()]) {
      expect(btn.className).toMatch(/active:|btn-press/)
    }
    expect(easyBtn.className).toContain('min-h-11')
    expect(hardBtn.className).toContain('min-h-11')
  })

  it('[Hb] UX #8: 진행 중 New Game/R/다른 난이도 전환은 2탭 확인, 이미 활성인 난이도 재탭은 무오작동', () => {
    render(<GameTicTacToe storageKey="best:tic-tac-toe" />)

    // 빈 보드에서 New Game은 확인 없이 즉시 동작
    fireEvent.click(screen.getByRole('button', { name: 'New Game' }))
    expect(screen.queryByTestId('ttt-reset-confirm')).toBeNull()

    // 1수 착수 + AI 응수 → 2마크 진행 중
    clickCell(0)
    act(() => {
      vi.advanceTimersByTime(420)
    })
    expect(cells()[0]).toHaveTextContent('X')
    expect(cells()[4]).toHaveTextContent('O')

    // 이미 선택된 Hard 재탭 → 보드 유지 & 확인 바 없음
    fireEvent.click(screen.getByRole('button', { name: /hard/i }))
    expect(screen.queryByTestId('ttt-reset-confirm')).toBeNull()
    expect(cells()[0]).toHaveTextContent('X')
    expect(cells()[4]).toHaveTextContent('O')

    // 다른 난이도(Easy) 탭 → 확인 바 노출, 보드 유지, Cancel로 취소
    fireEvent.click(screen.getByRole('button', { name: /easy/i }))
    expect(screen.getByTestId('ttt-reset-confirm')).toHaveTextContent('Switch to Easy?')
    expect(cells()[0]).toHaveTextContent('X')
    fireEvent.click(screen.getByRole('button', { name: 'Cancel' }))
    expect(screen.queryByTestId('ttt-reset-confirm')).toBeNull()
    expect(screen.getByRole('button', { name: /hard/i })).toHaveAttribute('aria-pressed', 'true')
    expect(cells()[0]).toHaveTextContent('X')

    // New Game 1탭 → 확인 바 노출, Escape로 취소, R로 재오픈 후 Confirm으로 리셋
    fireEvent.click(screen.getByRole('button', { name: 'New Game' }))
    expect(screen.getByTestId('ttt-reset-confirm')).toHaveTextContent('Reset this match?')
    fireEvent.keyDown(window, { key: 'Escape' })
    expect(screen.queryByTestId('ttt-reset-confirm')).toBeNull()
    expect(cells()[0]).toHaveTextContent('X')

    fireEvent.keyDown(window, { key: 'r' })
    expect(screen.getByTestId('ttt-reset-confirm')).toBeInTheDocument()
    fireEvent.click(screen.getByRole('button', { name: 'Confirm' }))
    expect(screen.queryByTestId('ttt-reset-confirm')).toBeNull()
    expect(cells()[0]).toHaveTextContent('')
    expect(cells()[4]).toHaveTextContent('')
  })

  it('[Hb] 키보드 1~9 및 화살표 이동+Enter 착수를 지원하고 헤더 버튼의 Enter는 가로채지 않는다', () => {
    render(<GameTicTacToe storageKey="best:tic-tac-toe" />)

    // 숫자 1 키 → 0번 칸 착수
    fireEvent.keyDown(window, { key: '1' })
    expect(cells()[0]).toHaveTextContent('X')
    act(() => {
      vi.advanceTimersByTime(420)
    })
    expect(cells()[4]).toHaveTextContent('O')

    // 화살표로 0 → 오른쪽(1) 포커스 이동 후 클릭/Enter
    fireEvent.keyDown(window, { key: 'ArrowRight' })
    expect(document.activeElement).toBe(cells()[1])

    // 헤더 New Game 버튼에 포커스 시 Enter 기본 동작 가로채지 않음
    const newGameBtn = screen.getByRole('button', { name: 'New Game' })
    newGameBtn.focus()
    const enterEv = new KeyboardEvent('keydown', { key: 'Enter', bubbles: true, cancelable: true })
    newGameBtn.dispatchEvent(enterEv)
    expect(enterEv.defaultPrevented).toBe(false)
  })

  it('[Hc] 승리 3목 스트라이크 감상 beat(800ms)·View board/Show result 복기·하단 안내 동기화·코칭을 제공한다', () => {
    render(<GameTicTacToe storageKey="best:tic-tac-toe" />)
    playEasyWin()

    // 1) 감상 beat 구간: SVG 스트라이크 라인은 즉시 렌더, 오버레이는 아직 미노출, 하단 문구에 버튼 지시/Tap a square 없음
    expect(screen.getByTestId('ttt-strike-line')).toBeInTheDocument()
    expect(screen.queryByTestId('you-win')).toBeNull()
    const beatHint = screen.getByTestId('ttt-hint-text').textContent ?? ''
    expect(beatHint).toContain('Three in a row! You win.')
    expect(beatHint).not.toMatch(/Play again|View board|Tap a square/i)

    // 2) RESULT_DELAY_MS + armGuard(250ms) 경과 후 cozy 오버레이·배지·코칭 노출
    act(() => {
      vi.advanceTimersByTime(RESULT_DELAY_MS + 300)
    })
    expect(screen.getByTestId('you-win')).toBeVisible()
    expect(screen.getByTestId('ttt-outcome-badge')).toHaveTextContent('3 in a row · Easy')
    expect(screen.getByTestId('ttt-next-goal')).toHaveTextContent(/Hard/i)
    expect(screen.getByTestId('ttt-hint-text')).toHaveTextContent('Select View board or press Escape to inspect, or Play again.')

    // 3) View board → 오버레이 숨김 + 인라인 복기 바(Show result / Play again) 노출
    fireEvent.click(screen.getByTestId('ttt-view-board'))
    expect(screen.getByTestId('ttt-review-bar')).toBeInTheDocument()
    expect(screen.getByTestId('ttt-show-result')).toBeInTheDocument()
    expect(screen.getByTestId('ttt-review-play-again')).toBeInTheDocument()
    expect(screen.getByTestId('ttt-hint-text')).toHaveTextContent('Reviewing final board — select Show result or Play again.')

    // 4) Show result → 오버레이 복귀
    fireEvent.click(screen.getByTestId('ttt-show-result'))
    expect(screen.queryByTestId('ttt-review-bar')).toBeNull()
    expect(screen.getByTestId('you-win')).toBeVisible()
  })

  it('[Ha/Hc] Hard 무승부는 중립·성취 배지로 구분되고 reduced-motion에서는 감상 beat 없이 즉시 표시된다', () => {
    reducedFlag = true
    render(<GameTicTacToe storageKey="best:tic-tac-toe" />)
    for (const idx of [0, 8, 7, 2, 3]) {
      clickCell(idx)
    }
    // reduced-motion: 타이머 진행 없이 즉시 draw 오버레이 노출
    expect(screen.getByTestId('draw')).toBeVisible()
    expect(screen.getByTestId('ttt-outcome-badge')).toHaveTextContent('Unbeatable Hard held · Draw')
    expect(screen.getByTestId('ttt-next-goal')).toHaveTextContent('Hold unbeatable Hard again, or switch to Easy for a win.')
    expect(screen.getByTestId('ttt-next-goal')).not.toHaveTextContent(/streak/i)
    expect(screen.queryByTestId('ttt-try-hard')).toBeNull()
    expect(screen.queryByTestId('ttt-strike-line')).toBeNull()
  })

  it('[Polish] Enter 착수 및 AI 420ms 턴 중 클릭·키보드 입력 차단이 정상 동작한다', () => {
    render(<GameTicTacToe storageKey="best:tic-tac-toe" />)

    // 초기 커서(4, 중앙)에서 Enter 키로 착수
    fireEvent.keyDown(window, { key: 'Enter' })
    expect(cells()[4]).toHaveTextContent('X')

    // AI 420ms 턴 진행 중 클릭·숫자키·Enter 입력은 모두 차단
    clickCell(0)
    fireEvent.keyDown(window, { key: '2' })
    fireEvent.keyDown(window, { key: 'Enter' })
    expect(cells()[0]).toHaveTextContent('')
    expect(cells()[1]).toHaveTextContent('')

    // 420ms 후 AI(O)가 정상 응수하고, O 직전 착수 점은 딥 틸 계열(cellLastCpuBorder)을 사용한다
    act(() => {
      vi.advanceTimersByTime(420)
    })
    const oCell = cells().find((el) => el.getAttribute('data-mark') === 'O')
    expect(oCell).toBeDefined()
    expect(oCell).toHaveAttribute('data-last-move', 'true')
    const dot = oCell!.querySelector('[data-testid="ttt-last-move-dot"]') as HTMLElement | null
    expect(dot).not.toBeNull()
    expect(dot!.style.backgroundColor).toBe('rgb(30, 90, 104)')
    expect(TTT_COLORS.cellLastCpuBorder).toBe('#1e5a68')
  })

  it('[Polish L1] 빈 셀은 인라인 backgroundColor를 두지 않아 CSS :hover 색을 덮어쓰지 않는다', () => {
    render(<GameTicTacToe storageKey="best:tic-tac-toe" />)
    expect(cells()[0].style.backgroundColor).toBe('')
    clickCell(0)
    expect(cells()[0].style.backgroundColor).not.toBe('')
    expect(cells()[1].style.backgroundColor).toBe('')
  })

  it('[Polish] Easy 승리 모달의 Try Hard 원탭 CTA가 난이도를 Hard로 전환하고 새 라운드를 시작한다', () => {
    render(<GameTicTacToe storageKey="best:tic-tac-toe" />)
    playEasyWin()
    act(() => {
      vi.advanceTimersByTime(RESULT_DELAY_MS + 300)
    })

    const tryHardBtn = screen.getByTestId('ttt-try-hard')
    expect(tryHardBtn).toBeVisible()
    expect(tryHardBtn).toHaveTextContent('Try Hard')

    fireEvent.click(tryHardBtn)
    expect(screen.queryByTestId('you-win')).toBeNull()
    expect(screen.getByRole('button', { name: /hard/i })).toHaveAttribute('aria-pressed', 'true')
    expect(screen.getByRole('button', { name: /easy/i })).toHaveAttribute('aria-pressed', 'false')
    expect(cells().every((c) => c.getAttribute('data-empty') === 'true')).toBe(true)

    // 전환 후 실제 Hard AI(X:0 -> O:4)가 동작하는지 확인
    clickCell(0)
    act(() => {
      vi.advanceTimersByTime(420)
    })
    expect(cells()[4]).toHaveTextContent('O')
  })

  it('[Polish L2] AI 420ms 턴 중 확인 바가 열린 상태에서 AI가 승리해도 pendingAction을 즉시 초기화해 첫 Escape 1회로 View board가 열린다', () => {
    render(<GameTicTacToe storageKey="best:tic-tac-toe" />)
    // X:1 -> O:0 -> X:2 -> O:4 까지 진행
    for (const idx of [1, 2]) {
      clickCell(idx)
      act(() => {
        vi.advanceTimersByTime(500)
      })
    }
    // X:5 착수 직후(AI 420ms 대기 중) New Game으로 확인 바 오픈
    clickCell(5)
    fireEvent.click(screen.getByRole('button', { name: 'New Game' }))
    expect(screen.getByTestId('ttt-reset-confirm')).toBeInTheDocument()

    // AI가 O:8로 승리하며 종료 -> 확인 바 즉시 초기화
    act(() => {
      vi.advanceTimersByTime(500)
    })
    expect(screen.queryByTestId('ttt-reset-confirm')).toBeNull()

    // 감상 beat 경과 후 오버레이 노출
    act(() => {
      vi.advanceTimersByTime(RESULT_DELAY_MS + 300)
    })
    expect(screen.getByTestId('you-lose')).toBeVisible()

    // 첫 Escape 1회만으로 즉시 View board(복기 바) 진입
    fireEvent.keyDown(window, { key: 'Escape' })
    expect(screen.getByTestId('ttt-review-bar')).toBeInTheDocument()
  })

  it('[Polish L3] 결과 오버레이가 열린 상태에서 화살표·1-9 키가 뒤쪽 보드 셀로 포커스를 이동시키지 않는다', () => {
    render(<GameTicTacToe storageKey="best:tic-tac-toe" />)
    playEasyWin()
    act(() => {
      vi.advanceTimersByTime(RESULT_DELAY_MS + 300)
    })
    expect(screen.getByTestId('you-win')).toBeVisible()

    const playAgainBtn = screen.getByRole('button', { name: 'Play again' })
    playAgainBtn.focus()
    expect(document.activeElement).toBe(playAgainBtn)

    for (const key of ['ArrowUp', 'ArrowDown', 'ArrowLeft', 'ArrowRight', '1', '5', '9']) {
      fireEvent.keyDown(window, { key })
      expect(document.activeElement).toBe(playAgainBtn)
    }
    // Escape는 여전히 View board로 정상 동작
    fireEvent.keyDown(window, { key: 'Escape' })
    expect(screen.getByTestId('ttt-review-bar')).toBeInTheDocument()
  })
})
