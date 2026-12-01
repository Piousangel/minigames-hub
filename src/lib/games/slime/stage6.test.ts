import { describe, expect, it } from 'vitest'
import { checksFor, determinism, gateStage, hintKilled, prevPassRate } from './gate'
import { simulate } from './engine'
import { runLine, solve, waypointsToRaw } from './solver'
import { J6_HOLLOW, SLIME_STAGES, STAGE_HINTS, T2_BOUNCE } from './stages'
import { themeOf } from './theme'
import { polyLength } from './strokePipeline'
import type { Stage } from './types'

/** 6단계 Jelly Hollow(12-01): 새 요소 1개 = 젤리 선(`bouncyLines`). 수치는 출시 판정 때 실측값(DECISIONS 12-01). */
const PLAIN: Stage = { ...J6_HOLLOW, bouncyLines: undefined }
const hint = () => runLine(J6_HOLLOW, waypointsToRaw(STAGE_HINTS['j-hollow']))

describe('6단계 j-hollow — 풀 수 있음', () => {
  it('풀 끝(6번째)에 있고 시간대는 밤', () => {
    expect(SLIME_STAGES[5]).toBe(J6_HOLLOW)
    expect(themeOf('j-hollow')).toBe('night')
  })
  it('추천 길은 선 1개·잉크 한도 안에서 별 3개로 도착한다', () => {
    const r = hint()
    expect(r).not.toBeNull()
    expect(r!.res).toMatchObject({ outcome: 'nest', acorns: 3 })
    expect(polyLength(r!.line)).toBeLessThanOrEqual(J6_HOLLOW.ink)
  })
  it('결정적: 같은 추천 길 1,000회 → 결과 동일', () => {
    expect(determinism(J6_HOLLOW, STAGE_HINTS['j-hollow'])).toBe(true)
  })
  it('솔버(seed 2026)가 별 3개 도착 해를 찾는다', () => {
    const { solutions } = solve(J6_HOLLOW, 2026, { pop: 200, rounds: 5 })
    expect(solutions.filter((s) => s.res.acorns === 3).length).toBeGreaterThan(50)
  })
})

describe('6단계 — 새 요소가 꼭 필요하다(CB-4: 젤리를 빼면 해 0)', () => {
  it('같은 추천 선을 일반 잉크로 그으면 도착하지 못한다', () => {
    expect(simulate(PLAIN, [hint()!.line]).outcome).not.toBe('nest')
  })
  it('일반 잉크 판은 솔버 두 시드 모두 해 0(잉크 100으로 늘려도 0)', () => {
    for (const seed of [1000, 2000]) {
      expect(solve(PLAIN, seed, { pop: 300 }).solutions).toHaveLength(0)
      expect(solve({ ...PLAIN, ink: 100 }, seed, { pop: 300 }).solutions).toHaveLength(0)
    }
  })
  it('젤리 필드가 없는 출시 스테이지(1~5)는 bouncyLines를 쓰지 않는다(골든 비트 동일 전제)', () => {
    expect(SLIME_STAGES.slice(0, 5).every((s) => s.bouncyLines === undefined)).toBe(true)
  })
})

describe('6단계 — 난도 곡선(합격선 v4 tier2) · 콜백', () => {
  it('tier2 합격선 전 항목 통과(봇 200판, 시드 고정)', () => {
    const g = gateStage(J6_HOLLOW, { runs: 200, densityN: 1500 })
    const failed = checksFor(g).filter((c) => !c.pass)
    expect(failed).toEqual([])
  })
  it('5단계 해(잉크 520대)는 그대로 그을 수 없다 — CB-1 0%(잉크 90 한도)', () => {
    expect(prevPassRate(T2_BOUNCE, J6_HOLLOW)).toBe(0)
  })
  it('기억 연결: 5단계 추천 길의 첫 90px(말랑이 아래 받침)은 6단계에서 젤리 받침이 되어 도착한다(실측 고정)', () => {
    // 6단계는 새 땅이라 CB-2(같은 땅 콜백 판에서 앞 추천 길이 죽어야 함) 대상이 아니다. 오너 11-19 '앞에서 깬 기억으로 다음을 깬다'와 같은 방향
    expect(hintKilled(T2_BOUNCE, J6_HOLLOW)).toEqual({ killed: false, reason: 'nest' })
  })
})
