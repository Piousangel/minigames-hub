/**
 * Sprout Sums 생성기 + 퇴화 관문(D-1202-17 (c), #383).
 *
 * 판 하나의 관문(gradeBoard) — 하나라도 걸리면 버린다:
 * - k-mismatch    정확 솔버(덩굴 40개 전수)로 센 해 수 ≠ 그날 K
 * - random        무작위로 다 찾을 정확 확률 C(K+2,K)/C(40,K) > 1% (K=1은 7.5%라 자동 탈락)
 * - target-range  목표가 10..99 밖
 * - common-cell   모든 해에 공통으로 든 칸이 있음(한 칸만 찾으면 다 풀림)
 * - twin          두 해의 꼬리표 묶음이 같음(화면상 같은 식 — 하나 찾으면 쌍둥이가 공짜)
 * - x-only        모든 해에 × 칸이 있음('× 칸만 보기' 봇이 깸)
 * - straight-only 모든 해가 일자(8개만 보는 봇이 깸)
 * - triangle-only 모든 해가 삼각(10개만 보는 봇이 깸)
 * - blind-tap     계산 없이 위에서부터(또는 아래에서부터) 차례로 그어도 실수 3 전에 다 찾음
 * - big-step      해의 중간값이 −20..200 밖(암산 범위 — '고민하지만 반드시 깰 수 있게')
 * 풀 단위 관문(요일별 탐욕 봇 검사 수 p90 ≤ 30)은 daily 풀 조립(buildPool)이 슬롯별 상한으로 지킨다.
 *
 * 순수 모듈: 난수는 주입(mulberry32), Date 없음.
 */
import { CELL_COUNT, MAX_WILTS, VINES, applyTag, evalVine, isAdjacent, solve, valueMap, vineShape, type Op, type SproutBoard, type Tag, type Vine } from './engine'

export const GATE = {
  randomMax: 0.01,
  greedyP90Max: 30,
  /** 마지막 한 개를 찾느라 더 드는 검사 수 상한(브리프 9장 6번 'p90 > 25면 조치' — 판마다 지킨다). */
  lastGapMax: 25,
  xOnlyMax: 0.05,
  subsetOnlyMax: 0.05,
  stepMin: -20,
  stepMax: 200,
  targetMin: 10,
  targetMax: 99,
} as const

export type GateReason =
  | 'k-mismatch'
  | 'random'
  | 'target-range'
  | 'common-cell'
  | 'twin'
  | 'x-only'
  | 'straight-only'
  | 'triangle-only'
  | 'blind-tap'
  | 'big-step'

export function comb(n: number, k: number): number {
  if (k < 0 || k > n) return 0
  let r = 1
  for (let i = 1; i <= k; i++) r = (r * (n - k + i)) / i
  return r
}

/** 무작위 긋기로 다 찾을 정확 확률: 실수 3번째에 끝나므로 서로 다른 덩굴 K+2개 안에 해 K개가 다 들어야 한다. */
export function randomClearProb(k: number, vines = VINES.length): number {
  const tries = k + MAX_WILTS - 1
  return comb(tries, k) / comb(vines, k)
}

/** 탐욕 봇(위 줄부터 VINES 순서로 하나씩 계산) 검사 수 = 마지막 해의 순번. */
export function greedyChecks(solutions: readonly number[]): number {
  return solutions.length ? Math.max(...solutions) + 1 : 0
}

/** 아래에서부터 훑는 탐욕 봇. */
export function greedyChecksReverse(solutions: readonly number[]): number {
  return solutions.length ? VINES.length - Math.min(...solutions) : 0
}

/** 마지막 하나를 찾느라 더 든 검사 수(브리프 9장 6번 '마지막 한 개 피로'). */
export function lastGap(solutions: readonly number[]): number {
  const s = [...solutions].sort((a, b) => a - b)
  return s.length < 2 ? s.length : s[s.length - 1] - s[s.length - 2]
}

const hasX = (b: SproutBoard, v: number) => VINES[v].some((k) => b.tags[k].op === 'x')

/** 부분집합 봇: 조건에 맞는 덩굴만 계산해 긋는다 — 모든 해가 그 안이면 깬다(실수 0). */
export const SUBSET_BOTS = {
  'x-only': (b: SproutBoard, v: number) => hasX(b, v),
  'straight-only': (_b: SproutBoard, v: number) => vineShape(VINES[v]) === 'straight',
  'triangle-only': (_b: SproutBoard, v: number) => vineShape(VINES[v]) === 'triangle',
} as const

export function subsetBotClears(name: keyof typeof SUBSET_BOTS, b: SproutBoard, solutions: readonly number[]): boolean {
  return solutions.every((v) => SUBSET_BOTS[name](b, v))
}

/** 계산 없이 순서대로 긋는 봇(전부 대입): order 순서로 긋다가 실수 3이면 끝. ÷ 불가도 실수. */
export function blindTapClears(solutions: readonly number[], order: readonly number[]): boolean {
  const want = new Set(solutions)
  let wilts = 0
  let found = 0
  for (const v of order) {
    if (want.has(v)) {
      if (++found === want.size) return true
    } else if (++wilts >= MAX_WILTS) return false
  }
  return false
}

export const TOP_DOWN: readonly number[] = VINES.map((_, i) => i)
export const BOTTOM_UP: readonly number[] = [...TOP_DOWN].reverse()

const tagKey = (t: Tag) => t.op + t.n

/** 판 하나의 관문. 통과면 null, 아니면 첫 사유. */
export function gradeBoard(b: SproutBoard, k: number, solutions = valueMap(b.start, b.tags).get(b.target) ?? []): GateReason | null {
  if (solutions.length !== k) return 'k-mismatch'
  if (randomClearProb(k) > GATE.randomMax) return 'random'
  if (b.target < GATE.targetMin || b.target > GATE.targetMax) return 'target-range'
  const common = VINES[solutions[0]].filter((c) => solutions.every((v) => VINES[v].includes(c)))
  if (common.length) return 'common-cell'
  const bags = solutions.map((v) => VINES[v].map((c) => tagKey(b.tags[c])).sort().join(','))
  if (new Set(bags).size !== bags.length) return 'twin'
  if (subsetBotClears('x-only', b, solutions)) return 'x-only'
  if (subsetBotClears('straight-only', b, solutions)) return 'straight-only'
  if (subsetBotClears('triangle-only', b, solutions)) return 'triangle-only'
  if (blindTapClears(solutions, TOP_DOWN) || blindTapClears(solutions, BOTTOM_UP)) return 'blind-tap'
  for (const v of solutions) {
    const { steps } = evalVine(b.start, b.tags, VINES[v])
    if (steps.some((x) => x < GATE.stepMin || x > GATE.stepMax)) return 'big-step'
  }
  return null
}

// -- 미래 슬롯 품질(D-1203-04 5, #411) ----------------------------------------------------

/** 두 정답이 함께 쓰는 화분 수의 최댓값. 2면 하나를 찾은 뒤 다음 정답이 싸다(남은 한 칸만 바꾸면 됨). */
export function maxSharedPots(solutions: readonly number[]): number {
  let m = 0
  for (let x = 0; x < solutions.length; x++)
    for (let y = x + 1; y < solutions.length; y++)
      m = Math.max(m, VINES[solutions[x]].filter((c) => VINES[solutions[y]].includes(c)).length)
  return m
}

/** 손으로 그을 수 있는 순서(이웃끼리 이어진 칸 순서). 일자·꺾임 2개, 삼각 6개, 점프 덩굴은 읽기 순서와 다른 2개. */
export function drawOrders(v: Vine): number[][] {
  const perms = [[0, 1, 2], [0, 2, 1], [1, 0, 2], [1, 2, 0], [2, 0, 1], [2, 1, 0]].map((p) => p.map((j) => v[j]))
  return perms.filter((c) => isAdjacent(c[0], c[1]) && isAdjacent(c[1], c[2]))
}

/** 그은 순서 그대로 계산한 값(엔진은 읽기 순서로 계산 — 비교용). ÷가 안 떨어지면 null. */
export function evalInOrder(start: number, tags: readonly Tag[], cells: readonly number[]): number | null {
  let acc: number | null = start
  for (const k of cells) {
    if (acc === null) return null
    acc = applyTag(acc, tags[k])
  }
  return acc
}

/** 끼임 덩굴: 정답이 아닌데 그을 수 있는 순서 하나로 계산하면 목표가 되는 덩굴('맞게 계산했는데 잎이 마른다'). */
export function pinchVines(b: SproutBoard, solutions: readonly number[] = solve(b)): number[] {
  const want = new Set(solutions)
  return VINES.flatMap((v, i) =>
    !want.has(i) && drawOrders(v).some((c) => evalInOrder(b.start, b.tags, c) === b.target) ? [i] : [],
  )
}

/** 정답인데 긋는 순서에 따라 값이 달라지는 덩굴(PR-D 계산 순서 표시의 대상 — 이 카드는 재기만 한다). */
export function orderDependentSolutions(b: SproutBoard, solutions: readonly number[] = solve(b)): number[] {
  return solutions.filter((i) => drawOrders(VINES[i]).some((c) => evalInOrder(b.start, b.tags, c) !== b.target))
}

const OPS: readonly Op[] = ['+', '-', 'x', '/']

export function randomTags(rng: () => number): Tag[] {
  return Array.from({ length: CELL_COUNT }, () => ({
    op: OPS[Math.floor(rng() * OPS.length)],
    n: 1 + Math.floor(rng() * 9),
  }))
}

export interface GenOpts {
  /** 탐욕 봇 검사 수 범위 [min, max] — 풀 조립이 슬롯마다 정한다. */
  greedy?: readonly [number, number]
  maxTries?: number
}

/** 관문을 통과하는 판 하나. 같은 rng 상태면 같은 판(결정적). 못 찾으면 null. */
export function generateBoard(rng: () => number, k: number, opts: GenOpts = {}): SproutBoard | null {
  const [gMin, gMax] = opts.greedy ?? [1, VINES.length]
  const maxTries = opts.maxTries ?? 200_000
  for (let t = 0; t < maxTries; t++) {
    const tags = randomTags(rng)
    const start = 1 + Math.floor(rng() * 9)
    const ok: SproutBoard[] = []
    for (const [target, sol] of valueMap(start, tags)) {
      if (sol.length !== k) continue
      const g = greedyChecks(sol)
      if (g < gMin || g > gMax || lastGap(sol) > GATE.lastGapMax) continue
      const b = { start, tags, target }
      if (gradeBoard(b, k, sol) === null) ok.push(b)
    }
    if (ok.length) {
      ok.sort((a, b) => a.target - b.target)
      return ok[Math.floor(rng() * ok.length)]
    }
  }
  return null
}
