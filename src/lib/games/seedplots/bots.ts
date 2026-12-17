/**
 * 모종 화단 퇴화 봇(테스트 전용, 카드 #712 · G0 4장). 화면 코드는 쓰지 않는다.
 *
 * 모든 봇은 엔진과 같은 수(회전 × 49 + 기준 칸)를 엔진 applyMove로 둔다. 보는 것: 화단, 든 조각, (사람형만) 다음 조각 1개.
 * - 고정(G0 '왼쪽 위 첫 자리'): 놓을 수 있는 수 중 기준 칸이 가장 왼쪽 위인 것(같은 칸이면 회전 순).
 * - 무작위: 놓을 수 있는 수 중 아무거나.
 * - 탐욕(G0 '즉시 점수 최대'): 이번 수 점수가 가장 큰 수. 동점이면 고정 봇 순서(왼쪽 위 먼저) — 동점을 무작위로 고르는
 *   탐욕보다 세다(관문을 보수적으로 잰다). 무작위 동점 탐욕은 greedyRandomTieBot(기록용).
 * - 사람형(G0 '판 순도 휴리스틱 + 다음 1 앞보기, 15% 차선'): 든 조각의 모든 수 × 다음 조각의 모든 수를 본다(2수 전수).
 *   값 = 두 수의 점수 + 둘째 수 뒤 판 평가. 판 평가(boardValue) = 줄마다 '찬 비율² × 받을 점수'(한 색이면 21, 섞이면 7)
 *   − 사방이 막힌 흙 칸 − 9종 중 놓을 자리가 없는 종류. 다음다음 조각은 모른다(엔진 상태의 막힘 판정은 첫 수에서만 쓴다).
 *   수마다 15%로 차선을 고른다(정수 난수).
 * 모든 값은 정수(점수 × SCALE)다.
 */
import { applyMove, CELLS, fitMask, colOf, initialState, KINDS, legalMoves, LINE_POINTS, LINES, N, PURE_MULT, rowOf, SOIL, STONE, type GameState, type Puzzle } from './engine'

/**
 * 점수 셈법. 제품 = 엔진 점수 그대로. 변이 '배수 0'(FLAT) = 수확한 줄마다 7점(한 색 ×3·동시 ×n 없음) — 관문이 얕은 판을
 * 잡는지 보는 테스트 전용. 엔진 규칙(심기·수확)은 같고 점수 세는 법만 다르다.
 */
export interface Scoring {
  /** 상태까지의 점수 */
  readonly total: (s: GameState) => number
  /** 판 평가에서 한 색 줄 · 섞인 줄이 받을 점수 */
  readonly pureLine: number
  readonly mixedLine: number
}
export const PRODUCT: Scoring = { total: (s) => s.score, pureLine: LINE_POINTS * PURE_MULT, mixedLine: LINE_POINTS }
export const FLAT: Scoring = { total: (s) => s.harvests * LINE_POINTS, pureLine: LINE_POINTS, mixedLine: LINE_POINTS }
const gain = (sc: Scoring, prev: GameState, next: GameState) => sc.total(next) - sc.total(prev)

export type Bot = (p: Puzzle, s: GameState, rand: () => number, sc: Scoring) => number

const held = (p: Puzzle, s: GameState) => p.queue[s.placed].kind

export const fixedBot: Bot = (p, s) => legalMoves(s.cells, held(p, s))[0]

export const randomBot: Bot = (p, s, rand) => {
  const ms = legalMoves(s.cells, held(p, s))
  return ms[rand() % ms.length]
}

function bestByPoints(p: Puzzle, s: GameState, sc: Scoring): number[] {
  let best: number[] = []
  let bestPts = -1
  for (const m of legalMoves(s.cells, held(p, s))) {
    const pts = gain(sc, s, applyMove(p, s, m))
    if (pts > bestPts) {
      best = [m]
      bestPts = pts
    } else if (pts === bestPts) best.push(m)
  }
  return best
}

export const greedyBot: Bot = (p, s, _rand, sc) => bestByPoints(p, s, sc)[0]

/** 기록용: 동점을 무작위로 고르는 탐욕(G0 탐욕 0.37과 같은 쪽 값이 나온다). 관문은 greedyBot. */
export const greedyRandomTieBot: Bot = (p, s, rand, sc) => {
  const best = bestByPoints(p, s, sc)
  return best[rand() % best.length]
}

// ── 사람형 ──
/** 점수 1점 = SCALE */
const SCALE = 100
/** 줄 기대 점수 할인(%): 아직 안 찬 줄은 받을 점수의 80%까지만 친다 */
const POTENTIAL = 80
const W_HOLE = 300
const W_UNFIT = 2000
const STUCK = -1_000_000_000
/** 차선 확률 = HUMAN_MISS / 100 */
export const HUMAN_MISS = 15

/** 9종 중 놓을 자리가 하나도 없는 종류 수. */
export function unfitKinds(cells: readonly number[]): number {
  let n = 0
  for (let m = ~fitMask(cells) & ((1 << KINDS.length) - 1); m; m &= m - 1) n++
  return n
}

/** 판 평가(정수, 점수 × SCALE 단위). */
export function boardValue(cells: readonly number[], sc: Scoring = PRODUCT): number {
  let v = 0
  for (const line of LINES) {
    let planted = 0
    let free = 0
    let mask = 0
    for (const c of line) {
      const x = cells[c]
      if (x === SOIL) free++
      else if (x !== STONE) {
        planted++
        mask |= 1 << x
      }
    }
    if (planted === 0) continue
    const pay = ((mask & (mask - 1)) === 0 ? sc.pureLine : sc.mixedLine) * POTENTIAL
    const t = planted + free
    v += ((pay * planted * planted) / (t * t)) | 0
  }
  for (let c = 0; c < CELLS; c++) {
    if (cells[c] !== SOIL) continue
    const r = rowOf(c)
    const k = colOf(c)
    const open = (r > 0 && cells[c - N] === SOIL) || (r < N - 1 && cells[c + N] === SOIL) || (k > 0 && cells[c - 1] === SOIL) || (k < N - 1 && cells[c + 1] === SOIL)
    if (!open) v -= W_HOLE
  }
  return v - W_UNFIT * unfitKinds(cells)
}

export const humanBot: Bot = (p, s, rand, sc) => {
  const scored: { m: number; v: number }[] = []
  for (const m of legalMoves(s.cells, held(p, s))) {
    const s1 = applyMove(p, s, m)
    const pts1 = gain(sc, s, s1) * SCALE
    // 첫 수 뒤 막힘 = 다음 조각(보이는 것)이 들어갈 자리 없음 → 판이 끝난다
    if (s1.status === 'stuck') {
      scored.push({ m, v: STUCK + pts1 })
      continue
    }
    if (s1.status === 'done') {
      scored.push({ m, v: pts1 })
      continue
    }
    let best = STUCK
    for (const m2 of legalMoves(s1.cells, held(p, s1))) {
      const s2 = applyMove(p, s1, m2)
      // 둘째 수 뒤의 막힘 판정은 다음다음 조각(안 보이는 것)에 달려 있어 쓰지 않는다 — 판 평가의 '놓을 자리 없는 종류'로 대신
      const v2 = gain(sc, s1, s2) * SCALE + (s2.status === 'done' ? 0 : boardValue(s2.cells, sc))
      if (v2 > best) best = v2
    }
    scored.push({ m, v: pts1 + best })
  }
  scored.sort((a, b) => b.v - a.v || a.m - b.m)
  const miss = scored.length > 1 && rand() % 100 < HUMAN_MISS
  return scored[miss ? 1 : 0].m
}

/** 봇 난수(판 난수와 따로): mulberry32 정수판. */
function botRand(seed: number): () => number {
  let x = seed >>> 0
  return () => {
    x = (x + 0x6d2b79f5) | 0
    let t = Math.imul(x ^ (x >>> 15), 1 | x)
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t
    return (t ^ (t >>> 14)) >>> 0
  }
}

/** 봇으로 한 판 끝까지. */
export function playGame(p: Puzzle, bot: Bot, seed: number, sc: Scoring = PRODUCT): { state: GameState; moves: number[] } {
  const rand = botRand(seed)
  let s = initialState(p)
  const moves: number[] = []
  while (s.status === 'play') {
    const m = bot(p, s, rand, sc)
    moves.push(m)
    s = applyMove(p, s, m)
  }
  return { state: s, moves }
}

/** 판들의 점수 중앙값 × 2(정수 — 짝수 개면 가운데 둘의 합). 비율은 두 값을 그대로 나눈다. */
export function median2(xs: readonly number[]): number {
  const a = [...xs].sort((x, y) => x - y)
  const m = a.length >> 1
  return a.length % 2 ? 2 * a[m] : a[m - 1] + a[m]
}

/** 판 묶음을 봇으로 돌린 점수(판 i의 봇 시드 = 1000 + i). */
export function scores(puzzles: readonly Puzzle[], bot: Bot, sc: Scoring = PRODUCT): number[] {
  return puzzles.map((p, i) => sc.total(playGame(p, bot, 1000 + i, sc).state))
}
