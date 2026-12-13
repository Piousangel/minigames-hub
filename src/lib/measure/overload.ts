/**
 * Overload 측정(#493) — 실제 엔진(overload/engine seedBoard·addCharge·resolveCascade)으로 퍼즐 판 1·4·7(시드 고정 N판씩)을
 * 탭 예산 안에서 두 자동 플레이어가 끝까지 둔다(캐스케이드는 결정적, 판 생성만 시드).
 *  - random: 칸을 고르게 무작위로 탭.  - greedy: 지금 탭했을 때 연쇄(overload 수)가 가장 긴 칸(동점은 앞 칸).
 * 판마다 '한 번의 탭으로 바로 Perfect Storm'이 되는 칸이 있는지도 센다.
 * 실행: npx tsx scripts/measure/overload.mts
 */
import { CELLS, CAPACITY, addCharge, clearTarget, mulberry32, puzzleDensity, puzzleTapBudget, resolveCascade, seedBoard, type GameState } from '@/lib/games/overload/engine'
import { pct } from './rng'

export const N_OVERLOAD = 400

function boardAt(level: number, seed: number): GameState {
  const charges = seedBoard(mulberry32(seed), puzzleDensity(level))
  const taps = puzzleTapBudget(level)
  return { charges, tapsLeft: taps, score: 0, mode: 'puzzle', level, seed, cleared: false, over: false, boardStartScore: 0, boardStartTaps: taps }
}

const chainIf = (charges: number[], i: number) => {
  const c = charges.slice()
  c[i] += 1
  return resolveCascade(c).chainLength
}

function play(s0: GameState, greedy: boolean, rng: () => number) {
  let s = s0
  while (!s.cleared && !s.over) {
    let pick = Math.floor(rng() * CELLS)
    if (greedy) {
      let best = -1
      for (let i = 0; i < CELLS; i++) {
        const len = chainIf(s.charges, i)
        if (len > best) {
          best = len
          pick = i
        }
      }
    }
    s = addCharge(s, pick).state
  }
  return { cleared: s.cleared, tapsUsed: s.boardStartTaps - s.tapsLeft, score: s.score }
}

function level(L: number) {
  let oneTap = 0
  let critical = 0
  let rClear = 0
  let gClear = 0
  let gTaps = 0
  let firstAvg = 0
  let firstBest = 0
  for (let i = 0; i < N_OVERLOAD; i++) {
    const s = boardAt(L, 1000 * L + i)
    critical += s.charges.filter((c, k) => c === CAPACITY[k] - 1).length
    const chains = Array.from({ length: CELLS }, (_, k) => chainIf(s.charges, k))
    if (chains.some((n) => n >= clearTarget(L))) oneTap++
    firstAvg += chains.reduce((a, b) => a + b, 0) / CELLS
    firstBest += Math.max(...chains)
    if (play(s, false, mulberry32(77 + i)).cleared) rClear++
    const g = play(s, true, mulberry32(0))
    if (g.cleared) {
      gClear++
      gTaps += g.tapsUsed
    }
  }
  return {
    target: clearTarget(L),
    taps: puzzleTapBudget(L),
    meanCritical: (critical / N_OVERLOAD).toFixed(1),
    oneTapStormPct: pct(oneTap, N_OVERLOAD),
    randomClearPct: pct(rClear, N_OVERLOAD),
    greedyClearPct: pct(gClear, N_OVERLOAD),
    greedyTapsWhenCleared: (gTaps / Math.max(1, gClear)).toFixed(1),
    firstTapMeanChain: (firstAvg / N_OVERLOAD).toFixed(1),
    firstTapBestChain: (firstBest / N_OVERLOAD).toFixed(1),
  }
}

export function measureOverload() {
  return { boards: N_OVERLOAD, level1: level(1), level4: level(4), level7: level(7) }
}
