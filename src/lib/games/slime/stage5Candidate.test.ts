import { describe, expect, it } from 'vitest'
import { bouncyAsNormal, deltaL, hintWorks, humanBotRate, iou, pathRaster, physics9, playRaw, randomRate, solverSolutions, withoutTerrain } from './measure'
import { C4_HINT, C4_STEPS } from './stage4Candidate'
import { waypointsToRaw } from './solver'
import { C5_BOUNCY_INDEX, C5_HINT, C5_ISLE, STAGE_COLORS } from './stage5Candidate'
import { J6_HOLLOW, SLIME_STAGES, STAGE_HINTS } from './stages'
import { BOARD_W } from './types'

/**
 * #381 5단계 후보 관문(D-1203-15 측정 정의, measure.ts). 이 파일이 초록이면 후보가 12-06 판정에 올라갈 최소 조건을 만족한다.
 * 무거운 표(솔버 시드 8개 × pop 600, 현 판 비교)는 stage5Table.test.ts(SLIME_TABLE=1)로 따로 돈다.
 */
const st = C5_ISLE
const len = (s: { a: { x: number; y: number }; b: { x: number; y: number } }) => Math.hypot(s.b.x - s.a.x, s.b.y - s.a.y)

describe('5단계 후보 b-isle — 판 규칙', () => {
  it('기존 풀(SLIME_STAGES)에는 없고, 추천 길은 이 힌트 그대로(#473 — 12-14부터 분기 칸 4)', () => {
    expect(SLIME_STAGES.map((s) => s.id)).not.toContain(st.id)
    expect(STAGE_HINTS[st.id]).toEqual(C5_HINT)
  })
  it('튕김판: 폭 ≥80px, 판 안, 꽃보다 낮다. 꽃은 가운데 섬 안(왼벽·오른벽 사이, 지붕 아래 턱 위)', () => {
    const pad = st.terrain[C5_BOUNCY_INDEX]
    expect(st.bouncy).toEqual([C5_BOUNCY_INDEX])
    expect(len(pad)).toBeGreaterThanOrEqual(80)
    for (const p of [pad.a, pad.b]) expect(p.x >= 0 && p.x <= BOARD_W).toBe(true)
    expect(Math.min(pad.a.y, pad.b.y)).toBeGreaterThan(st.nest.y + 40) // 화면 y는 아래로 증가
    const [, wallL, roof, floor, , wallR] = st.terrain
    expect(st.nest.x).toBeGreaterThan(wallL.a.x)
    expect(st.nest.x).toBeLessThan(wallR.a.x)
    expect(st.nest.y).toBeGreaterThan(roof.a.y)
    expect(st.nest.y).toBeLessThan(floor.a.y)
    expect(Math.abs((wallL.a.x + wallR.a.x) / 2 - BOARD_W / 2)).toBeLessThan(20) // 판 가운데
  })
  it('색: 튕김 청록 vs 지형 초록 ΔL* ≥30', () => {
    expect(deltaL(STAGE_COLORS.bounce, STAGE_COLORS.grass)).toBeGreaterThanOrEqual(30)
  })
})

describe('5단계 후보 b-isle — 측정 관문(D-1203-15)', () => {
  it('힌트는 정확히 4점이고 σ0에서 반드시 도착한다', () => {
    expect(C5_HINT).toHaveLength(4)
    expect(hintWorks(st, C5_HINT)).toBe(true)
  })
  it('힌트 길은 튕김판을 실제로 쓴다: 같은 선이 튕김판 일반 지형화·제거 판에서는 도착하지 않는다', () => {
    const raw = waypointsToRaw(C5_HINT)
    expect(playRaw(st, raw)!.outcome).toBe('nest')
    expect(playRaw(bouncyAsNormal(st), raw)!.outcome).not.toBe('nest')
    expect(playRaw(withoutTerrain(st, [C5_BOUNCY_INDEX]), raw)!.outcome).not.toBe('nest')
  })
  it('사람형 봇 σ12·200판 ≥30%(5단계 기준)', () => {
    expect(humanBotRate(st, C5_HINT)).toBeGreaterThanOrEqual(0.3)
  })
  it('물리 9조합(g × μ): 모든 조합에서 σ0 성공, 사람형 최소 ≥30%, 변동 ≤15%p(2차 강건화)', () => {
    const r = physics9(st, C5_HINT)
    expect(r.sigma0All).toBe(true)
    expect(r.min).toBeGreaterThanOrEqual(0.3)
    expect(r.max - r.min).toBeLessThanOrEqual(0.15)
  }, 60_000)
  it('무작위 선 N=6000: 95% 상한 ≤ 바로 앞 단계(새 4단계 후보 s-steps) 점추정, 그리고 현 4단계(s-wall-b) 점추정', () => {
    const c5 = randomRate(st)
    expect(c5.upper).toBeLessThanOrEqual(randomRate(C4_STEPS).p)
    expect(c5.upper).toBeLessThanOrEqual(randomRate(SLIME_STAGES[3]).p)
  }, 60_000)
  it('실루엣 IoU ≤0.3: 3단계(g-wall)·새 4단계 후보·현 4단계(s-wall-b)·6단계(j-hollow)와', () => {
    const me = pathRaster(st, C5_HINT)
    for (const [stg, h] of [[SLIME_STAGES[2], STAGE_HINTS['g-wall']], [C4_STEPS, C4_HINT], [SLIME_STAGES[3], STAGE_HINTS['s-wall-b']], [J6_HOLLOW, STAGE_HINTS['j-hollow']]] as const) {
      expect(iou(me, pathRaster(stg, h)), stg.id).toBeLessThanOrEqual(0.3)
    }
  })
  // 대조 관문: 솔버(CEM) 시드마다 한 it(CI 15초 한도). 표 스크립트는 시드 8개 × pop 600을 돈다
  it.each([1, 2, 3, 4])('튕김판을 일반 지형으로 바꾼 판·지운 판: 솔버 해 0 (시드 %i, pop 600)', (seed) => {
    expect(solverSolutions(bouncyAsNormal(st), [seed])).toBe(0)
    expect(solverSolutions(withoutTerrain(st, [C5_BOUNCY_INDEX]), [seed])).toBe(0)
  }, 60_000)
  it('원판(튕김판 있음)에는 솔버 해가 있다(대조가 의미 있게)', () => {
    expect(solverSolutions(st, [1], 300)).toBeGreaterThan(0)
  }, 60_000)
})
