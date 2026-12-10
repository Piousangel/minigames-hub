/**
 * 꽃담 정원 오늘의 정원 풀(#322 → D-1202-12 재선정) — R3 생성기(R3_OPTS) + #371 상자 봇 0 관문(passesBoxGate).
 * 전부 시드 고정이라 같은 인자면 같은 결과. 시간이 오래 걸려 CI 밖에서 병렬로 돌린다.
 *
 *   훑기: pnpm dlx tsx scripts/fence-daily-pool.mts scan <시드 시작> <개수> > part-N.log
 *     → 시드마다 generateHop(seed, R3_OPTS)를 gradeBoxGate(봇 1,000회·시드 7)에 넣고, 통과 판만 `ROW {json}` 줄로 낸다.
 *   고르기: pnpm dlx tsx scripts/fence-daily-pool.mts pick part-*.log
 *     → 통과 판을 모아 3턴 104판 + 4턴 260판(시드 순 앞에서부터)을 요일 띠로 배치해 dailyPool.ts 본문을 낸다.
 *   다시 재기: pnpm dlx tsx scripts/fence-daily-pool.mts check [시작 슬롯=0] [개수=364]
 *     → 실린 DAILY_SEEDS를 같은 관문으로 다시 재고(통과·최소 턴·상자 봇 null·띠) 실패 수를 낸다. 병렬로 나눠 돌릴 수 있다.
 *
 * 요일 띠(#334 '바꾼 날 이후 날짜에만' — 데일리는 출시 전이라 풀 전체가 바꾼 날 이후): 슬롯 k의 요일 = k % 7(0 = 월, DAILY_ANCHOR가 월요일).
 *   월·화 = 최소 3턴(한 수 앞 봇 성공률이 높은 52판이 월), 수~일 = 최소 4턴을 한 수 앞 봇 성공률 내림차순으로 52판씩(일 = 가장 어려움).
 *   주 안 순서는 시드 순. R3 통과 판은 3턴이 약 24%라 시드 10000~29999(통과 435판)에서 3턴이 꼭 104판 나왔다.
 * 시드 범위는 10000 이상(옛 풀 1000~3850·옛 12판·#371/#372 후보 5000~6999와 겹치지 않게).
 */
import { readFileSync } from 'node:fs'
import { botRate } from '../src/lib/games/fencegarden/bots'
import { DAILY_BAND_MIN as BAND_MIN, DAILY_MINS, DAILY_SEEDS } from '../src/lib/games/fencegarden/dailyPool'
import { FENCE_SET_SEEDS, R3_OPTS, generateHop, gradeBoxGate } from '../src/lib/games/fencegarden/generator'

const TRIALS = 1000
const BOT_SEED = 7
const SEED_FLOOR = 10_000

type Row = { seed: number; min: number; sets: number; planless: number; greedy: number; random: number; flowers: number }

function measure(seed: number): Row | null {
  const g = gradeBoxGate(generateHop(seed, R3_OPTS), { botTrials: TRIALS, botSeed: BOT_SEED })
  if (!g.pass || g.min === null || g.greedy === null || g.boxTurns !== null) return null
  return {
    seed,
    min: g.min,
    sets: g.fenceSetsAtMin,
    planless: g.bot,
    greedy: g.greedy,
    random: botRate(g.puzzle, 'random', TRIALS, BOT_SEED),
    flowers: g.puzzle.flowers.length,
  }
}

const pct = (x: number) => `${(x * 100).toFixed(1)}%`
const mode = process.argv[2] ?? 'check'

if (mode === 'scan') {
  const from = Number(process.argv[3])
  const count = Number(process.argv[4])
  if (!(from >= SEED_FLOOR) || !(count > 0)) throw new Error(`scan <시작 ≥ ${SEED_FLOOR}> <개수>`)
  const t0 = Date.now()
  let pass = 0
  for (let seed = from; seed < from + count; seed++) {
    if (FENCE_SET_SEEDS.includes(seed)) continue
    const r = measure(seed)
    if (r) {
      pass++
      console.log('ROW ' + JSON.stringify(r))
    }
  }
  console.log(`DONE ${from}~${from + count - 1} 통과 ${pass} · ${((Date.now() - t0) / 1000).toFixed(0)}초`)
} else if (mode === 'pick') {
  const files = process.argv.slice(3)
  const rows: Row[] = []
  const scanned: string[] = []
  for (const f of files)
    for (const line of readFileSync(f, 'utf8').split('\n')) {
      if (line.startsWith('ROW ')) rows.push(JSON.parse(line.slice(4)) as Row)
      if (line.startsWith('DONE ')) scanned.push(line)
    }
  rows.sort((a, b) => a.seed - b.seed)
  const three = rows.filter((r) => r.min === 3).slice(0, 52 * 2)
  const four = rows.filter((r) => r.min === 4).slice(0, 52 * 5)
  if (three.length < 104 || four.length < 260) throw new Error(`부족: 3턴 ${three.length}/104 · 4턴 ${four.length}/260 — 더 훑을 것`)
  const byGreedyDesc = (a: Row, b: Row) => b.greedy - a.greedy || a.seed - b.seed
  const bySeed = (a: Row, b: Row) => a.seed - b.seed
  const t = [...three].sort(byGreedyDesc)
  const f = [...four].sort(byGreedyDesc)
  // 요일별 52판 묶음(월..일), 묶음 안은 시드 순
  const days: Row[][] = [t.slice(0, 52), t.slice(52), ...[0, 1, 2, 3, 4].map((k) => f.slice(52 * k, 52 * (k + 1)))].map((d) => d.sort(bySeed))
  const pool: Row[] = []
  for (let w = 0; w < 52; w++) for (let d = 0; d < 7; d++) pool.push(days[d][w])
  const lastSeed = Math.max(...pool.map((r) => r.seed))
  const max = (k: keyof Row) => Math.max(...pool.map((r) => r[k] as number))
  const dayNames = ['월', '화', '수', '목', '금', '토', '일']
  const band = days
    .map((d, i) => `${dayNames[i]} ${d[0].min}턴 한 수 앞 봇 ${pct(Math.min(...d.map((r) => r.greedy)))}~${pct(Math.max(...d.map((r) => r.greedy)))}`)
    .join(' · ')
  console.log(`훑은 조각 ${scanned.length}개, 통과 ${rows.length}판(3턴 ${rows.filter((r) => r.min === 3).length} · 4턴 ${rows.filter((r) => r.min === 4).length}), 실은 시드 최대 ${lastSeed}`)
  console.log(`띠: ${band}`)
  console.log(`실은 364판: 잡초 우선 봇 최대 ${pct(max('planless'))} · 무작위 봇 최대 ${pct(max('random'))} · 한 수 앞 봇 최대 ${pct(max('greedy'))} · 집합 최대 ${max('sets')} · 꽃 2송이 ${pool.filter((r) => r.flowers === 2).length}·3송이 ${pool.filter((r) => r.flowers === 3).length}`)
  const chunk = <T,>(xs: T[], n: number) => Array.from({ length: Math.ceil(xs.length / n) }, (_, i) => xs.slice(i * n, i * n + n))
  console.log('SEEDS')
  for (const c of chunk(pool, 7)) console.log('  ' + c.map((r) => `${r.seed},`).join(' '))
  console.log('MINS')
  for (const c of chunk(pool, 7)) console.log('  ' + c.map((r) => `${r.min},`).join(' '))
  console.log('GREEDY ' + JSON.stringify(pool.map((r) => r.greedy)))
} else if (mode === 'check') {
  const from = Number(process.argv[3] ?? 0)
  const count = Number(process.argv[4] ?? DAILY_SEEDS.length)
  let bad = 0
  for (let i = from; i < Math.min(from + count, DAILY_SEEDS.length); i++) {
    const seed = DAILY_SEEDS[i]
    const r = measure(seed)
    if (!r || r.min !== DAILY_MINS[i] || r.min !== BAND_MIN[i % 7] || seed < SEED_FLOOR) {
      bad++
      console.log(`실패 ${i}번 시드 ${seed}: ${r ? `min ${r.min} · 실린 ${DAILY_MINS[i]} · 띠 ${BAND_MIN[i % 7]}` : '관문(상자 봇 포함) 탈락'}`)
    }
  }
  console.log(`CHECK ${from}~${Math.min(from + count, DAILY_SEEDS.length) - 1} 실패 ${bad}`)
  if (bad) process.exit(1)
} else throw new Error(`모드 ${mode}?`)
