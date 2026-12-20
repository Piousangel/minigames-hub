import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { act, fireEvent, render, screen } from '@testing-library/react'

vi.mock('@/lib/hit', () => ({ sendHit: vi.fn() }))
// 소리는 호출만 본다. warm = 공용 훅의 opt-in(카드 767) — 언제 부르는지만 확인.
const sound = vi.hoisted(() => ({ play: vi.fn(), warm: vi.fn(), muted: false }))
vi.mock('@/lib/sound/useGameSound', () => ({
  useGameSound: () => ({ play: sound.play, warm: sound.warm, muted: sound.muted, toggleMuted: () => {} }),
}))

import { GameSnake, DEATH_REVEAL_MS } from './GameSnake'
import { CRASH_NUDGE_MS, EAT_FX_MS } from './snakeFeel'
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
/** 가짜 시계를 ms만큼. 50ms씩 나눠 act — 브라우저처럼 엔진 틱(130ms)마다 따로 커밋된다(한 act 안 여러 틱은 React가 한 번에 묶는다). */
const wait = (ms: number) => {
  for (let left = ms; left > 0; left -= 50)
    act(() => {
      vi.advanceTimersByTime(Math.min(50, left))
    })
}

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
/** 머리 그림의 rotate(도, 오른쪽 0 · 시계 방향 +) */
function headAngle() {
  const t = screen.getByTestId('snake-head-art').getAttribute('transform') ?? ''
  return Number(t.match(/rotate\(([-\d.]+)\)/)?.[1])
}
const center = (cell: string) => {
  const [x, y] = cell.split(',').map(Number)
  return { x: x + 0.5, y: y + 0.5 }
}
type XY = { x: number; y: number }
/** 점 h에서 선분 a–b까지 거리(칸) */
function distToSegment(h: XY, a: XY, b: XY) {
  const vx = b.x - a.x
  const vy = b.y - a.y
  const L = vx * vx + vy * vy
  const t = L ? Math.max(0, Math.min(1, ((h.x - a.x) * vx + (h.y - a.y) * vy) / L)) : 0
  return Math.hypot(h.x - (a.x + vx * t), h.y - (a.y + vy * t))
}
/** a에서 b로 도는 가장 짧은 각(도, −180..180) */
const turnOf = (a: number, b: number) => ((((b - a) % 360) + 540) % 360) - 180

// 카드 780 2차: 화면 머리는 엔진이 다음 방향을 정하는 칸(지금 엔진 머리 칸)을 넘어 그리지 않는다. 엔진은 틱 N에 머리를
// 새 칸에 두고, 그 칸에서 틱 N+1의 방향을 정한다 — 화면은 틱 N 동안 직전 칸에서 그 칸으로 미끄러져 틱 N+1에 정확히 닿는다.
// 그래서 틱 안 어느 때 꺾어도(두 번 꺾어도) 화면 머리가 지금 가고 있는 칸 중심에서 꺾이고, 부딪히는 자리도 보이는 그 칸이다.
// (1차는 머리를 다음 칸 쪽으로 앞서 그려서, 틱 뒤쪽에 꺾으면 이미 반 칸 넘게 지난 머리가 뒤로 튀어 돌아와 꺾였다.)
describe('보이는 곳 = 엔진이 꺾고 부딪히는 곳(틱 안 두 번 꺾기 포함)', () => {
  it.each([7, 21, 5])('seed %i: 같은 입력 열의 매 프레임, 화면 머리는 [직전 엔진 머리 칸 → 지금 엔진 머리 칸] 선분 위', (seed) => {
    const { inputs, ref } = makeInputs(seed)
    vi.spyOn(Math, 'random').mockImplementation(rng(seed))
    render(<GameSnake storageKey="best:snake" />)
    const heads = ['10,10', ...ref.map((r) => r.head)] // heads[k] = 틱 k번 뒤 엔진 머리
    const twoTurnTicks = new Set<number>()
    inputs.forEach((x, j) => j > 0 && Math.floor(x.at / TICK_MS) === Math.floor(inputs[j - 1].at / TICK_MS) && twoTurnTicks.add(Math.floor(x.at / TICK_MS)))
    expect(twoTurnTicks.size).toBeGreaterThan(5) // 틱 안 두 입력이 여러 번 든 열
    type Ev = { at: number; dir?: Dir }
    const evs: Ev[] = [...inputs]
    const end = TICK_MS * ref.length
    for (let t = 0; t <= end; t += 13) evs.push({ at: t })
    for (let k = 1; k <= ref.length; k++) evs.push({ at: TICK_MS * k - 2 }, { at: TICK_MS * k })
    evs.sort((a, b) => a.at - b.at || (a.dir ? -1 : 1))
    let now = 0
    let checked = 0
    for (const e of evs) {
      wait(e.at - now)
      now = e.at
      if (e.dir) fireEvent.keyDown(window, { key: KEY[e.dir] })
      const k = Math.floor(now / TICK_MS)
      const h = headXY()
      if (k >= 1 && ref[k - 1].over) {
        // 끝난 판: 엔진이 부딪힌 칸 중심에서 부딪힌 쪽으로만(0 → 0.3, CRASH_NUDGE_MS 동안), 그 뒤엔 0.3(별 자리 쪽)
        const c = center(heads[k])
        const d = { up: [0, -1], down: [0, 1], left: [-1, 0], right: [1, 0] }[ref[k - 1].dir as Dir]
        const crashAt = (ref.findIndex((r) => r.over) + 1) * TICK_MS
        expect(distToSegment(h, c, { x: c.x + d[0] * 0.3, y: c.y + d[1] * 0.3 }), `t=${now} 코 대기`).toBeLessThan(1e-3)
        if (now - crashAt >= CRASH_NUDGE_MS + 16) {
          expect(h.x).toBeCloseTo(c.x + d[0] * 0.3, 3)
          expect(h.y).toBeCloseTo(c.y + d[1] * 0.3, 3)
        }
        checked++
        continue
      }
      expect(distToSegment(h, center(heads[Math.max(0, k - 1)]), center(heads[k])), `t=${now} k=${k}`).toBeLessThan(1e-3)
      // 틱 바로 앞에는 엔진 머리 칸 중심에 거의 닿아 있다(마지막 프레임 = 16ms 안)
      if (now % TICK_MS === TICK_MS - 2 && k >= 1) expect(Math.hypot(h.x - center(heads[k]).x, h.y - center(heads[k]).y)).toBeLessThan(0.13)
      checked++
    }
    expect(checked).toBeGreaterThan(ref.length * 10)
  })

  it('위→왼→아래(한 틱 안): 엔진은 왼 다음 틱·아래 그다음 틱, 화면 머리는 지금 칸 중심까지 곧게 → 거기서 왼 → 다음 칸에서 아래', () => {
    vi.spyOn(Math, 'random').mockReturnValue(0.99) // 사과는 오른쪽 아래 끝
    render(<GameSnake storageKey="best:snake" />)
    fireEvent.keyDown(window, { key: 'ArrowUp' })
    wait(TICK_MS * 2 + 30) // t=290: 엔진 머리 (10,8), 화면은 (10,9)→(10,8)로 가는 중
    const up = headAngle()
    expect(turnOf(up, -90)).toBeCloseTo(0, 0)
    fireEvent.keyDown(window, { key: 'ArrowLeft' })
    wait(20)
    fireEvent.keyDown(window, { key: 'ArrowDown' })
    expect(screen.getByTestId('snake-head')).toHaveAttribute('data-dir', 'up') // 엔진 반영은 다음 틱
    // 틱 남은 동안: 위로만(x 그대로 · y 줄기만) — 왼·아래로 미리 휘지 않는다. 고개는 다음 프레임부터 왼쪽으로 돈다.
    let prev = headXY()
    for (let t = 0; t < 7; t++) {
      wait(11)
      const h = headXY()
      expect(h.x).toBeCloseTo(10.5, 6)
      expect(h.y).toBeLessThanOrEqual(prev.y + 1e-9)
      expect(h.y).toBeGreaterThanOrEqual(8.5 - 1e-9)
      prev = h
    }
    expect(turnOf(-90, headAngle())).toBeLessThan(-8) // 위(−90°)에서 왼쪽(반시계)으로 고개
    wait(TICK_MS * 3 - 290 - 20 - 77) // t=390 틱
    expect(screen.getByTestId('snake-head')).toHaveAttribute('data-dir', 'left')
    expect(headXY()).toEqual({ x: 10.5, y: 8.5 }) // 엔진이 왼쪽을 정한 칸 (10,8) 중심에서 꺾는다
    wait(65)
    expect(headXY().x).toBeLessThan(10.5)
    expect(headXY().x).toBeGreaterThan(9.5)
    expect(headXY().y).toBeCloseTo(8.5, 6) // 아래로는 아직(엔진은 다음 틱에 아래)
    wait(65) // t=520 틱
    expect(screen.getByTestId('snake-head')).toHaveAttribute('data-dir', 'down')
    expect(headXY()).toEqual({ x: 9.5, y: 8.5 })
    wait(TICK_MS)
    expect(headXY()).toEqual({ x: 9.5, y: 9.5 })
  })

  it('위→오른→위(한 틱 안): 오른 다음 틱, 위 그다음 틱 — 화면도 같은 칸에서 같은 쪽으로', () => {
    vi.spyOn(Math, 'random').mockReturnValue(0.99)
    render(<GameSnake storageKey="best:snake" />)
    fireEvent.keyDown(window, { key: 'ArrowUp' })
    wait(TICK_MS * 2 + 100) // t=360: 틱 끝 무렵 두 번 꺾기(1차는 여기서 머리가 거의 (10,7)까지 갔다가 튀어 돌아왔다)
    fireEvent.keyDown(window, { key: 'ArrowRight' })
    wait(5)
    fireEvent.keyDown(window, { key: 'ArrowUp' })
    const before = headXY()
    expect(before.x).toBeCloseTo(10.5, 6)
    expect(before.y).toBeGreaterThan(8.5)
    wait(20) // t=385
    expect(headXY().x).toBeCloseTo(10.5, 6)
    expect(headXY().y).toBeGreaterThanOrEqual(8.5)
    expect(turnOf(-90, headAngle())).toBeGreaterThan(5) // 오른쪽(시계)으로 고개
    wait(5) // t=390
    expect(screen.getByTestId('snake-head')).toHaveAttribute('data-dir', 'right')
    expect(headXY()).toEqual({ x: 10.5, y: 8.5 })
    wait(TICK_MS) // t=520
    expect(screen.getByTestId('snake-head')).toHaveAttribute('data-dir', 'up')
    expect(headXY()).toEqual({ x: 11.5, y: 8.5 })
    wait(TICK_MS)
    expect(headXY()).toEqual({ x: 11.5, y: 7.5 })
  })

  it('엔진이 버린 입력(반대 방향·큐가 찬 세 번째)은 화면도 따르지 않는다', () => {
    vi.spyOn(Math, 'random').mockReturnValue(0.99)
    render(<GameSnake storageKey="best:snake" />)
    fireEvent.keyDown(window, { key: 'ArrowUp' })
    wait(TICK_MS * 2 + 30)
    // 위 진행 중: 왼(받음) → 오른(왼의 반대, 버림) → 아래(받음) → 오른(큐 2개 찼음, 버림)
    for (const k of ['ArrowLeft', 'ArrowRight', 'ArrowDown', 'ArrowRight']) fireEvent.keyDown(window, { key: k })
    wait(TICK_MS - 30) // t=390
    expect(screen.getByTestId('snake-head')).toHaveAttribute('data-dir', 'left')
    expect(headXY()).toEqual({ x: 10.5, y: 8.5 })
    wait(TICK_MS) // t=520
    expect(screen.getByTestId('snake-head')).toHaveAttribute('data-dir', 'down')
    expect(headXY()).toEqual({ x: 9.5, y: 8.5 })
    wait(TICK_MS) // t=650: 오른쪽 입력은 없던 것 — 계속 아래
    expect(screen.getByTestId('snake-head')).toHaveAttribute('data-dir', 'down')
    expect(headXY()).toEqual({ x: 9.5, y: 9.5 })
  })

  it('두 번 꺾어 벽에 부딪히면: 화면 머리는 엔진이 부딪힌 칸에서 그 벽 쪽으로 박히고, 별도 그 칸 경계', () => {
    vi.spyOn(Math, 'random').mockReturnValue(0.99)
    render(<GameSnake storageKey="best:snake" />)
    fireEvent.keyDown(window, { key: 'ArrowUp' })
    wait(10)
    fireEvent.keyDown(window, { key: 'ArrowLeft' }) // 한 틱 안 위→왼: (10,9) → (9,9) → 왼쪽으로 (0,9)
    wait(TICK_MS * 11 - 10) // t=1430: 엔진 머리 (0,9)
    expect(screen.getByTestId('snake-head')).toHaveAttribute('data-dir', 'left')
    wait(30)
    fireEvent.keyDown(window, { key: 'ArrowUp' })
    wait(20)
    fireEvent.keyDown(window, { key: 'ArrowLeft' }) // 위 다음 왼 = 벽
    // t=1560: (0,8)로 올라간다. 그 틱 동안 머리는 (0,9)→(0,8) 위로만, 고개는 왼쪽(벽)으로
    wait(TICK_MS - 50)
    expect(screen.getByTestId('snake-head')).toHaveAttribute('data-dir', 'up')
    for (let t = 0; t < 12; t++) {
      wait(10)
      const h = headXY()
      expect(h.x).toBeCloseTo(0.5, 6)
      expect(h.y).toBeGreaterThanOrEqual(8.5 - 1e-9)
    }
    wait(10) // t=1690: 왼쪽 벽
    expect(screen.getByTestId('snake-crash-mark')).toHaveAttribute('data-crash', 'wall')
    expect(screen.getByTestId('snake-crash-mark').getAttribute('transform')).toBe('translate(0 8.5)')
    // 부딪힌 순간은 엔진 칸 (0,8) 중심(한 프레임에 튀지 않는다) → CRASH_NUDGE_MS 동안 벽 쪽으로 0.3
    expect(headXY()).toEqual({ x: 0.5, y: 8.5 })
    wait(CRASH_NUDGE_MS + 16)
    const h = headXY()
    expect(h.x).toBeCloseTo(0.2, 2)
    expect(h.y).toBeCloseTo(8.5, 6)
  })
})

describe('틱 사이 보간(화면만)', () => {
  it('머리는 엔진이 방금 둔 칸으로 틱 동안 미끄러져 다음 틱에 정확히 그 칸 중심 — 엔진보다 앞서 그리지 않는다(2차 뒤따라 그리기)', () => {
    vi.spyOn(Math, 'random').mockReturnValue(0.99) // 사과는 오른쪽 아래 끝 — 길에 없다
    render(<GameSnake storageKey="best:snake" />)
    const start = headXY()
    expect(start).toEqual({ x: 10.5, y: 10.5 })
    fireEvent.keyDown(window, { key: 'ArrowDown' })
    // 첫 틱 전: 엔진 머리는 아직 (10,10) — 화면 머리도 그 칸 중심, 고개만 아래(시계 방향)로 돈다
    wait(40)
    expect(headXY()).toEqual(start)
    expect(turnOf(0, headAngle())).toBeGreaterThan(8)
    wait(90) // 130ms = 엔진 틱: (10,11)
    expect(screen.getByTestId('snake-head')).toHaveAttribute('data-dir', 'down')
    expect(headXY()).toEqual(start) // 이 틱 동안 (10,10) → (10,11)
    const ys: number[] = []
    for (const ms of [40, 40, 40]) {
      wait(ms)
      ys.push(headXY().y)
    }
    // 0 → 40 → 80 → 120ms: 아래로 단조 증가, 아직 엔진 칸 전
    expect(ys[0]).toBeGreaterThan(10.5)
    expect(ys[1]).toBeGreaterThan(ys[0])
    expect(ys[2]).toBeGreaterThan(ys[1])
    expect(ys[2]).toBeLessThan(11.5)
    wait(10) // 260ms = 다음 틱
    expect(headXY()).toEqual({ x: 10.5, y: 11.5 })
  })

  it('방향 입력: 엔진 반영은 예전처럼 다음 틱 — 화면 머리는 지금 가는 칸 중심까지 곧게 가서 거기서 꺾고, 고개는 다음 프레임에 돌린다', () => {
    vi.spyOn(Math, 'random').mockReturnValue(0.99)
    render(<GameSnake storageKey="best:snake" />)
    fireEvent.keyDown(window, { key: 'ArrowRight' })
    wait(130 + 60) // 두 번째 틱 60ms: 엔진 머리 (11,10), 화면은 (10,10)→(11,10) 가는 중
    const before = headXY()
    expect(before.x).toBeGreaterThan(10.5)
    expect(before.x).toBeLessThan(11.5)
    fireEvent.keyDown(window, { key: 'ArrowUp' })
    // 엔진은 아직 오른쪽(입력은 큐에만)
    expect(screen.getByTestId('snake-head')).toHaveAttribute('data-dir', 'right')
    wait(16) // 다음 프레임(가짜 rAF는 16ms 칸): 고개가 위(반시계)로, 몸은 그대로 오른쪽으로
    expect(turnOf(0, headAngle())).toBeLessThan(-5)
    expect(headXY().y).toBeCloseTo(10.5, 6)
    expect(headXY().x).toBeGreaterThan(before.x)
    wait(130 - 60 - 16) // 다음 틱(260): 엔진이 위를 정한 칸 (11,10) 중심
    expect(screen.getByTestId('snake-head')).toHaveAttribute('data-dir', 'up')
    expect(headXY()).toEqual({ x: 11.5, y: 10.5 })
    wait(TICK_MS) // (11,10) → (11,9)
    expect(headXY()).toEqual({ x: 11.5, y: 9.5 })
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
    // 그 뒤로는 보통처럼: 다음 틱(다시 달린 뒤 130ms)부터 엔진 칸 (10,7)으로 미끄러진다
    wait(64)
    expect(headXY().y).toBeCloseTo(8.5, 3)
    wait(TICK_MS)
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
    // warm은 소리를 내지 않는다 — 난 소리는 방향을 받은 '휙'(카드 780 2차) 하나뿐
    expect(sound.play.mock.calls).toEqual([['turn', { pitch: 1.12 }]])
  })

  it('보드 터치 시작(PlayZone 안)·Daily 전환·New Game 클릭도 warm()을 호출한다(카드 780 D1 마감)', () => {
    render(<GameSnake storageKey="best:snake" />)
    expect(sound.warm).not.toHaveBeenCalled()
    const playZone = screen.getByTestId('snake-board').querySelector('[data-play-zone]')!
    fireEvent.touchStart(playZone, { touches: [{ clientX: 100, clientY: 100 }] })
    expect(sound.warm).toHaveBeenCalledTimes(1)
    expect(sound.warm).toHaveBeenLastCalledWith()
    fireEvent.click(screen.getByTestId('daily-toggle'))
    expect(sound.warm).toHaveBeenCalledTimes(2)
    expect(sound.warm).toHaveBeenLastCalledWith()
    fireEvent.click(screen.getByRole('button', { name: /new game/i }))
    expect(sound.warm).toHaveBeenCalledTimes(3)
    expect(sound.warm).toHaveBeenLastCalledWith()
  })
})

describe('한 틱 안 두 번째 방향 입력의 즉각 눈동자 반응(카드 780 마감)', () => {
  const pupilTransforms = () => screen.getAllByTestId('snake-pupil').map((el) => el.getAttribute('transform'))

  it('U턴(위→왼→아래)과 지그재그(위→오른→위) 모두 두 번째 입력 그 프레임에 눈동자가 바뀐다', () => {
    vi.spyOn(Math, 'random').mockReturnValue(0.99)
    render(<GameSnake storageKey="best:snake" />)
    fireEvent.keyDown(window, { key: 'ArrowUp' })
    wait(TICK_MS * 2 + 20)
    expect(pupilTransforms()).toEqual(['translate(0.00 0.00)', 'translate(0.00 0.00)'])
    fireEvent.keyDown(window, { key: 'ArrowLeft' })
    const afterFirst = pupilTransforms()
    expect(afterFirst).toEqual(['translate(0.00 -0.06)', 'translate(0.00 -0.06)'])
    fireEvent.keyDown(window, { key: 'ArrowDown' })
    const afterSecond = pupilTransforms()
    expect(afterSecond).toEqual(['translate(-0.05 -0.06)', 'translate(-0.05 -0.06)'])
    expect(afterSecond).not.toEqual(afterFirst)
    // 다음 틱에 왼쪽으로 돌고 큐에 아래만 남으면 다시 1입력 눈동자
    wait(TICK_MS - 20)
    expect(pupilTransforms()).toEqual(['translate(0.00 -0.06)', 'translate(0.00 -0.06)'])
    // 지그재그(아래→오른→아래)
    wait(TICK_MS + 20) // 아래 진행 중
    fireEvent.keyDown(window, { key: 'ArrowRight' })
    const zig1 = pupilTransforms()
    fireEvent.keyDown(window, { key: 'ArrowDown' })
    const zig2 = pupilTransforms()
    expect(zig2).toEqual(['translate(0.03 -0.03)', 'translate(0.03 -0.03)'])
    expect(zig2).not.toEqual(zig1)
  })

  it('움직임 줄이기에서도 한 틱 안 두 번째 방향 입력에 눈동자가 즉시 반응한다', () => {
    setReduced(true)
    vi.spyOn(Math, 'random').mockReturnValue(0.99)
    render(<GameSnake storageKey="best:snake" />)
    fireEvent.keyDown(window, { key: 'ArrowUp' })
    wait(TICK_MS * 2 + 20)
    fireEvent.keyDown(window, { key: 'ArrowLeft' })
    const first = pupilTransforms()
    fireEvent.keyDown(window, { key: 'ArrowDown' })
    const second = pupilTransforms()
    expect(second).not.toEqual(first)
    expect(second).toEqual(['translate(-0.05 -0.06)', 'translate(-0.05 -0.06)'])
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
  it('먹은 자리(0,0)에 +1·사과 조각·고리, EAT_FX_MS 뒤 사라짐 · 소리 eat — 화면 머리가 사과 칸에 닿는 순간(엔진 먹기 다음 틱)', () => {
    vi.spyOn(Math, 'random').mockReturnValue(0)
    render(<GameSnake storageKey="best:snake" />)
    eatOne() // 엔진은 이 틱에 (0,0)을 먹었다(점수 1). 화면 머리는 (1,0)→(0,0) 가는 중
    expect(screen.getByTestId('score')).toHaveTextContent('1')
    expect(screen.queryByTestId('snake-eat-fx')).toBeNull()
    expect(screen.getByTestId('snake-ghost-apple').getAttribute('transform')).toMatch(/^translate\(-0\.12 -0\.12\)/) // 먹힌 사과를 그 칸에
    expect(sound.play.mock.calls.filter(([n]) => n === 'eat')).toEqual([])
    wait(TICK_MS - 1)
    expect(screen.queryByTestId('snake-eat-fx')).toBeNull()
    expect(headXY().x).toBeLessThan(0.5 + 17 / TICK_MS) // 머리가 (0,0) 중심에 거의 닿음(마지막 프레임 = 16ms 안)
    expect(headXY().x).toBeGreaterThanOrEqual(0.5)
    expect(headXY().y).toBeCloseTo(0.5, 6)
    wait(1) // 닿는 순간(= 다음 엔진 틱 — 이 판은 그대로 왼쪽 벽에 부딪힌다)
    expect(screen.queryByTestId('snake-ghost-apple')).toBeNull()
    const fx = screen.getByTestId('snake-eat-fx')
    expect(fx.getAttribute('transform')).toBe('translate(0.5 0.5)')
    expect(screen.getByTestId('snake-plus')).toHaveTextContent('+1')
    expect(Number(screen.getByTestId('snake-plus').getAttribute('y'))).toBeGreaterThan(0) // 맨 윗줄(y=0)은 아래로 반전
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
    wait(TICK_MS)
    expect(screen.getByTestId('snake-eat-fx')).toBeInTheDocument()
    fireEvent.click(screen.getByRole('button', { name: /new game/i }))
    expect(screen.queryByTestId('snake-eat-fx')).toBeNull()
    expect(screen.getByTestId('score')).toHaveTextContent('0')
  })

  it('머리가 사과에 닿기 전에 새 판이면 먹힌 사과·늦은 먹기 연출·eat 소리 0', () => {
    vi.spyOn(Math, 'random').mockReturnValue(0)
    render(<GameSnake storageKey="best:snake" />)
    eatOne()
    expect(screen.getByTestId('snake-ghost-apple')).toBeInTheDocument()
    fireEvent.click(screen.getByRole('button', { name: /new game/i }))
    expect(screen.queryByTestId('snake-ghost-apple')).toBeNull()
    wait(TICK_MS * 3)
    expect(screen.queryByTestId('snake-eat-fx')).toBeNull()
    expect(sound.play.mock.calls.filter(([n]) => n === 'eat')).toEqual([])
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
    // 머리는 부딪힌 순간 엔진 칸 (10,0) 중심 → 마지막 칸까지 오던 빠르기로 벽 쪽 0.3칸까지 들어가 멈춘다(한 프레임에 튀지 않는다)
    expect(headXY()).toEqual({ x: 10.5, y: 0.5 })
    wait(16)
    const mid = headXY().y
    expect(mid).toBeLessThan(0.5)
    expect(0.5 - mid).toBeLessThan(0.3 * (16 / CRASH_NUDGE_MS) * 2 + 1e-9) // 첫 프레임 이동 ≤ 처음 빠르기
    expect(mid).toBeGreaterThan(0.2)
    wait(CRASH_NUDGE_MS)
    expect(headXY().y).toBeCloseTo(0.2, 2)
    wait(DEATH_REVEAL_MS - 1 - 16 - CRASH_NUDGE_MS)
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

describe('방향·부딪힘 소리와 진동(카드 780 2차 — 지원 기기만, 공용 음소거 그대로)', () => {
  const buzz = vi.fn()
  beforeEach(() => {
    Object.defineProperty(navigator, 'vibrate', { value: buzz, configurable: true })
  })
  afterEach(() => {
    delete (navigator as { vibrate?: unknown }).vibrate
    buzz.mockReset()
    sound.muted = false
  })
  const turnCalls = () => sound.play.mock.calls.filter(([n]) => n === 'turn')

  it('엔진이 받아들인 입력마다 휙(방향마다 음 조금 다르게)+짧은 진동, 버린 입력(같은·반대·큐 참)은 0', () => {
    vi.spyOn(Math, 'random').mockReturnValue(0.99)
    render(<GameSnake storageKey="best:snake" />)
    fireEvent.keyDown(window, { key: 'ArrowLeft' }) // 오른쪽 진행의 반대 — 버림
    expect(turnCalls()).toEqual([])
    fireEvent.keyDown(window, { key: 'ArrowUp' }) // 받음
    fireEvent.keyDown(window, { key: 'ArrowUp' }) // 큐 마지막과 같음 — 버림
    fireEvent.keyDown(window, { key: 'ArrowDown' }) // 큐 마지막의 반대 — 버림
    fireEvent.keyDown(window, { key: 'ArrowRight' }) // 받음(큐 2개 = 가득)
    fireEvent.keyDown(window, { key: 'ArrowDown' }) // 큐가 참 — 버림
    expect(turnCalls()).toEqual([
      ['turn', { pitch: 1.12 }],
      ['turn', { pitch: 1.06 }],
    ])
    expect(buzz.mock.calls).toEqual([[10], [10]])
    wait(TICK_MS) // 틱은 소리를 내지 않는다
    expect(turnCalls()).toHaveLength(2)
    fireEvent.keyDown(window, { key: 'ArrowDown' }) // 지금 오른쪽(엔진은 위→오른 차례) — 큐 마지막 오른의 수직, 받음
    expect(turnCalls().at(-1)).toEqual(['turn', { pitch: 0.89 }])
  })

  it('음소거면 진동도 없다(소리는 공용 훅이 막는다)', () => {
    sound.muted = true
    vi.spyOn(Math, 'random').mockReturnValue(0.99)
    render(<GameSnake storageKey="best:snake" />)
    fireEvent.keyDown(window, { key: 'ArrowUp' })
    crashIntoWall()
    expect(buzz).not.toHaveBeenCalled()
  })

  it(`부딪힌 순간 쿵+진동 두 번, 끝 소리(lose)는 결과 창이 뜰 때(${DEATH_REVEAL_MS}ms) — 기록 갱신이면 win`, () => {
    vi.spyOn(Math, 'random').mockReturnValue(0.99)
    localStorage.setItem('best:snake', '5')
    render(<GameSnake storageKey="best:snake" />)
    crashIntoWall()
    const names = () => sound.play.mock.calls.map(([n]) => n).filter((n) => n !== 'turn')
    expect(names()).toEqual(['bump'])
    expect(buzz).toHaveBeenLastCalledWith([40, 30, 70])
    wait(DEATH_REVEAL_MS - 1)
    expect(names()).toEqual(['bump'])
    wait(1)
    expect(names()).toEqual(['bump', 'lose'])
    localStorage.removeItem('best:snake')
  })

  it('움직임 줄이기: 먹기 소리는 그 자리에서, 쿵과 끝 소리(첫 기록 = win)가 같이(결과 창 즉시)', () => {
    setReduced(true)
    vi.spyOn(Math, 'random').mockReturnValue(0)
    render(<GameSnake storageKey="best:snake" />)
    eatOne()
    expect(sound.play.mock.calls.map(([n]) => n).filter((n) => n !== 'turn')).toEqual(['eat'])
    fireEvent.keyDown(window, { key: 'ArrowUp' })
    wait(TICK_MS) // 위 벽
    expect(screen.getByTestId('game-over')).toBeInTheDocument()
    expect(sound.play.mock.calls.map(([n]) => n).filter((n) => n !== 'turn')).toEqual(['eat', 'bump', 'win'])
  })
})

describe('판 위 꽃(카드 780 D4): 꼬리가 비켜 처음 드러날 때만 크게 톡 + 꽃잎', () => {
  const budAt0 = () => screen.getByTestId('snake-board').querySelector(':scope > div:not([data-play-zone])')!.querySelector('[data-testid=snake-bud]')
  it('처음 드러남 = 꽃잎 연출(그려진 꼬리가 다 비킨 틱), 뱀이 다시 덮었다 비키면 연출 없이 그냥 핀 꽃, 새 판이면 다시 처음', () => {
    vi.spyOn(Math, 'random').mockReturnValue(0)
    render(<GameSnake storageKey="best:snake" />)
    eatOne() // 머리 (0,0) 왼쪽, 몸 (1,0)(2,0)(3,0)
    expect(budAt0()).toBeNull()
    fireEvent.keyDown(window, { key: 'ArrowDown' })
    wait(TICK_MS * 3) // (0,3): 엔진 꼬리 (0,0)
    expect(budAt0()).toBeNull()
    wait(TICK_MS) // (0,4): 엔진은 (0,0)을 비웠지만 그려진 꼬리는 이 틱 동안 (0,0)에서 (0,1)로 비킨다 — 아직 안 핀다
    expect(budAt0()).toBeNull()
    wait(TICK_MS) // (0,5): 그려진 꼬리가 다 비킨 틱 → 처음 핌
    expect(budAt0()).toHaveAttribute('data-first')
    expect(budAt0()!.querySelector('[data-testid=snake-bloom-burst]')).not.toBeNull()
    expect(budAt0()!.parentElement!.className).toContain('-inset-[22.5%]') // 칸의 145%
    expect(budAt0()!.closest('[data-testid=snake-board] > div')!.className).toContain('relative')
    // 다시 덮기: 오른 (1,5) → 위 (1,0) → 왼 (0,0)
    fireEvent.keyDown(window, { key: 'ArrowRight' })
    wait(TICK_MS)
    fireEvent.keyDown(window, { key: 'ArrowUp' })
    wait(TICK_MS * 5)
    fireEvent.keyDown(window, { key: 'ArrowLeft' })
    wait(TICK_MS) // 엔진 머리 (0,0) — 그려진 머리는 이 틱 동안 (1,0)에서 들어온다: 꽃은 머리가 덮을 때까지 보인다
    expect(budAt0()).not.toBeNull()
    fireEvent.keyDown(window, { key: 'ArrowDown' })
    wait(TICK_MS) // 그려진 머리가 (0,0)에 닿았다 → 몸이 덮음
    expect(budAt0()).toBeNull()
    wait(TICK_MS * 3) // (0,4): 엔진 꼬리는 (0,0)을 비웠지만 그려진 꼬리가 아직 떠나는 중
    expect(budAt0()).toBeNull()
    wait(TICK_MS) // (0,5)
    expect(screen.queryByTestId('snake-crash-mark')).toBeNull()
    expect(budAt0()).not.toBeNull()
    expect(budAt0()).not.toHaveAttribute('data-first')
    expect(budAt0()!.querySelector('[data-testid=snake-bloom-burst]')).toBeNull()
    // 새 판: 같은 자리 꽃도 다시 '처음'
    fireEvent.click(screen.getByRole('button', { name: /new game/i }))
    expect(budAt0()).toBeNull()
    eatOne()
    fireEvent.keyDown(window, { key: 'ArrowDown' })
    wait(TICK_MS * 5)
    expect(budAt0()).toHaveAttribute('data-first')
  })

  it('빠른 연속 먹기(3초 내 2개): 두 번째 먹기의 꽃이 더 크게(scale 1.16) 피고 먹기 조각도 풍성해진다(화면만, 저장 0)', () => {
    const rolls = [0, 0, 0.99]
    let ri = 0
    vi.spyOn(Math, 'random').mockImplementation(() => rolls[Math.min(ri++, rolls.length - 1)])
    render(<GameSnake storageKey="best:snake" />)
    eatOne() // 첫 사과 (0,0), 두 번째 사과 (4,0), 세 번째 사과는 (19,19)로 (0,0)을 가리지 않음
    fireEvent.keyDown(window, { key: 'ArrowDown' })
    wait(TICK_MS) // (0,1)
    fireEvent.keyDown(window, { key: 'ArrowRight' })
    wait(TICK_MS * 4) // (4,1)
    fireEvent.keyDown(window, { key: 'ArrowUp' })
    wait(TICK_MS) // 6틱(=780ms ≤ 3초) 만에 두 번째 사과 (4,0) 먹기!
    fireEvent.keyDown(window, { key: 'ArrowRight' })
    wait(TICK_MS) // 화면 머리가 (4,0)에 닿아 먹기 연출 발동
    const fx = screen.getByTestId('snake-eat-fx')
    expect(fx).toHaveAttribute('data-streak', '1')
    expect(fx.querySelectorAll('.snake-crumb')).toHaveLength(11) // 9 + 2
    // 꼬리가 (4,0)을 완전히 비킬 때까지 오른쪽으로 이동
    wait(TICK_MS * 6)
    const cells = Array.from(screen.getByTestId('snake-board').children).filter(
      (e) => e.tagName === 'DIV' && !e.hasAttribute('data-play-zone'),
    )
    const firstBud = cells[0].querySelector('[data-testid=snake-bud]')! // (0,0) 첫 먹기
    const fastBud = cells[4].querySelector('[data-testid=snake-bud]')! // (4,0) 3초 내 두 번째 먹기
    expect(firstBud).not.toHaveAttribute('data-streak')
    expect(firstBud.parentElement!.style.transform).toBe('')
    expect(fastBud).toHaveAttribute('data-streak', '1')
    expect(fastBud.parentElement!.style.transform).toBe('scale(1.16)')
    expect(Object.keys(localStorage).sort()).toEqual(['best:snake']) // 새 저장 키 0
  })

  it('움직임 줄이기에서는 빠른 연속 먹기에도 꽃 확대·조각 튐을 끈다', () => {
    setReduced(true)
    vi.spyOn(Math, 'random').mockReturnValue(0)
    render(<GameSnake storageKey="best:snake" />)
    eatOne()
    fireEvent.keyDown(window, { key: 'ArrowDown' })
    wait(TICK_MS)
    fireEvent.keyDown(window, { key: 'ArrowRight' })
    wait(TICK_MS * 4)
    fireEvent.keyDown(window, { key: 'ArrowUp' })
    wait(TICK_MS) // (4,0) 먹기(reduced는 즉시)
    expect(screen.getByTestId('snake-eat-fx').querySelectorAll('.snake-crumb')).toHaveLength(0)
    fireEvent.keyDown(window, { key: 'ArrowRight' })
    wait(TICK_MS * 6)
    const cells = Array.from(screen.getByTestId('snake-board').children).filter(
      (e) => e.tagName === 'DIV' && !e.hasAttribute('data-play-zone'),
    )
    const fastBud = cells[4].querySelector('[data-testid=snake-bud]')!
    expect(fastBud.parentElement!.style.transform).toBe('')
  })
})
