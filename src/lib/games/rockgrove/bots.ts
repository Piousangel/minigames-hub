/**
 * 바위 셈 숲 퇴화 봇(테스트 전용, 카드 #711 · G0 4장). 화면 코드는 쓰지 않는다.
 *
 * 모든 봇은 확인 3번 안에 답을 맞히려 한다. 보는 것: 바위 칸·숫자, 규칙(줄·칸 2그루·닿기 금지), 지난 확인 피드백.
 * 단순 봇(고정·무작위·탐욕)은 피드백을 '한 칸씩' 읽는다(allowedLocal): 낸 배치는 다시 내지 않고, 피드백이 위치를
 * 알려 주면 맞은 나무는 그대로 두고 틀린 칸은 비운다. 개수 피드백에서는 '이 배치는 틀렸다'만 남는다.
 * - 고정(G0 '줄마다 왼쪽부터'): 허용 배치 중 표 순서(줄마다 왼쪽 먼저) 첫째. 바위 숫자 0.
 * - 무작위(G0 '규칙만 지킴'): 허용 배치 중 아무거나. 바위 숫자 0.
 * - 탐욕(G0 '모자란 바위 옆부터'): 숫자가 모자란 바위 옆 칸부터 한 그루씩 심고 숫자가 찬 바위 옆은 피한다(한 수 앞만).
 * - 사람형(G0 '단서 일관 해, 실수 25%'): 바위 숫자로 끝까지 추론해 답을 안다(상한 근사). 확인마다 25%로 실수 —
 *   지금까지의 피드백과 어긋나지 않는 배치 중 답과 가장 가까운 틀린 배치를 낸다.
 * - 개수 거르기(기록용, 관문 아님): 바위는 안 보고, 그 배치가 답이었다면 지난 확인과 같은 개수가 나왔을 배치만 남겨
 *   표 순서 첫째를 낸다(코드 맞히기식 전수 거르기). 사람이 머리로 하기 어려운 전수 계산의 상한이다.
 */
import {
  aroundCount,
  CELLS,
  colOf,
  hasTree,
  isStructural,
  N,
  next32,
  PER_LINE,
  rowOf,
  solveOne,
  SOLUTIONS,
  TREES,
  wrongCount,
  type Layout,
  type Puzzle,
  type Rock,
} from './engine'

/** 확인 피드백: 틀린 나무 수 + (변이에서만) 틀린 칸. 제품 = 개수만(cells null). */
export interface Fb {
  readonly wrong: number
  readonly cells: readonly number[] | null
}
export type Feedback = (solution: Layout, guess: Layout) => Fb
export const countFeedback: Feedback = (solution, guess) => ({ wrong: wrongCount(solution, guess), cells: null })

export interface BotCtx {
  readonly rocks: readonly Rock[]
  /** 규칙(줄·칸 2그루·닿기 금지)을 지키고 바위 칸을 비운 배치 전부(표 순서) */
  readonly candidates: readonly Layout[]
  readonly history: readonly { readonly guess: Layout; readonly fb: Fb }[]
  readonly feedback: Feedback
  /** 정수 난수 0..2^32-1 */
  readonly rand: () => number
}
export type Bot = (ctx: BotCtx) => Layout

function same(a: Layout, b: Layout): boolean {
  for (let r = 0; r < N; r++) if (a[r] !== b[r]) return false
  return true
}

/** 단순 봇의 피드백 읽기: 낸 배치는 다시 내지 않는다 + 위치가 오면 맞은 나무는 두고 틀린 칸은 비운다. */
export function allowedLocal(ctx: BotCtx, c: Layout): boolean {
  for (const h of ctx.history) {
    if (same(c, h.guess)) return false
    if (!h.fb.cells) continue
    const wrong = new Set(h.fb.cells)
    for (let cell = 0; cell < CELLS; cell++) {
      if (!hasTree(h.guess, cell)) continue
      if (wrong.has(cell) === hasTree(c, cell)) return false
    }
  }
  return true
}

/** 전수 거르기: c가 답이었다면 지난 확인마다 같은 피드백이 나왔을 때만 참. */
export function allowedFull(ctx: BotCtx, c: Layout): boolean {
  for (const h of ctx.history) {
    const f = ctx.feedback(c, h.guess)
    if (f.wrong !== h.fb.wrong || (f.cells ?? []).join(',') !== (h.fb.cells ?? []).join(',')) return false
  }
  return true
}

function pick<T>(ctx: BotCtx, xs: readonly T[]): T {
  return xs[ctx.rand() % xs.length]
}

export const fixedBot: Bot = (ctx) => ctx.candidates.find((c) => allowedLocal(ctx, c)) ?? ctx.candidates[0]

export const randomBot: Bot = (ctx) => {
  const pool = ctx.candidates.filter((c) => allowedLocal(ctx, c))
  return pick(ctx, pool.length ? pool : ctx.candidates)
}

/** 기록용(관문 아님): 바위를 안 보는 전수 거르기의 상한. */
export const filterBot: Bot = (ctx) => ctx.candidates.find((c) => allowedFull(ctx, c)) ?? ctx.candidates[0]

/** 한 그루씩 탐욕으로 짓기. 막히면 null. */
function greedyBuild(ctx: BotCtx): Layout | null {
  const rows = new Array<number>(N).fill(0)
  const rockCell = new Set(ctx.rocks.map((k) => k.cell))
  for (let placed = 0; placed < TREES; placed++) {
    let best = -Infinity
    let opts: number[] = []
    for (let cell = 0; cell < CELLS; cell++) {
      const r = rowOf(cell)
      const c = colOf(cell)
      if (rockCell.has(cell) || hasTree(rows, cell)) continue
      let rc = 0
      for (let v = rows[r]; v; v &= v - 1) rc++
      let cc = 0
      for (let rr = 0; rr < N; rr++) cc += (rows[rr] >> c) & 1
      if (rc >= PER_LINE || cc >= PER_LINE) continue
      const side = ((rows[r] >> (c + 1)) & 1) | (c > 0 ? (rows[r] >> (c - 1)) & 1 : 0)
      const vert = (r > 0 ? (rows[r - 1] >> c) & 1 : 0) | (r < N - 1 ? (rows[r + 1] >> c) & 1 : 0)
      if (side || vert) continue
      let score = 0
      for (const k of ctx.rocks) {
        const dr = rowOf(k.cell) - r
        const dc = colOf(k.cell) - c
        if (dr < -1 || dr > 1 || dc < -1 || dc > 1) continue
        const deficit = k.n - aroundCount(rows, k.cell)
        score += deficit > 0 ? deficit : -100
      }
      if (score > best) {
        best = score
        opts = [cell]
      } else if (score === best) opts.push(cell)
    }
    if (!opts.length) return null
    const cell = pick(ctx, opts)
    rows[rowOf(cell)] |= 1 << colOf(cell)
  }
  return isStructural(rows) ? rows : null
}

export const greedyBot: Bot = (ctx) => {
  let last: Layout | null = null
  for (let tries = 0; tries < 200; tries++) {
    const g = greedyBuild(ctx)
    if (!g) continue
    last = g
    if (allowedLocal(ctx, g)) return g
  }
  return last ?? randomBot(ctx)
}

export const humanBot: Bot = (ctx) => {
  const answer = solveOne(ctx.rocks) ?? ctx.candidates[0]
  if (ctx.rand() % 4 !== 0) return answer
  let best = Infinity
  let near: Layout[] = []
  for (const c of ctx.candidates) {
    const w = wrongCount(answer, c)
    if (w === 0 || !allowedFull(ctx, c)) continue
    if (w < best) {
      best = w
      near = [c]
    } else if (w === best) near.push(c)
  }
  return near.length ? pick(ctx, near) : answer
}

export function candidatesFor(rocks: readonly Rock[]): Layout[] {
  return SOLUTIONS.filter((s) => rocks.every((k) => !hasTree(s, k.cell)))
}

/** 봇 한 판: 확인 maxChecks번 안에 답을 맞히면 solved. */
export function playBot(p: Puzzle, bot: Bot, feedback: Feedback, seed: number, maxChecks = 3): { solved: boolean; checks: number } {
  let s = seed >>> 0
  const rand = () => {
    const [ns, u] = next32(s)
    s = ns
    return u
  }
  const history: { guess: Layout; fb: Fb }[] = []
  const ctx = { rocks: p.rocks, candidates: candidatesFor(p.rocks), history, feedback, rand }
  for (let k = 1; k <= maxChecks; k++) {
    const guess = bot(ctx)
    if (wrongCount(p.solution, guess) === 0 && isStructural(guess)) return { solved: true, checks: k }
    history.push({ guess, fb: feedback(p.solution, guess) })
  }
  return { solved: false, checks: maxChecks }
}

/** 성공률(0~1)과 성공 판 수. */
export function successRate(puzzles: readonly Puzzle[], bot: Bot, feedback: Feedback, maxChecks = 3): { rate: number; solved: number } {
  let solved = 0
  puzzles.forEach((p, i) => {
    if (playBot(p, bot, feedback, 0x9e3779b9 ^ i, maxChecks).solved) solved++
  })
  return { rate: solved / puzzles.length, solved }
}
