import { describe, expect, it } from 'vitest'
import { simulate } from './engine'
import { bouncyAsNormal, deltaL, hintWorks, humanBotRate, iou, lstar, pathRaster, playRaw, randomRate, spawnToNest, wilsonUpper, withoutTerrain } from './measure'
import { waypointsToRaw } from './solver'
import { SLIME_STAGES, STAGE_HINTS, T2_BOUNCE } from './stages'
import { playerLine } from './strokePipeline'

/** #381 측정 도구 자체의 단위 검사(판 후보와 무관). 후보 관문은 stage5Candidate.test.ts. */
describe('measure — 도구 단위 검사', () => {
  it('L*: 흰색 100·검정 0, 결정문 색 대비 재현(#11665f vs #5fbf4a ≥30, #0f766e는 미달)', () => {
    expect(lstar('#ffffff')).toBeCloseTo(100, 3)
    expect(lstar('#000000')).toBeCloseTo(0, 6)
    expect(deltaL('#11665f', '#5fbf4a')).toBeGreaterThanOrEqual(30)
    expect(deltaL('#11665f', '#5fbf4a')).toBeCloseTo(31.0, 0)
    expect(deltaL('#0f766e', '#5fbf4a')).toBeLessThan(30)
    expect(() => lstar('red')).toThrow()
  })
  it('Wilson 95% 상한: 점추정보다 크고, 0건이면 3/N 근처, N이 커지면 좁아진다', () => {
    expect(wilsonUpper(15, 6000)).toBeGreaterThan(15 / 6000)
    expect(wilsonUpper(0, 6000)).toBeGreaterThan(0)
    expect(wilsonUpper(0, 6000)).toBeLessThan(0.001)
    expect(wilsonUpper(30, 12000) - 30 / 12000).toBeLessThan(wilsonUpper(15, 6000) - 15 / 6000)
  })
  it('playRaw = 게임 입구(playerLine → simulate)와 같은 결과', () => {
    for (const st of SLIME_STAGES) {
      const raw = waypointsToRaw(STAGE_HINTS[st.id])
      const r = playRaw(st, raw)!
      expect(r.outcome).toBe(simulate(st, [playerLine(raw, st)!]).outcome)
    }
  })
  it('사람형 봇: 힌트가 4점이 아니면 거부(정의 고정), 결정적(같은 시드 = 같은 값), σ0이면 힌트 결과와 같다', () => {
    const st = SLIME_STAGES[0]
    expect(() => humanBotRate(st, STAGE_HINTS[st.id])).toThrow(/exactly 4/)
    const h4 = STAGE_HINTS['s-bounce']
    expect(h4).toHaveLength(4)
    expect(humanBotRate(T2_BOUNCE, h4, 12, 40)).toBe(humanBotRate(T2_BOUNCE, h4, 12, 40))
    expect(humanBotRate(T2_BOUNCE, h4, 0, 5)).toBe(hintWorks(T2_BOUNCE, h4) ? 1 : 0)
  })
  it('무작위 선: 결정적이고 분모는 N 그대로', () => {
    const a = randomRate(SLIME_STAGES[0], 300)
    expect(a).toEqual(randomRate(SLIME_STAGES[0], 300))
    expect(a.n).toBe(300)
    expect(a.upper).toBeGreaterThanOrEqual(a.p)
  })
  it('지형 대조 판: 튕김판 지우기는 인덱스를 다시 맞추고, 일반 지형화는 bouncy만 뗀다', () => {
    const drop = withoutTerrain(T2_BOUNCE, [0])
    expect(drop.terrain).toHaveLength(T2_BOUNCE.terrain.length - 1)
    expect(drop.bouncy).toEqual([2]) // 3 → 2
    expect(withoutTerrain(T2_BOUNCE, [3]).bouncy).toBeUndefined()
    const flat = bouncyAsNormal(T2_BOUNCE)
    expect(flat.terrain).toEqual(T2_BOUNCE.terrain)
    expect(flat.bouncy).toBeUndefined()
    expect(T2_BOUNCE.bouncy).toEqual([3]) // 원본 불변
  })
  it('실루엣 IoU: 같은 경로 1, 다른 판 경로는 1 미만, 빈 집합 0', () => {
    const a = pathRaster(SLIME_STAGES[2], STAGE_HINTS['g-wall'])
    expect(a.size).toBeGreaterThan(100)
    expect(iou(a, a)).toBe(1)
    expect(iou(a, pathRaster(SLIME_STAGES[5], STAGE_HINTS['j-hollow']))).toBeLessThan(1)
    expect(iou(new Set(), new Set())).toBe(0)
  })
  it('직선 거리', () => {
    expect(spawnToNest({ ...SLIME_STAGES[0], spawn: { x: 0, y: 0 }, nest: { x: 3, y: 4 } })).toBe(5)
  })
})
