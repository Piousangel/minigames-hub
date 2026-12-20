import { readFileSync } from 'node:fs'
import { join } from 'node:path'
import { describe, expect, it } from 'vitest'
import { changeDir, newSnakeGame, tick, type Dir, type SnakeState } from '@/lib/games/snake/engine'
import {
  DIR_VEC,
  FAST_EAT_WINDOW_MS,
  FATAL_NUDGE,
  MAX_BLOOM_STREAK,
  NO_LEAD,
  bloomScale,
  bulgePositions,
  crashPoint,
  eatCrumbs,
  frameFor,
  angleDiff,
  halfWidth,
  headPose,
  leadFor,
  nextBloomStreak,
  nextStep,
  plusOffsetY,
  pupilOffset,
  sampleSpine,
  scaleLead,
  spinePoints,
  tickProgress,
  transitOf,
  turnSign,
} from './snakeFeel'

// 카드 780: 화면 보간은 엔진을 읽기만 한다 — 순수 함수 검사.

/** 결정적 rng(mulberry32) */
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

function deepFreeze<T>(o: T): T {
  if (o && typeof o === 'object') {
    Object.freeze(o)
    for (const v of Object.values(o as object)) deepFreeze(v)
  }
  return o
}

const DIRS: Dir[] = ['up', 'down', 'left', 'right']

/** 사과를 쫓다 가끔 꺾는 판 — 상태 열(죽을 때까지). */
function playRun(seed: number, maxTicks = 400): SnakeState[] {
  const r = rng(seed)
  const pick = rng(seed * 7 + 1)
  let s = newSnakeGame(r)
  const out = [s]
  for (let i = 0; i < maxTicks && !s.over; i++) {
    const h = s.snake[0]
    const want: Dir = s.food.x > h.x ? 'right' : s.food.x < h.x ? 'left' : s.food.y > h.y ? 'down' : 'up'
    s = changeDir(s, pick() < 0.25 ? DIRS[Math.floor(pick() * 4)] : want)
    out.push(s)
    s = tick(s, r)
    out.push(s)
  }
  return out
}

const near = (a: { x: number; y: number }[], b: { x: number; y: number }[]) => {
  expect(a.length).toBe(b.length)
  a.forEach((p, i) => {
    expect(p.x).toBeCloseTo(b[i].x, 9)
    expect(p.y).toBeCloseTo(b[i].y, 9)
  })
}

describe('nextStep: 엔진 tick과 같은 다음 칸·죽음·자람(읽기만)', () => {
  it('수천 상태에서 엔진 결과와 일치', () => {
    let checked = 0
    for (let seed = 1; seed <= 40; seed++) {
      for (const s of playRun(seed)) {
        const step = nextStep(s)
        if (s.over) {
          expect(step).toEqual({ dir: s.dir, fatal: true, grows: false })
          continue
        }
        const n = tick(s, () => 0.5)
        expect(step.dir).toBe(n.dir)
        expect(step.fatal).toBe(n.over)
        expect(step.grows).toBe(!n.over && n.score > s.score)
        checked++
      }
    }
    expect(checked).toBeGreaterThan(2000)
  })

  it('얼린 상태로 돌려도(입력 불변) 같은 답 — 화면 함수는 엔진 상태를 바꾸지 않는다', () => {
    for (const s of playRun(3).slice(0, 200)) {
      const frozen = deepFreeze(structuredClone(s))
      const step = nextStep(frozen)
      const lead = leadFor(frozen.snake, step)
      expect(() => frameFor({ snake: frozen.snake, dir: frozen.dir, lead, bulges: [0.5] })).not.toThrow()
      expect(frozen).toEqual(s)
    }
  })
})

describe('틱 사이 보간', () => {
  it('진행도 0이면 칸 중심 그대로(= 예전 칸 단위 그림), 머리는 엔진 dir을 본다', () => {
    for (const s of playRun(5).slice(0, 120)) {
      const pts = spinePoints(s.snake, scaleLead(leadFor(s.snake, nextStep(s)), 0))
      const cells = s.snake.map((p) => ({ x: p.x + 0.5, y: p.y + 0.5 }))
      near(pts, cells)
      const pose = headPose(sampleSpine(pts), s.dir)
      const d = DIR_VEC[s.dir]
      expect(Math.round(Math.cos((pose.angle * Math.PI) / 180))).toBe(d.x)
      expect(Math.round(Math.sin((pose.angle * Math.PI) / 180))).toBe(d.y)
    }
  })

  it('이음매 없음: 틱 N의 끝(진행도 1) 모습 = 틱 N+1의 처음(진행도 0) 모습 — 죽지 않는 모든 틱', () => {
    let checked = 0
    for (let seed = 11; seed <= 30; seed++) {
      const r = rng(seed)
      let s = newSnakeGame(r)
      for (let i = 0; i < 300 && !s.over; i++) {
        const h = s.snake[0]
        s = changeDir(s, s.food.x > h.x ? 'right' : s.food.x < h.x ? 'left' : s.food.y > h.y ? 'down' : 'up')
        const step = nextStep(s)
        const end = frameFor({ snake: s.snake, dir: s.dir, lead: scaleLead(leadFor(s.snake, step), 1) })
        const n = tick(s, r)
        if (n.over) break
        const start = frameFor({ snake: n.snake, dir: n.dir, lead: scaleLead(leadFor(n.snake, nextStep(n)), 0) })
        expect(end.body).toBe(start.body)
        expect(end.bands).toBe(start.bands)
        expect(end.len).toBeCloseTo(start.len, 9)
        expect(end.head.x).toBeCloseTo(start.head.x, 9)
        expect(end.head.y).toBeCloseTo(start.head.y, 9)
        s = n
        checked++
      }
    }
    expect(checked).toBeGreaterThan(500)
  })

  it('먹지 않는 틱은 몸 길이가 틱 내내 같다(머리가 나간 만큼 꼬리가 들어온다), 먹는 틱은 1칸 늘어난다', () => {
    const s = newSnakeGame(() => 0.99) // 사과가 오른쪽 아래 끝 — 첫 틱엔 안 먹는다
    const g = leadFor(s.snake, nextStep(s))
    const lens = [0, 0.25, 0.5, 0.75, 1].map((p) => sampleSpine(spinePoints(s.snake, scaleLead(g, p))).len)
    for (const l of lens) expect(l).toBeCloseTo(lens[0], 1)
    // 바로 앞이 사과
    const eat: SnakeState = { ...s, food: { x: s.snake[0].x + 1, y: s.snake[0].y } }
    const st = nextStep(eat)
    expect(st.grows).toBe(true)
    const ge = leadFor(eat.snake, st)
    expect(sampleSpine(spinePoints(eat.snake, scaleLead(ge, 1))).len - sampleSpine(spinePoints(eat.snake, scaleLead(ge, 0))).len).toBeCloseTo(1, 6)
  })

  it('다음 칸이 벽·몸이면 머리는 FATAL_NUDGE만 내밀고 꼬리는 그대로', () => {
    const s: SnakeState = { ...newSnakeGame(() => 0), snake: [{ x: 19, y: 5 }, { x: 18, y: 5 }, { x: 17, y: 5 }], dir: 'right', pendingDir: 'right', queue: [] }
    const st = nextStep(s)
    expect(st.fatal).toBe(true)
    const lead = leadFor(s.snake, st)
    expect(lead.head).toEqual({ x: FATAL_NUDGE, y: 0 })
    expect(lead.tail).toEqual({ x: 0, y: 0 })
    // 끝난 판: 부딪힌 방향(엔진이 over 때 dir에 남긴 방향) 쪽으로 같은 만큼
    const over = tick(s, () => 0)
    expect(over.over).toBe(true)
    expect(leadFor(over.snake, nextStep(over)).head).toEqual({ x: FATAL_NUDGE, y: 0 })
    expect(crashPoint(over)).toEqual({ x: 20, y: 5.5 })
  })

  it('뒤따라 그리기(2차): 직전 몸 → 지금 엔진 상태 한 칸, 진행도 1의 모습 = 지금 엔진 몸 그대로(칸 중심), 머리는 엔진 칸을 넘지 않는다', () => {
    let checked = 0
    for (let seed = 31; seed <= 70; seed++) {
      const run = playRun(seed)
      for (let i = 2; i < run.length; i += 2) {
        const before = run[i - 1] // 입력까지 받은 틱 전 상태
        const cur = run[i]
        if (cur.over) {
          expect(transitOf(before.snake, cur)).toBeNull() // 끝난 판은 이동 없음(부딪힌 칸에서 코만 댄다)
          continue
        }
        const tr = transitOf(before.snake, cur)
        expect(tr).not.toBeNull()
        expect(tr!.step).toEqual({ dir: cur.dir, fatal: false, grows: cur.snake.length > before.snake.length })
        const at = (p: number) => spinePoints(tr!.from, scaleLead(leadFor(tr!.from, tr!.step), p))
        near(at(1), cur.snake.map((c) => ({ x: c.x + 0.5, y: c.y + 0.5 })))
        // 머리는 직전 칸 중심 → 엔진 칸 중심 선분 위만
        const a = { x: before.snake[0].x + 0.5, y: before.snake[0].y + 0.5 }
        for (const p of [0, 0.3, 0.7, 1]) {
          const h = at(p)[0]
          expect(h.x).toBeCloseTo(a.x + DIR_VEC[cur.dir].x * p, 9)
          expect(h.y).toBeCloseTo(a.y + DIR_VEC[cur.dir].y * p, 9)
        }
        checked++
      }
    }
    expect(checked).toBeGreaterThan(500)
    // 새 판(직전 몸 없음)·한 번에 두 칸은 이동 없음
    const s = newSnakeGame(() => 0.99)
    expect(transitOf(null, s)).toBeNull()
    const two = tick(tick(s, () => 0.99), () => 0.99)
    expect(transitOf(s.snake, two)).toBeNull()
  })

  it('고개 돌리기: 도는 쪽(시계 +1·반시계 −1·같거나 반대 0)과 가장 짧은 각', () => {
    expect(turnSign('up', 'right')).toBe(1)
    expect(turnSign('up', 'left')).toBe(-1)
    expect(turnSign('left', 'down')).toBe(-1)
    expect(turnSign('right', 'down')).toBe(1)
    expect(turnSign('up', 'up')).toBe(0)
    expect(turnSign('up', 'down')).toBe(0)
    expect(angleDiff(-90, 180)).toBe(-90)
    expect(angleDiff(170, -170)).toBe(20)
  })

  it('진행도: 틱 시작 0 → 130ms 1, 늦게 오는 틱은 1에서 기다린다', () => {
    expect(tickProgress(1000, 1000, 130)).toBe(0)
    expect(tickProgress(1065, 1000, 130)).toBeCloseTo(0.5, 9)
    expect(tickProgress(1200, 1000, 130)).toBe(1)
    expect(tickProgress(900, 1000, 130)).toBe(0)
  })

  it('눈동자 반응(카드 780 마감): 큐 0개 정면, 1개 꺾을 쪽, 한 틱 안 2개(U턴·지그재그)는 1개와 구별되는 위치', () => {
    const base = { ...newSnakeGame(() => 0.99), dir: 'up' as Dir, pendingDir: 'up' as Dir, queue: [] as Dir[] }
    expect(pupilOffset('up', base)).toEqual({ x: 0, y: 0 })
    const q1 = changeDir(base, 'left')
    const p1 = pupilOffset('up', q1)
    expect(p1).toEqual({ x: 0, y: -0.06 })
    // U턴(위→왼→아래): 뒤쪽으로 당겨 본다
    const uTurn = changeDir(q1, 'down')
    const pU = pupilOffset('up', uTurn)
    expect(pU.x).toBeLessThan(0)
    expect(pU.y).toBeLessThan(0)
    expect(pU).not.toEqual(p1)
    // 지그재그(위→오른→위): 앞·옆으로 본다
    const q1R = changeDir(base, 'right')
    const zig = changeDir(q1R, 'up')
    const pZ = pupilOffset('up', zig)
    expect(pZ.x).toBeGreaterThan(0)
    expect(pZ.y).toBeGreaterThan(0)
    expect(pZ).not.toEqual(pupilOffset('up', q1R))
    // 끝난 판은 정면
    expect(pupilOffset('up', { ...uTurn, over: true })).toEqual({ x: 0, y: 0 })
  })
})

describe('빠른 연속 먹기 꽃 키우기 & 위끝 +1 반전(카드 780 D4)', () => {
  it(`${FAST_EAT_WINDOW_MS}ms 안 연속 먹기만 단계 상승(상한 ${MAX_BLOOM_STREAK}), 넘으면 0으로 초기화`, () => {
    expect(nextBloomStreak(0, null, 130)).toBe(0)
    expect(nextBloomStreak(0, 23, 130)).toBe(1) // 23 * 130 = 2990ms ≤ 3000ms
    expect(nextBloomStreak(1, 10, 130)).toBe(2)
    expect(nextBloomStreak(2, 5, 130)).toBe(3)
    expect(nextBloomStreak(3, 4, 130)).toBe(MAX_BLOOM_STREAK)
    expect(nextBloomStreak(2, 24, 130)).toBe(0) // 24 * 130 = 3120ms > 3000ms
  })

  it('연속 먹기 단계가 오를수록 꽃 배율이 커지고 상한을 넘지 않는다', () => {
    expect(bloomScale(0)).toBe(1)
    expect(bloomScale(1)).toBeGreaterThan(1.1)
    expect(bloomScale(2)).toBeGreaterThan(bloomScale(1))
    expect(bloomScale(3)).toBeGreaterThan(bloomScale(2))
    expect(bloomScale(99)).toBe(bloomScale(MAX_BLOOM_STREAK))
    expect(bloomScale(-1)).toBe(1)
  })

  it('위끝 줄(y=0.5)에서 먹은 +1은 아래로 반전되고, 안쪽 줄은 위로 뜬다', () => {
    expect(plusOffsetY(0.5)).toBeGreaterThan(0)
    expect(plusOffsetY(1.5)).toBeLessThan(0)
    expect(plusOffsetY(10.5)).toBeLessThan(0)
  })
})

describe('몸 모양', () => {
  it('꼬리 끝은 가늘고, 먹은 혹 자리는 굵다', () => {
    expect(halfWidth(9.9, 10, [])).toBeLessThan(halfWidth(5, 10, []) * 0.45)
    expect(halfWidth(4, 10, [4])).toBeGreaterThan(halfWidth(4, 10, []) * 1.3)
  })

  it('혹은 머리에서 꼬리로 내려가고 꼬리를 지나면 사라진다', () => {
    const a = bulgePositions([1000], 1100, 8)
    const b = bulgePositions([1000], 1200, 8)
    expect(b[0]).toBeGreaterThan(a[0])
    expect(bulgePositions([1000], 1000 + 20_000, 8)).toEqual([])
    expect(bulgePositions([1000], 990, 8)).toEqual([])
  })

  it('꺾인 마디는 둥글게(중심선이 꼭짓점 칸 중심을 지나지 않는다)', () => {
    const snake = [{ x: 5, y: 4 }, { x: 5, y: 5 }, { x: 4, y: 5 }, { x: 3, y: 5 }]
    const sp = sampleSpine(spinePoints(snake, NO_LEAD))
    const corner = { x: 5.5, y: 5.5 }
    const closest = Math.min(...sp.pts.map((p) => Math.hypot(p.x - corner.x, p.y - corner.y)))
    expect(closest).toBeGreaterThan(0.1)
  })

  it('먹기 입자는 먹은 수로 정해진다(Math.random 0 — 엔진 사과 순서를 건드리지 않게)', () => {
    expect(eatCrumbs(3)).toEqual(eatCrumbs(3))
    expect(eatCrumbs(3)).not.toEqual(eatCrumbs(4))
  })
})

describe('소스 검사: 연출 파일은 엔진을 읽기만 한다', () => {
  it.each(['snakeFeel.ts', 'SnakeFx.tsx'])('%s에 저장·기록·판 바꾸기 호출 없음', (file) => {
    const src = readFileSync(join(__dirname, file), 'utf8').replace(/\/\*[\s\S]*?\*\/|\/\/.*$/gm, '')
    expect(src).not.toMatch(/localStorage|sessionStorage|storageKey|recordFinish|recordResult|sendHit|Math\.random/)
    expect(src).not.toMatch(/\b(changeDir|newSnakeGame|placeFood|applyDailyFood|dailyStartGame|growGarden)\s*\(/)
    expect(src).not.toMatch(/setRun|setInterval/)
  })
})
