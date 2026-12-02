/**
 * Sprout Sums 풀 봇 보고(#383 수락 기준 '봇 보고') — gate.test.ts와 scripts/sprout-pool-report.mts가 같은 숫자를 쓴다.
 * 모두 결정적(표본 없음): 무작위는 정확 확률, 나머지는 판마다 봇을 그대로 돌린 값.
 */
import { VINES, isJumpVine, parseBoard, solve } from './engine'
import {
  BOTTOM_UP,
  TOP_DOWN,
  blindTapClears,
  greedyChecks,
  greedyChecksReverse,
  lastGap,
  randomClearProb,
  subsetBotClears,
} from './generator'

/** 최근접 순위 백분위(정렬 뒤 ceil(p·n)번째). */
export function percentile(xs: readonly number[], p: number): number {
  const s = [...xs].sort((a, b) => a - b)
  return s[Math.max(0, Math.ceil(p * s.length) - 1)]
}

export interface GroupReport {
  boards: number
  k: number
  greedy: [number, number, number] // p10·중앙·p90
  greedyReverse: [number, number, number]
  lastGap: [number, number, number]
  randomClear: number // 정확 확률(판마다 같음 — K만의 함수)
  randomWiltOut: number // 무작위 봇이 실수 3을 다 쓰는 비율 = 1 − 깸
  xOnly: number
  straightOnly: number
  triangleOnly: number
  blindTap: number
  jumpSolutionShare: number // 정답 덩굴 중 점프 덩굴 비율
  lowerTenShare: number // 정답 덩굴 중 탐욕 순서 마지막 10개(31~40번)에 든 비율
}

export function groupReport(pool: readonly string[], ks: readonly number[]): GroupReport {
  const boards = pool.map(parseBoard)
  const sols = boards.map(solve)
  const k = ks[0]
  const p3 = (xs: number[]): [number, number, number] => [percentile(xs, 0.1), percentile(xs, 0.5), percentile(xs, 0.9)]
  const rate = (f: (i: number) => boolean) => boards.filter((_, i) => f(i)).length / boards.length
  const allSol = sols.flat()
  return {
    boards: boards.length,
    k,
    greedy: p3(sols.map(greedyChecks)),
    greedyReverse: p3(sols.map(greedyChecksReverse)),
    lastGap: p3(sols.map(lastGap)),
    randomClear: randomClearProb(k),
    randomWiltOut: 1 - randomClearProb(k),
    xOnly: rate((i) => subsetBotClears('x-only', boards[i], sols[i])),
    straightOnly: rate((i) => subsetBotClears('straight-only', boards[i], sols[i])),
    triangleOnly: rate((i) => subsetBotClears('triangle-only', boards[i], sols[i])),
    blindTap: rate((i) => blindTapClears(sols[i], TOP_DOWN) || blindTapClears(sols[i], BOTTOM_UP)),
    jumpSolutionShare: allSol.filter((v) => isJumpVine(VINES[v])).length / allSol.length,
    lowerTenShare: allSol.filter((v) => v >= VINES.length - 10).length / allSol.length,
  }
}
