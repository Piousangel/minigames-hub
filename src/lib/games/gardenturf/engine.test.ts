import { describe, expect, it } from 'vitest'
import {
  BOARD_N,
  FLOWERS,
  applyMove,
  cellSides,
  edgeCount,
  hEdge,
  initialState,
  isOver,
  legalMoves,
  reachable,
  regions,
  result,
  vEdge,
  type TurfState,
} from './engine'
import { mulberry32 } from './ai'

const at = (n: number, r: number, c: number) => r * n + c

/** 울타리를 직접 깐 상태(테스트용). fences: [id, 세운 편][] */
function withFences(s: TurfState, ids: number[], by: 0 | 1 = 0): TurfState {
  const fences = s.fences.slice()
  for (const e of ids) fences[e] = by
  return { ...s, fences }
}

describe('합법 수', () => {
  it('시작 판: 말랑이 말 두 개 × (갈 수 있는 7칸의 열린 변 26개) = 52수', () => {
    const s = initialState()
    expect(reachable(s, 0).sort((a, b) => a - b)).toEqual([1, 7, 8, 9, 10, 15, 22])
    expect(legalMoves(s)).toHaveLength(52)
    expect(legalMoves(s).every((m) => m.piece === 0 || m.piece === 1)).toBe(true)
  })

  it('곧게만 간다: 대각선·꺾어 가기 없음, 최대 2칸', () => {
    const s = initialState(BOARD_N, [at(7, 3, 3), 0, 6, 48])
    const r = reachable(s, 0)
    expect(r).not.toContain(at(7, 4, 4))
    expect(r).not.toContain(at(7, 3, 6))
    expect(r).not.toContain(at(7, 4, 5))
    expect(r.sort((a, b) => a - b)).toEqual([at(7, 1, 3), at(7, 2, 3), at(7, 3, 1), at(7, 3, 2), at(7, 3, 3), at(7, 3, 4), at(7, 3, 5), at(7, 4, 3), at(7, 5, 3)])
  })

  it('울타리·다른 말은 넘지 못한다', () => {
    const base = initialState(BOARD_N, [at(7, 1, 1), at(7, 5, 5), at(7, 1, 3), at(7, 5, 1)])
    // 오른쪽: (1,2) 다음 (1,3)에 토리 → (1,2)까지만
    expect(reachable(base, 0)).toContain(at(7, 1, 2))
    expect(reachable(base, 0)).not.toContain(at(7, 1, 3))
    // 아래쪽 울타리 → 아래로 못 감
    const walled = withFences(base, [hEdge(7, 1, 1)])
    expect(reachable(walled, 0)).not.toContain(at(7, 2, 1))
    expect(reachable(walled, 0)).not.toContain(at(7, 3, 1))
  })

  it('판 테두리·이미 선 변에는 울타리를 못 세우고, 상대 말은 못 움직인다', () => {
    const s = initialState()
    const corner = cellSides(7, 0)
    expect(corner[0]).toBeNull()
    expect(corner[3]).toBeNull()
    expect(() => applyMove(s, { piece: 2, to: s.pieces[2], fence: cellSides(7, s.pieces[2])[0]! })).toThrow()
    const s1 = applyMove(s, { piece: 0, to: s.pieces[0], fence: cellSides(7, s.pieces[0])[1]! })
    const s2 = applyMove(s1, { piece: 2, to: s1.pieces[2], fence: cellSides(7, s1.pieces[2])[0]! })
    expect(() => applyMove(s2, { piece: 0, to: s2.pieces[0], fence: cellSides(7, s2.pieces[0])[1]! })).toThrow()
    expect(legalMoves(s2).some((m) => m.fence === cellSides(7, s2.pieces[0])[1])).toBe(false)
  })

  it('수를 두면 울타리 주인이 기록되고 차례가 넘어간다', () => {
    const s = initialState()
    const e = cellSides(7, s.pieces[0])[2]!
    const s1 = applyMove(s, { piece: 0, to: s.pieces[0], fence: e })
    expect(s1.fences[e]).toBe(0)
    expect(s1.turn).toBe(1)
    expect(s1.ply).toBe(1)
    expect(s.fences[e]).toBe(-1) // 원래 상태는 그대로
  })
})

describe('영역(flood fill)', () => {
  it('세로 한 줄 울타리가 판을 21칸·28칸으로 가른다', () => {
    const line = Array.from({ length: 7 }, (_, r) => vEdge(7, r, 2))
    const s = withFences(initialState(), line)
    const reg = regions(7, s.fences)
    expect(new Set(reg).size).toBe(2)
    expect([...reg].filter((x) => x === reg[0]).length).toBe(21)
    expect([...reg].filter((x) => x === reg[48]).length).toBe(28)
  })
  it('한 칸이라도 열려 있으면 한 영역', () => {
    const line = Array.from({ length: 7 }, (_, r) => vEdge(7, r, 2)).filter((_, r) => r !== 3)
    const s = withFences(initialState(), line)
    expect(new Set(regions(7, s.fences)).size).toBe(1)
  })
})

describe('종료·점수', () => {
  const line = Array.from({ length: 7 }, (_, r) => vEdge(7, r, 2))
  it('두 편이 한 영역에 섞여 있으면 진행 중, 점수 0', () => {
    const s = initialState()
    expect(isOver(s)).toBe(false)
    expect(result(s)).toMatchObject({ over: false, winner: null, score: [0, 0] })
  })
  it('꽃 9송이: 좌우·상하 대칭, 시작 칸 위에 없음', () => {
    const f = [...FLOWERS].sort((a, b) => a - b)
    expect(f).toEqual([0, 6, 10, 22, 24, 26, 38, 42, 48])
    for (const c of f) {
      const r = Math.floor(c / 7)
      const col = c % 7
      expect(FLOWERS.has(r * 7 + (6 - col))).toBe(true)
      expect(FLOWERS.has((6 - r) * 7 + col)).toBe(true)
    }
    for (const c of initialState().pieces) expect(FLOWERS.has(c)).toBe(false)
  })
  it('점수 = 내 영역 안 꽃 수(정원 고유 규칙): 말랑이 왼쪽 21칸·꽃 3 · 토리 오른쪽 28칸·꽃 6 → 토리 승', () => {
    const s = withFences(initialState(BOARD_N, [at(7, 1, 1), at(7, 5, 0), at(7, 1, 5), at(7, 5, 5)]), line)
    expect(result(s)).toEqual({ over: true, winner: 1, score: [3, 6], tiles: [21, 28] })
  })
  it('빈 땅의 꽃은 아무 편도 아니다: 토리가 꽃 칸 둘만 막아 두고 큰 땅(꽃 4)을 비우면 말랑이(꽃 3) 승', () => {
    // 오른쪽 4열 안에서 (0,6) 꽃 칸 하나를 따로 막고, 토리 둘을 (0,6)·(6,6) 칸에 — (6,6)도 따로 막는다
    const box = [...line, hEdge(7, 0, 6), vEdge(7, 0, 5), hEdge(7, 5, 6), vEdge(7, 6, 5)]
    const s = withFences(initialState(BOARD_N, [at(7, 1, 1), at(7, 5, 0), at(7, 0, 6), at(7, 6, 6)]), box)
    expect(result(s)).toEqual({ over: true, winner: 0, score: [3, 2], tiles: [21, 2] })
  })
  it('한 편 말이 둘로 갈려도 각 영역 넓이를 더한다, 빈 영역은 아무도 아님', () => {
    // 왼쪽 21칸을 다시 가로로 (0~2행 9칸 / 3~6행 12칸) 나누고 말랑이를 양쪽에
    const split = [...line, hEdge(7, 2, 0), hEdge(7, 2, 1), hEdge(7, 2, 2)]
    const s = withFences(initialState(BOARD_N, [at(7, 1, 1), at(7, 5, 0), at(7, 1, 5), at(7, 5, 5)]), split)
    expect(result(s).score).toEqual([3, 6])
    expect(result(s).tiles).toEqual([21, 28])
    // 말랑이 둘 다 아래쪽 → 위 9칸(꽃 1)은 빈 땅
    const s2 = withFences(initialState(BOARD_N, [at(7, 4, 1), at(7, 5, 0), at(7, 1, 5), at(7, 5, 5)]), split)
    expect(result(s2).score).toEqual([2, 6])
    expect(result(s2).tiles).toEqual([12, 28])
  })
  it('꽃이 같으면 땅 넓이로, 그것도 같으면 무승부(꽃 없는 4×4 판)', () => {
    const n = 4
    const pcs = [at(n, 0, 0), at(n, 3, 0), at(n, 0, 3), at(n, 3, 3)]
    const left1 = Array.from({ length: 4 }, (_, r) => vEdge(n, r, 0))
    const s = withFences(initialState(n, pcs), left1)
    expect(result(s)).toEqual({ over: true, winner: 1, score: [0, 0], tiles: [4, 12] })
    const mid = Array.from({ length: 4 }, (_, r) => vEdge(n, r, 1))
    const d = withFences(initialState(n, pcs), mid)
    expect(result(d)).toEqual({ over: true, winner: null, score: [0, 0], tiles: [8, 8] })
  })
})

describe('무작위 대국 300판(불변식)', () => {
  it('모든 수가 합법, 차례는 늘 번갈아(패스 없음), 울타리 수 이내에 끝나고, 땅 + 빈 땅 = 49, 꽃 + 빈 땅 꽃 = 9', () => {
    const rng = mulberry32(2026)
    let maxPly = 0
    for (let g = 0; g < 300; g++) {
      let s = initialState()
      while (!isOver(s)) {
        const moves = legalMoves(s)
        expect(moves.length).toBeGreaterThan(0) // 진행 중이면 늘 둘 수가 있다(스펙 2장)
        const prev = s.turn
        s = applyMove(s, moves[Math.floor(rng() * moves.length)])
        if (!isOver(s)) expect(s.turn).toBe(1 - prev)
        expect(s.ply).toBeLessThanOrEqual(edgeCount(7))
      }
      maxPly = Math.max(maxPly, s.ply)
      const r = result(s)
      const reg = regions(7, s.fences)
      const occupied = new Set(s.pieces.map((c) => reg[c]))
      const empty = [...reg].filter((x) => !occupied.has(x)).length
      expect(r.tiles[0] + r.tiles[1] + empty).toBe(49)
      const emptyFlowers = [...FLOWERS].filter((c) => !occupied.has(reg[c])).length
      expect(r.score[0] + r.score[1] + emptyFlowers).toBe(FLOWERS.size)
    }
    expect(maxPly).toBeLessThanOrEqual(edgeCount(7))
  })
})
