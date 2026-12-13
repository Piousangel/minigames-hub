/**
 * Plop Landing 측정(#493) — 실제 엔진을 쓰는 봇 시뮬(plop/sim.ts simulate)을 손 떨림 크기 3종으로 시드 고정 N판씩 돌린다.
 * 봇은 홀드 시간에 상수 오차(표준편차 ms)를 주는 사람형 봇(BOTS.c20·c40·c80).
 * 실행: npx tsx scripts/measure/plop-landing.mts
 */
import { BOTS, simulate } from '@/lib/games/plop/sim'
import { pct } from './rng'

export const N_PLOP = 300

function run(cfg: (typeof BOTS)[keyof typeof BOTS]) {
  const r = simulate(cfg, N_PLOP)
  return {
    medianIslands: r.medianLanded,
    p10: r.p10,
    p90: r.p90,
    reach5Pct: pct(r.first5 * N_PLOP, N_PLOP),
    perfectPct: (100 * r.perfectRatio).toFixed(1),
    medianSec: Math.round(r.medianSec),
  }
}

export function measurePlop() {
  return { games: N_PLOP, jitter20: run(BOTS.c20), jitter40: run(BOTS.c40), jitter80: run(BOTS.c80) }
}
