import { act, fireEvent, render, screen } from '@testing-library/react'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { applyMove, bestMove, createGame, legalMoves, parseSquare, type Difficulty, type State } from '@/lib/games/chess/engine'
import { loadStats } from '@/lib/gameStats'
import { CHESS_FEEL } from './chessFeel'
import { GameChess } from './GameChess'

// 카드 777 — 실제 컴포넌트로 '그럴듯하지만 틀린 결과'를 떨어뜨린다:
// ① 결과 창이 메이트 순간(0ms)에 판을 덮음 ② 승수 기록이 창을 기다림(연출 중 떠나면 기록이 사라짐)
// ③ 지연 중 새 게임·되돌리기를 했는데 예약된 창이 새 판에 뜸 ④ 연출이 컴퓨터 수 선택·생각 시간을 바꿈
// ⑤ 말이 순간이동(미끄러짐·잡기 그림 0) ⑥ 움직임 줄이기인데 움직임이 돌거나, 반대로 표시(마지막 수·체크)까지 사라짐.

const KEY = 'best:chess'
const sound = { play: vi.fn(), warm: vi.fn() }
vi.mock('@/lib/sound/useGameSound', () => ({
  useGameSound: () => ({ play: sound.play, warm: sound.warm, muted: false, toggleMuted: () => {} }),
}))

const realMatchMedia = window.matchMedia
const setReduced = (reduce: boolean) => {
  window.matchMedia = (query: string) =>
    ({ matches: reduce && query.includes('reduce'), media: query, onchange: null, addListener: () => {}, removeListener: () => {}, addEventListener: () => {}, removeEventListener: () => {}, dispatchEvent: () => false }) as MediaQueryList
}

beforeEach(() => {
  localStorage.clear()
  sound.play.mockClear()
  sound.warm.mockClear()
  vi.useFakeTimers()
  setReduced(false)
})
afterEach(() => {
  vi.useRealTimers()
  vi.restoreAllMocks()
  window.matchMedia = realMatchMedia
})

const cell = (name: string) => {
  const el = document.querySelector<HTMLButtonElement>(`[role="gridcell"][data-square="${name}"]`)
  if (!el) throw new Error(`Missing gridcell ${name}`)
  return el
}
const btn = (name: string | RegExp) => {
  const match = (s: string) => (typeof name === 'string' ? s === name : name.test(s))
  const el = Array.from(document.querySelectorAll<HTMLButtonElement>('button')).find(
    (b) => match((b.getAttribute('aria-label') ?? '').trim()) || match((b.textContent ?? '').trim()),
  )
  if (!el) throw new Error(`Missing button ${String(name)}`)
  return el
}
const tap = (name: string) => act(() => void fireEvent.click(cell(name)))
const move = (a: string, b: string) => {
  tap(a)
  tap(b)
}
const wait = (ms: number) => act(() => void vi.advanceTimersByTime(ms))
const pieceSpan = (name: string) => cell(name).querySelector('svg[data-piece]')!.parentElement!
const overlays = () => document.querySelectorAll('[data-testid^="chess-result"]')
const twoPlayer = () => fireEvent.click(btn('2 Player'))
/** 2인 판에서 가장 빠른 메이트(흑 퀸 h4) */
const foolsMate = () => {
  move('f2', 'f3')
  move('e7', 'e5')
  move('g2', 'g4')
  move('d8', 'h4')
}
/** 2인 판에서 가장 빠른 스테일메이트(Sam Loyd 10수) */
const fastestStalemate = () => {
  const plies: [string, string][] = [
    ['e2', 'e3'], ['a7', 'a5'],
    ['d1', 'h5'], ['a8', 'a6'],
    ['h5', 'a5'], ['h7', 'h5'],
    ['h2', 'h4'], ['a6', 'h6'],
    ['a5', 'c7'], ['f7', 'f6'],
    ['c7', 'd7'], ['e8', 'f7'],
    ['d7', 'b7'], ['d8', 'd3'],
    ['b7', 'b8'], ['d3', 'h7'],
    ['b8', 'c8'], ['f7', 'g6'],
    ['c8', 'e6'],
  ]
  for (const [a, b] of plies) move(a, b)
}

/** 엔진만으로 같은 수순을 둔 판 — 컴포넌트가 보여 주는 판과 같아야 한다 */
function engineLine(line: [string, string][], difficulty: Difficulty | null, rng: () => number): State {
  let s = createGame()
  for (const [a, b] of line) {
    const m = legalMoves(s).find((x) => x.from === parseSquare(a) && x.to === parseSquare(b))!
    s = applyMove(s, m)
    if (difficulty) s = applyMove(s, bestMove(s, difficulty, rng)!)
  }
  return s
}
const PIECE = ['', 'pawn', 'knight', 'bishop', 'rook', 'queen', 'king']
function expectBoard(s: State) {
  for (let r = 0; r < 8; r++)
    for (let f = 0; f < 8; f++) {
      const sq = r * 16 + f
      const code = s.board[sq]
      const want = code === 0 ? 'empty' : `${code > 0 ? 'white' : 'black'} ${PIECE[Math.abs(code)]}`
      expect(cell('abcdefgh'[f] + (r + 1)).getAttribute('aria-label')).toMatch(new RegExp(`^[a-h][1-8], ${want}`))
    }
}

describe('결과 창은 메이트 장면 뒤에(카드 777 D4)', () => {
  it('2인 메이트: 로컬 스코어·상태 줄은 바로, best:chess 미오염, 창은 1000ms(1ms 전 없음), 그 사이 왕이 쓰러지고 메이트 말이 빛난다', () => {
    render(<GameChess storageKey={KEY} />)
    twoPlayer()
    foolsMate()
    expect(overlays()).toHaveLength(0)
    expect(localStorage.getItem(KEY)).toBeNull() // 2인 로컬 대전은 best:chess를 오염시키지 않는다
    expect(screen.getByTestId('chess-2p-score')).toHaveTextContent('0–1')
    expect(screen.getByTestId('chess-status')).toHaveTextContent('Checkmate — Black wins.')
    expect(cell('e1').querySelector('[data-mark="mate"]')).not.toBeNull()
    expect(pieceSpan('e1').className).toContain('cfx-fall')
    expect(cell('h4').querySelector('[data-mark="mate-glow"]')).not.toBeNull()
    expect(sound.play).toHaveBeenLastCalledWith('win')
    wait(CHESS_FEEL.resultDelayMs - 1)
    expect(overlays()).toHaveLength(0)
    wait(1)
    expect(screen.getByTestId('chess-result-win')).toHaveTextContent('Black wins.')
  })

  it('지연 중 New Game: 예약된 창이 새 판에 뜨지 않고, 새 판에서 바로 둘 수 있다', () => {
    render(<GameChess storageKey={KEY} />)
    twoPlayer()
    foolsMate()
    wait(500)
    fireEvent.click(btn('New'))
    wait(5000)
    expect(overlays()).toHaveLength(0)
    move('e2', 'e4')
    expect(cell('e4').getAttribute('aria-label')).toMatch(/white pawn/)
    expect(localStorage.getItem(KEY)).toBeNull()
  })

  it('체크메이트 후 Undo 차단: 지연 중·오버레이 표시 중 Undo 버튼 비활성 + U 단축키 무효(무한 승수 파밍 차단)', () => {
    render(<GameChess storageKey={KEY} />)
    twoPlayer()
    foolsMate()
    wait(300)
    const undoBtn = screen.getByTestId('chess-undo-btn')
    expect(undoBtn).toBeDisabled()
    fireEvent.click(undoBtn)
    fireEvent.keyDown(window, { key: 'u' })
    wait(CHESS_FEEL.resultDelayMs)
    expect(screen.getByTestId('chess-result-win')).toBeInTheDocument()
    fireEvent.keyDown(window, { key: 'u' })
    expect(screen.getByTestId('chess-result-win')).toBeInTheDocument()
  })

  it('vs CPU 승리(쉬움, 진단 수순): 창 제목 아래 "You win.", 1000ms 뒤', () => {
    vi.spyOn(Math, 'random').mockReturnValue(0.99)
    render(<GameChess storageKey={KEY} />)
    fireEvent.click(btn(/^easy$/i))
    for (const [a, b] of [['e2', 'e4'], ['f1', 'c4'], ['d1', 'h5']] as const) {
      move(a, b)
      wait(400)
    }
    move('h5', 'f7')
    wait(CHESS_FEEL.resultDelayMs - 1)
    expect(overlays()).toHaveLength(0)
    wait(1)
    expect(screen.getByTestId('chess-result-win')).toHaveTextContent('You win.')
    expect(localStorage.getItem(KEY)).toBe('1')
  })

  it('vs CPU 패배(보통, 진단 수순): 컴퓨터가 380ms 생각 뒤 메이트, 창은 그 뒤 1000ms', () => {
    vi.spyOn(Math, 'random').mockReturnValue(0.99)
    render(<GameChess storageKey={KEY} />)
    const line: [string, string][] = [['g2', 'g4'], ['b1', 'c3'], ['f2', 'f4'], ['a1', 'b1'], ['c3', 'b5']]
    for (const [a, b] of line.slice(0, -1)) {
      move(a, b)
      wait(400)
    }
    move('c3', 'b5')
    wait(380)
    expect(screen.getByTestId('chess-status')).toHaveTextContent('Checkmate — Black wins.')
    expect(cell('h4').getAttribute('aria-label')).toMatch(/black queen/)
    expect(overlays()).toHaveLength(0)
    wait(CHESS_FEEL.resultDelayMs - 1)
    expect(overlays()).toHaveLength(0)
    wait(1)
    expect(screen.getByTestId('chess-result-lose')).toHaveTextContent('The computer wins.')
    expect(localStorage.getItem(KEY)).toBeNull() // 진 판은 승수 0 그대로
  })

  it('지연 중 언마운트: 예약된 타이머가 남지 않는다', () => {
    const { unmount } = render(<GameChess storageKey={KEY} />)
    wait(600) // idle warm 타이머 정리
    const base = vi.getTimerCount()
    twoPlayer()
    foolsMate()
    wait(300)
    expect(vi.getTimerCount()).toBeGreaterThan(base)
    unmount()
    expect(vi.getTimerCount()).toBe(base)
  })

  it('스테일메이트(비김): 중립 draw 창이 1000ms 뒤에 뜨고, 2P는 best:chess·stats:chess 미오염 + 중립 사운드', () => {
    render(<GameChess storageKey={KEY} />)
    twoPlayer()
    fastestStalemate()
    expect(overlays()).toHaveLength(0)
    expect(screen.getByTestId('chess-status')).toHaveTextContent('Stalemate — the game is a draw.')
    expect(localStorage.getItem(KEY)).toBeNull()
    expect(loadStats('chess')).toMatchObject({ plays: 0, wins: 0 })
    expect(sound.play).toHaveBeenLastCalledWith('flip')
    wait(CHESS_FEEL.resultDelayMs - 1)
    expect(overlays()).toHaveLength(0)
    wait(1)
    const draw = screen.getByTestId('chess-result-draw')
    expect(draw).toHaveTextContent('Stalemate')
    expect(draw).toHaveTextContent('The game is a draw.')
    expect(screen.queryByTestId('chess-result-win')).toBeNull()
    expect(screen.queryByTestId('chess-result-lose')).toBeNull()
  })

  it('keepSeat: 결과 상자(440px)가 판(358px)보다 커도 판 열 최소 높이를 늘리지 않는다', () => {
    const offParent = Object.getOwnPropertyDescriptor(HTMLElement.prototype, 'offsetParent')!
    Object.defineProperty(HTMLElement.prototype, 'offsetParent', {
      configurable: true,
      get(this: HTMLElement) {
        return this.parentElement?.closest('.chess-board-col') ?? null
      },
    })
    vi.spyOn(HTMLElement.prototype, 'offsetHeight', 'get').mockImplementation(function (this: HTMLElement) {
      return this.hasAttribute('data-overlay-panel') ? 440 : 0
    })
    vi.spyOn(Element.prototype, 'clientHeight', 'get').mockImplementation(function (this: Element) {
      return this.getAttribute('role') === 'alertdialog' ? 358 : 0
    })
    try {
      render(<GameChess storageKey={KEY} />)
      twoPlayer()
      foolsMate()
      wait(CHESS_FEEL.resultDelayMs)
      const col = screen.getByTestId('chess-board').closest('.chess-board-col') as HTMLElement
      expect(screen.getByTestId('chess-result-win')).toBeInTheDocument()
      expect(col.style.minHeight).toBe('')
    } finally {
      Object.defineProperty(HTMLElement.prototype, 'offsetParent', offParent)
    }
  })
})

describe('컴퓨터 수는 예전과 같다(연출이 선택·시간을 바꾸지 않음)', () => {
  for (const difficulty of ['easy', 'medium', 'hard'] as const) {
    it(`${difficulty}: 같은 입력(Math.random 고정)이면 엔진 bestMove와 같은 수, 380ms 전엔 두지 않는다`, () => {
      vi.spyOn(Math, 'random').mockReturnValue(0.37)
      render(<GameChess storageKey={KEY} />)
      fireEvent.click(btn(new RegExp(`^${difficulty}$`, 'i')))
      const line: [string, string][] = [['e2', 'e4'], ['g1', 'f3']]
      move(...line[0])
      wait(379)
      expectBoard(engineLine([line[0]], null, () => 0.37))
      wait(1)
      expectBoard(engineLine([line[0]], difficulty, () => 0.37))
      move(...line[1])
      wait(380)
      expectBoard(engineLine(line, difficulty, () => 0.37))
    })
  }
})

describe('말이 움직인다(카드 777 D3)', () => {
  it('내 수와 컴퓨터 수 모두 도착 칸 말이 출발 칸에서 미끄러져 온다', () => {
    vi.spyOn(Math, 'random').mockReturnValue(0.99)
    render(<GameChess storageKey={KEY} />)
    move('e2', 'e4')
    const mine = pieceSpan('e4')
    expect(mine.className).toContain('cfx-slide')
    expect(mine.style.getPropertyValue('--dx')).toBe('0%')
    expect(mine.style.getPropertyValue('--dy')).toBe('200%')
    expect(sound.play).toHaveBeenLastCalledWith('move')
    wait(380)
    const slid = document.querySelectorAll('.cfx-slide')
    expect(slid).toHaveLength(1)
    expect(slid[0].closest('[data-last-move="to"]')).not.toBeNull()
    expect(slid[0].querySelector('svg')!.getAttribute('data-color')).toBe('black')
    expect(pieceSpan('e4').className).not.toContain('cfx-slide')
  })

  it('잡기: 잡힌 말이 그 칸에서 작아지며 사라지고, 잡은 쪽 줄에 들어온다 + eat 소리', () => {
    render(<GameChess storageKey={KEY} />)
    twoPlayer()
    move('e2', 'e4')
    move('d7', 'd5')
    move('e4', 'd5')
    const ghost = cell('d5').querySelector('.cfx-taken svg')!
    expect(ghost.getAttribute('data-piece')).toBe('pawn')
    expect(ghost.getAttribute('data-color')).toBe('black')
    expect(document.querySelector('[data-captured="black"] .cfx-pop svg')).not.toBeNull()
    expect(sound.play).toHaveBeenLastCalledWith('eat')
  })

  it('앙파상: 잡힌 폰은 도착 칸이 아니라 지나간 칸에서 사라진다', () => {
    render(<GameChess storageKey={KEY} />)
    twoPlayer()
    move('e2', 'e4')
    move('a7', 'a6')
    move('e4', 'e5')
    move('d7', 'd5')
    move('e5', 'd6')
    expect(cell('d5').querySelector('.cfx-taken')).not.toBeNull()
    expect(cell('d6').querySelector('.cfx-taken')).toBeNull()
    expect(cell('d5').getAttribute('aria-label')).toMatch(/empty/)
  })

  it('캐슬링: 왕과 룩이 함께 미끄러진다 + flip 소리', () => {
    render(<GameChess storageKey={KEY} />)
    twoPlayer()
    for (const [a, b] of [['e2', 'e4'], ['e7', 'e5'], ['g1', 'f3'], ['b8', 'c6'], ['f1', 'c4'], ['g8', 'f6']] as const) move(a, b)
    move('e1', 'g1')
    expect(pieceSpan('g1').className).toContain('cfx-slide')
    expect(pieceSpan('f1').className).toContain('cfx-slide')
    expect(pieceSpan('f1').style.getPropertyValue('--dx')).toBe('200%') // h1 → f1
    expect(sound.play).toHaveBeenLastCalledWith('flip')
  })

  it('체크: 왕 칸 톱니 별이 두 번 맥박친다 + flag 소리', () => {
    render(<GameChess storageKey={KEY} />)
    twoPlayer()
    move('e2', 'e4')
    move('f7', 'f6')
    move('d1', 'h5')
    const star = cell('e8').querySelector('[data-mark="check"]')!
    expect(star.getAttribute('class')).toContain('cfx-check')
    expect(sound.play).toHaveBeenLastCalledWith('flag')
  })

  it('되돌리기·판 뒤집기 뒤에는 미끄러짐을 다시 걸지 않는다', () => {
    render(<GameChess storageKey={KEY} />)
    twoPlayer()
    move('e2', 'e4')
    move('e7', 'e5')
    fireEvent.click(screen.getByTestId('chess-undo-btn'))
    expect(document.querySelectorAll('.cfx-slide')).toHaveLength(0)
    move('d7', 'd5')
    fireEvent.click(screen.getByTestId('chess-flip-btn'))
    expect(document.querySelectorAll('.cfx-slide')).toHaveLength(0)
    expect(cell('d5')).toHaveAttribute('data-last-move', 'to')
  })

  it('표시는 모양으로 갈린다: 고른 칸 괄호·빈칸 점·잡을 말 고리·마지막 수 채움', () => {
    render(<GameChess storageKey={KEY} />)
    twoPlayer()
    move('e2', 'e4')
    move('d7', 'd5')
    tap('e4')
    expect(cell('e4').querySelector('[data-mark="select"]')).not.toBeNull()
    expect(cell('e5').querySelector('[data-mark="dest"]')).not.toBeNull()
    expect(cell('d5').querySelector('[data-mark="capture"]')).not.toBeNull()
    expect(cell('d7').querySelector('[data-mark="last"]')).not.toBeNull()
    expect(pieceSpan('e4').className).toContain('cfx-lift')
  })

  it('첫 소리 멈칫 방지: 쉬는 틈에 만들어 멈춰 두고(resume: false), 칸 누름·판 포인터다운·조작 버튼 클릭에서 warm()이 깨운다', () => {
    render(<GameChess storageKey={KEY} />)
    expect(sound.warm).not.toHaveBeenCalled()
    wait(200)
    expect(sound.warm).toHaveBeenCalledTimes(1)
    expect(sound.warm).toHaveBeenLastCalledWith({ resume: false })
    tap('e2')
    expect(sound.warm).toHaveBeenCalledTimes(2)
    expect(sound.warm).toHaveBeenLastCalledWith()
    fireEvent.pointerDown(screen.getByTestId('chess-board'))
    expect(sound.warm).toHaveBeenCalledTimes(3)
    fireEvent.click(screen.getByTestId('chess-flip-btn'))
    expect(sound.warm).toHaveBeenCalledTimes(4)
    fireEvent.click(btn('New'))
    expect(sound.warm).toHaveBeenCalledTimes(5)
  })
})

describe('움직임 줄이기', () => {
  it('새 움직임 0·말은 바로 놓임·결과 창 바로·컴퓨터 120ms — 마지막 수·체크·메이트 표시는 그대로', () => {
    setReduced(true)
    vi.spyOn(Math, 'random').mockReturnValue(0.99)
    render(<GameChess storageKey={KEY} />)
    move('e2', 'e4')
    expect(cell('e4').getAttribute('aria-label')).toMatch(/white pawn/)
    expect(document.querySelectorAll('[class*="cfx-slide"],[class*="cfx-taken"],[class*="cfx-pop"]')).toHaveLength(0)
    wait(119)
    expect(cell('e4')).toHaveAttribute('data-last-move', 'to')
    wait(1)
    expect(document.querySelectorAll('[data-last-move]')).toHaveLength(2)
    expect(cell('e4')).not.toHaveAttribute('data-last-move')
    expect(document.querySelectorAll('[class*="cfx-"]:not(.cfx-piece)')).toHaveLength(0)

    fireEvent.click(btn('2 Player'))
    fireEvent.click(screen.getByTestId('chess-confirm-yes'))
    foolsMate()
    expect(screen.getByTestId('chess-result-win')).toBeInTheDocument()
    expect(cell('e1').querySelector('[data-mark="mate"]')).not.toBeNull()
    expect(cell('e1').querySelector('[data-mark="mate"]')!.getAttribute('class')).not.toContain('cfx-check')
    expect(pieceSpan('e1').className).not.toContain('cfx-fall')
    expect(document.querySelectorAll('[class*="cfx-"]:not(.cfx-piece)')).toHaveLength(0)
  })
})
