import { describe, expect, it } from 'vitest'
import { solveBox } from './boxbot'
import { applyMove, hopGoal, initialState, legalMoves, solveHop, type HopState } from './engine'
import { FENCE_SET_SEEDS, R3_OPTS, generateHop, gradeHop } from './generator'
import { GARDEN_SET, gardenPuzzleAt, resultLine } from './garden'

// 공개 출시(#289) 오답 검사: 12판 세트가 화면에 싣는 '최소 턴'이 솔버 값과 같고, 그 최소 턴으로 실제로 끝까지 풀린다.
// (최소 턴이 틀리면 결과 시트 'fewest'·턴 한도·공유 문자열이 그럴듯하게 틀린다.)
// #372: 12판 = R3(꽃 2~3송이 분산) + 상자 봇 0 — 판마다 '꽃만 작게 감싸기'(상자 봇·≤2칸 상자)가 턴 한도 안에 해를 못 찾는다.
describe('꽃담 정원 12판 세트', () => {
  it('세트 = FENCE_SET_SEEDS 순서 그대로 12판, 번호 1~12', () => {
    expect(GARDEN_SET.map((g) => g.seed)).toEqual(FENCE_SET_SEEDS)
    expect(GARDEN_SET.map((g) => g.no)).toEqual([1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 11, 12])
  })

  for (let i = 0; i < 12; i++) {
    it(`${i + 1}번 판: 솔버 최소 턴 = 실린 min, 판 = gradeHop 판(턴 한도 = 최소 + 2), 최소 해를 합법 수로 재생하면 정확히 min턴에 목표, 상자 봇 null`, () => {
      const g = GARDEN_SET[i]
      const p = gardenPuzzleAt(i)
      const raw = generateHop(g.seed, R3_OPTS)
      const sol = solveHop(raw, 4)
      expect(sol.min).toBe(g.min)
      expect(p.min).toBe(sol.min)
      expect(p.turns).toBe(sol.min! + 2)
      expect({ ...p }).toEqual({ ...raw, turns: sol.min! + 2, min: sol.min })
      let s: HopState = initialState(p)
      sol.line!.forEach((m, t) => {
        expect(hopGoal(p, s), `${t}턴 전 이미 목표`).toBe(false)
        expect(legalMoves(p, s)).toContainEqual(m)
        s = applyMove(s, m)
      })
      expect(sol.line).toHaveLength(g.min)
      expect(hopGoal(p, s)).toBe(true)
      // 꽃 2~3송이(R3), 상자 봇(정원 ≤ S+1)·≤2칸 상자 모두 턴 한도 안 해 0
      expect(p.flowers.length).toBeGreaterThanOrEqual(2)
      expect(solveBox(p, p.turns).line).toBeNull()
      expect(solveBox(p, p.turns, 2).line).toBeNull()
    }, 30_000)
  }

  it('gradeHop과 같은 판(1번·12번 대조 — 봇 수는 판에 영향 없음)', () => {
    for (const i of [0, 11]) expect({ ...gardenPuzzleAt(i) }).toEqual({ ...gradeHop(generateHop(GARDEN_SET[i].seed, R3_OPTS), { botTrials: 1, botSeed: 7 }).puzzle })
  })

  it('최소 턴 배치: 1~6번 3턴 · 7~12번 4턴(pickSet 순서, 역전 0)', () => {
    expect(GARDEN_SET.map((g) => g.min)).toEqual([3, 3, 3, 3, 3, 3, 4, 4, 4, 4, 4, 4])
  })

  it('결과 한 줄은 #284 형식 그대로(번호만 판 번호)', () => {
    expect(resultLine(GARDEN_SET[1].no, 4, GARDEN_SET[1].min)).toBe('Fence Garden #2 — 4 turns (fewest: 3)')
  })
})
