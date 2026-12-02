import { describe, expect, it } from 'vitest'
import { chainPitch } from '@/lib/games/g2048/garden'
import {
  HARVEST_CAP,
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
})

describe('조각 7종 = 꽃 7종(색만으로 가르지 않게 무늬가 다 다르다)', () => {
  it('id 1..7 모두 서로 다른 이름', () => {
    const names = [1, 2, 3, 4, 5, 6, 7].map((id) => PIECE_FLOWER[id])
    expect(names.every(Boolean)).toBe(true)
    expect(new Set(names).size).toBe(7)
  })
})
