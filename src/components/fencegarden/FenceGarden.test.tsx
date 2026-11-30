import { fireEvent, render, screen } from '@testing-library/react'
import { describe, expect, it } from 'vitest'
import { HOP_PROTO_PUZZLES, initialState, reachable } from '@/lib/games/fencegarden/engine'
import { generateHop, gradeHop } from '@/lib/games/fencegarden/generator'
import { FenceGarden, GOAL_LINE } from './FenceGarden'

const nums = (root: Element, attr: string) =>
  [...root.querySelectorAll(`[${attr}]`)].map((el) => Number(el.getAttribute(attr))).sort((a, b) => a - b)

describe('FenceGarden 비공개 프로토', () => {
  it('첫 방문은 시범 1/2: 목표 한 줄과 시범 판 하늘색 칸 = reachable(HOP_PROTO_PUZZLES[0])', () => {
    render(<FenceGarden />)
    const demo = screen.getByTestId('fg-demo1')
    expect(screen.getByTestId('fg-goal').textContent).toBe(GOAL_LINE)
    const t = HOP_PROTO_PUZZLES[0]
    expect(nums(demo, 'data-reach')).toEqual(reachable(t, initialState(t)))
    expect(screen.getByText('Tap a blue tile — or Mallang to stay')).toBeTruthy()
  })

  it('시범 1/2 → 2/2 → Try it(1턴 판, 턴 한도 3·최소 1)', () => {
    render(<FenceGarden />)
    fireEvent.click(screen.getByRole('button', { name: 'Next: fence →' }))
    expect(screen.getByTestId('fg-demo2')).toBeTruthy()
    fireEvent.click(screen.getByRole('button', { name: 'Try it (1 turn)' }))
    const trial = screen.getByTestId('fg-trial')
    expect(screen.getByTestId('fg-turns').textContent).toBe('Turn 1 of 3 · fewest 1')
    expect(trial.querySelector('[data-mallang]')!.getAttribute('data-mallang')).toBe('12')
  })

  it('오답 검사: Skip 뒤 1번 판 = gradeHop(generateHop(141)).puzzle (시작·꽃·잡초·고정 울타리·턴 한도), 하늘색 칸 = reachable', () => {
    render(<FenceGarden />)
    fireEvent.click(screen.getByRole('button', { name: 'Skip' }))
    const p = gradeHop(generateHop(141), { botTrials: 10, botSeed: 7 }).puzzle
    const board = screen.getByRole('img', { name: 'Fence Garden #1 board' })
    expect(Number(board.querySelector('[data-mallang]')!.getAttribute('data-mallang'))).toBe(p.start)
    expect(nums(board, 'data-flower')).toEqual(p.flowers)
    expect(nums(board, 'data-weed')).toEqual(p.weeds)
    expect([...board.querySelectorAll('[data-fence="fixed"]')].map((el) => Number(el.getAttribute('data-edge'))).sort((a, b) => a - b)).toEqual(p.fixed)
    expect(board.querySelectorAll('[data-fence="mine"]')).toHaveLength(0)
    expect(screen.getByTestId('fg-turns').textContent).toBe(`Turn 1 of ${p.turns} · fewest ${p.min}`)
    expect(p.turns).toBe(5)
    expect(nums(board, 'data-reach')).toEqual(reachable(p, initialState(p)))
  })

  it("'?'로 시범을 다시 보고 Skip하면 1번 판으로 돌아온다", () => {
    render(<FenceGarden />)
    fireEvent.click(screen.getByRole('button', { name: 'Skip' }))
    fireEvent.click(screen.getByRole('button', { name: 'How to play' }))
    expect(screen.getByTestId('fg-demo1')).toBeTruthy()
    fireEvent.click(screen.getByRole('button', { name: 'Skip' }))
    expect(screen.getByRole('img', { name: 'Fence Garden #1 board' })).toBeTruthy()
  })
})
