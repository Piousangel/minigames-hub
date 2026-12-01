import { describe, expect, it } from 'vitest'
import { applyMove, initialState, isOver, result, territory } from './engine'
import { evaluate } from './ai'
import { chooseMove, mulberry32 } from './ai'
import { nearTiles, regionLabels, shareLine, verdictLine } from './summary'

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
  it('넓이 차 · 단수/복수 · You', () => {
    expect(verdictLine({ score: [17, 6], largest: [9, 6], winner: 0 }, ['Mallang', 'Tori'])).toBe('Mallang holds 11 more tiles — 17 to 6.')
    expect(verdictLine({ score: [7, 8], largest: [7, 8], winner: 1 }, ['You', 'Tori'])).toBe('Tori holds 1 more tile — 8 to 7.')
    expect(verdictLine({ score: [9, 2], largest: [9, 2], winner: 0 }, ['You', 'Tori'])).toBe('You hold 7 more tiles — 9 to 2.')
  })
  it('동점은 가장 넓은 영역으로, 그래도 같으면 무승부', () => {
    expect(verdictLine({ score: [10, 10], largest: [6, 9], winner: 1 }, ['Mallang', 'Tori'])).toBe('Same turf (10) — Tori wins on the biggest patch, 9 vs 6.')
    expect(verdictLine({ score: [10, 10], largest: [6, 6], winner: null }, ['Mallang', 'Tori'])).toBe('Same turf (10) and same biggest patch (6) — a draw.')
  })
})

describe('영역 넓이 표시', () => {
  it('끝난 판 40개: 편별 표시 넓이 합 = 엔진 점수, 영역마다 숫자 하나, 숫자 칸은 그 영역 안', () => {
    for (let seed = 1; seed <= 40; seed++) {
      const s = finished(seed)
      const r = result(s)
      const t = territory(s)
      const labels = regionLabels(s)
      for (const p of [0, 1] as const) expect(labels.filter((l) => l.owner === p).reduce((a, l) => a + l.size, 0)).toBe(r.score[p])
      expect(new Set(labels.map((l) => l.region)).size).toBe(labels.length)
      for (const l of labels) expect(t.region[l.cell]).toBe(l.region)
    }
  })
})

describe('지금 기세(nearTiles)', () => {
  it('시작 판은 대칭(같음), 끝난 판은 엔진 점수와 같고, 진행 중 차이는 컴퓨터 평가와 같다', () => {
    const [a, b] = nearTiles(initialState())
    expect(a).toBe(b)
    for (let seed = 1; seed <= 20; seed++) {
      const rng = mulberry32(seed)
      let s = initialState()
      while (!isOver(s)) {
        const n = nearTiles(s)
        expect(n[0] - n[1]).toBe(evaluate(s, 0))
        s = applyMove(s, chooseMove(s, 'easy', { rng })!)
      }
      expect(nearTiles(s)).toEqual(result(s).score)
    }
  })
})
