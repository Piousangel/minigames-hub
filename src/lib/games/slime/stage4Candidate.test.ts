import { describe, expect, it } from 'vitest'
import { deltaL, hintWorks, humanBotRate, iou, pathRaster, physics9, playRaw, randomRate, solverSolutions, spawnToNest, withoutTerrain } from './measure'
import { waypointsToRaw } from './solver'
import { C4_HINT, C4_STEP_INDICES, C4_STEPS } from './stage4Candidate'
import { STAGE_COLORS } from './stage5Candidate'
import { J6_HOLLOW, SLIME_STAGES, STAGE_HINTS } from './stages'

/** #381 새 4단계 후보 관문(D-1203-15 측정 정의, measure.ts). 무거운 표는 stage5Table.test.ts(SLIME_TABLE=1). */
const st = C4_STEPS

describe('4단계 후보 s-steps — 판 규칙', () => {
  it('기존 풀(SLIME_STAGES)에는 없고, 추천 길은 이 힌트 그대로(#473 — 12-14부터 분기 칸 3)', () => {
    expect(SLIME_STAGES.map((s) => s.id)).not.toContain(st.id)
    expect(STAGE_HINTS[st.id]).toEqual(C4_HINT)
  })
  it('잉크 ≤ 출발→꽃 직선 거리의 60%', () => {
    expect(st.ink).toBeLessThanOrEqual(0.6 * spawnToNest(st))
  })
  it('선을 안 그으면(멀리 짧은 선) 꽃에 못 간다', () => {
    expect(playRaw(st, [{ x: 330, y: 540 }, { x: 380, y: 540 }])!.outcome).not.toBe('nest')
  })
  it('색: 돌계단 윗면 하이라이트는 몸통과 ΔL* ≥30(윗면이 읽히게)', () => {
    expect(deltaL(STAGE_COLORS.stepTop, STAGE_COLORS.stepBody)).toBeGreaterThanOrEqual(30)
  })
})

describe('4단계 후보 s-steps — 측정 관문(D-1203-15)', () => {
  it('힌트는 정확히 4점이고 σ0에서 반드시 도착한다', () => {
    expect(C4_HINT).toHaveLength(4)
    expect(hintWorks(st, C4_HINT)).toBe(true)
  })
  it('힌트 길은 돌계단을 실제로 쓴다: 같은 선이 돌계단을 지운 판에서는 도착하지 않는다', () => {
    expect(playRaw(withoutTerrain(st, C4_STEP_INDICES), waypointsToRaw(C4_HINT))?.outcome).not.toBe('nest')
  })
  it('사람형 봇 σ12·200판 ≥50%(4단계 기준)', () => {
    expect(humanBotRate(st, C4_HINT)).toBeGreaterThanOrEqual(0.5)
  })
  it('물리 9조합: 모든 조합에서 σ0 성공, 사람형 최소 ≥50%', () => {
    const r = physics9(st, C4_HINT)
    expect(r.sigma0All).toBe(true)
    expect(r.min).toBeGreaterThanOrEqual(0.5)
  }, 60_000)
  it('무작위 선 N=6000: 95% 상한 ≤ 3단계(g-wall) 점추정', () => {
    expect(randomRate(st).upper).toBeLessThanOrEqual(randomRate(SLIME_STAGES[2]).p)
  }, 60_000)
  it('실루엣 IoU ≤0.3: 3단계(g-wall)·6단계(j-hollow)와', () => {
    const me = pathRaster(st, C4_HINT)
    for (const other of [SLIME_STAGES[2], J6_HOLLOW]) expect(iou(me, pathRaster(other, STAGE_HINTS[other.id])), other.id).toBeLessThanOrEqual(0.3)
  })
  it.each([1, 2, 3, 4])('돌계단을 지운 판: 솔버 해 0 (시드 %i, pop 600)', (seed) => {
    expect(solverSolutions(withoutTerrain(st, C4_STEP_INDICES), [seed])).toBe(0)
  }, 60_000)
  it('원판에는 솔버 해가 있다(대조가 의미 있게)', () => {
    expect(solverSolutions(st, [1], 300)).toBeGreaterThan(0)
  }, 60_000)
})
