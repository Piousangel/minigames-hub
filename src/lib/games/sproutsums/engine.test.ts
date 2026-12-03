import { describe, expect, it } from 'vitest'
import {
  ADJ,
  VINES,
  canonical,
  evalVine,
  formatBoard,
  isJumpVine,
  isVineCells,
  judge,
  parseBoard,
  solve,
  vineIndex,
  vineShape,
} from './engine'

describe('화단 모양(브리프 3장 측정값과 같은가)', () => {
  it('변 19 · 덩굴 40 · 일자 8 · 삼각 10 · 꺾임 22 · 점프 8', () => {
    expect(ADJ.reduce((s, a) => s + a.length, 0) / 2).toBe(19)
    expect(VINES).toHaveLength(40)
    const count = (s: string) => VINES.filter((v) => vineShape(v) === s).length
    expect([count('straight'), count('triangle'), count('bent')]).toEqual([8, 10, 22])
    expect(VINES.filter(isJumpVine)).toHaveLength(8)
  })
  it('칸마다 덩굴 8~20개에 들고, 기호가 안 쓰이는 칸 0', () => {
    for (let c = 0; c < 10; c++) {
      const n = VINES.filter((v) => v.includes(c)).length
      expect(n).toBeGreaterThanOrEqual(8)
      expect(n).toBeLessThanOrEqual(20)
    }
  })
  it('가운데 줄 칸 3(맨 왼쪽)은 위 0·아래 7·옆 4와만 맞닿는다', () => {
    expect(ADJ[3]).toEqual([0, 4, 7])
    expect(ADJ[0]).toEqual([1, 3, 4])
  })
  it('맞닿지 않은 3칸·같은 칸·범위 밖은 덩굴이 아니다', () => {
    expect(isVineCells([0, 2, 8])).toBe(false)
    expect(isVineCells([0, 0, 1])).toBe(false)
    expect(isVineCells([0, 1, 10])).toBe(false)
    expect(vineIndex([0, 2, 8])).toBe(-1)
  })
})

describe('계산(읽기 순서, 우선순위 없음)', () => {
  const b = parseBoard('5|+1x3+6/2+1x5-3+7x2/3|24')
  it('브리프 2장 예시: 5 → +1 = 6 → ×3 = 18 → +6 = 24', () => {
    expect(evalVine(b.start, b.tags, [0, 1, 2])).toEqual({ steps: [6, 18, 24], value: 24 })
  })
  it('긋는 방향과 상관없이 같은 값', () => {
    expect(evalVine(b.start, b.tags, [2, 0, 1])).toEqual(evalVine(b.start, b.tags, [0, 1, 2]))
    expect(canonical([9, 3, 5])).toEqual([3, 5, 9])
  })
  it('곱셈이 먼저가 아니다: 5 +1 ×3 = 18 (표준 우선순위면 8)', () => {
    expect(evalVine(5, b.tags, [0, 1, 4]).steps.slice(0, 2)).toEqual([6, 18])
  })
  it('÷가 나누어떨어지지 않으면 null', () => {
    expect(evalVine(5, parseBoard('5|/2+1+1+1+1+1+1+1+1+1|10').tags, [0, 1, 3]).value).toBeNull()
  })
  it('음수 중간값 허용', () => {
    expect(evalVine(1, parseBoard('1|-9x2+1+1+1+1+1+1+1+1|10').tags, [0, 1, 3]).steps).toEqual([-8, -16, -15])
  })
})

describe('판정(3-1)', () => {
  const b = parseBoard('5|+1x3+6/2+1x5-3+7x2/3|24')
  it('정답 · 다시 긋기 · 맞닿지 않음 · 거리', () => {
    const v = judge(b, [1, 2, 0])
    expect(v.kind).toBe('found')
    expect(judge(b, [0, 1, 2], new Set([vineIndex([0, 1, 2])])).kind).toBe('again')
    expect(judge(b, [0, 2, 8]).kind).toBe('not-vine')
    const miss = judge(b, [7, 8, 9])
    expect(miss.kind === 'miss' || miss.kind === 'no-divide').toBe(true)
  })
  it('miss의 diff = 값 − 목표', () => {
    const m = judge(b, [4, 0, 1]) // 5 +1 ×3 +1 = 19 → 5 모자라요
    if (m.kind !== 'miss') throw new Error(m.kind)
    expect(m.eval.steps).toEqual([6, 18, 19])
    expect(m.diff).toBe(-5)
    expect(judge(b, [3, 4, 7]).kind).toBe('no-divide') // 5 ÷2
  })
})

describe('저장 형식', () => {
  it('왕복', () => {
    const s = '5|+1x3+6/2+1x5-3+7x2/3|24'
    expect(formatBoard(parseBoard(s))).toBe(s)
  })
  it('망가진 문자열은 던진다', () => {
    expect(() => parseBoard('5|+1x3|24')).toThrow()
    expect(() => parseBoard('0|+1x3+6/2+1x5-3+7x2/3|24')).toThrow()
    expect(() => parseBoard('5|+0x3+6/2+1x5-3+7x2/3|24')).toThrow()
  })
  it('solve = 전수 탐색', () => {
    const b = parseBoard('5|+1x3+6/2+1x5-3+7x2/3|24')
    expect(solve(b)).toEqual(VINES.map((_, i) => i).filter((i) => evalVine(5, b.tags, VINES[i]).value === 24))
  })
})
