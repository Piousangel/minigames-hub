import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { act, fireEvent, render, screen } from '@testing-library/react'

vi.mock('@/lib/hit', () => ({ sendHit: vi.fn() }))
// 소리는 이름·음높이만 본다(실제 Web Audio 없음). 음소거 키·저장은 공용 훅 몫이라 여기선 다루지 않는다.
const play = vi.fn()
const warm = vi.fn()
let isMuted = false
vi.mock('@/lib/sound/useGameSound', () => ({
  useGameSound: () => ({ play, warm, muted: isMuted, toggleMuted: vi.fn() }),
}))

import { GameFlow } from './GameFlow'
import {
  BLOCK_CLEAR_MS,
  BLOCK_VIBRATE_MS,
  FILL_NUDGE_HINT,
  FILL_NUDGE_TOAST,
  FILL_NUDGE_TOAST_MS,
  LINK_VIBRATE_MS,
  RESULT_DELAY_MS,
  RESULT_DELAY_REDUCED_MS,
  RESULT_PEEK,
  RIPPLE_AT_MS,
  RIPPLE_SOUND,
  WIN_SOUND_AT_MS,
  WIN_VIBRATE_MS,
  linkPitch,
  tickPitch,
} from './flowFeel'

// 카드 779 Flow 1차 — 실제 컴포넌트로: 결과 창 지연·취소, 판 위 보상, 덜 채움 안내, 움직임 줄이기, 선 긋기 입력 판정 불변, 소리.
// 레벨 1(5×5): cyan (3,0)-(1,1) · magenta (4,4)-(0,4) · lime (3,2)-(2,3) · amber (3,1)-(4,0). 판 300px → 칸 60px.
const KEY = 'best:flow'
const SIZE = 5
const PX = 300
const CELL = PX / SIZE
type Cell = [number, number]

const L1_FULL: [string, Cell[]][] = [
  ['cyan', [[3, 0], [2, 0], [2, 1], [2, 2], [1, 2], [1, 3], [0, 3], [0, 2], [0, 1], [0, 0], [1, 0], [1, 1]]],
  ['magenta', [[4, 4], [3, 4], [2, 4], [1, 4], [0, 4]]],
  ['lime', [[3, 2], [4, 2], [4, 3], [3, 3], [2, 3]]],
  ['amber', [[3, 1], [4, 1], [4, 0]]],
]
const L1_SHORT: [string, Cell[]][] = [
  ['cyan', [[3, 0], [2, 0], [1, 0], [1, 1]]],
  ['magenta', [[4, 4], [3, 4], [2, 4], [1, 4], [0, 4]]],
  ['lime', [[3, 2], [2, 2], [2, 3]]],
  ['amber', [[3, 1], [4, 1], [4, 0]]],
]

const board = () => screen.getByTestId('flow-board')
const at = ([r, c]: Cell) => ({ clientX: (c + 0.5) * CELL, clientY: (r + 0.5) * CELL, pointerId: 1 })
const tick = (ms: number) =>
  act(() => {
    vi.advanceTimersByTime(ms)
  })
/** 칸 가운데를 차례로 지나는 한 번의 끌기 */
function stroke(cells: Cell[]) {
  fireEvent.pointerDown(board(), at(cells[0]))
  for (const c of cells.slice(1)) fireEvent.pointerMove(board(), at(c))
  fireEvent.pointerUp(board(), { pointerId: 1 })
}
const drawAll = (paths: [string, Cell[]][]) => paths.forEach(([, cells]) => stroke(cells))
const sounds = () => play.mock.calls.map(([n, o]) => (o?.pitch ? `${n}@${o.pitch}` : n))
/** 판 그림(맨 위 SVG)에서 그 색 파이프가 지나는 칸 — 화면에 그려진 결과로 읽는다 */
function pipeCells(color: string): Cell[] {
  const svg = Array.from(board().children).find((el) => el.tagName.toLowerCase() === 'svg')!
  const line = svg.querySelector(`polyline[data-pipe-color="${color}"]`)
  if (!line) return []
  return line
    .getAttribute('points')!
    .split(' ')
    .map((p) => {
      const [x, y] = p.split(',').map(Number)
      return [(y - 50) / 100, (x - 50) / 100] as Cell
    })
}

let animate: ReturnType<typeof vi.fn>
let vibrate: ReturnType<typeof vi.fn>
const mm = window.matchMedia
function setReduced(on: boolean) {
  window.matchMedia = ((q: string) => ({ ...mm(q), matches: on && q.includes('reduce') })) as typeof window.matchMedia
}

beforeEach(() => {
  localStorage.clear()
  play.mockClear()
  warm.mockClear()
  isMuted = false
  vi.useFakeTimers()
  vi.spyOn(HTMLElement.prototype, 'getBoundingClientRect').mockReturnValue({
    width: PX, height: PX, top: 0, left: 0, right: PX, bottom: PX, x: 0, y: 0, toJSON: () => ({}),
  } as DOMRect)
  // jsdom엔 Web Animations가 없다 — 부른 키프레임만 기록
  animate = vi.fn(() => ({ cancel: vi.fn() }))
  ;(Element.prototype as unknown as { animate: unknown }).animate = animate
  vibrate = vi.fn(() => true)
  Object.defineProperty(navigator, 'vibrate', { value: vibrate, configurable: true, writable: true })
  setReduced(false)
})
afterEach(() => {
  vi.restoreAllMocks()
  vi.useRealTimers()
  delete (Element.prototype as unknown as { animate?: unknown }).animate
  delete (navigator as { vibrate?: unknown }).vibrate
  window.matchMedia = mm
})

describe('푸는 순간 판 위 보상 → 결과 창 지연 (D1)', () => {
  it(`마지막 칸에서 판 위 연출, 결과 창은 ${RESULT_DELAY_MS}ms에 — 그 전엔 없음. 기록 저장 시점은 예전 그대로(바로)`, () => {
    render(<GameFlow storageKey={KEY} />)
    drawAll(L1_FULL)
    expect(screen.getByTestId('coverage').textContent).toBe('100%')
    const cele = screen.getByTestId('flow-celebration')
    // 줄 4개 × (부풀기 + 굵어짐 + 꼬리 + 끝점 2 + 고리 2 + 꽃 2), 물결 25칸
    expect(cele.querySelectorAll('[data-fx="glow"]')).toHaveLength(4)
    expect(cele.querySelectorAll('[data-fx="thicken"]')).toHaveLength(4)
    expect(cele.querySelectorAll('[data-fx="pop"]')).toHaveLength(8)
    expect(cele.querySelectorAll('[data-fx="ring"]')).toHaveLength(8)
    expect(cele.querySelectorAll('[data-fx="bloom"]')).toHaveLength(8)
    expect(cele.querySelectorAll('[data-fx="ripple"]')).toHaveLength(25)
    expect(board().querySelectorAll('[data-endpoint-state="bloomed"]')).toHaveLength(8)
    expect(cele.querySelector('g[data-color]')!.getAttribute('data-color')).toBe('amber') // 방금 이은 줄부터
    expect(animate.mock.calls.length).toBeGreaterThanOrEqual(4 * 9 + 25)
    expect(vibrate).toHaveBeenLastCalledWith(WIN_VIBRATE_MS)
    expect(localStorage.getItem(KEY)).toBe('1')
    expect(screen.queryByTestId('game-over')).toBeNull()
    tick(RESULT_DELAY_MS - 1)
    expect(screen.queryByTestId('game-over')).toBeNull()
    tick(1)
    const over = screen.getByTestId('game-over')
    expect(over.hasAttribute('data-peek')).toBe(true)
    expect(over.style.paddingTop).toBe(RESULT_PEEK)
    // 결과 창이 떠도 다 채운 판은 그대로(판 크기·위치를 바꾸는 scale 없음)
    expect(board().style.transform).toBe('')
  })

  it("소리: 마지막 줄 차임(4줄째 음) → 줄 빛과 함께 'win' → 물결에 '반짝'", () => {
    render(<GameFlow storageKey={KEY} />)
    drawAll(L1_FULL)
    expect(sounds().at(-1)).toBe(`match@${linkPitch(4)}`)
    play.mockClear()
    tick(WIN_SOUND_AT_MS)
    expect(sounds()).toEqual(['win'])
    tick(RIPPLE_AT_MS - WIN_SOUND_AT_MS)
    expect(sounds()).toEqual(['win', `${RIPPLE_SOUND.name}@${RIPPLE_SOUND.pitch}`])
  })

  const actions: [string, () => void][] = [
    ['Clear', () => fireEvent.click(screen.getByRole('button', { name: 'Clear' }))],
    ['Undo', () => fireEvent.click(screen.getByRole('button', { name: 'Undo' }))],
    ['Restart', () => fireEvent.click(screen.getByRole('button', { name: 'Restart' }))],
    ['Next ▶', () => fireEvent.click(screen.getByRole('button', { name: 'Next level' }))],
    ['◀ Prev', () => fireEvent.click(screen.getByRole('button', { name: 'Previous level' }))],
    ['R 키', () => fireEvent.keyDown(screen.getByRole('group'), { key: 'r' })],
    ['U 키', () => fireEvent.keyDown(screen.getByRole('group'), { key: 'u' })],
    ['N 키', () => fireEvent.keyDown(screen.getByRole('group'), { key: 'N' })],
  ]
  for (const [what, act2] of actions) {
    it(`지연 중 ${what} → 늦게 뜨는 결과 창·남은 소리가 새 판을 덮지 않는다, 보상 연출도 빠진다`, () => {
      render(<GameFlow storageKey={KEY} />)
      drawAll(L1_FULL)
      tick(60)
      act2()
      play.mockClear()
      tick(RESULT_DELAY_MS * 2)
      expect(screen.queryByTestId('game-over')).toBeNull()
      expect(screen.queryByTestId('flow-celebration')).toBeNull()
      expect(sounds()).not.toContain('win')
      expect(screen.getByTestId('coverage').textContent).not.toBe('100%')
      // 다시 풀면 다시 지연(예약이 남아 꼬이지 않는다)
      if (what === 'Clear' || what === 'Restart' || what === 'R 키') {
        drawAll(L1_FULL)
        tick(RESULT_DELAY_MS - 1)
        expect(screen.queryByTestId('game-over')).toBeNull()
        tick(1)
        expect(screen.getByTestId('game-over')).toBeTruthy()
      }
    })
  }

  it('결과 창 뒤 Restart → Undo로 다 푼 판에 돌아오면 결과 창이 바로(보상 연출은 다시 없음)', () => {
    render(<GameFlow storageKey={KEY} />)
    drawAll(L1_FULL)
    tick(RESULT_DELAY_MS)
    fireEvent.click(screen.getByRole('button', { name: 'Restart' }))
    expect(screen.queryByTestId('game-over')).toBeNull()
    fireEvent.click(screen.getByRole('button', { name: 'Undo' }))
    expect(screen.getByTestId('game-over')).toBeTruthy()
    expect(screen.queryByTestId('flow-celebration')).toBeNull()
  })
})

describe('다 이었는데 덜 채움 안내 (D2)', () => {
  it('4쌍 다 잇고 60% → 판 위 안내·빈 칸 10개 표시·힌트 줄·Filled 칩 튀기, 안내는 잠시 뒤 사라지고 표시는 남는다', () => {
    render(<GameFlow storageKey={KEY} />)
    drawAll(L1_SHORT.slice(0, 3))
    expect(screen.queryByTestId('flow-fill-nudge')).toBeNull()
    expect(screen.queryByText(FILL_NUDGE_HINT)).toBeNull()
    stroke(L1_SHORT[3][1])
    expect(screen.getByTestId('pairs').textContent).toBe('4/4')
    expect(screen.getByTestId('coverage').textContent).toBe('60%')
    expect(screen.getByTestId('coverage').className).toContain('anim-pulse')
    expect(screen.getByText(FILL_NUDGE_HINT)).toBeTruthy()
    const toast = screen.getByTestId('flow-fill-toast')
    expect(toast.textContent).toBe(FILL_NUDGE_TOAST)
    expect(toast.className).toContain('flow-toast-in')
    const empties = document.querySelectorAll('[data-fx="empty"]')
    expect(empties).toHaveLength(10)
    for (const e of empties) expect(e.className).toContain('flow-empty-pulse')
    expect(Array.from(empties).map((e) => e.getAttribute('data-cell'))).toContain('0,0')
    tick(FILL_NUDGE_TOAST_MS)
    expect(screen.queryByTestId('flow-fill-toast')).toBeNull()
    expect(document.querySelectorAll('[data-fx="empty"]')).toHaveLength(10)
    expect(screen.getByText(FILL_NUDGE_HINT)).toBeTruthy()
    // 한 줄을 지우면 조건이 풀린다(안내·표시 없음, 힌트 원래대로)
    fireEvent.click(screen.getByRole('button', { name: 'Clear amber pipe' }))
    expect(screen.queryByTestId('flow-fill-nudge')).toBeNull()
    expect(screen.queryByText(FILL_NUDGE_HINT)).toBeNull()
    expect(screen.getByTestId('coverage').className).not.toContain('anim-pulse')
  })

  it('다 채우면 안내 대신 풀이(안내 없음)', () => {
    render(<GameFlow storageKey={KEY} />)
    drawAll(L1_FULL)
    expect(screen.queryByTestId('flow-fill-nudge')).toBeNull()
    expect(screen.queryByText(FILL_NUDGE_HINT)).toBeNull()
  })
})

describe('움직임 줄이기', () => {
  it(`풀면 연출 없이 'win' 바로, 결과 창은 ${RESULT_DELAY_REDUCED_MS}ms(≤ 300)`, () => {
    setReduced(true)
    render(<GameFlow storageKey={KEY} />)
    drawAll(L1_FULL)
    expect(screen.queryByTestId('flow-celebration')).toBeNull()
    expect(sounds().at(-1)).toBe('win')
    expect(animate).not.toHaveBeenCalled()
    tick(RESULT_DELAY_REDUCED_MS - 1)
    expect(screen.queryByTestId('game-over')).toBeNull()
    tick(1)
    expect(screen.getByTestId('game-over')).toBeTruthy()
  })

  it('덜 채움: 같은 안내·같은 빈 칸 표시(맥박·떠오름만 없음), 줄 이음 튀기 없음(차임은 그대로)', () => {
    setReduced(true)
    render(<GameFlow storageKey={KEY} />)
    stroke(L1_SHORT[0][1])
    expect(screen.queryByTestId('flow-link-pop')).toBeNull()
    expect(sounds().at(-1)).toBe(`match@${linkPitch(1)}`)
    drawAll(L1_SHORT.slice(1))
    expect(screen.getByText(FILL_NUDGE_HINT)).toBeTruthy()
    expect(screen.getByTestId('coverage').className).not.toContain('anim-pulse')
    expect(screen.getByTestId('flow-fill-toast').className).not.toContain('flow-toast-in')
    const empties = document.querySelectorAll('[data-fx="empty"]')
    expect(empties).toHaveLength(10)
    for (const e of empties) expect(e.className).not.toContain('flow-empty-pulse')
    // 막힘 시에도 움직임 줄이기에서는 block-fx 레이어를 띄우지 않는다
    fireEvent.click(screen.getByRole('button', { name: 'Clear' }))
    fireEvent.pointerDown(board(), at([4, 0]))
    fireEvent.pointerMove(board(), at([4, 1]))
    fireEvent.pointerMove(board(), at([3, 1]))
    fireEvent.pointerUp(board(), { pointerId: 1 })
    expect(screen.queryByTestId('flow-block-fx')).toBeNull()
  })
})

describe('선 긋기 손맛 (D3)', () => {
  it("칸마다 'tick'(색 음 × 줄 길이), 되감기도 tick, 막힌 칸은 'error'+머리 튕김+막은 파이프 깜빡임+진동, 줄을 이으면 차임+굵어짐+두 끝점 고리+진동", () => {
    render(<GameFlow storageKey={KEY} />)
    // amber(레벨 색 순서 3) (4,0) → (4,1) → (4,2) → 되감기 (4,1)
    fireEvent.pointerDown(board(), at([4, 0]))
    fireEvent.pointerMove(board(), at([4, 1]))
    fireEvent.pointerMove(board(), at([4, 2]))
    fireEvent.pointerMove(board(), at([4, 1]))
    // 다시 (4,2)로, 그다음 위 (3,2)는 lime 끝점이라 막힌다
    fireEvent.pointerMove(board(), at([4, 2]))
    fireEvent.pointerMove(board(), at([3, 2]))
    fireEvent.pointerUp(board(), { pointerId: 1 })
    expect(sounds()).toEqual([`tick@${tickPitch(3, 2)}`, `tick@${tickPitch(3, 3)}`, `tick@${tickPitch(3, 2)}`, `tick@${tickPitch(3, 3)}`, 'error'])
    expect(vibrate).toHaveBeenLastCalledWith(BLOCK_VIBRATE_MS)
    const blk = screen.getByTestId('flow-block-fx')
    expect(blk.getAttribute('data-color')).toBe('amber')
    expect(blk.getAttribute('data-blocker')).toBe('lime')
    expect(blk.getAttribute('data-from')).toBe('4,2')
    expect(blk.getAttribute('data-to')).toBe('3,2')
    expect(blk.querySelector('[data-fx="block-head"]')).toBeTruthy()
    expect(blk.querySelector('[data-fx="block-blink"]')).toBeTruthy()
    tick(BLOCK_CLEAR_MS)
    expect(screen.queryByTestId('flow-block-fx')).toBeNull()

    // 색마다 다른 음: cyan(0) 첫 칸
    play.mockClear()
    vibrate.mockClear()
    stroke([[3, 0], [2, 0]])
    expect(sounds()).toEqual([`tick@${tickPitch(0, 2)}`])
    expect(tickPitch(0, 2)).not.toBe(tickPitch(3, 2))
    // 줄 이음: 차임(1줄째) + 진동 1회 + 파이프 굵어짐 + 두 끝점 고리
    play.mockClear()
    stroke([[2, 0], [1, 0], [1, 1]])
    expect(sounds().at(-1)).toBe(`match@${linkPitch(1)}`)
    expect(vibrate).toHaveBeenCalledTimes(1)
    expect(vibrate).toHaveBeenCalledWith(LINK_VIBRATE_MS)
    const pop = screen.getByTestId('flow-link-pop')
    expect(pop.getAttribute('data-color')).toBe('cyan')
    expect(pop.querySelectorAll('[data-fx="thicken"]')).toHaveLength(1)
    expect(pop.querySelectorAll('[data-fx="ring"]')).toHaveLength(2)

    // 이미 이은 cyan 끝점(1,1)으로 다른 색(amber)을 끌면 막히며 막은 파이프(cyan) 전체가 깜빡인다
    fireEvent.pointerDown(board(), at([3, 1]))
    fireEvent.pointerMove(board(), at([2, 1]))
    fireEvent.pointerMove(board(), at([1, 1]))
    fireEvent.pointerUp(board(), { pointerId: 1 })
    const blk2 = screen.getByTestId('flow-block-fx')
    expect(blk2.getAttribute('data-blocker')).toBe('cyan')
    expect(blk2.querySelectorAll('[data-fx="block-blink"] polyline').length).toBeGreaterThanOrEqual(1)
  })

  it('음소거 상태에서는 진동을 울리지 않는다', () => {
    isMuted = true
    render(<GameFlow storageKey={KEY} />)
    stroke(L1_SHORT[0][1])
    expect(vibrate).not.toHaveBeenCalled()
  })

  it('정원 톤(D6): 흙·풀 결 레이어와 씨앗→꽃 끝점 전환, 7색 레벨(26)까지 모두 그려진다', () => {
    render(<GameFlow storageKey={KEY} />)
    expect(screen.getByTestId('flow-soil-texture')).toBeTruthy()
    // 시작: 8개 끝점 모두 씨앗 상태
    expect(board().querySelectorAll('[data-endpoint-state="seed"]')).toHaveLength(8)
    // cyan 한 줄 이으면 2개는 꽃(linked), 6개는 씨앗
    stroke(L1_SHORT[0][1])
    expect(board().querySelectorAll('[data-endpoint-state="linked"]')).toHaveLength(2)
    expect(board().querySelectorAll('[data-endpoint-state="seed"]')).toHaveLength(6)
    // 레벨 26(7×7, 7색)으로 이동(Prev 1회)
    fireEvent.click(screen.getByRole('button', { name: 'Previous level' }))
    expect(screen.getByTestId('level').textContent).toBe('26')
    expect(screen.getAllByTestId('flow-eraser')).toHaveLength(7)
    expect(board().querySelectorAll('[data-endpoint-state="seed"]')).toHaveLength(14)
  })

  it('판이 뜬 뒤 쉬는 틈에 만들어 멈춰 두고(resume: false — 링크로 들어와도 첫 누름 전 오디오 0), 첫 누름의 warm()이 깨운다', () => {
    render(<GameFlow storageKey={KEY} />)
    expect(warm).not.toHaveBeenCalled()
    tick(600)
    expect(warm).toHaveBeenCalledTimes(1)
    expect(warm).toHaveBeenLastCalledWith({ resume: false })
    fireEvent.pointerDown(board(), at([4, 0]))
    expect(warm).toHaveBeenCalledTimes(2)
    expect(warm).toHaveBeenLastCalledWith()
  })

  it('색 지우개: 누르는 칸 44px(h-11 w-11), 점은 24px', () => {
    render(<GameFlow storageKey={KEY} />)
    const erasers = screen.getAllByTestId('flow-eraser')
    expect(erasers).toHaveLength(4)
    for (const b of erasers) {
      expect(b.className).toMatch(/\bh-11\b/)
      expect(b.className).toMatch(/\bw-11\b/)
      expect(b.querySelector('span')!.className).toMatch(/\bh-6 w-6\b/)
    }
  })
})

describe('선 긋기 입력 판정 불변(어느 칸에 들어갔는지)', () => {
  // 예전(main)과 같은 식: 판 rect 기준 floor(x / w × size)를 0..size-1로 자른다. 판 밖이면 무시.
  const oracle = (v: number) => (v < 0 || v > PX ? null : Math.min(SIZE - 1, Math.max(0, Math.floor((v / PX) * SIZE))))
  const xs = [
    ...Array.from({ length: Math.floor(PX / 2) + 1 }, (_, i) => i * 2),
    ...[1, 2, 3, 4, 5].flatMap((k) => [k * CELL - 0.01, k * CELL, k * CELL + 0.01]),
    -0.5,
    -0.01,
    PX + 0.01,
    PX + 3,
  ]
  for (const reduced of [false, true]) {
    it(`가로: amber (4,0)에서 아래 줄을 따라 1~2px 간격·칸 경계 ±0.01px — 그려진 칸 = 예전 식(${reduced ? '움직임 줄이기' : '기본'})`, () => {
      setReduced(reduced)
      render(<GameFlow storageKey={KEY} />)
      for (const x of xs) {
        fireEvent.click(screen.getByRole('button', { name: 'Clear' }))
        fireEvent.pointerDown(board(), at([4, 0]))
        fireEvent.pointerMove(board(), { clientX: x, clientY: 4.5 * CELL, pointerId: 1 })
        fireEvent.pointerUp(board(), { pointerId: 1 })
        const c = oracle(x)
        // 같은 칸(0)·판 밖 = 변화 없음, (4,4)는 magenta 끝점이라 (4,3)에서 멈춘다
        const expected: Cell[] = c === null || c === 0 ? [] : Array.from({ length: Math.min(c, 3) + 1 }, (_, i) => [4, i] as Cell)
        expect(pipeCells('amber'), `x=${x}`).toEqual(expected)
      }
    })
    it(`세로: lime (3,2)에서 가운데 열을 따라 — 그려진 칸 = 예전 식(${reduced ? '움직임 줄이기' : '기본'})`, () => {
      setReduced(reduced)
      render(<GameFlow storageKey={KEY} />)
      for (const y of xs) {
        fireEvent.click(screen.getByRole('button', { name: 'Clear' }))
        fireEvent.pointerDown(board(), at([3, 2]))
        fireEvent.pointerMove(board(), { clientX: 2.5 * CELL, clientY: y, pointerId: 1 })
        fireEvent.pointerUp(board(), { pointerId: 1 })
        const r = oracle(y)
        let expected: Cell[] = []
        if (r === 4) expected = [[3, 2], [4, 2]]
        else if (r !== null && r < 3) expected = Array.from({ length: 4 - r }, (_, i) => [3 - i, 2] as Cell)
        expect(pipeCells('lime'), `y=${y}`).toEqual(expected)
      }
    })
  }
})
