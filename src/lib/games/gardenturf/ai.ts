/**
 * Garden Turf 컴퓨터 상대. 순수 함수(난수는 인자로 받은 rng만).
 * - easy: 반은 무작위, 반은 한 수 앞 탐욕(평가 함수 최대).
 * - normal: 2수 앞(내 수 상위 K개 × 상대 모든 응수) 최소최대. **노드 수**(평가 호출 수) 상한을 넘을 후보부터는 안 보고 그때까지의 최선.
 *   시계를 읽지 않는다 — 같은 판·같은 rng면 기기·부하와 무관하게 같은 수(#423, 예전 시간 예산 120ms는 부하에서 수가 바뀌었다 #415).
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
  /** normal: 평가(evaluate) 호출 상한. 1수 평가(합법 수 전부)는 늘 하고, 응수를 다 보면 이 값을 넘을 후보부터 건너뛴다. */
  maxNodes?: number
}

export const EASY_RANDOM_RATE = 0.5
export const NORMAL_TOP_K = 12
/**
 * 보통 노드 상한. 7×7에서 합법 수는 많아야 72(말 2 × 갈 칸 9 × 변 4)라 한 수 탐색은 이론상 ≤ 72 + 12 × 72 = 936 노드,
 * 측정(12-11, 보통 대 꼼수 봇 3종·무작위 2,500판 30,347수)은 평균 175·p99 473·최대 539. 7×7 실전에선 걸리지 않아
 * 예전 가짜 정지 시계 탐색과 같은 수를 낸다(demoBoards 상수 그대로) — 다른 크기 판·후보 수를 늘린 경우의 안전망.
 */
export const NORMAL_MAX_NODES = 1_000

export type SearchResult = {
  move: TurfMove
  /** 쓴 평가 호출 수(≤ max(maxNodes, 합법 수)). */
  nodes: number
  /** 2수 앞까지 본 후보 수(0 = 1수 평가 1등을 그대로). */
  searched: number
}

/** 보통 탐색 본체(노드 수를 함께 돌려준다 — 테스트·시뮬용). 둘 수 없으면 null. */
export function searchNormal(s: TurfState, opts: ChooseOptions): SearchResult | null {
  const moves = legalMoves(s)
  if (moves.length === 0) return null
  const { rng } = opts
  const me = s.turn
  const topK = opts.topK ?? NORMAL_TOP_K
  const maxNodes = opts.maxNodes ?? NORMAL_MAX_NODES
  let nodes = 0

  // 1수 앞 평가로 정렬(동점은 rng로 섞어 같은 판에서도 다양하게).
  const scored = moves.map((m) => {
    const after = applyFast(s, m)
    nodes++
    return { m, after, v: evaluate(after, me), tie: rng() }
  })
  scored.sort((x, y) => y.v - x.v || x.tie - y.tie)
  // 바로 이기는 수가 있으면 그것.
  if (scored[0].v >= WIN) return { move: scored[0].m, nodes, searched: 0 }

  let best = scored[0]
  let bestWorst = -Infinity
  let searched = 0
  for (const cand of scored.slice(0, topK)) {
    let worst: number
    if (result(cand.after).over) worst = cand.v
    else {
      const replies = legalMoves(cand.after)
      if (nodes + replies.length > maxNodes) break // 이 후보를 다 보면 상한을 넘는다 — 여기서 끊는다(부분 최소값은 틀린 값이라 안 쓴다)
      if (replies.length === 0) worst = cand.v
      else {
        worst = Infinity
        for (const r of replies) {
          nodes++
          const v = evaluate(applyFast(cand.after, r), me)
          if (v < worst) worst = v
          if (worst <= bestWorst) break // 이미 더 나쁜 후보 — 가지치기
        }
      }
    }
    searched++
    if (worst > bestWorst) {
      bestWorst = worst
      best = cand
    }
  }
  return { move: best.m, nodes, searched }
}

export function chooseMove(s: TurfState, level: Difficulty, opts: ChooseOptions): TurfMove | null {
  if (level === 'normal') return searchNormal(s, opts)?.move ?? null
  const moves = legalMoves(s)
  if (moves.length === 0) return null
  const { rng } = opts
  return rng() < EASY_RANDOM_RATE ? pick(moves, rng) : greedy(s, moves, rng)
}
