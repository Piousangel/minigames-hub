import { readFileSync } from 'node:fs'
import { join } from 'node:path'
import { beforeAll, describe, expect, it } from 'vitest'
import { fixedBot, humanBot, median, playBot, randomBot, rotateBot } from './bots'
import {
  advance,
  angleFromVector,
  canDrop,
  COS,
  createGame,
  dailyQueue,
  DAILY_LEN,
  isBusy,
  isOutside,
  MAX_BODIES,
  MAX_STEPS_PER_FRAME,
  OUT_TICKS,
  R_ISLAND,
  queueAt,
  R_ESCAPE,
  R_RING,
  RADII,
  overBody,
  release,
  runAngles,
  SETTLE_CAP,
  SIN,
  START_ANGLE,
  stateHash,
  step,
  type Game,
} from './engine'
import { GOLDEN } from './golden'

/** 오늘의 판 20개(공개일부터) — 봇 비 관문의 '20시드' */
const DATES = Array.from({ length: 20 }, (_, i) => {
  const d = new Date(Date.UTC(2026, 11, 19 + i))
  return d.toISOString().slice(0, 10)
})

function stripComments(src: string): string {
  return src.replace(/\/\*[\s\S]*?\*\//g, '').replace(/(^|[^:])\/\/.*$/gm, '$1')
}

describe('Moss Isle 엔진 — 결정성 재료', () => {
  it('엔진·봇 코드에 삼각·거듭제곱·난수·시계 함수 0 (주석 제외)', () => {
    for (const f of ['engine.ts', 'bots.ts', 'golden.ts']) {
      const src = stripComments(readFileSync(join(__dirname, f), 'utf8'))
      expect(src, f).not.toMatch(/Math\.(sin|cos|tan|atan2?|asin|acos|pow|random|exp|log|hypot|cbrt)\b|\bDate\b|performance\.now/)
    }
  })

  it('정수 각도 표: 0·90·180·270°와 대칭, 단위 길이 ±0.2%', () => {
    expect([COS[0], SIN[0], COS[90], SIN[90], COS[180], SIN[270]]).toEqual([1024, 0, 0, 1024, -1024, -1024])
    for (let a = 0; a < 360; a++) {
      expect(Number.isInteger(COS[a]) && Number.isInteger(SIN[a])).toBe(true)
      const len2 = COS[a] * COS[a] + SIN[a] * SIN[a]
      expect(Math.abs(len2 - 1024 * 1024)).toBeLessThan(1024 * 1024 * 0.004)
      expect(SIN[a] + SIN[(360 - a) % 360]).toBe(0)
    }
  })

  it('angleFromVector: 표 내적 최대 각도(atan2 없이)', () => {
    expect(angleFromVector(1, 0)).toBe(0)
    expect(angleFromVector(0, 1)).toBe(90)
    expect(angleFromVector(-1, 0)).toBe(180)
    expect(angleFromVector(0, -1)).toBe(270)
    expect(angleFromVector(100, 100)).toBe(45)
    expect(angleFromVector(0, 0)).toBeNull()
    for (let a = 0; a < 360; a += 7) expect(angleFromVector(COS[a], SIN[a])).toBe(a)
  })
})

describe('Moss Isle 엔진 — 큐', () => {
  it('같은 날짜 = 같은 큐, 다른 날짜는 다른 큐', () => {
    expect(dailyQueue('2026-12-19')).toEqual(dailyQueue('2026-12-19'))
    expect(createGame({ mode: 'daily', date: '2026-12-19' }).queue).toEqual(dailyQueue('2026-12-19'))
    expect(dailyQueue('2026-12-19')).not.toEqual(dailyQueue('2026-12-20'))
    const distinct = new Set(DATES.map((d) => dailyQueue(d).join('')))
    expect(distinct.size).toBe(DATES.length)
  })

  it('30개 · 첫 둘은 같은 씨앗 · 첫 8개는 0~2단계 · 그 뒤 0~4단계(5종 모두 나옴)', () => {
    for (const d of DATES) {
      const q = dailyQueue(d)
      expect(q).toHaveLength(DAILY_LEN)
      expect(q.slice(0, 2)).toEqual([0, 0])
      for (const s of q.slice(0, 8)) expect(s).toBeLessThanOrEqual(2)
      for (const s of q.slice(8)) expect(s).toBeLessThanOrEqual(4)
    }
    const late = new Set(DATES.flatMap((d) => dailyQueue(d).slice(8)))
    expect([...late].sort()).toEqual([0, 1, 2, 3, 4])
  })

  it('연습: 같은 시드 = 같은 큐(무제한), 다른 시드는 다름', () => {
    const a = createGame({ mode: 'practice', seed: 42 })
    const b = createGame({ mode: 'practice', seed: 42 })
    const c = createGame({ mode: 'practice', seed: 43 })
    const qa = Array.from({ length: 80 }, (_, i) => queueAt(a, i))
    expect(Array.from({ length: 80 }, (_, i) => queueAt(b, i))).toEqual(qa)
    expect(Array.from({ length: 80 }, (_, i) => queueAt(c, i))).not.toEqual(qa)
    expect(queueAt(createGame({ mode: 'daily', date: '2026-12-19' }), DAILY_LEN)).toBeNull()
  })
})

describe('Moss Isle 엔진 — 규칙', () => {
  it('첫 합치기: 기본 각도로 두 번 놓으면 두 번째 투하에서 씨앗 둘이 합쳐진다', () => {
    const g = createGame({ mode: 'daily', date: '2026-12-19' })
    runAngles(g, [START_ANGLE, START_ANGLE])
    expect(g.merges).toBe(1)
    expect(g.score).toBe(2)
    expect(g.best).toBe(1)
    expect(g.bodies).toHaveLength(1)
  })

  it('정착 전에 뗀 각도는 맡아 두었다가 정착하는 틱에 놓는다(연타는 하나만)', () => {
    const g = createGame({ mode: 'practice', seed: 7 })
    expect(release(g, 270)).toBe(true)
    expect(canDrop(g)).toBe(false)
    expect(release(g, 90)).toBe(true) // 맡아 둠
    expect(release(g, 0)).toBe(false) // 이미 맡아 둔 각도가 있음
    expect(g.pending).toBe(90)
    let guard = 0
    while (g.index < 2 && guard++ < 1000) step(g)
    expect(g.index).toBe(2)
    expect(g.pending).toBeNull()
  })

  it('누산기: 프레임당 최대 4틱, 밀린 시간은 버린다', () => {
    const g = createGame({ mode: 'practice', seed: 1 })
    release(g, 270)
    const t0 = g.tick
    const r = advance(g, 0, 1)
    expect(r.steps).toBe(MAX_STEPS_PER_FRAME)
    expect(g.tick - t0).toBe(MAX_STEPS_PER_FRAME)
    expect(r.acc).toBe(0)
    const r2 = advance(g, 0, 1 / 60 + 1e-6)
    expect(r2.steps).toBe(1)
  })

  it('그루터기(최고 단계) 둘이 닿으면 둘 다 사라지고 128점', () => {
    const g = createGame({ mode: 'practice', seed: 1 })
    const r = RADII[6]
    g.bodies.push({ id: 1, stage: 6, r, x: 30 + r, y: 0, vx: 0, vy: 0, out: 0 }, { id: 2, stage: 6, r, x: 30 + 3 * r, y: 0, vx: 0, vy: 0, out: 0 })
    g.asleep = false
    step(g)
    expect(g.bodies).toHaveLength(0)
    expect(g.score).toBe(128)
  })

  it('끝: 판이 멈춘 뒤 고리 밖에 걸친 물체가 30틱 연속일 때만(그동안 투하를 막는다), 움직이는 동안은 세지 않는다', () => {
    const column = () => {
      const g = createGame({ mode: 'practice', seed: 1 })
      // 섬에서 고리 밖까지 기둥처럼 쌓인 판
      const s4 = R_ISLAND + RADII[4]
      const s3 = R_ISLAND + 2 * RADII[4] + RADII[3]
      const s2 = R_ISLAND + 2 * RADII[4] + 2 * RADII[3] + RADII[2]
      g.bodies.push({ id: 1, stage: 4, r: RADII[4], x: 0, y: -s4, vx: 0, vy: 0, out: 0 })
      g.bodies.push({ id: 2, stage: 3, r: RADII[3], x: 0, y: -s3, vx: 0, vy: 0, out: 0 })
      g.bodies.push({ id: 3, stage: 2, r: RADII[2], x: 0, y: -s2, vx: 0, vy: 0, out: 0 })
      expect(s2 + RADII[2]).toBeGreaterThan(R_RING)
      return g
    }
    const g = column()
    g.asleep = true
    expect(canDrop(g)).toBe(false)
    expect(isBusy(g)).toBe(true)
    for (let t = 1; t < OUT_TICKS; t++) step(g)
    expect(g.status).toBe('play')
    expect(g.overBy).toBeNull()
    step(g)
    expect(g.status).toBe('over')
    expect(g.overReason).toBe('ring')
    // 끝을 만든 물체 = 고리 밖에 걸친 둘(솔방울 id 2·클로버 id 3) 중 가장 많이 넘은 클로버 — 끝 화면이 이 물체를 강조한다
    expect(g.bodies.filter(isOutside).map((b) => b.id)).toEqual([2, 3])
    expect(g.overBy).toBe(3)
    expect(overBody(g)?.stage).toBe(2)
    // 같은 판이 깨어 있는(움직이는) 동안은 고리 밖이어도 카운트 0
    const w = column()
    w.asleep = false
    w.dropTick = w.tick
    step(w)
    expect(w.bodies.every((b) => b.out === 0)).toBe(true)
  })

  it('오늘의 판은 30개를 다 놓고 정착하면 done', () => {
    const g = runAngles(createGame({ mode: 'daily', date: GOLDEN.date }), GOLDEN.angles)
    expect(g.status).toBe('done')
    expect(g.index).toBe(DAILY_LEN)
    expect(release(g, 0)).toBe(false)
  })
})

describe('Moss Isle 엔진 — 골든', () => {
  it('고정 입력 열 → 최종 상태 해시·점수 골든(두 번 돌려도 같다)', () => {
    const a = runAngles(createGame({ mode: 'daily', date: GOLDEN.date }), GOLDEN.angles)
    const b = runAngles(createGame({ mode: 'daily', date: GOLDEN.date }), GOLDEN.angles)
    expect(stateHash(a)).toBe(stateHash(b))
    expect({ hash: stateHash(a), score: a.score, best: a.best, merges: a.merges, status: a.status }).toEqual({
      hash: GOLDEN.hash,
      score: GOLDEN.score,
      best: GOLDEN.best,
      merges: GOLDEN.merges,
      status: GOLDEN.status,
    })
  })

  it('손을 뗀 시각이 달라도(맡아 두기) 같은 각도 열이면 같은 결과', () => {
    const g = createGame({ mode: 'daily', date: GOLDEN.date })
    let i = 0
    let guard = 0
    // 매 틱 release를 시도한다(정착 전엔 맡아 두기) — 사람이 연타하는 경우
    while (g.status === 'play' && guard++ < 100_000) {
      if (i < GOLDEN.angles.length && g.pending === null && release(g, GOLDEN.angles[i])) i++
      if (i >= GOLDEN.angles.length && !isBusy(g)) break
      step(g)
    }
    expect(stateHash(g)).toBe(GOLDEN.hash)
  })
})

interface Sweep {
  nan: number
  escaped: number
  drops: number
  settledIn90: number
  forced: number
  overs: number
  fastOverAfterMerge: string[]
  /** 끝난 판마다 [시드, 마지막 합치기 → 끝 틱, 점수, 투하 수] */
  gaps: [number, number, number, number][]
  maxBodies: number
  full: number
  /** 고리 끝 판 수 · 끝 원인 id가 '고리 밖 + OUT_TICKS 연속' 물체를 가리키지 않는 판 */
  ringOvers: number
  badCulprit: string[]
  /** 고리 끝 판을 한 번 깨워 다시 재웠더니 고리 밖 물체가 0이 된 판(시드) — 가짜 끝 */
  wokeBack: number[]
  /** 고리 끝 판마다 끝 원인 물체가 판이 잠들기 직전(마지막으로 깨어 있던 틱 끝) 섬 쪽으로 움직이던 속도(px/틱, 바깥쪽이면 음수) */
  inwardBeforeSleep: number[]
  /** 잠들기 직전 기록에 끝 원인 물체가 없던 판(시드) — 측정 누락 */
  noPreSleep: number[]
}

/** 섬 중심 쪽(안쪽) 속도 성분. 양수 = 안쪽으로 움직이는 중 */
function inwardSpeed(b: { x: number; y: number; vx: number; vy: number }): number {
  const d = Math.sqrt(b.x * b.x + b.y * b.y)
  return d === 0 ? 0 : -(b.x * b.vx + b.y * b.vy) / d
}

/** 끝난 판을 한 번 깨워(끝 취소, 속도 그대로) 다시 잠들 때까지 돌린 사본. 원본은 그대로. */
function wakeOnce(g: Game): Game {
  const c = structuredClone(g) as Game
  c.status = 'play'
  c.overReason = null
  c.overBy = null
  for (const b of c.bodies) b.out = 0
  c.asleep = false
  c.quiet = 0
  c.dropTick = c.tick
  let k = 0
  while (!c.asleep && c.status === 'play' && k++ <= SETTLE_CAP) step(c)
  return c
}

/** 무작위 1,000판: 연습 시드 1..1000, 무작위 각도, 판당 최대 45개 투하(오늘의 판 30개보다 길게 — 가득 찬 판까지) */
function randomSweep(seeds: readonly number[]): Sweep {
  const s: Sweep = {
    nan: 0,
    escaped: 0,
    drops: 0,
    settledIn90: 0,
    forced: 0,
    overs: 0,
    fastOverAfterMerge: [],
    gaps: [],
    maxBodies: 0,
    full: 0,
    ringOvers: 0,
    badCulprit: [],
    wokeBack: [],
    inwardBeforeSleep: [],
    noPreSleep: [],
  }
  // 마지막으로 깨어 있던 틱 끝의 고리 근처 물체 안쪽 속도(id → px/틱). 잠드는 틱은 속도를 0으로 지우므로 그 직전 틱 값이 '잠들기 직전'이다.
  const preSleep = new Map<number, number>()
  for (const seed of seeds) {
    const g = createGame({ mode: 'practice', seed })
    const bot = randomBot(seed * 7919)
    let d = 0
    let guard = 0
    preSleep.clear()
    while (g.status === 'play' && guard++ < 200_000) {
      if (d < 45 && canDrop(g)) {
        release(g, bot(g))
        d++
        continue
      }
      if (d >= 45 && !isBusy(g)) break
      step(g)
      if (!g.asleep) {
        preSleep.clear()
        // 고리에 닿을 만큼 바깥(넘기 2px 전부터)인 물체만 — 잠든 판에서 끝 원인이 될 수 있는 후보
        for (const b of g.bodies) if (Math.sqrt(b.x * b.x + b.y * b.y) + b.r > R_RING - 2) preSleep.set(b.id, inwardSpeed(b))
      }
      for (const b of g.bodies) {
        if (!Number.isFinite(b.x) || !Number.isFinite(b.y) || !Number.isFinite(b.vx) || !Number.isFinite(b.vy)) s.nan++
        if (b.x * b.x + b.y * b.y > R_ESCAPE * R_ESCAPE) s.escaped++
      }
      if (g.bodies.length > s.maxBodies) s.maxBodies = g.bodies.length
    }
    s.drops += g.settleTicks.length
    s.settledIn90 += g.settleTicks.filter((t) => t <= 90).length
    s.forced += g.forcedSettles
    if (g.status === 'over') {
      s.overs++
      if (g.overReason === 'full') s.full++
      if (g.tick - g.lastMergeTick <= 30) s.fastOverAfterMerge.push(`${seed}:${g.tick - g.lastMergeTick}`)
      s.gaps.push([seed, g.tick - g.lastMergeTick, g.score, d])
      if (g.overReason === 'ring') {
        s.ringOvers++
        const c = overBody(g)
        if (!c || !isOutside(c) || c.out < OUT_TICKS) s.badCulprit.push(`${seed}:${g.overBy}`)
        if (!wakeOnce(g).bodies.some(isOutside)) s.wokeBack.push(seed)
        const v = g.overBy === null ? undefined : preSleep.get(g.overBy)
        if (v === undefined) s.noPreSleep.push(seed)
        else s.inwardBeforeSleep.push(v)
      }
    } else if (g.overBy !== null) s.badCulprit.push(`${seed}:not-over`)
  }
  return s
}

describe('Moss Isle 엔진 — 무작위 1,000판', () => {
  const seeds = Array.from({ length: 1000 }, (_, i) => i + 1)
  let s: Sweep
  beforeAll(() => {
    s = randomSweep(seeds)
  })

  it('NaN 0 · 판 밖 탈출 0 · 물체 ≤45(가득 참 끝 0)', () => {
    expect(s.nan).toBe(0)
    expect(s.escaped).toBe(0)
    expect(s.maxBodies).toBeLessThanOrEqual(MAX_BODIES)
    expect(s.full).toBe(0)
  })

  it('투하 99% 이상이 90틱 안에 정착(강제 정착 포함 전체 분모)', () => {
    expect(s.drops).toBeGreaterThan(15_000)
    expect(s.settledIn90 / s.drops).toBeGreaterThanOrEqual(0.99)
  })

  // 끝 판정은 판이 잠든 뒤에만 센다(엔진 countOut). 합치기는 판을 깨우므로 합친 뒤 끝까지는 구조상 ≥ 잠듦 5틱 + 30틱이다 —
  // 이 검사는 그 구조가 깨지지 않았는지(예: 움직이는 중에 세기 시작) 지킨다. 1차 규칙(정지한 물체 개별 카운트)에서는 10/1000판이 30틱 안이었다.
  it('끝 원인: 고리 끝 판마다 overBy가 고리 밖에 OUT_TICKS 연속 머문 물체를 가리킨다(끝 화면 강조 대상)', () => {
    expect(s.ringOvers).toBeGreaterThan(500)
    expect(s.badCulprit).toEqual([])
  })

  // 리뷰(#683 issuecomment-7676673462) 2: '잠든 판에서 30틱'은 잠든 판이 움직이지 않아 구조상 항상 참이다. 실패할 수 있는 관문 —
  // 끝난 판을 한 번 깨워 다시 재웠을 때 고리 안으로 돌아오면 그 끝은 가짜(아직 구르는 중에 끝냄)다. 끝 판정이 정지를 기다리지 않으면 빨강.
  it('끝난 판을 한 번 깨워 다시 재우면 고리 안으로 돌아오는 비율 ≤ 2%(가짜 끝 상한)', () => {
    expect(s.ringOvers).toBeGreaterThan(500)
    expect(s.wokeBack.length / s.ringOvers).toBeLessThanOrEqual(0.02)
  })

  // 리뷰(#685 issuecomment-7677911277) ⑤: 위 깨움 관문은 엔진 잠듦 문턱을 그대로 써서 문턱을 0.17 → 0.5로 늦춘 회귀도 0.8%로 통과했다.
  // 끝 원인 물체가 '아직 안쪽으로 미끄러지던 중'에 판이 잠들었는지를 엔진 상수와 무관한 값(px/틱)으로 직접 잰다 — 지금 p99 0.088(1,000판 고리 끝 1,000),
  // 잠듦 문턱 0.5 변이에서 0.232로 빨강(깨움 관문은 그 변이에서도 초록).
  it('끝 원인 물체가 잠들기 직전 안쪽 속도 p99 ≤ 0.12px/틱(잠듦 문턱 완화 회귀 상한)', () => {
    expect(s.ringOvers).toBeGreaterThan(500)
    expect(s.noPreSleep).toEqual([])
    expect(s.inwardBeforeSleep).toHaveLength(s.ringOvers)
    const v = [...s.inwardBeforeSleep].sort((a, b) => a - b)
    const p99 = v[Math.ceil(v.length * 0.99) - 1]
    expect(p99).toBeLessThanOrEqual(0.12)
  })

  it("'합친 지 30틱 안 게임오버' 0", () => {
    expect(s.overs).toBeGreaterThan(0)
    expect(s.fastOverAfterMerge).toEqual([])
  })

  // 회귀 픽스처: 위 1,000판에서 합치기와 끝이 가장 가까웠던 10판(시드, 간격 틱, 점수, 투하 수)을 그대로 단언한다.
  it('회귀 픽스처 10시드: 합치기와 가장 가까운 끝 10판의 간격·점수·투하 수가 그대로', () => {
    const FIX: [number, number, number, number][] = [
      [779, 38, 74, 19], [734, 39, 78, 19], [167, 40, 70, 15], [263, 40, 40, 16], [972, 40, 40, 18],
      [34, 41, 32, 17], [151, 41, 46, 14], [447, 41, 52, 15], [845, 41, 68, 19], [862, 41, 110, 26],
    ]
    const closest = [...s.gaps].sort((a, b) => a[1] - b[1] || a[0] - b[0]).slice(0, 10)
    expect(closest).toEqual(FIX)
    const f = randomSweep(FIX.map((x) => x[0]))
    expect(f.gaps).toEqual(FIX)
  })

  it('잠든 판을 새 물체 없이 깨워도 0.5px 넘게 움직이는 상태 ≤ 5%(얼어붙은 미끄러짐 상한)', () => {
    let n = 0
    let moved = 0
    for (const seed of seeds.slice(0, 300)) {
      const g = createGame({ mode: 'practice', seed })
      const bot = randomBot(seed * 7919)
      let d = 0
      let guard = 0
      while (g.status === 'play' && guard++ < 200_000 && d < 45) {
        if (canDrop(g)) {
          if (g.bodies.length > 2 && d % 3 === 0) {
            const c = structuredClone(g) as Game
            const before = new Map(c.bodies.map((b) => [b.id, [b.x, b.y]]))
            c.asleep = false
            c.dropTick = c.tick
            let k = 0
            while (!c.asleep && c.status === 'play' && k++ < 400) step(c)
            let mx = 0
            for (const b of c.bodies) {
              const p = before.get(b.id)
              if (p) mx = Math.max(mx, Math.sqrt((b.x - p[0]) ** 2 + (b.y - p[1]) ** 2))
            }
            n++
            if (mx > 0.5) moved++
          }
          release(g, bot(g))
          d++
          continue
        }
        step(g)
      }
    }
    expect(n).toBeGreaterThan(1000)
    expect(moved / n).toBeLessThanOrEqual(0.05)
  })

  it('정착 뒤 60틱 동안 위치 변화 0(잠든 판은 스스로 깨지 않는다)', () => {
    let checked = 0
    for (const seed of seeds.slice(0, 40)) {
      const g = createGame({ mode: 'practice', seed })
      const bot = randomBot(seed)
      let guard = 0
      while (g.status === 'play' && guard++ < 50_000 && g.index < 25) {
        if (canDrop(g)) {
          if (g.bodies.length > 0) {
            const before = snapshot(g)
            for (let t = 0; t < 60; t++) step(g)
            expect(snapshot(g)).toEqual(before)
            expect(canDrop(g)).toBe(true)
            checked++
          }
          release(g, bot(g))
          continue
        }
        step(g)
      }
    }
    expect(checked).toBeGreaterThan(300)
  })
})

function snapshot(g: Game): number[] {
  return g.bodies.flatMap((b) => [b.id, b.stage, b.x, b.y, b.r])
}

describe('Moss Isle 엔진 — 퇴화 관문(고리 너비)', () => {
  let human: number[] = []
  const vs = (bot: (i: number) => ReturnType<typeof fixedBot>) => median(DATES.map((d, i) => playBot({ mode: 'daily', date: d }, bot(i)).game.score))
  beforeAll(() => {
    human = DATES.map((d) => playBot({ mode: 'daily', date: d }, humanBot).game.score)
  })

  it('사람형 봇은 오늘의 판을 대부분 끝까지 간다(관문의 분모가 살아 있다)', () => {
    expect(median(human)).toBeGreaterThan(150)
  })

  // 공개 글(gameIntros·registry FAQ·가이드 moss-isle)이 이 두 값을 그대로 쓴다(#680 PR-B, H4 '우리만 줄 수 있는 사실'). 물리를 바꿔 값이 달라지면
  // 여기서 먼저 깨진다 — 글 세 곳을 함께 고친다.
  it('공개 글 수치: 사람형 봇 중앙 318 · 고정 각도 연타 중앙 6(20일, 4방향 모두)', () => {
    expect(median(human)).toBe(318)
    for (const a of [START_ANGLE, 0, 90, 180]) expect(vs(() => fixedBot(a)), `${a}°`).toBe(6)
  })

  it('고정 각도 연타 봇 중앙 점수 ≤ 사람형 봇 0.5배(20시드, 0·90·180·270°)', () => {
    for (const a of [START_ANGLE, 0, 90, 180]) expect(vs(() => fixedBot(a)), `${a}°`).toBeLessThanOrEqual(0.5 * median(human))
  })

  it('무작위 봇 중앙 점수 ≤ 사람형 봇 0.5배(20시드)', () => {
    expect(vs((i) => randomBot(1000 + i))).toBeLessThanOrEqual(0.5 * median(human))
  })

  // 1차 혹평 [상] 2: 매번 같은 각도만큼 돌리는 '고르게 채우기'도 퇴화 전략이다(1차 물리에서 −15°가 0.52로 실패).
  it('회전 연타 봇(±5~40°·72°·137°) 중앙 점수 ≤ 사람형 봇 0.5배(20시드)', () => {
    for (const d of [-40, -30, -20, -15, -10, -5, 5, 10, 15, 20, 30, 40, 72, 137]) {
      expect(vs(() => rotateBot(d)), `${d}°`).toBeLessThanOrEqual(0.5 * median(human))
    }
  })
})
