/**
 * Garden Turf 컴퓨터 상대. 순수 함수(난수는 인자로 받은 rng만).
 * - easy: 반은 무작위, 반은 한 수 앞 탐욕(평가 함수 최대).
 * - normal: 2수 앞(내 수 상위 K개 × 상대 모든 응수) 최소최대. 시간 예산을 넘으면 그때까지의 최선.
 * 평가 = 땅 추정(보로노이): 울타리를 따라 각 편 말에서 더 가까운 칸 수의 차. 끝난 판은 실제 점수.
 */
import { PIECE_OWNER, applyFast, isFlower, legalMoves, result, step, type Player, type Side, type TurfMove, type TurfState } from './engine'

export type Difficulty = 'easy' | 'normal'
export type Rng = () => number

/** 고정 시드 난수(mulberry32). */
export function mulberry32(seed: number): Rng {
  let a = seed >>> 0
  return () => {
    a = (a + 0x6d2b79f5) >>> 0
    let t = a
    t = Math.imul(t ^ (t >>> 15), t | 1)
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61)
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296
  }
}

const WIN = 10_000

function bfs(s: TurfState, who: Player, dist: Int16Array, queue: Int16Array) {
  dist.fill(999)
  let head = 0
  let tail = 0
  s.pieces.forEach((cell, i) => {
    if (PIECE_OWNER[i] === who) {
      dist[cell] = 0
      queue[tail++] = cell
    }
  })
  while (head < tail) {
    const cell = queue[head++]
    const d = dist[cell] + 1
    for (let side = 0 as Side; side < 4; side = (side + 1) as Side) {
      const nb = step(s.n, s.fences, cell, side)
      if (nb !== null && dist[nb] > d) {
        dist[nb] = d
        queue[tail++] = nb
      }
    }
  }
}

/** 꽃 칸 한 개의 무게(보통 칸 = 1). 점수는 꽃이고 넓이는 동점 가르기라 꽃을 크게 본다. */
export const FLOWER_WEIGHT = 8

/** who 편에서 본 판 값. 끝났으면 ±(WIN + 꽃 차 × 무게 + 넓이 차), 아니면 (내 쪽이 더 가까운 칸 − 상대 쪽이 더 가까운 칸, 꽃 칸은 FLOWER_WEIGHT). */
export function evaluate(s: TurfState, who: Player): number {
  const r = result(s)
  if (r.over) {
    const diff = (r.score[who] - r.score[1 - who]) * FLOWER_WEIGHT + (r.tiles[who] - r.tiles[1 - who])
    if (r.winner === null) return 0
    return (r.winner === who ? WIN : -WIN) + diff
  }
  const cells = s.n * s.n
  const a = new Int16Array(cells)
  const b = new Int16Array(cells)
  const q = new Int16Array(cells)
  bfs(s, who, a, q)
  bfs(s, (1 - who) as Player, b, q)
  let v = 0
  for (let c = 0; c < cells; c++) {
    const w = isFlower(s.n, c) ? FLOWER_WEIGHT : 1
    if (a[c] < b[c]) v += w
    else if (b[c] < a[c]) v -= w
  }
  return v
}

function pick<T>(xs: readonly T[], rng: Rng): T {
  return xs[Math.floor(rng() * xs.length)]
}

/** 한 수 앞 탐욕: 둔 뒤 평가가 가장 높은 수들(동점은 rng로). */
function greedy(s: TurfState, moves: TurfMove[], rng: Rng): TurfMove {
  let best = -Infinity
  let bestMoves: TurfMove[] = []
  for (const m of moves) {
    const v = evaluate(applyFast(s, m), s.turn)
    if (v > best) {
      best = v
      bestMoves = [m]
    } else if (v === best) bestMoves.push(m)
  }
  return pick(bestMoves, rng)
}

export type ChooseOptions = {
  rng: Rng
  /** normal: 2수 앞을 볼 내 후보 수. */
  topK?: number
  /** normal: 이 시간(ms)을 넘으면 남은 후보를 건너뛴다. now는 테스트에서 바꿔 끼울 수 있다. */
  budgetMs?: number
  now?: () => number
}

export const EASY_RANDOM_RATE = 0.5
export const NORMAL_TOP_K = 12
export const NORMAL_BUDGET_MS = 120

export function chooseMove(s: TurfState, level: Difficulty, opts: ChooseOptions): TurfMove | null {
  const moves = legalMoves(s)
  if (moves.length === 0) return null
  const { rng } = opts
  if (level === 'easy') return rng() < EASY_RANDOM_RATE ? pick(moves, rng) : greedy(s, moves, rng)

  const me = s.turn
  const topK = opts.topK ?? NORMAL_TOP_K
  const budget = opts.budgetMs ?? NORMAL_BUDGET_MS
  const now = opts.now ?? (() => (typeof performance !== 'undefined' ? performance.now() : Date.now()))
  const t0 = now()

  // 1수 앞 평가로 정렬(동점은 rng로 섞어 같은 판에서도 다양하게).
  const scored = moves.map((m) => {
    const after = applyFast(s, m)
    return { m, after, v: evaluate(after, me), tie: rng() }
  })
  scored.sort((x, y) => y.v - x.v || x.tie - y.tie)
  // 바로 이기는 수가 있으면 그것.
  if (scored[0].v >= WIN) return scored[0].m

  let best = scored[0]
  let bestWorst = -Infinity
  for (const cand of scored.slice(0, topK)) {
    if (now() - t0 > budget) break
    let worst: number
    if (result(cand.after).over) worst = cand.v
    else {
      const replies = legalMoves(cand.after)
      if (replies.length === 0) worst = cand.v
      else {
        worst = Infinity
        for (const r of replies) {
          const v = evaluate(applyFast(cand.after, r), me)
          if (v < worst) worst = v
          if (worst <= bestWorst) break // 이미 더 나쁜 후보 — 가지치기
        }
      }
    }
    if (worst > bestWorst) {
      bestWorst = worst
      best = cand
    }
  }
  return best.m
}
