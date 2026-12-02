import { describe, expect, it } from 'vitest'
import { isOver, result } from './engine'
import { GOAL_BOARD, GOAL_PLIES, GOAL_SEED, PREVIEW_BOARD, PREVIEW_PLIES, PREVIEW_SEED, computeDemo, decodeBoard, encodeBoard } from './demoBoards'

describe('그림용 고정 판 = AI로 다시 둔 결과', () => {
  it('메뉴 미리보기: 상수 = computeDemo(11, 14)', () => {
    expect(PREVIEW_BOARD).toEqual(encodeBoard(computeDemo(PREVIEW_SEED, PREVIEW_PLIES)))
  })
  it('첫 수 안내 끝난 판: 상수 = computeDemo(3, 끝까지), 정말 끝난 판이고 승자가 있다', () => {
    const s = computeDemo(GOAL_SEED, GOAL_PLIES)
    expect(GOAL_BOARD).toEqual(encodeBoard(s))
    const d = decodeBoard(GOAL_BOARD)
    expect(isOver(d)).toBe(true)
    expect(result(d).winner).not.toBeNull()
  })
  it('encode → decode는 판을 그대로 되살린다', () => {
    const s = computeDemo(PREVIEW_SEED, PREVIEW_PLIES)
    expect(encodeBoard(decodeBoard(encodeBoard(s)))).toEqual(encodeBoard(s))
  })
})
