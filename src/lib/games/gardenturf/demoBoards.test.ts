import { describe, expect, it } from 'vitest'
import { isOver, result, type TurfState } from './engine'
import { GOAL_BOARD, GOAL_PLIES, GOAL_SEED, PREVIEW_BOARD, PREVIEW_PLIES, PREVIEW_SEED, computeDemo, decodeBoard, encodeBoard } from './demoBoards'

/**
 * 예시 그림('Most flowers wins — here X beats Y')이 거짓말하지 않게: 끝난 판이고, 두 편 꽃 점수가 달라 꽃으로 승부가 났다
 * (꽃 동점 → 넓이로 이긴 판이면 그림 문구가 틀린다 — 리뷰 ② 재검토).
 */
export function expectFlowerWin(d: TurfState) {
  expect(isOver(d)).toBe(true)
  const r = result(d)
  expect(r.score[0]).not.toBe(r.score[1])
  expect(r.winner).toBe(r.score[0] > r.score[1] ? 0 : 1)
}

describe('그림용 고정 판 = AI로 다시 둔 결과', () => {
  it('메뉴 미리보기: 상수 = computeDemo(11, 14)', () => {
    expect(PREVIEW_BOARD).toEqual(encodeBoard(computeDemo(PREVIEW_SEED, PREVIEW_PLIES)))
  })
  it('첫 수 안내 끝난 판: 상수 = computeDemo(3, 끝까지), 정말 끝난 판이고 승자가 있다', () => {
    const s = computeDemo(GOAL_SEED, GOAL_PLIES)
    expect(GOAL_BOARD).toEqual(encodeBoard(s))
    expectFlowerWin(decodeBoard(GOAL_BOARD))
  })
  it('encode → decode는 판을 그대로 되살린다', () => {
    const s = computeDemo(PREVIEW_SEED, PREVIEW_PLIES)
    expect(encodeBoard(decodeBoard(encodeBoard(s)))).toEqual(encodeBoard(s))
  })
})
