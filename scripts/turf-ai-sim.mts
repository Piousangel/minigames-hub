// Garden Turf 컴퓨터 대국 시뮬: 보통 vs 쉬움 N판(고정 시드), 승수·한 수 시간·노드 + 보통 vs 보통 N판(선공 승률·무승부·꽃 점수 분포)
// + 꼼수 봇 3종 대 보통·쉬움 N판(#423 퇴화 관문 표, ai.gate.test와 같은 시드). 사용: pnpm dlx tsx scripts/turf-ai-sim.mts 500 1
import { applyMove, initialState, isOver, result, type Player, type TurfMove, type TurfState } from '../src/lib/games/gardenturf/engine'
import { chooseMove, mulberry32, searchNormal, type Difficulty } from '../src/lib/games/gardenturf/ai'
import { CHEAT_BOTS } from '../src/lib/games/gardenturf/cheatBots'

const games = Number(process.argv[2] ?? 100)
const seed0 = Number(process.argv[3] ?? 1)
const nodes: number[] = []
export function play(levels: [Difficulty, Difficulty], seed: number, times?: number[]) {
  const rng = mulberry32(seed)
  let s = initialState()
  while (!isOver(s)) {
    const t0 = performance.now()
    let m: TurfMove
    if (levels[s.turn] === 'normal') {
      const r = searchNormal(s, { rng })!
      nodes.push(r.nodes)
      m = r.move
    } else m = chooseMove(s, levels[s.turn], { rng })!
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
console.log({ games, win, lose, draw, avgPly: plies / games, msAvg: (times.reduce((a, b) => a + b, 0) / times.length).toFixed(2), msP95: times[Math.floor(times.length * 0.95)].toFixed(2), msMax: times[times.length - 1].toFixed(2), nodesAvg: Math.round(nodes.reduce((a, b) => a + b, 0) / nodes.length), nodesMax: Math.max(...nodes) })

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

// 꼼수 봇 대 보통·쉬움(짝수 판 봇 선공, 상대 rng = seed0+g, 봇 rng = 100000+g — ai.gate.test의 match와 같다)
for (const level of ['normal', 'easy'] as Difficulty[]) {
  for (const [name, bot] of Object.entries(CHEAT_BOTS)) {
    let w = 0, d = 0
    const as: [number, number] = [0, 0]
    for (let g = 0; g < games; g++) {
      const botSide = (g % 2) as Player
      const rOpp = mulberry32(seed0 + g), rBot = mulberry32(100_000 + g)
      let s: TurfState = initialState()
      while (!isOver(s)) s = applyMove(s, s.turn === botSide ? bot(s, rBot) : chooseMove(s, level, { rng: rOpp })!)
      const win = result(s).winner
      if (win === botSide) { w++; as[botSide]++ } else if (win === null) d++
    }
    console.log({ vs: level, bot: name, games, botWins: w, botWinRate: `${((w / games) * 100).toFixed(1)}%`, asFirst: as[0], asSecond: as[1], draws: d })
  }
}
