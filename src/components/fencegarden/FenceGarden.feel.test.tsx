import { act, fireEvent, render, renderHook, screen } from '@testing-library/react'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { applyMove, cellSides, hopGoal, initialState, legalMoves, regions, solveHop, type HopMove, type HopState } from '@/lib/games/fencegarden/engine'
import { GARDEN_SET, cutEdges, cutReport, gardenPuzzleAt, leakPaths } from '@/lib/games/fencegarden/garden'
import { setsKey } from '@/lib/games/fencegarden/progress'
import { dailyPuzzle } from '@/lib/games/fencegarden/daily'
import { useFenceAudio } from '@/lib/sound/useFenceAudio'
import { FEEL, hopMotion } from './fenceFeel'
import { FenceGarden } from './FenceGarden'

// 카드 768 — 실제 컴포넌트·실제 훅(useGameSound·useFenceAudio·useReducedMotion)으로 '그럴듯하지만 틀린 결과'를 떨어뜨린다:
// ① 결과 시트가 마지막 울타리와 같은 순간에 떠서 연출을 덮음(진단: FenceGarden.tsx:578) ② 기록이 시트를 기다림(연출 중 떠나면 기록이 사라짐)
// ③ 지연 중 판이 바뀌었는데 예약된 시트·소리가 새 화면에 남음 ④ 연출이 엔진 상태를 바꿈(뛰기 중 말랑 자리·턴 수가 달라짐)
// ⑤ 효과음 0·공용 음소거 무시·새 저장 키 ⑥ 움직임 줄이기인데 움직임이 돌거나 반대로 결과 그림(노란 영역·리본·새는 길)까지 사라짐.

const KEY = 'best:fence-garden'
const DAY = '2026-12-12'

/** 가짜 AudioContext — 만든 수와 오실레이터 시작 주파수만 모은다. */
class FakeCtx {
  static made = 0
  static freqs: number[] = []
  currentTime = 0
  sampleRate = 8000
  state = 'running'
  destination = {}
  constructor() {
    FakeCtx.made++
  }
  private node() {
    return { connect: (n: unknown) => n }
  }
  createOscillator() {
    return { ...this.node(), type: 'sine', frequency: { setValueAtTime: (v: number) => void FakeCtx.freqs.push(v), exponentialRampToValueAtTime: () => {} }, start: () => {}, stop: () => {} }
  }
  createGain() {
    return { ...this.node(), gain: { value: 0, setValueAtTime: () => {}, exponentialRampToValueAtTime: () => {} } }
  }
  createBuffer(_c: number, n: number) {
    return { getChannelData: () => new Float32Array(n) }
  }
  createBufferSource() {
    return { ...this.node(), buffer: null, start: () => {} }
  }
  createBiquadFilter() {
    return { ...this.node(), type: 'bandpass', frequency: { value: 0 } }
  }
  resume() {
    return Promise.resolve()
  }
  suspend() {
    return Promise.resolve()
  }
  close() {
    return Promise.resolve()
  }
}
/** 각 효과음의 첫 음(useFenceAudio) */
const HZ = { aim: 540, hop: 250, fence: 880, blocked: 150, win: 523.25, fewest: 1046.5, lose: 392 }

const realMatchMedia = window.matchMedia
const vibrate = vi.fn()
const setReduced = (reduce: boolean, wide = false) => {
  window.matchMedia = (query: string) =>
    ({ matches: (reduce && query.includes('reduce')) || (wide && query.includes('min-width: 768px')), media: query, onchange: null, addListener: () => {}, removeListener: () => {}, addEventListener: () => {}, removeEventListener: () => {}, dispatchEvent: () => false }) as MediaQueryList
}

beforeEach(() => {
  localStorage.clear()
  vibrate.mockClear()
  FakeCtx.made = 0
  FakeCtx.freqs = []
  ;(window as unknown as { AudioContext: unknown }).AudioContext = FakeCtx
  Object.defineProperty(navigator, 'vibrate', { value: vibrate, configurable: true, writable: true })
  vi.useFakeTimers({ toFake: ['Date', 'setInterval', 'clearInterval', 'setTimeout', 'clearTimeout'] })
  vi.setSystemTime(new Date(`${DAY}T12:00:00Z`))
  setReduced(false)
})
afterEach(() => {
  vi.useRealTimers()
  window.matchMedia = realMatchMedia
  delete (window as unknown as { AudioContext?: unknown }).AudioContext
  localStorage.clear()
})

const board = (label: string) => {
  const el = screen.getByRole('img', { name: label }) as unknown as SVGSVGElement
  el.getBoundingClientRect = () => ({ left: 0, top: 0, width: 368, height: 368, right: 368, bottom: 368, x: 0, y: 0, toJSON: () => ({}) })
  return el
}
const at = (cell: number) => ({ clientX: 14 + (cell % 5) * 68 + 34, clientY: 14 + Math.floor(cell / 5) * 68 + 34, pointerId: 1 })
const DIR = [[0, -60], [60, 0], [0, 60], [-60, 0]]
function tapCell(label: string, cell: number) {
  const b = board(label)
  act(() => {
    fireEvent.pointerDown(b, at(cell))
    fireEvent.pointerUp(b, at(cell))
  })
}
function dragSide(label: string, cell: number, side: number) {
  const b = board(label)
  const p = at(cell)
  const [dx, dy] = DIR[side]
  act(() => {
    fireEvent.pointerDown(b, p)
    fireEvent.pointerMove(b, { ...p, clientX: p.clientX + dx, clientY: p.clientY + dy })
    fireEvent.pointerUp(b, { ...p, clientX: p.clientX + dx, clientY: p.clientY + dy })
  })
}
function playLine(label: string, line: HopMove[]) {
  for (const m of line) {
    tapCell(label, m.to)
    dragSide(label, m.to, cellSides(5, m.to).indexOf(m.fence))
  }
}
const wait = (ms: number) =>
  act(() => {
    vi.advanceTimersByTime(ms)
  })

const ONE = gardenPuzzleAt(0)
const ONE_LINE = solveHop(ONE, 4).line!
/** 1번 판을 턴 한도까지 써서 끝에서 울타리 1개가 모자라는 줄(e2e와 같은 방법, 결정적) */
function shortByOne(): HopMove[] {
  const go = (st: HopState, left: number): HopMove[] | null => {
    if (left === 0) return cutEdges(ONE, st)?.length === 1 && leakPaths(ONE, st).length > 0 ? [] : null
    for (const m of legalMoves(ONE, st)) {
      const next = applyMove(st, m)
      if (hopGoal(ONE, next) || (left > 1 && legalMoves(ONE, next).length === 0)) continue
      const rest = go(next, left - 1)
      if (rest) return [m, ...rest]
    }
    return null
  }
  return go(initialState(ONE), ONE.turns)!
}
const ONE_FAIL = shortByOne()
const B1 = 'Fence Garden #1 board'
const toSet = () => {
  render(<FenceGarden storageKey={KEY} />)
  fireEvent.click(screen.getByRole('button', { name: 'Skip' }))
}
const dialog = (name: string) => screen.queryByRole('dialog', { name })

describe('카드 768 결과 지연 — 기본 움직임', () => {
  it('성공: 기록은 마지막 울타리에서 바로, 결과 시트는 연출(물결·꽃·점프·꽃잎·최소 턴 리본) 뒤 — 1ms 전엔 없다', () => {
    toSet()
    playLine(B1, ONE_LINE)
    // 기록·상태는 바로
    expect(JSON.parse(localStorage.getItem(setsKey(KEY))!).best).toEqual({ [GARDEN_SET[0].seed]: 3 })
    expect(JSON.parse(localStorage.getItem('stats:fence-garden')!)).toMatchObject({ plays: 1, wins: 1 })
    expect(screen.getByTestId('fg-status').getAttribute('data-result')).toBe('fewest')
    expect(screen.getByTestId('fg-status').textContent).toContain('Fewest possible — 3 turns!')
    // 연출: 노란 영역 = 엔진 영역, 칸마다 물결 클래스, 꽃 튀기, 말랑 점프, 꽃잎·고리·리본
    const b = board(B1)
    const end = ONE_LINE.reduce((st, m) => applyMove(st, m), initialState(ONE))
    const reg = regions(5, end.fences)
    const mine = Array.from({ length: 25 }, (_, c) => c).filter((c) => reg[c] === reg[end.pos])
    expect(b.querySelectorAll('[data-mine]')).toHaveLength(mine.length)
    expect(b.querySelectorAll('[data-mine].fgx-wave')).toHaveLength(mine.length)
    expect(b.querySelectorAll('.fgx-pop').length).toBeGreaterThan(0)
    expect(b.querySelector('[data-mood="cheer"]')).toBeTruthy()
    for (const fx of ['petals', 'ring', 'fewest']) expect(b.querySelector(`[data-fx="${fx}"]`), fx).toBeTruthy()
    expect(b.querySelector('[data-fx="fewest"]')!.getAttribute('class')).toBe('fgx-ribbon')
    // 시트
    expect(dialog('Result')).toBeNull()
    wait(FEEL.winSheetMs - 1)
    expect(dialog('Result')).toBeNull()
    wait(1)
    expect(dialog('Result')).toBeTruthy()
    expect(screen.getByTestId('fg-share').textContent).toBe('Fence Garden #1 — 3 turns (fewest: 3)')
  })

  it('실패: 새는 길 흐름·모자란 변 깜빡·시무룩 → loseSheetMs 뒤 실패 시트 · Undo 1로 판이 다시 열리면 시트가 닫히고, 다시 끝나면 또 연출 뒤', () => {
    toSet()
    playLine(B1, ONE_FAIL)
    const b = board(B1)
    const endSt = ONE_FAIL.reduce((st, m) => applyMove(st, m), initialState(ONE))
    expect(screen.getByTestId('fg-status').getAttribute('data-result')).toBe('lose')
    expect(b.querySelectorAll('[data-fx="leak-flow"].fgx-leak')).toHaveLength(leakPaths(ONE, endSt).length)
    expect(b.querySelectorAll('[data-cut].fgx-blink')).toHaveLength(1)
    expect(b.querySelector('[data-mood="sulk"]')).toBeTruthy()
    expect(dialog('Out of turns')).toBeNull()
    wait(FEEL.loseSheetMs - 1)
    expect(dialog('Out of turns')).toBeNull()
    wait(1)
    expect(dialog('Out of turns')).toBeTruthy()
    fireEvent.click(screen.getByRole('button', { name: '↶ Undo 1' }))
    expect(dialog('Out of turns')).toBeNull()
    expect(screen.getByTestId('fg-turns').textContent).toBe(`Turn ${ONE.turns} of ${ONE.turns} · fewest 3`)
    playLine(B1, ONE_FAIL.slice(-1))
    expect(dialog('Out of turns')).toBeNull() // 앞 판의 '띄움'이 남지 않는다
    wait(FEEL.loseSheetMs)
    expect(dialog('Out of turns')).toBeTruthy()
  })

  it('Again 뒤 같은 턴으로 다시 풀어도 결과 시트는 또 연출 뒤', () => {
    toSet()
    playLine(B1, ONE_LINE)
    wait(FEEL.winSheetMs)
    fireEvent.click(screen.getByRole('button', { name: 'Again' }))
    expect(dialog('Result')).toBeNull()
    expect(screen.getByTestId('fg-turns').textContent).toBe('Turn 1 of 5 · fewest 3')
    playLine(B1, ONE_LINE)
    expect(dialog('Result')).toBeNull()
    wait(FEEL.winSheetMs)
    expect(dialog('Result')).toBeTruthy()
  })

  it('지연 중 판을 떠나면(오늘의 정원 → ← 12 gardens) 예약된 시트·소리가 새 화면에 남지 않고, 기록은 이미 남아 있다', () => {
    localStorage.setItem(setsKey(KEY), JSON.stringify({ v: 2, cur: GARDEN_SET[1].seed, best: { [GARDEN_SET[0].seed]: 3 }, open: [], legacy: null, notice: false }))
    const err = vi.spyOn(console, 'error').mockImplementation(() => {})
    render(<FenceGarden storageKey={KEY} />)
    fireEvent.click(screen.getByTestId('fg-today'))
    const p = dailyPuzzle(DAY)
    const label = screen.getByTestId('fg-daily').querySelector('svg[role="img"]')!.getAttribute('aria-label')!
    playLine(label, solveHop(p, 4).line!)
    expect(JSON.parse(localStorage.getItem('best:fence-garden:daily')!)).toEqual({ date: DAY, turns: p.min })
    wait(200)
    const heard = FakeCtx.freqs.length
    fireEvent.click(screen.getByRole('button', { name: '← 12 gardens' }))
    expect(screen.queryByTestId('fg-daily')).toBeNull()
    wait(5000)
    expect(FakeCtx.freqs.length).toBe(heard) // 남은 꽃·차임 소리 0
    expect(screen.queryByRole('dialog')).toBeNull()
    expect(screen.getByTestId('fg-play').getAttribute('data-over')).toBeNull()
    expect(err).not.toHaveBeenCalled()
    err.mockRestore()
  })
})

describe('카드 768 리뷰 회귀', () => {
  it('오늘의 정원을 끝내고 결과를 보는 동안 분 시계·탭 복귀로 다시 그려져도 판 끝 소리·진동·시트 예약이 다시 걸리지 않는다', () => {
    localStorage.setItem(setsKey(KEY), JSON.stringify({ v: 2, cur: GARDEN_SET[1].seed, best: { [GARDEN_SET[0].seed]: 3 }, open: [], legacy: null, notice: false }))
    render(<FenceGarden storageKey={KEY} />)
    fireEvent.click(screen.getByTestId('fg-today'))
    const label = screen.getByTestId('fg-daily').querySelector('svg[role="img"]')!.getAttribute('aria-label')!
    const before = vibrate.mock.calls.length
    playLine(label, solveHop(dailyPuzzle(DAY), 4).line!)
    // 시트 예약 중 분 시계가 돌아도 시트 시각이 밀리지 않는다
    wait(FEEL.winSheetMs - 1)
    expect(dialog('Result')).toBeNull()
    wait(1)
    expect(dialog('Result')).toBeTruthy()
    wait(2000)
    const heard = FakeCtx.freqs.length
    const buzzed = vibrate.mock.calls.length
    expect(buzzed).toBeGreaterThan(before)
    wait(3 * 60_000) // 분 시계 3번
    act(() => {
      document.dispatchEvent(new Event('visibilitychange'))
    })
    wait(2000)
    expect(FakeCtx.freqs.length).toBe(heard)
    expect(vibrate.mock.calls.length).toBe(buzzed)
    expect(dialog('Result')).toBeTruthy()
  })

  it('실패 상태 줄은 실패 시트 제목과 같은 까닭을 말한다 — 꽃이 잘린 끝(severed)·상한 초과(overCap)·한 변 모자란 끝', () => {
    // 1번 판을 턴 한도까지 써서 꽃이 말랑이 영역 밖으로 잘린 끝(severed)과 울타리 상한 초과(overCap)를 엔진에서 찾는다(카드 621)
    const findEnd = (reason: 'severed' | 'overCap') => {
      const go = (st: HopState, left: number): HopMove[] | null => {
        if (left === 0) {
          if (reason === 'severed') {
            const reg = regions(ONE.n, st.fences)
            if (!ONE.flowers.some((f) => reg[f] !== reg[st.pos])) return null
          }
          return cutReport(ONE, st).reason === reason && leakPaths(ONE, st).length > 0 ? [] : null
        }
        for (const m of legalMoves(ONE, st)) {
          const next = applyMove(st, m)
          if (hopGoal(ONE, next) || (left > 1 && legalMoves(ONE, next).length === 0)) continue
          const rest = go(next, left - 1)
          if (rest) return [m, ...rest]
        }
        return null
      }
      return go(initialState(ONE), ONE.turns)
    }
    const severedLine = findEnd('severed')
    const overCapLine = findEnd('overCap')
    expect(severedLine, '꽃 잘림 + 가시 새는 끝이 1번 판에 있다').toBeTruthy()
    expect(overCapLine, '상한 초과 + 가시 새는 끝이 1번 판에 있다').toBeTruthy()
    setReduced(true)
    toSet()
    playLine(B1, severedLine!)
    expect(screen.getByRole('dialog', { name: 'Out of turns' }).querySelector('h3')!.textContent).toBe('A flower got cut off')
    expect(screen.getByTestId('fg-status').textContent).toContain('A flower is fenced off')
    // 상한 초과(꽃은 안전, 4개 초과는 울타리 부족)는 시트 제목·상태 줄 모두 가시 이야기(꽃 잘림 오표시 0)
    fireEvent.click(screen.getByRole('button', { name: 'Try again' }))
    playLine(B1, overCapLine!)
    const overCapTitle = screen.getByRole('dialog', { name: 'Out of turns' }).querySelector('h3')!.textContent!
    expect(overCapTitle).toMatch(/burr.*reach/i)
    expect(overCapTitle).not.toMatch(/cut off/i)
    expect(screen.getByTestId('fg-status').textContent).toContain(overCapTitle)
    // 한 변 모자란 끝은 둘 다 '한 변'
    fireEvent.click(screen.getByRole('button', { name: 'Try again' }))
    playLine(B1, ONE_FAIL)
    expect(screen.getByRole('dialog', { name: 'Out of turns' }).querySelector('h3')!.textContent).toBe('One fence short')
    expect(screen.getByTestId('fg-status').textContent).toContain('So close — a burr gets through')
  })

  it('md 이상 낮은 화면: 결과 카드가 잘리면 잘린 만큼만 올리되 판 묶음 위끝은 사이트 머리(80px) 밑으로 안 들어간다', () => {
    setReduced(false, true)
    const scrollBy = vi.fn()
    const realScrollBy = window.scrollBy
    window.scrollBy = scrollBy as unknown as typeof window.scrollBy
    const realH = window.innerHeight
    Object.defineProperty(window, 'innerHeight', { value: 600, configurable: true })
    let sectionTop = 100
    const rect = vi.spyOn(HTMLElement.prototype, 'getBoundingClientRect').mockImplementation(function (this: HTMLElement) {
      const r = (top: number, bottom: number) => ({ top, bottom, left: 0, right: 0, width: 0, height: bottom - top, x: 0, y: top, toJSON: () => ({}) })
      if (this.getAttribute('role') === 'dialog') return r(400, 700)
      if (this.tagName === 'SECTION') return r(sectionTop, 900)
      return r(0, 0)
    })
    try {
      toSet()
      playLine(B1, ONE_LINE)
      wait(FEEL.winSheetMs)
      // 잘린 만큼 = 700 + 8 − 600 = 108, 머리 선 = 100 − 80 = 20 → 20만
      expect(scrollBy).toHaveBeenLastCalledWith({ top: 20, behavior: 'smooth' })
      scrollBy.mockClear()
      fireEvent.click(screen.getByRole('button', { name: 'Again' }))
      sectionTop = 300
      playLine(B1, ONE_LINE)
      wait(FEEL.winSheetMs)
      expect(scrollBy).toHaveBeenLastCalledWith({ top: 108, behavior: 'smooth' })
    } finally {
      rect.mockRestore()
      window.scrollBy = realScrollBy
      Object.defineProperty(window, 'innerHeight', { value: realH, configurable: true })
    }
  })

  it('폰: 시트가 판 아랫줄을 덮으면 그만큼 문서를 올린다(판 위끝은 머리 64px 밑으로 안 넣음)', () => {
    const scrollBy = vi.fn()
    const realScrollBy = window.scrollBy
    window.scrollBy = scrollBy as unknown as typeof window.scrollBy
    const realH = window.innerHeight
    Object.defineProperty(window, 'innerHeight', { value: 844, configurable: true })
    const oh = vi.spyOn(HTMLElement.prototype, 'offsetHeight', 'get').mockImplementation(function (this: HTMLElement) {
      return this.getAttribute('role') === 'dialog' ? 231 : 0
    })
    try {
      toSet()
      playLine(B1, ONE_LINE)
      // 판이 y 300~658에 있다고 둔다 → 시트 위끝 844 − 231 = 613 → 658 + 8 − 613 = 53 올림(머리 선 300 − 64 = 236보다 작음)
      board(B1).getBoundingClientRect = () => ({ left: 0, top: 300, width: 358, height: 358, right: 358, bottom: 658, x: 0, y: 300, toJSON: () => ({}) })
      wait(FEEL.winSheetMs)
      expect(scrollBy).toHaveBeenLastCalledWith({ top: 53, behavior: 'smooth' })
    } finally {
      oh.mockRestore()
      window.scrollBy = realScrollBy
      Object.defineProperty(window, 'innerHeight', { value: realH, configurable: true })
    }
  })
})

describe('카드 768 연출 상태는 엔진 상태와 따로', () => {
  it('뛰기: 말랑 자리(엔진)는 누른 순간 바뀌고, 그림만 출발 칸에서 포물선으로 온다 · 막힌 변으로 끌면 부딪힘(턴·울타리 그대로) · 울타리는 자라며 흙먼지', () => {
    toSet()
    const b = board(B1)
    const from = ONE.start
    tapCell(B1, from) // 제자리 뛰기
    expect(b.querySelector('[data-mallang]')!.getAttribute('data-mallang')).toBe(String(from))
    expect(b.getAttribute('data-phase')).toBe('fence')
    // 막힌 변: 시작 칸(오른쪽 아래 모서리)의 오른쪽 = 판 테두리
    expect(cellSides(5, from)[1]).toBeNull()
    dragSide(B1, from, 1)
    expect(b.querySelector('[data-mood="bump"]')).toBeTruthy()
    expect(b.querySelector('[data-fx="bump"]')).toBeTruthy()
    expect(b.querySelectorAll('[data-fence="mine"]')).toHaveLength(0)
    expect(screen.getByTestId('fg-turns').textContent).toBe('Turn 1 of 5 · fewest 3')
    expect(FakeCtx.freqs).toContain(HZ.blocked)
    // 1번 해의 첫 수: 뛰기 그림은 출발 칸 기준 거리만큼에서 시작
    fireEvent.click(screen.getByRole('button', { name: '↶ Undo' }))
    const m = ONE_LINE[0]
    tapCell(B1, m.to)
    expect(b.querySelector('[data-mallang]')!.getAttribute('data-mallang')).toBe(String(m.to))
    const move = b.querySelector('[data-mallang] > g') as SVGGElement
    expect(move.getAttribute('class')).toBe('fgx-move')
    const hm = hopMotion(from, m.to)
    expect(move.style.getPropertyValue('--hx')).toBe(`${hm.dx}px`)
    expect(move.style.getPropertyValue('--hy')).toBe(`${hm.dy}px`)
    expect(move.style.getPropertyValue('--fly')).toBe(`${hm.flightMs}ms`)
    dragSide(B1, m.to, cellSides(5, m.to).indexOf(m.fence))
    const fence = b.querySelector(`[data-fence="mine"][data-edge="${m.fence}"]`)!
    expect(fence.getAttribute('class')).toMatch(/^fgx-grow-[hv]$/)
    expect(b.querySelector('[data-fx="dust"]')).toBeTruthy()
    expect(screen.getByTestId('fg-turns').textContent).toBe('Turn 2 of 5 · fewest 3')
  })
})

describe('카드 768 소리·진동', () => {
  it('첫 누름 전엔 소리 장치 0 · 뛰기·울타리·꽃·차임·최소 턴 소리와 진동 · 실패음', () => {
    toSet()
    expect(FakeCtx.made).toBe(0)
    playLine(B1, ONE_LINE)
    expect(FakeCtx.made).toBe(1)
    expect(FakeCtx.freqs).toContain(HZ.hop)
    expect(FakeCtx.freqs).toContain(HZ.fence)
    expect(vibrate).toHaveBeenCalledWith(10)
    expect(vibrate).toHaveBeenCalledWith(15)
    expect(FakeCtx.freqs).not.toContain(HZ.win)
    wait(FEEL.winSheetMs)
    expect(FakeCtx.freqs).toContain(HZ.win)
    expect(FakeCtx.freqs).toContain(HZ.fewest)
    fireEvent.click(screen.getByRole('button', { name: 'Again' }))
    playLine(B1, ONE_FAIL)
    wait(FEEL.loseSheetMs)
    expect(FakeCtx.freqs).toContain(HZ.lose)
  })

  it('소리 장치는 게임 안 첫 누름(시범 Skip 버튼 포함)에서 한 번만 열린다 — 판 위 첫 뛰기와 겹치지 않게 · 음소거면 안 연다', () => {
    const { unmount } = render(<FenceGarden storageKey={KEY} />)
    fireEvent.pointerDown(screen.getByRole('button', { name: 'Skip' }))
    expect(FakeCtx.made).toBe(1)
    fireEvent.click(screen.getByRole('button', { name: 'Skip' }))
    playLine(B1, ONE_LINE.slice(0, 1))
    expect(FakeCtx.made).toBe(1)
    unmount()
    localStorage.setItem('minigames:muted', '1')
    render(<FenceGarden storageKey={KEY} />)
    fireEvent.pointerDown(screen.getByTestId('fence-garden'))
    expect(FakeCtx.made).toBe(1)
  })

  it('화면을 여는 동안 쉬는 틈(warm)에 소리 없이 하나 미리 만들고, 첫 누름은 새로 만들지 않고 그 장치로 소리를 낸다 · 음소거면 미리 만들지 않는다', () => {
    const { unmount } = render(<FenceGarden storageKey={KEY} />)
    wait(200)
    expect(FakeCtx.made).toBe(1)
    expect(FakeCtx.freqs).toEqual([])
    fireEvent.click(screen.getByRole('button', { name: 'Skip' }))
    playLine(B1, ONE_LINE.slice(0, 1))
    expect(FakeCtx.made).toBe(1)
    expect(FakeCtx.freqs).toContain(HZ.hop)
    unmount()
    FakeCtx.made = 0
    localStorage.setItem('minigames:muted', '1')
    render(<FenceGarden storageKey={KEY} />)
    wait(1000)
    expect(FakeCtx.made).toBe(0)
  })

  it('공용 음소거(minigames:muted)면 소리·진동 0, 새 저장 키 0 — 판마다 따로 두지 않는다', () => {
    toSet()
    fireEvent.click(screen.getByRole('button', { name: 'Mute sound' }))
    expect(localStorage.getItem('minigames:muted')).toBe('1')
    expect(screen.getByRole('button', { name: 'Unmute sound' }).getAttribute('aria-pressed')).toBe('true')
    playLine(B1, ONE_LINE)
    wait(FEEL.winSheetMs)
    expect(FakeCtx.made).toBe(0)
    expect(FakeCtx.freqs).toEqual([])
    expect(vibrate).not.toHaveBeenCalled()
    // 키: 진행(:sets)·승수(stats:)·방문 id(vid, 공용 hit.ts — 전부터 쓰던 것) + 공용 음소거 하나. 이 게임만의 새 키 0
    expect(Object.keys(localStorage).sort()).toEqual(['best:fence-garden:sets', 'minigames:muted', 'stats:fence-garden', 'vid'])
  })
})

describe('카드 768 움직임 줄이기', () => {
  beforeEach(() => setReduced(true))

  it('성공: 결과 시트가 바로, 큰 움직임 0(뛰기·물결·튀기·점프·꽃잎·고리·먼지) — 노란 영역·최소 턴 리본·상태 줄·차임은 그대로', () => {
    toSet()
    playLine(B1, ONE_LINE)
    expect(dialog('Result')).toBeTruthy()
    const b = board(B1)
    expect(b.querySelectorAll('[class*="fgx-"]')).toHaveLength(0)
    for (const fx of ['petals', 'ring', 'dust']) expect(b.querySelector(`[data-fx="${fx}"]`), fx).toBeNull()
    expect(b.querySelectorAll('[data-mine]').length).toBeGreaterThan(0)
    expect(b.querySelector('[data-fx="fewest"]')).toBeTruthy()
    expect(screen.getByTestId('fg-status').getAttribute('data-result')).toBe('fewest')
    expect(FakeCtx.freqs).toContain(HZ.win)
  })

  it('실패: 실패 시트 바로, 새는 길 점·모자란 변은 그대로(흐름·깜빡·시무룩 0)', () => {
    toSet()
    playLine(B1, ONE_FAIL)
    expect(dialog('Out of turns')).toBeTruthy()
    const b = board(B1)
    expect(b.querySelectorAll('[class*="fgx-"]')).toHaveLength(0)
    expect(b.querySelectorAll('[data-fx="leak-flow"]').length).toBeGreaterThan(0)
    expect(b.querySelectorAll('[data-cut]')).toHaveLength(1)
    expect(FakeCtx.freqs).toContain(HZ.lose)
  })
})

describe('카드 768 Gate C 리마스터 회귀(5대 처방)', () => {
  it('처방 1: SoundToggle이 TopBar 우측 44px(min-h-11 min-w-11)에 위치하고 TurnDots 행에서 분리되어 있다', () => {
    toSet()
    const soundBtn = screen.getByTestId('fg-sound')
    const cls = soundBtn.className.split(/\s+/)
    expect(cls).toContain('min-h-11')
    expect(cls).toContain('min-w-11')
    expect(screen.getByTestId('fg-turns').parentElement!.querySelector('[data-testid="fg-sound"]')).toBeNull()
  })

  it('처방 2: 막힌 변 드래그 뒤 열린 변 선택 또는 중앙 취소 시 feel.bump 빨간 잔상이 즉시 제거된다', () => {
    toSet()
    const b = board(B1)
    const from = ONE.start
    // 시작 칸(24 = 오른쪽 아래 모서리): 오른쪽(1) 막힘, 위(0) 또는 왼쪽(3) 열림
    const openSide = cellSides(5, from).findIndex((e) => e !== null && !ONE.fixed.includes(e))
    expect(cellSides(5, from)[1]).toBeNull()
    expect(openSide).toBeGreaterThanOrEqual(0)

    tapCell(B1, from)
    // 2단계 진입 직후 핸들 점에 fgx-open-in 동기화 클래스가 적용된다
    expect(b.querySelectorAll('.fgx-open-in [data-dot]').length).toBeGreaterThan(0)

    const p = at(from)
    const [bx, by] = DIR[1]
    const [ox, oy] = DIR[openSide]
    // 1) 막힌 변으로 끔 → bump 표시, 이어서 열린 변으로 끔 → 빨간 잔상 즉시 제거 + preview 양끝 예고점 표시
    act(() => {
      fireEvent.pointerDown(b, p)
      fireEvent.pointerMove(b, { ...p, clientX: p.clientX + bx, clientY: p.clientY + by })
    })
    expect(b.querySelector('[data-fx="bump"]')).toBeTruthy()
    expect(b.querySelector('[data-mood="bump"]')).toBeTruthy()
    act(() => {
      fireEvent.pointerMove(b, { ...p, clientX: p.clientX + ox, clientY: p.clientY + oy })
    })
    expect(b.querySelector('[data-fx="bump"]')).toBeNull()
    expect(b.querySelector('[data-mood="bump"]')).toBeNull()
    expect(b.querySelectorAll('[data-preview-post]')).toHaveLength(2)

    // 2) 다시 막힌 변 → 중앙으로 돌아와 취소(side === null) → 빨간 잔상 즉시 제거
    act(() => {
      fireEvent.pointerMove(b, { ...p, clientX: p.clientX + bx, clientY: p.clientY + by })
    })
    expect(b.querySelector('[data-fx="bump"]')).toBeTruthy()
    act(() => {
      fireEvent.pointerMove(b, { ...p, clientX: p.clientX + 2, clientY: p.clientY + 2 })
      fireEvent.pointerUp(b, { ...p, clientX: p.clientX + 2, clientY: p.clientY + 2 })
    })
    expect(b.querySelector('[data-fx="bump"]')).toBeNull()
    expect(b.querySelector('[data-mood="bump"]')).toBeNull()
  })

  it('처방 2·3: 2톤 흙먼지(#b8844c+#fff3dc), 유휴 생명감(말랑 호흡·꽃 살랑·가시 펄스), 시범 펄스/드래그 및 1→2 전환 SVG 재사용', () => {
    render(<FenceGarden storageKey={KEY} />)
    const demo1Svg = screen.getByRole('img', { name: 'Demo garden: hop step' })
    expect(demo1Svg.querySelector('.fgx-finger-ring')).toBeTruthy()
    expect(demo1Svg.querySelector('.fgx-idle-bob')).toBeTruthy()
    expect(demo1Svg.querySelector('.fgx-sway')).toBeTruthy()
    expect(demo1Svg.querySelector('.fgx-bramble')).toBeTruthy()

    // DemoHop → DemoFence 전환 시 같은 SVG 트리를 재사용해 1프레임 이미지 깜빡임 방지
    fireEvent.click(screen.getByRole('button', { name: 'Next: fence →' }))
    const demo2Svg = screen.getByRole('img', { name: 'Demo garden: fence step' })
    expect(demo2Svg).toBe(demo1Svg)
    expect(demo2Svg.querySelector('.fgx-finger-drag')).toBeTruthy()

    // 울타리 착지 시 2톤 흙먼지, 승리 시 프레임 미세 바운스
    fireEvent.click(screen.getByRole('button', { name: 'Skip' }))
    playLine(B1, ONE_LINE)
    const b = board(B1)
    const dustFills = [...b.querySelectorAll('[data-fx="dust"] circle')].map((c) => c.getAttribute('fill'))
    expect(dustFills).toContain('#b8844c')
    expect(dustFills).toContain('#fff3dc')
    expect(b.querySelector('.fgx-win-thump')).toBeTruthy()
  })

  it('처방 4·5: 키보드 단축키(Z/Backspace/R/M/Escape), 입력 포커스·피커·숨긴 화면 격리, 음소거 해제 확인 톤', () => {
    toSet()
    const m0 = ONE_LINE[0]
    tapCell(B1, m0.to)
    expect(board(B1).getAttribute('data-phase')).toBe('fence')

    // Z로 Undo(② → ①)
    fireEvent.keyDown(window, { key: 'z' })
    expect(board(B1).getAttribute('data-phase')).toBe('hop')

    // 한 턴 완료 후 Backspace로 Undo
    playLine(B1, [m0])
    expect(screen.getByTestId('fg-turns').textContent).toBe('Turn 2 of 5 · fewest 3')
    fireEvent.keyDown(window, { key: 'Backspace' })
    expect(screen.getByTestId('fg-turns').textContent).toBe('Turn 1 of 5 · fewest 3')

    // 한 턴 완료 후 R로 Restart
    playLine(B1, [m0])
    expect(screen.getByTestId('fg-turns').textContent).toBe('Turn 2 of 5 · fewest 3')
    fireEvent.keyDown(window, { key: 'r' })
    expect(screen.getByTestId('fg-turns').textContent).toBe('Turn 1 of 5 · fewest 3')

    // M으로 음소거 토글, 다시 M으로 음소거 해제 시 확인 'aim' 톤 1회
    FakeCtx.freqs = []
    fireEvent.keyDown(window, { key: 'm' })
    expect(screen.getByTestId('fg-sound').getAttribute('aria-pressed')).toBe('true')
    expect(FakeCtx.freqs).toEqual([])
    fireEvent.keyDown(window, { key: 'm' })
    expect(screen.getByTestId('fg-sound').getAttribute('aria-pressed')).toBe('false')
    expect(FakeCtx.freqs).toContain(HZ.aim)

    // 피커 열림 시 Z/R/M 무시, Escape로 닫기
    fireEvent.click(screen.getByRole('button', { name: /Garden 1 of 12/ }))
    expect(screen.getByTestId('fg-picker')).toBeTruthy()
    fireEvent.keyDown(window, { key: 'm' })
    expect(screen.getByTestId('fg-sound').getAttribute('aria-pressed')).toBe('false')
    fireEvent.keyDown(window, { key: 'Escape' })
    expect(screen.queryByTestId('fg-picker')).toBeNull()

    // 입력 필드 포커스 시 단축키 무시
    const input = document.createElement('input')
    document.body.appendChild(input)
    try {
      input.focus()
      fireEvent.keyDown(input, { key: 'm' })
      expect(screen.getByTestId('fg-sound').getAttribute('aria-pressed')).toBe('false')
    } finally {
      input.remove()
    }

    // 오늘의 정원 열림 중(hidden play 동시 마운트) M 키가 이중 토글되지 않는다
    fireEvent.click(screen.getByTestId('fg-today'))
    expect(screen.getByTestId('fg-daily')).toBeTruthy()
    fireEvent.keyDown(window, { key: 'm' })
    expect(screen.getAllByTestId('fg-sound').every((el) => el.getAttribute('aria-pressed') === 'true')).toBe(true)
  })

  it('처방 5: useFenceAudio 마스터 4200Hz/Q=0.6 lowpass 필터, createBiquadFilter 미구현 폴백, 예외 안전성(suspend/resume/render/vibrate)', async () => {
    const filters: { type: string; frequency: { value: number }; Q: { value: number } }[] = []
    class WarmCtx {
      state = 'running'
      currentTime = 0
      sampleRate = 8000
      destination = {}
      createGain() {
        return { gain: { value: 0, setValueAtTime() {}, exponentialRampToValueAtTime() {} }, connect: (n: unknown) => n }
      }
      createBiquadFilter() {
        const f = { type: 'bandpass', frequency: { value: 0 }, Q: { value: 0 }, connect: (n: unknown) => n }
        filters.push(f)
        return f
      }
      createOscillator() {
        return { type: 'sine', frequency: { setValueAtTime() {}, exponentialRampToValueAtTime() {} }, connect: (n: unknown) => n, start() {}, stop() {} }
      }
      createBuffer(_c: number, n: number) {
        return { getChannelData: () => new Float32Array(n) }
      }
      createBufferSource() {
        return { buffer: null, connect: (n: unknown) => n, start() {} }
      }
      resume() { return Promise.resolve() }
      suspend() { return Promise.resolve() }
      close() { return Promise.resolve() }
    }
    ;(window as unknown as { AudioContext: unknown }).AudioContext = WarmCtx
    const warmHook = renderHook(() => useFenceAudio(false))
    act(() => warmHook.result.current.unlock())
    expect(filters).toHaveLength(1)
    expect(filters[0].type).toBe('lowpass')
    expect(filters[0].frequency.value).toBe(4200)
    expect(filters[0].Q.value).toBe(0.6)
    warmHook.unmount()

    // createBiquadFilter 없는 최소 컨텍스트 폴백
    let connectedToDest = false
    class MinimalCtx {
      state = 'running'
      currentTime = 0
      sampleRate = 8000
      destination = {}
      createGain() {
        return {
          gain: { value: 0, setValueAtTime() {}, exponentialRampToValueAtTime() {} },
          connect: (n: unknown) => {
            if (n === this.destination) connectedToDest = true
            return n
          },
        }
      }
      createOscillator() {
        return { type: 'sine', frequency: { setValueAtTime() {}, exponentialRampToValueAtTime() {} }, connect: (n: unknown) => n, start() {}, stop() {} }
      }
      createBuffer(_c: number, n: number) {
        return { getChannelData: () => new Float32Array(n) }
      }
      createBufferSource() {
        return { buffer: null, connect: (n: unknown) => n, start() {} }
      }
      resume() { return Promise.resolve() }
      suspend() { return Promise.resolve() }
      close() { return Promise.resolve() }
    }
    ;(window as unknown as { AudioContext: unknown }).AudioContext = MinimalCtx
    const minHook = renderHook(() => useFenceAudio(false))
    expect(() => {
      act(() => {
        minHook.result.current.unlock()
        minHook.result.current.play('fence')
      })
    }).not.toThrow()
    expect(connectedToDest).toBe(true)
    minHook.unmount()

    // 예외 안전성: createOscillator throw, suspend/resume reject, vibrate throw
    class FlakyCtx {
      state = 'running'
      currentTime = 0
      sampleRate = 8000
      destination = {}
      createGain() {
        return { gain: { value: 0 }, connect: (n: unknown) => n }
      }
      createOscillator() {
        throw new Error('osc boom')
      }
      resume() { return Promise.reject(new Error('resume boom')) }
      suspend() { return Promise.reject(new Error('suspend boom')) }
      close() { return Promise.resolve() }
    }
    ;(window as unknown as { AudioContext: unknown }).AudioContext = FlakyCtx
    Object.defineProperty(navigator, 'vibrate', {
      configurable: true,
      writable: true,
      value: () => { throw new Error('vibrate denied') },
    })
    const flaky = renderHook(() => useFenceAudio(false))
    expect(() => {
      act(() => {
        flaky.result.current.unlock()
        flaky.result.current.play('hop')
        flaky.result.current.confirmUnmute()
        flaky.result.current.buzz(15)
      })
    }).not.toThrow()
    Object.defineProperty(document, 'hidden', { configurable: true, get: () => true })
    act(() => void document.dispatchEvent(new Event('visibilitychange')))
    Object.defineProperty(document, 'hidden', { configurable: true, get: () => false })
    act(() => void document.dispatchEvent(new Event('visibilitychange')))
    await Promise.resolve()
    delete (document as unknown as { hidden?: boolean }).hidden
    flaky.unmount()
  })
})
