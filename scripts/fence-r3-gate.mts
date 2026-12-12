/**
 * 꽃담 정원 #371(D-1202-11): R3 생성기 옵션 + 상자 봇 0 관문 측정(CI 밖).
 * 실행: pnpm dlx tsx scripts/fence-r3-gate.mts <모드> [개수=200] [시드 시작=5000] [봇 시도=1000] [봇 시드=7]
 *   모드 r3      — generateHop(seed, R3_OPTS) (분산을 생성기 안에서 다시 뽑음, #333·#372가 쓸 경로)
 *        filter  — generateHop(seed, { flowers: [2, 3] })에서 분산 ≥3인 시드만 후보(12-02 회의 측정 재현용)
 *        set     — 현 12판 FENCE_SET_SEEDS(개수·시작 무시). #372부터 세트도 R3 판이라 generateHop(seed, R3_OPTS)
 * 출력: 통과 판 표(시드·최소 턴·집합·봇 3종·S·상자 봇·최소해 최소 정원 넓이·한도 안 판을 잃는 첫 수·★3 첫 수 함정)와 요약.
 * 병렬로 나눠 돌린 뒤 합치려면 끝의 `ROWS <json>` 줄을 모아 `merge <파일…>` 모드로 넘긴다.
 * 같은 인자면 같은 숫자(전부 시드 고정).
 */
import { readFileSync } from 'node:fs'
import { botRate } from '../src/lib/games/fencegarden/bots'
import { flowerSpan, gardenArea } from '../src/lib/games/fencegarden/boxbot'
import { applyMove, hopGoal, initialState, legalMoves, solveHop, type HopPuzzle, type HopState } from '../src/lib/games/fencegarden/engine'
import { FENCE_SET_SEEDS, R3_OPTS, flowersSpread, generateHop, gradeBoxGate, type BoxGateReason } from '../src/lib/games/fencegarden/generator'

type Row = {
  seed: number
  flowers: number
  S: number
  min: number | null
  sets: number
  planless: number
  random: number | null
  greedy: number | null
  boxTurns: number | null
  pass: boolean
  reason: BoxGateReason
  minArea: number | null
  loseFirst: number | null
  trapFirst: number | null
  firstMoves: number | null
}

/** 최소 턴 해들의 최종 정원 넓이 중 가장 작은 값(solveHop과 같은 너비 우선, min 층의 목표 상태 전부). */
function minAreaAtMin(p: HopPuzzle, min: number): number {
  const fk = (s: HopState) => `${s.pos}|${[...s.fences].sort((a, b) => a - b).join(',')}`
  let layer = [initialState(p)]
  const seen = new Set([fk(layer[0])])
  for (let t = 1; t <= min; t++) {
    const next: HopState[] = []
    let best = Infinity
    for (const s of layer)
      for (const m of legalMoves(p, s)) {
        const s2 = applyMove(s, m)
        if (hopGoal(p, s2)) {
          if (t === min) best = Math.min(best, gardenArea(p, s2))
          continue
        }
        const k = fk(s2)
        if (seen.has(k)) continue
        seen.add(k)
        next.push(s2)
      }
    if (t === min) return best
    layer = next
  }
  return Infinity
}

/** 첫 수마다: 그 수 뒤 남은 턴 안에 풀 수 있나(판을 잃는 첫 수), 최소 턴에 풀 수 있나(★3 함정). */
function firstMoveStats(p: HopPuzzle, min: number) {
  const s0 = initialState(p)
  const ms = legalMoves(p, s0)
  let lose = 0
  let trap = 0
  for (const m of ms) {
    const s1 = applyMove(s0, m)
    if (hopGoal(p, s1)) continue
    const q: HopPuzzle = { ...p, start: s1.pos, fixed: [...s1.fences] }
    const r = solveHop(q, p.turns - 1)
    if (r.min === null) lose++
    if (r.min === null || r.min > min - 1) trap++
  }
  return { moves: ms.length, lose: lose / ms.length, trap: trap / ms.length }
}

function measure(seed: number, p: HopPuzzle, trials: number, botSeed: number): Row {
  const g = gradeBoxGate(p, { botTrials: trials, botSeed })
  const row: Row = {
    seed,
    flowers: p.flowers.length,
    S: flowerSpan(p),
    min: g.min,
    sets: g.fenceSetsAtMin,
    planless: g.bot,
    random: null,
    greedy: g.greedy,
    boxTurns: g.boxTurns,
    pass: g.pass,
    reason: g.reason,
    minArea: null,
    loseFirst: null,
    trapFirst: null,
    firstMoves: null,
  }
  if (g.reason === 'base' || g.min === null) return row
  row.random = botRate(g.puzzle, 'random', trials, botSeed)
  row.minArea = minAreaAtMin(g.puzzle, g.min)
  const f = firstMoveStats(g.puzzle, g.min)
  row.loseFirst = f.lose
  row.trapFirst = f.trap
  row.firstMoves = f.moves
  return row
}

const pct = (x: number | null) => (x === null ? '-' : `${(x * 100).toFixed(1)}%`)
const mean = (xs: number[]) => (xs.length ? xs.reduce((a, b) => a + b, 0) / xs.length : NaN)
const median = (xs: number[]) => {
  if (!xs.length) return NaN
  const s = [...xs].sort((a, b) => a - b)
  const h = s.length >> 1
  return s.length % 2 ? s[h] : (s[h - 1] + s[h]) / 2
}

function report(rows: Row[], head: string) {
  const cand = rows.length
  const base = rows.filter((r) => r.reason !== 'base')
  const pass = rows.filter((r) => r.pass)
  const byReason = (k: BoxGateReason) => rows.filter((r) => r.reason === k).length
  console.log(head)
  console.log(`후보 ${cand} · 기존 관문 통과 ${base.length} · 한 수 앞 봇 ≥25% 탈락 ${byReason('greedy')} · 상자 봇 탈락 ${byReason('box')} · **최종 통과 ${pass.length}**`)
  console.log('\n| 시드 | 꽃 | S | 최소 턴 | 집합 | 잡초 우선 | 무작위 | 한 수 앞 | 상자 봇(턴) | 최소해 최소 넓이 | 판을 잃는 첫 수 | ★3 함정 | 판정 |')
  console.log('|---|---|---|---|---|---|---|---|---|---|---|---|---|')
  for (const r of base)
    console.log(
      `| ${r.seed} | ${r.flowers} | ${r.S} | ${r.min} | ${r.sets} | ${pct(r.planless)} | ${pct(r.random)} | ${pct(r.greedy)} | ${r.boxTurns ?? '없음'} | ${r.minArea} | ${pct(r.loseFirst)} | ${pct(r.trapFirst)} | ${r.pass ? '통과' : r.reason} |`,
    )
  const hist = (rs: Row[], f: (r: Row) => number) => {
    const h: Record<string, number> = {}
    for (const r of rs) h[f(r)] = (h[f(r)] ?? 0) + 1
    return JSON.stringify(h)
  }
  const sum = (rs: Row[], label: string) =>
    console.log(
      `${label} ${rs.length}판: 최소 턴 ${hist(rs, (r) => r.min!)} · 꽃 ${hist(rs, (r) => r.flowers)} · 최소해 최소 정원 넓이 중앙값 ${median(rs.map((r) => r.minArea!))} · ` +
        `한 수 앞 봇 평균 ${pct(mean(rs.map((r) => r.greedy!)))} · 무작위 봇 평균 ${pct(mean(rs.map((r) => r.random!)))} · ` +
        `한도 안 판을 잃는 첫 수 평균 ${pct(mean(rs.map((r) => r.loseFirst!)))}(수 합산 ${pct(rs.reduce((a, r) => a + r.loseFirst! * r.firstMoves!, 0) / rs.reduce((a, r) => a + r.firstMoves!, 0))}) · ` +
        `★3 첫 수 함정 평균 ${pct(mean(rs.map((r) => r.trapFirst!)))} · 상자 봇 성공 ${rs.filter((r) => r.boxTurns !== null).length}`,
    )
  console.log('')
  if (pass.length) sum(pass, '통과')
  else if (base.length) sum(base, '기존 관문 통과')
  console.log(`통과 시드: ${pass.map((r) => r.seed).join(',')}`)
}

const mode = process.argv[2] ?? 'r3'
if (mode === 'merge') {
  const rows: Row[] = []
  for (const f of process.argv.slice(3))
    for (const line of readFileSync(f, 'utf8').split('\n')) if (line.startsWith('ROWS ')) rows.push(...(JSON.parse(line.slice(5)) as Row[]))
  rows.sort((a, b) => a.seed - b.seed)
  report(rows, `합본 ${process.argv.length - 3}개 파일`)
} else {
  const count = Number(process.argv[3] ?? 200)
  const seed0 = Number(process.argv[4] ?? 5000)
  const trials = Number(process.argv[5] ?? 1000)
  const botSeed = Number(process.argv[6] ?? 7)
  const t0 = Date.now()
  const rows: Row[] = []
  const seeds = mode === 'set' ? FENCE_SET_SEEDS : Array.from({ length: count }, (_, i) => seed0 + i)
  for (const seed of seeds) {
    let p: HopPuzzle
    if (mode === 'set') p = generateHop(seed, R3_OPTS)
    else if (mode === 'r3') p = generateHop(seed, R3_OPTS)
    else if (mode === 'filter') {
      p = generateHop(seed, { flowers: [2, 3] })
      if (!flowersSpread(p.n, p.flowers, R3_OPTS.minFlowerGap)) continue
    } else throw new Error(`모드 ${mode}?`)
    rows.push(measure(seed, p, trials, botSeed))
  }
  report(rows, `모드 ${mode} · 시드 ${mode === 'set' ? 'FENCE_SET_SEEDS' : `${seed0}~${seed0 + count - 1}`} · 봇 ${trials}회·시드 ${botSeed} · ${((Date.now() - t0) / 1000).toFixed(1)}초`)
  console.log('ROWS ' + JSON.stringify(rows))
}
