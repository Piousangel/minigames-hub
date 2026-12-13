/**
 * 불 끄기 퍼즐(slug lights-out) 측정(#493) — 실제 엔진(lightsout/engine newGame·toggle)이 만든 시드 고정 N판마다
 * 첫 줄 누름 32가지 × 아래로 쫓기(위 줄에 켜진 칸 바로 아래를 누름)로 가능한 해를 전부 찾아 최소 누름 수를 센다(정확 계산).
 * 실행: npx tsx scripts/measure/lights-out.mts
 */
import { SCRAMBLE_PRESSES, SIZE, isSolved, newGame, toggle, type Grid } from '@/lib/games/lightsout/engine'
import { mulberry32, pct } from './rng'

export const N_LIGHTS = 5000

/** 첫 줄 누름 mask를 정한 뒤 아래로 쫓는다 → { 누름 수, 다 꺼졌나 } */
function chase(grid: Grid, firstRow: number) {
  let g = grid
  let presses = 0
  for (let c = 0; c < SIZE; c++)
    if (firstRow & (1 << c)) {
      g = toggle(g, 0, c)
      presses++
    }
  for (let r = 1; r < SIZE; r++)
    for (let c = 0; c < SIZE; c++)
      if (g[r - 1][c]) {
        g = toggle(g, r, c)
        presses++
      }
  return { presses, solved: isSolved(g) }
}

export function measureLightsOut() {
  const rng = mulberry32(5)
  let minSum = 0
  let minMax = 0
  let underScramble = 0
  let litSum = 0
  let chaseAlone = 0
  let solutionsAlways4 = true
  const hist = new Map<number, number>()
  for (let i = 0; i < N_LIGHTS; i++) {
    const g = newGame(rng).grid
    litSum += g.flat().filter(Boolean).length
    let best = Infinity
    let sols = 0
    for (let m = 0; m < 1 << SIZE; m++) {
      const r = chase(g, m)
      if (!r.solved) continue
      sols++
      best = Math.min(best, r.presses)
    }
    if (sols !== 4) solutionsAlways4 = false
    if (chase(g, 0).solved) chaseAlone++
    minSum += best
    minMax = Math.max(minMax, best)
    if (best < SCRAMBLE_PRESSES) underScramble++
    hist.set(best, (hist.get(best) ?? 0) + 1)
  }
  const mode = [...hist].sort((a, b) => b[1] - a[1] || a[0] - b[0])[0][0]
  return {
    boards: N_LIGHTS,
    scramblePresses: SCRAMBLE_PRESSES,
    meanLit: (litSum / N_LIGHTS).toFixed(1),
    solutionsPerBoard: solutionsAlways4 ? 4 : -1,
    meanMinPresses: (minSum / N_LIGHTS).toFixed(2),
    maxMinPresses: minMax,
    commonMinPresses: mode,
    underScramblePct: pct(underScramble, N_LIGHTS),
    chaseAlonePct: pct(chaseAlone, N_LIGHTS),
  }
}
