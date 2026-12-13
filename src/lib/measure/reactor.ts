/**
 * Reactor 측정(#493) — 실제 엔진(reactor/engine tick/tap/buy/prestige)을 100ms 단위로 돌려, 새 저장에서 평생 충전 1,000,000
 * (첫 Reboot 해금)까지 걸리는 시간을 구매 습관·탭 속도별로 잰다. 무작위 없음. 로직은 scripts/content-sims/reactor.ts와 같다.
 * 실행: npx tsx scripts/measure/reactor.mts
 */
import { MODULES, PRESTIGE_THRESHOLD, buy, initialState, nextCost, prestige, productionPerSec, tap, tick, type State } from '@/lib/games/reactor/engine'

type Policy = (s: State) => number // module index to buy now, or -1

/** Buy whatever is cheapest right now (the advice on the game page). */
const cheapest: Policy = (s) => {
  let best = -1
  let bestCost = Infinity
  MODULES.forEach((_, i) => {
    const c = nextCost(s, i)
    if (c < bestCost) {
      bestCost = c
      best = i
    }
  })
  return s.charge >= bestCost ? best : -1
}

/** Payback: target the module with the lowest cost / rate; wait for it. */
const payback: Policy = (s) => {
  let best = -1
  let bestRatio = Infinity
  MODULES.forEach((m, i) => {
    const r = nextCost(s, i) / m.baseRate
    if (r < bestRatio) {
      bestRatio = r
      best = i
    }
  })
  return s.charge >= nextCost(s, best) ? best : -1
}

/**
 * Note: "buy the highest tier you can afford" behaves identically to
 * cheapest-first when purchases are checked every 100 ms — charge only ever
 * crosses the cheapest price first — so it is not listed separately.
 */

/** Capacitors only. */
const capOnly: Policy = (s) => (s.charge >= nextCost(s, 0) ? 0 : -1)

const STEP_MS = 100
const LIMIT_S = 60 * 60 * 24 * 7

function run(start: State, policy: Policy, tapsPerSec: number, tapUntilFirstBuyOnly: boolean) {
  let s = start
  let t = 0
  let tapAcc = 0
  let bought = 0
  const target = start.lifetime + PRESTIGE_THRESHOLD // charge earned THIS run
  while (s.lifetime < target && t < LIMIT_S * 1000) {
    if (!(tapUntilFirstBuyOnly && bought > 0)) {
      tapAcc += (tapsPerSec * STEP_MS) / 1000
      while (tapAcc >= 1) {
        s = tap(s)
        tapAcc -= 1
      }
    }
    for (;;) {
      const i = policy(s)
      if (i < 0) break
      const n = buy(s, i)
      if (n === s) break
      s = n
      bought++
    }
    s = tick(s, STEP_MS)
    t += STEP_MS
  }
  return { seconds: t / 1000, s }
}


const mins = (sec: number) => Math.round(sec / 60)

export function measureReactor() {
  const t3 = (p: Policy) => run(initialState(), p, 3, false)
  const cheap = t3(cheapest)
  const pay = t3(payback)
  const cap = t3(capOnly)
  const idlePay = run(initialState(), payback, 5, true)
  const rebooted = prestige(cheap.s)
  return {
    threshold: PRESTIGE_THRESHOLD,
    modules: MODULES.length,
    cheapestMin: mins(cheap.seconds),
    paybackMin: mins(pay.seconds),
    capOnlyMin: mins(cap.seconds),
    paybackIdleMin: mins(idlePay.seconds),
    cheapestEndRate: productionPerSec(cheap.s).toFixed(1),
    paybackEndRate: productionPerSec(pay.s).toFixed(1),
    secondRunCheapestMin: mins(run(rebooted, cheapest, 3, false).seconds),
    secondRunPaybackMin: mins(run(rebooted, payback, 3, false).seconds),
    firstLevelPaybackSec: MODULES.map((m) => Math.round(m.baseCost / m.baseRate)),
  }
}
