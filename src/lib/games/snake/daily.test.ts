import { describe, expect, it } from 'vitest'
import { changeDir, GRID, newSnakeGame, tick, type Point, type SnakeState } from './engine'
import {
  DAILY_FLOWERS,
  applyDailyFood,
  bestOn,
  dailyFood,
  dailyNumber,
  dailyShareText,
  dailyStartGame,
  flowersFor,
  mergeDailyBest,
  parseDailyRecord,
  recordDailyStreak,
} from './daily'

const D = '2026-12-02'
const key = (p: Point) => `${p.x},${p.y}`

describe('snake daily — 날짜로 정해지는 사과', () => {
  it('같은 날짜 = 같은 사과 순서(0..29), 다른 날짜 = 다른 순서', () => {
    const body = newSnakeGame(() => 0).snake
    const a = Array.from({ length: 30 }, (_, k) => key(dailyFood(D, k, body)))
    const b = Array.from({ length: 30 }, (_, k) => key(dailyFood(D, k, body)))
    const c = Array.from({ length: 30 }, (_, k) => key(dailyFood('2026-12-03', k, body)))
    expect(b).toEqual(a)
    expect(c).not.toEqual(a)
  })

  it('k번째 사과 자리는 뱀 몸과 무관(겹치지 않으면 같은 칸)', () => {
    const p = dailyFood(D, 5, [])
    const other: Point[] = [{ x: (p.x + 3) % GRID, y: p.y }, { x: (p.x + 4) % GRID, y: p.y }]
    expect(key(dailyFood(D, 5, other))).toBe(key(p))
  })

  it('사과는 언제나 빈 칸 — 몸이 그 칸을 덮으면 다른 빈 칸', () => {
    for (let k = 0; k < 50; k++) {
      const p = dailyFood(D, k, [])
      const q = dailyFood(D, k, [p])
      expect(key(q)).not.toBe(key(p))
    }
    // 거의 꽉 찬 판: 빈 칸 하나뿐이어도 그 칸을 찾는다
    const full: Point[] = []
    for (let y = 0; y < GRID; y++) for (let x = 0; x < GRID; x++) if (!(x === 7 && y === 13)) full.push({ x, y })
    expect(dailyFood(D, 3, full)).toEqual({ x: 7, y: 13 })
  })

  it('366일 동안 첫 사과가 시작 뱀과 겹치지 않고 판 안', () => {
    const start = dailyStartGame(D)
    for (let i = 0; i < 366; i++) {
      const day = new Date(Date.parse(`${D}T00:00:00Z`) + i * 86_400_000).toISOString().slice(0, 10)
      const g = dailyStartGame(day)
      expect(g.snake).toEqual(start.snake)
      expect(g.snake.some((s) => key(s) === key(g.food))).toBe(false)
      expect(g.food.x).toBeGreaterThanOrEqual(0)
      expect(g.food.y).toBeLessThan(GRID)
    }
  })

  it('applyDailyFood: 먹은 틱에만 다음 날짜 사과로 바꾼다(엔진의 무작위 사과 무시)', () => {
    // 첫 사과를 머리 앞 오른쪽 칸에 둔 판을 손으로 만든다
    let g: SnakeState = { ...dailyStartGame(D), food: { x: 11, y: 10 } }
    const next = tick(g, Math.random)
    expect(next.score).toBe(1)
    const fixed = applyDailyFood(g, next, D)
    expect(fixed.food).toEqual(dailyFood(D, 1, fixed.snake))
    // 안 먹은 틱은 그대로
    g = fixed
    const plain = tick(changeDir(g, 'down'), Math.random)
    expect(applyDailyFood(g, plain, D)).toBe(plain)
  })

  it('번호: 2026-12-02 = #1, 다음 날 #2, 이전 날짜는 1', () => {
    expect(dailyNumber(D)).toBe(1)
    expect(dailyNumber('2026-12-03')).toBe(2)
    expect(dailyNumber('2026-11-01')).toBe(1)
    expect(dailyNumber('garbage')).toBe(1)
  })

  it('꽃 평가: 8·16·25에서 한 송이씩', () => {
    expect(DAILY_FLOWERS).toEqual([8, 16, 25])
    expect([0, 7, 8, 15, 16, 24, 25, 99].map(flowersFor)).toEqual([0, 0, 1, 1, 2, 2, 3, 3])
  })

  it('공유 글: 번호·점수·꽃·연속, 판 자리 없음', () => {
    const t = dailyShareText('2026-12-03', 17, 3)
    expect(t).toContain('Snake Daily #2')
    expect(t).toContain('17 apples')
    expect(t).toContain('🌸🌸🌱')
    expect(t).toContain('3-day streak')
    expect(dailyShareText(D, 1, 1)).not.toContain('streak')
  })
})

describe('snake daily — 저장(best:snake:daily)', () => {
  it('손상 값은 던지지 않고 null', () => {
    for (const raw of [null, '', '{garbage', '"x"', '[]', '{"date":"x","score":3}', '{"date":"2026-12-02","score":-1}', '{"date":"2026-12-02","score":1.5}', '{"date":"2026-12-02"}']) {
      expect(parseDailyRecord(raw)).toBeNull()
    }
    expect(parseDailyRecord('{"date":"2026-12-02","score":0}')).toEqual({ date: D, score: 0 })
  })

  it('같은 날은 높은 점수만, 다른 날 기록은 오늘 기록 없음', () => {
    const r1 = mergeDailyBest(null, D, 5, D)
    expect(r1).toEqual({ date: D, score: 5 })
    expect(mergeDailyBest(r1, D, 3, D)).toEqual({ date: D, score: 5 })
    expect(mergeDailyBest(r1, D, 9, D)).toEqual({ date: D, score: 9 })
    expect(bestOn(r1, '2026-12-03')).toBeNull()
    // 어제 기록은 오늘 첫 판이 덮는다
    expect(mergeDailyBest(r1, '2026-12-03', 1, '2026-12-03')).toEqual({ date: '2026-12-03', score: 1 })
  })

  it('날짜 가장자리: 더 나중 기록은 지키고, 미래(시계 오류) 기록은 덮고, 미래 판은 안 씀', () => {
    const later = { date: '2026-12-03', score: 4 }
    // 자정 전에 연 어제 판을 끝냄 — 오늘 기록을 지운다면 실패
    expect(mergeDailyBest(later, D, 9, '2026-12-03')).toBe(later)
    // 저장값이 오늘보다 미래 → 이번 판으로 덮는다
    expect(mergeDailyBest({ date: '2027-01-01', score: 50 }, D, 2, D)).toEqual({ date: D, score: 2 })
    // 판 날짜가 오늘보다 미래 → 그대로
    const rec = { date: D, score: 1 }
    expect(mergeDailyBest(rec, '2026-12-05', 30, D)).toBe(rec)
  })
})

describe('snake daily — 연속(best:snake:streak)', () => {
  it('첫날 1, 다음 날 2, 같은 날 두 번은 그대로', () => {
    const s1 = recordDailyStreak(undefined, D, D)!
    expect(s1.streak).toBe(1)
    expect(recordDailyStreak(s1, D, D)).toBe(s1)
    expect(recordDailyStreak(s1, '2026-12-03', '2026-12-03')!.streak).toBe(2)
  })

  it('과거 날짜 판은 연속을 바꾸지 않고, 미래 판도 바꾸지 않는다', () => {
    const s = { lastDate: '2026-12-03', streak: 4 }
    expect(recordDailyStreak(s, D, '2026-12-03')).toBe(s)
    expect(recordDailyStreak(s, '2026-12-09', '2026-12-03')).toBe(s)
  })

  it('저장된 마지막 날짜가 오늘보다 미래면 이 판 날짜로 새로 시작(최고 기록 보존)', () => {
    const s = recordDailyStreak({ lastDate: '2027-05-01', streak: 9 }, D, D)!
    expect(s.lastDate).toBe(D)
    expect(s.streak).toBe(1)
    expect(s.maxStreak).toBe(9)
  })
})
