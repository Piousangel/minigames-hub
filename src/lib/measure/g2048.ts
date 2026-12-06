/**
 * 2048 측정(#493) — 실제 엔진(g2048/engine)으로 정책 3종을 시드 고정 N판씩 돌린다.
 * 실행: npx tsx scripts/measure/2048.mts
 */
import { applyMove, move, newGame, type Board, type Direction, type GameState } from '@/lib/games/g2048/engine'
import { mulberry32, pct } from './rng'

export const N_2048 = 1000
export const SEED_2048 = 1000

type Policy = (s: GameState, rng: () => number) => Direction
const DIRS: Direction[] = ['left', 'right', 'up', 'down']

const randomPolicy: Policy = (s, rng) => {
  const legal = DIRS.filter((d) => applyMove(s.board, d).moved)
  return legal[Math.floor(rng() * legal.length)]
}
/** 구석 고정: down > left > right, up은 막혔을 때만 */
const cornerPolicy: Policy = (s) => {
  for (const d of ['down', 'left', 'right', 'up'] as Direction[]) if (applyMove(s.board, d).moved) return d
  return 'up'
}
const SNAKE = [
  [2 ** 3, 2 ** 2, 2 ** 1, 2 ** 0],
  [2 ** 4, 2 ** 5, 2 ** 6, 2 ** 7],
  [2 ** 11, 2 ** 10, 2 ** 9, 2 ** 8],
  [2 ** 12, 2 ** 13, 2 ** 14, 2 ** 15],
]
const empties = (b: Board) => b.flat().filter((v) => v === 0).length
const evalBoard = (b: Board) => {
  let w = 0
  for (let i = 0; i < 4; i++) for (let j = 0; j < 4; j++) w += b[i][j] * SNAKE[i][j]
  return w + empties(b) * 4000
}
/** 뱀 가중치 1수 앞보기(왼쪽 아래 구석), up은 막혔을 때만 */
const snakePolicy: Policy = (s) => {
  let best: Direction | null = null
  let bestVal = -Infinity
  for (const d of ['down', 'left', 'right'] as Direction[]) {
    const r = applyMove(s.board, d)
    if (!r.moved) continue
    const v = evalBoard(r.board)
    if (v > bestVal) {
      bestVal = v
      best = d
    }
  }
  return best ?? 'up'
}

function play(policy: Policy, seed: number) {
  const rng = mulberry32(seed)
  const prng = mulberry32(seed ^ 0x9e3779b9)
  let s = newGame(rng)
  let moves = 0
  while (!s.over && moves < 100000) {
    const n = move(s, policy(s, prng), rng)
    if (n === s) break
    s = n
    moves++
  }
  return { score: s.score, maxTile: Math.max(...s.board.flat()), moves }
}

function run(policy: Policy) {
  const rs = Array.from({ length: N_2048 }, (_, i) => play(policy, SEED_2048 + i))
  const scores = rs.map((r) => r.score).sort((a, b) => a - b)
  const reach = (t: number) => pct(rs.filter((r) => r.maxTile >= t).length, N_2048)
  return {
    meanScore: Math.round(scores.reduce((a, b) => a + b, 0) / N_2048),
    medianScore: scores[Math.floor(N_2048 / 2)],
    meanMoves: Math.round(rs.reduce((a, r) => a + r.moves, 0) / N_2048),
    reach256: reach(256),
    reach512: reach(512),
    reach1024: reach(1024),
    reach2048: reach(2048),
  }
}

export function measure2048() {
  return { games: N_2048, random: run(randomPolicy), corner: run(cornerPolicy), snake: run(snakePolicy) }
}
