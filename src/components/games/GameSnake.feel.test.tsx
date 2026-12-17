import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { act, fireEvent, render, screen } from '@testing-library/react'

vi.mock('@/lib/hit', () => ({ sendHit: vi.fn() }))
// 소리는 호출만 본다. warm = 공용 훅의 opt-in(카드 767) — 언제 부르는지만 확인.
const sound = vi.hoisted(() => ({ play: vi.fn(), warm: vi.fn() }))
vi.mock('@/lib/sound/useGameSound', () => ({
  useGameSound: () => ({ play: sound.play, warm: sound.warm, muted: false, toggleMuted: () => {} }),
}))

import { GameSnake, DEATH_REVEAL_MS } from './GameSnake'
import { EAT_FX_MS } from './snakeFeel'
import { changeDir, GRID, newSnakeGame, tick, type Dir, type SnakeState } from '@/lib/games/snake/engine'

// 카드 780 Snake 1차 — 실제 컴포넌트로: 화면 보간이 엔진(틱 간격·입력 반영 시점·충돌)을 바꾸지 않는지,
// 첫 사과 멈칫(warm), 먹기·죽음 연출, 결과 창 지연·취소, 움직임 줄이기.
const TICK_MS = 130
const KEY: Record<Dir, string> = { up: 'ArrowUp', down: 'ArrowDown', left: 'ArrowLeft', right: 'ArrowRight' }

function rng(seed: number) {
  let a = seed >>> 0
  return () => {
    a = (a + 0x6d2b79f5) >>> 0
    let t = a
    t = Math.imul(t ^ (t >>> 15), t | 1)
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61)
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296
  }
}

const mm = window.matchMedia
function setReduced(on: boolean) {
  window.matchMedia = ((q: string) => ({ ...mm(q), matches: on && q.includes('reduce') })) as typeof window.matchMedia
}
const wait = (ms: number) =>
  act(() => {
    vi.advanceTimersByTime(ms)
  })

/** DOM 칸에서 읽은 엔진 상태(머리·몸 칸 집합·사과·점수·방향·끝). */
type Snap = { head: string; body: string; food: string; score: number; dir: string; over: boolean }
function domSnap(): Snap {
  const board = screen.getByTestId('snake-board')
  const cells = Array.from(board.children).filter((e) => e.tagName === 'DIV' && !e.hasAttribute('data-play-zone')).slice(0, GRID * GRID) as HTMLElement[]
  const at = (i: number) => `${i % GRID},${Math.floor(i / GRID)}`
  const head = cells.findIndex((c) => c.dataset.testid === 'snake-head')
  const body = cells.flatMap((c, i) => (c.dataset.snake === 'body' ? [at(i)] : [])).sort().join(' ')
  return {
    head: at(head),
    body,
    food: at(cells.findIndex((c) => c.dataset.testid === 'snake-food')),
    score: Number(screen.getByTestId('score').textContent?.replace(/\D/g, '')),
    dir: cells[head].dataset.dir ?? '',
    over: !!screen.queryByTestId('snake-crash-mark'),
  }
}
function engineSnap(s: SnakeState): Snap {
  return {
    head: `${s.snake[0].x},${s.snake[0].y}`,
    body: s.snake.slice(1).map((p) => `${p.x},${p.y}`).sort().join(' '),
    food: `${s.food.x},${s.food.y}`,
    score: s.score,
    dir: s.dir,
    over: s.over,
  }
}

/** 입력 열: 첫 입력 = 0ms(그때 틱 시계가 시작), 나머지는 틱 경계가 아닌 아무 ms. 사과를 쫓는 손 + 가끔 엉뚱한 키·한 틱 안 두 키. */
type Input = { at: number; dir: Dir }
function makeInputs(seed: number): { inputs: Input[]; ref: Snap[] } {
  const r = rng(seed)
  const pick = rng(seed + 99)
  let s = newSnakeGame(r)
  const inputs: Input[] = [{ at: 0, dir: 'up' }]
  s = changeDir(s, 'up')
  const ref: Snap[] = []
  const ALL: Dir[] = ['up', 'down', 'left', 'right']
  // 다음 틱에 안 죽는 입력만(엔진으로 미리 본다) — 긴 판을 만들려고. 반대·같은 방향 키(엔진이 버림)도 섞인다.
  const safe = (st: SnakeState, d: Dir) => !tick(changeDir(st, d), () => 0).over
  for (let k = 1; k <= 160 && !s.over; k++) {
    // 이 틱 안(130(k-1), 130k) 입력 0~2개
    const n = pick() < 0.45 ? 0 : pick() < 0.8 ? 1 : 2
    const times = Array.from({ length: n }, () => 130 * (k - 1) + 1 + Math.floor(pick() * 127)).sort((a, b) => a - b)
    for (const at of times) {
      const h = s.snake[0]
      const chase: Dir = s.food.x > h.x ? 'right' : s.food.x < h.x ? 'left' : s.food.y > h.y ? 'down' : 'up'
      const want = pick() < 0.2 ? ALL[Math.floor(pick() * 4)] : chase
      const dir = [want, ...ALL].find((d) => safe(s, d))
      if (!dir) continue
      inputs.push({ at, dir })
      s = changeDir(s, dir)
    }
    if (tick(s, () => 0).over) {
      const rescue = ALL.find((d) => safe(s, d))
      if (rescue) {
        const at = 130 * k - 1
        inputs.push({ at, dir: rescue })
        s = changeDir(s, rescue)
      }
    }
    s = tick(s, r)
    ref.push(engineSnap(s))
  }
  return { inputs, ref }
}

/** 컴포넌트에 같은 입력 열을 같은 ms에 넣고 틱마다 DOM 상태를 읽는다. */
function playComponent(seed: number, inputs: Input[], ticks: number): Snap[] {
  vi.spyOn(Math, 'random').mockImplementation(rng(seed))
  const { unmount } = render(<GameSnake storageKey="best:snake" />)
  const out: Snap[] = []
  let now = 0
  let i = 0
  for (let k = 1; k <= ticks; k++) {
    while (i < inputs.length && inputs[i].at < 130 * k) {
      wait(inputs[i].at - now)
      now = inputs[i].at
      fireEvent.keyDown(window, { key: KEY[inputs[i].dir] })
      i++
    }
    wait(130 * k - now)
    now = 130 * k
    const snap = domSnap()
    out.push(snap)
    if (snap.over) break
  }
  unmount()
  vi.mocked(Math.random).mockRestore()
  return out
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
  window.matchMedia = mm
})

describe('엔진 불변: 같은 입력 열 → 같은 엔진 상태 열(보간 켬·움직임 줄이기·순수 엔진 셋 다 같다)', () => {
  it.each([7, 21, 5])('seed %i', (seed) => {
    const { inputs, ref } = makeInputs(seed)
    expect(ref.length).toBeGreaterThan(60)
    expect(ref[ref.length - 1].score).toBeGreaterThan(1)
    const motion = playComponent(seed, inputs, ref.length)
    setReduced(true)
    const reduced = playComponent(seed, inputs, ref.length)
    expect(motion).toEqual(ref)
    expect(reduced).toEqual(ref)
  })
})

/** 머리 그림의 translate(x y) */
function headXY() {
  const t = screen.getByTestId('snake-head-art').getAttribute('transform') ?? ''
  const m = t.match(/translate\(([-\d.]+) ([-\d.]+)\)/)
  return { x: Number(m?.[1]), y: Number(m?.[2]) }
}

describe('틱 사이 보간(화면만)', () => {
  it('머리가 틱 동안 다음 칸으로 미끄러지고, 다음 틱에 정확히 그 칸', () => {
    vi.spyOn(Math, 'random').mockReturnValue(0.99) // 사과는 오른쪽 아래 끝 — 길에 없다
    render(<GameSnake storageKey="best:snake" />)
    const start = headXY()
    expect(start).toEqual({ x: 10.5, y: 10.5 })
    fireEvent.keyDown(window, { key: 'ArrowDown' })
    const xs: number[] = []
    for (const ms of [40, 40, 40]) {
      wait(ms)
      xs.push(headXY().y)
    }
    // 0 → 40 → 80 → 120ms: 아래로 단조 증가, 아직 다음 칸 전
    expect(xs[0]).toBeGreaterThan(10.5)
    expect(xs[1]).toBeGreaterThan(xs[0])
    expect(xs[2]).toBeGreaterThan(xs[1])
    expect(xs[2]).toBeLessThan(11.5)
    wait(10) // 130ms = 엔진 틱
    expect(screen.getByTestId('snake-head')).toHaveAttribute('data-dir', 'down')
    expect(headXY().y).toBeCloseTo(11.5, 1)
  })

  it('방향 입력: 엔진 반영은 예전처럼 다음 틱, 화면 머리는 다음 프레임부터 새 방향으로 휜다', () => {
    vi.spyOn(Math, 'random').mockReturnValue(0.99)
    render(<GameSnake storageKey="best:snake" />)
    fireEvent.keyDown(window, { key: 'ArrowRight' })
    wait(130 + 60) // 두 번째 틱 60ms
    const before = headXY()
    fireEvent.keyDown(window, { key: 'ArrowUp' })
    // 엔진은 아직 오른쪽(입력은 큐에만)
    expect(screen.getByTestId('snake-head')).toHaveAttribute('data-dir', 'right')
    expect(headXY().y).toBeCloseTo(before.y, 2) // 그 순간 순간이동 없음
    wait(16) // 다음 프레임(가짜 rAF는 16ms 칸)
    expect(headXY().y).toBeLessThan(before.y)
    wait(17)
    expect(headXY().y).toBeLessThan(before.y - 0.1)
    wait(130 - 60 - 33) // 다음 틱
    expect(screen.getByTestId('snake-head')).toHaveAttribute('data-dir', 'up')
    expect(headXY()).toEqual({ x: 11.5, y: 9.5 }) // 첫 틱 (11,10) → 이번 틱 위로 (11,9)
  })

  it('달리기 시작·다시 시작하는 커밋에서 머리를 한 칸 앞에 그렸다가 되돌리지 않는다(지난 시작 시각으로 진행도 1)', () => {
    vi.spyOn(Math, 'random').mockReturnValue(0.99)
    // 스와이프(연속 입력)는 React가 passive effect를 그림 뒤로 미룰 수 있다 → 시작 커밋의 레이아웃 그리기가 곧 첫 화면.
    // 그 커밋 안에서 머리 그림에 쓴 transform을 모두 모은다.
    const set = Element.prototype.setAttribute
    let log: string[] = []
    vi.spyOn(Element.prototype, 'setAttribute').mockImplementation(function (this: Element, k: string, v: string) {
      if (k === 'transform' && this.getAttribute('data-testid') === 'snake-head-art') log.push(v)
      return set.call(this, k, v)
    })
    const ys = () => log.map((t) => Number(t.match(/translate\([-\d.]+ ([-\d.]+)\)/)?.[1]))
    render(<GameSnake storageKey="best:snake" />)
    wait(500) // 판이 뜨고 한참 뒤 첫 입력
    log = []
    fireEvent.keyDown(window, { key: 'ArrowUp' })
    expect(ys().length).toBeGreaterThan(0)
    for (const y of ys()) expect(y).toBeCloseTo(10.5, 3) // 엔진 머리 (10,10) 칸 중심 그대로
    wait(TICK_MS * 2 + 60) // (10,8)로 두 칸 간 뒤 틱 중간
    // 탭을 가렸다 1초 뒤 돌아와 다시 입력
    Object.defineProperty(document, 'hidden', { configurable: true, get: () => true })
    act(() => {
      document.dispatchEvent(new Event('visibilitychange'))
    })
    Object.defineProperty(document, 'hidden', { configurable: true, get: () => false })
    wait(1000)
    log = []
    fireEvent.keyDown(window, { key: 'ArrowUp' })
    expect(ys().length).toBeGreaterThan(0)
    for (const y of ys()) expect(y).toBeCloseTo(8.5, 3)
    // 그 뒤로는 보통처럼 다음 틱 칸으로 미끄러진다
    wait(64)
    expect(headXY().y).toBeLessThan(8.5)
    expect(headXY().y).toBeGreaterThan(7.5)
  })
})

describe('첫 사과 멈칫(warm)', () => {
  it('판이 뜬 뒤 한가할 때(여기선 200ms) 만들어 멈춰 두고(resume: false — 링크로 들어와도 첫 누름 전 오디오 0), 방향 입력·손 뗌 안의 warm()이 깨운다', () => {
    render(<GameSnake storageKey="best:snake" />)
    expect(sound.warm).not.toHaveBeenCalled()
    wait(250)
    expect(sound.warm).toHaveBeenCalledTimes(1)
    expect(sound.warm).toHaveBeenLastCalledWith({ resume: false })
    fireEvent.keyDown(window, { key: 'ArrowUp' })
    expect(sound.warm).toHaveBeenCalledTimes(2)
    expect(sound.warm).toHaveBeenLastCalledWith()
    fireEvent.touchEnd(screen.getByTestId('snake-board')) // 이벤트를 warm 선택 값으로 넘기지 않는다
    expect(sound.warm).toHaveBeenCalledTimes(3)
    expect(sound.warm).toHaveBeenLastCalledWith()
    expect(sound.play).not.toHaveBeenCalled()
  })
})

// Math.random=0 → 사과는 '첫 빈 칸' (0,0). 위로 10틱 (10,0) → 왼쪽 10틱 (0,0)에서 1개.
function eatOne() {
  fireEvent.keyDown(window, { key: 'ArrowUp' })
  wait(TICK_MS * 10)
  fireEvent.keyDown(window, { key: 'ArrowLeft' })
  wait(TICK_MS * 10)
}

describe('먹는 순간', () => {
  it('먹은 자리(0,0)에 +1·사과 조각·고리, EAT_FX_MS 뒤 사라짐 · 소리 eat', () => {
    vi.spyOn(Math, 'random').mockReturnValue(0)
    render(<GameSnake storageKey="best:snake" />)
    eatOne()
    const fx = screen.getByTestId('snake-eat-fx')
    expect(fx.getAttribute('transform')).toBe('translate(0.5 0.5)')
    expect(screen.getByTestId('snake-plus')).toHaveTextContent('+1')
    expect(fx.querySelectorAll('.snake-crumb')).toHaveLength(9)
    expect(fx.querySelector('.snake-eat-ring')).not.toBeNull()
    expect(sound.play.mock.calls.filter(([n]) => n === 'eat')).toEqual([['eat', { pitch: 1 }]])
    wait(EAT_FX_MS)
    expect(screen.queryByTestId('snake-eat-fx')).toBeNull()
  })

  it('먹기 연출 중 새 판이면 같이 지운다', () => {
    vi.spyOn(Math, 'random').mockReturnValue(0)
    render(<GameSnake storageKey="best:snake" />)
    eatOne()
    expect(screen.getByTestId('snake-eat-fx')).toBeInTheDocument()
    fireEvent.click(screen.getByRole('button', { name: /new game/i }))
    expect(screen.queryByTestId('snake-eat-fx')).toBeNull()
    expect(screen.getByTestId('score')).toHaveTextContent('0')
  })
})

// 시작 (10,10)에서 위로: (10,0)까지 10틱, 11번째 틱에 위쪽 벽.
function crashIntoWall() {
  fireEvent.keyDown(window, { key: 'ArrowUp' })
  wait(TICK_MS * 11)
}

describe('죽는 순간 → 결과 창 지연·취소', () => {
  it(`부딪힌 자리 별·× 머리·판 흔들림이 먼저, 결과 창은 ${DEATH_REVEAL_MS}ms에(그 전엔 없음)`, () => {
    vi.spyOn(Math, 'random').mockReturnValue(0.99)
    render(<GameSnake storageKey="best:snake" />)
    crashIntoWall()
    const mark = screen.getByTestId('snake-crash-mark')
    expect(mark).toHaveAttribute('data-crash', 'wall')
    expect(mark.getAttribute('transform')).toBe('translate(10.5 0)') // 머리 칸 (10,0)과 위 벽의 경계
    expect(mark.querySelector('.snake-bonk')).not.toBeNull()
    expect(screen.getByTestId('snake-head-art')).toHaveAttribute('data-dead')
    expect(screen.getByTestId('snake-shake')).toHaveAttribute('data-shaking')
    // 머리는 벽 쪽으로 코를 댄 자리(엔진 칸 (10,0)에서 0.3칸)
    expect(headXY().y).toBeCloseTo(0.2, 2)
    wait(DEATH_REVEAL_MS - 1)
    expect(screen.queryByTestId('game-over')).toBeNull()
    wait(1)
    expect(screen.getByTestId('game-over')).toBeInTheDocument()
    expect(screen.getByTestId('snake-shake')).not.toHaveAttribute('data-shaking')
  })

  it('몸에 부딪히면 그 몸 칸에 고리', () => {
    vi.spyOn(Math, 'random').mockReturnValue(0)
    render(<GameSnake storageKey="best:snake" />)
    eatOne() // 길이 4, 머리 (0,0) 왼쪽 진행, 다음 사과 (4,0)
    fireEvent.keyDown(window, { key: 'ArrowDown' })
    wait(TICK_MS) // (0,1)
    fireEvent.keyDown(window, { key: 'ArrowRight' })
    wait(TICK_MS * 4) // (4,1)
    fireEvent.keyDown(window, { key: 'ArrowUp' })
    wait(TICK_MS) // (4,0) 먹기 → 길이 5
    fireEvent.keyDown(window, { key: 'ArrowLeft' })
    wait(TICK_MS) // (3,0)
    fireEvent.keyDown(window, { key: 'ArrowDown' })
    wait(TICK_MS) // (3,1) = 몸
    expect(screen.getByTestId('snake-crash-mark')).toHaveAttribute('data-crash', 'body')
    expect(screen.getByTestId('snake-crash')).toBeInTheDocument()
  })

  it('지연 중 New Game: 결과 창·연출이 늦게 새 판을 덮지 않는다', () => {
    vi.spyOn(Math, 'random').mockReturnValue(0.99)
    render(<GameSnake storageKey="best:snake" />)
    crashIntoWall()
    wait(300)
    const plays = sound.play.mock.calls.length
    fireEvent.click(screen.getByRole('button', { name: /new game/i }))
    expect(screen.queryByTestId('snake-crash-mark')).toBeNull()
    expect(screen.getByTestId('snake-shake')).not.toHaveAttribute('data-shaking')
    wait(5000)
    expect(screen.queryByTestId('game-over')).toBeNull()
    expect(sound.play.mock.calls.length).toBe(plays) // 늦게 나는 소리 0
    expect(headXY()).toEqual({ x: 10.5, y: 10.5 })
    // 새 판은 정상으로 달린다
    fireEvent.keyDown(window, { key: 'ArrowDown' })
    wait(TICK_MS)
    expect(screen.getByTestId('snake-head')).toHaveAttribute('data-dir', 'down')
  })

  it('지연 중 화면을 떠나도(언마운트) 늦은 타이머가 터지지 않는다', () => {
    vi.spyOn(Math, 'random').mockReturnValue(0.99)
    const err = vi.spyOn(console, 'error').mockImplementation(() => {})
    const { unmount } = render(<GameSnake storageKey="best:snake" />)
    crashIntoWall()
    wait(200)
    unmount()
    wait(5000)
    expect(err).not.toHaveBeenCalled()
    expect(vi.getTimerCount()).toBe(0)
  })
})

describe('움직임 줄이기', () => {
  it('칸 단위 그대로(틱 중간에도 머리는 칸 중심), 결과 창 즉시·흔들림 없음, 정보(+1·별·× 머리)는 남는다', () => {
    setReduced(true)
    vi.spyOn(Math, 'random').mockReturnValue(0)
    render(<GameSnake storageKey="best:snake" />)
    fireEvent.keyDown(window, { key: 'ArrowUp' })
    for (const ms of [40, 40, 40]) {
      wait(ms)
      expect(headXY()).toEqual({ x: 10.5, y: 10.5 })
    }
    expect(screen.getByTestId('snake-body')).toHaveAttribute('data-progress', '0.00')
    wait(10)
    expect(headXY()).toEqual({ x: 10.5, y: 9.5 })
    wait(TICK_MS * 9)
    fireEvent.keyDown(window, { key: 'ArrowLeft' })
    wait(TICK_MS * 10) // (0,0) 먹기
    const fx = screen.getByTestId('snake-eat-fx')
    expect(screen.getByTestId('snake-plus')).toHaveTextContent('+1')
    expect(screen.getByTestId('snake-plus').getAttribute('class')).not.toContain('snake-plus')
    expect(fx.querySelectorAll('.snake-crumb')).toHaveLength(0)
    fireEvent.keyDown(window, { key: 'ArrowUp' })
    wait(TICK_MS) // 위 벽
    expect(screen.getByTestId('game-over')).toBeInTheDocument()
    expect(screen.getByTestId('snake-crash-mark').querySelector('.snake-bonk')).toBeNull()
    expect(screen.getByTestId('snake-head-art')).toHaveAttribute('data-dead')
    expect(screen.getByTestId('snake-shake')).not.toHaveAttribute('data-shaking')
    expect(headXY()).toEqual({ x: 0.5, y: 0.5 })
  })
})
