import { describe, expect, it } from 'vitest'
import { applyMove, initialState, isOver, result, territory } from './engine'
import { chooseMove, mulberry32 } from './ai'
import { nearFlowers, regionLabels, shareLine, verdictLine } from './summary'

function finished(seed: number) {
  const rng = mulberry32(seed)
  let s = initialState()
  while (!isOver(s)) s = applyMove(s, chooseMove(s, 'easy', { rng })!)
  return s
}

describe('공유 문구', () => {
  it('우리 형식: Garden Turf · Mallang 28–21 Tori (en dash)', () => {
    expect(shareLine([28, 21])).toBe('Garden Turf · Mallang 28–21 Tori')
    expect(shareLine([3, 30], { kind: 'cpu', level: 'normal' })).toBe('Garden Turf · Mallang 3–30 Tori · vs computer (Normal)')
  })
})

describe('승패 한 줄', () => {
  it('꽃 차 · 단수/복수 · You', () => {
    expect(verdictLine({ score: [6, 3], tiles: [21, 28], winner: 0 }, ['Mallang', 'Tori'])).toBe('Mallang fenced in 3 more flowers — 6 to 3.')
    expect(verdictLine({ score: [4, 5], tiles: [20, 20], winner: 1 }, ['You', 'Tori'])).toBe('Tori fenced in 1 more flower — 5 to 4.')
    expect(verdictLine({ score: [5, 2], tiles: [9, 2], winner: 0 }, ['You', 'Tori'])).toBe('You fenced in 3 more flowers — 5 to 2.')
  })
  it('꽃이 같으면 넓이로, 그래도 같으면 무승부', () => {
    expect(verdictLine({ score: [4, 4], tiles: [12, 19], winner: 1 }, ['Mallang', 'Tori'])).toBe('Same flowers (4) — Tori wins on bigger turf, 19 tiles to 12.')
    expect(verdictLine({ score: [4, 4], tiles: [15, 15], winner: null }, ['Mallang', 'Tori'])).toBe('Same flowers (4) and same turf (15 tiles) — a draw.')
  })
})

describe('영역 꽃 수 표시', () => {
  it('끝난 판 40개: 편별 표시 꽃 수 합 = 엔진 점수, 꽃 있는 영역마다 숫자 하나(0은 없음), 숫자 칸은 그 영역 안', () => {
    for (let seed = 1; seed <= 40; seed++) {
      const s = finished(seed)
      const r = result(s)
      const t = territory(s)
      const labels = regionLabels(s)
      for (const p of [0, 1] as const) expect(labels.filter((l) => l.owner === p).reduce((a, l) => a + l.size, 0)).toBe(r.score[p])
      expect(new Set(labels.map((l) => l.region)).size).toBe(labels.length)
      for (const l of labels) {
        expect(t.region[l.cell]).toBe(l.region)
        expect(l.size).toBeGreaterThan(0)
      }
    }
  })
})

describe('지금 기세(nearFlowers)', () => {
  it('시작 판은 대칭(같음), 끝난 판은 엔진 점수와 같다', () => {
    const [a, b] = nearFlowers(initialState())
    expect(a).toBe(b)
    for (let seed = 1; seed <= 20; seed++) {
      const rng = mulberry32(seed)
      let s = initialState()
      while (!isOver(s)) s = applyMove(s, chooseMove(s, 'easy', { rng })!)
      expect(nearFlowers(s)).toEqual(result(s).score)
    }
  })
})
