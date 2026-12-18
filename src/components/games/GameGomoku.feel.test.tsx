import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { act, fireEvent, render, screen } from '@testing-library/react'
import { aiMove, mulberry32, newGame, place, SIZE, type State } from '@/lib/games/gomoku/engine'

// 카드 828 2차(판·돌 겉모습·손맛·390 터치) — 그림·연출이 바뀌어도 판정·CPU·기록은 그대로(움직임 줄이기 켜고 꺼도, 엔진만 돌려도),
// 돌 놓는 소리·생각 중 표시·마지막 수·놓인 돌 누름 반응·판 좌표 누름(틀 포함)·다섯 줄 연출.

vi.mock('@/lib/hit', () => ({ sendHit: vi.fn() }))
const sound = { play: vi.fn(), warm: vi.fn(), toggleMuted: vi.fn(), muted: false }
vi.mock('@/lib/sound/useGameSound', () => ({ useGameSound: () => sound }))

import { GameGomoku } from './GameGomoku'
import { CLACK_PITCH, pointPct } from './gomokuFeel'
import { RESULT_ARM_MS } from './endReveal'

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

/** 판 크기를 374px(390 화면)로 둔다 — jsdom은 배치가 없어 getBoundingClientRect가 0이다 */
function sizeBoard(px = 374) {
  const board = screen.getByTestId('gomoku-board')
  vi.spyOn(board, 'getBoundingClientRect').mockReturnValue({ x: 0, y: 0, left: 0, top: 0, width: px, height: px, right: px, bottom: px, toJSON: () => ({}) } as DOMRect)
  return { board, at: (k: number) => (pointPct(k, SIZE) / 100) * px }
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
    // 내 돌 자리에 흙 고리·알갱이(컴퓨터 돌과 다른 표시)
    const fx = cell(8, 8).querySelector('[data-fx="me"]')!
    expect(fx).toBeTruthy()
    // 흙은 돌 밑에 깔린다(돌보다 앞 순서, z 없음) · 돌이 내려앉는 지연 동안 고리·알갱이는 보이지 않는다(0% 키프레임 opacity 0)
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
    // 돌은 마운트 때 한 번 내려앉는다(내 돌 gm-drop)
    expect(cell(8, 8).querySelector('[data-testid=gomoku-stone]')!.getAttribute('style')).toMatch(/gm-drop \d/)
  })

  it("놓인 돌 누름: 'error'·흔들림·산호 고리, 수와 차례는 그대로 — 다시 누르면 새로 흔든다", () => {
    render(<GameGomoku storageKey={KEY} />)
    fireEvent.click(cell(8, 8))
    advance(CPU_DELAY)
    const before = moves()
    const occupied = cell(8, 8)
    // 예전에는 disabled라 아무 반응이 없었다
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
    // 아직 내 차례 — 빈 칸은 그대로 둘 수 있다
    fireEvent.click(cell(1, 1))
    expect(moves()).toBe(before + 1)
  })

  it('판 좌표 누름: 나무 틀을 눌러도 가장 가까운 교차점, 버튼 위 마우스 누름은 한 번만 놓인다', () => {
    render(<GameGomoku storageKey={KEY} />)
    fireEvent.click(screen.getByRole('button', { name: '2 Player' }))
    const { board, at } = sizeBoard()
    // 판 왼쪽 위 모서리 틀(2px, 2px) → 1행 1열
    fireEvent.click(board, { detail: 1, clientX: 2, clientY: 2 })
    expect(cell(1, 1).getAttribute('aria-label')).toContain('Black stone')
    expect(moves()).toBe(1)
    // 버튼(4행 6열) 위 마우스 누름 — 버튼과 판이 둘 다 두지 않는다
    fireEvent.click(cell(4, 6), { detail: 1, clientX: at(5) + 3, clientY: at(3) - 4 })
    expect(cell(4, 6).getAttribute('aria-label')).toContain('White stone')
    expect(moves()).toBe(2)
    // 누르는 순간(pointerdown) 조준이 보이고, 떼면 그 자리에 놓인다(손가락이 옆 칸으로 굴러도)
    fireEvent.pointerDown(board, { pointerType: 'touch', isPrimary: true, clientX: at(9) + 0.4 * (at(1) - at(0)), clientY: at(9) })
    expect(screen.getByTestId('gomoku-aim').getAttribute('data-point')).toBe(String(9 * SIZE + 9))
    fireEvent.pointerUp(board, { pointerType: 'touch' })
    expect(screen.queryByTestId('gomoku-aim')).toBeNull()
    fireEvent.click(board, { detail: 1, clientX: at(10) - 1, clientY: at(9) })
    expect(cell(10, 10).getAttribute('aria-label')).toContain('Black stone')
    expect(cell(10, 11).getAttribute('aria-label')).toContain('empty')
    expect(moves()).toBe(3)
    // 끌어서 스크롤이 되면(pointercancel) 놓지 않는다
    fireEvent.pointerDown(board, { pointerType: 'touch', isPrimary: true, clientX: at(2), clientY: at(12) })
    fireEvent.pointerCancel(board, { pointerType: 'touch' })
    expect(screen.queryByTestId('gomoku-aim')).toBeNull()
    expect(moves()).toBe(3)
    // 놓인 돌 위 누름은 조준을 띄우지 않는다
    fireEvent.pointerDown(board, { pointerType: 'touch', isPrimary: true, clientX: at(0), clientY: at(0) })
    expect(screen.queryByTestId('gomoku-aim')).toBeNull()
    fireEvent.click(board, { detail: 1, clientX: at(0), clientY: at(0) })
    expect(sound.play).toHaveBeenLastCalledWith('error')
    expect(moves()).toBe(3)
    // 두 번째 손가락(isPrimary false)은 조준을 바꾸지 않는다
    fireEvent.pointerDown(board, { pointerType: 'touch', isPrimary: true, clientX: at(3), clientY: at(12) })
    fireEvent.pointerDown(board, { pointerType: 'touch', isPrimary: false, clientX: at(12), clientY: at(3) })
    expect(screen.getByTestId('gomoku-aim').getAttribute('data-point')).toBe(String(12 * SIZE + 3))
    fireEvent.pointerUp(board, { pointerType: 'touch' })
    // 터치는 pointerleave가 click보다 먼저 온다 — 조준 기억은 남아 누른 자리에 놓인다
    fireEvent.pointerLeave(board, { pointerType: 'touch' })
    fireEvent.click(board, { detail: 1, clientX: at(4), clientY: at(12) })
    expect(cell(13, 4).getAttribute('aria-label')).toContain('White stone')
    expect(cell(13, 5).getAttribute('aria-label')).toContain('empty')
    expect(moves()).toBe(4)
    // 마우스로 누른 채 판 밖으로 나갔다 돌아와 떼면, 처음 누른 칸이 아니라 뗀 자리(조준 표시가 없던 칸에 놓이지 않음)
    fireEvent.pointerDown(board, { pointerType: 'mouse', isPrimary: true, button: 0, clientX: at(5), clientY: at(5) })
    expect(screen.getByTestId('gomoku-aim').getAttribute('data-point')).toBe(String(5 * SIZE + 5))
    fireEvent.pointerLeave(board, { pointerType: 'mouse' })
    expect(screen.queryByTestId('gomoku-aim')).toBeNull()
    fireEvent.click(board, { detail: 1, clientX: at(9), clientY: at(11) })
    expect(cell(6, 6).getAttribute('aria-label')).toContain('empty')
    expect(cell(12, 10).getAttribute('aria-label')).toContain('Black stone')
    expect(moves()).toBe(5)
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
      advance(1000 + RESULT_ARM_MS)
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
  /** Math.random 고정값(판 시드) · 사람 수 시드 — 이기는 판(29수)과 지는 판(38수) */
  const CASES = [
    { random: 0.31, humanSeed: 3, winner: 1, wins: '1' },
    { random: 0.31, humanSeed: 11, winner: 2, wins: '0' },
  ] as const
  const seedOf = (random: number) => (Math.floor(random * 0xffffffff) >>> 0) || 1

  /** 엔진만: 사람 = hard 수, 컴퓨터 = 화면과 같은 RNG 식(medium 기본) */
  function engineOnly(random: number, humanSeed: number) {
    const seed = seedOf(random)
    const human = mulberry32(humanSeed)
    let s: State = newGame()
    const humanMoves: number[] = []
    const cpuMoves: number[] = []
    while (s.status === 'playing' && humanMoves.length < 60) {
      const h = aiMove(s, 1, 'hard', human)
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
      const eng = engineOnly(c.random, c.humanSeed)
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
