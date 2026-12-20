import { readFileSync } from 'node:fs'
import { join } from 'node:path'
import { afterEach, describe, expect, it, vi } from 'vitest'
import { chainPitch } from '@/lib/games/g2048/garden'
import {
  MAX_MERGE_PITCH,
  REDUCED_DELAY_MS,
  RESULT_ARM_MS,
  RESULT_DELAY_MS,
  SPARK_MIN,
  UNLOCK_MIN,
  UNLOCK_MS,
  WIN_DELAY_MS,
  mergePitch,
  mergeSparks,
  planMergeFx,
  resultDelay,
  scheduleResult,
  stageUnlock,
  unlockBadgeLayout,
  unlockSound,
  valuePitch,
  type MergedTile,
} from './g2048Feel'

// 카드 778 2048 끝 장면·손맛 — 순수 계획(시각·음높이·입자)만. 실제 컴포넌트는 Game2048.feel.test.tsx.

afterEach(() => {
  vi.useRealTimers()
  vi.restoreAllMocks()
})

describe('결과 창 지연', () => {
  it('막힘 ≥ 900ms(수락 기준), 2048 축하 뒤 You win, 움직임 줄이기는 ≤ 300ms', () => {
    expect(resultDelay('over', false)).toBe(RESULT_DELAY_MS)
    expect(RESULT_DELAY_MS).toBeGreaterThanOrEqual(900)
    expect(resultDelay('win', false)).toBe(WIN_DELAY_MS)
    expect(WIN_DELAY_MS).toBeGreaterThanOrEqual(600)
    expect(resultDelay('over', true)).toBe(REDUCED_DELAY_MS)
    expect(resultDelay('win', true)).toBe(REDUCED_DELAY_MS)
    expect(REDUCED_DELAY_MS).toBeLessThanOrEqual(300)
  })

  it('예약: delay 전엔 아무것도, delay에 onShow, +RESULT_ARM_MS에 onArm — 취소하면 둘 다 없음', () => {
    vi.useFakeTimers()
    const show = vi.fn()
    const arm = vi.fn()
    scheduleResult(1000, show, arm)
    vi.advanceTimersByTime(999)
    expect(show).not.toHaveBeenCalled()
    vi.advanceTimersByTime(1)
    expect(show).toHaveBeenCalledTimes(1)
    expect(arm).not.toHaveBeenCalled()
    vi.advanceTimersByTime(RESULT_ARM_MS)
    expect(arm).toHaveBeenCalledTimes(1)

    const show2 = vi.fn()
    const arm2 = vi.fn()
    const cancel = scheduleResult(1000, show2, arm2)
    vi.advanceTimersByTime(500)
    cancel()
    vi.advanceTimersByTime(5000)
    expect(show2).not.toHaveBeenCalled()
    expect(arm2).not.toHaveBeenCalled()
  })
})

describe('합치기 음 높이', () => {
  it('값별: 8 이하는 원래 음, 16부터 두 배마다 온음씩 오르고 512에서 멈춘다', () => {
    expect([2, 4, 8].map(valuePitch)).toEqual([1, 1, 1])
    expect(valuePitch(16)).toBeCloseTo(2 ** (2 / 12), 10)
    const ladder = [16, 32, 64, 128, 256, 512].map(valuePitch)
    for (let i = 1; i < ladder.length; i++) expect(ladder[i]).toBeGreaterThan(ladder[i - 1])
    expect(valuePitch(512)).toBeCloseTo(2, 10)
    expect(valuePitch(2048)).toBe(valuePitch(512))
  })

  it('이어 합치기 × 값: 8 이하만 합치면 예전 chainPitch 그대로(정원 테스트의 ×2 음), 상한에서 멈춘다', () => {
    expect(mergePitch(2, 8, true)).toBe(chainPitch(2))
    expect(mergePitch(1, 4, true)).toBe(1)
    expect(mergePitch(1, 64, true)).toBeCloseTo(valuePitch(64), 10)
    expect(mergePitch(3, 64, false)).toBeCloseTo(valuePitch(64), 10) // 사슬 없는 테마는 값만
    expect(mergePitch(9, 2048, true)).toBe(MAX_MERGE_PITCH)
  })
})

const tile = (key: string, value: number, row = 0, col = 0): MergedTile => ({ key, value, row, col })

describe('큰 합치기·새 단계 계획', () => {
  it('이번 판 첫 단계: 128 이상이고 밀기 전 최고를 넘을 때만', () => {
    expect(UNLOCK_MIN).toBe(128)
    expect(stageUnlock(64, [128])).toBe(128)
    expect(stageUnlock(128, [128])).toBeNull() // 이번 판에 이미 있었음
    expect(stageUnlock(32, [64])).toBeNull() // 128 미만
    expect(stageUnlock(128, [4, 256])).toBe(256)
    expect(stageUnlock(0, [])).toBeNull()
  })

  it('64 미만만 합치면 연출 없음(null) — 예전 anim-pop 그대로', () => {
    expect(planMergeFx([tile('m1', 4), tile('m2', 32)], 32, 1, false)).toBeNull()
  })

  it('64 이상은 큰 튐 + 입자, 첫 128+ 단계는 unlock 튐·이름 — 입력은 바꾸지 않는다', () => {
    const merged = Object.freeze([Object.freeze(tile('m7', 128, 1, 2)), Object.freeze(tile('m8', 64, 3, 0))]) as readonly MergedTile[]
    const fx = planMergeFx(merged, 64, 5, false)!
    expect(fx.pops).toEqual({ m7: 'unlock', m8: 'big' })
    expect(fx.bursts.map((b) => [b.key, b.row, b.col, b.sparks.length])).toEqual([
      ['m7', 1, 2, 8],
      ['m8', 3, 0, 6],
    ])
    expect(fx.unlock).toEqual(tile('m7', 128, 1, 2))
  })

  it('움직임 줄이기: 튐·입자는 빼고 새 단계(정보)만 남긴다', () => {
    expect(planMergeFx([tile('m1', 128)], 64, 1, true)).toEqual({ pops: {}, bursts: [], unlock: tile('m1', 128) })
    expect(planMergeFx([tile('m1', 128)], 128, 1, true)).toBeNull() // 이미 있던 단계의 64+ 합치기는 움직임뿐
  })

  it(`입자: ${SPARK_MIN} 이상에서 값이 클수록 많고, 같은 값·seq면 같은 모양 — Math.random을 부르지 않는다`, () => {
    const rnd = vi.spyOn(Math, 'random')
    expect(mergeSparks(64, 3)).toEqual(mergeSparks(64, 3))
    expect(mergeSparks(64, 3)).not.toEqual(mergeSparks(64, 4))
    expect([64, 128, 512, 2048].map((v) => mergeSparks(v, 1).length)).toEqual([6, 8, 10, 14])
    for (const s of mergeSparks(2048, 9)) {
      expect(Math.hypot(s.dx, s.dy)).toBeLessThanOrEqual(1.06) // 칸 하나 안팎 — 판 밖으로 멀리 날지 않게
      expect(s.size).toBeGreaterThan(0)
    }
    planMergeFx([tile('m1', 2048)], 1024, 2, false)
    expect(rnd).not.toHaveBeenCalled()
  })

  it('새 단계 종소리: 128은 match 원래 음, 단계마다 오르고, 2048은 win 팡파르가 맡아 없음', () => {
    expect(unlockSound(128)).toEqual({ name: 'match', pitch: 1 })
    expect(unlockSound(256)!.pitch).toBeGreaterThan(1)
    expect(unlockSound(1024)!.pitch).toBeGreaterThan(unlockSound(512)!.pitch)
    expect(unlockSound(2048)).toBeNull()
  })

  it('새 단계 이름표 자리·길이(카드 778 D3): ~0.6초 유지, row 0은 타일 아래 반전, 긴 이름도 좌우 판 안으로', () => {
    expect(UNLOCK_MS).toBeGreaterThanOrEqual(550)
    expect(UNLOCK_MS).toBeLessThanOrEqual(700)
    const cell = 78
    const gap = 8
    const span = cell * 4 + gap * 3 // 336
    const topLeft = unlockBadgeLayout(0, 0, cell, gap, span, 'Sunflower 2048!'.length)
    expect(topLeft.below).toBe(true)
    expect(topLeft.top).toBe(cell)
    expect(topLeft.left).toBeGreaterThanOrEqual(90)
    const topRight = unlockBadgeLayout(0, 3, cell, gap, span, 'Sunflower 2048!'.length)
    expect(topRight.below).toBe(true)
    expect(topRight.left).toBeLessThanOrEqual(span - 90)
    const mid = unlockBadgeLayout(2, 1, cell, gap, span, 'Bud 128!'.length)
    expect(mid.below).toBe(false)
    expect(mid.top).toBe(2 * (cell + gap))
    expect(mid.left).toBe(Math.round(1 * (cell + gap) + cell / 2))
  })
})

describe('연출과 엔진 분리(소스 tripwire)', () => {
  it('g2048Feel은 난수·저장·기록·엔진을 부르지 않는다', () => {
    const src = readFileSync(join(__dirname, 'g2048Feel.ts'), 'utf8').replace(/^\s*(\/\/|\*|\/\*\*).*$/gm, '')
    expect(src).not.toMatch(/Math\.random|localStorage|sessionStorage|recordResult|storageKey|g2048\/engine|tiles2048/)
  })
})
