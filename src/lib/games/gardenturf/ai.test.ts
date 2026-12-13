import { afterEach, describe, expect, it, vi } from 'vitest'
import { applyMove, initialState, isLegal, isOver, legalMoves, result, vEdge, BOARD_N, type Player, type TurfMove, type TurfState } from './engine'
import { NORMAL_MAX_NODES, NORMAL_TOP_K, chooseMove, evaluate, mulberry32, searchNormal, type Difficulty } from './ai'

/** 한 판을 끝까지 두고 결과와 기보(둔 수 전부)를 돌려준다. */
function play(levels: [Difficulty, Difficulty], seed: number, nodes?: number[]) {
  const rng = mulberry32(seed)
  let s = initialState()
  const log: TurfMove[] = []
  while (!isOver(s)) {
    let m: TurfMove
    if (levels[s.turn] === 'normal' && nodes) {
      const r = searchNormal(s, { rng })!
      nodes.push(r.nodes)
      m = r.move
    } else m = chooseMove(s, levels[s.turn], { rng })!
    log.push(m)
    s = applyMove(s, m) // 불법 수면 applyMove가 던진다
  }
  return { r: result(s), log }
}

/** 6수 둔 중반 판(시드 42 쉬움끼리). */
function midgame(): TurfState {
  const rng0 = mulberry32(42)
  let s = initialState()
  for (let i = 0; i < 6; i++) s = applyMove(s, chooseMove(s, 'easy', { rng: rng0 })!)
  return s
}

afterEach(() => vi.restoreAllMocks())

describe('컴퓨터', () => {
  it('보통이 쉬움을 100판 중 70판 이상 이긴다(시드 1~100, 선후공 반씩) — 쉬움 < 보통 유지', () => {
    let win = 0
    const nodes: number[] = []
    for (let g = 0; g < 100; g++) {
      const side = (g % 2) as Player
      const { r } = play(side === 0 ? ['normal', 'easy'] : ['easy', 'normal'], 1 + g, nodes)
      if (r.winner === side) win++
    }
    // 측정(2026-12-11 로컬): 98승 2패(#331 꽃 규칙 기록과 같음)
    expect(win).toBeGreaterThanOrEqual(70)
    // 노드 상한은 실제 대국에서 걸리지 않는다(= 시간 예산 시절 가짜 정지 시계와 같은 탐색) — 상한은 이상 판 대비 안전망
    expect(Math.max(...nodes)).toBeLessThanOrEqual(NORMAL_MAX_NODES)
  })

  it('보통은 시계를 읽지 않는다(시간 예산 0 — 부하가 수를 바꾸지 못한다)', () => {
    const perf = vi.spyOn(performance, 'now')
    const date = vi.spyOn(Date, 'now')
    chooseMove(midgame(), 'normal', { rng: mulberry32(1) })
    expect(perf).not.toHaveBeenCalled()
    expect(date).not.toHaveBeenCalled()
  })

  it('보통: 노드 상한을 넘기지 않고, 상한이 작으면 남은 후보를 보지 않고 끊는다', () => {
    const s = midgame()
    const first = legalMoves(s).length // 1수 평가는 늘 다 한다
    const full = searchNormal(s, { rng: mulberry32(1), maxNodes: Infinity })!
    expect(full.searched).toBe(NORMAL_TOP_K)
    expect(full.nodes).toBeGreaterThan(first)
    // 상한 = 1수 평가만: 2수 앞을 하나도 안 보고 1수 평가 1등
    const cut0 = searchNormal(s, { rng: mulberry32(1), maxNodes: first })!
    expect(cut0.searched).toBe(0)
    expect(cut0.nodes).toBe(first)
    // 중간 상한: 상한 안에서 멈추고, 본 후보 수는 0 < k < topK
    const mid = Math.floor((first + full.nodes) / 2)
    const cut = searchNormal(s, { rng: mulberry32(1), maxNodes: mid })!
    expect(cut.nodes).toBeLessThanOrEqual(mid)
    expect(cut.searched).toBeGreaterThan(0)
    expect(cut.searched).toBeLessThan(NORMAL_TOP_K)
    expect(isLegal(s, cut.move)).toBe(true)
  })

  it('오답 검사: 같은 시드로 두 번 둔 대국의 기보가 한 수도 다르지 않다(보통·쉬움·보통끼리)', () => {
    for (const levels of [['normal', 'easy'], ['easy', 'normal'], ['normal', 'normal']] as [Difficulty, Difficulty][]) {
      for (const seed of [7, 8, 9]) {
        const a = play(levels, seed)
        const b = play(levels, seed)
        expect(b.log).toEqual(a.log)
        expect(b.r).toEqual(a.r)
      }
    }
  })

  it('같은 판·같은 난수 → 같은 응수(가운데 판 20곳)', () => {
    let s = initialState()
    const rng0 = mulberry32(5)
    for (let i = 0; i < 20 && !isOver(s); i++) {
      expect(chooseMove(s, 'normal', { rng: mulberry32(100 + i) })).toEqual(chooseMove(s, 'normal', { rng: mulberry32(100 + i) }))
      s = applyMove(s, chooseMove(s, 'easy', { rng: rng0 })!)
    }
  })

  it('보통은 한 수로 이기는 판을 놓치지 않는다', () => {
    // 세로 담(2·3열 사이)에 3행만 비었다. 말랑이는 오른쪽(28칸), 토리는 왼쪽(21칸). 말랑이 (3,3)이 왼 변을 막으면 끝 + 승.
    const fences = initialState().fences.slice()
    for (let r = 0; r < 7; r++) if (r !== 3) fences[vEdge(7, r, 2)] = 1
    const s: TurfState = { ...initialState(BOARD_N, [3 * 7 + 3, 6 * 7 + 6, 1, 6 * 7 + 1]), fences }
    expect(isOver(s)).toBe(false)
    const m = chooseMove(s, 'normal', { rng: mulberry32(1) })!
    const after = applyMove(s, m)
    expect(result(after)).toMatchObject({ over: true, winner: 0, score: [6, 3], tiles: [28, 21] })
  })

  it('노드 상한이 0이어도 합법 수를 낸다', () => {
    const m = chooseMove(initialState(), 'normal', { rng: mulberry32(3), maxNodes: 0 })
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
