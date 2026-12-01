import { describe, expect, it } from 'vitest'
import { dragSide, fencePressMove, fencePressStart, wedgeSide } from './input'

describe('울타리 입력', () => {
  it('끈 방향 → 변(위·오른·아래·왼), 짧거나 대각선은 없음', () => {
    expect(dragSide(40, 0)).toBe(1)
    expect(dragSide(-40, 5)).toBe(3)
    expect(dragSide(0, 40)).toBe(2)
    expect(dragSide(3, -40)).toBe(0)
    expect(dragSide(10, 0)).toBeNull()
    expect(dragSide(30, 30)).toBeNull()
  })
  it('쐐기: 말 몸 위·멀리는 없음, 그 밖은 가까운 축', () => {
    expect(wedgeSide(0.1, 0)).toBeNull()
    expect(wedgeSide(2, 0)).toBeNull()
    expect(wedgeSide(0.5, 0.1)).toBe(1)
    expect(wedgeSide(-0.1, -0.5)).toBe(0)
  })
  it('누름: 탭이면 처음 변, 끌면 끈 방향, 끌었다 돌아오면 취소', () => {
    const st = fencePressStart(2)
    expect(fencePressMove(st, 3, 2).side).toBe(2)
    const dragged = fencePressMove(st, 40, 0)
    expect(dragged.side).toBe(1)
    expect(fencePressMove(dragged, 2, 0).side).toBeNull()
    expect(fencePressMove(fencePressStart(null), 0, -40).side).toBe(0)
  })
})
