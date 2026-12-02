import { describe, expect, it } from 'vitest'
import { MAX_CHAIN_STEP, chainPitch, gardenStage, growthLadder, isSecondOfStage, nextChain } from './garden'

describe('gardenStage — 값이 오를수록 씨앗 → 새싹 → 꽃 (#309)', () => {
  it('11단계를 6모양으로 나누고 한 방향으로만 자란다', () => {
    const order = ['seed', 'sprout', 'leaf', 'bud', 'flower', 'sunflower']
    const vals = [2, 4, 8, 16, 32, 64, 128, 256, 512, 1024, 2048, 4096, 8192]
    const stages = vals.map(gardenStage)
    expect(stages).toEqual(['seed', 'seed', 'sprout', 'sprout', 'leaf', 'leaf', 'bud', 'bud', 'flower', 'flower', 'sunflower', 'sunflower', 'sunflower'])
    const idx = stages.map((s) => order.indexOf(s))
    expect(idx.every((v, i) => i === 0 || v >= idx[i - 1])).toBe(true)
  })
})

describe('이어 합치기 음 (#309)', () => {
  it('합치기가 끊기면 0, 이어지면 합친 수만큼 쌓인다(한 번에 2개면 2)', () => {
    expect(nextChain(0, 1)).toBe(1)
    expect(nextChain(0, 2)).toBe(2)
    expect(nextChain(3, 1)).toBe(4)
    expect(nextChain(5, 0)).toBe(0)
  })
  it('첫 합치기는 원래 음(1), 이어질수록 한 단계씩 오른다', () => {
    expect(chainPitch(0)).toBe(1)
    expect(chainPitch(1)).toBe(1)
    expect(chainPitch(2)).toBeGreaterThan(1)
    expect(chainPitch(3)).toBeGreaterThan(chainPitch(2))
  })
  it('오답 검사: 합치기 10번 연속이어도 음 높이가 상한에서 멈춘다', () => {
    let chain = 0
    const pitches: number[] = []
    for (let i = 0; i < 10; i++) {
      chain = nextChain(chain, 1)
      pitches.push(chainPitch(chain))
    }
    const top = chainPitch(MAX_CHAIN_STEP + 1)
    expect(pitches[9]).toBe(top)
    expect(Math.max(...pitches)).toBe(top)
    expect(pitches.slice(MAX_CHAIN_STEP)).toEqual(Array(10 - MAX_CHAIN_STEP).fill(top))
    expect(top).toBeLessThanOrEqual(2) // 한 옥타브 상한
    expect(chainPitch(1000)).toBe(top)
    // 끊기면 처음 음
    expect(chainPitch(nextChain(chain, 0))).toBe(1)
  })
})

describe('growthLadder — 결과 성장 사다리 + 다음 목표 (#309)', () => {
  it('최고 512면 2…512 도달, 1024가 다음, 나머지는 잠김', () => {
    const l = growthLadder(512)
    expect(l.next).toBe(1024)
    expect(l.steps.map((s) => s.state)).toEqual([...Array(9).fill('reached'), 'next', 'locked'])
    expect(l.steps.map((s) => s.value)).toEqual([2, 4, 8, 16, 32, 64, 128, 256, 512, 1024, 2048])
  })
  it('2048을 넘으면 사다리는 전부 도달, 다음 목표는 두 배', () => {
    expect(growthLadder(2048).next).toBe(4096)
    expect(growthLadder(4096).next).toBe(8192)
    expect(growthLadder(4096).steps.every((s) => s.state === 'reached')).toBe(true)
  })
  it('빈 판(0)이면 2가 다음 목표', () => {
    expect(growthLadder(0).next).toBe(2)
    expect(growthLadder(0).steps[0].state).toBe('next')
  })
})

describe('isSecondOfStage — 같은 그림 단계의 두 번째 값은 그림 두 개 (#309 리뷰)', () => {
  it('4·16·64·256·1024만 true', () => {
    expect([2, 4, 8, 16, 32, 64, 128, 256, 512, 1024, 2048, 4096].filter(isSecondOfStage)).toEqual([4, 16, 64, 256, 1024])
  })
})
