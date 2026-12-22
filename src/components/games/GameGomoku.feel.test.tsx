import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { act, fireEvent, render, screen } from '@testing-library/react'
import { aiMove, mulberry32, newGame, place, SIZE, type Difficulty, type State } from '@/lib/games/gomoku/engine'

vi.mock('@/lib/hit', () => ({ sendHit: vi.fn() }))
const sound = { play: vi.fn(), warm: vi.fn(), toggleMuted: vi.fn(), muted: false }
vi.mock('@/lib/sound/useGameSound', () => ({ useGameSound: () => sound }))

import { GameGomoku } from './GameGomoku'
import { CLACK_PITCH } from './gomokuFeel'
import { kayaPointPct, OVERLAY_SHIELD_MS } from './gomokuArt'

const KEY = 'best:gomoku'
const CPU_DELAY = 360

const realMatchMedia = window.matchMedia
function setReduced(on: boolean) {
  window.matchMedia = ((q: string) => ({
    matches: on && q.includes('reduce'),
    media: q,
    onchange: null,
    addEventListener: () => {},
    removeEventListener: () => {},
    addListener: () => {},
    removeListener: () => {},
    dispatchEvent: () => false,
  })) as unknown as typeof window.matchMedia
}

const advance = (ms: number) =>
  act(() => {
    vi.advanceTimersByTime(ms)
  })

const cell = (r: number, c: number) => {
  const el = document.querySelector<HTMLButtonElement>(`button[aria-label^="Row ${r}, column ${c},"]`)
  if (!el) throw new Error(`no cell ${r},${c}`)
  return el
}
const idxOf = (el: Element) => {
  const m = el.closest('button')!.getAttribute('aria-label')!.match(/^Row (\d+), column (\d+)/)!
  return (Number(m[1]) - 1) * SIZE + Number(m[2]) - 1
}
const moves = () => {
  const chip = screen.getByText('Moves').parentElement!
  return Number(chip.textContent!.replace(/\D/g, ''))
}
const tick = (pitch: number) => sound.play.mock.calls.filter(([n, o]) => n === 'tick' && o?.pitch === pitch).length

function sizeBoard(px = 374) {
  const board = screen.getByTestId('gomoku-board')
  vi.spyOn(board, 'getBoundingClientRect').mockReturnValue({
    x: 0,
    y: 0,
    left: 0,
    top: 0,
    width: px,
    height: px,
    right: px,
    bottom: px,
    toJSON: () => ({}),
  } as DOMRect)
  return { board, at: (k: number) => (kayaPointPct(k, SIZE) / 100) * px }
}

describe('GameGomoku 2차 — 손맛', { timeout: 30000 }, () => {
  beforeEach(() => {
    localStorage.clear()
    sound.play.mockClear()
    setReduced(false)
    vi.useFakeTimers({ toFake: ['setTimeout', 'clearTimeout', 'requestAnimationFrame', 'cancelAnimationFrame', 'Date', 'performance'] })
  })
  afterEach(() => {
    vi.useRealTimers()
    vi.restoreAllMocks()
    window.matchMedia = realMatchMedia
  })

  it("돌을 놓으면 'move' + 높은 '딱', 컴퓨터 돌은 낮은 '딱' · 생각 중 이름표는 컴퓨터 차례에만 · 마지막 수 표시가 따라간다", () => {
    render(<GameGomoku storageKey={KEY} />)
    fireEvent.click(cell(8, 8))
    expect(sound.play).toHaveBeenCalledWith('move')
    expect(tick(CLACK_PITCH.me)).toBe(1)
    expect(tick(CLACK_PITCH.cpu)).toBe(0)
    expect(screen.getByTestId('gomoku-thinking')).toBeTruthy()
    expect(idxOf(screen.getByTestId('gomoku-last'))).toBe(7 * SIZE + 7)
    const fx = cell(8, 8).querySelector('[data-fx="me"]')!
    expect(fx).toBeTruthy()
    const stoneWrap = cell(8, 8).querySelector('[data-testid=gomoku-stone]')!.parentElement!
    expect(fx.compareDocumentPosition(stoneWrap) & Node.DOCUMENT_POSITION_FOLLOWING).toBeTruthy()
    expect(fx.className).not.toMatch(/\bz-/)
    const css = Array.from(document.querySelectorAll('style'), (el) => el.textContent ?? '').join('\n')
    for (const name of ['gm-ripple', 'gm-dust']) {
      expect(css).toMatch(new RegExp(`@keyframes ${name} \\{ 0% \\{[^}]*opacity: 0 \\}`))
    }

    advance(CPU_DELAY)
    expect(screen.queryByTestId('gomoku-thinking')).toBeNull()
    expect(tick(CLACK_PITCH.cpu)).toBe(1)
    expect(moves()).toBe(2)
    const cpuAt = idxOf(screen.getByTestId('gomoku-last'))
    expect(cpuAt).not.toBe(7 * SIZE + 7)
    const cpuCell = document.querySelectorAll('[data-testid=gomoku-board] button')[cpuAt]
    expect(cpuCell.querySelector('[data-fx="cpu"]')).toBeTruthy()
    expect(cpuCell.querySelector('[data-testid=gomoku-stone]')!.getAttribute('style')).toContain('gm-drop-cpu')
    expect(cell(8, 8).querySelector('[data-fx]')).toBeNull()
    expect(cell(8, 8).querySelector('[data-testid=gomoku-stone]')!.getAttribute('style')).toMatch(/gm-drop \d/)
  })

  it("놓인 돌 누름: 'error'·흔들림·고리, 수와 차례는 그대로 — 다시 누르면 새로 흔든다", () => {
    render(<GameGomoku storageKey={KEY} />)
    fireEvent.click(cell(8, 8))
    advance(CPU_DELAY)
    const before = moves()
    const occupied = cell(8, 8)
    expect(occupied.disabled).toBe(false)
    expect(occupied.getAttribute('aria-disabled')).toBe('true')
    fireEvent.click(occupied)
    expect(sound.play).toHaveBeenLastCalledWith('error')
    expect(moves()).toBe(before)
    expect(occupied.getAttribute('aria-label')).toContain('Black stone')
    const wrap = () => occupied.querySelector('[data-testid=gomoku-stone]')!.parentElement!
    expect(occupied.querySelector('[data-fx="nope"]')).toBeTruthy()
    expect(wrap().getAttribute('style')).toContain('gm-shake-a')
    fireEvent.click(occupied)
    expect(wrap().getAttribute('style')).toContain('gm-shake-b')
    expect(moves()).toBe(before)
    expect(sound.play.mock.calls.filter(([n]) => n === 'error')).toHaveLength(2)
    fireEvent.click(cell(1, 1))
    expect(moves()).toBe(before + 1)
  })

  it('판 좌표 누름: 나무 틀을 눌러도 가장 가까운 교차점, 마우스는 1클릭, 터치는 드래그 추적 + 2단계 확정 착수', () => {
    render(<GameGomoku storageKey={KEY} />)
    fireEvent.click(screen.getByRole('button', { name: '2 Player' }))
    const { board, at } = sizeBoard()
    // Mouse click on top-left walnut frame (2px, 2px) -> (1, 1) immediately
    fireEvent.pointerDown(board, { pointerType: 'mouse', isPrimary: true, button: 0, clientX: 2, clientY: 2 })
    fireEvent.pointerUp(board, { pointerType: 'mouse', isPrimary: true, clientX: 2, clientY: 2 })
    fireEvent.click(board, { detail: 1, clientX: 2, clientY: 2 })
    expect(cell(1, 1).getAttribute('aria-label')).toContain('Black stone')
    expect(moves()).toBe(1)

    // Mouse click on cell button (4, 6) -> places once
    fireEvent.pointerDown(board, { pointerType: 'mouse', isPrimary: true, button: 0, clientX: at(5), clientY: at(3) })
    fireEvent.pointerUp(board, { pointerType: 'mouse', isPrimary: true, clientX: at(5), clientY: at(3) })
    fireEvent.click(cell(4, 6), { detail: 1, clientX: at(5) + 2, clientY: at(3) - 2 })
    expect(cell(4, 6).getAttribute('aria-label')).toContain('White stone')
    expect(moves()).toBe(2)

    // Touch drag from (9, 9) to (9, 11): aim updates live (NO drag-aim lock trap!)
    fireEvent.pointerDown(board, { pointerType: 'touch', isPrimary: true, clientX: at(9), clientY: at(9) })
    expect(screen.getByTestId('gomoku-aim').getAttribute('data-point')).toBe(String(9 * SIZE + 9))
    fireEvent.pointerMove(board, { pointerType: 'touch', isPrimary: true, clientX: at(11), clientY: at(9) })
    expect(screen.getByTestId('gomoku-aim').getAttribute('data-point')).toBe(String(9 * SIZE + 11))
    fireEvent.pointerUp(board, { pointerType: 'touch', isPrimary: true, clientX: at(11), clientY: at(9) })
    fireEvent.click(board, { detail: 1, clientX: at(11), clientY: at(9) })
    // 1st touch tap stages pendingCell (does NOT misplace yet) and shows Place Stone CTA
    expect(moves()).toBe(2)
    expect(screen.getByTestId('gomoku-pending').getAttribute('data-point')).toBe(String(9 * SIZE + 11))
    expect(screen.getByTestId('gomoku-confirm-place').textContent).toContain('L10')
    // 2nd touch tap on same cell confirms placement at (10, 12) = L10
    fireEvent.pointerDown(board, { pointerType: 'touch', isPrimary: true, clientX: at(11), clientY: at(9) })
    fireEvent.pointerUp(board, { pointerType: 'touch', isPrimary: true, clientX: at(11), clientY: at(9) })
    fireEvent.click(board, { detail: 1, clientX: at(11), clientY: at(9) })
    expect(cell(10, 12).getAttribute('aria-label')).toContain('Black stone')
    expect(cell(10, 10).getAttribute('aria-label')).toContain('empty')
    expect(moves()).toBe(3)

    // pointercancel clears aim without placing
    fireEvent.pointerDown(board, { pointerType: 'touch', isPrimary: true, clientX: at(2), clientY: at(12) })
    fireEvent.pointerCancel(board, { pointerType: 'touch' })
    expect(screen.queryByTestId('gomoku-aim')).toBeNull()
    expect(moves()).toBe(3)

    // Touch on occupied cell triggers error, no aim
    fireEvent.pointerDown(board, { pointerType: 'touch', isPrimary: true, clientX: at(0), clientY: at(0) })
    expect(screen.queryByTestId('gomoku-aim')).toBeNull()
    fireEvent.click(board, { detail: 1, clientX: at(0), clientY: at(0) })
    expect(sound.play).toHaveBeenLastCalledWith('error')
    expect(moves()).toBe(3)
  })

  it('다섯 줄: 움직임 보통 = 반짝이 5·꽃잎·선 긋기, 움직임 줄이기 = 선·고리만(연출 0) — 결과 창·기록은 같다', () => {
    const playWin = () => {
      const view = render(<GameGomoku storageKey={KEY} />)
      fireEvent.click(screen.getByRole('button', { name: '2 Player' }))
      for (let c = 3; c <= 7; c++) {
        fireEvent.click(cell(5, c))
        if (c < 7) fireEvent.click(cell(11, c))
      }
      const line = screen.getByTestId('gomoku-win-line')
      const out = {
        sparkles: document.querySelectorAll('[data-fx="sparkle"]').length,
        petals: document.querySelectorAll('[data-fx="petals"]').length,
        dust: document.querySelectorAll('[data-fx="me"],[data-fx="cpu"]').length,
        lineAnim: line.getAttribute('style') ?? '',
        lineOffset: line.getAttribute('stroke-dashoffset'),
        stoneAnims: [...document.querySelectorAll('[data-testid=gomoku-stone]')].filter((s) => /animation/.test(s.getAttribute('style') ?? '')).length,
        resultEarly: !!screen.queryByTestId('gomoku-result-win'),
      }
      advance(1000 + OVERLAY_SHIELD_MS)
      const result = screen.getByTestId('gomoku-result-win').textContent
      view.unmount()
      return { ...out, result }
    }
    const normal = playWin()
    expect(normal.sparkles).toBe(5)
    expect(normal.petals).toBe(1)
    expect(normal.lineAnim).toContain('gm-line')
    expect(normal.stoneAnims).toBe(9)
    expect(normal.resultEarly).toBe(false)

    setReduced(true)
    const calm = playWin()
    expect(calm.sparkles).toBe(0)
    expect(calm.petals).toBe(0)
    expect(calm.dust).toBe(0)
    expect(calm.lineAnim).not.toContain('gm-line')
    expect(calm.lineOffset).toBe('0')
    expect(calm.stoneAnims).toBe(0)
    expect(calm.resultEarly).toBe(false)
    expect(calm.result).toBe(normal.result)
    expect(calm.result).toContain('Black wins!')
  })
})

describe('GameGomoku 2차 — 같은 시드·같은 수면 같은 컴퓨터 응수(화면 = 엔진만, 움직임 줄이기 켜도)', { timeout: 60000 }, () => {
  const CASES: readonly { random: number; humanSeed: number; humanDiff: Difficulty; winner: 1 | 2; wins: string }[] = [
    { random: 0.31, humanSeed: 3, humanDiff: 'hard', winner: 1, wins: '1' },
    { random: 0.31, humanSeed: 11, humanDiff: 'easy', winner: 2, wins: '0' },
  ]
  const seedOf = (random: number) => (Math.floor(random * 0xffffffff) >>> 0) || 1

  function engineOnly(random: number, humanSeed: number, humanDiff: Difficulty) {
    const seed = seedOf(random)
    const human = mulberry32(humanSeed)
    let s: State = newGame()
    const humanMoves: number[] = []
    const cpuMoves: number[] = []
    while (s.status === 'playing' && humanMoves.length < 80) {
      const h = aiMove(s, 1, humanDiff, human)
      humanMoves.push(h)
      s = place(s, h)
      if (s.status !== 'playing') break
      const rng = mulberry32((seed ^ Math.imul(s.moves + 1, 2654435761)) >>> 0)
      const c = aiMove(s, 2, 'medium', rng)
      cpuMoves.push(c)
      s = place(s, c)
    }
    return { humanMoves, cpuMoves, status: s.status, winner: s.winner, moves: s.moves }
  }

  function screenRun(random: number, humanMoves: number[]) {
    localStorage.clear()
    vi.spyOn(Math, 'random').mockReturnValue(random)
    const view = render(<GameGomoku storageKey={KEY} />)
    const buttons = () => document.querySelectorAll<HTMLButtonElement>('[data-testid=gomoku-board] button')
    const cpuMoves: number[] = []
    for (const h of humanMoves) {
      fireEvent.click(buttons()[h])
      if (screen.queryByTestId('gomoku-win-line')) break
      act(() => {
        vi.advanceTimersByTime(CPU_DELAY)
      })
      cpuMoves.push(idxOf(screen.getByTestId('gomoku-last')))
      if (screen.queryByTestId('gomoku-win-line')) break
    }
    const out = { cpuMoves, moves: moves(), wins: screen.getByTestId('gomoku-wins').textContent, best: localStorage.getItem(KEY) }
    view.unmount()
    vi.mocked(Math.random).mockRestore()
    return out
  }

  beforeEach(() => {
    vi.useFakeTimers({ toFake: ['setTimeout', 'clearTimeout', 'requestAnimationFrame', 'cancelAnimationFrame', 'Date', 'performance'] })
  })
  afterEach(() => {
    vi.useRealTimers()
    window.matchMedia = realMatchMedia
  })

  for (const c of CASES) {
    it(`${c.winner === 1 ? '이기는' : '지는'} 판: 컴퓨터 수 열·판 수·승수·best가 같다`, () => {
      const eng = engineOnly(c.random, c.humanSeed, c.humanDiff)
      expect(eng.status).toBe('won')
      expect(eng.winner).toBe(c.winner)
      setReduced(false)
      const normal = screenRun(c.random, eng.humanMoves)
      setReduced(true)
      const calm = screenRun(c.random, eng.humanMoves)
      for (const run of [normal, calm]) {
        expect(run.cpuMoves).toEqual(eng.cpuMoves)
        expect(run.moves).toBe(eng.moves)
        expect(run.wins).toContain(c.wins)
        expect(run.best).toBe(c.winner === 1 ? '1' : null)
      }
    })
  }
})
