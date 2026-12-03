// Garden Turf 컴퓨터 대국 시뮬: 보통 vs 쉬움 N판(고정 시드), 승수·한 수 시간 + 보통 vs 보통 N판(선공 승률·무승부·꽃 점수 분포). 사용: pnpm dlx tsx scripts/turf-ai-sim.mts 100 1
import { applyMove, initialState, isOver, result, type Player } from '../src/lib/games/gardenturf/engine'
import { chooseMove, mulberry32, type Difficulty } from '../src/lib/games/gardenturf/ai'

const games = Number(process.argv[2] ?? 100)
const seed0 = Number(process.argv[3] ?? 1)
export function play(levels: [Difficulty, Difficulty], seed: number, times?: number[]) {
  const rng = mulberry32(seed)
  let s = initialState()
  while (!isOver(s)) {
    const t0 = performance.now()
    const m = chooseMove(s, levels[s.turn], { rng, budgetMs: 10_000 })!
    if (times && levels[s.turn] === 'normal') times.push(performance.now() - t0)
    s = applyMove(s, m)
  }
  return { r: result(s), ply: s.ply }
}
let win = 0, lose = 0, draw = 0, plies = 0
const times: number[] = []
for (let g = 0; g < games; g++) {
  const normalSide: Player = (g % 2) as Player
  const lv: [Difficulty, Difficulty] = normalSide === 0 ? ['normal', 'easy'] : ['easy', 'normal']
  const { r, ply } = play(lv, seed0 + g, times)
  plies += ply
  if (r.winner === null) draw++
  else if (r.winner === normalSide) win++
  else lose++
}
times.sort((a, b) => a - b)
console.log({ games, win, lose, draw, avgPly: plies / games, msAvg: (times.reduce((a, b) => a + b, 0) / times.length).toFixed(2), msP95: times[Math.floor(times.length * 0.95)].toFixed(2), msMax: times[times.length - 1].toFixed(2) })

// 보통 vs 보통: 선공(말랑이) 유리 정도와 무승부·꽃 점수
let first = 0, second = 0, tie = 0, fsum = 0, tieByTiles = 0
for (let g = 0; g < games; g++) {
  const { r } = play(['normal', 'normal'], 1000 + seed0 + g)
  fsum += r.score[0] + r.score[1]
  if (r.winner === null) tie++
  else {
    if (r.winner === 0) first++
    else second++
    if (r.score[0] === r.score[1]) tieByTiles++
  }
}
console.log({ normalVsNormal: games, firstWins: first, secondWins: second, draws: tie, decidedByTiles: tieByTiles, avgFlowersHeld: (fsum / games).toFixed(2) })
