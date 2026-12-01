import { describe, expect, it } from 'vitest'
import { applyMove, initialState, isLegal, isOver, result, vEdge, BOARD_N, type Player, type TurfState } from './engine'
import { chooseMove, evaluate, mulberry32, type Difficulty } from './ai'

function play(levels: [Difficulty, Difficulty], seed: number, times?: number[]) {
  const rng = mulberry32(seed)
  let s = initialState()
  while (!isOver(s)) {
    const t0 = performance.now()
    const m = chooseMove(s, levels[s.turn], { rng })!
    if (times && levels[s.turn] === 'normal') times.push(performance.now() - t0)
    s = applyMove(s, m) // 불법 수면 applyMove가 던진다
  }
  return result(s)
}

describe('컴퓨터', () => {
  it('보통이 쉬움을 100판 중 70판 이상 이긴다(시드 1~100, 선후공 반씩)', () => {
    let win = 0
    const times: number[] = []
    for (let g = 0; g < 100; g++) {
      const side = (g % 2) as Player
      const r = play(side === 0 ? ['normal', 'easy'] : ['easy', 'normal'], 1 + g, times)
      if (r.winner === side) win++
    }
    // 측정(2026-12-01 로컬): 99승 1패, 보통 한 수 평균 약 2ms·최대 약 50ms
    expect(win).toBeGreaterThanOrEqual(70)
    // 한 수 상한: 보통은 시간 예산(120ms)에서 끊는다 — 탐색 시작 전 1수 정렬까지 합쳐 넉넉히 300ms
    expect(Math.max(...times)).toBeLessThan(300)
  })

  it('같은 시드 → 같은 대국(재현 가능)', () => {
    expect(play(['normal', 'easy'], 7)).toEqual(play(['normal', 'easy'], 7))
  })

  it('보통은 한 수로 이기는 판을 놓치지 않는다', () => {
    // 세로 담(2·3열 사이)에 3행만 비었다. 말랑이는 오른쪽(28칸), 토리는 왼쪽(21칸). 말랑이 (3,3)이 왼 변을 막으면 끝 + 승.
    const fences = initialState().fences.slice()
    for (let r = 0; r < 7; r++) if (r !== 3) fences[vEdge(7, r, 2)] = 1
    const s: TurfState = { ...initialState(BOARD_N, [3 * 7 + 3, 6 * 7 + 6, 1, 6 * 7 + 1]), fences }
    expect(isOver(s)).toBe(false)
    const m = chooseMove(s, 'normal', { rng: mulberry32(1) })!
    const after = applyMove(s, m)
    expect(result(after)).toMatchObject({ over: true, winner: 0, score: [28, 21] })
  })

  it('예산을 넘기면 탐색을 끊고 그래도 합법 수를 낸다', () => {
    let t = 0
    const m = chooseMove(initialState(), 'normal', { rng: mulberry32(3), budgetMs: 5, now: () => (t += 10) })
    expect(m && isLegal(initialState(), m)).toBe(true)
  })

  it('평가: 시작 판은 대칭이라 0, 끝난 판은 승자 쪽이 크게 +', () => {
    expect(evaluate(initialState(), 0)).toBe(0)
    const fences = initialState().fences.slice()
    for (let r = 0; r < 7; r++) fences[vEdge(7, r, 2)] = 0
    const s: TurfState = { ...initialState(BOARD_N, [8, 36, 12, 40]), fences }
    expect(evaluate(s, 1)).toBeGreaterThan(1000)
    expect(evaluate(s, 0)).toBeLessThan(-1000)
  })
})
