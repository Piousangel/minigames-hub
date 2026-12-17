import { describe, expect, it } from 'vitest'
import { gatePuzzles, greedyBot, humanBot, med, noStones } from './bots'

// 기록(관문 아님) — 사람형 60판을 돌 없는 판에서 다시 돌리는 가장 무거운 테스트라 파일을 나눴다(다른 워커에서 함께 돈다, #723 리뷰).
describe('기록: 변이 \'돌 0\' (고정 60시드 = 2026-12-26부터 60일, 점수 중앙값 × 2)', () => {
  it("'돌 0' 변이 탐욕 ÷ 사람형 = 154/350 = 0.44 — G0 0.56(빨강) 재현 안 됨, G1 4장 위험 1(오답 검사는 '배수 0' 변이 — engine.test.ts)", () => {
    const ps = noStones(gatePuzzles())
    const human = med(ps, humanBot)
    const greedy = med(ps, greedyBot)
    expect({ human, greedy }).toEqual({ human: 350, greedy: 154 })
  })
})
