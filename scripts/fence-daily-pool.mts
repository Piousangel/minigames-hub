/**
 * 꽃담 정원 오늘의 정원 풀(#322) — 고르기·다시 재기.
 *   고르기: pnpm dlx tsx scripts/fence-daily-pool.mts pick [시드 시작=1000] [개수=6000]
 *     → 세트 시드를 빼고 G2 관문(passesGate) + 한 수 앞 봇 < MAX_GREEDY인 시드를 시드 순으로 364개(봇 1,000회·시드 7).
 *   다시 재기: pnpm dlx tsx scripts/fence-daily-pool.mts check
 *     → 실린 DAILY_SEEDS 364판 전부 관문·봇·최소 턴(DAILY_MINS)을 다시 재고 봇 성공률 최댓값을 낸다(몇 분 걸림 — CI 밖).
 * 전부 시드 고정이라 같은 인자로 두 번 돌리면 같은 결과.
 */
import { botRate } from '../src/lib/games/fencegarden/bots'
import { DAILY_MINS, DAILY_SEEDS } from '../src/lib/games/fencegarden/dailyPool'
import { FENCE_SET_SEEDS, MAX_GREEDY, generateHop, gradeHop, passesGate } from '../src/lib/games/fencegarden/generator'

const POOL = 364
const TRIALS = 1000
const BOT_SEED = 7

type Row = { seed: number; min: number; planless: number; random: number; greedy: number }

function measure(seed: number): Row | null {
  const g = gradeHop(generateHop(seed), { botTrials: TRIALS, botSeed: BOT_SEED })
  if (!passesGate(g)) return null
  const greedy = botRate(g.puzzle, 'greedy', TRIALS, BOT_SEED)
  if (greedy >= MAX_GREEDY) return null
  return { seed, min: g.min!, planless: g.bot, random: botRate(g.puzzle, 'random', TRIALS, BOT_SEED), greedy }
}

const mode = process.argv[2] ?? 'check'
const pct = (x: number) => `${(x * 100).toFixed(1)}%`

if (mode === 'pick') {
  const from = Number(process.argv[3] ?? 1000)
  const count = Number(process.argv[4] ?? 6000)
  const rows: Row[] = []
  for (let seed = from; seed < from + count && rows.length < POOL; seed++) {
    if (FENCE_SET_SEEDS.includes(seed)) continue
    const r = measure(seed)
    if (r) rows.push(r)
  }
  console.log(`DAILY_SEEDS = ${JSON.stringify(rows.map((r) => r.seed))}`)
  console.log(`DAILY_MINS = ${JSON.stringify(rows.map((r) => r.min))}`)
  console.log(`${rows.length}판 · 마지막 시드 ${rows.at(-1)?.seed}`)
} else {
  let bad = 0
  let maxRandom = 0
  let maxGreedy = 0
  DAILY_SEEDS.forEach((seed, i) => {
    const r = measure(seed)
    if (!r || r.min !== DAILY_MINS[i]) {
      bad++
      console.log(`실패 ${i}번 시드 ${seed}: ${r ? `min ${r.min} ≠ ${DAILY_MINS[i]}` : '관문·봇 탈락'}`)
      return
    }
    maxRandom = Math.max(maxRandom, r.random)
    maxGreedy = Math.max(maxGreedy, r.greedy)
  })
  console.log(`${DAILY_SEEDS.length}판 · 실패 ${bad} · 무작위 봇 최대 ${pct(maxRandom)} · 한 수 앞 봇 최대 ${pct(maxGreedy)}`)
  if (bad) process.exit(1)
}
