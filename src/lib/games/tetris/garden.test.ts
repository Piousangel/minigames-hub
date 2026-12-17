import { describe, expect, it } from 'vitest'
import { chainPitch } from '@/lib/games/g2048/garden'
import {
  HARVEST_CAP,
  clearedRows,
  joinClasses,
  soilClass,
  MAX_BLOOM_STEP,
  bloomPitch,
  harvest,
  nextBloom,
  nextGoal,
  PIECE_FLOWER,
} from './garden'

describe('정원 테트리스(#339) 이어 지우기 사슬', () => {
  it('줄을 지우면 지운 줄 수만큼 오르고, 줄 없는 고정 한 번이면 0(처음 음)', () => {
    expect(nextBloom(0, 1)).toBe(1)
    expect(nextBloom(1, 2)).toBe(3)
    expect(nextBloom(3, 4)).toBe(7)
    expect(nextBloom(7, 0)).toBe(0)
  })

  it('한 번에 2줄이면 바로 한 단계 오른 음', () => {
    expect(bloomPitch(nextBloom(0, 1))).toBe(1)
    expect(bloomPitch(nextBloom(0, 2))).toBeGreaterThan(1)
  })

  it('오답 검사: 10번 연속 지워도 음 높이가 상한(한 옥타브)에서 멈춘다', () => {
    let chain = 0
    const pitches: number[] = []
    for (let i = 0; i < 10; i++) {
      chain = nextBloom(chain, 1)
      pitches.push(bloomPitch(chain))
    }
    for (let i = 1; i < pitches.length; i++) expect(pitches[i]).toBeGreaterThanOrEqual(pitches[i - 1])
    expect(pitches.at(-1)).toBe(2)
    expect(Math.max(...pitches)).toBe(2)
    expect(bloomPitch(999)).toBe(2)
    expect(MAX_BLOOM_STEP).toBe(5)
    // 2048 정원·기억·타자와 같은 음계(장조 5음) — 게임마다 다른 음이 나지 않게
    for (const n of [1, 2, 3, 4, 5, 6, 9]) expect(bloomPitch(n)).toBe(chainPitch(n))
    // 끊기면 처음 음
    expect(bloomPitch(nextBloom(chain, 0))).toBe(1)
  })
})

describe('결과 꽃밭', () => {
  it('지운 줄 수만큼 꽃, 상한 넘으면 +N', () => {
    expect(harvest(0)).toEqual({ shown: 0, extra: 0 })
    expect(harvest(7)).toEqual({ shown: 7, extra: 0 })
    expect(harvest(HARVEST_CAP)).toEqual({ shown: HARVEST_CAP, extra: 0 })
    expect(harvest(HARVEST_CAP + 13)).toEqual({ shown: HARVEST_CAP, extra: 13 })
  })

  it('다음 목표: 기록을 못 넘었으면 남은 점수, 넘었으면 다음 레벨까지 줄 수', () => {
    expect(nextGoal({ score: 120, best: 500, lines: 3, newBest: false })).toBe('380 more to beat your best')
    expect(nextGoal({ score: 500, best: 500, lines: 3, newBest: true })).toBe('Next goal: Level 2 · 7 more lines')
    expect(nextGoal({ score: 900, best: 900, lines: 10, newBest: true })).toBe('Next goal: Level 3 · 10 more lines')
    expect(nextGoal({ score: 500, best: 500, lines: 0, newBest: false })).toBe('Next goal: Level 2 · 10 more lines')
  })

  it('#748: 한 줄 남으면 단수(1 more line)', () => {
    expect(nextGoal({ score: 500, best: 500, lines: 9, newBest: true })).toBe('Next goal: Level 2 · 1 more line')
    expect(nextGoal({ score: 900, best: 900, lines: 19, newBest: false })).toBe('Next goal: Level 3 · 1 more line')
  })
})

describe('조각 7종 = 꽃 7종(색만으로 가르지 않게 무늬가 다 다르다)', () => {
  it('id 1..7 모두 서로 다른 이름', () => {
    const names = [1, 2, 3, 4, 5, 6, 7].map((id) => PIECE_FLOWER[id])
    expect(names.every(Boolean)).toBe(true)
    expect(new Set(names).size).toBe(7)
  })
})

describe('clearedRows — 꽃 피움 자리(#358)', () => {
  const W = 4
  const empty = () => Array<number>(W).fill(0)
  it('직전 판 + 고정 칸으로 꽉 찬 행만, 위→아래 순서', () => {
    // 행 2: [1,1,1,0] + 고정 (2,3) → 꽉 참 / 행 3: [1,1,0,0] + 고정 (3,2) → 빈칸 남음 / 행 4: [1,0,1,1] + 고정 (4,1) → 꽉 참
    const prev = [empty(), empty(), [1, 1, 1, 0], [1, 1, 0, 0], [1, 0, 1, 1]]
    const locked = [{ r: 2, c: 3 }, { r: 3, c: 2 }, { r: 4, c: 1 }, { r: 1, c: 0 }]
    expect(clearedRows(prev, locked, 2)).toEqual([2, 4])
  })
  it('지운 줄이 없으면 빈 배열', () => {
    expect(clearedRows([empty()], [{ r: 0, c: 0 }], 0)).toEqual([])
  })
  it('직전 판이 없거나 개수가 어긋나면 고정 칸의 아래쪽 행부터', () => {
    const locked = [{ r: 5, c: 0 }, { r: 6, c: 0 }, { r: 7, c: 0 }]
    expect(clearedRows(null, locked, 2)).toEqual([6, 7])
    expect(clearedRows([empty(), empty(), empty(), empty(), empty(), empty(), empty(), empty()], locked, 1)).toEqual([7])
  })
})

describe('soilClass — 흙 칸 결(#358)', () => {
  it('결정적이고, 바둑판 2톤이 번갈아 나온다', () => {
    expect(soilClass(0, 10)).toBe(soilClass(0, 10))
    expect(soilClass(0, 10).includes('tetris-hole-alt')).toBe(false)
    expect(soilClass(1, 10).includes('tetris-hole-alt')).toBe(true)
    expect(soilClass(10, 10).includes('tetris-hole-alt')).toBe(true)
  })
  it('200칸 중 무늬 4종이 다 나오되, 무늬 칸은 대략 8칸에 1칸(바닥 노이즈 상한 1/6)', () => {
    const kinds = Array.from({ length: 200 }, (_, i) => soilClass(i, 10).match(/tetris-soil-(\w)/)?.[1] ?? '-')
    expect([...new Set(kinds)].sort()).toEqual(['-', 'a', 'b', 'c', 'd'])
    expect(kinds.filter((k) => k !== '-').length).toBeLessThanOrEqual(200 / 6)
  })
})

describe('joinClasses — 같은 조각 이음(#358)', () => {
  it('가로·세로로 맞닿은 같은 무리만 잇고, 줄 끝을 넘어 잇지 않는다', () => {
    // 3열: [a1 a1 .] / [.  a1 2] / [2 . .]
    const g = ['a1', 'a1', null, null, 'a1', '2', '2', null, null]
    const j = joinClasses(g, 3)
    expect(j[0]).toBe('tetris-jr')
    expect(j[1].split(' ').sort()).toEqual(['tetris-jb', 'tetris-jl'])
    expect(j[4]).toBe('tetris-jt')
    expect(j[5]).toBe('') // 2열 끝의 '2'와 다음 줄 0열 '2'는 이웃이 아니다
    expect(j[6]).toBe('')
    expect(j[2]).toBe('')
  })
  it('2×2 가운데는 왼위 칸에 jc(십자 틈 메움)', () => {
    const j = joinClasses(['2', '2', '2', '2'], 2)
    expect(j[0].split(' ').sort()).toEqual(['tetris-jb', 'tetris-jc', 'tetris-jr'])
    expect(j[3]).not.toContain('tetris-jc')
  })
  it('떨어지는 조각(a+id)과 같은 꽃의 고정 칸은 잇지 않는다', () => {
    expect(joinClasses(['a3', '3'], 2)).toEqual(['', ''])
  })
})
